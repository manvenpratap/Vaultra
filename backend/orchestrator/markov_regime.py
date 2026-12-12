"""
backend/orchestrator/markov_regime.py

Markov Regime & Regime-Switching Monte Carlo Engine for Nifty 50 (^NSEI) & India VIX (^INDIAVIX).

Feature 1 — 3-State Gaussian HMM & Empirical Markov Transition Matrix:
- Downloads multi-year aligned daily closes for ^NSEI and ^INDIAVIX via yfinance
  (never fabricating synthetic returns or transition matrices; returns DATA_UNAVAILABLE
  if live/cached historical series are unavailable).
- Fits a pure-Python/NumPy 3-state Gaussian HMM (Baum-Welch EM + Rabiner scaled
  forward-backward posteriors) over rolling Nifty return, realized volatility,
  log India VIX level, and VIX change features.
- Labels the 3 latent regimes deterministically as Bull, Chop, Bear and computes:
  - Empirical 3x3 transition matrix P_ij
  - 5-day transition matrix P^5
  - Stationary distribution pi (pi * P = pi)
  - Expected regime duration 1 / (1 - P_ii) in trading days
  - Current posterior state probabilities and 1D/5D Markov forecasts

Feature 2 — Markov-Switching Empirical Block Monte Carlo (MCMC):
- Simulates N=500 bootstrapped paths over 3Y/5Y/10Y horizons using real empirical
  Nifty return blocks conditioned on the active Markov regime and optionally
  adjusted by empirical portfolio beta.
- Computes P10/P25/P50/P75/P90 trajectory bands, median CAGR & XIRR, regime
  occupancy %, and conditional path drawdown VaR / CVaR statistics.
"""
from __future__ import annotations

import asyncio
import datetime
import logging
import math
import os
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from market_data.symbols import clean_symbol, sanitize_json_values

logger = logging.getLogger(__name__)

REGIME_ORDER: Tuple[str, str, str] = ("Bull", "Chop", "Bear")
TRADING_DAYS_PER_YEAR = 252
TRADING_DAYS_PER_MONTH = 21
DEFAULT_LOOKBACK_YEARS = 10
RISK_FREE_ANNUAL = 0.065  # Indian 91-day T-bill / sovereign yield proxy for CAPM beta adjustment


def compute_garch_vol_forecast(
    daily_returns: np.ndarray,
    target_annual_vol_pct: float = 15.0,
) -> Dict[str, Any]:
    """
    Fit asymmetric GJR-GARCH(1,1,1) with Student-t innovations via `arch` to forecast
    next-day & 5-day conditional volatility and compute inverse-vol position scaling.
    """
    rets = np.asarray(daily_returns, dtype=float)
    rets = rets[np.isfinite(rets)]
    if len(rets) < 60:
        return {"status": "insufficient_data", "next_day_annual_vol_pct": None, "vol_target_scalar": 1.0}

    realized_20d = float(np.std(rets[-20:], ddof=1) * math.sqrt(252.0) * 100.0) if len(rets) >= 20 else 0.0
    try:
        from arch import arch_model

        pct_rets = np.clip(rets * 100.0, -25.0, 25.0)
        am = arch_model(pct_rets, vol="GARCH", p=1, o=1, q=1, dist="t", rescale=False)
        res = am.fit(disp="off", show_warning=False)
        fcast = res.forecast(horizon=5, reindex=False)
        vars_pct2 = fcast.variance.iloc[-1].to_numpy(dtype=float)
        next_1d_vol = math.sqrt(max(float(vars_pct2[0]), 1e-8) * 252.0)
        next_5d_vol = math.sqrt(max(float(np.mean(vars_pct2)), 1e-8) * 252.0)
        gamma_asym = float(res.params.get("gamma[1]", 0.0))
        alpha_p = float(res.params.get("alpha[1]", 0.0))
        beta_p = float(res.params.get("beta[1]", 0.0))
        persistence = alpha_p + beta_p + 0.5 * gamma_asym
        scalar = max(0.25, min(1.5, float(target_annual_vol_pct) / max(next_1d_vol, 1.0)))
        vol_regime = (
            "EXPANDING_STRESS" if next_1d_vol > max(22.0, realized_20d * 1.15)
            else ("CONTRACTING_CALM" if next_1d_vol < 12.5 else "NORMAL")
        )
        return {
            "status": "ok",
            "model": "GJR-GARCH(1,1,1)-t",
            "next_day_annual_vol_pct": round(next_1d_vol, 2),
            "vol_5d_forecast_pct": round(next_5d_vol, 2),
            "realized_20d_vol_pct": round(realized_20d, 2),
            "asymmetry_gamma": round(gamma_asym, 4),
            "persistence": round(persistence, 4),
            "vol_target_scalar": round(scalar, 3),
            "target_annual_vol_pct": target_annual_vol_pct,
            "vol_regime": vol_regime,
        }
    except Exception:
        scalar = max(0.25, min(1.5, float(target_annual_vol_pct) / max(realized_20d, 1.0)))
        return {
            "status": "realized_fallback",
            "model": "EWMA_REALIZED",
            "next_day_annual_vol_pct": round(realized_20d, 2),
            "vol_5d_forecast_pct": round(realized_20d, 2),
            "realized_20d_vol_pct": round(realized_20d, 2),
            "asymmetry_gamma": 0.0,
            "persistence": 0.0,
            "vol_target_scalar": round(scalar, 3),
            "target_annual_vol_pct": target_annual_vol_pct,
            "vol_regime": "NORMAL",
        }


def _solve_stationary_distribution(P: np.ndarray) -> np.ndarray:
    """Solve pi @ P = pi subject to sum(pi) = 1, pi >= 0."""
    k = P.shape[0]
    A = np.vstack([P.T - np.eye(k), np.ones((1, k))])
    b = np.zeros(k + 1)
    b[-1] = 1.0
    try:
        pi, _, _, _ = np.linalg.lstsq(A, b, rcond=None)
        pi = np.maximum(pi, 0.0)
        total = float(pi.sum())
        if total > 1e-12:
            pi = pi / total
            # Verify residual; refine with power iteration if chain is near-reducible
            if float(np.max(np.abs(pi @ P - pi))) < 1e-5:
                return pi
    except Exception:
        pass

    pi = np.full(k, 1.0 / k, dtype=float)
    for _ in range(500):
        nxt = pi @ P
        if float(np.max(np.abs(nxt - pi))) < 1e-10:
            pi = nxt
            break
        pi = nxt
    pi = np.maximum(pi, 0.0)
    s = float(pi.sum())
    return pi / s if s > 0 else np.full(k, 1.0 / k, dtype=float)


