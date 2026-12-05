"""
Self-contained regression suite covering the Market-Lab 4-pillar integration:
1. Bridge helpers (news tagging, Market-Lab store status, 20 NSE thematic baskets).
2. All 11 vectorized Market-Lab strategies inside BacktestEngine + Swing Radar + Adaptive Rotation.
3. Intraday Sector Rotation Replay snapshot buffer.
4. SMC Engine FVG lifecycle states (UNTOUCHED/TOUCHED/FILLED), PDH/PDL Liquidity Sweeps, & VWAP.
"""
from __future__ import annotations

import asyncio
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from orchestrator.backtest_engine import BacktestEngine
from orchestrator.market_lab_bridge import (
    NSE_THEMATIC_SECTORS,
    classify_news_event_tag,
    get_backfill_status,
)
from orchestrator.market_lab_strategies import (
    MARKET_LAB_EXIT_RULES,
    MARKET_LAB_STRATEGY_CATALOG,
    MARKET_LAB_STRATEGY_IDS,
    apply_market_lab_exit_rule,
    compute_market_lab_signal,
    get_adaptive_rotation_report,
    get_market_lab_swing_radar,
)
from orchestrator.sector_rotation import (
    NSESectorRotationEngine,
    SectorRotationReport,
    SectorRRGDetail,
)
from orchestrator.smc_engine import SMCEngine


def _build_trending_daily_df(n: int = 280) -> pd.DataFrame:
    idx = pd.bdate_range("2025-01-01", periods=n)
    base = 1000.0 + np.cumsum(np.sin(np.linspace(0, 18, n)) * 4.0 + 1.2)
    high = base + 12.0 + np.abs(np.cos(np.arange(n))) * 6.0
    low = base - 10.0 - np.abs(np.sin(np.arange(n))) * 4.0
    open_p = base - 2.0
    vol = 500000.0 + (np.arange(n) % 11) * 85000.0
    # Inject a tight VCP / pocket-pivot surge near the tail
    vol[-3:] *= 2.8
    base[-2:] += 35.0
    high[-2:] = base[-2:] + 8.0
    return pd.DataFrame(
        {
            "DATE": [d.strftime("%Y-%m-%d") for d in idx],
            "OPEN": open_p,
            "HIGH": high,
            "LOW": low,
            "CLOSE": base,
            "VOLUME": vol,
        },
        index=idx,
    )


def test_news_tagging_and_thematic_baskets():
    assert classify_news_event_tag("TCS Q4 consolidated net profit rises 11% YoY") == "RESULTS"
    assert classify_news_event_tag("RBI MPC holds repo rate steady, SEBI updates F&O norms") == "POLICY"
    assert classify_news_event_tag("Reliance expands retail footprint in Tier-2 cities") == "NEWS"
    assert len(NSE_THEMATIC_SECTORS) == 20, f"Expected 20 NSE thematic baskets, got {len(NSE_THEMATIC_SECTORS)}"
    status = get_backfill_status()
    assert isinstance(status, dict) and "daily_symbols" in status
    print("PASS: test_news_tagging_and_thematic_baskets")


def test_all_market_lab_strategy_signals_and_backtest():
    assert len(MARKET_LAB_STRATEGY_CATALOG) == 11
    df = _build_trending_daily_df()
    bm_df = df.copy()
    bm_df["CLOSE"] = bm_df["CLOSE"] * 0.92  # outperforming benchmark

    for strat_id in MARKET_LAB_STRATEGY_IDS:
        buy, sell = compute_market_lab_signal(df, strat_id, {}, bm_df=bm_df)
        assert isinstance(buy, pd.Series) and len(buy) == len(df)
        assert isinstance(sell, pd.Series) and len(sell) == len(df)
        assert buy.dtype == bool and sell.dtype == bool

    engine = BacktestEngine()
    res = asyncio.run(
        engine.run_backtest(
            symbol="TESTSYM",
            strategy_type="pocket_pivot",
            preloaded_df=df,
            preloaded_bm_df=bm_df,
            initial_capital=100000.0,
        )
    )
    assert res.get("status") == "success", f"Unexpected backtest result: {res}"
    assert "metrics" in res and "equity_curve" in res

    # Verify all 7 Market-Lab Exit Rules run cleanly in zero-lookahead order
    assert len(MARKET_LAB_EXIT_RULES) == 7
    buy_raw, sell_raw = compute_market_lab_signal(df, "pocket_pivot", {}, bm_df=bm_df)
    for rule_id in MARKET_LAB_EXIT_RULES:
        eb, es = apply_market_lab_exit_rule(df, buy_raw, sell_raw, rule_id)
        assert isinstance(eb, pd.Series) and isinstance(es, pd.Series) and len(eb) == len(df)
        res_exit = asyncio.run(
            engine.run_backtest(
                symbol="TESTSYM",
                strategy_type="vcp_break",
                params={"exit_rule": rule_id},
                preloaded_df=df,
                preloaded_bm_df=bm_df,
                initial_capital=100000.0,
            )
        )
        assert res_exit.get("status") == "success"
    print("PASS: test_all_market_lab_strategy_signals_and_backtest")


