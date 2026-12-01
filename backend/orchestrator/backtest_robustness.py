"""
backend/orchestrator/backtest_robustness.py

Institutional 6-Test Robustness Battery & Offline Interactive Tearsheet Builder
derived from `vectorbt-expert` & `backtesting-frameworks` quantitative standards:
  1. Monte Carlo Bootstrap Confidence (5th percentile return > 0)
  2. OHLC Noise Perturbation Test (stochastic bar jitter preserving H >= C >= L)
  3. Parameter Neighbor Sensitivity (neighborhood plateau stability)
  4. Entry/Exit Execution Delay Matrix (0..2 bar fill lag resilience)
  5. Cross-Symbol Peer Generalization (same logic across liquid NIFTY peers)
  6. Rolling Period Stability (overlapping multi-year historical sub-windows)
"""
from __future__ import annotations

import asyncio
import datetime
import html as html_lib
import os
import tempfile
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd


NSE_PEER_UNIVERSE: List[str] = [
    "RELIANCE", "HDFCBANK", "INFY", "TCS", "SBIN", "ICICIBANK"
]


def _evaluate_slice(
    engine: Any,
    df_slice: pd.DataFrame,
    bm_df: Optional[pd.DataFrame],
    strategy_type: str,
    params: Dict[str, Any],
    initial_capital: float,
    position_size_pct: float,
    stop_loss_pct: Optional[float],
    target_pct: Optional[float],
    trailing_stop_pct: Optional[float],
    slippage_pct: float,
    brokerage_per_trade: float,
    noise_filter: bool,
    product: str,
    lot_size: int,
    direction: str,
    entry_delay: int = 0,
    exit_delay: int = 0,
) -> Dict[str, Any]:
    """Run signal generation + simulation over an OHLC slice with optional execution delay."""
    sig_df = engine._generate_signals(
        df_slice,
        strategy_type,
        params,
        bm_df=bm_df,
        noise_filter=noise_filter,
        direction=direction,
    )
    if entry_delay > 0 or exit_delay > 0:
        raw_sig = sig_df["signal"].to_numpy(dtype=np.int8)
        b_del = pd.Series(raw_sig == 1, index=sig_df.index).shift(entry_delay).fillna(False)
        s_del = pd.Series(raw_sig == -1, index=sig_df.index).shift(exit_delay).fillna(False)
        sig_df["signal"] = engine._exrem(b_del, s_del, direction=direction)

    trades, eq = engine._simulate_trading(
        df=sig_df,
        initial_capital=initial_capital,
        position_size_pct=position_size_pct,
        stop_loss_pct=stop_loss_pct,
        target_pct=target_pct,
        trailing_stop_pct=trailing_stop_pct,
        slippage_pct=slippage_pct,
        brokerage_per_trade=brokerage_per_trade,
        product=product,
        lot_size=lot_size,
        direction=direction,
    )
    bm_curve = engine._compute_benchmark_curve(bm_df, sig_df, initial_capital)
    m = engine._calculate_metrics(trades, eq, bm_curve, initial_capital)
    return {
        "total_return_pct": float(m.get("total_return_pct", 0.0)),
        "sharpe_ratio": float(m.get("sharpe_ratio", 0.0)),
        "max_drawdown_pct": float(m.get("max_drawdown_pct", 0.0)),
        "total_trades": int(m.get("total_trades", 0)),
        "win_rate": float(m.get("win_rate", 0.0)),
    }


