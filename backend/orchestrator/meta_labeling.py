"""
backend/orchestrator/meta_labeling.py

López de Prado Triple-Barrier Meta-Labeling Engine (mlfinlab / awesome-quant pattern):
- Evaluates secondary ML bet-sizing over primary Market-Lab / technical triggers
- Uses strictly causal bar-t features (Volume Ratio, ER10, VWAP distance, ATR%, RSI14, ROC20, NR7 ratio)
- Applies Triple-Barrier labeling (+2R Profit, -1R Stop Loss, Vertical 15-bar Timeout)
- Cross-validates using Purged K-Fold (with embargoed barriers) via scikit-learn to output
  P(Hit 2R before SL) and map probability -> [0.25x .. 1.50x] Kelly bet multiplier.
"""
from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional, Sequence

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

FEATURE_NAMES = [
    "volume_ratio",
    "er10",
    "vwap_dist_pct",
    "atr_pct",
    "rsi14",
    "roc20_pct",
    "range_compression",
]


def build_causal_feature_matrix(df: pd.DataFrame) -> pd.DataFrame:
    """Build strictly causal bar-t technical/microstructure features with zero future leakage."""
    close = pd.Series(df["CLOSE"], index=df.index, dtype=float)
    high = pd.Series(df["HIGH"] if "HIGH" in df.columns else close, index=df.index, dtype=float)
    low = pd.Series(df["LOW"] if "LOW" in df.columns else close, index=df.index, dtype=float)
    vol = pd.Series(df["VOLUME"] if "VOLUME" in df.columns else np.ones(len(df)), index=df.index, dtype=float)

    # 1. Volume Ratio (vs 20D avg)
    vol_sma20 = vol.rolling(20, min_periods=5).mean().replace(0.0, np.nan)
    vol_ratio = (vol / vol_sma20).fillna(1.0)

    # 2. Kaufman Efficiency Ratio (10)
    net_move = (close - close.shift(10)).abs()
    abs_steps = close.diff().abs().rolling(10, min_periods=5).sum().replace(0.0, np.nan)
    er10 = (net_move / abs_steps).fillna(0.3).clip(0.0, 1.0)

    # 3. Distance to 20D Rolling VWAP (%)
    tp = (high + low + close) / 3.0
    pv = (tp * vol).rolling(20, min_periods=5).sum()
    vv = vol.rolling(20, min_periods=5).sum().replace(0.0, np.nan)
    r_vwap = (pv / vv).fillna(close)
    vwap_dist_pct = ((close - r_vwap) / r_vwap.replace(0.0, np.nan) * 100.0).fillna(0.0)

    # 4. ATR(14) % of price
    prev_c = close.shift(1).fillna(close)
    tr = pd.concat([
        high - low,
        (high - prev_c).abs(),
        (low - prev_c).abs(),
    ], axis=1).max(axis=1)
    atr14 = tr.rolling(14, min_periods=5).mean().fillna(tr.mean() or 1.0)
    atr_pct = ((atr14 / close.replace(0.0, np.nan)) * 100.0).fillna(1.5)

    # 5. Wilder-style EMA RSI(14)
    delta = close.diff().fillna(0.0)
    up = delta.clip(lower=0.0).ewm(alpha=1.0 / 14.0, adjust=False).mean()
    down = (-delta.clip(upper=0.0)).ewm(alpha=1.0 / 14.0, adjust=False).mean().replace(0.0, np.nan)
    rs = up / down
    rsi14 = (100.0 - (100.0 / (1.0 + rs))).fillna(50.0)

    # 6. ROC(20) %
    roc20 = (close.pct_change(20) * 100.0).fillna(0.0)

    # 7. Range Compression (NR7 ratio)
    bar_rng = (high - low).replace(0.0, np.nan)
    avg_rng20 = bar_rng.rolling(20, min_periods=5).mean().replace(0.0, np.nan)
    range_comp = (bar_rng / avg_rng20).fillna(1.0).clip(0.1, 5.0)

    return pd.DataFrame({
        "volume_ratio": vol_ratio,
        "er10": er10,
        "vwap_dist_pct": vwap_dist_pct,
        "atr_pct": atr_pct,
        "rsi14": rsi14,
        "roc20_pct": roc20,
        "range_compression": range_comp,
    }, index=df.index)