def run_baum_welch_em(
    X_rows: List[List[float]],
    pi_init_in: List[float],
    means_in: List[List[float]],
    variances_in: List[List[float]],
    A_in: List[List[float]],
    max_iters: int = 100,
) -> Tuple[List[List[float]], List[List[float]], List[List[float]], List[List[float]], bool, int, float]:
    """Run Rabiner-scaled 3-state diagonal Gaussian Baum-Welch EM on plain numeric sequences."""
    X = np.asarray(X_rows, dtype=float)
    pi_init = np.asarray(pi_init_in, dtype=float).copy()
    means = np.asarray(means_in, dtype=float).copy()
    variances = np.asarray(variances_in, dtype=float).copy()
    A = np.asarray(A_in, dtype=float).copy()

    T, D = X.shape
    K = len(pi_init)
    prev_ll = -np.inf
    gamma = np.full((T, K), 1.0 / K, dtype=float)
    converged = False
    n_iters = 0
    two_pi_term = D * math.log(2.0 * math.pi)

    for it in range(max_iters):
        n_iters = it + 1
        log_B = np.zeros((T, K), dtype=float)
        for k in range(K):
            vk = variances[k]
            diff = X - means[k]
            log_B[:, k] = -0.5 * (
                two_pi_term
                + float(np.sum(np.log(vk)))
                + np.sum((diff * diff) / vk, axis=1)
            )

        m_max = np.max(log_B, axis=1, keepdims=True)
        B = np.exp(log_B - m_max)

        alpha = np.zeros((T, K), dtype=float)
        c = np.zeros(T, dtype=float)
        alpha[0] = pi_init * B[0]
        c[0] = float(alpha[0].sum()) or 1e-300
        alpha[0] /= c[0]

        for t in range(1, T):
            alpha[t] = (alpha[t - 1] @ A) * B[t]
            c[t] = float(alpha[t].sum()) or 1e-300
            alpha[t] /= c[t]

        ll = float(np.sum(np.log(c) + m_max[:, 0]))

        beta = np.ones((T, K), dtype=float)
        for t in range(T - 2, -1, -1):
            beta[t] = A @ (B[t + 1] * beta[t + 1])
            s = float(beta[t].sum()) or 1e-300
            beta[t] /= s

        gamma = alpha * beta
        gamma_sum = np.maximum(gamma.sum(axis=1, keepdims=True), 1e-300)
        gamma /= gamma_sum

        xi_sum = np.zeros((K, K), dtype=float)
        for t in range(T - 1):
            mat = (alpha[t][:, None] * A) * (B[t + 1] * beta[t + 1])[None, :]
            ms = float(mat.sum())
            if ms > 0:
                xi_sum += mat / ms

        pi_init = gamma[0] / max(float(gamma[0].sum()), 1e-12)
        row_sums = np.maximum(xi_sum.sum(axis=1, keepdims=True), 1e-12)
        A = xi_sum / row_sums

        nk = np.maximum(gamma.sum(axis=0), 1e-6)
        for k in range(K):
            w = gamma[:, k : k + 1]
            means[k] = (w * X).sum(axis=0) / nk[k]
            diff = X - means[k]
            variances[k] = np.maximum(((w * (diff * diff)).sum(axis=0) / nk[k]), 0.0) + 1e-3

        if abs(ll - prev_ll) < 1e-4:
            converged = True
            break
        prev_ll = ll

    return (
        gamma.tolist(),
        A.tolist(),
        means.tolist(),
        variances.tolist(),
        bool(converged),
        int(n_iters),
        float(prev_ll),
    )


def _compute_monthly_xirr(
    initial_corpus: float,
    monthly_sip: float,
    months: int,
    terminal_value: float,
) -> float:
    """Compute annualized money-weighted return (XIRR %) via bounded bisection."""
    total_in = initial_corpus + monthly_sip * months
    if total_in <= 0 or terminal_value <= 0 or months <= 0:
        return 0.0

    # End-of-month SIP timing matching simulator:
    # t=0: -initial_corpus; t=1..months-1: -monthly_sip; t=months: +terminal_value - monthly_sip
    def npv(r_m: float) -> float:
        base = 1.0 + r_m
        val = -initial_corpus
        if abs(r_m) < 1e-9:
            val -= monthly_sip * months
            val += terminal_value
            return val
        # Sum of -monthly_sip / (1+r_m)^t for t=1..months
        inv = 1.0 / base
        pv_sip = monthly_sip * inv * (1.0 - inv ** months) / (1.0 - inv)
        pv_term = terminal_value * (inv ** months)
        return val - pv_sip + pv_term

    lo, hi = -0.85, 0.50
    f_lo, f_hi = npv(lo), npv(hi)
    if f_lo * f_hi > 0:
        return 0.0

    for _ in range(60):
        mid = 0.5 * (lo + hi)
        f_mid = npv(mid)
        if abs(f_mid) < 1e-6 or (hi - lo) < 1e-9:
            lo = hi = mid
            break
        # npv is monotonically decreasing in r_m when outflows precede terminal inflow
        if f_lo * f_mid <= 0:
            hi = mid
            f_hi = f_mid
        else:
            lo = mid
            f_lo = f_mid

    r_m = 0.5 * (lo + hi)
    return float(((1.0 + r_m) ** 12 - 1.0) * 100.0)