def _neighbor_param_sets(strategy_type: str, params: Dict[str, Any]) -> Tuple[str, List[Dict[str, Any]]]:
    """Build parameter neighborhood around active/default strategy parameters."""
    s = (strategy_type or "ema_cross").lower()
    defaults: Dict[str, Tuple[str, Any, List[Any]]] = {
        "sma_cross": ("fast_period", params.get("fast_period", 20), [-6, -3, 0, 3, 6]),
        "ema_cross": ("fast_period", params.get("fast_period", 9), [-4, -2, 0, 2, 4]),
        "rsi": ("rsi_period", params.get("rsi_period", 14), [-4, -2, 0, 2, 4]),
        "macd": ("fast_period", params.get("fast_period", 12), [-4, -2, 0, 2, 4]),
        "bollinger": ("period", params.get("period", 20), [-6, -3, 0, 3, 6]),
        "supertrend": ("period", params.get("period", 10), [-3, -1, 0, 2, 4]),
        "donchian": ("entry_period", params.get("entry_period", 20), [-6, -3, 0, 4, 8]),
        "dual_momentum": ("lookback", params.get("lookback", 63), [-21, -10, 0, 10, 21]),
        "connors_rsi2": ("oversold", params.get("oversold", 10), [-4, -2, 0, 3, 5]),
        "keltner_squeeze": ("period", params.get("period", 20), [-5, -2, 0, 3, 6]),
        "weinstein_stage": ("medium_period", params.get("medium_period", 30), [-8, -4, 0, 5, 10]),
        "darvas_box": ("box_high_period", params.get("box_high_period", 55), [-15, -7, 0, 7, 15]),
        "chandelier_trend": ("lookback", params.get("lookback", 22), [-6, -3, 0, 4, 8]),
        "sda2": ("derived_period", params.get("derived_period", 3), [-1, 0, 1, 2, 3]),
        "double_momentum": ("mom_length", params.get("mom_length", 12), [-4, -2, 0, 3, 6]),
        "kama_trend": ("er_period", params.get("er_period", 10), [-4, -2, 0, 3, 6]),
    }
    key, base_val, deltas = defaults.get(s, ("lookback", 20, [-6, -3, 0, 3, 6]))
    base_num = int(float(base_val))
    variants: List[Dict[str, Any]] = []
    for d in deltas:
        val = max(2, base_num + int(d))
        p_copy = dict(params)
        p_copy[key] = val
        variants.append(p_copy)
    return key, variants


