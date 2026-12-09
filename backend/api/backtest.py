"""
backend/api/backtest.py - Strategy Backtesting REST API.

Provides endpoints to run quantitative backtests, query preset strategies,
execute multi-strategy comparisons, and return institutional metrics,
equity curves, Monte Carlo resamplings, and walk-forward evaluations.
"""
from __future__ import annotations

import asyncio
import logging
from typing import Dict, Any, Optional, List
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException, Query

from orchestrator.backtest_engine import BacktestEngine
from orchestrator.market_lab_strategies import (
    MARKET_LAB_STRATEGY_CATALOG,
    get_adaptive_rotation_report,
    get_market_lab_swing_radar,
    get_symbol_swing_inspector,
)
from orchestrator.market_lab_bridge import get_backfill_status
from orchestrator.universe_backtest_manager import UniverseBacktestManager

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/backtest", tags=["Strategy Backtest Engine"])

backtest_engine = BacktestEngine()
universe_manager = UniverseBacktestManager(backtest_engine)


class BacktestRunRequest(BaseModel):
    symbol: str = Field("RELIANCE", description="NSE Tradingsymbol or Index (e.g. RELIANCE, TCS, NIFTY 50)")
    strategy_type: str = Field("sma_cross", description="sma_cross, ema_cross, rsi, macd, bollinger, supertrend, donchian, dual_momentum, connors_rsi2, keltner_squeeze, weinstein_stage, darvas_box, chandelier_trend")
    from_date: Optional[str] = Field(None, description="Start date YYYY-MM-DD")
    to_date: Optional[str] = Field(None, description="End date YYYY-MM-DD")
    initial_capital: float = Field(100000.0, description="Initial investment capital in INR")
    position_size_pct: float = Field(100.0, description="% of available cash per trade")
    stop_loss_pct: Optional[float] = Field(None, description="Stop loss percentage (e.g. 5.0 for 5%)")
    target_pct: Optional[float] = Field(None, description="Take profit target percentage (e.g. 10.0 for 10%)")
    trailing_stop_pct: Optional[float] = Field(None, description="Trailing stop percentage from highest favorable price")
    breakeven_trigger_pct: Optional[float] = Field(None, description="Move stop to breakeven once unrealized gain reaches this %")
    fill_model: str = Field("conservative_stop_first", description="conservative_stop_first or optimistic_target_first")
    slippage_pct: float = Field(0.05, description="Slippage percentage per trade")
    brokerage_per_trade: float = Field(20.0, description="Brokerage fee per trade in INR")
    noise_filter: bool = Field(False, description="Enable automated noise and whipsaw reduction filter")
    segment: str = Field("delivery", description="delivery, intraday, futures, options")
    direction: str = Field("longonly", description="longonly, shortonly, both")
    params: Dict[str, Any] = Field(default_factory=dict, description="Strategy-specific indicator parameters")
    acceptance_gates: Optional[Dict[str, Any]] = Field(None, description="Optional acceptance gate locks for robustness gauntlet")


class InferStrategyRequest(BaseModel):
    symbol: str = Field("NIFTY 50", description="NSE Tradingsymbol or Index (e.g. RELIANCE, TCS, NIFTY 50)")
    from_date: Optional[str] = Field(None, description="Start date YYYY-MM-DD")
    to_date: Optional[str] = Field(None, description="End date YYYY-MM-DD")
    initial_capital: float = Field(100000.0, description="Initial investment capital in INR")
    noise_filter: bool = Field(True, description="Enable automated noise and whipsaw reduction")


class CompareRequest(BaseModel):
    symbol: str = Field("RELIANCE", description="NSE Tradingsymbol or Index")
    from_date: Optional[str] = Field(None, description="Start date YYYY-MM-DD")
    to_date: Optional[str] = Field(None, description="End date YYYY-MM-DD")
    initial_capital: float = Field(100000.0, description="Initial investment capital in INR")
    strategy_types: Optional[List[str]] = Field(None, description="List of strategy IDs to compare")