def test_swing_radar_and_adaptive_rotation_store():
    radar = get_market_lab_swing_radar(limit=10)
    assert radar.get("status") in ("success", "partial", "unavailable")
    assert "backfill" in radar and "regime" in radar
    rot = get_adaptive_rotation_report()
    assert rot.get("status") in ("success", "unavailable")
    print("PASS: test_swing_radar_and_adaptive_rotation_store")


def test_sector_intraday_replay():
    eng = NSESectorRotationEngine()
    rep = SectorRotationReport(
        as_of_date="2026-12-04",
        benchmark="NIFTY 50",
        cyclical_vs_defensive_tilt=0.4,
        tilt_label="CYCLICAL_LEADERSHIP",
        tilt_reason="IT & Metals leading",
        leading_sectors=["NIFTY IT"],
        improving_sectors=[],
        weakening_sectors=[],
        lagging_sectors=["NIFTY BANK"],
        sectors=[
            SectorRRGDetail(
                key="IT", label="NIFTY IT", ticker="^CNXIT", group="defensive",
                current_price=42000.0, change_pct=0.4, rs_ratio=100.5, rs_momentum=100.2,
                quadrant="LEADING", dma50_distance_pct=2.5, dma200_distance_pct=6.1, score=72.0, weeks_in_quadrant=3, tail=[],
            ),
            SectorRRGDetail(
                key="BANK", label="NIFTY BANK", ticker="^NSEBANK", group="financial",
                current_price=52000.0, change_pct=-0.2, rs_ratio=99.8, rs_momentum=99.5,
                quadrant="LAGGING", dma50_distance_pct=-1.2, dma200_distance_pct=1.1, score=41.0, weeks_in_quadrant=2, tail=[],
            ),
        ],
    )
    eng._record_intraday_snapshot(rep)
    eng._intraday_snaps.append({
        "ts": eng._intraday_snaps[-1]["ts"] + 300.0,
        "time": "10:15",
        "sectors": {
            "IT": {"label": "NIFTY IT", "change_pct": 1.6, "rs_ratio": 101.8, "rs_momentum": 101.1, "quadrant": "LEADING"},
            "BANK": {"label": "NIFTY BANK", "change_pct": -0.8, "rs_ratio": 99.1, "rs_momentum": 98.9, "quadrant": "LAGGING"},
        },
    })
    replay = eng.get_intraday_replay()
    assert len(replay["thematic_baskets"]) == 20
    assert replay["snapshot_count"] >= 2
    movers = {m["key"]: m for m in replay["intraday_movers"]}
    assert movers["IT"]["delta_pct"] == 1.2
    print("PASS: test_sector_intraday_replay")