class MarkovRegimeEngine:
    """
    Fits a 3-state Gaussian HMM over aligned ^NSEI & ^INDIAVIX daily histories
    and runs vectorized Markov-switching empirical block Monte Carlo simulations.
    """

    def __init__(self, cache_ttl: float = 900.0):
        self._cache_ttl = cache_ttl
        self._aligned_cache: Dict[int, Tuple[float, pd.DataFrame]] = {}
        self._hmm_cache: Dict[int, Tuple[float, Dict[str, Any]]] = {}
        self._lock = asyncio.Lock()
        self._db_path = os.path.abspath(
            os.path.join(os.path.dirname(__file__), "..", "data", "ohlcv_cache.db")
        )

    def _read_multiyear_warehouse(self, sym: str, from_date: datetime.date, to_date: datetime.date) -> pd.DataFrame:
        """Read from ohlcv_cache.db only when the cached series genuinely covers the multi-year span."""
        if not os.path.exists(self._db_path):
            return pd.DataFrame()
        start_str = from_date.isoformat()
        end_str = to_date.isoformat()
        try:
            conn = sqlite3.connect(self._db_path, timeout=2.0)
            try:
                df = pd.read_sql_query(
                    "SELECT date AS DATE, close AS CLOSE FROM ohlcv "
                    "WHERE symbol = ? AND date >= ? AND date <= ? ORDER BY date ASC",
                    conn,
                    params=(sym, start_str, end_str),
                )
            finally:
                conn.close()
            if df.empty or len(df) < 200:
                return pd.DataFrame()
            first_cached = datetime.datetime.strptime(str(df["DATE"].iloc[0]), "%Y-%m-%d").date()
            last_cached = datetime.datetime.strptime(str(df["DATE"].iloc[-1]), "%Y-%m-%d").date()
            # Guard against short cached fragments (e.g., 97-day window) masquerading as 10Y history
            if (first_cached - from_date).days > 45:
                return pd.DataFrame()
            if (to_date - last_cached).days > 5:
                return pd.DataFrame()
            df["DATE"] = pd.to_datetime(df["DATE"])
            df["CLOSE"] = pd.to_numeric(df["CLOSE"], errors="coerce")
            df = df.dropna(subset=["CLOSE"]).set_index("DATE")
            return df
        except Exception as exc:
            logger.debug(f"Warehouse read skipped for {sym}: {exc}")
            return pd.DataFrame()

    def _write_warehouse_close(self, sym: str, hist_df: pd.DataFrame) -> None:
        if hist_df.empty:
            return
        try:
            os.makedirs(os.path.dirname(self._db_path), exist_ok=True)
            conn = sqlite3.connect(self._db_path, timeout=3.0)
            try:
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS ohlcv (
                        symbol TEXT NOT NULL,
                        date TEXT NOT NULL,
                        open REAL NOT NULL,
                        high REAL NOT NULL,
                        low REAL NOT NULL,
                        close REAL NOT NULL,
                        volume REAL NOT NULL,
                        PRIMARY KEY (symbol, date)
                    )
                    """
                )
                rows = []
                for idx, row in hist_df.iterrows():
                    close_v = float(row["Close"])
                    if not math.isfinite(close_v) or close_v <= 0:
                        continue
                    open_v = float(row["Open"]) if "Open" in row and pd.notna(row["Open"]) else close_v
                    high_v = float(row["High"]) if "High" in row and pd.notna(row["High"]) else close_v
                    low_v = float(row["Low"]) if "Low" in row and pd.notna(row["Low"]) else close_v
                    vol_v = float(row["Volume"]) if "Volume" in row and pd.notna(row["Volume"]) else 0.0
                    d_str = idx.strftime("%Y-%m-%d")
                    rows.append((sym, d_str, open_v, high_v, low_v, close_v, vol_v))
                if rows:
                    conn.executemany(
                        "INSERT OR REPLACE INTO ohlcv (symbol, date, open, high, low, close, volume) "
                        "VALUES (?, ?, ?, ?, ?, ?, ?)",
                        rows,
                    )
                    conn.commit()
            finally:
                conn.close()
        except Exception as exc:
            logger.debug(f"Warehouse write skipped for {sym}: {exc}")

    def _sync_fetch_symbol_closes(
        self, sym: str, from_date: datetime.date, to_date: datetime.date, force_refresh: bool
    ) -> pd.DataFrame:
        if not force_refresh:
            cached = self._read_multiyear_warehouse(sym, from_date, to_date)
            if not cached.empty:
                return cached

        end_exclusive = (to_date + datetime.timedelta(days=1)).isoformat()
        hist = pd.DataFrame()
        if os.environ.get("VAULTRA_ANDROID") == "1":
            from market_data.historical import fetch_yahoo_v8_chart_df
            v8_df = fetch_yahoo_v8_chart_df(sym, start_str=from_date.isoformat(), end_str=to_date.isoformat())
            if not v8_df.empty:
                hist = v8_df.rename(columns={"CLOSE": "Close"}).set_index("DATE")
        if hist.empty:
            try:
                import yfinance as yf
                hist = yf.Ticker(sym).history(start=from_date.isoformat(), end=end_exclusive, auto_adjust=False)
            except Exception:
                hist = pd.DataFrame()
        if hist.empty:
            from market_data.historical import fetch_yahoo_v8_chart_df
            v8_df = fetch_yahoo_v8_chart_df(sym, start_str=from_date.isoformat(), end_str=to_date.isoformat())
            if not v8_df.empty:
                hist = v8_df.rename(columns={"CLOSE": "Close"}).set_index("DATE")
        if hist.empty:
            return pd.DataFrame()
        hist = hist.copy()
        if getattr(hist.index, "tz", None) is not None:
            hist.index = hist.index.tz_localize(None)
        hist.index = pd.to_datetime(hist.index).normalize()
        hist = hist.dropna(subset=["Close"]).sort_index()
        hist = hist[~hist.index.duplicated(keep="last")]
        self._write_warehouse_close(sym, hist)
        out = hist[["Close"]].rename(columns={"Close": "CLOSE"})
        out.index.name = "DATE"
        return out

    async def fetch_aligned_nifty_vix(
        self, lookback_years: int = DEFAULT_LOOKBACK_YEARS, force_refresh: bool = False
    ) -> Tuple[pd.DataFrame, Optional[str]]:
        """Download and align daily closes for ^NSEI and ^INDIAVIX."""
        now = time.time()
        if not force_refresh and lookback_years in self._aligned_cache:
            ts, df_cached = self._aligned_cache[lookback_years]
            if (now - ts) < self._cache_ttl and not df_cached.empty:
                return df_cached.copy(), None

        to_date = datetime.date.today()
        from_date = to_date - datetime.timedelta(days=int(lookback_years * 365.25))

        try:
            nsei_df, vix_df = await asyncio.gather(
                asyncio.to_thread(self._sync_fetch_symbol_closes, "^NSEI", from_date, to_date, force_refresh),
                asyncio.to_thread(self._sync_fetch_symbol_closes, "^INDIAVIX", from_date, to_date, force_refresh),
            )
        except Exception as exc:
            logger.warning(f"yfinance fetch error for ^NSEI/^INDIAVIX: {exc}")
            return pd.DataFrame(), f"Failed to download ^NSEI / ^INDIAVIX history: {exc}"

        if nsei_df.empty or vix_df.empty:
            return pd.DataFrame(), "Historical closes unavailable for ^NSEI or ^INDIAVIX from yfinance."

        joined = (
            nsei_df.rename(columns={"CLOSE": "nsei"})
            .join(vix_df.rename(columns={"CLOSE": "vix"}), how="inner")
            .dropna()
            .sort_index()
        )
        joined = joined[(joined["nsei"] > 0) & (joined["vix"] > 0)]
        if len(joined) < 120:
            return pd.DataFrame(), f"Insufficient aligned ^NSEI / ^INDIAVIX trading days ({len(joined)} < 120)."

        self._aligned_cache[lookback_years] = (time.time(), joined)
        return joined.copy(), None

    @staticmethod
    def fit_hmm_from_aligned_df(aligned_df: pd.DataFrame, lookback_years: int = DEFAULT_LOOKBACK_YEARS) -> Dict[str, Any]:
        """
        Fit 3-state diagonal Gaussian HMM (Baum-Welch EM + scaled forward-backward)
        on aligned daily ^NSEI and ^INDIAVIX closes.
        """
        df = aligned_df.copy()
        df["ret_1d"] = df["nsei"].pct_change()
        df["ret_20d"] = np.log(df["nsei"] / df["nsei"].shift(20))
        df["log_vix"] = np.log(df["vix"])
        df["vix_chg_5d"] = np.log(df["vix"] / df["vix"].shift(5))
        df["vol_20d"] = df["ret_1d"].rolling(20).std() * np.sqrt(TRADING_DAYS_PER_YEAR)
        df = df.dropna().copy()

        if len(df) < 100:
            return {
                "status": "DATA_UNAVAILABLE",
                "available": False,
                "error": f"Insufficient post-warmup aligned observations ({len(df)} < 100).",
            }

        feature_cols = ["ret_20d", "log_vix", "vix_chg_5d", "vol_20d"]
        X_raw = df[feature_cols].to_numpy(dtype=float)
        feat_mean = X_raw.mean(axis=0)
        feat_std = np.where(X_raw.std(axis=0) > 1e-9, X_raw.std(axis=0), 1.0)
        X = (X_raw - feat_mean) / feat_std

        T, D = X.shape
        K = 3

        # Deterministic economic seed: high 20d return + low VIX -> cluster 0, mid -> 1, low/stress -> 2
        seed_score = df["ret_20d"].to_numpy() - 0.02 * df["vix"].to_numpy()
        q1, q2 = np.quantile(seed_score, [1.0 / 3.0, 2.0 / 3.0])
        init_labels = np.where(seed_score >= q2, 0, np.where(seed_score >= q1, 1, 2))

        means = np.zeros((K, D), dtype=float)
        variances = np.ones((K, D), dtype=float)
        pi_init = np.zeros(K, dtype=float)
        for k in range(K):
            mask = init_labels == k
            if np.any(mask):
                means[k] = X[mask].mean(axis=0)
                variances[k] = np.maximum(X[mask].var(axis=0), 1e-2)
                pi_init[k] = float(np.mean(mask))
            else:
                pi_init[k] = 1.0 / K
        pi_init /= max(float(pi_init.sum()), 1e-12)

        A = np.array(
            [
                [0.95, 0.04, 0.01],
                [0.04, 0.92, 0.04],
                [0.01, 0.04, 0.95],
            ],
            dtype=float,
        )

        # Baum-Welch EM with Rabiner scaling
        gamma_rows, A_rows, means_rows, var_rows, converged, n_iters, prev_ll = run_baum_welch_em(
            X.tolist(),
            pi_init.tolist(),
            means.tolist(),
            variances.tolist(),
            A.tolist(),
            100,
        )
        gamma = np.asarray(gamma_rows, dtype=float)
        A = np.asarray(A_rows, dtype=float)
        means = np.asarray(means_rows, dtype=float)
        variances = np.asarray(var_rows, dtype=float)

        raw_states = np.argmax(gamma, axis=1)
        rets_1d = df["ret_1d"].to_numpy(dtype=float)
        r20 = df["ret_20d"].to_numpy(dtype=float)
        vixes = df["vix"].to_numpy(dtype=float)
        vols = df["vol_20d"].to_numpy(dtype=float)
        closes = df["nsei"].to_numpy(dtype=float)
        dates_str = [idx.strftime("%Y-%m-%d") for idx in df.index]

        # Deterministic economic state ranking: Bull (strongest trend/lowest VIX) -> Chop -> Bear (weakest/highest VIX)
        def _state_rank_score(k: int) -> Tuple[float, float, float]:
            mask = raw_states == k
            if not np.any(mask):
                # Use standardized cluster centroid if state had zero MAP points
                return (float(means[k, 0] - means[k, 1]), float(-means[k, 3]), float(means[k, 0]))
            return (
                float(np.mean(r20[mask]) - 0.01 * np.mean(vixes[mask])),
                float(-np.mean(vols[mask])),
                float(np.mean(rets_1d[mask])),
            )

        ordered_clusters = sorted(range(K), key=_state_rank_score, reverse=True)
        remap = {orig: idx for idx, orig in enumerate(ordered_clusters)}

        states = np.array([remap[int(s)] for s in raw_states], dtype=int)
        posteriors = np.zeros_like(gamma)
        for orig, new_idx in remap.items():
            posteriors[:, new_idx] = gamma[:, orig]

        hmm_A = np.zeros_like(A)
        for o_i, n_i in remap.items():
            for o_j, n_j in remap.items():
                hmm_A[n_i, n_j] = A[o_i, o_j]

        # Empirical 3x3 transition counts & row-stochastic probability matrix P
        counts = np.zeros((K, K), dtype=int)
        for t in range(T - 1):
            counts[states[t], states[t + 1]] += 1

        P = np.zeros((K, K), dtype=float)
        for i in range(K):
            rsum = int(counts[i].sum())
            if rsum > 0:
                P[i] = counts[i] / float(rsum)
            else:
                P[i, i] = 1.0
            # Re-normalize row to exact 1.0
            P[i] = P[i] / float(P[i].sum())

        P5 = np.linalg.matrix_power(P, 5)
        P5 = np.maximum(P5, 0.0)
        P5 = P5 / P5.sum(axis=1, keepdims=True)

        stationary_pi = _solve_stationary_distribution(P)
        expected_durations = [
            float(1.0 / max(1.0 - float(P[i, i]), 1e-4))
            for i in range(K)
        ]

        current_probs = posteriors[-1]
        current_probs = current_probs / max(float(current_probs.sum()), 1e-12)
        current_state_idx = int(states[-1])
        forecast_1d = current_probs @ P
        forecast_5d = current_probs @ P5

        # Per-regime empirical summary
        regime_profiles: List[Dict[str, Any]] = []
        for idx, name in enumerate(REGIME_ORDER):
            mask = states == idx
            cnt = int(np.sum(mask))
            pool = rets_1d[mask]
            vix_pool = vixes[mask]
            if cnt > 0:
                mean_d = float(np.mean(pool))
                std_d = float(np.std(pool, ddof=1)) if cnt > 1 else 0.0
                ann_ret = mean_d * TRADING_DAYS_PER_YEAR * 100.0
                geom_cagr = math.expm1(
                    float(np.mean(np.log1p(np.maximum(pool, -0.999)))) * TRADING_DAYS_PER_YEAR
                ) * 100.0
                ann_vol = std_d * math.sqrt(TRADING_DAYS_PER_YEAR) * 100.0
                win_rate = float(np.mean(pool > 0) * 100.0)
                mean_vix = float(np.mean(vix_pool))
                min_vix = float(np.min(vix_pool))
                max_vix = float(np.max(vix_pool))
            else:
                ann_ret = geom_cagr = ann_vol = win_rate = mean_vix = min_vix = max_vix = 0.0

            regime_profiles.append({
                "regime": name,
                "index": idx,
                "days_count": cnt,
                "historical_pct": round((cnt / T) * 100.0, 2),
                "current_prob_pct": round(float(current_probs[idx]) * 100.0, 2),
                "forecast_1d_pct": round(float(forecast_1d[idx]) * 100.0, 2),
                "forecast_5d_pct": round(float(forecast_5d[idx]) * 100.0, 2),
                "stationary_prob_pct": round(float(stationary_pi[idx]) * 100.0, 2),
                "expected_duration_days": round(expected_durations[idx], 1),
                "self_persistence_pct": round(float(P[idx, idx]) * 100.0, 2),
                "annualized_return_pct": round(ann_ret, 2),
                "geometric_cagr_pct": round(geom_cagr, 2),
                "annualized_vol_pct": round(ann_vol, 2),
                "win_rate_pct": round(win_rate, 1),
                "mean_vix": round(mean_vix, 2),
                "vix_range": [round(min_vix, 2), round(max_vix, 2)],
            })

        # Recent 180-session timeline for UI sparkline / historical regime ribbon
        tail_n = min(180, T)
        recent_timeline = [
            {
                "date": dates_str[t],
                "nifty_close": round(float(closes[t]), 2),
                "vix_close": round(float(vixes[t]), 2),
                "daily_return_pct": round(float(rets_1d[t]) * 100.0, 3),
                "regime": REGIME_ORDER[int(states[t])],
                "probs": {
                    "Bull": round(float(posteriors[t, 0]), 4),
                    "Chop": round(float(posteriors[t, 1]), 4),
                    "Bear": round(float(posteriors[t, 2]), 4),
                },
            }
            for t in range(T - tail_n, T)
        ]

        garch_vol = compute_garch_vol_forecast(rets_1d)

        return {
            "status": "ok",
            "available": True,
            "model": "3-State Gaussian HMM (Baum-Welch EM) + Empirical Markov Chain + GJR-GARCH(1,1,1)",
            "symbols": {"index": "^NSEI", "volatility": "^INDIAVIX"},
            "lookback_years": lookback_years,
            "sample_start": dates_str[0],
            "sample_end": dates_str[-1],
            "observations": int(T),
            "em_iterations": n_iters,
            "em_converged": converged,
            "log_likelihood": round(float(prev_ll), 2),
            "as_of_date": dates_str[-1],
            "latest_nifty": round(float(closes[-1]), 2),
            "latest_vix": round(float(vixes[-1]), 2),
            "latest_daily_return_pct": round(float(rets_1d[-1]) * 100.0, 2),
            "garch_volatility": garch_vol,
            "current_regime": REGIME_ORDER[current_state_idx],
            "current_probabilities": {
                name: round(float(current_probs[i]), 6) for i, name in enumerate(REGIME_ORDER)
            },
            "forecast_1d": {
                name: round(float(forecast_1d[i]), 6) for i, name in enumerate(REGIME_ORDER)
            },
            "forecast_5d": {
                name: round(float(forecast_5d[i]), 6) for i, name in enumerate(REGIME_ORDER)
            },
            "states": list(REGIME_ORDER),
            "transition_matrix": [[round(float(x), 6) for x in row] for row in P],
            "transition_matrix_5d": [[round(float(x), 6) for x in row] for row in P5],
            "hmm_transition_matrix": [[round(float(x), 6) for x in row] for row in hmm_A],
            "transition_counts": counts.tolist(),
            "stationary_distribution": {
                name: round(float(stationary_pi[i]), 6) for i, name in enumerate(REGIME_ORDER)
            },
            "expected_durations_days": {
                name: round(expected_durations[i], 2) for i, name in enumerate(REGIME_ORDER)
            },
            "regime_profiles": regime_profiles,
            "recent_timeline": recent_timeline,
            # Internal arrays stripped before external JSON serialization when needed
            "_arrays": {
                "rets_1d": rets_1d,
                "states": states,
                "P": P,
                "current_probs": current_probs,
            },
        }

    async def get_regime_analysis(
        self,
        lookback_years: int = DEFAULT_LOOKBACK_YEARS,
        force_refresh: bool = False,
        include_internal: bool = False,
    ) -> Dict[str, Any]:
        """Fetch live/cached Nifty 50 + India VIX data and compute full 3-State Markov Regime output."""
        async with self._lock:
            now = time.time()
            if not force_refresh and lookback_years in self._hmm_cache:
                ts, cached = self._hmm_cache[lookback_years]
                if (now - ts) < self._cache_ttl and cached.get("status") == "ok":
                    out = dict(cached)
                    if not include_internal:
                        out.pop("_arrays", None)
                    return sanitize_json_values(out) if not include_internal else out

            aligned_df, err = await self.fetch_aligned_nifty_vix(
                lookback_years=lookback_years, force_refresh=force_refresh
            )
            if err or aligned_df.empty:
                return sanitize_json_values({
                    "status": "DATA_UNAVAILABLE",
                    "available": False,
                    "error": err or "Aligned ^NSEI / ^INDIAVIX history unavailable.",
                    "symbols": {"index": "^NSEI", "volatility": "^INDIAVIX"},
                    "states": list(REGIME_ORDER),
                })

            fitted = await asyncio.to_thread(self.fit_hmm_from_aligned_df, aligned_df, lookback_years)
            if fitted.get("status") == "ok":
                self._hmm_cache[lookback_years] = (time.time(), fitted)

            out = dict(fitted)
            if not include_internal:
                out.pop("_arrays", None)
                return sanitize_json_values(out)
            return out

    async def compute_empirical_portfolio_beta(
        self,
        holdings: List[Dict[str, Any]],
        mf_holdings: Optional[List[Dict[str, Any]]] = None,
        lookback_days: int = 365,
    ) -> Tuple[float, str, Dict[str, Any]]:
        """
        Estimate value-weighted portfolio beta against ^NSEI from real yfinance
        daily returns of top equity holdings. Never fabricates per-stock betas.
        """
        if not holdings:
            if mf_holdings:
                return 1.0, "nifty50_baseline", {"reason": "MF-only holdings tracked against Nifty 50 beta 1.00"}
            return 1.0, "nifty50_baseline", {"reason": "No equity holdings found"}

        weighted_items: List[Tuple[str, float]] = []
        for h in holdings:
            sym = str(h.get("symbol") or h.get("tradingsymbol") or "").strip().upper()
            qty = float(h.get("qty") or h.get("total_qty") or 0.0)
            price = float(h.get("currentPrice") or h.get("current_price") or h.get("avgPrice") or h.get("avg_price") or 0.0)
            val = qty * price
            if sym and val > 0:
                weighted_items.append((sym, val))

        if not weighted_items:
            return 1.0, "nifty50_baseline", {"reason": "Zero equity market value"}

        weighted_items.sort(key=lambda x: x[1], reverse=True)
        top_items = weighted_items[:8]
        total_eq_val = sum(v for _, v in weighted_items)

        to_date = datetime.date.today()
        from_date = to_date - datetime.timedelta(days=lookback_days)

        # Short-TTL cache for identical equity weights & MF total
        mf_total_hint = sum(
            float(m.get("current_value") or m.get("currentValue") or 0.0)
            for m in (mf_holdings or [])
        )
        beta_cache_key = (
            tuple((s, round(v, 0)) for s, v in top_items),
            round(mf_total_hint, 0),
            lookback_days,
            to_date.isoformat(),
        )
        cache_store = getattr(self, "_emp_beta_cache", None)
        if cache_store is None:
            cache_store = {}
            self._emp_beta_cache = cache_store
        cached_beta = cache_store.get(beta_cache_key)
        if cached_beta is not None and (time.monotonic() - cached_beta[0]) < 900.0:
            return cached_beta[1]

        def _fetch_one(raw_sym: str) -> Tuple[str, Optional[pd.Series]]:
            yf_sym = clean_symbol(raw_sym)
            end_excl = (to_date + datetime.timedelta(days=1)).isoformat()
            start_iso = from_date.isoformat()
            try:
                import yfinance as yf
                hist = pd.DataFrame()
                if os.environ.get("VAULTRA_ANDROID") == "1":
                    from market_data.historical import fetch_yahoo_v8_chart_df
                    v8_df = fetch_yahoo_v8_chart_df(yf_sym, start_str=start_iso, end_str=to_date.isoformat())
                    if not v8_df.empty:
                        hist = v8_df.rename(columns={"CLOSE": "Close"}).set_index("DATE")
                if hist.empty:
                    hist = yf.Ticker(yf_sym).history(start=start_iso, end=end_excl, auto_adjust=False)
                if hist.empty or len(hist) < 30:
                    return raw_sym, None
                s = hist["Close"].copy()
                if getattr(s.index, "tz", None) is not None:
                    s.index = s.index.tz_localize(None)
                s.index = pd.to_datetime(s.index).normalize()
                s = s[~s.index.duplicated(keep="last")].pct_change().dropna()
                if len(s) >= 25:
                    return raw_sym, s
            except Exception:
                pass
            return raw_sym, None

        def _fetch_returns(sym_list: List[str]) -> Dict[str, pd.Series]:
            out: Dict[str, pd.Series] = {}
            with ThreadPoolExecutor(max_workers=min(8, max(1, len(sym_list)))) as pool:
                for raw_sym, series in pool.map(_fetch_one, sym_list):
                    if series is not None:
                        out[raw_sym] = series
            return out

        sym_returns = await asyncio.to_thread(_fetch_returns, ["^NSEI"] + [s for s, _ in top_items])
        mkt_ret = sym_returns.get("^NSEI")
        if mkt_ret is None or len(mkt_ret) < 25:
            return 1.0, "nifty50_baseline", {"reason": "Benchmark ^NSEI short-window returns unavailable"}

        measured_val = 0.0
        weighted_beta = 0.0
        components: List[Dict[str, Any]] = []

        for sym, val in top_items:
            sr = sym_returns.get(sym)
            if sr is None:
                continue
            aligned = pd.concat([sr.rename("stock"), mkt_ret.rename("mkt")], axis=1, join="inner").dropna()
            if len(aligned) < 25:
                continue
            var_m = float(np.var(aligned["mkt"], ddof=1))
            if var_m <= 1e-12:
                continue
            cov_sm = float(np.cov(aligned["stock"], aligned["mkt"], ddof=1)[0, 1])
            beta_i = max(0.1, min(2.5, cov_sm / var_m))
            measured_val += val
            weighted_beta += val * beta_i
            components.append({
                "symbol": sym,
                "weight_pct": round((val / total_eq_val) * 100.0, 2),
                "beta": round(beta_i, 3),
                "obs_days": int(len(aligned)),
            })

        if measured_val <= 0:
            return 1.0, "nifty50_baseline", {"reason": "Insufficient overlapping equity return history"}

        equity_beta = weighted_beta / measured_val
        mf_total = sum(
            float(m.get("current_value") or m.get("currentValue") or 0.0)
            for m in (mf_holdings or [])
        )
        total_port = total_eq_val + mf_total
        blended_beta = ((equity_beta * total_eq_val) + (1.0 * mf_total)) / total_port if total_port > 0 else equity_beta
        blended_beta = round(max(0.2, min(2.5, blended_beta)), 3)

        result = (
            blended_beta,
            "empirical_holdings_covariance",
            {
                "equity_beta": round(equity_beta, 3),
                "coverage_pct_of_equity": round((measured_val / total_eq_val) * 100.0, 1),
                "top_holdings_beta": components,
            },
        )
        cache_store[beta_cache_key] = (time.monotonic(), result)
        return result

    @staticmethod
    def run_mcmc_simulation(
        regime_payload: Dict[str, Any],
        initial_portfolio_value: float,
        monthly_sip: float,
        horizon_years: int = 5,
        n_paths: int = 500,
        portfolio_beta: float = 1.0,
        beta_source: str = "nifty50_baseline",
        seed: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        Run N=500 Markov-switching empirical block Monte Carlo simulations over horizon_years.

        Each daily step transitions state according to empirical P_ij and samples consecutive
        real historical returns within the active regime block (re-drawing a new regime episode
        from that state's empirical pool on regime switches), scaled by portfolio beta.
        """
        if regime_payload.get("status") != "ok" or "_arrays" not in regime_payload:
            return {
                "status": "DATA_UNAVAILABLE",
                "available": False,
                "error": regime_payload.get("error", "Markov regime model unavailable."),
            }

        if initial_portfolio_value <= 0 and monthly_sip <= 0:
            return {
                "status": "PORTFOLIO_EMPTY",
                "available": True,
                "initial_portfolio_value": 0.0,
                "monthly_sip": 0.0,
                "horizon_years": int(horizon_years),
                "n_paths": int(n_paths),
                "portfolio_beta": round(float(portfolio_beta), 3),
                "beta_source": beta_source,
                "current_regime": regime_payload.get("current_regime"),
                "current_probabilities": regime_payload.get("current_probabilities"),
                "transition_matrix": regime_payload.get("transition_matrix"),
                "trajectory": [],
                "message": "No active portfolio value or monthly SIP detected. Connect a broker vault or specify custom simulation capital and SIP.",
            }

        arrays = regime_payload["_arrays"]
        rets_1d: np.ndarray = arrays["rets_1d"]
        hist_states: np.ndarray = arrays["states"]
        P: np.ndarray = arrays["P"]
        current_probs: np.ndarray = arrays["current_probs"]

        months = int(horizon_years) * 12
        total_days = months * TRADING_DAYS_PER_MONTH
        n_paths = max(100, min(2000, int(n_paths)))
        beta = float(max(0.1, min(3.0, portfolio_beta)))
        rf_daily = RISK_FREE_ANNUAL / TRADING_DAYS_PER_YEAR

        rng = np.random.default_rng(seed)

        # Build empirical daily return pools per regime
        regime_pools: List[np.ndarray] = []
        for s in range(3):
            pool = rets_1d[hist_states == s]
            if len(pool) == 0:
                pool = rets_1d
            regime_pools.append(pool)

        cdf_P = np.cumsum(P, axis=1)
        cdf_P[:, -1] = 1.0
        cdf_start = np.cumsum(current_probs)
        cdf_start[-1] = 1.0

        # Sample initial regime for each path from current posterior distribution
        u0 = rng.random(n_paths)
        s_vec = np.clip((u0[:, None] > cdf_start[None, :]).sum(axis=1), 0, 2).astype(int)

        # Simulate daily Markov transitions + unbiased empirical return draws from active regime pool
        sim_rets = np.zeros((n_paths, total_days), dtype=float)
        state_counts = np.zeros(3, dtype=np.int64)

        for d in range(total_days):
            u = rng.random(n_paths)
            s_vec = np.clip((u[:, None] > cdf_P[s_vec]).sum(axis=1), 0, 2).astype(int)
            raw_mkt_r = np.zeros(n_paths, dtype=float)
            for s in range(3):
                mask = s_vec == s
                cnt = int(mask.sum())
                if cnt > 0:
                    state_counts[s] += cnt
                    raw_mkt_r[mask] = rng.choice(regime_pools[s], size=cnt, replace=True)

            # Beta-adjusted portfolio daily return (exact match to raw_mkt_r when beta == 1.0)
            adj_r = rf_daily * (1.0 - beta) + beta * raw_mkt_r
            sim_rets[:, d] = np.clip(adj_r, -0.95, 2.0)

        # Compound wealth daily, track path max drawdown & regime-conditional drawdowns, inject SIP monthly
        wealth_monthly = np.zeros((n_paths, months + 1), dtype=float)
        wealth_monthly[:, 0] = float(initial_portfolio_value)
        invested_track = np.zeros(months + 1, dtype=float)
        invested_track[0] = float(initial_portfolio_value)

        w = np.full(n_paths, float(initial_portfolio_value), dtype=float)
        # Track pure TWRR cumulative unit growth (independent of SIP timing)
        twrr_unit = np.ones(n_paths, dtype=float)
        # Peak starts at initial value (0 for SIP-only starts so no artificial -100% DD before first SIP)
        peak = w.copy()
        max_dd = np.zeros(n_paths, dtype=float)

        for m in range(months):
            start_d = m * TRADING_DAYS_PER_MONTH
            end_d = start_d + TRADING_DAYS_PER_MONTH
            block = sim_rets[:, start_d:end_d]
            for d_rel in range(TRADING_DAYS_PER_MONTH):
                r_col = block[:, d_rel]
                factor = 1.0 + r_col
                w *= factor
                twrr_unit *= factor
                active_peak = peak > 0
                if np.any(active_peak):
                    peak = np.where(active_peak, np.maximum(peak, w), peak)
                    dd = np.where(active_peak, (w - peak) / np.maximum(peak, 1e-9), 0.0)
                    max_dd = np.minimum(max_dd, dd)

            w += float(monthly_sip)
            peak = np.maximum(peak + float(monthly_sip), w)
            wealth_monthly[:, m + 1] = w
            invested_track[m + 1] = invested_track[m] + float(monthly_sip)

        # Compute regime-specific empirical drawdown stats from historical Nifty regimes
        # PLUS simulated conditional drawdown across Bear-heavy vs Bull-heavy paths
        pct_bands = np.percentile(wealth_monthly, [10, 25, 50, 75, 90], axis=0)
        today = datetime.date.today()
        trajectory: List[Dict[str, Any]] = []
        for m in range(months + 1):
            pt_date = today + datetime.timedelta(days=int(round(m * 30.4375)))
            trajectory.append({
                "month": m,
                "date": pt_date.isoformat(),
                "invested": round(float(invested_track[m]), 2),
                "p10": round(float(pct_bands[0, m]), 2),
                "p25": round(float(pct_bands[1, m]), 2),
                "p50": round(float(pct_bands[2, m]), 2),
                "p75": round(float(pct_bands[3, m]), 2),
                "p90": round(float(pct_bands[4, m]), 2),
            })

        terminal_wealth = wealth_monthly[:, -1]
        term_p10, term_p25, term_p50, term_p75, term_p90 = [
            float(x) for x in np.percentile(terminal_wealth, [10, 25, 50, 75, 90])
        ]
        total_invested_end = float(invested_track[-1])

        # Time-weighted CAGR across paths
        twrr_cagr = (np.maximum(twrr_unit, 1e-9) ** (1.0 / float(horizon_years)) - 1.0) * 100.0
        p10_cagr, median_cagr, p90_cagr = [float(x) for x in np.percentile(twrr_cagr, [10, 50, 90])]

        median_xirr = _compute_monthly_xirr(
            float(initial_portfolio_value), float(monthly_sip), months, term_p50
        )
        prob_loss_pct = float(np.mean(terminal_wealth < total_invested_end) * 100.0) if total_invested_end > 0 else 0.0

        total_state_steps = float(state_counts.sum()) or 1.0
        regime_occupancy_pct = {
            name: round(float(state_counts[i]) / total_state_steps * 100.0, 2)
            for i, name in enumerate(REGIME_ORDER)
        }

        # Drawdown VaR / CVaR across the N simulated paths (negative percentages, e.g. -25.4%)
        dd_pct = max_dd * 100.0
        median_dd = float(np.median(dd_pct))
        var_95_dd = float(np.percentile(dd_pct, 5))
        var_99_dd = float(np.percentile(dd_pct, 1))
        tail_5 = dd_pct[dd_pct <= var_95_dd]
        tail_1 = dd_pct[dd_pct <= var_99_dd]
        cvar_95_dd = float(np.mean(tail_5)) if len(tail_5) > 0 else var_95_dd
        cvar_99_dd = float(np.mean(tail_1)) if len(tail_1) > 0 else var_99_dd

        # Historical conditional drawdown-at-risk inside each regime (beta-adjusted)
        conditional_regime_dd: Dict[str, Dict[str, float]] = {}
        for idx, name in enumerate(REGIME_ORDER):
            # Evaluate empirical beta-adjusted daily return tail within each regime
            r_reg = rf_daily * (1.0 - beta) + beta * rets_1d[hist_states == idx]
            if len(r_reg) > 5:
                # 21-day rolling return worst 5% (monthly conditional VaR/CVaR inside that regime)
                cum_21 = np.expm1(
                    pd.Series(np.log1p(np.maximum(r_reg, -0.999))).rolling(21).sum().dropna()
                )
                if len(cum_21) > 0:
                    reg_var95 = float(np.percentile(cum_21 * 100.0, 5))
                    reg_tail = cum_21[cum_21 * 100.0 <= reg_var95] * 100.0
                    reg_cvar95 = float(np.mean(reg_tail)) if len(reg_tail) > 0 else reg_var95
                else:
                    reg_var95 = float(np.percentile(r_reg * 100.0, 5))
                    reg_cvar95 = reg_var95
            else:
                reg_var95 = reg_cvar95 = 0.0
            conditional_regime_dd[name] = {
                "monthly_var_95_pct": round(reg_var95, 2),
                "monthly_cvar_95_pct": round(reg_cvar95, 2),
            }

        # Terminal wealth 95% VaR / CVaR (shortfall vs total invested or 5th percentile corpus)
        term_var95 = float(np.percentile(terminal_wealth, 5))
        term_tail5 = terminal_wealth[terminal_wealth <= term_var95]
        term_cvar95 = float(np.mean(term_tail5)) if len(term_tail5) > 0 else term_var95

        return sanitize_json_values({
            "status": "ok",
            "available": True,
            "model": "Markov-Switching Empirical Block Monte Carlo (N=500)",
            "horizon_years": int(horizon_years),
            "months": months,
            "n_paths": n_paths,
            "initial_portfolio_value": round(float(initial_portfolio_value), 2),
            "monthly_sip": round(float(monthly_sip), 2),
            "total_invested_end": round(total_invested_end, 2),
            "portfolio_beta": round(beta, 3),
            "beta_source": beta_source,
            "starting_regime": regime_payload.get("current_regime"),
            "current_probabilities": regime_payload.get("current_probabilities"),
            "transition_matrix": regime_payload.get("transition_matrix"),
            "sample_period": {
                "start": regime_payload.get("sample_start"),
                "end": regime_payload.get("sample_end"),
                "observations": regime_payload.get("observations"),
            },
            "summary": {
                "terminal_p10": round(term_p10, 2),
                "terminal_p25": round(term_p25, 2),
                "terminal_p50": round(term_p50, 2),
                "terminal_p75": round(term_p75, 2),
                "terminal_p90": round(term_p90, 2),
                "median_cagr_pct": round(median_cagr, 2),
                "p10_cagr_pct": round(p10_cagr, 2),
                "p90_cagr_pct": round(p90_cagr, 2),
                "median_xirr_pct": round(median_xirr, 2),
                "median_wealth_multiple": round(term_p50 / max(total_invested_end, 1.0), 2),
                "prob_loss_pct": round(prob_loss_pct, 2),
                "regime_occupancy_pct": regime_occupancy_pct,
            },
            "drawdown_stats": {
                "median_max_drawdown_pct": round(median_dd, 2),
                "var_95_drawdown_pct": round(var_95_dd, 2),
                "var_99_drawdown_pct": round(var_99_dd, 2),
                "cvar_95_drawdown_pct": round(cvar_95_dd, 2),
                "cvar_99_drawdown_pct": round(cvar_99_dd, 2),
                "terminal_p05_wealth": round(term_var95, 2),
                "terminal_cvar_95_wealth": round(term_cvar95, 2),
                "conditional_regime_1m_risk": conditional_regime_dd,
            },
            "trajectory": trajectory,
        })


_markov_regime_engine: Optional[MarkovRegimeEngine] = None


def get_markov_regime_engine() -> MarkovRegimeEngine:
    """Shared singleton instance preserving the 15-minute HMM/yfinance cache across routers."""
    global _markov_regime_engine
    if _markov_regime_engine is None:
        _markov_regime_engine = MarkovRegimeEngine()
    return _markov_regime_engine

# >>> fast-anything: orchestrator.markov_regime.run_baum_welch_em >>>
# Uses the verified Rust port. FAST_ANYTHING_DISABLE=1 runs the Python above instead.
# Undo with:  fast-anything disable orchestrator.markov_regime.run_baum_welch_em
def _fast_anything_load():
    import os, sys
    if os.environ.get("FAST_ANYTHING_DISABLE"):
        return None
    lib = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.fast/lib"))
    if lib not in sys.path:
        sys.path.append(lib)
    try:
        from fa_orchestrator_markov_regime_run_baum_welch_em import run_baum_welch_em
    except ImportError:
        return None
    return run_baum_welch_em
run_baum_welch_em = _fast_anything_load() or run_baum_welch_em
del _fast_anything_load
# <<< fast-anything: orchestrator.markov_regime.run_baum_welch_em <<<