class OptimizeRequest(BaseModel):
    symbol: str = Field("RELIANCE", description="NSE Tradingsymbol or Index")
    strategy_type: str = Field("ema_cross", description="Strategy ID to optimize")
    from_date: Optional[str] = Field(None, description="Start date YYYY-MM-DD")
    to_date: Optional[str] = Field(None, description="End date YYYY-MM-DD")
    initial_capital: float = Field(100000.0, description="Initial investment capital in INR")
    stop_loss_pct: Optional[float] = Field(None)
    target_pct: Optional[float] = Field(None)
    trailing_stop_pct: Optional[float] = Field(None)
    slippage_pct: float = Field(0.05)
    brokerage_per_trade: float = Field(20.0)
    segment: str = Field("delivery")
    direction: str = Field("longonly")
    is_split_pct: float = Field(70.0, description="In-Sample % split for automatic Out-of-Sample validation")
    acceptance_gates: Optional[Dict[str, Any]] = Field(None, description="Optional acceptance gate locks for Worker Farm matrix")


class UniverseStartRequest(BaseModel):
    instruments: Optional[List[str]] = Field(None, description="List of instruments or indices to backtest. Defaults to core universe.")
    strategies: Optional[List[str]] = Field(None, description="List of strategy IDs to run. Defaults to all 13 expert models.")
    from_date: Optional[str] = Field(None, description="Start date YYYY-MM-DD")
    to_date: Optional[str] = Field(None, description="End date YYYY-MM-DD")
    initial_capital: float = Field(100000.0, description="Initial investment capital in INR")


@router.post("/run")
async def run_backtest(req: BacktestRunRequest):
    """Executes quantitative strategy backtest simulation on historical OHLCV candles with Zero Look-Ahead Bias."""
    try:
        res = await backtest_engine.run_backtest(
            symbol=req.symbol,
            strategy_type=req.strategy_type,
            from_date=req.from_date,
            to_date=req.to_date,
            initial_capital=req.initial_capital,
            position_size_pct=req.position_size_pct,
            stop_loss_pct=req.stop_loss_pct,
            target_pct=req.target_pct,
            trailing_stop_pct=req.trailing_stop_pct,
            breakeven_trigger_pct=req.breakeven_trigger_pct,
            fill_model=req.fill_model,
            slippage_pct=req.slippage_pct,
            brokerage_per_trade=req.brokerage_per_trade,
            params=req.params,
            noise_filter=req.noise_filter,
            segment=req.segment,
            direction=req.direction,
            acceptance_gates=req.acceptance_gates,
        )
        if "error" in res:
            raise HTTPException(status_code=400, detail=res["error"])
        return res
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Backtest execution error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Backtest execution failed: {str(e)}")


@router.post("/infer")
async def infer_strategy_endpoint(req: InferStrategyRequest):
    """
    Automated Quantitative Strategy & Regime Inference Engine:
    Diagnoses asset regime, trend persistence, and Kaufman Noise Ratio.
    Evaluates all 13 institutional models with whipsaw noise suppression.
    Quantifies Walk-Forward Efficiency (WFE) to discard overfitted candidates.
    Returns the mathematically optimal, highest probability profitable strategy.
    """
    try:
        res = await backtest_engine.infer_best_strategy(
            symbol=req.symbol,
            from_date=req.from_date,
            to_date=req.to_date,
            initial_capital=req.initial_capital,
            noise_filter=req.noise_filter
        )
        if "error" in res:
            raise HTTPException(status_code=400, detail=res["error"])
        return res
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Strategy inference failed for {req.symbol}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Strategy inference failed: {str(e)}")


@router.post("/compare")
async def compare_strategies_endpoint(req: CompareRequest):
    """Executes multi-strategy comparison on the same ticker and returns side-by-side leaderboard."""
    try:
        res = await backtest_engine.compare_strategies(
            symbol=req.symbol,
            from_date=req.from_date,
            to_date=req.to_date,
            initial_capital=req.initial_capital,
            strategy_types=req.strategy_types
        )
        return res
    except Exception as e:
        logger.error(f"Strategy compare error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Strategy comparison failed: {str(e)}")