def test_smc_fvg_lifecycle_and_liquidity_sweeps():
    # Two sessions: session 1 high=110 low=95; session 2 opens with OR, sweeps above 110 & closes 109 (BEARISH PDH_REJECT)
    rows = []
    # Day 1: 12 bars
    for i in range(12):
        hi = 110.0 if i == 6 else 104.0
        lo = 95.0 if i == 3 else 100.0
        rows.append({
            "timestamp": f"2026-12-03 {9 + (15 + i * 15) // 60:02d}:{(15 + i * 15) % 60:02d}:00+05:30",
            "Open": 101.0,
            "High": hi,
            "Low": lo,
            "Close": 102.0,
            "Volume": 10000.0,
        })
    # Day 2: 6 bars, with Bullish FVG (bars 12..14) that stays UNTOUCHED, then sweeps above PDH=110 and closes below 110
    day2 = [
        ("2026-12-04 09:15:00+05:30", 102.0, 103.0, 101.0, 102.5, 15000.0),
        ("2026-12-04 09:30:00+05:30", 102.5, 106.5, 102.5, 106.0, 30000.0),
        ("2026-12-04 09:45:00+05:30", 106.0, 109.5, 105.5, 109.0, 28000.0),  # creates untouched FVG (103.0..105.5)
        ("2026-12-04 10:00:00+05:30", 109.0, 111.5, 108.0, 109.2, 42000.0),  # pierces PDH 110.0 -> closes 109.2 (BEARISH PDH sweep)
        ("2026-12-04 10:15:00+05:30", 109.2, 109.6, 106.5, 107.0, 22000.0),
        ("2026-12-04 10:30:00+05:30", 107.0, 108.0, 106.0, 107.2, 18000.0),
    ]
    for ts, o, h, l_v, c, v in day2:
        rows.append({"timestamp": ts, "Open": o, "High": h, "Low": l_v, "Close": c, "Volume": v})

    df = pd.DataFrame(rows)
    smc = SMCEngine(swing_lookback=2)
    res = smc.analyze_dataframe(df, "TESTPDH", "15m")
    assert res.vwap is not None and res.vwap > 100.0
    assert any(f.get("lifecycle") in ("UNTOUCHED", "TOUCHED", "FILLED") for f in res.fair_value_gaps)
    assert any(s.get("level_name") == "PDH" and s.get("direction") == "BEARISH" for s in res.liquidity_sweeps)

    ranked_sweeps = smc.scan_universe(
        symbols=["TESTPDH"],
        timeframe="15m",
        setup_type="SWEEP",
        min_score=50.0,
        data_provider_func=lambda _s, _t: df,
    )
    assert len(ranked_sweeps) >= 1 and ranked_sweeps[0]["setup_type"] == "SWEEP"
    print("PASS: test_smc_fvg_lifecycle_and_liquidity_sweeps")


def test_api_schema_and_routes():
    from api.backtest import (
        get_preset_strategies,
        get_market_lab_swing_signals,
        get_market_lab_adaptive_rotation,
        get_symbol_strategy_inspector,
        get_market_lab_backfill_status,
    )
    from api.market_intel import get_market_lab_status, get_sector_rotation_replay

    strats_payload = asyncio.run(get_preset_strategies())
    ids = {s["id"] for s in strats_payload.get("strategies", [])}
    assert "pocket_pivot" in ids and "vcp_break" in ids and "vwap_reclaim" in ids

    status_payload = asyncio.run(get_market_lab_status())
    assert "daily_symbols" in status_payload.get("backfill", {})

    bf_payload = asyncio.run(get_market_lab_backfill_status())
    assert bf_payload.get("target_symbols") == 515

    insp_payload = asyncio.run(get_symbol_strategy_inspector(symbol="RELIANCE", strategy_id="vcp_break"))
    assert insp_payload.get("status") in ("success", "unavailable")
    if insp_payload.get("status") == "success":
        assert "setup" in insp_payload and "market_filter" in insp_payload and "historical_stats" in insp_payload

    replay_payload = asyncio.run(get_sector_rotation_replay())
    assert len(replay_payload.get("thematic_baskets", [])) == 20
    assert "sector_bubbles" in replay_payload and "fno_trajectories" in replay_payload

    swing_payload = asyncio.run(get_market_lab_swing_signals(limit=10, force_refresh=False))
    assert swing_payload.get("status") in ("success", "partial", "unavailable")

    rot_payload = asyncio.run(get_market_lab_adaptive_rotation(force_refresh=False))
    assert rot_payload.get("status") in ("success", "unavailable")
    print("PASS: test_api_schema_and_routes")


if __name__ == "__main__":
    test_news_tagging_and_thematic_baskets()
    test_all_market_lab_strategy_signals_and_backtest()
    test_swing_radar_and_adaptive_rotation_store()
    test_sector_intraday_replay()
    test_smc_fvg_lifecycle_and_liquidity_sweeps()
    test_api_schema_and_routes()
    print("ALL MARKET-LAB INTEGRATION TESTS PASSED!")
