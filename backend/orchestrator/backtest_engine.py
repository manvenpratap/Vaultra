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

import logging
import datetime
import math
from typing import List, Dict, Any, Optional, Tuple
import pandas as pd
import numpy as np

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)


def sanitize_json_values(obj: Any) -> Any:
    """Recursively converts NaN, Infinity, and numpy datatypes to JSON-compliant values."""
    if isinstance(obj, (float, np.floating)):
        if math.isnan(obj) or math.isinf(obj):
            return 0.0
        return float(obj)
    elif isinstance(obj, (int, np.integer)):
        if isinstance(obj, (np.int64, np.int32)):
            return int(obj)
        return int(obj)
    elif isinstance(obj, dict):
        return {str(k): sanitize_json_values(v) for k, v in obj.items()}
    elif isinstance(obj, (list, tuple)):
        return [sanitize_json_values(v) for v in obj]
    return obj


def calculate_indian_statutory_costs(
    turnover: float, 
    side: str = "BUY", 
    brokerage_fixed: float = 20.0
) -> Dict[str, float]:
    """
    Computes exact statutory fees under Indian SEBI & Exchange delivery schedules:
    - Brokerage: ₹20 flat or 0.03% (whichever is lower)
    - STT (Securities Transaction Tax): 0.1% on delivery turnover
    - Exchange Turnover Charge: 0.00297%
    - SEBI Turnover Fee: 0.0001% (₹10/crore)
    - Stamp Duty: 0.015% on buy side only
    - GST: 18% on (Brokerage + Exchange Charge + SEBI Fee)
    """
    brokerage = min(brokerage_fixed, round(turnover * 0.0003, 2)) if brokerage_fixed > 0 else 0.0
    # Statutory rule: STT on equity delivery is rounded to nearest integer Rupee
    stt = float(round(turnover * 0.001))
    exchange_txn = round(turnover * 0.0000297, 2)
    sebi_fee = round(turnover * 0.000001, 2)
    stamp_duty = round(turnover * 0.00015, 2) if side == "BUY" else 0.0
    gst = round((brokerage + exchange_txn + sebi_fee) * 0.18, 2)
    total = round(brokerage + stt + exchange_txn + sebi_fee + stamp_duty + gst, 2)

    return {
        "brokerage": brokerage,
        "stt": stt,
        "exchange_txn": exchange_txn,
        "sebi": sebi_fee,
        "stamp_duty": stamp_duty,
        "gst": gst,
        "total": total
    }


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
        slippage_pct: float = 0.05,
        brokerage_per_trade: float = 20.0,
        params: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Runs strategy backtest and returns full institutional analytics suite."""
        params = params or {}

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

        # Fetch Historical Stock OHLCV
        df = await self.data_service.get_stock_history(symbol, from_dt, to_dt)
        if df.empty or len(df) < 30:
            return {"error": f"Insufficient historical candle data available for {symbol}"}

        df = df.dropna(subset=["CLOSE"]).copy()
        if len(df) < 30:
            return {"error": f"Insufficient historical candle data available for {symbol}"}

        # Fetch Benchmark (NIFTY 50) for alpha comparison
        bm_df = await self.data_service.get_index_history("NIFTY 50", from_dt, to_dt)

        # 2. Compute Technical Indicators & Signals with exrem cleaning
        df = self._generate_signals(df, strategy_type, params, bm_df=bm_df)

        # 3. Simulate Execution with Zero Look-Ahead Bias & Indian Fees
        trade_log, equity_curve = self._simulate_trading(
            df=df,
            initial_capital=initial_capital,
            position_size_pct=position_size_pct,
            stop_loss_pct=stop_loss_pct,
            target_pct=target_pct,
            slippage_pct=slippage_pct,
            brokerage_per_trade=brokerage_per_trade
        )

        # 4. Compute Benchmark Buy & Hold Series
        benchmark_curve = self._compute_benchmark_curve(bm_df, df, initial_capital)

        # 5. Calculate Comprehensive Institutional Performance & Risk Metrics
        metrics = self._calculate_metrics(trade_log, equity_curve, benchmark_curve, initial_capital)

        # 6. Monte Carlo Robustness Simulation (1,000 iterations)
        trade_pnls = [float(t["pnl"]) for t in trade_log]
        monte_carlo = self._run_monte_carlo(trade_pnls, n_simulations=1000, initial_capital=initial_capital)

        # 7. Walk-Forward Analysis (70% In-Sample / 30% Out-of-Sample)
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
            bm_df=bm_df
        )

        # 8. Generate Monthly Returns Heatmap Matrix
        monthly_matrix = self._calculate_monthly_returns(equity_curve)

        price_df = df[["DATE", "CLOSE", "OPEN", "HIGH", "LOW", "signal"]].copy()
        price_df["OPEN"] = price_df["OPEN"].fillna(price_df["CLOSE"])
        price_df["HIGH"] = price_df["HIGH"].fillna(price_df["CLOSE"])
        price_df["LOW"] = price_df["LOW"].fillna(price_df["CLOSE"])
        price_df["signal"] = price_df["signal"].fillna(0).astype(int)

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
            "price_history": price_df.to_dict(orient="records")
        }
        return sanitize_json_values(res)

    # ── Signal Generation & exrem() Cleaning ─────────────────────────────────

    def _generate_signals(
        self, 
        df: pd.DataFrame, 
        strategy: str, 
        params: Dict[str, Any],
        bm_df: Optional[pd.DataFrame] = None
    ) -> pd.DataFrame:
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
            squeeze_on = (bb_upper < kc_upper) & (bb_lower > kc_lower)
            # Squeeze fires when BB expands outside KC
            squeeze_fire = (bb_upper >= kc_upper) | (bb_lower <= kc_lower)
            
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

        # Clean signals via exrem state machine
        df["signal"] = self._exrem(buy_cond.fillna(False), sell_cond.fillna(False))
        return df

    def _exrem(self, buy_series: pd.Series, sell_series: pd.Series) -> pd.Series:
        """
        Suppresses redundant consecutive Buy or Sell signals via fast numpy booleans.
        Returns a Series of 1 (Buy), -1 (Sell), and 0 (Hold).
        """
        b_arr = buy_series.to_numpy(dtype=bool)
        s_arr = sell_series.to_numpy(dtype=bool)
        n = len(b_arr)
        signals = np.zeros(n, dtype=np.int8)
        in_pos = False
        for i in range(n):
            if b_arr[i] and not in_pos:
                signals[i] = 1
                in_pos = True
            elif s_arr[i] and in_pos:
                signals[i] = -1
                in_pos = False
        return pd.Series(signals, index=buy_series.index)

    # ── Zero Look-Ahead Bias Trading Simulator ────────────────────────────────

    def _simulate_trading(
        self,
        df: pd.DataFrame,
        initial_capital: float,
        position_size_pct: float,
        stop_loss_pct: Optional[float],
        target_pct: Optional[float],
        slippage_pct: float,
        brokerage_per_trade: float
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """
        Simulates execution with Point-in-Time Zero Look-Ahead Bias.
        Signals generated at bar t are executed at bar t+1 OPEN price.
        Intraday Stop-Loss and Target Profit triggers are evaluated on High/Low.
        """
        capital = initial_capital
        cash = initial_capital
        in_position = False
        entry_price = 0.0
        entry_date = ""
        entry_fees = 0.0
        qty = 0

        trade_log: List[Dict[str, Any]] = []
        equity_curve: List[Dict[str, Any]] = []

        slippage_factor = slippage_pct / 100.0
        pending_order = None  # None | "BUY" | "SELL"

        records = df.to_dict(orient="records")
        n = len(records)

        for i in range(n):
            row = records[i]
            date_str = str(row["DATE"])
            open_price = float(row.get("OPEN") or row["CLOSE"])
            high_price = float(row.get("HIGH") or row["CLOSE"])
            low_price = float(row.get("LOW") or row["CLOSE"])
            close_price = float(row["CLOSE"])
            sig = int(row.get("signal", 0))

            # 1. Execute Pending Market Orders at Today's OPEN (Zero Look-Ahead Bias)
            if pending_order == "BUY" and not in_position:
                alloc_cash = cash * (position_size_pct / 100.0)
                entry_exec_price = open_price * (1.0 + slippage_factor)
                # Budget statutory taxes & fees buffer (~0.15% + brokerage) to avoid zero-margin cash shortfalls
                est_fee_rate = 0.0015
                qty = int((alloc_cash / (1.0 + est_fee_rate)) // entry_exec_price)

                if qty > 0:
                    turnover = qty * entry_exec_price
                    fee_dict = calculate_indian_statutory_costs(turnover, side="BUY", brokerage_fixed=brokerage_per_trade)
                    entry_fees = fee_dict["total"]
                    cost_basis = turnover + entry_fees

                    if cash >= cost_basis:
                        cash -= cost_basis
                        in_position = True
                        entry_price = entry_exec_price
                        entry_date = date_str

                pending_order = None

            elif pending_order == "SELL" and in_position:
                exit_exec_price = open_price * (1.0 - slippage_factor)
                turnover = qty * exit_exec_price
                fee_dict = calculate_indian_statutory_costs(turnover, side="SELL", brokerage_fixed=brokerage_per_trade)
                exit_fees = fee_dict["total"]
                total_fees = entry_fees + exit_fees

                gross_pnl = (qty * exit_exec_price) - (qty * entry_price)
                net_pnl = gross_pnl - total_fees
                pnl_pct = (net_pnl / (qty * entry_price)) * 100.0 if entry_price > 0 else 0.0

                cash += turnover - exit_fees
                in_position = False

                trade_log.append({
                    "trade_id": f"TRD-{len(trade_log)+1:03d}",
                    "entry_date": entry_date,
                    "exit_date": date_str,
                    "side": "BUY",
                    "qty": qty,
                    "entry_price": round(entry_price, 2),
                    "exit_price": round(exit_exec_price, 2),
                    "gross_pnl": round(gross_pnl, 2),
                    "statutory_fees": round(total_fees, 2),
                    "pnl": round(net_pnl, 2),
                    "pnl_pct": round(pnl_pct, 2),
                    "reason": "SIGNAL_EXIT",
                    "duration_days": (datetime.datetime.strptime(date_str, "%Y-%m-%d") - datetime.datetime.strptime(entry_date, "%Y-%m-%d")).days if entry_date else 0
                })
                pending_order = None

            # 2. Check Intraday Risk Rails (Stop-Loss / Target) if currently holding
            if in_position:
                intraday_exit_reason = None
                intraday_exit_price = None

                # Stop loss trigger check
                if stop_loss_pct and stop_loss_pct > 0:
                    sl_level = entry_price * (1.0 - (stop_loss_pct / 100.0))
                    if low_price <= sl_level:
                        # Realistic Gap-Down Execution: if market opened below stop-loss, execute at open_price or lower
                        effective_exit = min(open_price, sl_level)
                        intraday_exit_price = effective_exit * (1.0 - slippage_factor)
                        intraday_exit_reason = "STOP_LOSS"

                # Take profit target check
                if not intraday_exit_reason and target_pct and target_pct > 0:
                    tp_level = entry_price * (1.0 + (target_pct / 100.0))
                    if high_price >= tp_level:
                        intraday_exit_price = tp_level * (1.0 - slippage_factor)
                        intraday_exit_reason = "TARGET"

                if intraday_exit_reason and intraday_exit_price:
                    turnover = qty * intraday_exit_price
                    fee_dict = calculate_indian_statutory_costs(turnover, side="SELL", brokerage_fixed=brokerage_per_trade)
                    exit_fees = fee_dict["total"]
                    total_fees = entry_fees + exit_fees

                    gross_pnl = (qty * intraday_exit_price) - (qty * entry_price)
                    net_pnl = gross_pnl - total_fees
                    pnl_pct = (net_pnl / (qty * entry_price)) * 100.0

                    cash += turnover - exit_fees
                    in_position = False

                    trade_log.append({
                        "trade_id": f"TRD-{len(trade_log)+1:03d}",
                        "entry_date": entry_date,
                        "exit_date": date_str,
                        "side": "BUY",
                        "qty": qty,
                        "entry_price": round(entry_price, 2),
                        "exit_price": round(intraday_exit_price, 2),
                        "gross_pnl": round(gross_pnl, 2),
                        "statutory_fees": round(total_fees, 2),
                        "pnl": round(net_pnl, 2),
                        "pnl_pct": round(pnl_pct, 2),
                        "reason": intraday_exit_reason,
                        "duration_days": (datetime.datetime.strptime(date_str, "%Y-%m-%d") - datetime.datetime.strptime(entry_date, "%Y-%m-%d")).days if entry_date else 0
                    })

            # 3. Queue Strategy Signals at end of bar for execution at t+1 Open
            if sig == 1 and not in_position and pending_order != "BUY":
                pending_order = "BUY"
            elif sig == -1 and in_position and pending_order != "SELL":
                pending_order = "SELL"

            # 4. Mark-to-Market Valuation at Today's Close
            if in_position:
                current_portfolio_val = cash + (qty * close_price)
            else:
                current_portfolio_val = cash

            equity_curve.append({
                "date": date_str,
                "portfolio_value": round(current_portfolio_val, 2),
                "cash": round(cash, 2),
                "in_position": in_position
            })

        # Close any lingering position at end-of-data using final bar's close
        if in_position and records:
            last_row = records[-1]
            last_date_str = str(last_row["DATE"])
            last_close = float(last_row["CLOSE"])
            turnover = qty * last_close
            fee_dict = calculate_indian_statutory_costs(turnover, side="SELL", brokerage_fixed=brokerage_per_trade)
            exit_fees = fee_dict["total"]
            total_fees = entry_fees + exit_fees
            gross_pnl = (qty * last_close) - (qty * entry_price)
            net_pnl = gross_pnl - total_fees
            pnl_pct = (net_pnl / (qty * entry_price)) * 100.0 if entry_price > 0 else 0.0

            cash += turnover - exit_fees
            in_position = False
            trade_log.append({
                "trade_id": f"TRD-{len(trade_log)+1:03d}",
                "entry_date": entry_date,
                "exit_date": last_date_str,
                "side": "BUY",
                "qty": qty,
                "entry_price": round(entry_price, 2),
                "exit_price": round(last_close, 2),
                "gross_pnl": round(gross_pnl, 2),
                "statutory_fees": round(total_fees, 2),
                "pnl": round(net_pnl, 2),
                "pnl_pct": round(pnl_pct, 2),
                "reason": "END_OF_DATA",
                "duration_days": (datetime.datetime.strptime(last_date_str, "%Y-%m-%d") - datetime.datetime.strptime(entry_date, "%Y-%m-%d")).days if entry_date else 0
            })

        return trade_log, equity_curve

    # ── Benchmark Curve ───────────────────────────────────────────────────────

    def _compute_benchmark_curve(
        self, 
        bm_df: pd.DataFrame, 
        df: pd.DataFrame, 
        initial_capital: float
    ) -> List[Dict[str, Any]]:
        if bm_df.empty:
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
        std_ret = float(np.std(daily_returns)) if len(daily_returns) > 0 else 1e-9

        # Annualized Sharpe (risk-free rate = 6.0% Indian RBI repo rate)
        risk_free_daily = 0.06 / 252.0
        sharpe_ratio = float(((mean_ret - risk_free_daily) / (std_ret + 1e-9)) * np.sqrt(252))

        # Downside Deviation for Sortino
        downside_rets = daily_returns[daily_returns < 0]
        downside_std = float(np.std(downside_rets)) if len(downside_rets) > 0 else 1e-9
        sortino_ratio = float(((mean_ret - risk_free_daily) / (downside_std + 1e-9)) * np.sqrt(252))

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

        # Kelly Criterion: K% = W - (1-W)/R
        avg_win = (gross_profit / win_count) if win_count > 0 else 0.0
        avg_loss = (gross_loss / loss_count) if loss_count > 0 else 1e-9
        win_loss_ratio = avg_win / avg_loss if avg_loss > 0 else 1.0
        w_frac = win_rate / 100.0
        kelly_pct = max(0.0, (w_frac - ((1.0 - w_frac) / max(win_loss_ratio, 0.01))) * 100.0)

        return {
            "final_value": round(final_value, 2),
            "total_pnl": round(total_pnl, 2),
            "total_return_pct": round(total_return_pct, 2),
            "cagr": round(cagr, 2),
            "benchmark_return_pct": round(bm_return_pct, 2),
            "benchmark_cagr": round(bm_cagr, 2),
            "alpha": round(cagr - bm_cagr, 2),
            "max_drawdown_pct": round(max_drawdown_pct, 2),
            "max_dd_duration_days": int(max_dd_duration_days),
            "calmar_ratio": round(calmar_ratio, 2),
            "sharpe_ratio": round(sharpe_ratio, 2),
            "sortino_ratio": round(sortino_ratio, 2),
            "var_95_pct": round(var_95_pct, 2),
            "cvar_95_pct": round(cvar_95_pct, 2),
            "kelly_pct": round(kelly_pct, 1),
            "total_trades": total_trades,
            "win_count": win_count,
            "loss_count": loss_count,
            "win_rate": round(win_rate, 2),
            "profit_factor": round(profit_factor, 2),
            "expectancy": round(expectancy, 2),
            "avg_win": round(avg_win, 2),
            "avg_loss": round(-avg_loss, 2),
            "total_statutory_fees": round(total_fees_paid, 2)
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
        bm_df: Optional[pd.DataFrame] = None
    ) -> Dict[str, Any]:
        """
        Partitions historical dataset into 70% In-Sample (training)
        and 30% Out-of-Sample (validation) to quantify Walk-Forward Efficiency (WFE).
        """
        n = len(df)
        if n < 60:
            return {
                "wfe_ratio": 100.0,
                "verdict": "INSUFFICIENT_DATA",
                "description": "Insufficient candle depth for walk-forward partition.",
                "train_cagr": 0.0,
                "test_cagr": 0.0
            }

        split_idx = int(n * 0.70)
        # Compute signals continuously across the full history to preserve indicator warmup across boundaries
        full_signals = self._generate_signals(df, strategy_type, params, bm_df=bm_df)
        train_signals = full_signals.iloc[:split_idx].copy()
        test_signals = full_signals.iloc[split_idx:].copy()

        train_tl, train_eq = self._simulate_trading(
            df=train_signals,
            initial_capital=initial_capital,
            position_size_pct=position_size_pct,
            stop_loss_pct=stop_loss_pct,
            target_pct=target_pct,
            slippage_pct=slippage_pct,
            brokerage_per_trade=brokerage_per_trade
        )

        test_tl, test_eq = self._simulate_trading(
            df=test_signals,
            initial_capital=initial_capital,
            position_size_pct=position_size_pct,
            stop_loss_pct=stop_loss_pct,
            target_pct=target_pct,
            slippage_pct=slippage_pct,
            brokerage_per_trade=brokerage_per_trade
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

        return {
            "train_period": f"{train_signals['DATE'].iloc[0]} to {train_signals['DATE'].iloc[-1]}",
            "test_period": f"{test_signals['DATE'].iloc[0]} to {test_signals['DATE'].iloc[-1]}",
            "train_cagr": round(train_cagr, 2),
            "test_cagr": round(test_cagr, 2),
            "wfe_ratio": round(wfe_ratio, 1),
            "verdict": verdict,
            "description": desc,
            "train_trades": len(train_tl),
            "test_trades": len(test_tl)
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
            records.append({
                "year": dt.year,
                "month": dt.strftime("%b"),
                "month_num": dt.month,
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
        strategy_types: Optional[List[str]] = None
    ) -> Dict[str, Any]:
        """
        Runs multiple quantitative strategies side-by-side on the same ticker
        and compiles an institutional comparison leaderboard.
        """
        strategies_to_test = strategy_types or [
            "sma_cross", "ema_cross", "rsi", "macd", "bollinger", 
            "supertrend", "donchian", "dual_momentum", "connors_rsi2", 
            "keltner_squeeze", "weinstein_stage", "darvas_box", "chandelier_trend"
        ]

        leaderboard = []
        for st in strategies_to_test:
            try:
                res = await self.run_backtest(
                    symbol=symbol,
                    strategy_type=st,
                    from_date=from_date,
                    to_date=to_date,
                    initial_capital=initial_capital
                )
                if res.get("status") == "success":
                    m = res.get("metrics", {})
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
            except Exception as e:
                logger.warning(f"Error evaluating strategy {st} in compare: {e}")

        # Sort leaderboard by Calmar Ratio / Sharpe Ratio descending
        leaderboard.sort(key=lambda x: (x["calmar_ratio"], x["cagr"]), reverse=True)

        return sanitize_json_values({
            "status": "success",
            "symbol": symbol,
            "initial_capital": initial_capital,
            "leaderboard": leaderboard
        })