@router.post("/optimize")
async def optimize_parameters_endpoint(req: OptimizeRequest):
    """Runs 2D parameter grid optimization with Deflated Sharpe Ratio (DSR) & NIFTY 50 benchmark."""
    try:
        res = await backtest_engine.optimize_parameters(
            symbol=req.symbol,
            strategy_type=req.strategy_type,
            from_date=req.from_date,
            to_date=req.to_date,
            initial_capital=req.initial_capital,
            stop_loss_pct=req.stop_loss_pct,
            target_pct=req.target_pct,
            trailing_stop_pct=req.trailing_stop_pct,
            slippage_pct=req.slippage_pct,
            brokerage_per_trade=req.brokerage_per_trade,
            segment=req.segment,
            direction=req.direction,
            is_split_pct=req.is_split_pct,
            acceptance_gates=req.acceptance_gates,
        )
        if "error" in res:
            raise HTTPException(status_code=400, detail=res["error"])
        return res
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Optimization error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


class DirectionCompareRequest(BaseModel):
    symbol: str = Field("RELIANCE")
    strategy_type: str = Field("ema_cross")
    from_date: Optional[str] = Field(None)
    to_date: Optional[str] = Field(None)
    initial_capital: float = Field(100000.0)
    segment: str = Field("delivery")
    params: Dict[str, Any] = Field(default_factory=dict)


@router.post("/compare-directions")
async def compare_directions_endpoint(req: DirectionCompareRequest):
    """Compare Long-Only vs Short-Only vs Long+Short on the same symbol and strategy."""
    res = await backtest_engine.compare_directions(
        symbol=req.symbol,
        strategy_type=req.strategy_type,
        from_date=req.from_date,
        to_date=req.to_date,
        initial_capital=req.initial_capital,
        segment=req.segment,
        params=req.params,
    )
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res


@router.post("/robustness")
async def run_robustness_endpoint(req: BacktestRunRequest):
    """Executes all 6 vectorbt-expert institutional robustness tests (MC, OHLC Noise, Param Neighbor, Delay, Cross-Symbol, Period Stability)."""
    try:
        res = await backtest_engine.run_robustness_suite(
            symbol=req.symbol,
            strategy_type=req.strategy_type,
            from_date=req.from_date,
            to_date=req.to_date,
            initial_capital=req.initial_capital,
            position_size_pct=req.position_size_pct,
            stop_loss_pct=req.stop_loss_pct,
            target_pct=req.target_pct,
            trailing_stop_pct=req.trailing_stop_pct,
            slippage_pct=req.slippage_pct,
            brokerage_per_trade=req.brokerage_per_trade,
            params=req.params,
            noise_filter=req.noise_filter,
            segment=req.segment,
            direction=req.direction,
            acceptance_gates=req.acceptance_gates,
        )
        if "error" in res:
            raise HTTPException(status_code=400, detail=res["error"])
        return res
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Robustness suite error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/tearsheet-html")
async def tearsheet_html_endpoint(req: BacktestRunRequest):
    """Generate a self-contained offline OpenStatz-parity HTML tearsheet report."""
    try:
        res = await backtest_engine.generate_tearsheet_html(
            symbol=req.symbol,
            strategy_type=req.strategy_type,
            from_date=req.from_date,
            to_date=req.to_date,
            initial_capital=req.initial_capital,
            position_size_pct=req.position_size_pct,
            stop_loss_pct=req.stop_loss_pct,
            target_pct=req.target_pct,
            trailing_stop_pct=req.trailing_stop_pct,
            slippage_pct=req.slippage_pct,
            brokerage_per_trade=req.brokerage_per_trade,
            params=req.params,
            noise_filter=req.noise_filter,
            segment=req.segment,
            direction=req.direction,
            acceptance_gates=req.acceptance_gates,
        )
        if "error" in res:
            raise HTTPException(status_code=400, detail=res["error"])
        return res
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Tearsheet generation error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/quick-stats")
async def quick_stats_endpoint(symbol: str = "RELIANCE"):
    """Rapid 1Y multi-strategy fit & Half-Kelly sizing stats for a symbol."""
    res = await backtest_engine.quick_stats(symbol=symbol)
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res


