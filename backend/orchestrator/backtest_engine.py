"""
backend/orchestrator/backtest_engine.py

Quantitative Strategy Backtesting Engine for Vaultra Workstation.

Features:
- Historical OHLCV candle loading via HistoricalDataService (yfinance/broker).
- Multiple technical strategies (SMA Crossover, EMA Crossover, RSI Mean Reversion, MACD, Bollinger Bands, Supertrend).
- Risk-adjusted metric calculations: CAGR, Sharpe Ratio, Sortino Ratio, Max Drawdown, Win Rate, Profit Factor, Expectancy.
- Transaction cost simulation (brokerage + slippage).
- Trade log generation and Equity Curve vs Benchmark comparison time-series.
- Monthly returns matrix calculation.
"""
from __future__ import annotations

import logging
import datetime
import math
from typing import List, Dict, Any, Optional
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
        slippage_pct: float = 0.05,  # 0.05%
        brokerage_per_trade: float = 20.0, # ₹20 per trade
        params: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Runs strategy backtest and returns full analytics."""
        params = params or {}
        
        # 1. Parse Dates (default: 3 years back)
        today = datetime.date.today()
        if not to_date:
            to_dt = today
        else:
            to_dt = datetime.datetime.strptime(to_date, "%Y-%m-%d").date()

        if not from_date:
            from_dt = to_dt - datetime.timedelta(days=3*365)
        else:
            from_dt = datetime.datetime.strptime(from_date, "%Y-%m-%d").date()

        # Fetch Historical OHLCV
        df = await self.data_service.get_stock_history(symbol, from_dt, to_dt)
        if df.empty or len(df) < 30:
            return {"error": f"Insufficient historical data available for {symbol}"}

        df = df.dropna(subset=["CLOSE"]).copy()
        if len(df) < 30:
            return {"error": f"Insufficient historical data available for {symbol}"}

        # Also fetch Benchmark (NIFTY 50) for comparison
        bm_df = await self.data_service.get_index_history("NIFTY 50", from_dt, to_dt)

        # 2. Compute Technical Indicators & Signals
        df = self._generate_signals(df, strategy_type, params)

        # 3. Simulate Execution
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

        # 5. Calculate Metrics
        metrics = self._calculate_metrics(trade_log, equity_curve, benchmark_curve, initial_capital)

        # 6. Generate Monthly Returns Matrix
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
            "monthly_matrix": monthly_matrix,
            "price_history": price_df.to_dict(orient="records")
        }
        return sanitize_json_values(res)

    # ── Signal Generation ─────────────────────────────────────────────────────

    def _generate_signals(self, df: pd.DataFrame, strategy: str, params: Dict[str, Any]) -> pd.DataFrame:
        df = df.copy()
        df["signal"] = 0  # 1 = Buy, -1 = Sell, 0 = Hold

        close = df["CLOSE"]

        if strategy == "sma_cross":
            fast = int(params.get("fast_period", 20))
            slow = int(params.get("slow_period", 50))
            df["fast_ma"] = close.rolling(window=fast).mean()
            df["slow_ma"] = close.rolling(window=slow).mean()
            
            # Crossover logic
            df["prev_fast"] = df["fast_ma"].shift(1)
            df["prev_slow"] = df["slow_ma"].shift(1)
            
            df.loc[(df["fast_ma"] > df["slow_ma"]) & (df["prev_fast"] <= df["prev_slow"]), "signal"] = 1
            df.loc[(df["fast_ma"] < df["slow_ma"]) & (df["prev_fast"] >= df["prev_slow"]), "signal"] = -1

        elif strategy == "ema_cross":
            fast = int(params.get("fast_period", 9))
            slow = int(params.get("slow_period", 21))
            df["fast_ma"] = close.ewm(span=fast, adjust=False).mean()
            df["slow_ma"] = close.ewm(span=slow, adjust=False).mean()
            
            df["prev_fast"] = df["fast_ma"].shift(1)
            df["prev_slow"] = df["slow_ma"].shift(1)

            df.loc[(df["fast_ma"] > df["slow_ma"]) & (df["prev_fast"] <= df["prev_slow"]), "signal"] = 1
            df.loc[(df["fast_ma"] < df["slow_ma"]) & (df["prev_fast"] >= df["prev_slow"]), "signal"] = -1

        elif strategy == "rsi":
            period = int(params.get("rsi_period", 14))
            oversold = float(params.get("oversold", 30))
            overbought = float(params.get("overbought", 70))
            
            delta = close.diff()
            gain = (delta.where(delta > 0, 0)).rolling(window=period).mean()
            loss = (-delta.where(delta < 0, 0)).rolling(window=period).mean()
            rs = gain / (loss + 1e-9)
            df["rsi"] = 100 - (100 / (1 + rs))

            df["prev_rsi"] = df["rsi"].shift(1)
            # Buy when RSI crosses above oversold
            df.loc[(df["rsi"] > oversold) & (df["prev_rsi"] <= oversold), "signal"] = 1
            # Sell when RSI crosses below overbought
            df.loc[(df["rsi"] < overbought) & (df["prev_rsi"] >= overbought), "signal"] = -1

        elif strategy == "macd":
            fast = int(params.get("fast_period", 12))
            slow = int(params.get("slow_period", 26))
            signal_p = int(params.get("signal_period", 9))

            ema_fast = close.ewm(span=fast, adjust=False).mean()
            ema_slow = close.ewm(span=slow, adjust=False).mean()
            df["macd"] = ema_fast - ema_slow
            df["macd_signal"] = df["macd"].ewm(span=signal_p, adjust=False).mean()
            
            df["prev_macd"] = df["macd"].shift(1)
            df["prev_sig"] = df["macd_signal"].shift(1)

            df.loc[(df["macd"] > df["macd_signal"]) & (df["prev_macd"] <= df["prev_sig"]), "signal"] = 1
            df.loc[(df["macd"] < df["macd_signal"]) & (df["prev_macd"] >= df["prev_sig"]), "signal"] = -1

        elif strategy == "bollinger":
            period = int(params.get("period", 20))
            std_dev = float(params.get("std_dev", 2.0))
            
            df["sma"] = close.rolling(window=period).mean()
            df["std"] = close.rolling(window=period).std()
            df["upper"] = df["sma"] + (df["std"] * std_dev)
            df["lower"] = df["sma"] - (df["std"] * std_dev)

            df["prev_close"] = close.shift(1)
            # Buy when price touches/crosses below lower band and bounces
            df.loc[(close > df["lower"]) & (df["prev_close"] <= df["lower"].shift(1)), "signal"] = 1
            # Sell when price touches/crosses upper band
            df.loc[(close < df["upper"]) & (df["prev_close"] >= df["upper"].shift(1)), "signal"] = -1

        elif strategy == "supertrend":
            period = int(params.get("period", 10))
            multiplier = float(params.get("multiplier", 3.0))

            high = df["HIGH"]
            low = df["LOW"]
            tr = pd.concat([high - low, (high - close.shift()).abs(), (low - close.shift()).abs()], axis=1).max(axis=1)
            atr = tr.rolling(period).mean()

            hl2 = (high + low) / 2
            df["upper_band"] = hl2 + (multiplier * atr)
            df["lower_band"] = hl2 - (multiplier * atr)
            
            # Simple Trend reversal logic
            df.loc[close > df["upper_band"].shift(1), "signal"] = 1
            df.loc[close < df["lower_band"].shift(1), "signal"] = -1

        return df

    # ── Trading Simulator ──────────────────────────────────────────────────────

    def _simulate_trading(
        self,
        df: pd.DataFrame,
        initial_capital: float,
        position_size_pct: float,
        stop_loss_pct: Optional[float],
        target_pct: Optional[float],
        slippage_pct: float,
        brokerage_per_trade: float
    ) -> tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        capital = initial_capital
        cash = initial_capital
        in_position = False
        entry_price = 0.0
        entry_date = ""
        qty = 0
        
        trade_log: List[Dict[str, Any]] = []
        equity_curve: List[Dict[str, Any]] = []

        slippage_factor = slippage_pct / 100.0

        for idx, row in df.iterrows():
            date_str = str(row["DATE"])
            close_price = float(row["CLOSE"])
            high_price = float(row["HIGH"])
            low_price = float(row["LOW"])
            sig = int(row["signal"])

            # Check open position exit triggers (Stop loss / Target / Strategy Sell Signal)
            if in_position:
                exit_reason = None
                exit_price = close_price

                # 1. Stop loss check
                if stop_loss_pct and stop_loss_pct > 0:
                    sl_price = entry_price * (1.0 - (stop_loss_pct / 100.0))
                    if low_price <= sl_price:
                        exit_price = sl_price
                        exit_reason = "STOP_LOSS"

                # 2. Target check
                if not exit_reason and target_pct and target_pct > 0:
                    tp_price = entry_price * (1.0 + (target_pct / 100.0))
                    if high_price >= tp_price:
                        exit_price = tp_price
                        exit_reason = "TARGET"

                # 3. Strategy sell signal
                if not exit_reason and sig == -1:
                    exit_price = close_price
                    exit_reason = "SIGNAL"

                # Execute Exit
                if exit_reason:
                    exit_price_net = exit_price * (1.0 - slippage_factor)
                    gross_value = qty * exit_price_net
                    pnl_gross = gross_value - (qty * entry_price)
                    net_pnl = pnl_gross - (2 * brokerage_per_trade)
                    pnl_pct = (net_pnl / (qty * entry_price)) * 100.0

                    cash += gross_value - brokerage_per_trade
                    capital = cash
                    in_position = False

                    trade_log.append({
                        "trade_id": f"TRD-{len(trade_log)+1:03d}",
                        "entry_date": entry_date,
                        "exit_date": date_str,
                        "side": "BUY",
                        "qty": qty,
                        "entry_price": round(entry_price, 2),
                        "exit_price": round(exit_price_net, 2),
                        "pnl": round(net_pnl, 2),
                        "pnl_pct": round(pnl_pct, 2),
                        "reason": exit_reason
                    })

            # Check Entry triggers (if not in position and Buy signal)
            if not in_position and sig == 1:
                alloc_cash = cash * (position_size_pct / 100.0)
                entry_price_net = close_price * (1.0 + slippage_factor)
                qty = int((alloc_cash - brokerage_per_trade) // entry_price_net)

                if qty > 0:
                    in_position = True
                    entry_price = entry_price_net
                    entry_date = date_str
                    cost_basis = (qty * entry_price_net) + brokerage_per_trade
                    cash -= cost_basis

            # Calculate current total portfolio valuation
            if in_position:
                current_val = cash + (qty * close_price)
            else:
                current_val = cash

            equity_curve.append({
                "date": date_str,
                "portfolio_value": round(current_val, 2),
                "cash": round(cash, 2),
                "in_position": in_position
            })

        return trade_log, equity_curve

    # ── Benchmark & Metrics Helpers ───────────────────────────────────────────

    def _compute_benchmark_curve(self, bm_df: pd.DataFrame, df: pd.DataFrame, initial_capital: float) -> List[Dict[str, Any]]:
        if bm_df.empty:
            # Fall back to Buy & Hold of target stock if index unavailable
            start_price = df["CLOSE"].iloc[0]
            qty = initial_capital / start_price
            return [
                {"date": str(row["DATE"]), "benchmark_value": round(qty * row["CLOSE"], 2)}
                for _, row in df.iterrows()
            ]
        
        # Merge benchmark on date
        merged = pd.merge(df[["DATE"]], bm_df[["DATE", "CLOSE"]], on="DATE", how="left").ffill().bfill()
        start_bm = merged["CLOSE"].iloc[0]
        bm_qty = initial_capital / start_bm

        return [
            {"date": str(row["DATE"]), "benchmark_value": round(bm_qty * row["CLOSE"], 2)}
            for _, row in merged.iterrows()
        ]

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

        # Benchmark total return
        bm_final = benchmark_curve[-1]["benchmark_value"] if benchmark_curve else initial_capital
        bm_return_pct = ((bm_final - initial_capital) / initial_capital) * 100.0

        # Duration in years for CAGR
        d_start = datetime.datetime.strptime(equity_curve[0]["date"], "%Y-%m-%d")
        d_end = datetime.datetime.strptime(equity_curve[-1]["date"], "%Y-%m-%d")
        days = max((d_end - d_start).days, 1)
        years = days / 365.25

        cagr = (((final_value / initial_capital) ** (1.0 / max(years, 0.1))) - 1.0) * 100.0 if final_value > 0 else 0.0
        bm_cagr = (((bm_final / initial_capital) ** (1.0 / max(years, 0.1))) - 1.0) * 100.0 if bm_final > 0 else 0.0

        # Drawdown calculation
        eq_series = np.array([pt["portfolio_value"] for pt in equity_curve])
        peak_series = np.maximum.accumulate(eq_series)
        dd_series = (eq_series - peak_series) / peak_series
        max_drawdown_pct = abs(float(np.min(dd_series))) * 100.0

        # Daily returns & Sharpe / Sortino Ratios
        daily_returns = np.diff(eq_series) / eq_series[:-1]
        mean_ret = np.mean(daily_returns) if len(daily_returns) > 0 else 0
        std_ret = np.std(daily_returns) if len(daily_returns) > 0 else 1e-9

        # Annualized Sharpe (risk-free rate = 6%)
        risk_free_daily = 0.06 / 252.0
        sharpe_ratio = float(((mean_ret - risk_free_daily) / (std_ret + 1e-9)) * np.sqrt(252))

        # Downside Deviation for Sortino
        downside_rets = daily_returns[daily_returns < 0]
        downside_std = np.std(downside_rets) if len(downside_rets) > 0 else 1e-9
        sortino_ratio = float(((mean_ret - risk_free_daily) / (downside_std + 1e-9)) * np.sqrt(252))

        # Trade metrics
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

        return {
            "final_value": round(final_value, 2),
            "total_pnl": round(total_pnl, 2),
            "total_return_pct": round(total_return_pct, 2),
            "cagr": round(cagr, 2),
            "benchmark_return_pct": round(bm_return_pct, 2),
            "benchmark_cagr": round(bm_cagr, 2),
            "alpha": round(cagr - bm_cagr, 2),
            "max_drawdown_pct": round(max_drawdown_pct, 2),
            "sharpe_ratio": round(sharpe_ratio, 2),
            "sortino_ratio": round(sortino_ratio, 2),
            "total_trades": total_trades,
            "win_count": win_count,
            "loss_count": loss_count,
            "win_rate": round(win_rate, 2),
            "profit_factor": round(profit_factor, 2),
            "expectancy": round(expectancy, 2),
            "avg_win": round(gross_profit / win_count, 2) if win_count > 0 else 0.0,
            "avg_loss": round(-gross_loss / loss_count, 2) if loss_count > 0 else 0.0,
        }

    def _calculate_monthly_returns(self, equity_curve: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        if not equity_curve:
            return []

        df = pd.DataFrame(equity_curve)
        df["date"] = pd.to_datetime(df["date"])
        df.set_index("date", inplace=True)
        
        # Resample to monthly end values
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
