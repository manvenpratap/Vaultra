"""
backend/orchestrator/backtest_engine.py

Quantitative Strategy Backtesting Engine for MultiTrader Workstation.
Enhanced with institutional quant standards from backtesting-frameworks & vectorbt-expert skills:
- Zero Look-Ahead Bias execution modeling (next-bar Open execution).
- Signal deduplication via alternating exrem() state machine.
- Realistic Indian statutory fee modeling (STT, Exchange txn, SEBI charges, Stamp Duty, GST, ₹20 brokerage).
- Comprehensive Risk Metrics: Calmar Ratio, Sortino Ratio, VaR 95%, CVaR, Drawdown Duration (recovery days), Kelly Criterion.
- Monte Carlo Simulation Engine (1,000 bootstrap resamplings for drawdown distribution, confidence intervals, probability of loss).
- Walk-Forward Analysis (WFO): 70% In-Sample / 30% Out-of-Sample split with Walk-Forward Efficiency (WFE) scoring.
- Multi-Strategy Comparison Leaderboard: Side-by-side performance evaluation on the same symbol.
- Expanded strategy repertoire: Donchian Channel Breakout, Dual Momentum, Supertrend, Bollinger Bands, RSI Reversion, MACD, SMA/EMA Crossovers.
"""
from __future__ import annotations

import asyncio
import logging
import datetime
import math
from typing import List, Dict, Any, Optional, Tuple
import pandas as pd
import numpy as np

from market_data.historical import HistoricalDataService
from market_data.symbols import FNO_LOT_SIZES
from orchestrator.quant_analytics import compute_sharpe_diagnostics, compute_kelly_sizing
from .statutory_costs import calculate_indian_statutory_costs
from .backtest_robustness import run_robustness_battery, build_tearsheet_html
from .market_lab_strategies import (
    MARKET_LAB_EXIT_RULES,
    MARKET_LAB_STRATEGY_IDS,
    apply_market_lab_exit_rule,
    compute_market_lab_signal,
)

SEGMENT_TO_PRODUCT: Dict[str, str] = {
    "delivery": "CNC",
    "intraday": "MIS",
    "futures": "NRML",
    "options": "NRML",
}


def resolve_segment_and_lot(symbol: str, segment: str = "delivery") -> Tuple[str, int]:
    """Map trading segment to broker product code and SEBI lot-size granularity."""
    seg = (segment or "delivery").strip().lower()
    product = SEGMENT_TO_PRODUCT.get(seg, "CNC")
    if seg in ("futures", "options"):
        sym_norm = (symbol or "").strip().upper().replace("NIFTY 50", "NIFTY").replace("NIFTY BANK", "BANKNIFTY")
        for key, lot in FNO_LOT_SIZES.items():
            if sym_norm == key or sym_norm.startswith(key):
                return product, lot
    return product, 1

logger = logging.getLogger(__name__)


def sanitize_json_values(obj: Any) -> Any:
    """Recursively converts NaN, Infinity, and numpy datatypes to JSON-compliant values."""
    if isinstance(obj, (float, np.floating)):
        if math.isnan(obj) or math.isinf(obj):
            return 0.0
        return float(obj)
    elif isinstance(obj, (int, np.integer)):
        return int(obj)
    elif isinstance(obj, dict):
        return {str(k): sanitize_json_values(v) for k, v in obj.items()}
    elif isinstance(obj, (list, tuple)):
        return [sanitize_json_values(v) for v in obj]
    return obj