@router.get("/warehouse-stats")
async def warehouse_stats_endpoint():
    """Returns local persistent OHLCV warehouse coverage stats."""
    return backtest_engine.data_service.get_warehouse_stats()


@router.post("/universe/start")
async def start_universe_scan(req: UniverseStartRequest):
    """Launches automated cross-instrument multi-strategy backtesting in the background."""
    try:
        return universe_manager.start_universe_scan(
            instruments=req.instruments,
            strategies=req.strategies,
            from_date=req.from_date,
            to_date=req.to_date,
            initial_capital=req.initial_capital
        )
    except Exception as e:
        logger.error(f"Error starting universe scan: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/universe/status")
async def get_universe_status():
    """Returns background universe scanning job status, progress %, and telemetry."""
    return universe_manager.get_status()


@router.get("/universe/results")
async def get_universe_results():
    """Returns mined cross-asset pattern results, matrix, rankings, and sweet-spot champions."""
    return universe_manager.get_latest_results()


@router.post("/universe/cancel")
async def cancel_universe_scan():
    """Cancels active background universe scan."""
    return universe_manager.cancel_job()


@router.get("/preset-strategies")
async def get_preset_strategies():
    """Returns list of supported strategies with descriptions and default parameters."""
    return {
        "strategies": [
            {
                "id": "sma_cross",
                "name": "SMA Golden/Death Cross",
                "description": "Trend-following strategy that buys when Fast SMA crosses above Slow SMA and sells on cross below.",
                "default_params": {"fast_period": 20, "slow_period": 50}
            },
            {
                "id": "ema_cross",
                "name": "Exponential Moving Average Cross",
                "description": "Fast-reacting trend strategy using EMA crossovers to capture early momentum shifts.",
                "default_params": {"fast_period": 9, "slow_period": 21}
            },
            {
                "id": "rsi",
                "name": "RSI Mean Reversion",
                "description": "Buys when RSI recovers from oversold zone (<30) and exits when RSI enters overbought zone (>70).",
                "default_params": {"rsi_period": 14, "oversold": 30, "overbought": 70}
            },
            {
                "id": "macd",
                "name": "MACD Momentum Crossover",
                "description": "Captures trend accelerations when MACD line crosses its Signal line.",
                "default_params": {"fast_period": 12, "slow_period": 26, "signal_period": 9}
            },
            {
                "id": "bollinger",
                "name": "Bollinger Bands Mean Reversion",
                "description": "Identifies oversold bounces from lower Bollinger Band and takes profit near upper band.",
                "default_params": {"period": 20, "std_dev": 2.0}
            },
            {
                "id": "supertrend",
                "name": "Supertrend ATR Breakout",
                "description": "Adaptive ATR volatility trailing channel that maintains position while trend structure holds.",
                "default_params": {"period": 10, "multiplier": 3.0}
            },
            {
                "id": "donchian",
                "name": "Donchian Channel Breakout (Turtle)",
                "description": "Legendary Turtle Trend system: enters on 20-day high breakout, exits on 10-day low violation.",
                "default_params": {"entry_period": 20, "exit_period": 10}
            },
            {
                "id": "dual_momentum",
                "name": "Dual Momentum (Relative Strength)",
                "description": "Invests only when asset exhibits positive absolute momentum and outpaces the Nifty 50 benchmark.",
                "default_params": {"lookback": 63}
            },
            {
                "id": "connors_rsi2",
                "name": "Larry Connors RSI(2) Mean Reversion",
                "description": "Institutional short-term mean reversion: enters on oversold panic pullbacks (RSI2 < 10) above 200 SMA, exits on SMA(5) recovery.",
                "default_params": {"trend_period": 200, "rsi_period": 2, "oversold": 10, "exit_ma_period": 5}
            },
            {
                "id": "keltner_squeeze",
                "name": "John Carter TTM Squeeze Breakout",
                "description": "Volatility compression system: detects Bollinger Band contraction inside Keltner Channels, firing on directional momentum expansion.",
                "default_params": {"period": 20, "bb_mult": 2.0, "kc_mult": 1.5, "mom_period": 12}
            },
            {
                "id": "weinstein_stage",
                "name": "Stan Weinstein Stage 2 Trend Markup",
                "description": "Stage Analysis trend following: enters as stock breaks out into Stage 2 markup with Triple EMA alignment (10 > 30 > 200).",
                "default_params": {"fast_period": 10, "medium_period": 30, "slow_period": 200}
            },
            {
                "id": "darvas_box",
                "name": "Nicolas Darvas Volume Box Breakout",
                "description": "Legendary Darvas Box momentum: buys on 55-day multi-month breakout supported by institutional volume (>1.5x average), trailing at box floor.",
                "default_params": {"box_high_period": 55, "box_low_period": 20, "volume_multiplier": 1.5}
            },
            {
                "id": "chandelier_trend",
                "name": "Chuck LeBeau Chandelier Volatility Trend",
                "description": "ATR volatility trailing trend: rides primary trends above 21 EMA while trailing stops ratchet upward at 3x ATR below highest highs.",
                "default_params": {"lookback": 22, "atr_multiplier": 3.0, "ema_period": 21}
            },
            {
                "id": "sda2",
                "name": "SDA2 Channel Trend System",
                "description": "Weighted derived price channel with standard deviation and ATR breakout bands (vectorbt-expert catalog).",
                "default_params": {"derived_period": 3, "sd_period": 7, "atr_period": 2}
            },
            {
                "id": "double_momentum",
                "name": "Double Momentum (MOM + Acceleration)",
                "description": "Enters above prior high when 12-period momentum and momentum-of-momentum align positively.",
                "default_params": {"mom_length": 12}
            },
            {
                "id": "kama_trend",
                "name": "Kaufman Adaptive MA (KAMA) Trend",
                "description": "Efficiency-ratio adaptive moving average that tightens in clean trends and filters sideways chop.",
                "default_params": {"er_period": 10, "atr_multiplier": 1.2}
            },
            *MARKET_LAB_STRATEGY_CATALOG,
        ]
    }


