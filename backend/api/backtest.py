"""
backend/api/backtest.py — Strategy Backtesting REST API.

Provides endpoints to run quantitative backtests, query preset strategies,
execute multi-strategy comparisons, and return institutional metrics,
equity curves, Monte Carlo resamplings, and walk-forward evaluations.
"""
from __future__ import annotations

import logging
from typing import Dict, Any, Optional, List
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException

from orchestrator.backtest_engine import BacktestEngine

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/backtest", tags=["Strategy Backtest Engine"])

backtest_engine = BacktestEngine()


class BacktestRunRequest(BaseModel):
    symbol: str = Field("RELIANCE", description="NSE Tradingsymbol or Index (e.g. RELIANCE, TCS, NIFTY 50)")
    strategy_type: str = Field("sma_cross", description="sma_cross, ema_cross, rsi, macd, bollinger, supertrend, donchian, dual_momentum")
    from_date: Optional[str] = Field(None, description="Start date YYYY-MM-DD")
    to_date: Optional[str] = Field(None, description="End date YYYY-MM-DD")
    initial_capital: float = Field(100000.0, description="Initial investment capital in INR")
    position_size_pct: float = Field(100.0, description="% of available cash per trade")
    stop_loss_pct: Optional[float] = Field(None, description="Stop loss percentage (e.g. 5.0 for 5%)")
    target_pct: Optional[float] = Field(None, description="Take profit target percentage (e.g. 10.0 for 10%)")
    slippage_pct: float = Field(0.05, description="Slippage percentage per trade")
    brokerage_per_trade: float = Field(20.0, description="Brokerage fee per trade in INR")
    params: Dict[str, Any] = Field(default_factory=dict, description="Strategy-specific indicator parameters")


class CompareRequest(BaseModel):
    symbol: str = Field("RELIANCE", description="NSE Tradingsymbol or Index")
    from_date: Optional[str] = Field(None, description="Start date YYYY-MM-DD")
    to_date: Optional[str] = Field(None, description="End date YYYY-MM-DD")
    initial_capital: float = Field(100000.0, description="Initial investment capital in INR")
    strategy_types: Optional[List[str]] = Field(None, description="List of strategy IDs to compare")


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
            slippage_pct=req.slippage_pct,
            brokerage_per_trade=req.brokerage_per_trade,
            params=req.params
        )
        if "error" in res:
            raise HTTPException(status_code=400, detail=res["error"])
        return res
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Backtest execution error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Backtest execution failed: {str(e)}")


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
            }
        ]
    }