def compute_triple_barrier_labels(
    df: pd.DataFrame,
    signal_indices: Sequence[int],
    profit_r: float = 2.0,
    stop_r: float = 1.0,
    vertical_bars: int = 15,
    atr_mult_risk: float = 1.5,
) -> List[Dict[str, Any]]:
    """
    Label each primary trigger bar i using bar i+1 Open entry and checking [i+1 .. i+vertical_bars]
    for touching upper profit barrier (+profit_r * risk) before lower stop barrier (-stop_r * risk).
    """
    n = len(df)
    opens = (df["OPEN"] if "OPEN" in df.columns else df["CLOSE"]).to_numpy(dtype=float)
    highs = (df["HIGH"] if "HIGH" in df.columns else df["CLOSE"]).to_numpy(dtype=float)
    lows = (df["LOW"] if "LOW" in df.columns else df["CLOSE"]).to_numpy(dtype=float)
    closes = df["CLOSE"].to_numpy(dtype=float)

    prev_c = np.concatenate([[closes[0]], closes[:-1]])
    tr = np.maximum(highs - lows, np.maximum(np.abs(highs - prev_c), np.abs(lows - prev_c)))
    atr14 = pd.Series(tr).rolling(14, min_periods=3).mean().bfill().to_numpy(dtype=float)

    labels: List[Dict[str, Any]] = []
    for idx in signal_indices:
        entry_idx = idx + 1
        if entry_idx >= n - 1:
            continue
        entry_px = max(1e-6, float(opens[entry_idx]))
        risk_unit = max(float(atr14[idx]) * atr_mult_risk, entry_px * 0.015)
        upper = entry_px + profit_r * risk_unit
        lower = max(1e-6, entry_px - stop_r * risk_unit)

        end_idx = min(n - 1, entry_idx + max(2, int(vertical_bars)) - 1)
        outcome = 0
        barrier_hit = "VERTICAL"
        realized_r = 0.0

        for j in range(entry_idx, end_idx + 1):
            # Conservative order: check stop first within same bar
            if lows[j] <= lower:
                outcome = 0
                barrier_hit = "STOP_1R"
                realized_r = -stop_r
                break
            if highs[j] >= upper:
                outcome = 1
                barrier_hit = f"PROFIT_{profit_r:.1f}R"
                realized_r = profit_r
                break
        else:
            exit_px = float(closes[end_idx])
            realized_r = (exit_px - entry_px) / risk_unit
            outcome = 1 if realized_r > 0.2 else 0

        labels.append({
            "signal_idx": int(idx),
            "entry_idx": int(entry_idx),
            "label": int(outcome),
            "barrier_hit": barrier_hit,
            "realized_r": round(float(realized_r), 2),
        })
    return labels


def _prob_to_kelly_multiplier(prob: float) -> float:
    """Map P(Hit 2R before 1R SL) cleanly into [0.25x .. 1.50x] Kelly sizing scalar."""
    p = max(0.0, min(1.0, float(prob)))
    if p < 0.35:
        return 0.25
    if p <= 0.50:
        return round(0.25 + (p - 0.35) / 0.15 * 0.50, 2)
    return round(min(1.50, 0.75 + (p - 0.50) / 0.35 * 0.75), 2)