@router.get("/market-lab-swing")
async def get_market_lab_swing_signals(
    limit: int = Query(25, ge=5, le=100),
    force_refresh: bool = Query(False),
) -> Dict[str, Any]:
    """Return Market-Lab live Swing Radar (VCP/Pullback/Pocket Pivot) & Pre-Session NSE Regime."""
    return await asyncio.to_thread(get_market_lab_swing_radar, limit, force_refresh)


@router.get("/symbol-inspector")
async def get_symbol_strategy_inspector(
    symbol: str = Query(..., description="NSE Symbol (e.g. HAL, RELIANCE)"),
    strategy_id: str = Query("vcp_break", description="Market-Lab strategy ID"),
) -> Dict[str, Any]:
    """Return live setup trigger readiness, NIFTY 200-EMA filter, and historical Net-R stats per symbol."""
    return await asyncio.to_thread(get_symbol_swing_inspector, symbol, strategy_id)


@router.get("/backfill-status")
async def get_market_lab_backfill_status() -> Dict[str, Any]:
    """Return live Market-Lab 515-stock OHLCV local store progress and metadata."""
    return await asyncio.to_thread(get_backfill_status)


@router.get("/adaptive-rotation")
async def get_market_lab_adaptive_rotation(
    force_refresh: bool = Query(False),
) -> Dict[str, Any]:
    """Run monthly rolling out-of-sample walk-forward strategy rotation across Market-Lab daily history."""
    return await asyncio.to_thread(get_adaptive_rotation_report, force_refresh)


@router.post("/meta-label")
async def evaluate_meta_labeling_endpoint(req: BacktestRunRequest) -> Dict[str, Any]:
    """Run Purged-CV Triple-Barrier Meta-Labeling (P(Hit 2R before 1R SL) & Kelly multiplier)."""
    import datetime as dt
    from orchestrator.meta_labeling import evaluate_triple_barrier_meta_labeling

    to_dt = dt.datetime.strptime(req.to_date, "%Y-%m-%d").date() if req.to_date else dt.date.today()
    from_dt = dt.datetime.strptime(req.from_date, "%Y-%m-%d").date() if req.from_date else (to_dt - dt.timedelta(days=3 * 365))
    df = await backtest_engine.data_service.get_stock_history(req.symbol, from_dt, to_dt)
    if df.empty or len(df) < 50:
        raise HTTPException(status_code=400, detail=f"Insufficient historical bars for {req.symbol}")
    df = df.dropna(subset=["CLOSE"]).copy()
    bm_df = await backtest_engine.data_service.get_index_history("NIFTY 50", from_dt, to_dt)
    sig_df = backtest_engine._generate_signals(
        df, req.strategy_type, req.params, bm_df=bm_df, noise_filter=req.noise_filter, direction=req.direction
    )
    res = await asyncio.to_thread(evaluate_triple_barrier_meta_labeling, sig_df, sig_df.get("signal"))
    return {"symbol": req.symbol, "strategy": req.strategy_type, **res}


