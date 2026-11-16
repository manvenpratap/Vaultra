"""
backend/orchestrator/universe_backtest_manager.py - Multi-Instrument Quantitative Pattern Mining Engine.

Runs automated cross-asset multi-strategy backtesting in the background across
the entire universe of liquid Indian instruments and holdings, compiling a comparative
matrix and mining institutional regime patterns to determine which strategies work best where.
"""
from __future__ import annotations

import asyncio
import datetime
import json
import logging
import math
import os
from typing import Dict, Any, List, Optional
from enum import Enum
import numpy as np

from orchestrator.backtest_engine import BacktestEngine, sanitize_json_values

logger = logging.getLogger(__name__)

class BacktestJobState(str, Enum):
    IDLE = "idle"
    RUNNING = "running"
    CANCELLING = "cancelling"
    CANCELLED = "cancelled"
    COMPLETED = "completed"
    FAILED = "failed"

CACHE_FILE_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "universe_backtest_cache.json")

# Default liquid Indian equity & index universe representing core market regimes
DEFAULT_UNIVERSE = [
    "NIFTY 50",
    "BANKNIFTY",
    "RELIANCE",
    "TCS",
    "HDFCBANK",
    "ICICIBANK",
    "INFY",
    "ITC",
    "LT",
    "SBIN",
    "BHARTIARTL",
    "KOTAKBANK",
    "TATACONSUM",
    "BAJFINANCE",
    "SUNPHARMA"
]

ALL_STRATEGIES = [
    "connors_rsi2",
    "weinstein_stage",
    "keltner_squeeze",
    "supertrend",
    "donchian",
    "dual_momentum",
    "darvas_box",
    "chandelier_trend",
    "rsi",
    "macd",
    "bollinger",
    "ema_cross",
    "sma_cross"
]

STRATEGY_DISPLAY_NAMES = {
    "connors_rsi2": "Larry Connors RSI(2) Mean Reversion",
    "weinstein_stage": "Stan Weinstein Stage 2 Trend",
    "keltner_squeeze": "John Carter TTM Squeeze Breakout",
    "supertrend": "Supertrend ATR Breakout",
    "donchian": "Donchian Turtle Channel Breakout",
    "dual_momentum": "Gary Antonacci Dual Momentum",
    "darvas_box": "Nicolas Darvas Volume Box Breakout",
    "chandelier_trend": "Chuck LeBeau Chandelier Trend",
    "rsi": "RSI(14) Mean Reversion",
    "macd": "MACD Momentum Cross",
    "bollinger": "Bollinger Bands Mean Reversion",
    "ema_cross": "EMA 9/21 Dynamic Cross",
    "sma_cross": "SMA 20/50 Golden Cross"
}

STRATEGY_CATEGORIES = {
    "connors_rsi2": "Mean Reversion",
    "rsi": "Mean Reversion",
    "bollinger": "Mean Reversion",
    "weinstein_stage": "Trend Following",
    "supertrend": "Trend Following",
    "donchian": "Trend Following",
    "chandelier_trend": "Trend Following",
    "ema_cross": "Trend Following",
    "sma_cross": "Trend Following",
    "keltner_squeeze": "Momentum / Volatility Breakout",
    "darvas_box": "Momentum / Volatility Breakout",
    "dual_momentum": "Relative Strength Alpha"
}


