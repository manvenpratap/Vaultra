"""
backend/api/smc.py - Smart Money Concepts (SMC) & Institutional Order Block API.

Exposes:
  - GET /api/smc/scanner: Scans active F&O universe for ranked Order Block & FVG setups
  - GET /api/smc/zones/{symbol}: Returns active and mitigated zones for chart overlay
  - POST /api/smc/scan/{symbol}: On-demand symbol analysis
"""
from __future__ import annotations

import asyncio
import datetime
import logging
from typing import Dict, Any, Tuple
from fastapi import APIRouter, HTTPException, Query, Path
import pandas as pd

from orchestrator.smc_engine import smc_engine, DEFAULT_FO_UNIVERSE
from market_data.historical import HistoricalDataService
from market_data.symbols import clean_symbol, sanitize_json_values

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/smc", tags=["Smart Money Concepts & Order Blocks"])

hist_service = HistoricalDataService()

_SMC_OHLCV_CACHE: Dict[str, Tuple[float, pd.DataFrame]] = {}
_SMC_IN_FLIGHT: Dict[str, asyncio.Future] = {}
SMC_CACHE_TTL = 60.0
SMC_CACHE_MAX = 200


def _evict_smc_cache_if_needed() -> None:
    if len(_SMC_OHLCV_CACHE) <= SMC_CACHE_MAX:
        return
    oldest = sorted(_SMC_OHLCV_CACHE.items(), key=lambda kv: kv[1][0])[: len(_SMC_OHLCV_CACHE) - SMC_CACHE_MAX]
    for k, _ in oldest:
        _SMC_OHLCV_CACHE.pop(k, None)


async def _fetch_symbol_ohlcv(symbol: str, timeframe: str = "15m") -> pd.DataFrame:
    """Fetches authentic OHLCV market history for symbol across requested timeframe with single-flight caching."""
    sym_upper = symbol.upper().strip()
    cache_key = f"{sym_upper}:{timeframe}"
    now = datetime.datetime.now().timestamp()

    if cache_key in _SMC_OHLCV_CACHE:
        ts, cached_df = _SMC_OHLCV_CACHE[cache_key]
        if (now - ts) < SMC_CACHE_TTL and not cached_df.empty:
            return cached_df

    if cache_key in _SMC_IN_FLIGHT:
        return await _SMC_IN_FLIGHT[cache_key]

    loop = asyncio.get_running_loop()
    fut = loop.create_future()
    _SMC_IN_FLIGHT[cache_key] = fut

    tick = clean_symbol(sym_upper)
    if not tick:
        tick = "^NSEI" if sym_upper in ("NIFTY", "NIFTY 50") else ("^NSEBANK" if "BANK" in sym_upper else f"{sym_upper}.NS")

    def _fetch():
        try:
            import yfinance as yf
            t = yf.Ticker(tick)
            if timeframe in ("5m", "15m", "1h", "60m"):
                df = t.history(period="5d", interval=timeframe)
            else:
                df = t.history(period="60d", interval="1d")
            if df.empty:
                return pd.DataFrame()
            df = df.reset_index()
            dt_col = "Datetime" if "Datetime" in df.columns else "Date"
            df["timestamp"] = df[dt_col].astype(str)
            return pd.DataFrame(df[["timestamp", "Open", "High", "Low", "Close", "Volume"]].dropna().copy())
        except Exception as e:
            logger.debug(f"Error fetching OHLCV for {symbol} ({tick}): {e}")
            return pd.DataFrame()

    try:
        res_df = await asyncio.to_thread(_fetch)
        if not res_df.empty:
            _evict_smc_cache_if_needed()
            _SMC_OHLCV_CACHE[cache_key] = (now, res_df)
        if not fut.done():
            fut.set_result(res_df)
        return res_df
    except Exception:
        empty_df = pd.DataFrame()
        if not fut.done():
            fut.set_result(empty_df)
        return empty_df
    finally:
        _SMC_IN_FLIGHT.pop(cache_key, None)


@router.get("/scanner")
async def get_smc_scanner(
    timeframe: str = Query("15m", pattern="^(5m|15m|1h|1d)$"),
    direction: str = Query("ALL", pattern="^(ALL|BULLISH|BEARISH)$"),
    setup_type: str = Query("ALL", pattern="^(ALL|ORDER_BLOCK|FVG|SWEEP)$"),
    min_score: float = Query(50.0, ge=0.0, le=100.0),
) -> Dict[str, Any]:
    """Scans NSE F&O universe for active institutional Order Blocks and Fair Value Gaps."""
    target_symbols = DEFAULT_FO_UNIVERSE[:16]  # Focus on top 16 liquid leaders for speed

    # Fetch data concurrently across symbols
    async def fetch_and_analyze(sym: str):
        df = await _fetch_symbol_ohlcv(sym, timeframe)
        return sym, df

    tasks = [fetch_and_analyze(s) for s in target_symbols]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    data_map: Dict[str, pd.DataFrame] = {}
    for res in results:
        if isinstance(res, tuple):
            sym, df = res
            data_map[sym] = df

    def provider(sym: str, tf: str) -> pd.DataFrame:
        return data_map.get(sym, pd.DataFrame())

    ranked_setups = smc_engine.scan_universe(
        symbols=target_symbols,
        timeframe=timeframe,
        direction=direction,
        setup_type=setup_type,
        min_score=min_score,
        data_provider_func=provider,
    )

    return sanitize_json_values({
        "status": "success",
        "timeframe": timeframe,
        "direction_filter": direction,
        "setup_filter": setup_type,
        "total_setups": len(ranked_setups),
        "setups": ranked_setups,
        "timestamp": datetime.datetime.now().isoformat(),
    })


@router.get("/zones/{symbol}")
async def get_smc_zones(
    symbol: str = Path(..., max_length=20, pattern=r"^[A-Za-z0-9_ -]+$"),
    timeframe: str = Query("15m", pattern="^(5m|15m|1h|1d)$"),
) -> Dict[str, Any]:
    """Returns detected Order Blocks, Fair Value Gaps, and Structure Points for a symbol."""
    df = await _fetch_symbol_ohlcv(symbol, timeframe)
    if df.empty:
        raise HTTPException(status_code=404, detail=f"No market data available for {symbol}")

    analysis = smc_engine.analyze_dataframe(df, symbol, timeframe)

    return sanitize_json_values({
        "status": "success",
        "symbol": symbol,
        "timeframe": timeframe,
        "last_price": analysis.last_price,
        "bias": analysis.bias,
        "order_blocks": analysis.order_blocks,
        "fair_value_gaps": analysis.fair_value_gaps,
        "liquidity_sweeps": analysis.liquidity_sweeps,
        "structure_points": analysis.structure_points,
        "vwap": analysis.vwap,
        "last_structure_event": analysis.last_structure_event,
        "active_setups_count": analysis.active_setups_count,
        "top_setup_score": analysis.top_setup_score,
        "timestamp": datetime.datetime.now().isoformat(),
    })


@router.post("/scan/{symbol}")
async def scan_symbol_now(
    symbol: str = Path(..., max_length=20, pattern=r"^[A-Za-z0-9_ -]+$"),
    timeframe: str = Query("15m", pattern="^(5m|15m|1h|1d)$"),
) -> Dict[str, Any]:
    """Forces an immediate recalculation and returns active zones."""
    return await get_smc_zones(symbol=symbol, timeframe=timeframe)