@router.post("/audit")
async def audit_strategy_causality_endpoint(req: BacktestRunRequest) -> Dict[str, Any]:
    """Run Rulelint prefix-truncation zero-lookahead and ledger conservation checks."""
    import datetime as dt
    from orchestrator.backtest_robustness import audit_backtest_causality_and_ledger

    to_dt = dt.datetime.strptime(req.to_date, "%Y-%m-%d").date() if req.to_date else dt.date.today()
    from_dt = dt.datetime.strptime(req.from_date, "%Y-%m-%d").date() if req.from_date else (to_dt - dt.timedelta(days=2 * 365))
    df = await backtest_engine.data_service.get_stock_history(req.symbol, from_dt, to_dt)
    if df.empty or len(df) < 60:
        raise HTTPException(status_code=400, detail=f"Insufficient historical bars for {req.symbol}")
    bm_df = await backtest_engine.data_service.get_index_history("NIFTY 50", from_dt, to_dt)
    res = await asyncio.to_thread(
        audit_backtest_causality_and_ledger,
        backtest_engine, df.dropna(subset=["CLOSE"]).copy(), bm_df, req.strategy_type, req.params, req.initial_capital
    )
    return {"symbol": req.symbol, "strategy": req.strategy_type, **res}


class ParsePromptRequest(BaseModel):
    prompt: str = Field(..., description="Plain-English trading rule to compile into backtest config")
    symbol: str = Field("RELIANCE")


@router.post("/parse-prompt")
async def parse_backtest_prompt(req: ParsePromptRequest) -> Dict[str, Any]:
    """Compile plain-English strategy rule into structured BacktestRunRequest fields."""
    import re
    txt = (req.prompt or "").lower()
    strategy_type = "ema_cross"
    if any(k in txt for k in ("breakout", "20-day high", "20 day high", "donchian")):
        strategy_type = "donchian"
    elif "vcp" in txt or "squeeze" in txt:
        strategy_type = "keltner_squeeze"
    elif "rsi" in txt or "oversold" in txt or "dip" in txt:
        strategy_type = "connors_rsi2"
    elif "supertrend" in txt:
        strategy_type = "supertrend"
    elif "vwap" in txt:
        strategy_type = "vwap_reclaim"
    elif "macd" in txt:
        strategy_type = "macd"

    sl_match = re.search(r"(\d+(?:\.\d+)?)\s*%?\s*(?:stop|sl)", txt)
    tp_match = re.search(r"(\d+(?:\.\d+)?)\s*%?\s*(?:target|tp|profit)", txt)
    trail_match = re.search(r"trail(?:ing)?\s*(\d+(?:\.\d+)?)\s*%", txt)
    noise_filter = any(k in txt for k in ("volume", "trend filter", "adx", "noise"))

    return {
        "status": "success",
        "symbol": req.symbol.upper(),
        "strategy_type": strategy_type,
        "stop_loss_pct": float(sl_match.group(1)) if sl_match else 3.0,
        "target_pct": float(tp_match.group(1)) if tp_match else 8.0,
        "trailing_stop_pct": float(trail_match.group(1)) if trail_match else None,
        "noise_filter": noise_filter,
        "compiled_summary": f"{strategy_type} · SL {sl_match.group(1) if sl_match else '3.0'}% · TP {tp_match.group(1) if tp_match else '8.0'}%{' · Volume/Noise Filter' if noise_filter else ''}",
    }