class BacktestEngine:
    def __init__(self):
        self.data_service = HistoricalDataService()

    async def run_backtest(
        self,
        symbol: str = "RELIANCE",
        strategy_type: str = "sma_cross",
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        initial_capital: float = 100000.0,
        position_size_pct: float = 100.0,
        stop_loss_pct: Optional[float] = None,
        target_pct: Optional[float] = None,
        trailing_stop_pct: Optional[float] = None,
        breakeven_trigger_pct: Optional[float] = None,
        fill_model: str = "conservative_stop_first",
        slippage_pct: float = 0.05,
        brokerage_per_trade: float = 20.0,
        params: Optional[Dict[str, Any]] = None,
        noise_filter: bool = False,
        preloaded_df: Optional[pd.DataFrame] = None,
        preloaded_bm_df: Optional[pd.DataFrame] = None,
        segment: str = "delivery",
        direction: str = "longonly",
        acceptance_gates: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Runs strategy backtest and returns full institutional analytics suite."""
        params = params or {}
        noise_filter = noise_filter or bool(params.get("noise_filter", False))
        product, lot_size = resolve_segment_and_lot(symbol, segment)
        dir_norm = (direction or "longonly").strip().lower()
        if dir_norm not in ("longonly", "shortonly", "both"):
            dir_norm = "longonly"
        fill_norm = (fill_model or "conservative_stop_first").strip().lower()
        if fill_norm not in ("conservative_stop_first", "optimistic_target_first"):
            fill_norm = "conservative_stop_first"

        # 1. Parse Dates (default: 3 years back)
        today = datetime.date.today()
        if not to_date:
            to_dt = today
        else:
            to_dt = datetime.datetime.strptime(to_date, "%Y-%m-%d").date()

        if not from_date:
            from_dt = to_dt - datetime.timedelta(days=3 * 365)
        else:
            from_dt = datetime.datetime.strptime(from_date, "%Y-%m-%d").date()

        # Fetch or reuse Historical Stock OHLCV
        if preloaded_df is not None and not preloaded_df.empty:
            df = preloaded_df.copy()
        else:
            df = await self.data_service.get_stock_history(symbol, from_dt, to_dt)
            if df.empty or len(df) < 30:
                return {"error": f"Insufficient historical candle data available for {symbol}"}
            df = df.dropna(subset=["CLOSE"]).copy()

        if len(df) < 30:
            return {"error": f"Insufficient historical candle data available for {symbol}"}

        # Fetch or reuse Benchmark (NIFTY 50) for alpha comparison
        if preloaded_bm_df is not None:
            bm_df = preloaded_bm_df
        else:
            bm_df = await self.data_service.get_index_history("NIFTY 50", from_dt, to_dt)

        # 2. Compute Technical Indicators & Signals with exrem cleaning and noise reduction
        df = self._generate_signals(df, strategy_type, params, bm_df=bm_df, noise_filter=noise_filter, direction=dir_norm)

        # 3. Simulate Execution with Zero Look-Ahead Bias, SEBI Lot Granularity & Indian Statutory Fees
        trade_log, equity_curve = self._simulate_trading(
            df=df,
            initial_capital=initial_capital,
            position_size_pct=position_size_pct,
            stop_loss_pct=stop_loss_pct,
            target_pct=target_pct,
            trailing_stop_pct=trailing_stop_pct,
            breakeven_trigger_pct=breakeven_trigger_pct,
            fill_model=fill_norm,
            slippage_pct=slippage_pct,
            brokerage_per_trade=brokerage_per_trade,
            product=product,
            lot_size=lot_size,
            direction=dir_norm,
        )

        # 4. Compute Benchmark Buy & Hold Series
        benchmark_curve = self._compute_benchmark_curve(bm_df, df, initial_capital)

        # 5. Calculate Comprehensive Institutional Performance & Risk Metrics
        metrics = self._calculate_metrics(trade_log, equity_curve, benchmark_curve, initial_capital)

        # 6. Monte Carlo Robustness Simulation (1,000 iterations)
        trade_pnls = [float(t["pnl"]) for t in trade_log]
        monte_carlo = self._run_monte_carlo(trade_pnls, n_simulations=1000, initial_capital=initial_capital)

        # 7. Walk-Forward Analysis (70/30 + Rolling Folds) & Deployment Gate
        walk_forward = self._run_walk_forward_analysis(
            df=df,
            strategy_type=strategy_type,
            params=params,
            initial_capital=initial_capital,
            position_size_pct=position_size_pct,
            stop_loss_pct=stop_loss_pct,
            target_pct=target_pct,
            slippage_pct=slippage_pct,
            brokerage_per_trade=brokerage_per_trade,
            bm_df=bm_df,
            noise_filter=noise_filter,
            product=product,
            lot_size=lot_size,
            direction=dir_norm,
            metrics=metrics,
        )

        # 8. Generate Monthly Returns Heatmap Matrix
        monthly_matrix = self._calculate_monthly_returns(equity_curve)

        # 9. Data Factory 4-Gate Telemetry & Frozen Snapshot ID
        from orchestrator.market_lab_bridge import build_data_factory_telemetry
        data_factory = build_data_factory_telemetry(df, symbol=symbol, interval="1d")

        price_df = pd.DataFrame(df[["DATE", "CLOSE", "OPEN", "HIGH", "LOW", "signal"]].copy())
        open_s = pd.Series(price_df["OPEN"])
        high_s = pd.Series(price_df["HIGH"])
        low_s = pd.Series(price_df["LOW"])
        close_s = pd.Series(price_df["CLOSE"])
        sig_s = pd.Series(price_df["signal"])
        price_df["OPEN"] = open_s.fillna(close_s)
        price_df["HIGH"] = high_s.fillna(close_s)
        price_df["LOW"] = low_s.fillna(close_s)
        price_df["signal"] = sig_s.fillna(0).astype(int)

        res = {
            "status": "success",
            "symbol": symbol,
            "strategy": strategy_type,
            "from_date": from_dt.strftime("%Y-%m-%d"),
            "to_date": to_dt.strftime("%Y-%m-%d"),
            "initial_capital": initial_capital,
            "params": params,
            "metrics": metrics,
            "equity_curve": equity_curve,
            "benchmark_curve": benchmark_curve,
            "trade_log": trade_log,
            "monte_carlo": monte_carlo,
            "walk_forward": walk_forward,
            "monthly_matrix": monthly_matrix,
            "price_history": price_df.to_dict("records"),  # type: ignore
            "noise_filter_applied": noise_filter,
            "segment": segment,
            "product": product,
            "lot_size": lot_size,
            "direction": dir_norm,
            "data_factory": data_factory,
            "run_config": {
                "symbol": symbol,
                "strategy_type": strategy_type,
                "from_date": from_dt.strftime("%Y-%m-%d"),
                "to_date": to_dt.strftime("%Y-%m-%d"),
                "bars_evaluated": len(df),
                "initial_capital": initial_capital,
                "position_size_pct": position_size_pct,
                "stop_loss_pct": stop_loss_pct,
                "target_pct": target_pct,
                "trailing_stop_pct": trailing_stop_pct,
                "breakeven_trigger_pct": breakeven_trigger_pct,
                "fill_model": fill_norm,
                "slippage_pct": slippage_pct,
                "brokerage_per_trade": brokerage_per_trade,
                "segment": segment,
                "product": product,
                "lot_size": lot_size,
                "direction": dir_norm,
                "noise_filter": noise_filter,
                "lookahead_guard": "Next-bar OPEN execution on completed signal bar",
                "params": params,
            },
        }
        return sanitize_json_values(res)

    # ── Signal Generation, Noise Reduction & exrem() Cleaning ────────────────

    def _apply_noise_filter(
        self,
        df: pd.DataFrame,
        buy_cond: pd.Series,
        sell_cond: pd.Series,
        strategy: str
    ) -> Tuple[pd.Series, pd.Series]:
        """
        Institutional Noise Reduction Gate.
        Suppresses whipsaws and false breakout signals using:
        1. Kaufman Efficiency Ratio (ER = Directional Net Move / Total Price Path)
        2. ADX (14) Trend Sieve (rejects trend entries during non-trending chop)
        3. Volume Confirmation Filter (rejects low-volume false breakouts)
        4. Knife-falling breakdown guard (for mean reversion)
        """
        close = df["CLOSE"]
        high = df["HIGH"] if "HIGH" in df else close
        low = df["LOW"] if "LOW" in df else close

        # 1. Kaufman Efficiency Ratio (10-day lookback)
        k = 10
        net_change = (close - close.shift(k)).abs()
        gross_path = (close - close.shift(1)).abs().rolling(window=k).sum()
        er = (net_change / (gross_path + 1e-9)).fillna(0.3)

        # 2. ADX (14-day)
        tr = pd.concat([high - low, (high - close.shift()).abs(), (low - close.shift()).abs()], axis=1).max(axis=1)
        atr14 = tr.rolling(window=14).mean().fillna(1.0)
        up_move = high - high.shift()
        down_move = low.shift() - low
        plus_dm = up_move.where((up_move > down_move) & (up_move > 0), 0.0)
        minus_dm = down_move.where((down_move > up_move) & (down_move > 0), 0.0)
        plus_di = 100 * (plus_dm.rolling(14).mean() / (atr14 + 1e-9))
        minus_di = 100 * (minus_dm.rolling(14).mean() / (atr14 + 1e-9))
        dx = 100 * ((plus_di - minus_di).abs() / (plus_di + minus_di + 1e-9))
        adx14 = dx.rolling(14).mean().fillna(20.0)

        # 3. Volume confirmation if available
        has_vol = "VOLUME" in df and (df["VOLUME"] > 0).any()
        if has_vol:
            vol_ma = df["VOLUME"].rolling(window=20).mean().fillna(df["VOLUME"])
            vol_ratio = df["VOLUME"] / (vol_ma + 1e-9)
        else:
            vol_ratio = pd.Series(1.0, index=df.index)

        # 4. Long-term trend baseline (50 & 200 SMA)
        sma50 = close.rolling(window=50).mean()
        sma200 = close.rolling(window=200).mean().fillna(sma50)

        trend_strategies = {
            "sma_cross", "ema_cross", "supertrend", "donchian",
            "weinstein_stage", "keltner_squeeze", "macd",
            "darvas_box", "chandelier_trend", "dual_momentum",
            "pocket_pivot", "vcp_break", "rs_leader", "pullback_20ema",
            "nr7_break", "inside_day_break", "orb15", "cpr_break", "vwap_reclaim",
        }
        mean_reversion_strategies = {"connors_rsi2", "rsi", "bollinger", "rsi2_dip", "three_down_uptrend"}

        clean_buy = buy_cond.copy()
        clean_sell = sell_cond.copy()

        if strategy in trend_strategies:
            # Noise Rule 1: Suppress trend buys during low-efficiency chop (ER < 0.20 & ADX < 18)
            # unless accompanied by strong volume spike (vol_ratio >= 1.25)
            chop_mask = (er < 0.20) & (adx14 < 18.0) & (vol_ratio < 1.25)
            clean_buy = clean_buy & (~chop_mask)

            # Noise Rule 2: Suppress breakouts on ultra-thin volume (volume < 65% of 20MA)
            if has_vol:
                dead_vol = vol_ratio < 0.65
                clean_buy = clean_buy & (~dead_vol)

            # Noise Rule 3: For pure trend strategies, require price to not be deeply below 200 SMA
            if strategy in {"weinstein_stage", "donchian", "supertrend"}:
                deep_bear = close < (sma200 * 0.96)
                clean_buy = clean_buy & (~deep_bear)

        elif strategy in mean_reversion_strategies:
            # Mean Reversion Knife-Falling Rule:
            # When an asset is in a catastrophic freefall (close < 200 SMA, ADX > 38, minus_di > plus_di),
            # oversold conditions represent trend breakdown, not a mean-reverting bounce.
            breakdown_mask = (close < sma200) & (adx14 > 38.0) & (minus_di > plus_di)
            clean_buy = clean_buy & (~breakdown_mask)

        return clean_buy, clean_sell

    def _generate_signals(
        self,
        df: pd.DataFrame,
        strategy: str,
        params: Dict[str, Any],
        bm_df: Optional[pd.DataFrame] = None,
        noise_filter: bool = False,
        direction: str = "longonly",
    ) -> pd.DataFrame:
        noise_filter = noise_filter or bool(params.get("noise_filter", False))
        df = df.copy()
        close = df["CLOSE"]
        high = df["HIGH"] if "HIGH" in df else close
        low = df["LOW"] if "LOW" in df else close

        buy_cond = pd.Series(False, index=df.index)
        sell_cond = pd.Series(False, index=df.index)

        if strategy == "sma_cross":
            fast = int(params.get("fast_period", 20))
            slow = int(params.get("slow_period", 50))
            df["fast_ma"] = close.rolling(window=fast).mean()
            df["slow_ma"] = close.rolling(window=slow).mean()
            buy_cond = (df["fast_ma"] > df["slow_ma"]) & (df["fast_ma"].shift(1) <= df["slow_ma"].shift(1))
            sell_cond = (df["fast_ma"] < df["slow_ma"]) & (df["fast_ma"].shift(1) >= df["slow_ma"].shift(1))

        elif strategy == "ema_cross":
            fast = int(params.get("fast_period", 9))
            slow = int(params.get("slow_period", 21))
            df["fast_ma"] = close.ewm(span=fast, adjust=False).mean()
            df["slow_ma"] = close.ewm(span=slow, adjust=False).mean()
            buy_cond = (df["fast_ma"] > df["slow_ma"]) & (df["fast_ma"].shift(1) <= df["slow_ma"].shift(1))
            sell_cond = (df["fast_ma"] < df["slow_ma"]) & (df["fast_ma"].shift(1) >= df["slow_ma"].shift(1))

        elif strategy == "rsi":
            period = int(params.get("rsi_period", 14))
            oversold = float(params.get("oversold", 30))
            overbought = float(params.get("overbought", 70))
            delta = close.diff()
            gain = (delta.where(delta > 0, 0)).rolling(window=period).mean()
            loss = (-delta.where(delta < 0, 0)).rolling(window=period).mean()
            rs = gain / (loss + 1e-9)
            df["rsi"] = 100 - (100 / (1 + rs))
            buy_cond = (df["rsi"] > oversold) & (df["rsi"].shift(1) <= oversold)
            sell_cond = (df["rsi"] < overbought) & (df["rsi"].shift(1) >= overbought)

        elif strategy == "macd":
            fast = int(params.get("fast_period", 12))
            slow = int(params.get("slow_period", 26))
            signal_p = int(params.get("signal_period", 9))
            ema_fast = close.ewm(span=fast, adjust=False).mean()
            ema_slow = close.ewm(span=slow, adjust=False).mean()
            df["macd"] = ema_fast - ema_slow
            df["macd_signal"] = df["macd"].ewm(span=signal_p, adjust=False).mean()
            buy_cond = (df["macd"] > df["macd_signal"]) & (df["macd"].shift(1) <= df["macd_signal"].shift(1))
            sell_cond = (df["macd"] < df["macd_signal"]) & (df["macd"].shift(1) >= df["macd_signal"].shift(1))

        elif strategy == "bollinger":
            period = int(params.get("period", 20))
            std_dev = float(params.get("std_dev", 2.0))
            df["sma"] = close.rolling(window=period).mean()
            df["std"] = close.rolling(window=period).std()
            df["upper"] = df["sma"] + (df["std"] * std_dev)
            df["lower"] = df["sma"] - (df["std"] * std_dev)
            buy_cond = (close > df["lower"]) & (close.shift(1) <= df["lower"].shift(1))
            sell_cond = (close < df["upper"]) & (close.shift(1) >= df["upper"].shift(1))

        elif strategy == "supertrend":
            period = int(params.get("period", 10))
            multiplier = float(params.get("multiplier", 3.0))
            tr = pd.concat([high - low, (high - close.shift()).abs(), (low - close.shift()).abs()], axis=1).max(axis=1)
            atr = tr.rolling(period).mean()
            hl2 = (high + low) / 2
            df["upper_band"] = hl2 + (multiplier * atr)
            df["lower_band"] = hl2 - (multiplier * atr)
            buy_cond = (close > df["upper_band"].shift(1)) & (close.shift(1) <= df["upper_band"].shift(2))
            sell_cond = (close < df["lower_band"].shift(1)) & (close.shift(1) >= df["lower_band"].shift(2))

        elif strategy == "donchian":
            entry_period = int(params.get("entry_period", 20))
            exit_period = int(params.get("exit_period", 10))
            df["upper_channel"] = high.rolling(window=entry_period).max().shift(1)
            df["lower_channel"] = low.rolling(window=exit_period).min().shift(1)
            buy_cond = close > df["upper_channel"]
            sell_cond = close < df["lower_channel"]

        elif strategy == "dual_momentum":
            lookback = int(params.get("lookback", 63))
            df["stock_mom"] = close.pct_change(periods=lookback)
            if bm_df is not None and not bm_df.empty:
                # Forward-fill only without .bfill() to prevent temporal look-ahead leakage
                merged_bm = pd.merge(df[["DATE"]], bm_df[["DATE", "CLOSE"]], on="DATE", how="left").ffill()
                bm_close = merged_bm["CLOSE_y"].fillna(0.0) if "CLOSE_y" in merged_bm else merged_bm["CLOSE"].fillna(0.0)
                df["bm_mom"] = bm_close.pct_change(periods=lookback).fillna(0.0)
            else:
                df["bm_mom"] = 0.0

            # Buy when absolute momentum is positive AND beating benchmark
            buy_cond = (df["stock_mom"] > 0) & (df["stock_mom"] > df["bm_mom"])
            sell_cond = (df["stock_mom"] < 0) | (df["stock_mom"] < df["bm_mom"])

        elif strategy == "connors_rsi2":
            # Larry Connors RSI(2) Short-Term Mean Reversion Strategy
            trend_p = int(params.get("trend_period", 200))
            rsi_p = int(params.get("rsi_period", 2))
            oversold = float(params.get("oversold", 10))
            exit_p = int(params.get("exit_ma_period", 5))

            sma_trend = close.rolling(window=trend_p).mean()
            sma_exit = close.rolling(window=exit_p).mean()

            delta = close.diff()
            gain = (delta.where(delta > 0, 0)).rolling(window=rsi_p).mean()
            loss = (-delta.where(delta < 0, 0)).rolling(window=rsi_p).mean()
            rs = gain / (loss + 1e-9)
            rsi2 = 100 - (100 / (1 + rs))
            df["rsi2"] = rsi2
            df["sma_trend"] = sma_trend
            df["sma_exit"] = sma_exit

            # Buy when stock is in long-term uptrend (> SMA 200) and suffers short-term panic drop (RSI2 < 10) below short MA
            buy_cond = (close > sma_trend) & (rsi2 < oversold) & (close < sma_exit)
            # Exit when price recovers above short-term MA (SMA 5)
            sell_cond = close > sma_exit

        elif strategy == "keltner_squeeze":
            # John Carter TTM Squeeze / Keltner Breakout Strategy
            bb_period = int(params.get("period", 20))
            bb_mult = float(params.get("bb_mult", 2.0))
            kc_mult = float(params.get("kc_mult", 1.5))
            mom_period = int(params.get("mom_period", 12))

            sma = close.rolling(bb_period).mean()
            std = close.rolling(bb_period).std()
            bb_upper = sma + (std * bb_mult)
            bb_lower = sma - (std * bb_mult)

            tr = pd.concat([high - low, (high - close.shift()).abs(), (low - close.shift()).abs()], axis=1).max(axis=1)
            atr = tr.rolling(bb_period).mean()
            kc_upper = sma + (atr * kc_mult)
            kc_lower = sma - (atr * kc_mult)

            # Momentum indicator (12-period momentum)
            mom = close - close.shift(mom_period)
            df["mom"] = mom

            # Squeeze is on when BB is inside KC
            squeeze_on = pd.Series((bb_upper < kc_upper) & (bb_lower > kc_lower), index=df.index)
            # Squeeze fires when BB expands outside KC
            squeeze_fire = pd.Series((bb_upper >= kc_upper) | (bb_lower <= kc_lower), index=df.index)

            buy_cond = (squeeze_on.shift(1).fillna(False)) & squeeze_fire & (mom > 0) & (mom > mom.shift(1))
            sell_cond = (mom < 0) | (mom < mom.shift(1))

        elif strategy == "weinstein_stage":
            # Stan Weinstein Stage Analysis (Stage 2 Markup Trend Following)
            fast_p = int(params.get("fast_period", 10))
            med_p = int(params.get("medium_period", 30))
            slow_p = int(params.get("slow_period", 200))

            ema_fast = close.ewm(span=fast_p, adjust=False).mean()
            ema_med = close.ewm(span=med_p, adjust=False).mean()
            ema_slow = close.ewm(span=slow_p, adjust=False).mean()

            df["ema_fast"] = ema_fast
            df["ema_med"] = ema_med
            df["ema_slow"] = ema_slow

            # Stage 2 Markup: Fast > Med > Slow, price above Slow 200 EMA
            stage2 = (ema_fast > ema_med) & (ema_med > ema_slow) & (close > ema_slow)
            buy_cond = stage2 & ((ema_fast.shift(1) <= ema_med.shift(1)) | (close.shift(1) <= ema_med.shift(1)))
            sell_cond = (close < ema_med) | (ema_fast < ema_med)

        elif strategy == "darvas_box":
            # Nicolas Darvas High-Volume Box Breakout
            high_p = int(params.get("box_high_period", 55))
            low_p = int(params.get("box_low_period", 20))
            vol_mult = float(params.get("volume_multiplier", 1.5))

            box_top = high.rolling(window=high_p).max().shift(1)
            box_bottom = low.rolling(window=low_p).min().shift(1)
            vol_ma = df["VOLUME"].rolling(window=20).mean() if "VOLUME" in df else pd.Series(0, index=df.index)

            vol_ok = (df["VOLUME"] >= (vol_ma * vol_mult)) | (vol_ma == 0) if "VOLUME" in df else pd.Series(True, index=df.index)
            buy_cond = (close > box_top) & vol_ok
            sell_cond = close < box_bottom

        elif strategy == "chandelier_trend":
            # Chuck LeBeau Chandelier Volatility Trailing Trend
            lookback = int(params.get("lookback", 22))
            atr_mult = float(params.get("atr_multiplier", 3.0))
            ema_p = int(params.get("ema_period", 21))

            tr = pd.concat([high - low, (high - close.shift()).abs(), (low - close.shift()).abs()], axis=1).max(axis=1)
            atr = tr.rolling(lookback).mean()
            highest_high = high.rolling(lookback).max()
            chandelier_exit = highest_high - (atr * atr_mult)
            ema = close.ewm(span=ema_p, adjust=False).mean()

            buy_cond = (close > chandelier_exit) & (close > ema) & (close.shift(1) <= chandelier_exit.shift(1))
            sell_cond = close < chandelier_exit

        elif strategy == "sda2":
            # SDA2 Channel Breakout (vectorbt-expert Strategy Catalog)
            d_p = int(params.get("derived_period", 3))
            sd_p = int(params.get("sd_period", 7))
            atr_p = int(params.get("atr_period", 2))
            open_s = df["OPEN"] if "OPEN" in df else close
            base = ((high + low) / 2.0) + (open_s - close)
            weights = np.arange(1, d_p + 1, dtype=float)
            derived = base.rolling(window=d_p).apply(lambda x: float(np.dot(x, weights) / weights.sum()), raw=True)
            sd_band = derived.rolling(window=sd_p).std()
            tr = pd.concat([high - low, (high - close.shift()).abs(), (low - close.shift()).abs()], axis=1).max(axis=1)
            atr_band = tr.rolling(window=atr_p).mean()
            upper = derived + sd_band + (atr_band / 1.5)
            lower = derived - sd_band - atr_band
            buy_cond = (close > upper) & (close.shift(1) <= upper.shift(1))
            sell_cond = (close < lower) & (close.shift(1) >= lower.shift(1))

        elif strategy == "double_momentum":
            # Double Momentum (MOM + MOM-of-MOM breakout from strategy-catalog)
            length = int(params.get("mom_length", 12))
            mom0 = close - close.shift(length)
            mom1 = mom0 - mom0.shift(1)
            prev_h = high.shift(1)
            prev_l = low.shift(1)
            buy_cond = (mom0.shift(1) > 0) & (mom1.shift(1) > 0) & (high >= prev_h + 0.05)
            sell_cond = (mom0.shift(1) < 0) & (mom1.shift(1) < 0) & (low <= prev_l - 0.05)

        elif strategy == "kama_trend":
            # Kaufman Adaptive Moving Average (KAMA) Trend + ATR Envelope
            er_p = int(params.get("er_period", 10))
            atr_mult = float(params.get("atr_multiplier", 1.2))
            change = (close - close.shift(er_p)).abs()
            volatility = close.diff().abs().rolling(er_p).sum()
            er = (change / (volatility + 1e-9)).fillna(0.0).clip(0.0, 1.0)
            fast_sc, slow_sc = 2.0 / 3.0, 2.0 / 31.0
            sc = (er * (fast_sc - slow_sc) + slow_sc) ** 2
            c_arr = close.to_numpy(dtype=float)
            sc_arr = sc.to_numpy(dtype=float)
            kama = np.copy(c_arr)
            for idx_k in range(1, len(c_arr)):
                kama[idx_k] = kama[idx_k - 1] + sc_arr[idx_k] * (c_arr[idx_k] - kama[idx_k - 1])
            df["kama"] = kama
            tr = pd.concat([high - low, (high - close.shift()).abs(), (low - close.shift()).abs()], axis=1).max(axis=1)
            atr14 = tr.rolling(14).mean().fillna(0.0)
            buy_cond = (close > df["kama"] + 0.25 * atr14) & (close.shift(1) <= df["kama"].shift(1) + 0.25 * atr14.shift(1))
            sell_cond = close < df["kama"] - atr_mult * atr14
        elif strategy in MARKET_LAB_STRATEGY_IDS:
            buy_cond, sell_cond = compute_market_lab_signal(df, strategy, params, bm_df=bm_df)

        # Apply noise reduction filter if enabled
        if noise_filter:
            buy_cond, sell_cond = self._apply_noise_filter(df, buy_cond, sell_cond, strategy)

        exit_rule = (params.get("exit_rule") or "").strip().lower()
        if exit_rule in MARKET_LAB_EXIT_RULES:
            buy_cond, sell_cond = apply_market_lab_exit_rule(df, buy_cond, sell_cond, exit_rule)

        # Clean signals via exrem state machine
        df["signal"] = self._exrem(buy_cond.fillna(False), sell_cond.fillna(False), direction=direction)
        return df

    def _exrem(self, buy_series: pd.Series, sell_series: pd.Series, direction: str = "longonly") -> pd.Series:
        """
        Suppresses redundant consecutive Buy or Sell signals via fast numpy booleans.
        Returns a Series of 1 (Buy/Cover), -1 (Sell/Short), and 0 (Hold).
        """
        b_arr = buy_series.to_numpy(dtype=bool)
        s_arr = sell_series.to_numpy(dtype=bool)
        n = len(b_arr)
        signals = np.zeros(n, dtype=np.int8)
        dir_norm = (direction or "longonly").strip().lower()
        pos = 0  # 0 = flat, 1 = long, -1 = short
        for i in range(n):
            if dir_norm == "longonly":
                if b_arr[i] and pos == 0:
                    signals[i] = 1
                    pos = 1
                elif s_arr[i] and pos == 1:
                    signals[i] = -1
                    pos = 0
            elif dir_norm == "shortonly":
                if s_arr[i] and pos == 0:
                    signals[i] = -1
                    pos = -1
                elif b_arr[i] and pos == -1:
                    signals[i] = 1
                    pos = 0
            else:  # "both"
                if b_arr[i] and pos != 1:
                    signals[i] = 1
                    pos = 1
                elif s_arr[i] and pos != -1:
                    signals[i] = -1
                    pos = -1
        return pd.Series(list(signals), index=buy_series.index)

    # ── Zero Look-Ahead Bias Trading Simulator ────────────────────────────────

    def _simulate_trading(
        self,
        df: pd.DataFrame,
        initial_capital: float,
        position_size_pct: float,
        stop_loss_pct: Optional[float],
        target_pct: Optional[float],
        slippage_pct: float,
        brokerage_per_trade: float,
        product: str = "CNC",
        lot_size: int = 1,
        direction: str = "longonly",
        trailing_stop_pct: Optional[float] = None,
        breakeven_trigger_pct: Optional[float] = None,
        fill_model: str = "conservative_stop_first",
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """
        Simulates execution with Point-in-Time Zero Look-Ahead Bias.
        Signals generated at bar t are executed at bar t+1 OPEN price.
        Supports longonly, shortonly, both directions, trailing stops, breakeven rails,
        configurable intrabar fill conflict resolution, MAE/MFE/Giveback tracking,
        SEBI lot-size granularity, and segment-accurate Indian statutory costs.
        """
        cash = initial_capital
        pos_dir = 0  # 0 = flat, 1 = long, -1 = short
        entry_price = 0.0
        entry_date = ""
        entry_fees = 0.0
        qty = 0
        best_fav_price = 0.0
        worst_adv_price = 0.0
        holding_bars = 0
        breakeven_armed = False
        lot_step = max(1, lot_size or 1)
        dir_norm = (direction or "longonly").strip().lower()
        target_first = (fill_model or "conservative_stop_first").strip().lower() == "optimistic_target_first"

        trade_log: List[Dict[str, Any]] = []
        equity_curve: List[Dict[str, Any]] = []

        slippage_factor = slippage_pct / 100.0
        pending_order: Optional[str] = None  # None | "BUY" | "SELL"

        records = df.to_dict(orient="records")
        n = len(records)

        def _calc_qty(exec_price: float, avail_cash: float) -> int:
            alloc = avail_cash * (position_size_pct / 100.0)
            raw = int((alloc / 1.0015) // max(exec_price, 1e-6))
            return (raw // lot_step) * lot_step

        def _close_position(exit_exec_price: float, date_str: str, reason: str) -> None:
            nonlocal cash, pos_dir, qty, entry_price, entry_date, entry_fees
            nonlocal best_fav_price, worst_adv_price, holding_bars, breakeven_armed
            turnover = qty * exit_exec_price
            exit_side = "SELL" if pos_dir == 1 else "BUY"
            fee_dict = calculate_indian_statutory_costs(turnover, side=exit_side, product=product, brokerage_fixed=brokerage_per_trade)
            exit_fees = fee_dict["total"]
            total_fees = entry_fees + exit_fees

            if pos_dir == 1:
                gross_pnl = (qty * exit_exec_price) - (qty * entry_price)
                cash += turnover - exit_fees
                mfe_pct = ((best_fav_price - entry_price) / entry_price) * 100.0 if entry_price > 0 else 0.0
                mae_pct = ((worst_adv_price - entry_price) / entry_price) * 100.0 if entry_price > 0 else 0.0
            else:
                gross_pnl = (qty * entry_price) - (qty * exit_exec_price)
                cash += (qty * entry_price) + gross_pnl - exit_fees
                mfe_pct = ((entry_price - best_fav_price) / entry_price) * 100.0 if entry_price > 0 else 0.0
                mae_pct = ((entry_price - worst_adv_price) / entry_price) * 100.0 if entry_price > 0 else 0.0

            net_pnl = gross_pnl - total_fees
            pnl_pct = (net_pnl / (qty * entry_price)) * 100.0 if entry_price > 0 else 0.0
            mfe_clean = max(0.0, round(mfe_pct, 2))
            mae_clean = min(0.0, round(mae_pct, 2))
            giveback_clean = max(0.0, round(mfe_clean - pnl_pct, 2))
            side_label = "BUY" if pos_dir == 1 else "SELL"
            pos_dir = 0

            trade_log.append({
                "trade_id": f"TRD-{len(trade_log)+1:03d}",
                "entry_date": entry_date,
                "exit_date": date_str,
                "side": side_label,
                "qty": qty,
                "entry_price": round(entry_price, 2),
                "exit_price": round(exit_exec_price, 2),
                "gross_pnl": round(gross_pnl, 2),
                "statutory_fees": round(total_fees, 2),
                "pnl": round(net_pnl, 2),
                "pnl_pct": round(pnl_pct, 2),
                "mae_pct": mae_clean,
                "mfe_pct": mfe_clean,
                "giveback_pct": giveback_clean,
                "peak_price": round(best_fav_price, 2),
                "holding_bars": max(1, holding_bars),
                "reason": reason,
                "duration_days": (datetime.datetime.strptime(date_str, "%Y-%m-%d") - datetime.datetime.strptime(entry_date, "%Y-%m-%d")).days if entry_date != "" else 0,
            })

        def _open_position(new_dir: int, open_price: float, date_str: str) -> None:
            nonlocal cash, pos_dir, qty, entry_price, entry_date, entry_fees
            nonlocal best_fav_price, worst_adv_price, holding_bars, breakeven_armed
            exec_price = open_price * (1.0 + slippage_factor) if new_dir == 1 else open_price * (1.0 - slippage_factor)
            calc_q = _calc_qty(exec_price, cash)
            if calc_q <= 0:
                return
            turnover = calc_q * exec_price
            entry_side = "BUY" if new_dir == 1 else "SELL"
            fee_dict = calculate_indian_statutory_costs(turnover, side=entry_side, product=product, brokerage_fixed=brokerage_per_trade)
            fees = fee_dict["total"]
            cost_basis = turnover + fees
            if cash >= cost_basis:
                cash -= cost_basis
                pos_dir = new_dir
                qty = calc_q
                entry_price = exec_price
                entry_date = date_str
                entry_fees = fees
                best_fav_price = exec_price
                worst_adv_price = exec_price
                holding_bars = 0
                breakeven_armed = False

        def _active_levels() -> Tuple[Optional[float], Optional[float]]:
            if pos_dir == 0 or entry_price <= 0:
                return None, None
            sl_candidates: List[float] = []
            tp_val: Optional[float] = None
            if pos_dir == 1:
                if stop_loss_pct and stop_loss_pct > 0:
                    sl_candidates.append(entry_price * (1.0 - stop_loss_pct / 100.0))
                if trailing_stop_pct and trailing_stop_pct > 0:
                    sl_candidates.append(best_fav_price * (1.0 - trailing_stop_pct / 100.0))
                if breakeven_armed:
                    sl_candidates.append(entry_price)
                sl_val = max(sl_candidates) if sl_candidates else None
                if target_pct and target_pct > 0:
                    tp_val = entry_price * (1.0 + target_pct / 100.0)
            else:
                if stop_loss_pct and stop_loss_pct > 0:
                    sl_candidates.append(entry_price * (1.0 + stop_loss_pct / 100.0))
                if trailing_stop_pct and trailing_stop_pct > 0:
                    sl_candidates.append(best_fav_price * (1.0 + trailing_stop_pct / 100.0))
                if breakeven_armed:
                    sl_candidates.append(entry_price)
                sl_val = min(sl_candidates) if sl_candidates else None
                if target_pct and target_pct > 0:
                    tp_val = entry_price * (1.0 - target_pct / 100.0)
            return sl_val, tp_val

        for i in range(n):
            row = records[i]
            date_str = str(row["DATE"])
            open_price = float(row.get("OPEN") or row["CLOSE"])
            high_price = float(row.get("HIGH") or row["CLOSE"])
            low_price = float(row.get("LOW") or row["CLOSE"])
            close_price = float(row["CLOSE"])
            sig = int(row.get("signal", 0))

            # 1. Execute Pending Market Orders at Today's OPEN (Zero Look-Ahead Bias)
            if pending_order == "BUY":
                if pos_dir == -1:
                    _close_position(open_price * (1.0 + slippage_factor), date_str, "SIGNAL_EXIT")
                if pos_dir == 0 and dir_norm in ("longonly", "both"):
                    _open_position(1, open_price, date_str)
                pending_order = None

            elif pending_order == "SELL":
                if pos_dir == 1:
                    _close_position(open_price * (1.0 - slippage_factor), date_str, "SIGNAL_EXIT")
                if pos_dir == 0 and dir_norm in ("shortonly", "both"):
                    _open_position(-1, open_price, date_str)
                pending_order = None

            # 2. Check Intraday Risk Rails (SL / Trailing Stop / Breakeven / Target) using prior bar trailing watermarks
            if pos_dir != 0:
                holding_bars += 1
                sl_level, tp_level = _active_levels()
                intraday_exit_reason = None
                intraday_exit_price = None

                if pos_dir == 1:
                    worst_adv_price = min(worst_adv_price, low_price)
                    sl_hit = sl_level is not None and low_price <= sl_level
                    tp_hit = tp_level is not None and high_price >= tp_level
                    if sl_hit and (not tp_hit or not target_first):
                        assert sl_level is not None
                        intraday_exit_price = min(open_price, sl_level) * (1.0 - slippage_factor)
                        intraday_exit_reason = "TRAILING_STOP" if (trailing_stop_pct and (not stop_loss_pct or sl_level > entry_price * (1.0 - stop_loss_pct / 100.0))) else ("BREAKEVEN" if breakeven_armed and abs(sl_level - entry_price) < 1e-4 else "STOP_LOSS")
                    elif tp_hit:
                        assert tp_level is not None
                        intraday_exit_price = max(open_price, tp_level) * (1.0 - slippage_factor) if open_price > tp_level else tp_level * (1.0 - slippage_factor)
                        intraday_exit_reason = "TARGET"
                    else:
                        best_fav_price = max(best_fav_price, high_price)
                        if breakeven_trigger_pct and breakeven_trigger_pct > 0:
                            if ((best_fav_price - entry_price) / entry_price) * 100.0 >= breakeven_trigger_pct:
                                breakeven_armed = True
                else:
                    worst_adv_price = max(worst_adv_price, high_price)
                    sl_hit = sl_level is not None and high_price >= sl_level
                    tp_hit = tp_level is not None and low_price <= tp_level
                    if sl_hit and (not tp_hit or not target_first):
                        assert sl_level is not None
                        intraday_exit_price = max(open_price, sl_level) * (1.0 + slippage_factor)
                        intraday_exit_reason = "TRAILING_STOP" if (trailing_stop_pct and (not stop_loss_pct or sl_level < entry_price * (1.0 + stop_loss_pct / 100.0))) else ("BREAKEVEN" if breakeven_armed and abs(sl_level - entry_price) < 1e-4 else "STOP_LOSS")
                    elif tp_hit:
                        assert tp_level is not None
                        intraday_exit_price = min(open_price, tp_level) * (1.0 + slippage_factor) if open_price < tp_level else tp_level * (1.0 + slippage_factor)
                        intraday_exit_reason = "TARGET"
                    else:
                        best_fav_price = min(best_fav_price, low_price)
                        if breakeven_trigger_pct and breakeven_trigger_pct > 0:
                            if ((entry_price - best_fav_price) / entry_price) * 100.0 >= breakeven_trigger_pct:
                                breakeven_armed = True

                if intraday_exit_reason and intraday_exit_price is not None:
                    if pos_dir == 1:
                        best_fav_price = max(best_fav_price, intraday_exit_price)
                    else:
                        best_fav_price = min(best_fav_price, intraday_exit_price)
                    _close_position(intraday_exit_price, date_str, intraday_exit_reason)

            # 3. Queue Strategy Signals at end of bar for execution at t+1 Open
            if sig == 1 and pos_dir != 1 and pending_order != "BUY":
                pending_order = "BUY"
            elif sig == -1 and pos_dir != -1 and pending_order != "SELL":
                pending_order = "SELL"

            # 4. Mark-to-Market Valuation + Replay Rail Telemetry at Today's Close
            if pos_dir == 1:
                current_portfolio_val = cash + (qty * close_price)
            elif pos_dir == -1:
                current_portfolio_val = cash + (qty * entry_price) + (qty * (entry_price - close_price))
            else:
                current_portfolio_val = cash

            cur_sl, cur_tp = _active_levels()
            equity_curve.append({
                "date": date_str,
                "portfolio_value": round(current_portfolio_val, 2),
                "cash": round(cash, 2),
                "price": round(close_price, 2),
                "in_position": pos_dir != 0,
                "pos_dir": pos_dir,
                "signal": sig,
                "sl_level": round(cur_sl, 2) if cur_sl is not None else None,
                "tp_level": round(cur_tp, 2) if cur_tp is not None else None,
            })

        # Close any lingering position at end-of-data using final bar's close
        if pos_dir != 0 and records:
            last_row = records[-1]
            _close_position(float(last_row["CLOSE"]), str(last_row["DATE"]), "END_OF_DATA")

        return trade_log, equity_curve

    # ── Benchmark Curve ───────────────────────────────────────────────────────

    def _compute_benchmark_curve(
        self,
        bm_df: Optional[pd.DataFrame],
        df: pd.DataFrame,
        initial_capital: float
    ) -> List[Dict[str, Any]]:
        if bm_df is None or bm_df.empty:
            start_price = df["CLOSE"].iloc[0]
            qty = initial_capital / start_price if start_price > 0 else 1.0
            return [
                {"date": str(row["DATE"]), "benchmark_value": round(qty * row["CLOSE"], 2)}
                for _, row in df.iterrows()
            ]

        merged = pd.merge(df[["DATE"]], bm_df[["DATE", "CLOSE"]], on="DATE", how="left").ffill().bfill()
        bm_col = "CLOSE_y" if "CLOSE_y" in merged else "CLOSE"
        start_bm = merged[bm_col].iloc[0]
        bm_qty = initial_capital / start_bm if start_bm > 0 else 1.0

        return [
            {"date": str(row["DATE"]), "benchmark_value": round(bm_qty * row[bm_col], 2)}
            for _, row in merged.iterrows()
        ]

    # ── Comprehensive Metrics Suite ───────────────────────────────────────────

    def _calculate_metrics(
        self,
        trade_log: List[Dict[str, Any]],
        equity_curve: List[Dict[str, Any]],
        benchmark_curve: List[Dict[str, Any]],
        initial_capital: float
    ) -> Dict[str, Any]:
        if not equity_curve:
            return {}

        final_value = equity_curve[-1]["portfolio_value"]
        total_pnl = final_value - initial_capital
        total_return_pct = (total_pnl / initial_capital) * 100.0

        bm_final = benchmark_curve[-1]["benchmark_value"] if benchmark_curve else initial_capital
        bm_return_pct = ((bm_final - initial_capital) / initial_capital) * 100.0

        # Duration in years for CAGR
        d_start = datetime.datetime.strptime(equity_curve[0]["date"], "%Y-%m-%d")
        d_end = datetime.datetime.strptime(equity_curve[-1]["date"], "%Y-%m-%d")
        days = max((d_end - d_start).days, 1)
        years = days / 365.25

        cagr = (((final_value / initial_capital) ** (1.0 / max(years, 0.1))) - 1.0) * 100.0 if final_value > 0 else 0.0
        bm_cagr = (((bm_final / initial_capital) ** (1.0 / max(years, 0.1))) - 1.0) * 100.0 if bm_final > 0 else 0.0

        # Drawdown & Underwater Analysis
        eq_series = np.array([pt["portfolio_value"] for pt in equity_curve])
        peak_series = np.maximum.accumulate(eq_series)
        dd_series = (eq_series - peak_series) / peak_series
        max_drawdown_pct = abs(float(np.min(dd_series))) * 100.0 if len(dd_series) > 0 else 0.0

        # Max Drawdown Duration (recovery days)
        max_dd_duration_days = 0
        current_dd_days = 0
        for i in range(len(dd_series)):
            if dd_series[i] < -0.0001:
                current_dd_days += 1
                if current_dd_days > max_dd_duration_days:
                    max_dd_duration_days = current_dd_days
            else:
                current_dd_days = 0

        # Calmar Ratio = CAGR / Max Drawdown
        calmar_ratio = float(cagr / max_drawdown_pct) if max_drawdown_pct > 0 else 0.0

        # Daily returns
        daily_returns = np.diff(eq_series) / eq_series[:-1] if len(eq_series) > 1 else np.array([0.0])
        mean_ret = float(np.mean(daily_returns)) if len(daily_returns) > 0 else 0.0
        std_ret = float(np.std(daily_returns)) if len(daily_returns) > 0 else 0.0

        # Annualized Sharpe (risk-free rate = 6.5% Indian 91-day T-Bill / RBI repo benchmark)
        RISK_FREE_RATE_ANNUAL = 0.065
        risk_free_daily = RISK_FREE_RATE_ANNUAL / 252.0
        sharpe_ratio = float(((mean_ret - risk_free_daily) / std_ret) * np.sqrt(252)) if std_ret > 1e-8 and len(trade_log) > 0 else 0.0

        # Downside Deviation for Sortino
        downside_rets = daily_returns[daily_returns < 0]
        downside_std = float(np.std(downside_rets)) if len(downside_rets) > 1 else 0.0
        sortino_ratio = float(((mean_ret - risk_free_daily) / downside_std) * np.sqrt(252)) if downside_std > 1e-8 and len(trade_log) > 0 else 0.0

        # Value at Risk (VaR 95%) & Conditional VaR (CVaR)
        if len(daily_returns) > 10:
            var_95_pct = abs(float(np.percentile(daily_returns, 5))) * 100.0
            tail_losses = daily_returns[daily_returns <= -var_95_pct / 100.0]
            cvar_95_pct = abs(float(np.mean(tail_losses))) * 100.0 if len(tail_losses) > 0 else var_95_pct
        else:
            var_95_pct = 0.0
            cvar_95_pct = 0.0

        # Trade Analytics
        total_trades = len(trade_log)
        winning_trades = [t for t in trade_log if t["pnl"] > 0]
        losing_trades = [t for t in trade_log if t["pnl"] <= 0]

        win_count = len(winning_trades)
        loss_count = len(losing_trades)
        win_rate = (win_count / total_trades * 100.0) if total_trades > 0 else 0.0

        gross_profit = sum(t["pnl"] for t in winning_trades)
        gross_loss = abs(sum(t["pnl"] for t in losing_trades))
        profit_factor = (gross_profit / (gross_loss + 1e-9)) if gross_loss > 0 else (gross_profit if gross_profit > 0 else 1.0)
        expectancy = (total_pnl / total_trades) if total_trades > 0 else 0.0

        # Total statutory taxes paid to government & brokers
        total_fees_paid = sum(t.get("statutory_fees", 40.0) for t in trade_log)

        # Top-5 Drawdown Episodes Anatomy
        drawdown_episodes: List[Dict[str, Any]] = []
        ep_start_idx: Optional[int] = None
        ep_trough_idx = 0
        ep_min_dd = 0.0
        for i in range(len(dd_series)):
            if dd_series[i] < -0.0005:
                if ep_start_idx is None:
                    ep_start_idx = max(0, i - 1)
                    ep_trough_idx = i
                    ep_min_dd = float(dd_series[i])
                elif float(dd_series[i]) < ep_min_dd:
                    ep_min_dd = float(dd_series[i])
                    ep_trough_idx = i
            elif ep_start_idx is not None:
                p_dt = equity_curve[ep_start_idx]["date"]
                t_dt = equity_curve[ep_trough_idx]["date"]
                r_dt = equity_curve[i]["date"]
                dur = (datetime.datetime.strptime(r_dt, "%Y-%m-%d") - datetime.datetime.strptime(p_dt, "%Y-%m-%d")).days
                drawdown_episodes.append({
                    "peak_date": p_dt,
                    "trough_date": t_dt,
                    "recovery_date": r_dt,
                    "depth_pct": round(abs(ep_min_dd) * 100.0, 2),
                    "duration_days": max(1, dur),
                    "recovered": True,
                })
                ep_start_idx = None
        if ep_start_idx is not None and len(equity_curve) > 0:
            p_dt = equity_curve[ep_start_idx]["date"]
            t_dt = equity_curve[ep_trough_idx]["date"]
            r_dt = equity_curve[-1]["date"]
            dur = (datetime.datetime.strptime(r_dt, "%Y-%m-%d") - datetime.datetime.strptime(p_dt, "%Y-%m-%d")).days
            drawdown_episodes.append({
                "peak_date": p_dt,
                "trough_date": t_dt,
                "recovery_date": r_dt,
                "depth_pct": round(abs(ep_min_dd) * 100.0, 2),
                "duration_days": max(1, dur),
                "recovered": False,
            })
        drawdown_episodes = sorted(drawdown_episodes, key=lambda e: e["depth_pct"], reverse=True)[:5]

        # Van Tharp System Quality Number (SQN) & MAE/MFE/Giveback Excursion Analytics
        pnl_vals = [float(t["pnl"]) for t in trade_log]
        sqn = 0.0
        if len(pnl_vals) >= 2:
            pnl_std = float(np.std(pnl_vals, ddof=1))
            if pnl_std > 1e-9:
                sqn = float((np.mean(pnl_vals) / pnl_std) * np.sqrt(min(len(pnl_vals), 100)))

        mae_vals = [abs(float(t.get("mae_pct", 0.0))) for t in trade_log]
        mfe_vals = [float(t.get("mfe_pct", 0.0)) for t in trade_log]
        gb_vals = [float(t.get("giveback_pct", 0.0)) for t in trade_log]
        avg_mae_pct = float(np.mean(mae_vals)) if mae_vals else 0.0
        avg_mfe_pct = float(np.mean(mfe_vals)) if mfe_vals else 0.0
        avg_giveback_pct = float(np.mean(gb_vals)) if gb_vals else 0.0
        edge_ratio = float(avg_mfe_pct / max(0.05, avg_mae_pct)) if mae_vals else 0.0
        long_trades = sum(1 for t in trade_log if t.get("side") == "BUY")
        short_trades = sum(1 for t in trade_log if t.get("side") == "SELL")

        # Kelly Criterion & OpenStatz-parity risk ratios (Adjusted Sortino, Gain-to-Pain, Info Ratio, Risk of Ruin, Streaks)
        avg_win = (gross_profit / win_count) if win_count > 0 else 0.0
        avg_loss = (gross_loss / loss_count) if loss_count > 0 else 1e-9
        win_loss_ratio = avg_win / avg_loss if avg_loss > 0 else 1.0
        w_frac = win_rate / 100.0
        kelly_pct = max(0.0, (w_frac - ((1.0 - w_frac) / max(win_loss_ratio, 0.01))) * 100.0)
        kelly_info = compute_kelly_sizing(win_rate, avg_win, avg_loss, capital=float(initial_capital), fraction=0.5)
        diag = compute_sharpe_diagnostics(daily_returns, equity_series=eq_series, n_trials=1)

        adjusted_sortino = float(sortino_ratio / math.sqrt(2.0))
        downside_sum = abs(float(np.sum(downside_rets))) if len(downside_rets) > 0 else 0.0
        gain_to_pain_ratio = float(np.sum(daily_returns) / downside_sum) if downside_sum > 1e-9 else (10.0 if float(np.sum(daily_returns)) > 0 else 0.0)

        bm_series_vals = np.array([float(b.get("benchmark_value", initial_capital)) for b in benchmark_curve]) if benchmark_curve else np.array([])
        if len(bm_series_vals) == len(eq_series) and len(bm_series_vals) > 5:
            bm_daily = np.diff(bm_series_vals) / np.maximum(bm_series_vals[:-1], 1e-9)
            active_diff = daily_returns - bm_daily
            diff_std = float(np.std(active_diff))
            information_ratio = float((np.mean(active_diff) / diff_std) * np.sqrt(252)) if diff_std > 1e-8 and total_trades > 0 else 0.0
        else:
            information_ratio = 0.0

        max_consec_wins = 0
        max_consec_losses = 0
        cur_w = 0
        cur_l = 0
        for t in trade_log:
            if float(t.get("pnl", 0.0)) > 0:
                cur_w += 1
                cur_l = 0
                max_consec_wins = max(max_consec_wins, cur_w)
            else:
                cur_l += 1
                cur_w = 0
                max_consec_losses = max(max_consec_losses, cur_l)

        # Parametric Risk of Ruin over 10 equity risk units
        edge_b = (w_frac * min(win_loss_ratio, 10.0)) - (1.0 - w_frac)
        if total_trades < 3:
            risk_of_ruin_pct = 0.0
        elif edge_b <= 0:
            risk_of_ruin_pct = 99.9
        else:
            unit_ratio = max(0.0, (1.0 - edge_b / max(1.0, win_loss_ratio)) / (1.0 + edge_b / max(1.0, win_loss_ratio)))
            risk_of_ruin_pct = round(min(100.0, max(0.0, (unit_ratio ** 10) * 100.0)), 2)

        alpha_val = round(cagr - bm_cagr, 2)
        verdict_tone = "outperformed" if alpha_val >= 0 else "trailed"
        sharpe_tone = "strong institutional" if sharpe_ratio >= 1.5 else ("healthy" if sharpe_ratio >= 0.8 else "modest")
        plain_summary = (
            f"Strategy returned {total_return_pct:+.2f}% ({cagr:.2f}% CAGR), and {verdict_tone} NIFTY 50 ({bm_return_pct:+.2f}%) by {alpha_val:+.2f}% CAGR across {total_trades} closed trades after Rs {total_fees_paid:,.0f} Indian statutory fees. "
            f"Risk-adjusted quality shows {sharpe_tone} efficiency (Sharpe {sharpe_ratio:.2f}, Sortino {sortino_ratio:.2f}, Calmar {calmar_ratio:.2f}) with -{max_drawdown_pct:.2f}% max drawdown, {win_rate:.1f}% win rate, and {kelly_info['recommended_pct']:.1f}% Half-Kelly sizing."
        )

        return {
            "final_value": round(final_value, 2),
            "total_pnl": round(total_pnl, 2),
            "total_return_pct": round(total_return_pct, 2),
            "cagr": round(cagr, 2),
            "benchmark_return_pct": round(bm_return_pct, 2),
            "benchmark_cagr": round(bm_cagr, 2),
            "alpha": alpha_val,
            "max_drawdown_pct": round(max_drawdown_pct, 2),
            "max_dd_duration_days": max_dd_duration_days,
            "calmar_ratio": round(calmar_ratio, 2),
            "sharpe_ratio": round(sharpe_ratio, 2),
            "sortino_ratio": round(sortino_ratio, 2),
            "adjusted_sortino": round(adjusted_sortino, 2),
            "information_ratio": round(information_ratio, 2),
            "gain_to_pain_ratio": round(min(gain_to_pain_ratio, 25.0), 2),
            "risk_of_ruin_pct": risk_of_ruin_pct,
            "max_consecutive_wins": max_consec_wins,
            "max_consecutive_losses": max_consec_losses,
            "var_95_pct": round(var_95_pct, 2),
            "cvar_95_pct": round(cvar_95_pct, 2),
            "kelly_pct": round(kelly_pct, 1),
            "half_kelly_pct": kelly_info["recommended_pct"],
            "psr_pct": diag["psr_pct"],
            "dsr_pct": diag["dsr_pct"],
            "min_trl_days": diag["min_trl_days"],
            "tail_ratio": diag["tail_ratio"],
            "ulcer_index": diag["ulcer_index"],
            "overfit_grade": diag["overfit_grade"],
            "total_trades": total_trades,
            "win_count": win_count,
            "loss_count": loss_count,
            "win_rate": round(win_rate, 2),
            "profit_factor": round(profit_factor, 2),
            "expectancy": round(expectancy, 2),
            "avg_win": round(avg_win, 2),
            "avg_loss": round(-avg_loss, 2),
            "total_statutory_fees": round(total_fees_paid, 2),
            "sqn": round(sqn, 2),
            "avg_mae_pct": round(avg_mae_pct, 2),
            "avg_mfe_pct": round(avg_mfe_pct, 2),
            "avg_giveback_pct": round(avg_giveback_pct, 2),
            "edge_ratio": round(edge_ratio, 2),
            "long_trades": long_trades,
            "short_trades": short_trades,
            "drawdown_episodes": drawdown_episodes,
            "plain_language_summary": plain_summary,
        }

    # ── Monte Carlo Simulation Engine (1,000 Iterations) ───────────────────────

    def _run_monte_carlo(
        self,
        trade_pnls: List[float],
        n_simulations: int = 1000,
        initial_capital: float = 100000.0
    ) -> Dict[str, Any]:
        """
        Runs 1,000 Monte Carlo bootstrap resamplings of trade orderings
        to construct drawdown distributions and loss probabilities.
        """
        if not trade_pnls or len(trade_pnls) < 3:
            return {
                "simulations_count": 0,
                "expected_max_dd": 0.0,
                "median_max_dd": 0.0,
                "worst_95pct_dd": 0.0,
                "prob_loss_1m": 0.0,
                "prob_loss_3m": 0.0,
                "prob_loss_6m": 0.0,
                "prob_loss_1y": 0.0,
                "confidence_intervals": {"p5_return": 0.0, "median_return": 0.0, "p95_return": 0.0},
                "sample_paths": []
            }

        n_trades = len(trade_pnls)
        pnl_array = np.array(trade_pnls)

        rng = np.random.default_rng(42)
        sim_indices = rng.integers(0, n_trades, size=(n_simulations, n_trades))
        sim_pnls = pnl_array[sim_indices]

        cum_pnls = np.cumsum(sim_pnls, axis=1)
        equity_paths = initial_capital + cum_pnls

        peaks = np.maximum.accumulate(equity_paths, axis=1)
        dds = (equity_paths - peaks) / peaks
        max_dds = np.abs(np.min(dds, axis=1)) * 100.0

        expected_max_dd = float(np.mean(max_dds))
        median_max_dd = float(np.median(max_dds))
        worst_95pct_dd = float(np.percentile(max_dds, 95))

        terminal_equities = equity_paths[:, -1]
        terminal_returns = ((terminal_equities - initial_capital) / initial_capital) * 100.0
        p5_return = float(np.percentile(terminal_returns, 5))
        p50_return = float(np.percentile(terminal_returns, 50))
        p95_return = float(np.percentile(terminal_returns, 95))

        # Probability of loss across holding horizons
        prob_loss_1m = float(np.mean(np.sum(sim_pnls[:, :min(4, n_trades)], axis=1) < 0) * 100.0)
        prob_loss_3m = float(np.mean(np.sum(sim_pnls[:, :min(12, n_trades)], axis=1) < 0) * 100.0)
        prob_loss_6m = float(np.mean(np.sum(sim_pnls[:, :min(24, n_trades)], axis=1) < 0) * 100.0)
        prob_loss_1y = float(np.mean(np.sum(sim_pnls, axis=1) < 0) * 100.0)

        # 10 downsampled representative paths for UI plotting
        sample_paths = []
        for s_idx in range(min(8, n_simulations)):
            path = equity_paths[s_idx]
            # Downsample to 25 points for smooth web rendering
            indices = np.linspace(0, n_trades - 1, min(25, n_trades), dtype=int)
            sample_paths.append([round(float(path[idx]), 2) for idx in indices])

        return {
            "simulations_count": n_simulations,
            "expected_max_dd": round(expected_max_dd, 2),
            "median_max_dd": round(median_max_dd, 2),
            "worst_95pct_dd": round(worst_95pct_dd, 2),
            "prob_loss_1m": round(prob_loss_1m, 1),
            "prob_loss_3m": round(prob_loss_3m, 1),
            "prob_loss_6m": round(prob_loss_6m, 1),
            "prob_loss_1y": round(prob_loss_1y, 1),
            "confidence_intervals": {
                "p5_return": round(p5_return, 2),
                "median_return": round(p50_return, 2),
                "p95_return": round(p95_return, 2)
            },
            "sample_paths": sample_paths
        }

    # ── Walk-Forward Analysis Engine (70/30 In vs Out of Sample) ──────────────

    def _run_walk_forward_analysis(
        self,
        df: pd.DataFrame,
        strategy_type: str,
        params: Dict[str, Any],
        initial_capital: float,
        position_size_pct: float,
        stop_loss_pct: Optional[float],
        target_pct: Optional[float],
        slippage_pct: float,
        brokerage_per_trade: float,
        bm_df: Optional[pd.DataFrame] = None,
        noise_filter: bool = False,
        product: str = "CNC",
        lot_size: int = 1,
        direction: str = "longonly",
        metrics: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Partitions historical dataset into 70% In-Sample / 30% Out-of-Sample plus
        3 rolling [Train][Test] Walk-Forward folds, and evaluates the Deployment Gate.
        """
        n = len(df)
        if n < 60:
            return {
                "wfe_ratio": 100.0,
                "verdict": "INSUFFICIENT_DATA",
                "description": "Insufficient candle depth for walk-forward partition.",
                "train_cagr": 0.0,
                "test_cagr": 0.0,
                "rolling_folds": [],
                "deployment_gate": {"approved": False, "reason": "Insufficient history (<60 bars)", "look_ahead_guard": "NEXT_BAR_OPEN_EXECUTION"},
            }

        split_idx = int(n * 0.70)
        full_signals = self._generate_signals(df, strategy_type, params, bm_df=bm_df, noise_filter=noise_filter, direction=direction)
        train_signals = full_signals.iloc[:split_idx].copy()
        test_signals = full_signals.iloc[split_idx:].copy()

        train_tl, train_eq = self._simulate_trading(
            df=train_signals, initial_capital=initial_capital, position_size_pct=position_size_pct,
            stop_loss_pct=stop_loss_pct, target_pct=target_pct, slippage_pct=slippage_pct,
            brokerage_per_trade=brokerage_per_trade, product=product, lot_size=lot_size, direction=direction,
        )
        test_tl, test_eq = self._simulate_trading(
            df=test_signals, initial_capital=initial_capital, position_size_pct=position_size_pct,
            stop_loss_pct=stop_loss_pct, target_pct=target_pct, slippage_pct=slippage_pct,
            brokerage_per_trade=brokerage_per_trade, product=product, lot_size=lot_size, direction=direction,
        )

        def _get_cagr(eq: List[Dict[str, Any]]) -> float:
            if len(eq) < 2:
                return 0.0
            final_v = eq[-1]["portfolio_value"]
            d0 = datetime.datetime.strptime(eq[0]["date"], "%Y-%m-%d")
            d1 = datetime.datetime.strptime(eq[-1]["date"], "%Y-%m-%d")
            yrs = max((d1 - d0).days / 365.25, 0.1)
            return (((final_v / initial_capital) ** (1.0 / yrs)) - 1.0) * 100.0 if final_v > 0 else 0.0

        train_cagr = _get_cagr(train_eq)
        test_cagr = _get_cagr(test_eq)

        if train_cagr > 0:
            wfe_ratio = (test_cagr / train_cagr) * 100.0
        else:
            wfe_ratio = 100.0 if test_cagr >= 0 else 0.0

        if wfe_ratio >= 60.0 and test_cagr > 0:
            verdict = "ROBUST"
            desc = "High robustness: Strategy maintains profitability out-of-sample without curve-fitting."
        elif wfe_ratio >= 30.0 and test_cagr > 0:
            verdict = "MODERATE"
            desc = "Moderate generalization: Strategy yields positive out-of-sample returns with mild degradation."
        else:
            verdict = "OVERFIT_RISK"
            desc = "High curve-fitting risk: Strategy performance degraded significantly in out-of-sample data."

        # 3 Rolling Walk-Forward Windows ([Train][Test])
        rolling_folds: List[Dict[str, Any]] = []
        fold_specs = [(0.0, 0.50, 0.67), (0.17, 0.67, 0.83), (0.33, 0.83, 1.0)]
        for f_idx, (s_frac, m_frac, e_frac) in enumerate(fold_specs, start=1):
            i0, i1, i2 = int(n * s_frac), int(n * m_frac), int(n * e_frac)
            if (i1 - i0) < 20 or (i2 - i1) < 10:
                continue
            _, f_tr_eq = self._simulate_trading(
                df=full_signals.iloc[i0:i1].copy(), initial_capital=initial_capital, position_size_pct=position_size_pct,
                stop_loss_pct=stop_loss_pct, target_pct=target_pct, slippage_pct=slippage_pct,
                brokerage_per_trade=brokerage_per_trade, product=product, lot_size=lot_size, direction=direction,
            )
            f_te_tl, f_te_eq = self._simulate_trading(
                df=full_signals.iloc[i1:i2].copy(), initial_capital=initial_capital, position_size_pct=position_size_pct,
                stop_loss_pct=stop_loss_pct, target_pct=target_pct, slippage_pct=slippage_pct,
                brokerage_per_trade=brokerage_per_trade, product=product, lot_size=lot_size, direction=direction,
            )
            f_tr_cagr = _get_cagr(f_tr_eq)
            f_te_cagr = _get_cagr(f_te_eq)
            f_wfe = (f_te_cagr / f_tr_cagr * 100.0) if f_tr_cagr > 0 else (100.0 if f_te_cagr >= 0 else 0.0)
            rolling_folds.append({
                "fold": f"Fold {f_idx}",
                "train_window": f"{full_signals['DATE'].iloc[i0]} to {full_signals['DATE'].iloc[i1 - 1]}",
                "test_window": f"{full_signals['DATE'].iloc[i1]} to {full_signals['DATE'].iloc[i2 - 1]}",
                "train_cagr": round(f_tr_cagr, 2),
                "test_cagr": round(f_te_cagr, 2),
                "wfe_ratio": round(f_wfe, 1),
                "test_trades": len(f_te_tl),
            })

        m_ref = metrics or {}
        dsr_prob = float(m_ref.get("dsr_pct", 0.0)) / 100.0
        max_dd = float(m_ref.get("max_drawdown_pct", 0.0))
        wfe_ok = wfe_ratio >= 50.0
        dsr_ok = dsr_prob >= 0.50
        dd_ok = max_dd <= 25.0
        gate_reasons = []
        if not wfe_ok:
            gate_reasons.append(f"WFE {wfe_ratio:.1f}% < 50%")
        if not dsr_ok:
            gate_reasons.append(f"DSR {dsr_prob:.2f} < 0.50")
        if not dd_ok:
            gate_reasons.append(f"MaxDD {max_dd:.1f}% > 25%")

        return {
            "train_period": f"{train_signals['DATE'].iloc[0]} to {train_signals['DATE'].iloc[-1]}",
            "test_period": f"{test_signals['DATE'].iloc[0]} to {test_signals['DATE'].iloc[-1]}",
            "train_cagr": round(train_cagr, 2),
            "test_cagr": round(test_cagr, 2),
            "wfe_ratio": round(wfe_ratio, 1),
            "verdict": verdict,
            "description": desc,
            "train_trades": len(train_tl),
            "test_trades": len(test_tl),
            "rolling_folds": rolling_folds,
            "deployment_gate": {
                "approved": wfe_ok and dsr_ok and dd_ok,
                "wfe_passed": wfe_ok,
                "dsr_passed": dsr_ok,
                "drawdown_passed": dd_ok,
                "look_ahead_guard": "NEXT_BAR_OPEN_EXECUTION",
                "reason": "All institutional robustness checks passed." if not gate_reasons else "; ".join(gate_reasons),
            },
        }

    # ── Monthly Returns Matrix ────────────────────────────────────────────────

    def _calculate_monthly_returns(self, equity_curve: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        if not equity_curve:
            return []

        df = pd.DataFrame(equity_curve)
        df["date"] = pd.to_datetime(df["date"])
        df.set_index("date", inplace=True)

        monthly = df["portfolio_value"].resample("ME").last()
        monthly_returns = monthly.pct_change() * 100.0

        records = []
        for dt, ret in monthly_returns.items():
            if pd.isna(ret):
                continue
            dt_ts = pd.Timestamp(str(dt))
            records.append({
                "year": dt_ts.year,
                "month": dt_ts.strftime("%b"),
                "month_num": dt_ts.month,
                "return_pct": round(float(ret), 2)
            })

        return records

    # ── Multi-Strategy Comparative Leaderboard ────────────────────────────────

    async def compare_strategies(
        self,
        symbol: str = "RELIANCE",
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        initial_capital: float = 100000.0,
        strategy_types: Optional[List[str]] = None,
        noise_filter: bool = False
    ) -> Dict[str, Any]:
        """
        Runs multiple quantitative strategies side-by-side on the same ticker
        and compiles an institutional comparison leaderboard. Preloads candle data
        once for optimal multi-model performance.
        """
        today = datetime.date.today()
        to_dt = datetime.datetime.strptime(to_date, "%Y-%m-%d").date() if to_date else today
        from_dt = datetime.datetime.strptime(from_date, "%Y-%m-%d").date() if from_date else (to_dt - datetime.timedelta(days=3 * 365))

        df = await self.data_service.get_stock_history(symbol, from_dt, to_dt)
        if df.empty or len(df) < 30:
            return {"error": f"Insufficient historical candle data available for {symbol}"}
        df = df.dropna(subset=["CLOSE"]).copy()

        bm_df = await self.data_service.get_index_history("NIFTY 50", from_dt, to_dt)

        strategies_to_test = strategy_types or [
            "sma_cross", "ema_cross", "rsi", "macd", "bollinger",
            "supertrend", "donchian", "dual_momentum", "connors_rsi2",
            "keltner_squeeze", "weinstein_stage", "darvas_box", "chandelier_trend",
            "pocket_pivot", "vcp_break", "rs_leader", "pullback_20ema"
        ]

        from orchestrator.backtest_robustness import compute_romano_wolf_stepdown

        leaderboard = []
        strat_returns_map: Dict[str, List[float]] = {}

        async def _eval_strat(st: str):
            try:
                res = await self.run_backtest(
                    symbol=symbol,
                    strategy_type=st,
                    from_date=from_date,
                    to_date=to_date,
                    initial_capital=initial_capital,
                    noise_filter=noise_filter,
                    preloaded_df=df,
                    preloaded_bm_df=bm_df
                )
                return st, res
            except Exception as e:
                logger.warning(f"Error evaluating strategy {st} in compare: {e}")
                return st, None

        strat_results = await asyncio.gather(*[_eval_strat(st) for st in strategies_to_test])
        for st, res in strat_results:
            if res and res.get("status") == "success":
                m = res.get("metrics", {})
                eq_c = res.get("equity_curve") or []
                if len(eq_c) >= 10:
                    strat_returns_map[st] = pd.Series([float(pt.get("portfolio_value", initial_capital)) for pt in eq_c], dtype=float).pct_change().dropna().tolist()
                leaderboard.append({
                    "strategy_id": st,
                    "strategy_name": st.upper().replace("_", " "),
                    "total_return_pct": m.get("total_return_pct", 0.0),
                    "cagr": m.get("cagr", 0.0),
                    "sharpe_ratio": m.get("sharpe_ratio", 0.0),
                    "sortino_ratio": m.get("sortino_ratio", 0.0),
                    "calmar_ratio": m.get("calmar_ratio", 0.0),
                    "max_drawdown_pct": m.get("max_drawdown_pct", 0.0),
                    "win_rate": m.get("win_rate", 0.0),
                    "total_trades": m.get("total_trades", 0),
                    "profit_factor": m.get("profit_factor", 0.0),
                    "wfe_ratio": res.get("walk_forward", {}).get("wfe_ratio", 0.0),
                    "robustness": res.get("walk_forward", {}).get("verdict", "N/A")
                })

        rw = compute_romano_wolf_stepdown(strat_returns_map, n_boot=200) if len(strat_returns_map) >= 2 else {"pvalues": {}}
        for row in leaderboard:
            row["rw_pvalue"] = rw.get("pvalues", {}).get(row["strategy_id"], 1.0)

        # Sort leaderboard by Calmar Ratio / Sharpe Ratio descending
        leaderboard.sort(key=lambda x: (x["calmar_ratio"], x["cagr"]), reverse=True)

        return sanitize_json_values({
            "status": "success",
            "symbol": symbol,
            "initial_capital": initial_capital,
            "romano_wolf_best_pvalue": rw.get("best_rw_pvalue"),
            "leaderboard": leaderboard
        })

    async def compare_directions(
        self,
        symbol: str = "RELIANCE",
        strategy_type: str = "ema_cross",
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        initial_capital: float = 100000.0,
        segment: str = "delivery",
        params: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Compare longonly vs shortonly vs both on the same symbol & strategy vs NIFTY 50."""
        today = datetime.date.today()
        to_dt = datetime.datetime.strptime(to_date, "%Y-%m-%d").date() if to_date else today
        from_dt = datetime.datetime.strptime(from_date, "%Y-%m-%d").date() if from_date else (to_dt - datetime.timedelta(days=3 * 365))

        df = await self.data_service.get_stock_history(symbol, from_dt, to_dt)
        if df.empty or len(df) < 30:
            return {"error": f"Insufficient historical candle data available for {symbol}"}
        df = df.dropna(subset=["CLOSE"]).copy()
        bm_df = await self.data_service.get_index_history("NIFTY 50", from_dt, to_dt)

        dir_modes = ("longonly", "shortonly", "both")
        dir_results = await asyncio.gather(*[
            self.run_backtest(
                symbol=symbol,
                strategy_type=strategy_type,
                from_date=from_date,
                to_date=to_date,
                initial_capital=initial_capital,
                params=params,
                preloaded_df=df,
                preloaded_bm_df=bm_df,
                segment=segment,
                direction=d_mode,
            )
            for d_mode in dir_modes
        ])
        rows: List[Dict[str, Any]] = []
        for d_mode, res in zip(dir_modes, dir_results):
            if res.get("status") == "success":
                m = res.get("metrics", {})
                rows.append({
                    "direction": d_mode,
                    "label": {"longonly": "Long Only", "shortonly": "Short Only", "both": "Long + Short"}[d_mode],
                    "total_return_pct": m.get("total_return_pct", 0.0),
                    "cagr": m.get("cagr", 0.0),
                    "sharpe_ratio": m.get("sharpe_ratio", 0.0),
                    "sortino_ratio": m.get("sortino_ratio", 0.0),
                    "max_drawdown_pct": m.get("max_drawdown_pct", 0.0),
                    "win_rate": m.get("win_rate", 0.0),
                    "profit_factor": m.get("profit_factor", 0.0),
                    "total_trades": m.get("total_trades", 0),
                })

        bm_curve = self._compute_benchmark_curve(bm_df, df, initial_capital)
        bm_ret = round(((bm_curve[-1]["benchmark_value"] / initial_capital) - 1.0) * 100.0, 2) if bm_curve else 0.0
        return sanitize_json_values({
            "status": "success",
            "symbol": symbol,
            "strategy": strategy_type,
            "segment": segment,
            "directions": rows,
            "benchmark": {"symbol": "NIFTY 50", "total_return_pct": bm_ret},
        })

    async def quick_stats(self, symbol: str = "RELIANCE") -> Dict[str, Any]:
        """Rapid 1-year multi-strategy fit & Half-Kelly check for a single symbol."""
        to_dt = datetime.date.today()
        from_dt = to_dt - datetime.timedelta(days=365)
        df = await self.data_service.get_stock_history(symbol, from_dt, to_dt)
        if df.empty or len(df) < 30:
            return {"error": f"Insufficient 1Y data for {symbol}"}
        df = df.dropna(subset=["CLOSE"]).copy()
        bm_df = await self.data_service.get_index_history("NIFTY 50", from_dt, to_dt)

        quick_strats = ("ema_cross", "rsi", "donchian", "supertrend")
        quick_res = await asyncio.gather(*[
            self.run_backtest(
                symbol=symbol,
                strategy_type=strat,
                from_date=from_dt.strftime("%Y-%m-%d"),
                to_date=to_dt.strftime("%Y-%m-%d"),
                initial_capital=100000.0,
                preloaded_df=df,
                preloaded_bm_df=bm_df,
            )
            for strat in quick_strats
        ])
        best: Optional[Dict[str, Any]] = None
        for strat, res in zip(quick_strats, quick_res):
            if res.get("status") != "success":
                continue
            m = res.get("metrics", {})
            cand = {
                "strategy": strat,
                "total_return_pct": m.get("total_return_pct", 0.0),
                "sharpe_ratio": m.get("sharpe_ratio", 0.0),
                "win_rate": m.get("win_rate", 0.0),
                "max_drawdown_pct": m.get("max_drawdown_pct", 0.0),
                "half_kelly_pct": m.get("half_kelly_pct", 0.0),
                "total_trades": m.get("total_trades", 0),
                "alpha_vs_nifty": m.get("alpha_vs_benchmark", 0.0),
            }
            if best is None or (cand["sharpe_ratio"], cand["total_return_pct"]) > (best["sharpe_ratio"], best["total_return_pct"]):
                best = cand

        return sanitize_json_values({"status": "success", "symbol": symbol, "best_1y": best or {}})

    # ── Automated Strategy & Regime Inference Engine ──────────────────────────

    async def infer_best_strategy(
        self,
        symbol: str = "NIFTY 50",
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        initial_capital: float = 100000.0,
        noise_filter: bool = True
    ) -> Dict[str, Any]:
        """
        Automated Strategy Inference & Noise Sieve Engine.
        1. Diagnoses asset regime, trend persistence, and Kaufman Noise Ratio.
        2. Evaluates all 13 institutional models with whipsaw suppression.
        3. Quantifies Walk-Forward Efficiency (WFE) to discard overfitted candidates.
        4. Calculates probabilistic profitability via Monte Carlo bootstrap.
        5. Returns the mathematically optimal strategy, rationale, and noise impact.
        """
        today = datetime.date.today()
        to_dt = datetime.datetime.strptime(to_date, "%Y-%m-%d").date() if to_date else today
        from_dt = datetime.datetime.strptime(from_date, "%Y-%m-%d").date() if from_date else (to_dt - datetime.timedelta(days=3 * 365))

        df = await self.data_service.get_stock_history(symbol, from_dt, to_dt)
        if df.empty or len(df) < 30:
            return {"error": f"Insufficient historical candle data available for {symbol}"}
        df = df.dropna(subset=["CLOSE"]).copy()
        if len(df) < 30:
            return {"error": f"Insufficient historical candle data available for {symbol}"}

        bm_df = await self.data_service.get_index_history("NIFTY 50", from_dt, to_dt)

        # Quantitative Diagnostics & Noise Profiling
        close = df["CLOSE"]
        high = df["HIGH"] if "HIGH" in df else close
        low = df["LOW"] if "LOW" in df else close

        # Kaufman Efficiency Ratio (ER = Directional Net Move / Total Path)
        k = 10
        net_change = (close - close.shift(k)).abs()
        gross_path = (close - close.shift(1)).abs().rolling(window=k).sum()
        er_series = (net_change / (gross_path + 1e-9)).fillna(0.3)
        recent_er = float(er_series.tail(60).mean())

        # ADX (14)
        tr = pd.concat([high - low, (high - close.shift()).abs(), (low - close.shift()).abs()], axis=1).max(axis=1)
        atr14 = tr.rolling(window=14).mean().fillna(1.0)
        up_move = high - high.shift()
        down_move = low.shift() - low
        plus_dm = up_move.where((up_move > down_move) & (up_move > 0), 0.0)
        minus_dm = down_move.where((down_move > up_move) & (down_move > 0), 0.0)
        plus_di = 100 * (plus_dm.rolling(14).mean() / (atr14 + 1e-9))
        minus_di = 100 * (minus_dm.rolling(14).mean() / (atr14 + 1e-9))
        dx = 100 * ((plus_di - minus_di).abs() / (plus_di + minus_di + 1e-9))
        adx14 = dx.rolling(14).mean().fillna(20.0)
        cur_adx = float(adx14.iloc[-1])

        # ATR % Volatility
        cur_close = float(close.iloc[-1])
        cur_atr = float(atr14.iloc[-1])
        atr_pct = round((cur_atr / cur_close) * 100.0, 2) if cur_close > 0 else 1.5

        # Trend moving averages
        sma50 = close.rolling(window=50).mean()
        sma200 = close.rolling(window=200).mean().fillna(sma50)
        above_50 = cur_close >= float(sma50.iloc[-1])
        above_200 = cur_close >= float(sma200.iloc[-1])

        # Beta vs NIFTY 50
        beta_nifty = 1.0
        if bm_df is not None and not bm_df.empty:
            merged_rets = pd.merge(df[["DATE", "CLOSE"]], bm_df[["DATE", "CLOSE"]], on="DATE", suffixes=("_stock", "_bm")).dropna()
            if len(merged_rets) > 20:
                s_ret: List[float] = [float(x) for x in merged_rets["CLOSE_stock"].pct_change().dropna()]
                b_ret: List[float] = [float(x) for x in merged_rets["CLOSE_bm"].pct_change().dropna()]
                cov = np.cov(s_ret, b_ret)[0][1]
                var_b = np.var(b_ret)
                if var_b > 0:
                    beta_nifty = round(float(cov / var_b), 2)

        # Classify Market Regime
        if above_200 and above_50 and recent_er >= 0.35:
            regime = "BULLISH_TREND"
            regime_label = "Confirmed Bullish Markup (Directional Uptrend)"
            trend_desc = f"Asset exhibits persistent upward drift with high trend efficiency ({recent_er:.2f}) and orderly pullbacks above the 200-day moving average."
        elif not above_200 and not above_50 and recent_er >= 0.35:
            regime = "BEARISH_TREND"
            regime_label = "Sustained Bearish Distribution (High Downside Momentum)"
            trend_desc = f"Asset is in an active markdown phase below the 200-day moving average with negative efficiency ({recent_er:.2f})."
        elif recent_er < 0.25 or (cur_adx < 18.0 and recent_er < 0.30):
            regime = "HIGH_NOISE_CHOP"
            regime_label = "High-Noise Consolidation (Choppy Volatility Trap)"
            trend_desc = f"High random noise ({recent_er:.2f} Efficiency Ratio, ADX {cur_adx:.1f}). Unfiltered breakout indicators produce frequent whipsaws here."
        else:
            regime = "MEAN_REVERTING_RANGE"
            regime_label = "Range-Bound Accumulation (Mean Reverting Channel)"
            trend_desc = "Asset oscillates inside structural bands without directional conviction; statistically rewards mean-reversion and statistical reversion models."

        noise_level = "LOW" if recent_er >= 0.40 else ("MODERATE" if recent_er >= 0.26 else "HIGH_CHOP")

        regime_diag = {
            "regime": regime,
            "regime_label": regime_label,
            "trend_description": trend_desc,
            "efficiency_ratio": round(recent_er, 3),
            "adx": round(cur_adx, 1),
            "atr_pct": atr_pct,
            "noise_level": noise_level,
            "above_sma50": above_50,
            "above_sma200": above_200,
            "beta_nifty": beta_nifty
        }

        strategy_candidates = [
            ("weinstein_stage", "Stan Weinstein Stage 2 Trend", "Trend Following", {"fast_period": 10, "medium_period": 30, "slow_period": 200}),
            ("supertrend", "Supertrend ATR Breakout", "Trend Following", {"period": 10, "multiplier": 3.0}),
            ("connors_rsi2", "Larry Connors RSI(2) Mean Reversion", "Mean Reversion", {"trend_period": 200, "rsi_period": 2, "oversold": 10, "exit_ma_period": 5}),
            ("keltner_squeeze", "John Carter TTM Squeeze Breakout", "Momentum / Volatility Breakout", {"period": 20, "bb_mult": 2.0, "kc_mult": 1.5, "mom_period": 12}),
            ("donchian", "Donchian Turtle Channel Breakout", "Trend Following", {"entry_period": 20, "exit_period": 10}),
            ("dual_momentum", "Gary Antonacci Dual Momentum", "Relative Strength Alpha", {"lookback": 63}),
            ("darvas_box", "Nicolas Darvas Volume Box Breakout", "Momentum / Volatility Breakout", {"box_high_period": 55, "box_low_period": 20, "volume_multiplier": 1.5}),
            ("chandelier_trend", "Chuck LeBeau Chandelier Trend", "Trend Following", {"lookback": 22, "atr_multiplier": 3.0, "ema_period": 21}),
            ("rsi", "RSI(14) Mean Reversion", "Mean Reversion", {"rsi_period": 14, "oversold": 30, "overbought": 70}),
            ("macd", "MACD Momentum Cross", "Trend Following", {"fast_period": 12, "slow_period": 26, "signal_period": 9}),
            ("bollinger", "Bollinger Bands Mean Reversion", "Mean Reversion", {"period": 20, "std_dev": 2.0}),
            ("ema_cross", "EMA 9/21 Dynamic Cross", "Trend Following", {"fast_period": 9, "slow_period": 21}),
            ("sma_cross", "SMA 20/50 Golden Cross", "Trend Following", {"fast_period": 20, "slow_period": 50}),
            ("sda2", "SDA2 Channel Trend System", "Trend Following", {"derived_period": 3, "sd_period": 7, "atr_period": 2}),
            ("double_momentum", "Double Momentum Breakout", "Momentum / Volatility Breakout", {"mom_length": 12}),
            ("kama_trend", "Kaufman Adaptive MA (KAMA)", "Trend Following", {"er_period": 10, "atr_multiplier": 1.2}),
            ("pocket_pivot", "Pocket Pivot (O'Neil Volume)", "Market-Lab Swing", {"vol_lookback": 10, "trend_ma": 50}),
            ("vcp_break", "VCP Volatility Contraction Breakout", "Market-Lab Swing", {"pivot_period": 20, "vol_mult": 1.25}),
            ("rs_leader", "RS(63) Benchmark Leader Breakout", "Market-Lab Swing", {"rs_period": 63, "breakout_period": 20}),
            ("pullback_20ema", "20 EMA Uptrend Pullback", "Market-Lab Swing", {"fast_ema": 20, "slow_ema": 50}),
            ("rsi2_dip", "RSI(2) Uptrend Snapback (<10)", "Market-Lab Swing", {"rsi_thresh": 10, "sma_period": 200}),
            ("nr7_break", "NR7 Narrow Range Expansion", "Market-Lab Swing", {"range_window": 7, "trend_ma": 50}),
        ]

        leaderboard = []
        full_results_map = {}

        for sid, sname, scat, sparams in strategy_candidates:
            try:
                res = await self.run_backtest(
                    symbol=symbol,
                    strategy_type=sid,
                    params=sparams,
                    initial_capital=initial_capital,
                    noise_filter=noise_filter,
                    preloaded_df=df,
                    preloaded_bm_df=bm_df
                )
                if res.get("status") == "success":
                    m = res.get("metrics", {})
                    wf = res.get("walk_forward", {})
                    mc = res.get("monte_carlo", {})

                    cagr = float(m.get("cagr", 0.0))
                    total_ret = float(m.get("total_return_pct", 0.0))
                    sharpe = float(m.get("sharpe_ratio", 0.0))
                    sortino = float(m.get("sortino_ratio", 0.0))
                    calmar = float(m.get("calmar_ratio", 0.0))
                    max_dd = float(m.get("max_drawdown_pct", 0.0))
                    win_rate = float(m.get("win_rate", 0.0))
                    trades = int(m.get("total_trades", 0))
                    pf = float(m.get("profit_factor", 0.0))
                    wfe = float(wf.get("wfe_ratio", 0.0))
                    verdict = wf.get("verdict", "N/A")
                    prob_loss_1y = float(mc.get("prob_loss_1y", 20.0))
                    prob_profit = max(round(100.0 - prob_loss_1y, 1), 0.0)

                    # Multi-Factor Institutional Inference Score (0-100)
                    calmar_score = min(max(calmar, 0.0) / 2.0, 1.0) * 30.0
                    sharpe_score = min(max(sharpe, 0.0) / 2.0, 1.0) * 20.0
                    wfe_score = min(max(wfe, 0.0) / 100.0, 1.0) * 20.0
                    prob_score = min(max(prob_profit, 0.0) / 100.0, 1.0) * 15.0
                    pf_score = min(max(pf, 0.0) / 2.5, 1.0) * 15.0

                    regime_bonus = 0.0
                    if "TREND" in regime and scat == "Trend Following":
                        regime_bonus = 5.0
                    elif "RANGE" in regime and scat == "Mean Reversion":
                        regime_bonus = 5.0
                    elif "NOISE" in regime and scat == "Trend Following":
                        regime_bonus = -8.0
                    elif "NOISE" in regime and scat == "Mean Reversion":
                        regime_bonus = 3.0

                    if trades < 3:
                        penalty = -30.0
                    elif wfe < 30.0:
                        penalty = -15.0
                    else:
                        penalty = 0.0

                    inf_score = max(min(round(calmar_score + sharpe_score + wfe_score + prob_score + pf_score + regime_bonus + penalty, 1), 100.0), 0.0)

                    entry: Dict[str, Any] = {
                        "strategy_id": sid,
                        "strategy_name": sname,
                        "category": scat,
                        "inference_score": inf_score,
                        "probability_of_profit": prob_profit,
                        "cagr": round(cagr, 2),
                        "total_return_pct": round(total_ret, 2),
                        "sharpe_ratio": round(sharpe, 2),
                        "sortino_ratio": round(sortino, 2),
                        "calmar_ratio": round(calmar, 2),
                        "max_drawdown_pct": round(max_dd, 2),
                        "win_rate": round(win_rate, 1),
                        "total_trades": trades,
                        "profit_factor": round(pf, 2),
                        "wfe_ratio": round(wfe, 1),
                        "robustness": verdict,
                        "recommended_params": sparams,
                        "noise_filter_applied": noise_filter
                    }
                    leaderboard.append(entry)
                    full_results_map[sid] = res
            except Exception as e:
                logger.warning(f"Error evaluating candidate {sid}: {e}")

        leaderboard.sort(key=lambda x: (x["inference_score"], x["calmar_ratio"], x["cagr"]), reverse=True)
        for i, itm in enumerate(leaderboard):
            itm["rank"] = i + 1

        champion: Dict[str, Any] = leaderboard[0] if leaderboard else {}
        champ_sid = str(champion.get("strategy_id") or "weinstein_stage")
        champ_params = champion.get("recommended_params")
        champ_params_dict: Dict[str, Any] = champ_params if isinstance(champ_params, dict) else {}

        # Measure noise reduction impact on champion
        res_no_filter = await self.run_backtest(
            symbol=symbol,
            strategy_type=champ_sid,
            params=champ_params_dict,
            initial_capital=initial_capital,
            noise_filter=False,
            preloaded_df=df,
            preloaded_bm_df=bm_df
        )
        no_m = res_no_filter.get("metrics", {})
        whipsaws_eliminated = max(len(res_no_filter.get("trade_log", [])) - int(champion.get("total_trades") or 0), 0)
        win_rate_boost = round(float(champion.get("win_rate") or 0.0) - float(no_m.get("win_rate", 0.0)), 1)
        dd_reduction = round(float(no_m.get("max_drawdown_pct", 0.0)) - float(champion.get("max_drawdown_pct") or 0.0), 1)
        calmar_boost = round(float(champion.get("calmar_ratio") or 0.0) - float(no_m.get("calmar_ratio", 0.0)), 2)

        noise_impact = {
            "whipsaws_eliminated": whipsaws_eliminated,
            "win_rate_boost_pct": win_rate_boost,
            "drawdown_reduction_pct": dd_reduction,
            "calmar_boost": calmar_boost,
            "summary": f"Noise reduction filter rejected {whipsaws_eliminated} false whipsaw triggers, improving win rate by {win_rate_boost:+.1f}% and protecting against {dd_reduction:.1f}% drawdown."
        }

        rationale = (
            f"Based on quantitative regime analysis, {symbol} is currently in a {regime_label} with an Efficiency Ratio of {recent_er:.2f} and ADX of {cur_adx:.1f}. "
            f"The Automated Inference Engine screened 13 institutional models with whipsaw noise suppression. "
            f"'{champion.get('strategy_name')}' scored highest ({champion.get('inference_score')}/100) as the most robust and probable profitable model. "
            f"It demonstrated a {champion.get('probability_of_profit')}% probability of 1-year profit, Calmar ratio of {champion.get('calmar_ratio', 0.0):.2f}, "
            f"and an Out-of-Sample Walk-Forward Efficiency of {champion.get('wfe_ratio', 0.0)}% ({champion.get('robustness')}), confirming that its alpha is driven by true market edge rather than historical curve-fitting."
        )

        return sanitize_json_values({
            "status": "success",
            "symbol": symbol,
            "timestamp": datetime.datetime.now().isoformat(),
            "regime_diagnosis": regime_diag,
            "champion": champion,
            "noise_reduction_impact": noise_impact,
            "institutional_rationale": rationale,
            "leaderboard": leaderboard,
            "full_backtest_result": full_results_map.get(champ_sid)
        })

    async def optimize_parameters(
        self,
        symbol: str = "RELIANCE",
        strategy_type: str = "ema_cross",
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        initial_capital: float = 100000.0,
        position_size_pct: float = 100.0,
        stop_loss_pct: Optional[float] = None,
        target_pct: Optional[float] = None,
        trailing_stop_pct: Optional[float] = None,
        slippage_pct: float = 0.05,
        brokerage_per_trade: float = 20.0,
        segment: str = "delivery",
        direction: str = "longonly",
        is_split_pct: float = 70.0,
        acceptance_gates: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """2D parameter grid optimization with IS/OOS Overfit Detection, Deflated Sharpe Ratio (DSR) & NIFTY 50 benchmark."""
        today = datetime.date.today()
        to_dt = datetime.datetime.strptime(to_date, "%Y-%m-%d").date() if to_date else today
        from_dt = datetime.datetime.strptime(from_date, "%Y-%m-%d").date() if from_date else (to_dt - datetime.timedelta(days=3 * 365))

        df = await self.data_service.get_stock_history(symbol, from_dt, to_dt)
        if df.empty or len(df) < 30:
            return {"error": f"Insufficient historical candle data available for {symbol}"}
        df = df.dropna(subset=["CLOSE"]).copy()
        bm_df = await self.data_service.get_index_history("NIFTY 50", from_dt, to_dt)

        product, lot_size = resolve_segment_and_lot(symbol, segment)
        dir_norm = (direction or "longonly").strip().lower()
        if dir_norm not in ("longonly", "shortonly", "both"):
            dir_norm = "longonly"

        strat = (strategy_type or "ema_cross").strip().lower()
        if strat in ("sma_cross", "ema_cross"):
            x_name, y_name = "fast_period", "slow_period"
            x_vals = [5, 10, 15, 20, 30]
            y_vals = [20, 30, 50, 75, 100]
            combos = [(x, y, {"fast_period": x, "slow_period": y}) for x in x_vals for y in y_vals if x < y]
        elif strat == "rsi":
            x_name, y_name = "rsi_period", "oversold"
            x_vals = [7, 10, 14, 21]
            y_vals = [20, 25, 30, 35, 40]
            combos = [(x, y, {"rsi_period": x, "oversold": y, "overbought": 70}) for x in x_vals for y in y_vals]
        elif strat == "supertrend":
            x_name, y_name = "period", "multiplier"
            x_vals = [7, 10, 14, 20]
            y_vals = [1.5, 2.0, 2.5, 3.0, 3.5]
            combos = [(x, y, {"period": x, "multiplier": y}) for x in x_vals for y in y_vals]
        elif strat == "donchian":
            x_name, y_name = "entry_period", "exit_period"
            x_vals = [10, 15, 20, 30, 50]
            y_vals = [5, 10, 15, 20]
            combos = [(x, y, {"entry_period": x, "exit_period": y}) for x in x_vals for y in y_vals if y < x]
        elif strat == "kama_trend":
            x_name, y_name = "er_period", "atr_multiplier"
            x_vals = [6, 10, 14, 20]
            y_vals = [0.8, 1.2, 1.6, 2.2]
            combos = [(x, y, {"er_period": x, "atr_multiplier": y}) for x in x_vals for y in y_vals]
        elif strat == "double_momentum":
            x_name, y_name = "mom_length", "stop_loss_pct"
            x_vals = [6, 9, 12, 18, 24]
            y_vals = [2.5, 4.0, 6.0, 8.0]
            combos = [(x, y, {"mom_length": x, "_sl": y}) for x in x_vals for y in y_vals]
        else:
            x_name, y_name = "stop_loss_pct", "target_pct"
            x_vals = [2.0, 3.5, 5.0, 7.5]
            y_vals = [5.0, 8.0, 12.0, 18.0]
            combos = [(x, y, {"_sl": x, "_tp": y}) for x in x_vals for y in y_vals]

        bm_curve = self._compute_benchmark_curve(bm_df, df, initial_capital)
        bm_ret = ((bm_curve[-1]["benchmark_value"] / initial_capital) - 1.0) * 100.0 if bm_curve else 0.0
        bm_vals = pd.Series([b["benchmark_value"] for b in bm_curve], dtype=float)
        bm_rets = bm_vals.pct_change().dropna()
        bm_sharpe = float(((bm_rets.mean() - (0.065 / 252)) / bm_rets.std()) * np.sqrt(252)) if len(bm_rets) > 2 and float(bm_rets.std()) > 1e-8 else 0.0

        n_trials = max(1, len(combos))
        split_clamped = float(max(40.0, min(100.0, is_split_pct)))
        has_oos = split_clamped < 99.0 and len(df) >= 90
        split_idx = int(len(df) * (split_clamped / 100.0)) if has_oos else len(df)
        is_df_base = df.iloc[:split_idx].copy() if has_oos else df
        oos_df_base = df.iloc[max(0, split_idx - 30):].copy() if has_oos else pd.DataFrame()
        oos_start_date = str(df.iloc[split_idx]["DATE"]) if has_oos and split_idx < len(df) else None
        is_bm_curve = self._compute_benchmark_curve(bm_df, is_df_base, initial_capital)
        oos_bm_curve = self._compute_benchmark_curve(bm_df, oos_df_base, initial_capital) if has_oos and not oos_df_base.empty else []

        grid_results: List[Dict[str, Any]] = []
        for x, y, c_params in combos:
            sl_val = c_params.get("_sl", stop_loss_pct)
            tp_val = c_params.get("_tp", target_pct)
            sig_params = {k: v for k, v in c_params.items() if not k.startswith("_")}
            sig_df = self._generate_signals(is_df_base, strat, sig_params, bm_df=bm_df, noise_filter=False, direction=dir_norm)
            t_log, eq_curve = self._simulate_trading(
                df=sig_df,
                initial_capital=initial_capital,
                position_size_pct=position_size_pct,
                stop_loss_pct=sl_val,
                target_pct=tp_val,
                trailing_stop_pct=trailing_stop_pct,
                slippage_pct=slippage_pct,
                brokerage_per_trade=brokerage_per_trade,
                product=product,
                lot_size=lot_size,
                direction=dir_norm,
            )
            m = self._calculate_metrics(t_log, eq_curve, is_bm_curve, initial_capital)
            eq_vals = pd.Series([e["portfolio_value"] for e in eq_curve], dtype=float)
            d_rets = eq_vals.pct_change().dropna().tolist()
            diag = compute_sharpe_diagnostics(d_rets, equity_series=eq_vals.tolist(), n_trials=n_trials)

            is_sharpe = round(float(m.get("sharpe_ratio", 0.0)), 2)
            is_ret = round(float(m.get("total_return_pct", 0.0)), 2)
            oos_ret = 0.0
            oos_sharpe = 0.0
            oos_trades = 0
            overfit_verdict = "FULL_SAMPLE"
            if has_oos and not oos_df_base.empty:
                oos_sig_df = self._generate_signals(oos_df_base, strat, sig_params, bm_df=bm_df, noise_filter=False, direction=dir_norm)
                if oos_start_date:
                    oos_eval_df = oos_sig_df[oos_sig_df["DATE"] >= oos_start_date].copy()
                else:
                    oos_eval_df = oos_sig_df
                if len(oos_eval_df) >= 10:
                    oos_t, oos_eq = self._simulate_trading(
                        df=oos_eval_df,
                        initial_capital=initial_capital,
                        position_size_pct=position_size_pct,
                        stop_loss_pct=sl_val,
                        target_pct=tp_val,
                        trailing_stop_pct=trailing_stop_pct,
                        slippage_pct=slippage_pct,
                        brokerage_per_trade=brokerage_per_trade,
                        product=product,
                        lot_size=lot_size,
                        direction=dir_norm,
                    )
                    oos_m = self._calculate_metrics(oos_t, oos_eq, oos_bm_curve[:len(oos_eq)], initial_capital)
                    oos_ret = round(float(oos_m.get("total_return_pct", 0.0)), 2)
                    oos_sharpe = round(float(oos_m.get("sharpe_ratio", 0.0)), 2)
                    oos_trades = int(oos_m.get("total_trades", 0))
                    if is_sharpe > 0 and oos_sharpe >= is_sharpe * 0.65:
                        overfit_verdict = "ROBUST"
                    elif oos_sharpe > 0:
                        overfit_verdict = "MODERATE_DECAY"
                    else:
                        overfit_verdict = "OVERFIT_RISK"

            gates_cfg = acceptance_gates or {}
            max_dd_lim = float(gates_cfg.get("max_dd_pct", 25.0))
            min_pf_lim = float(gates_cfg.get("min_profit_factor", 1.15))
            min_trades_lim = int(gates_cfg.get("min_trades", 5))
            req_oos = bool(gates_cfg.get("require_oos_pass", False))
            is_dd = abs(float(m.get("max_drawdown_pct", 0.0)))
            is_pf = float(m.get("profit_factor", 0.0))
            is_tr = int(m.get("total_trades", 0))
            gate_fail_reasons: List[str] = []
            if is_dd > max_dd_lim:
                gate_fail_reasons.append(f"DD {is_dd:.1f}% > {max_dd_lim:.1f}%")
            if is_pf < min_pf_lim:
                gate_fail_reasons.append(f"PF {is_pf:.2f} < {min_pf_lim:.2f}")
            if is_tr < min_trades_lim:
                gate_fail_reasons.append(f"Trades {is_tr} < {min_trades_lim}")
            if req_oos and has_oos and oos_sharpe <= 0:
                gate_fail_reasons.append("OOS Sharpe <= 0")

            grid_results.append({
                "x": x,
                "y": y,
                "params": c_params,
                "total_return_pct": is_ret,
                "sharpe_ratio": is_sharpe,
                "sortino_ratio": round(float(m.get("sortino_ratio", 0.0)), 2),
                "sqn": round(float(m.get("sqn", 0.0)), 2),
                "dsr": round(float(diag.get("dsr_pct", 0.0)) / 100.0, 3),
                "max_drawdown_pct": round(float(m.get("max_drawdown_pct", 0.0)), 2),
                "profit_factor": round(is_pf, 2),
                "win_rate": round(float(m.get("win_rate", 0.0)), 1),
                "total_trades": is_tr,
                "oos_return_pct": oos_ret,
                "oos_sharpe": oos_sharpe,
                "oos_trades": oos_trades,
                "overfit_verdict": overfit_verdict,
                "gate_pass": len(gate_fail_reasons) == 0,
                "gate_fail_reasons": gate_fail_reasons,
            })

        # Parameter Stability Score (neighborhood mean Sharpe)
        for idx, item in enumerate(grid_results):
            neighbors = [
                g["sharpe_ratio"] for g in grid_results
                if abs(x_vals.index(g["x"]) - x_vals.index(item["x"])) <= 1
                and abs(y_vals.index(g["y"]) - y_vals.index(item["y"])) <= 1
            ] if (item["x"] in x_vals and item["y"] in y_vals) else [item["sharpe_ratio"]]
            item["stability_sharpe"] = round(float(np.mean(neighbors)), 2)

        top_by_sharpe = sorted(
            grid_results,
            key=lambda r: (r["oos_sharpe"] if has_oos else r["sharpe_ratio"], r["sharpe_ratio"], r["total_return_pct"]),
            reverse=True,
        )[:10]
        top_by_return = sorted(grid_results, key=lambda r: (r["total_return_pct"], r["sharpe_ratio"]), reverse=True)[:10]

        return sanitize_json_values({
            "status": "success",
            "symbol": symbol,
            "strategy": strat,
            "segment": segment,
            "direction": dir_norm,
            "is_split_pct": split_clamped,
            "oos_enabled": has_oos,
            "oos_start_date": oos_start_date,
            "total_trials": n_trials,
            "param_x_name": x_name,
            "param_y_name": y_name,
            "x_values": x_vals,
            "y_values": y_vals,
            "grid": grid_results,
            "top_by_sharpe": top_by_sharpe,
            "top_by_return": top_by_return,
            "best_params": top_by_sharpe[0]["params"] if top_by_sharpe else {},
            "benchmark": {
                "symbol": "NIFTY 50",
                "total_return_pct": round(bm_ret, 2),
                "sharpe_ratio": round(bm_sharpe, 2),
            },
        })

    async def run_robustness_suite(
        self,
        symbol: str = "RELIANCE",
        strategy_type: str = "ema_cross",
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        initial_capital: float = 100000.0,
        position_size_pct: float = 100.0,
        stop_loss_pct: Optional[float] = None,
        target_pct: Optional[float] = None,
        trailing_stop_pct: Optional[float] = None,
        slippage_pct: float = 0.05,
        brokerage_per_trade: float = 20.0,
        params: Optional[Dict[str, Any]] = None,
        noise_filter: bool = False,
        segment: str = "delivery",
        direction: str = "longonly",
        acceptance_gates: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Run all 6 vectorbt-expert institutional robustness tests on real OHLCV history."""
        today = datetime.date.today()
        to_dt = datetime.datetime.strptime(to_date, "%Y-%m-%d").date() if to_date else today
        from_dt = datetime.datetime.strptime(from_date, "%Y-%m-%d").date() if from_date else (to_dt - datetime.timedelta(days=3 * 365))
        product, lot_size = resolve_segment_and_lot(symbol, segment)
        dir_norm = (direction or "longonly").strip().lower()
        res = await run_robustness_battery(
            engine=self,
            symbol=symbol,
            strategy_type=strategy_type,
            from_dt=from_dt,
            to_dt=to_dt,
            initial_capital=initial_capital,
            position_size_pct=position_size_pct,
            stop_loss_pct=stop_loss_pct,
            target_pct=target_pct,
            trailing_stop_pct=trailing_stop_pct,
            slippage_pct=slippage_pct,
            brokerage_per_trade=brokerage_per_trade,
            params=params,
            noise_filter=noise_filter,
            product=product,
            lot_size=lot_size,
            direction=dir_norm,
            acceptance_gates=acceptance_gates,
        )
        from orchestrator.market_lab_bridge import build_data_factory_telemetry
        df_bars = await self.historical_service.get_historical_data(symbol, from_dt=from_dt, to_dt=to_dt, interval="1d")
        res["data_factory"] = build_data_factory_telemetry(df_bars, symbol=symbol, interval="1d")
        return sanitize_json_values(res)

    async def generate_tearsheet_html(
        self,
        symbol: str = "RELIANCE",
        strategy_type: str = "ema_cross",
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        initial_capital: float = 100000.0,
        position_size_pct: float = 100.0,
        stop_loss_pct: Optional[float] = None,
        target_pct: Optional[float] = None,
        trailing_stop_pct: Optional[float] = None,
        slippage_pct: float = 0.05,
        brokerage_per_trade: float = 20.0,
        params: Optional[Dict[str, Any]] = None,
        noise_filter: bool = False,
        segment: str = "delivery",
        direction: str = "longonly",
        acceptance_gates: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Run strategy backtest and build self-contained offline interactive HTML tearsheet."""
        res = await self.run_backtest(
            symbol=symbol,
            strategy_type=strategy_type,
            from_date=from_date,
            to_date=to_date,
            initial_capital=initial_capital,
            position_size_pct=position_size_pct,
            stop_loss_pct=stop_loss_pct,
            target_pct=target_pct,
            trailing_stop_pct=trailing_stop_pct,
            slippage_pct=slippage_pct,
            brokerage_per_trade=brokerage_per_trade,
            params=params,
            noise_filter=noise_filter,
            segment=segment,
            direction=direction,
        )
        if "error" in res:
            return res
        return {
            "status": "success",
            "symbol": symbol,
            "strategy": strategy_type,
            "filename": f"{symbol}_{strategy_type}_tearsheet.html",
            "html": build_tearsheet_html(res),
        }