async def run_robustness_battery(
    engine: Any,
    symbol: str,
    strategy_type: str,
    from_dt: datetime.date,
    to_dt: datetime.date,
    initial_capital: float = 100000.0,
    position_size_pct: float = 100.0,
    stop_loss_pct: Optional[float] = None,
    target_pct: Optional[float] = None,
    trailing_stop_pct: Optional[float] = None,
    slippage_pct: float = 0.05,
    brokerage_per_trade: float = 20.0,
    params: Optional[Dict[str, Any]] = None,
    noise_filter: bool = False,
    product: str = "CNC",
    lot_size: int = 1,
    direction: str = "longonly",
) -> Dict[str, Any]:
    """Execute the full 6-test institutional robustness battery on live market OHLCV history."""
    params = dict(params or {})
    df = await engine.data_service.get_stock_history(symbol, from_dt, to_dt)
    if df.empty or len(df) < 60:
        return {"error": f"Insufficient historical candles for {symbol} (need >= 60 bars)."}
    df = df.dropna(subset=["CLOSE"]).copy()
    bm_df = await engine.data_service.get_index_history("NIFTY 50", from_dt, to_dt)

    # Baseline run for Monte Carlo reference
    base_res = await engine.run_backtest(
        symbol=symbol,
        strategy_type=strategy_type,
        from_date=from_dt.strftime("%Y-%m-%d"),
        to_date=to_dt.strftime("%Y-%m-%d"),
        initial_capital=initial_capital,
        position_size_pct=position_size_pct,
        stop_loss_pct=stop_loss_pct,
        target_pct=target_pct,
        trailing_stop_pct=trailing_stop_pct,
        slippage_pct=slippage_pct,
        brokerage_per_trade=brokerage_per_trade,
        params=params,
        noise_filter=noise_filter,
        preloaded_df=df,
        preloaded_bm_df=bm_df,
        segment="delivery" if product == "CNC" else ("intraday" if product == "MIS" else "futures"),
        direction=direction,
    )
    if "error" in base_res:
        return base_res

    base_ret = float(base_res["metrics"].get("total_return_pct", 0.0))
    mc = base_res.get("monte_carlo", {})
    mc_p5 = float(mc.get("confidence_intervals", {}).get("p5_return", 0.0))
    mc_passed = mc_p5 > 0.0 and int(mc.get("simulations_count", 0)) > 0

    # Test 2: OHLC Noise Perturbation (20 jittered bar paths at +-0.15% keeping H >= C >= L)
    rng = np.random.default_rng(42)
    noise_runs: List[Dict[str, Any]] = []
    close_vals = df["CLOSE"].to_numpy(dtype=float)
    high_vals = (df["HIGH"] if "HIGH" in df else df["CLOSE"]).to_numpy(dtype=float)
    low_vals = (df["LOW"] if "LOW" in df else df["CLOSE"]).to_numpy(dtype=float)
    open_vals = (df["OPEN"] if "OPEN" in df else df["CLOSE"]).to_numpy(dtype=float)
    noise_sigma = 0.0015

    for _ in range(20):
        jitter_df = df.copy()
        nc = close_vals * (1.0 + rng.normal(0.0, noise_sigma, len(close_vals)))
        no = open_vals * (1.0 + rng.normal(0.0, noise_sigma, len(open_vals)))
        nh = np.maximum(high_vals * (1.0 + rng.normal(0.0, noise_sigma, len(high_vals))), np.maximum(nc, no))
        nl = np.minimum(low_vals * (1.0 + rng.normal(0.0, noise_sigma, len(low_vals))), np.minimum(nc, no))
        jitter_df["CLOSE"] = np.maximum(1.0, nc)
        jitter_df["OPEN"] = np.maximum(1.0, no)
        jitter_df["HIGH"] = np.maximum(1.0, nh)
        jitter_df["LOW"] = np.maximum(1.0, nl)
        noise_runs.append(_evaluate_slice(
            engine, jitter_df, bm_df, strategy_type, params, initial_capital, position_size_pct,
            stop_loss_pct, target_pct, trailing_stop_pct, slippage_pct, brokerage_per_trade,
            noise_filter, product, lot_size, direction,
        ))
    noise_prof_pct = round(sum(1 for r in noise_runs if r["total_return_pct"] > 0) / len(noise_runs) * 100.0, 1)
    noise_passed = noise_prof_pct >= 70.0

    # Test 3: Parameter Neighbor Sensitivity
    param_key, variants = _neighbor_param_sets(strategy_type, params)
    neighbor_rows: List[Dict[str, Any]] = []
    for p_var in variants:
        ev = _evaluate_slice(
            engine, df, bm_df, strategy_type, p_var, initial_capital, position_size_pct,
            stop_loss_pct, target_pct, trailing_stop_pct, slippage_pct, brokerage_per_trade,
            noise_filter, product, lot_size, direction,
        )
        ev["param_value"] = p_var.get(param_key)
        neighbor_rows.append(ev)
    param_prof_pct = round(sum(1 for r in neighbor_rows if r["total_return_pct"] > 0) / len(neighbor_rows) * 100.0, 1)
    param_passed = param_prof_pct >= 80.0

    # Test 4: Entry / Exit Execution Delay Matrix (0..2 bars)
    delay_matrix: List[Dict[str, Any]] = []
    for ed in (0, 1, 2):
        for xd in (0, 1, 2):
            ev = _evaluate_slice(
                engine, df, bm_df, strategy_type, params, initial_capital, position_size_pct,
                stop_loss_pct, target_pct, trailing_stop_pct, slippage_pct, brokerage_per_trade,
                noise_filter, product, lot_size, direction, entry_delay=ed, exit_delay=xd,
            )
            ev["entry_delay"] = ed
            ev["exit_delay"] = xd
            delay_matrix.append(ev)
    delay_prof_pct = round(sum(1 for r in delay_matrix if r["total_return_pct"] > 0) / len(delay_matrix) * 100.0, 1)
    d11 = next((r for r in delay_matrix if r["entry_delay"] == 1 and r["exit_delay"] == 1), None)
    delay_passed = bool(d11 and d11["total_return_pct"] > 0 and delay_prof_pct >= 55.0)

    # Test 5: Cross-Symbol Peer Generalization
    peers = [p for p in NSE_PEER_UNIVERSE if p != symbol.upper()][:5]
    peer_dfs = await asyncio.gather(
        *[engine.data_service.get_stock_history(p, from_dt, to_dt) for p in peers],
        return_exceptions=True,
    )
    cross_rows: List[Dict[str, Any]] = []
    for peer, pdf in zip(peers, peer_dfs):
        if isinstance(pdf, Exception) or not isinstance(pdf, pd.DataFrame) or len(pdf) < 60:
            continue
        ev = _evaluate_slice(
            engine, pdf.dropna(subset=["CLOSE"]).copy(), bm_df, strategy_type, params, initial_capital,
            position_size_pct, stop_loss_pct, target_pct, trailing_stop_pct, slippage_pct,
            brokerage_per_trade, noise_filter, product, lot_size, direction,
        )
        ev["symbol"] = peer
        cross_rows.append(ev)
    cross_prof_pct = round(sum(1 for r in cross_rows if r["total_return_pct"] > 0) / len(cross_rows) * 100.0, 1) if cross_rows else 0.0
    cross_passed = bool(cross_rows and cross_prof_pct >= 60.0)

    # Test 6: Rolling Period Stability (overlapping 252-bar windows stepping 126 bars)
    period_rows: List[Dict[str, Any]] = []
    n_bars = len(df)
    win_len = min(252, max(120, n_bars // 2))
    step_len = max(63, win_len // 2)
    idx_start = 0
    while idx_start + win_len <= n_bars:
        sub_df = df.iloc[idx_start:idx_start + win_len].copy()
        ev = _evaluate_slice(
            engine, sub_df, bm_df, strategy_type, params, initial_capital, position_size_pct,
            stop_loss_pct, target_pct, trailing_stop_pct, slippage_pct, brokerage_per_trade,
            noise_filter, product, lot_size, direction,
        )
        ev["window"] = f"{sub_df['DATE'].iloc[0]} → {sub_df['DATE'].iloc[-1]}"
        period_rows.append(ev)
        idx_start += step_len
    period_prof_pct = round(sum(1 for r in period_rows if r["total_return_pct"] > 0) / len(period_rows) * 100.0, 1) if period_rows else 0.0
    period_passed = bool(period_rows and period_prof_pct >= 70.0)

    tests = [
        {
            "id": "monte_carlo",
            "label": "Monte Carlo (5th Pctl > 0%)",
            "threshold": "p5 Return > 0%",
            "measured": f"{mc_p5:+.2f}%",
            "passed": mc_passed,
            "summary": f"1,000 trade-order permutations yield {mc_p5:+.2f}% 5th-percentile return and {float(mc.get('worst_95pct_dd', 0.0)):.2f}% worst-95% DD.",
        },
        {
            "id": "noise_perturbation",
            "label": "OHLC Price Noise Stress (±0.15%)",
            "threshold": ">= 70% profitable",
            "measured": f"{noise_prof_pct:.1f}%",
            "passed": noise_passed,
            "summary": f"{sum(1 for r in noise_runs if r['total_return_pct'] > 0)}/20 jittered bar trajectories remained profitable (avg {np.mean([r['total_return_pct'] for r in noise_runs]):+.2f}% vs base {base_ret:+.2f}%).",
        },
        {
            "id": "param_sensitivity",
            "label": f"Parameter Neighborhood ({param_key})",
            "threshold": ">= 80% neighbors profitable",
            "measured": f"{param_prof_pct:.1f}%",
            "passed": param_passed,
            "summary": f"{sum(1 for r in neighbor_rows if r['total_return_pct'] > 0)}/{len(neighbor_rows)} parameter neighbors produced positive returns.",
        },
        {
            "id": "execution_delay",
            "label": "Entry/Exit Delay Resilience (+1 Bar)",
            "threshold": "+1 delay > 0% & >= 55% grid",
            "measured": f"{d11['total_return_pct']:+.2f}%" if d11 else "0.00%",
            "passed": delay_passed,
            "summary": f"{sum(1 for r in delay_matrix if r['total_return_pct'] > 0)}/9 delayed entry/exit combinations profitable; +1 bar lag yields {d11['total_return_pct']:+.2f}%." if d11 else "Delay grid computed.",
        },
        {
            "id": "cross_symbol",
            "label": "Cross-Symbol NSE Peer Validation",
            "threshold": ">= 60% peers profitable",
            "measured": f"{cross_prof_pct:.1f}%",
            "passed": cross_passed,
            "summary": f"{sum(1 for r in cross_rows if r['total_return_pct'] > 0)}/{len(cross_rows)} NIFTY peers profitable under identical parameters.",
        },
        {
            "id": "period_stability",
            "label": "Rolling Multi-Period Stability",
            "threshold": ">= 70% windows profitable",
            "measured": f"{period_prof_pct:.1f}%",
            "passed": period_passed,
            "summary": f"{sum(1 for r in period_rows if r['total_return_pct'] > 0)}/{len(period_rows)} rolling market windows profitable.",
        },
    ]

    passed_count = sum(1 for t in tests if t["passed"])
    score_pct = round(passed_count / len(tests) * 100.0, 1)
    verdict = "ROBUST" if passed_count >= 5 else ("MODERATE" if passed_count >= 3 else "FRAGILE_DO_NOT_TRADE_LIVE")

    return {
        "status": "success",
        "symbol": symbol,
        "strategy": strategy_type,
        "baseline_return_pct": round(base_ret, 2),
        "scorecard": {
            "passed_count": passed_count,
            "total_tests": len(tests),
            "score_pct": score_pct,
            "verdict": verdict,
        },
        "tests": tests,
        "details": {
            "noise_avg_return_pct": round(float(np.mean([r["total_return_pct"] for r in noise_runs])), 2),
            "noise_avg_sharpe": round(float(np.mean([r["sharpe_ratio"] for r in noise_runs])), 2),
            "param_key": param_key,
            "neighbor_results": neighbor_rows,
            "delay_matrix": delay_matrix,
            "cross_symbol_results": cross_rows,
            "period_stability_results": period_rows,
        },
    }


def build_tearsheet_html(backtest_result: Dict[str, Any]) -> str:
    """
    Build a self-contained offline interactive HTML tearsheet for any completed backtest.
    Uses `openstatz` `ostz.dashboard(...)` if installed in the environment; otherwise renders
    a standalone Vaultra Institutional Tearsheet HTML with inline SVG curves and trade ledger.
    """
    symbol = str(backtest_result.get("symbol", "SYMBOL"))
    strategy = str(backtest_result.get("strategy", "Strategy")).upper()
    eq = backtest_result.get("equity_curve") or []
    bm = backtest_result.get("benchmark_curve") or []
    metrics = backtest_result.get("metrics") or {}
    trades = backtest_result.get("trade_log") or []

    try:
        import openstatz as ostz  # type: ignore

        if len(eq) >= 10:
            eq_s = pd.Series(
                [float(p["portfolio_value"]) for p in eq],
                index=pd.to_datetime([p["date"] for p in eq]),
            )
            rets = eq_s.pct_change().dropna()
            rets.name = f"{strategy} - {symbol}"
            bm_arg = None
            if len(bm) >= 10:
                bm_s = pd.Series(
                    [float(p["benchmark_value"]) for p in bm],
                    index=pd.to_datetime([p["date"] for p in bm]),
                )
                bm_rets = bm_s.pct_change().dropna().reindex(rets.index).fillna(0.0)
                bm_rets.name = "NIFTY 50"
                bm_arg = bm_rets
            with tempfile.NamedTemporaryFile(suffix=".html", delete=False) as tf:
                tmp_path = tf.name
            try:
                ostz.dashboard(
                    rets,
                    benchmark=bm_arg,
                    output=tmp_path,
                    title=f"{strategy} ({symbol}) Tearsheet",
                    open_browser=False,
                )
                with open(tmp_path, "r", encoding="utf-8") as rf:
                    content = rf.read()
                if content and len(content) > 500:
                    return content
            finally:
                if os.path.exists(tmp_path):
                    os.remove(tmp_path)
    except Exception:
        pass

    # Standalone zero-dependency interactive SVG tearsheet HTML fallback
    w, h = 880, 260
    vals = [float(p.get("portfolio_value", 0)) for p in eq] or [float(backtest_result.get("initial_capital", 100000))]
    bvals = [float(p.get("benchmark_value", vals[0])) for p in bm] if bm else []
    all_v = vals + bvals
    v_min, v_max = min(all_v), max(all_v)
    span = max(v_max - v_min, 1.0)

    def _poly(series: List[float]) -> str:
        n = max(len(series) - 1, 1)
        pts = []
        for idx, v in enumerate(series):
            x = 20 + (idx / n) * (w - 40)
            y = 20 + (1.0 - (v - v_min) / span) * (h - 40)
            pts.append(f"{x:.1f},{y:.1f}")
        return " ".join(pts)

    eq_poly = _poly(vals)
    bm_poly = _poly(bvals) if len(bvals) > 1 else ""
    summary_text = html_lib.escape(str(metrics.get("plain_language_summary", "Historical equity & statutory cost evaluation complete.")))

    kpi_items = [
        ("Total Return", f"{metrics.get('total_return_pct', 0)}%"),
        ("NIFTY 50 Benchmark", f"{metrics.get('benchmark_return_pct', 0)}%"),
        ("Alpha vs NIFTY", f"{metrics.get('alpha', 0)}%"),
        ("CAGR", f"{metrics.get('cagr', 0)}%"),
        ("Sharpe Ratio", f"{metrics.get('sharpe_ratio', 0)}"),
        ("Adjusted Sortino", f"{metrics.get('adjusted_sortino', metrics.get('sortino_ratio', 0))}"),
        ("Information Ratio", f"{metrics.get('information_ratio', 0)}"),
        ("Gain-to-Pain Ratio", f"{metrics.get('gain_to_pain_ratio', 0)}"),
        ("Max Drawdown", f"-{metrics.get('max_drawdown_pct', 0)}%"),
        ("Ulcer Index", f"{metrics.get('ulcer_index', 0)}"),
        ("Win Rate", f"{metrics.get('win_rate', 0)}%"),
        ("Profit Factor", f"{metrics.get('profit_factor', 0)}"),
        ("Risk of Ruin", f"{metrics.get('risk_of_ruin_pct', 0)}%"),
        ("Half-Kelly Bet", f"{metrics.get('half_kelly_pct', 0)}%"),
        ("Statutory Fees", f"Rs {metrics.get('total_statutory_fees', 0):,.2f}"),
        ("Total Trades", f"{metrics.get('total_trades', 0)}"),
    ]
    kpi_html = "".join(
        f"<div class='kpi'><span>{html_lib.escape(k)}</span><strong>{html_lib.escape(v)}</strong></div>"
        for k, v in kpi_items
    )
    trade_rows = "".join(
        f"<tr><td>{i+1}</td><td>{html_lib.escape(str(t.get('entry_date','')))}</td><td>{html_lib.escape(str(t.get('exit_date','')))}</td>"
        f"<td>{html_lib.escape(str(t.get('side','BUY')))}</td><td>{t.get('qty',0)}</td>"
        f"<td>{float(t.get('entry_price',0)):.2f}</td><td>{float(t.get('exit_price',0)):.2f}</td>"
        f"<td style='color:{'#10b981' if float(t.get('pnl',0))>=0 else '#f43f5e'}'>{float(t.get('pnl',0)):+.2f}</td>"
        f"<td>{float(t.get('pnl_pct',0)):+.2f}%</td></tr>"
        for i, t in enumerate(trades[-60:])
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>{html_lib.escape(strategy)} · {html_lib.escape(symbol)} Offline Tearsheet</title>
<style>
  body {{ margin: 0; padding: 28px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0b111e; color: #f1f5f9; }}
  .wrap {{ max-width: 1020px; margin: 0 auto; display: flex; flex-direction: column; gap: 20px; }}
  .card {{ background: #11192c; border: 1px solid #23304d; border-radius: 12px; padding: 18px 20px; }}
  h1 {{ margin: 0 0 6px; font-size: 20px; }}
  .sub {{ color: #94a3b8; font-size: 13px; }}
  .kpis {{ display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }}
  .kpi {{ background: #0f1627; border: 1px solid #1e293b; border-radius: 8px; padding: 10px 12px; }}
  .kpi span {{ display: block; font-size: 11px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.04em; }}
  .kpi strong {{ font-size: 16px; color: #f8fafc; font-variant-numeric: tabular-nums; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }}
  th, td {{ padding: 7px 10px; border-bottom: 1px solid #1e293b; text-align: right; }}
  th:nth-child(2), td:nth-child(2), th:nth-child(3), td:nth-child(3), th:nth-child(4), td:nth-child(4) {{ text-align: left; }}
  th {{ color: #94a3b8; font-size: 11px; text-transform: uppercase; }}
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>{html_lib.escape(strategy)} — {html_lib.escape(symbol)}</h1>
      <div class="sub">Period: {html_lib.escape(str(backtest_result.get('from_date','')))} to {html_lib.escape(str(backtest_result.get('to_date','')))} · Offline OpenStatz-Parity Tearsheet · Indian Statutory Fees Included</div>
      <p style="margin:12px 0 0;font-size:13px;line-height:1.5;color:#cbd5e1;">{summary_text}</p>
    </div>
    <div class="card">
      <div class="sub" style="margin-bottom:8px;">Equity Curve (<span style="color:#10b981;">Strategy</span> vs <span style="color:#818cf8;">NIFTY 50</span>)</div>
      <svg viewBox="0 0 {w} {h}" style="width:100%;height:auto;background:#090f1d;border-radius:8px;border:1px solid #1e293b;">
        {f'<polyline fill="none" stroke="#818cf8" stroke-width="1.8" stroke-dasharray="4 3" points="{bm_poly}" />' if bm_poly else ''}
        <polyline fill="none" stroke="#10b981" stroke-width="2.4" points="{eq_poly}" />
      </svg>
    </div>
    <div class="card"><div class="kpis">{kpi_html}</div></div>
    <div class="card">
      <div class="sub" style="margin-bottom:10px;">Executed Trades Ledger (latest {min(len(trades), 60)} of {len(trades)})</div>
      <table><thead><tr><th>#</th><th>Entry</th><th>Exit</th><th>Side</th><th>Qty</th><th>Entry</th><th>Exit</th><th>Net PnL</th><th>Return %</th></tr></thead><tbody>{trade_rows}</tbody></table>
    </div>
  </div>
</body>
</html>"""