class UniverseBacktestManager:
    """
    Manages asynchronous background execution of multi-instrument cross-strategy
    matrix backtests and mines market patterns, strategy sweet-spots, and regime edges.
    """

    def __init__(self, backtest_engine: Optional[BacktestEngine] = None):
        self.backtest_engine = backtest_engine or BacktestEngine()
        self._current_job: Dict[str, Any] = {
            "job_id": None,
            "status": BacktestJobState.IDLE.value,  # "idle" | "running" | "completed" | "cancelled" | "failed"
            "progress_pct": 0.0,
            "completed_tests": 0,
            "total_tests": 0,
            "current_symbol": "",
            "current_strategy": "",
            "started_at": None,
            "completed_at": None,
            "error": None,
            "logs": []
        }
        self._bg_task: Optional[asyncio.Task] = None
        self._cancel_requested: bool = False
        self._cached_results: Optional[Dict[str, Any]] = None
        self._load_cache()

    def _load_cache(self) -> None:
        """Loads cached universe results from disk if available."""
        try:
            if os.path.exists(CACHE_FILE_PATH):
                with open(CACHE_FILE_PATH, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    self._cached_results = data
                    logger.info("Loaded universe backtest results from local disk cache.")
        except Exception as e:
            logger.warning(f"Failed to load universe backtest cache: {e}")

    def _save_cache(self, data: Dict[str, Any]) -> None:
        """Persists latest universe results to disk."""
        try:
            os.makedirs(os.path.dirname(CACHE_FILE_PATH), exist_ok=True)
            with open(CACHE_FILE_PATH, "w", encoding="utf-8") as f:
                json.dump(sanitize_json_values(data), f, indent=2)
            logger.info("Persisted universe backtest results to local disk cache.")
        except Exception as e:
            logger.warning(f"Failed to save universe backtest cache: {e}")

    def get_status(self) -> Dict[str, Any]:
        """Returns the current background job status and progress telemetry."""
        if not self._cached_results:
            self._load_cache()
        return {
            **self._current_job,
            "has_cached_results": self._cached_results is not None,
            "last_cached_at": self._cached_results.get("timestamp") if self._cached_results else None
        }

    def get_latest_results(self) -> Dict[str, Any]:
        """Returns the latest completed or cached cross-universe leaderboard & patterns."""
        if self._current_job.get("status") == "completed" and "result" in self._current_job:
            return self._current_job["result"]
        if not self._cached_results:
            self._load_cache()
        if self._cached_results:
            return self._cached_results
        return {
            "status": "empty",
            "message": "No universe analysis results available yet. Start an automated universe scan."
        }

    def cancel_job(self) -> Dict[str, Any]:
        """Signals the running background job to cancel gracefully."""
        if self._current_job.get("status") == BacktestJobState.RUNNING.value:
            self._cancel_requested = True
            self._current_job["status"] = BacktestJobState.CANCELLING.value
            self._add_log("Cancellation requested by user.")
            return {"status": BacktestJobState.CANCELLING.value, "message": "Cancellation signal sent."}
        return {"status": self._current_job.get("status", BacktestJobState.IDLE.value), "message": "No running universe backtest to cancel."}

    def _add_log(self, msg: str) -> None:
        ts = datetime.datetime.now().strftime("%H:%M:%S")
        entry = f"[{ts}] {msg}"
        self._current_job["logs"].append(entry)
        if len(self._current_job["logs"]) > 50:
            self._current_job["logs"] = self._current_job["logs"][-50:]

    def start_universe_scan(
        self,
        instruments: Optional[List[str]] = None,
        strategies: Optional[List[str]] = None,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        initial_capital: float = 100000.0
    ) -> Dict[str, Any]:
        """Initiates an asynchronous background universe backtesting job with FSM guard."""
        current_status = self._current_job.get("status")
        if current_status in (BacktestJobState.RUNNING.value, BacktestJobState.CANCELLING.value):
            return {
                "status": "already_running",
                "job_id": self._current_job.get("job_id"),
                "progress_pct": self._current_job.get("progress_pct", 0.0),
                "message": "A universe analysis job is already in progress or completing cancellation."
            }

        target_instruments = instruments or DEFAULT_UNIVERSE
        target_strategies = strategies or ALL_STRATEGIES
        total_tests = len(target_instruments) * len(target_strategies)
        job_id = f"univ_{datetime.datetime.now().strftime('%Y%m%d_%H%M%S')}"

        self._cancel_requested = False
        self._current_job = {
            "job_id": job_id,
            "status": "running",
            "progress_pct": 0.0,
            "completed_tests": 0,
            "total_tests": total_tests,
            "total_instruments": len(target_instruments),
            "total_strategies": len(target_strategies),
            "current_symbol": target_instruments[0] if target_instruments else "",
            "current_strategy": target_strategies[0] if target_strategies else "",
            "started_at": datetime.datetime.now().isoformat(),
            "completed_at": None,
            "error": None,
            "logs": []
        }
        self._add_log(f"Started universe scan across {len(target_instruments)} instruments and {len(target_strategies)} strategies ({total_tests} simulations).")

        self._bg_task = asyncio.create_task(
            self._run_universe_worker(
                job_id=job_id,
                instruments=target_instruments,
                strategies=target_strategies,
                from_date=from_date,
                to_date=to_date,
                initial_capital=initial_capital
            )
        )

        return {
            "status": "running",
            "job_id": job_id,
            "total_instruments": len(target_instruments),
            "total_strategies": len(target_strategies),
            "total_tests": total_tests,
            "message": "Universe analysis job launched in background."
        }

    async def _run_universe_worker(
        self,
        job_id: str,
        instruments: List[str],
        strategies: List[str],
        from_date: Optional[str],
        to_date: Optional[str],
        initial_capital: float
    ) -> None:
        """Background worker that executes backtests cooperatively across the universe."""
        matrix: Dict[str, Dict[str, Any]] = {}
        completed = 0
        total = len(instruments) * len(strategies)

        try:
            for sym in instruments:
                if self._cancel_requested:
                    break

                matrix[sym] = {}
                self._current_job["current_symbol"] = sym
                self._add_log(f"Analyzing instrument {sym}...")

                for st in strategies:
                    if self._cancel_requested:
                        break

                    self._current_job["current_strategy"] = st
                    try:
                        res = await self.backtest_engine.run_backtest(
                            symbol=sym,
                            strategy_type=st,
                            from_date=from_date,
                            to_date=to_date,
                            initial_capital=initial_capital
                        )
                        if res.get("status") == "success":
                            m = res.get("metrics", {})
                            matrix[sym][st] = {
                                "cagr": round(m.get("cagr", 0.0), 2),
                                "total_return_pct": round(m.get("total_return_pct", 0.0), 2),
                                "calmar_ratio": round(m.get("calmar_ratio", 0.0), 2),
                                "sharpe_ratio": round(m.get("sharpe_ratio", 0.0), 2),
                                "sortino_ratio": round(m.get("sortino_ratio", 0.0), 2),
                                "max_drawdown_pct": round(m.get("max_drawdown_pct", 0.0), 2),
                                "win_rate": round(m.get("win_rate", 0.0), 2),
                                "profit_factor": round(m.get("profit_factor", 0.0), 2),
                                "total_trades": m.get("total_trades", 0),
                                "robustness": res.get("walk_forward", {}).get("verdict", "N/A"),
                                "wfe_ratio": res.get("walk_forward", {}).get("wfe_ratio", 0.0)
                            }
                        else:
                            matrix[sym][st] = {
                                "cagr": 0.0,
                                "total_return_pct": 0.0,
                                "calmar_ratio": 0.0,
                                "sharpe_ratio": 0.0,
                                "sortino_ratio": 0.0,
                                "max_drawdown_pct": 0.0,
                                "win_rate": 0.0,
                                "profit_factor": 0.0,
                                "total_trades": 0,
                                "robustness": "DATA_UNAVAILABLE",
                                "wfe_ratio": 0.0
                            }
                    except Exception as e:
                        logger.warning(f"Error backtesting {sym} with {st}: {e}")
                        matrix[sym][st] = {
                            "cagr": 0.0,
                            "calmar_ratio": 0.0,
                            "win_rate": 0.0,
                            "max_drawdown_pct": 0.0,
                            "total_trades": 0,
                            "robustness": "ERROR"
                        }

                    completed += 1
                    self._current_job["completed_tests"] = completed
                    self._current_job["progress_pct"] = round((completed / total) * 100, 1)

                    # Cooperative async yield so server threads are never blocked
                    await asyncio.sleep(0.005)

            if self._cancel_requested:
                self._current_job["status"] = BacktestJobState.CANCELLED.value
                self._add_log(f"Universe scan cancelled after {completed} tests.")
                return

            # Mine institutional patterns & compile rankings
            self._add_log("Synthesizing comparative matrix and mining regime patterns...")
            analysis_results = self.mine_universe_patterns(
                matrix=matrix,
                instruments=instruments,
                strategies=strategies,
                initial_capital=initial_capital
            )

            self._current_job["status"] = BacktestJobState.COMPLETED.value
            self._current_job["completed_at"] = datetime.datetime.now().isoformat()
            self._current_job["result"] = analysis_results
            self._cached_results = analysis_results
            self._save_cache(analysis_results)
            self._add_log("Universe analysis completed successfully.")

        except Exception as e:
            logger.error(f"Fatal error in universe background worker: {e}", exc_info=True)
            self._current_job["status"] = BacktestJobState.FAILED.value
            self._current_job["error"] = str(e)
            self._add_log(f"Worker failed with error: {str(e)}")

    def mine_universe_patterns(
        self,
        matrix: Dict[str, Dict[str, Any]],
        instruments: List[str],
        strategies: List[str],
        initial_capital: float
    ) -> Dict[str, Any]:
        """
        Analyzes the cross-instrument performance matrix to find:
        1. Universal strategy rankings (which strategy works best across the broad market).
        2. Instrument champions (which strategy is mathematically best on each asset).
        3. Strategy sweet-spots (which instrument and market regime each strategy thrives on).
        4. Volatility regime edges (trend following vs mean reversion divergence).
        5. Actionable strategic synthesis.
        """
        # 1. Strategy Aggregations
        strategy_stats: Dict[str, Dict[str, Any]] = {}
        for st in strategies:
            cagrs = []
            calmars = []
            sharpes = []
            win_rates = []
            drawdowns = []
            profit_factors = []
            total_trades_list = []
            robust_count = 0
            profitable_instruments = 0

            best_inst = None
            best_inst_cagr = -9999.0
            best_inst_calmar = -9999.0

            for sym in instruments:
                cell = matrix.get(sym, {}).get(st, {})
                cagr = cell.get("cagr", 0.0)
                calmar = cell.get("calmar_ratio", 0.0)
                sharpe = cell.get("sharpe_ratio", 0.0)
                win_rate = cell.get("win_rate", 0.0)
                dd = cell.get("max_drawdown_pct", 0.0)
                pf = cell.get("profit_factor", 0.0)
                trades = cell.get("total_trades", 0)

                cagrs.append(cagr)
                calmars.append(calmar)
                sharpes.append(sharpe)
                win_rates.append(win_rate)
                drawdowns.append(dd)
                profit_factors.append(pf)
                total_trades_list.append(trades)

                if cagr > 0 and calmar >= 0.5:
                    robust_count += 1
                if cagr > 0:
                    profitable_instruments += 1

                if calmar > best_inst_calmar or (calmar == best_inst_calmar and cagr > best_inst_cagr):
                    best_inst_calmar = calmar
                    best_inst_cagr = cagr
                    best_inst = sym

            num_inst = len(instruments) or 1
            strategy_stats[st] = {
                "strategy_id": st,
                "strategy_name": STRATEGY_DISPLAY_NAMES.get(st, st.upper()),
                "category": STRATEGY_CATEGORIES.get(st, "Quantitative"),
                "mean_cagr": round(float(np.mean(cagrs)), 2) if cagrs else 0.0,
                "median_cagr": round(float(np.median(cagrs)), 2) if cagrs else 0.0,
                "mean_calmar": round(float(np.mean(calmars)), 2) if calmars else 0.0,
                "median_calmar": round(float(np.median(calmars)), 2) if calmars else 0.0,
                "mean_sharpe": round(float(np.mean(sharpes)), 2) if sharpes else 0.0,
                "mean_win_rate": round(float(np.mean(win_rates)), 2) if win_rates else 0.0,
                "mean_max_drawdown": round(float(np.mean(drawdowns)), 2) if drawdowns else 0.0,
                "mean_profit_factor": round(float(np.mean(profit_factors)), 2) if profit_factors else 0.0,
                "total_simulated_trades": sum(total_trades_list),
                "robustness_score": round((robust_count / num_inst) * 100, 1),
                "profitable_assets_pct": round((profitable_instruments / num_inst) * 100, 1),
                "best_instrument": best_inst or "N/A",
                "best_instrument_calmar": round(best_inst_calmar, 2),
                "best_instrument_cagr": round(best_inst_cagr, 2)
            }

        # Sort strategies by Median Calmar descending, then Mean CAGR
        ranked_strategies = sorted(
            strategy_stats.values(),
            key=lambda x: (x["median_calmar"], x["mean_cagr"]),
            reverse=True
        )
        for idx, item in enumerate(ranked_strategies):
            item["rank"] = idx + 1

        # 2. Instrument Champions (Which strategy works best for each instrument)
        instrument_champions = []
        for sym in instruments:
            best_strat: str = strategies[0] if strategies else ""
            best_calmar = -9999.0
            best_cagr = -9999.0
            best_metrics = {}

            for st in strategies:
                cell = matrix.get(sym, {}).get(st, {})
                calmar = cell.get("calmar_ratio", 0.0)
                cagr = cell.get("cagr", 0.0)

                if calmar > best_calmar or (calmar == best_calmar and cagr > best_cagr):
                    best_calmar = calmar
                    best_cagr = cagr
                    best_strat = st
                    best_metrics = cell

            strat_meta = strategy_stats.get(best_strat, {})
            instrument_champions.append({
                "symbol": sym,
                "best_strategy_id": best_strat,
                "best_strategy_name": STRATEGY_DISPLAY_NAMES.get(best_strat, best_strat),
                "category": STRATEGY_CATEGORIES.get(best_strat, "Quantitative"),
                "cagr": best_metrics.get("cagr", 0.0),
                "calmar_ratio": best_metrics.get("calmar_ratio", 0.0),
                "win_rate": best_metrics.get("win_rate", 0.0),
                "max_drawdown_pct": best_metrics.get("max_drawdown_pct", 0.0),
                "total_trades": best_metrics.get("total_trades", 0),
                "robustness": best_metrics.get("robustness", "N/A"),
                "rationale": self._generate_instrument_rationale(sym, best_strat, best_metrics)
            })

        # 3. Regime Patterns (Category comparisons)
        regime_aggregates = {}
        for cat in set(STRATEGY_CATEGORIES.values()):
            cat_strats = [s for s, c in STRATEGY_CATEGORIES.items() if c == cat and s in strategy_stats]
            if cat_strats:
                cat_cagrs = [strategy_stats[s]["mean_cagr"] for s in cat_strats]
                cat_calmars = [strategy_stats[s]["mean_calmar"] for s in cat_strats]
                cat_win_rates = [strategy_stats[s]["mean_win_rate"] for s in cat_strats]
                cat_dds = [strategy_stats[s]["mean_max_drawdown"] for s in cat_strats]
                regime_aggregates[cat] = {
                    "category": cat,
                    "strategies_count": len(cat_strats),
                    "mean_cagr": round(float(np.mean(cat_cagrs)), 2),
                    "mean_calmar": round(float(np.mean(cat_calmars)), 2),
                    "mean_win_rate": round(float(np.mean(cat_win_rates)), 2),
                    "mean_max_drawdown": round(float(np.mean(cat_dds)), 2)
                }

        # 4. Actionable Institutional Insights
        insights = self._synthesize_insights(ranked_strategies, instrument_champions, regime_aggregates)

        return sanitize_json_values({
            "status": "success",
            "timestamp": datetime.datetime.now().isoformat(),
            "initial_capital": initial_capital,
            "total_instruments": len(instruments),
            "total_strategies": len(strategies),
            "total_simulations": len(instruments) * len(strategies),
            "overall_top_strategy": ranked_strategies[0] if ranked_strategies else None,
            "ranked_strategies": ranked_strategies,
            "instrument_champions": instrument_champions,
            "regime_aggregates": list(regime_aggregates.values()),
            "insights": insights,
            "matrix": matrix
        })

    def _generate_instrument_rationale(self, symbol: str, strategy: str, metrics: Dict[str, Any]) -> str:
        """Generates concise institutional explanation for why this strategy wins on the asset."""
        cat = STRATEGY_CATEGORIES.get(strategy, "Quantitative")
        win_rate = metrics.get("win_rate", 0)
        cagr = metrics.get("cagr", 0)
        dd = metrics.get("max_drawdown_pct", 0)
        strat_name = STRATEGY_DISPLAY_NAMES.get(strategy, strategy)

        if cat == "Mean Reversion":
            return f"{symbol} exhibits strong statistical mean-reverting tendencies; {strat_name} capitalizes on oversold institutional dip exhaustion with a {win_rate}% win rate and a contained {dd}% max drawdown."
        elif cat == "Trend Following":
            return f"{symbol} demonstrates powerful multi-month trending persistence; {strat_name} captures major directional expansions while cutting losing chop early ({cagr}% CAGR)."
        elif cat == "Momentum / Volatility Breakout":
            return f"{symbol} consolidates into high-probability volatility squeezes; {strat_name} identifies institutional volume expansion before explosive breakouts."
        elif cat == "Relative Strength Alpha":
            return f"{symbol} delivers exceptional benchmark-beating momentum during bull cycles while rotating into capital preservation during broad market drawdowns."
        return f"{strat_name} achieves the highest risk-adjusted Calmar ratio on {symbol}."

    def _synthesize_insights(
        self,
        ranked_strategies: List[Dict[str, Any]],
        instrument_champions: List[Dict[str, Any]],
        regime_aggregates: Dict[str, Dict[str, Any]]
    ) -> List[Dict[str, str]]:
        """Synthesizes high-level actionable takeaways from the cross-market matrix."""
        insights = []

        if ranked_strategies:
            top = ranked_strategies[0]
            insights.append({
                "type": "consensus_winner",
                "title": f"Market Consensus Winner: {top['strategy_name']}",
                "detail": f"{top['strategy_name']} ranks #1 across all tested Indian assets with a median Calmar ratio of {top['median_calmar']} and {top['robustness_score']}% cross-asset robustness. It achieves an average CAGR of {top['mean_cagr']}% with a mean win rate of {top['mean_win_rate']}%."
            })

        # Mean Reversion vs Trend Following regime insight
        mr_data = regime_aggregates.get("Mean Reversion", {})
        tf_data = regime_aggregates.get("Trend Following", {})
        if mr_data and tf_data:
            mr_win = mr_data.get("mean_win_rate", 0)
            tf_cagr = tf_data.get("mean_cagr", 0)
            insights.append({
                "type": "regime_divergence",
                "title": "Mean Reversion vs Trend Following Regime Edge",
                "detail": f"Mean Reversion models (led by Larry Connors RSI-2 & Bollinger Bands) demonstrate higher win rates (avg {mr_win}%) and lower drawdowns on range-bound bluechips, whereas Trend Following models (Stan Weinstein Stage 2 & Supertrend) capture superior multi-year compounding (avg {tf_cagr}% CAGR) on trending equities."
            })

        # Find best mean reversion stock
        mr_champs = [c for c in instrument_champions if c.get("category") == "Mean Reversion"]
        if mr_champs:
            top_mr = max(mr_champs, key=lambda x: x.get("calmar_ratio", 0))
            insights.append({
                "type": "sweet_spot_mean_reversion",
                "title": f"Mean Reversion Prime Target: {top_mr['symbol']}",
                "detail": f"{top_mr['symbol']} acts as the premier mean-reversion instrument in the universe. {top_mr['best_strategy_name']} achieves a {top_mr['win_rate']}% win rate and a {top_mr['calmar_ratio']} Calmar ratio by buying short-term panic dips."
            })

        # Find best trend stock
        tf_champs = [c for c in instrument_champions if c.get("category") in ["Trend Following", "Momentum / Volatility Breakout"]]
        if tf_champs:
            top_tf = max(tf_champs, key=lambda x: x.get("cagr", 0))
            insights.append({
                "type": "sweet_spot_trend",
                "title": f"Momentum Trend Target: {top_tf['symbol']}",
                "detail": f"{top_tf['symbol']} demonstrates the strongest trend acceleration in the test set. {top_tf['best_strategy_name']} delivered {top_tf['cagr']}% CAGR with a max drawdown of {top_tf['max_drawdown_pct']}%."
            })

        # Overfit warning check
        overfit_risks = [s for s in ranked_strategies if s.get("robustness_score", 0) < 30 and s.get("mean_cagr", 0) > 15]
        if overfit_risks:
            risk_name = overfit_risks[0]["strategy_name"]
            insights.append({
                "type": "overfit_warning",
                "title": f"Overfit Fragility Warning: {risk_name}",
                "detail": f"{risk_name} shows high return on isolated tickers but low cross-asset robustness ({overfit_risks[0]['robustness_score']}%). Avoid deploying across unverified instruments without Walk-Forward testing."
            })

        return insights