def evaluate_triple_barrier_meta_labeling(
    df: pd.DataFrame,
    signal_series: Optional[pd.Series] = None,
    profit_r: float = 2.0,
    stop_r: float = 1.0,
    vertical_bars: int = 15,
) -> Dict[str, Any]:
    """
    Run Purged K-Fold Triple-Barrier Meta-Labeling across primary signals on `df`.
    Returns latest P(Hit 2R before SL), Kelly sizing multiplier, OOS precision, and feature weights.
    """
    if df is None or df.empty or len(df) < 50:
        return {"status": "insufficient_data", "labeled_samples": 0, "meta_win_prob": 0.5, "recommended_kelly_mult": 0.75}

    feat_df = build_causal_feature_matrix(df)
    if signal_series is not None:
        sig_idx = [int(i) for i, v in enumerate(signal_series.to_numpy()) if int(v) == 1]
    else:
        # Default trigger: volume breakout (>1.3x) above rolling 20-bar VWAP
        sig_idx = [
            int(i)
            for i in range(25, len(df) - 2)
            if feat_df["volume_ratio"].iloc[i] >= 1.25 and feat_df["vwap_dist_pct"].iloc[i] > 0.0
        ]

    # Drop early warmup bars
    sig_idx = [i for i in sig_idx if 20 <= i < len(df) - 2]
    labeled = compute_triple_barrier_labels(df, sig_idx, profit_r=profit_r, stop_r=stop_r, vertical_bars=vertical_bars)

    latest_x = feat_df[FEATURE_NAMES].iloc[[-1]].to_numpy(dtype=float)
    if len(labeled) < 12:
        # Insufficient trigger count for purged CV -> report empirical prior if available
        pos_rate = (sum(r["label"] for r in labeled) / len(labeled)) if labeled else 0.5
        return {
            "status": "low_sample_prior",
            "labeled_samples": len(labeled),
            "positive_rate_pct": round(pos_rate * 100.0, 1),
            "meta_win_prob": round(pos_rate, 3),
            "recommended_kelly_mult": _prob_to_kelly_multiplier(pos_rate),
            "oos_precision_pct": None,
            "oos_accuracy_pct": None,
            "feature_weights": {},
            "latest_features": {k: round(float(feat_df[k].iloc[-1]), 3) for k in FEATURE_NAMES},
        }

    X = feat_df[FEATURE_NAMES].iloc[[r["signal_idx"] for r in labeled]].to_numpy(dtype=float)
    y = np.array([r["label"] for r in labeled], dtype=int)
    pos_rate = float(np.mean(y))

    if len(np.unique(y)) < 2:
        return {
            "status": "single_class",
            "labeled_samples": len(labeled),
            "positive_rate_pct": round(pos_rate * 100.0, 1),
            "meta_win_prob": round(pos_rate, 3),
            "recommended_kelly_mult": _prob_to_kelly_multiplier(pos_rate),
            "oos_precision_pct": round(pos_rate * 100.0, 1),
            "oos_accuracy_pct": round(pos_rate * 100.0, 1),
            "feature_weights": {},
            "latest_features": {k: round(float(feat_df[k].iloc[-1]), 3) for k in FEATURE_NAMES},
        }

    from sklearn.linear_model import LogisticRegression
    from sklearn.preprocessing import StandardScaler

    # Purged 5-Fold CV with embargo gap >= vertical_bars indices before/after test block
    n_samples = len(y)
    k_folds = min(5, max(2, n_samples // 6))
    fold_bounds = np.array_split(np.arange(n_samples), k_folds)
    oof_probs = np.full(n_samples, pos_rate, dtype=float)
    sample_indices = np.array([r["signal_idx"] for r in labeled], dtype=int)

    for test_pos in fold_bounds:
        if len(test_pos) == 0:
            continue
        t_min_bar = int(sample_indices[test_pos[0]])
        t_max_bar = int(sample_indices[test_pos[-1]]) + int(vertical_bars)
        train_pos = [
            k for k in range(n_samples)
            if k not in set(test_pos.tolist())
            and (int(sample_indices[k]) + int(vertical_bars) < t_min_bar or int(sample_indices[k]) > t_max_bar)
        ]
        if len(train_pos) < 8 or len(np.unique(y[train_pos])) < 2:
            continue
        scaler = StandardScaler()
        X_tr = scaler.fit_transform(X[train_pos])
        X_te = scaler.transform(X[test_pos])
        clf = LogisticRegression(C=0.5, max_iter=300, class_weight="balanced")
        clf.fit(X_tr, y[train_pos])
        oof_probs[test_pos] = clf.predict_proba(X_te)[:, 1]

    oof_preds = (oof_probs >= 0.5).astype(int)
    oos_acc = float(np.mean(oof_preds == y)) * 100.0
    tp = int(np.sum((oof_preds == 1) & (y == 1)))
    fp = int(np.sum((oof_preds == 1) & (y == 0)))
    oos_prec = (tp / max(1, tp + fp)) * 100.0 if (tp + fp) > 0 else pos_rate * 100.0

    # Fit full model for current signal inspection
    full_scaler = StandardScaler()
    X_scaled = full_scaler.fit_transform(X)
    full_clf = LogisticRegression(C=0.5, max_iter=300, class_weight="balanced")
    full_clf.fit(X_scaled, y)
    latest_prob = float(full_clf.predict_proba(full_scaler.transform(latest_x))[0, 1])
    weights = {
        name: round(float(coef), 3)
        for name, coef in zip(FEATURE_NAMES, full_clf.coef_[0])
    }

    return {
        "status": "success",
        "model": "Purged-CV Triple-Barrier Logistic Meta-Labeler",
        "barrier_spec": {"profit_r": profit_r, "stop_r": stop_r, "vertical_bars": vertical_bars},
        "labeled_samples": int(n_samples),
        "positive_rate_pct": round(pos_rate * 100.0, 1),
        "meta_win_prob": round(latest_prob, 3),
        "recommended_kelly_mult": _prob_to_kelly_multiplier(latest_prob),
        "oos_precision_pct": round(oos_prec, 1),
        "oos_accuracy_pct": round(oos_acc, 1),
        "feature_weights": weights,
        "latest_features": {k: round(float(feat_df[k].iloc[-1]), 3) for k in FEATURE_NAMES},
    }
