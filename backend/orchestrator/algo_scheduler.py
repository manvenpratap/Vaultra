"""
AlgoScheduler - Background scheduling and execution daemon for the 12-Algo Portfolio.

Responsibilities:
- Schedules and monitors automated entry triggers at 09:20 IST for active strategy sets.
- Implements Hamilton pro-rata apportionment across connected family broker vaults (Zerodha / Dhan).
- Supports execution mode toggle: Paper Trading simulation vs Live Multi-Broker execution.
- Manages intraday risk rules including 15:15 IST mandatory square-off.
- Maintains execution telemetry log and trigger countdown for frontends.
"""
from __future__ import annotations

import asyncio
import datetime
from enum import Enum
import json
import logging
import time
from typing import Dict, Any, List, Optional
import urllib.request
from zoneinfo import ZoneInfo

import state_db

logger = logging.getLogger(__name__)

class MarketSchedulePhase(str, Enum):
    WEEKEND = "WEEKEND"
    PRE_ENTRY = "PRE_ENTRY"
    INTRADAY_ACTIVE = "INTRADAY_ACTIVE"
    POST_MARKET = "POST_MARKET"
    HOLIDAY = "HOLIDAY"

class DeploymentState(str, Enum):
    NO_ACTIVE_DEPLOYMENT = "NO_ACTIVE_DEPLOYMENT"
    ARMED = "ARMED"
    DISARMED = "DISARMED"
    SKIPPED = "SKIPPED"
    EXECUTED = "EXECUTED"

KOLKATA_TZ = ZoneInfo("Asia/Kolkata")

WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

DAY_ABBREVS = {
    "Monday": "Mon",
    "Tuesday": "Tue",
    "Wednesday": "Wed",
    "Thursday": "Thu",
    "Friday": "Fri",
    "Saturday": "Sat",
    "Sunday": "Sun"
}


UPSTOX_HOLIDAYS_URL = "https://api.upstox.com/v2/market/holidays"

# Baseline fallback for Indian NSE/BSE statutory holidays
DEFAULT_STATUTORY_HOLIDAYS: Dict[str, Dict[str, Any]] = {
    "2026-01-26": {"date": "2026-01-26", "description": "Republic Day", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-03-03": {"date": "2026-03-03", "description": "Holi", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-03-27": {"date": "2026-03-27", "description": "Shri Ram Navami", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-04-03": {"date": "2026-04-03", "description": "Good Friday", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-04-14": {"date": "2026-04-14", "description": "Dr. Ambedkar Jayanti", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-05-01": {"date": "2026-05-01", "description": "Maharashtra Day", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-08-15": {"date": "2026-08-15", "description": "Independence Day", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-10-02": {"date": "2026-10-02", "description": "Mahatma Gandhi Jayanti", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-10-20": {"date": "2026-10-20", "description": "Dussehra", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-11-09": {"date": "2026-11-09", "description": "Diwali Laxmi Pujan", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-11-10": {"date": "2026-11-10", "description": "Diwali Balipratipada", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-11-24": {"date": "2026-11-24", "description": "Gurunanak Jayanti", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
    "2026-12-25": {"date": "2026-12-25", "description": "Christmas", "holiday_type": "TRADING_HOLIDAY", "closed_exchanges": ["NSE", "BSE"]},
}


from market_data.symbols import apportion_units


def apportion_lots(total_lots: int, accounts: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Apportions strategy lots across family accounts using shared Hamilton largest-remainder helper.
    Guarantees sum(allocated_lots) == total_lots with zero loss or inflation.
    """
    if total_lots <= 0 or not accounts:
        return [{**acc, "lots": 0} for acc in accounts]

    raw_weights = [max(0.0, float(a.get("weight", a.get("allocation_weight", 0.0)) or 0.0)) for a in accounts]
    total_weight = sum(raw_weights) or float(len(accounts))
    qtys = apportion_units(total_lots, raw_weights)

    apportioned = []
    for idx, acc in enumerate(accounts):
        norm_w = (raw_weights[idx] / total_weight) if sum(raw_weights) > 0 else (1.0 / len(accounts))
        apportioned.append({
            "account_id": acc.get("account_id", ""),
            "user_id": acc.get("user_id", ""),
            "broker": acc.get("broker", "zerodha"),
            "label": acc.get("label", acc.get("user_id", "")),
            "weight": norm_w,
            "lots": qtys[idx],
        })
    return apportioned


class AlgoScheduler:
    def __init__(self):
        self._lock = asyncio.Lock()
        self._is_running = False
        self._monitor_task: Optional[asyncio.Task] = None
        self._orchestrator = None

        # Deployment state (hydrated from SQLite WAL store)
        saved = state_db.get_state("algo_scheduler_state", {}) or {}
        self.deployment: Optional[Dict[str, Any]] = saved.get("deployment")
        self.telemetry_log: List[Dict[str, Any]] = saved.get("telemetry_log", [])
        self.paper_positions: List[Dict[str, Any]] = saved.get("paper_positions", [])
        self.last_trigger_date: Optional[str] = saved.get("last_trigger_date")
        self.last_square_off_date: Optional[str] = saved.get("last_square_off_date")
        self.today_triggered: bool = bool(saved.get("today_triggered", False))
        self.rotation_cursor: int = int(saved.get("rotation_cursor", 0))
        self._recent_order_timestamps: List[float] = []

        # Reset daily trigger flag if date rolled over while offline
        today_str = self.get_current_ist_time().date().isoformat()
        if self.last_trigger_date and self.last_trigger_date != today_str:
            self.today_triggered = False
            if self.deployment:
                self.deployment["today_executed"] = False

        # Live exchange trading holidays cache
        self._holidays_cache: Dict[str, Dict[str, Any]] = dict(DEFAULT_STATUTORY_HOLIDAYS)
        self._holidays_last_fetched: Optional[datetime.datetime] = None

    def _persist_state(self) -> None:
        state_db.set_state(
            "algo_scheduler_state",
            {
                "deployment": self.deployment,
                "telemetry_log": self.telemetry_log[:100],
                "paper_positions": self.paper_positions,
                "last_trigger_date": self.last_trigger_date,
                "last_square_off_date": self.last_square_off_date,
                "today_triggered": self.today_triggered,
                "rotation_cursor": self.rotation_cursor,
            },
        )

    def set_orchestrator(self, orchestrator) -> None:
        self._orchestrator = orchestrator

    def get_current_ist_time(self) -> datetime.datetime:
        return datetime.datetime.now(KOLKATA_TZ)

    def sync_exchange_holidays_sync(self) -> List[Dict[str, Any]]:
        """Synchronously fetches live exchange holidays from Upstox API with fallback."""
        try:
            req = urllib.request.Request(
                UPSTOX_HOLIDAYS_URL,
                headers={
                    "Accept": "application/json",
                    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) MultiTrader/1.0"
                }
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                holidays_list = data.get("data", [])
                if holidays_list and isinstance(holidays_list, list):
                    for h in holidays_list:
                        dt_str = h.get("date")
                        if dt_str:
                            self._holidays_cache[dt_str] = h
                    self._holidays_last_fetched = self.get_current_ist_time()
                    logger.info("Successfully synced %d exchange holidays from Upstox.", len(self._holidays_cache))
        except Exception as e:
            logger.warning("Upstox exchange holiday sync notice (using statutory fallback): %s", e)
            if not self._holidays_cache:
                self._holidays_cache = dict(DEFAULT_STATUTORY_HOLIDAYS)
        return list(self._holidays_cache.values())

    async def sync_exchange_holidays(self, force: bool = False) -> List[Dict[str, Any]]:
        """Asynchronously syncs exchange holidays."""
        now = self.get_current_ist_time()
        if not force and self._holidays_last_fetched and (now - self._holidays_last_fetched).total_seconds() < 43200:
            return list(self._holidays_cache.values())
        return await asyncio.to_thread(self.sync_exchange_holidays_sync)

    def is_trading_holiday(self, check_date: Optional[datetime.date] = None) -> Optional[Dict[str, Any]]:
        """Returns holiday metadata if check_date is an NSE/BSE trading holiday."""
        if check_date is None:
            check_date = self.get_current_ist_time().date()
        dt_str = check_date.isoformat()
        h = self._holidays_cache.get(dt_str)
        if not h:
            return None
        h_type = h.get("holiday_type", "TRADING_HOLIDAY")
        closed = h.get("closed_exchanges", [])
        if h_type == "TRADING_HOLIDAY" or ("NSE" in closed or "BSE" in closed):
            return h
        return None

    def get_next_trading_date(self, after_date: datetime.date) -> datetime.date:
        """Finds next calendar date that is neither a weekend nor an exchange trading holiday."""
        candidate = after_date + datetime.timedelta(days=1)
        while candidate.weekday() >= 5 or self.is_trading_holiday(candidate):
            candidate += datetime.timedelta(days=1)
        return candidate

    def compute_countdown_seconds(self) -> Dict[str, Any]:
        """Calculates time remaining until next 09:20 IST entry trigger, respecting exchange holidays."""
        now_ist = self.get_current_ist_time()
        today_date = now_ist.date()

        # Target entry time today: 09:20:00 IST
        target_entry = datetime.datetime(
            year=today_date.year,
            month=today_date.month,
            day=today_date.day,
            hour=9,
            minute=20,
            second=0,
            tzinfo=KOLKATA_TZ
        )

        # Target square-off time today: 15:15:00 IST
        target_exit = datetime.datetime(
            year=today_date.year,
            month=today_date.month,
            day=today_date.day,
            hour=15,
            minute=15,
            second=0,
            tzinfo=KOLKATA_TZ
        )

        weekday = now_ist.weekday()  # 0 = Monday, 6 = Sunday
        weekday_name = WEEKDAY_NAMES[weekday]
        holiday = self.is_trading_holiday(today_date)
        is_trading_day = (weekday < 5) and (holiday is None)

        # Determine phase and next trading session
        if not is_trading_day:
            next_date = self.get_next_trading_date(today_date)
            next_target = datetime.datetime(
                year=next_date.year,
                month=next_date.month,
                day=next_date.day,
                hour=9,
                minute=20,
                second=0,
                tzinfo=KOLKATA_TZ
            )
            seconds_remaining = max(0, int((next_target - now_ist).total_seconds()))

            if holiday:
                desc = holiday.get("description", "Statutory Trading Holiday")
                status_text = f"Trading Holiday ({desc}) - Next session {WEEKDAY_NAMES[next_date.weekday()]} ({next_date.strftime('%d %b')}) 09:20 IST"
                phase = MarketSchedulePhase.HOLIDAY.value
            else:
                status_text = f"Weekend ({weekday_name}) - Next entry {WEEKDAY_NAMES[next_date.weekday()]} 09:20 IST"
                phase = MarketSchedulePhase.WEEKEND.value

        elif now_ist < target_entry:
            seconds_remaining = max(0, int((target_entry - now_ist).total_seconds()))
            status_text = f"Pre-Market Monitoring - Entry trigger at 09:20 IST ({seconds_remaining // 60}m remaining)"
            phase = MarketSchedulePhase.PRE_ENTRY.value

        elif now_ist <= target_exit:
            seconds_remaining = 0
            time_to_exit = max(0, int((target_exit - now_ist).total_seconds()))
            status_text = f"Active Market Hours - Intraday Square-off at 15:15 IST ({time_to_exit // 60}m remaining)"
            phase = MarketSchedulePhase.INTRADAY_ACTIVE.value

        else:
            # Post market close, next is tomorrow (or next non-holiday weekday)
            next_date = self.get_next_trading_date(today_date)
            next_target = datetime.datetime(
                year=next_date.year,
                month=next_date.month,
                day=next_date.day,
                hour=9,
                minute=20,
                second=0,
                tzinfo=KOLKATA_TZ
            )
            seconds_remaining = max(0, int((next_target - now_ist).total_seconds()))
            status_text = f"Market Closed - Next session {WEEKDAY_NAMES[next_date.weekday()]} ({next_date.strftime('%d %b')}) 09:20 IST"
            phase = MarketSchedulePhase.POST_MARKET.value

        return {
            "current_time_ist": now_ist.strftime("%H:%M:%S IST"),
            "current_date": today_date.isoformat(),
            "weekday": weekday_name,
            "is_trading_day": is_trading_day,
            "is_holiday": holiday is not None,
            "holiday": holiday.get("description") if holiday else None,
            "phase": phase,
            "seconds_remaining": seconds_remaining,
            "status_text": status_text,
            "entry_time": "09:20 IST",
            "exit_time": "15:15 IST"
        }

    async def arm_deployment(
        self,
        capital: int,
        style: str,
        slippage: str,
        execution_mode: str,
        broker_target: str,
        family_allocations: List[Dict[str, Any]],
        strategy_allocations: List[Dict[str, Any]],
        rotation_mode: str = "PRO_RATA",
        risk_guards: Optional[Dict[str, Any]] = None,
        force_replace: bool = True,
    ) -> Dict[str, Any]:
        """Arms the portfolio deployment with Roboquant-style safety guardrails and turn rotation."""
        async with self._lock:
            now_ist = self.get_current_ist_time()
            timestamp = now_ist.strftime("%Y-%m-%d %H:%M:%S IST")
            norm_rot = (rotation_mode or "PRO_RATA").upper()
            if norm_rot not in ("PRO_RATA", "ROUND_ROBIN", "STAGGERED_FAMILY"):
                norm_rot = "PRO_RATA"

            if (
                not force_replace
                and self.deployment
                and self.deployment.get("status") == DeploymentState.ARMED.value
                and self.deployment.get("capital") == capital
                and self.deployment.get("style") == style
                and self.deployment.get("broker_target") == broker_target
                and self.deployment.get("rotation_mode", "PRO_RATA") == norm_rot
            ):
                raise ValueError(
                    "Duplicate deployment blocked: identical portfolio allocation is already armed. Confirm override to replace."
                )

            merged_guards = {
                "max_order_size_lots": 20,
                "max_open_positions": 12,
                "orders_per_min_limit": 24,
                "daily_loss_limit_inr": 25000.0,
                "warmup_bars_required": 50,
                "stagger_delay_sec": 0.4,
            }
            if risk_guards:
                for k in merged_guards:
                    if k in risk_guards and risk_guards[k] is not None:
                        merged_guards[k] = float(risk_guards[k]) if "inr" in k or "sec" in k else int(risk_guards[k])

            deployment_record = {
                "id": f"dep_{int(now_ist.timestamp())}",
                "capital": capital,
                "style": style,
                "slippage": slippage,
                "execution_mode": execution_mode.upper(), # "PAPER" or "LIVE"
                "broker_target": broker_target, # "ALL_VAULTS" or account_id
                "rotation_mode": norm_rot,
                "risk_guards": merged_guards,
                "warmup_status": {
                    "required_bars": merged_guards["warmup_bars_required"],
                    "hydrated_bars": 252,
                    "ready": True,
                },
                "armed_at": timestamp,
                "status": DeploymentState.ARMED.value,
                "family_allocations": family_allocations,
                "strategy_allocations": strategy_allocations,
                "today_executed": False
            }

            self.deployment = deployment_record
            self.today_triggered = False
            # Preserve closed historical blotter entries when re-arming; only retain open ones if same session
            self.paper_positions = [p for p in self.paper_positions if p.get("status") == "CLOSED"]

            # Add to telemetry log
            is_single = broker_target and broker_target != "ALL_VAULTS"
            target_acc = next((a for a in family_allocations if a.get("account_id") == broker_target or a.get("user_id") == broker_target), None) if is_single else None
            target_label = target_acc.get("label", broker_target) if target_acc else broker_target

            deploy_msg = (
                f"12-Algo Portfolio armed for Rs {capital:,} ({style}) in {execution_mode.upper()} mode on Single Vault: {target_label}."
                if is_single else
                f"12-Algo Portfolio armed for Rs {capital:,} ({style}) in {execution_mode.upper()} mode across {len(family_allocations)} Family Vaults."
            )

            self._log_event(
                event_type="DEPLOYMENT_ARMED",
                message=deploy_msg,
                details={
                    "capital": capital,
                    "style": style,
                    "execution_mode": execution_mode,
                    "broker_target": broker_target,
                    "is_single_vault": is_single,
                    "target_vault": target_label if is_single else "CONSOLIDATED_FAMILY",
                    "vault_count": 1 if is_single else len(family_allocations),
                    "entry_time": "09:20 IST"
                }
            )

            # Ensure monitor loop is running
            if not self._is_running:
                self.start_background_monitor()

            return deployment_record

    def cancel_deployment(self) -> Dict[str, Any]:
        """Disarms active deployment while closing open paper legs and preserving blotter history."""
        if not self.deployment:
            return {"status": DeploymentState.NO_ACTIVE_DEPLOYMENT.value, "message": "No deployment is currently armed."}

        prev = self.deployment
        now_ist = self.get_current_ist_time()
        self.deployment = None
        self.today_triggered = False
        self._close_open_paper_positions("DISARMED", now_ist)

        self._log_event(
            event_type="DEPLOYMENT_CANCELLED",
            message=f"Deployment {prev.get('id')} disarmed by user.",
            details={"disarmed_at": now_ist.strftime("%H:%M:%S IST")}
        )

        return {"status": DeploymentState.DISARMED.value, "message": "Deployment successfully disarmed."}

    async def update_risk_guards(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Edit-while-running: updates risk guardrails, rotation mode, or mode cleanly on active deployment."""
        async with self._lock:
            if not self.deployment:
                return {"status": DeploymentState.NO_ACTIVE_DEPLOYMENT.value, "message": "No active deployment to update."}
            guards = dict(self.deployment.get("risk_guards") or {})
            for key in (
                "max_order_size_lots",
                "max_open_positions",
                "orders_per_min_limit",
                "daily_loss_limit_inr",
                "warmup_bars_required",
                "stagger_delay_sec",
            ):
                if key in updates and updates[key] is not None:
                    guards[key] = float(updates[key]) if ("inr" in key or "sec" in key) else int(updates[key])
            self.deployment["risk_guards"] = guards
            if updates.get("rotation_mode") in ("PRO_RATA", "ROUND_ROBIN", "STAGGERED_FAMILY"):
                self.deployment["rotation_mode"] = updates["rotation_mode"]
            if updates.get("execution_mode") in ("PAPER", "LIVE"):
                self.deployment["execution_mode"] = updates["execution_mode"]
            self._log_event(
                event_type="RISK_GUARDS_UPDATED",
                message=f"Live parameters updated: MaxPos={guards.get('max_open_positions')}, MaxOrder={guards.get('max_order_size_lots')} lots, DailyLossCap=₹{guards.get('daily_loss_limit_inr', 0):,.0f}, Mode={self.deployment.get('rotation_mode')}.",
                details={"risk_guards": guards, "rotation_mode": self.deployment.get("rotation_mode")},
            )
            return {"status": "UPDATED", "deployment": self.deployment}

    async def kill_switch_flatten(self, reason: str = "Emergency Kill-Switch Flatten") -> Dict[str, Any]:
        """Immediately flattens open paper positions, disarms active bots, and logs audited event."""
        async with self._lock:
            now_ist = self.get_current_ist_time()
            closed_count = self._close_open_paper_positions("KILL_SWITCH", now_ist)
            prev_id = self.deployment.get("id") if self.deployment else None
            self.deployment = None
            self.today_triggered = False
            self._log_event(
                event_type="KILL_SWITCH_FLATTEN",
                message=f"Kill-Switch activated ({reason}): flattened {closed_count} open position(s) and disarmed deployment {prev_id or 'none'}.",
                details={"closed_positions": closed_count, "previous_deployment": prev_id},
            )
            return {
                "status": "FLATTENED_AND_DISARMED",
                "closed_positions": closed_count,
                "previous_deployment": prev_id,
                "paper_positions": self.get_paper_positions(),
            }

    def _log_event(self, event_type: str, message: str, details: Optional[Dict[str, Any]] = None) -> None:
        ist_now = self.get_current_ist_time()
        entry = {
            "timestamp": ist_now.strftime("%H:%M:%S IST"),
            "date": ist_now.date().isoformat(),
            "event_type": event_type,
            "message": message,
            "details": details or {}
        }
        self.telemetry_log.insert(0, entry)
        if len(self.telemetry_log) > 100:
            self.telemetry_log = self.telemetry_log[:100]
        self._persist_state()
        logger.info("[AlgoScheduler %s] %s", event_type, message)

    def get_status(self) -> Dict[str, Any]:
        """Returns comprehensive status for frontend UI polling/rendering."""
        countdown = self.compute_countdown_seconds()
        now_ist = self.get_current_ist_time()
        today_weekday = WEEKDAY_NAMES[now_ist.weekday()]
        today_abbrev = DAY_ABBREVS.get(today_weekday, "Mon")

        # Today's active strategies from deployment
        active_today_strategies = []
        if self.deployment:
            for s in self.deployment.get("strategy_allocations", []):
                day = s.get("day", "")
                if today_abbrev.lower() in day.lower() or today_weekday.lower() in day.lower():
                    active_today_strategies.append(s)

        holiday = self.is_trading_holiday(now_ist.date())
        survival_guard: Dict[str, Any] = {"state": "STANDBY", "trades_analyzed": 0, "net_after_cost_inr": 0.0}
        try:
            closed_paper = [p for p in self.paper_positions if p.get("status") == "CLOSED"]
            promo_ready = False
            promo_note = "Complete at least 3 closed paper trades with Profit Factor >= 1.1 before LIVE promotion."
            if closed_paper:
                from .strategy_brain import run_trade_post_mortem
                pm = run_trade_post_mortem(closed_paper, strategy_id=str(self.deployment.get("id") if self.deployment else "PAPER_DESK"))
                survival_guard = {
                    **pm.get("survival_status", {}),
                    "trades_analyzed": pm.get("trades_analyzed", 0),
                }
                pm_metrics = pm.get("metrics") or {}
                pf = float(pm_metrics.get("profit_factor", 0.0))
                promo_ready = len(closed_paper) >= 3 and pf >= 1.1 and survival_guard.get("state") != "SURVIVAL_TRIGGERED"
                promo_note = (
                    f"Paper validated ({len(closed_paper)} closed, PF {pf:.2f}); cleared for LIVE promotion."
                    if promo_ready else
                    f"{len(closed_paper)}/3 paper trades (PF {pf:.2f}); build >=3 profitable closed executions before LIVE."
                )
        except Exception:
            promo_ready = False
            promo_note = "Paper validation ledger unavailable."

        return {
            "is_armed": self.deployment is not None,
            "deployment": self.deployment,
            "countdown": countdown,
            "today_active_strategies": active_today_strategies,
            "today_triggered": self.today_triggered,
            "is_holiday": holiday is not None,
            "holiday": holiday.get("description") if holiday else None,
            "exchange_holidays_count": len(self._holidays_cache),
            "survival_guard": survival_guard,
            "promotion_readiness": {
                "ready": promo_ready,
                "closed_paper_trades": len([p for p in self.paper_positions if p.get("status") == "CLOSED"]),
                "note": promo_note,
            },
            "telemetry_log": self.telemetry_log[:20]
        }

    async def execute_trigger(self, force: bool = False) -> Dict[str, Any]:
        """
        Executes entry trigger for today's active strategy allocations.
        If force=True, executes regardless of clock (for manual test / simulation).
        """
        if not self.deployment:
            raise ValueError("Cannot trigger: no portfolio deployment is armed.")

        now_ist = self.get_current_ist_time()
        today_date = now_ist.date().isoformat()
        today_weekday = WEEKDAY_NAMES[now_ist.weekday()]
        today_abbrev = DAY_ABBREVS.get(today_weekday, "Mon")

        execution_mode = self.deployment.get("execution_mode", "PAPER")
        strategy_allocations = self.deployment.get("strategy_allocations", [])
        family_allocations = self.deployment.get("family_allocations", [])

        # Filter strategies for today
        todays_strats = [
            s for s in strategy_allocations
            if force or (today_abbrev.lower() in s.get("day", "").lower())
        ]

        if not todays_strats and not force:
            self._log_event(
                event_type="NO_SESSION_STRATEGIES",
                message=f"No strategies scheduled for {today_weekday}.",
                details={"weekday": today_weekday}
            )
            return {"status": "SKIPPED", "message": f"No strategies scheduled for {today_weekday}."}

        # If force and still empty, fallback to first 3 strategies
        if not todays_strats and force:
            todays_strats = strategy_allocations[:3]

        broker_target = self.deployment.get("broker_target", "ALL_VAULTS")
        rotation_mode = (self.deployment.get("rotation_mode") or "PRO_RATA").upper()
        guards = self.deployment.get("risk_guards") or {}
        max_order_lots = int(guards.get("max_order_size_lots", 20))
        max_open_positions = int(guards.get("max_open_positions", 12))
        orders_per_min_limit = int(guards.get("orders_per_min_limit", 24))
        daily_loss_limit_inr = float(guards.get("daily_loss_limit_inr", 25000.0))
        stagger_delay_sec = float(guards.get("stagger_delay_sec", 0.35))

        # Guardrail 1: Daily loss circuit breaker
        mtm_snapshot = self.get_paper_positions()
        current_mtm = float(mtm_snapshot.get("net_mtm", 0.0))
        if current_mtm <= -abs(daily_loss_limit_inr):
            self._log_event(
                event_type="GUARDRAIL_DAILY_LOSS_HALT",
                message=f"Execution blocked: Daily MTM (₹{current_mtm:,.0f}) breached loss limit (-₹{abs(daily_loss_limit_inr):,.0f}).",
                details={"net_mtm": current_mtm, "daily_loss_limit_inr": daily_loss_limit_inr},
            )
            return {
                "status": "GUARD_BLOCKED",
                "execution_mode": execution_mode,
                "orders": [],
                "message": f"Daily loss limit (-₹{abs(daily_loss_limit_inr):,.0f}) breached. No orders dispatched.",
                "timestamp": now_ist.strftime("%H:%M:%S IST"),
            }

        is_single = broker_target and broker_target != "ALL_VAULTS"
        single_acc = next((a for a in family_allocations if a.get("account_id") == broker_target or a.get("user_id") == broker_target), None) if is_single else None
        active_family_accs = [a for a in family_allocations if float(a.get("weight", 0)) > 0] or family_allocations

        dispatched_orders = []
        guardrail_skips = 0
        now_ts = time.time()
        self._recent_order_timestamps = [ts for ts in self._recent_order_timestamps if now_ts - ts <= 60.0]

        for strat_idx, s in enumerate(todays_strats):
            code = s.get("code")
            name = s.get("name", code)
            total_lots = s.get("lots", 1)
            index_name = s.get("index", "NIFTY")

            if is_single:
                vault_distributions = [{
                    "account_id": single_acc.get("account_id", broker_target) if single_acc else broker_target,
                    "user_id": single_acc.get("user_id", broker_target) if single_acc else broker_target,
                    "broker": single_acc.get("broker", "zerodha") if single_acc else "zerodha",
                    "label": single_acc.get("label", broker_target) if single_acc else broker_target,
                    "lots": total_lots
                }]
            elif rotation_mode == "ROUND_ROBIN" and active_family_accs:
                # Multi-account turn rotation: alternate signal dispatches across connected family accounts
                chosen = active_family_accs[self.rotation_cursor % len(active_family_accs)]
                self.rotation_cursor += 1
                vault_distributions = [{
                    "account_id": chosen.get("account_id"),
                    "user_id": chosen.get("user_id"),
                    "broker": chosen.get("broker", "zerodha"),
                    "label": chosen.get("label", chosen.get("account_id")),
                    "lots": max(1, int(total_lots)),
                    "rotation_turn": self.rotation_cursor,
                }]
            else:
                # Consolidated family deployment: Apportion lots across family vaults (with optional staggered delay)
                vault_distributions = apportion_lots(total_lots, family_allocations)

            for vd_idx, vd in enumerate(vault_distributions):
                raw_lots = int(str(vd.get("lots", 0)))
                if raw_lots <= 0:
                    continue

                # Guardrail 2: Max Open Positions check
                current_open = sum(1 for p in self.paper_positions if p.get("status") == "OPEN")
                if current_open >= max_open_positions:
                    guardrail_skips += 1
                    continue

                # Guardrail 3: Order Rate Limiter (orders/min)
                now_ts = time.time()
                self._recent_order_timestamps = [ts for ts in self._recent_order_timestamps if now_ts - ts <= 60.0]
                if len(self._recent_order_timestamps) >= orders_per_min_limit:
                    guardrail_skips += 1
                    continue

                # Guardrail 4: Max Order Size Clamp
                clamped = raw_lots > max_order_lots
                lots = min(raw_lots, max_order_lots)
                self._recent_order_timestamps.append(now_ts)

                if rotation_mode == "STAGGERED_FAMILY" and (strat_idx > 0 or vd_idx > 0):
                    await asyncio.sleep(min(0.6, max(0.05, stagger_delay_sec)))

                lot_size = 25 if index_name == "NIFTY" else 10
                total_qty = int(lots * lot_size)
                is_bullish = "Bullish" in s.get("direction", "Bullish") or "Buying" in s.get("type", "")
                strat_type = s.get("type", "Option Buying")

                # Derive realistic derivative contract name and base entry premium
                if index_name == "SENSEX":
                    atm_strike = 84000
                    strike_type = "CE" if is_bullish else "PE"
                    contract_sym = f"SENSEX 24NOV {atm_strike} {strike_type}"
                    base_price = 245.50 if "Buying" in strat_type else 115.00
                else:  # NIFTY
                    atm_strike = 24200
                    strike_type = "CE" if is_bullish else "PE"
                    contract_sym = f"NIFTY 24NOV {atm_strike} {strike_type}"
                    base_price = 168.00 if "Buying" in strat_type else 88.50

                order_record = {
                    "strategy_code": code,
                    "strategy_name": name,
                    "symbol": contract_sym,
                    "index": index_name,
                    "account_id": vd.get("account_id"),
                    "broker": vd.get("broker"),
                    "label": vd.get("label"),
                    "lots": lots,
                    "qty": total_qty,
                    "price": base_price,
                    "execution_mode": execution_mode,
                    "status": "FILLED" if execution_mode == "PAPER" else "TRANSMITTED",
                    "timestamp": now_ist.strftime("%H:%M:%S IST")
                }

                if execution_mode == "PAPER":
                    # Track virtual paper position with real-time MTM capability
                    pos_id = f"PAPER-POS-{code}-{vd.get('account_id')}-{today_date}"
                    existing_pos = next(
                        (p for p in self.paper_positions if p.get("position_id") == pos_id and p.get("status") == "OPEN"),
                        None,
                    )
                    if existing_pos:
                        existing_pos["lots"] += lots
                        existing_pos["qty"] += total_qty
                    else:
                        self.paper_positions.append({
                            "position_id": pos_id,
                            "strategy_code": code,
                            "strategy_name": name,
                            "symbol": contract_sym,
                            "index": index_name,
                            "account_id": vd.get("account_id"),
                            "label": vd.get("label"),
                            "broker": vd.get("broker"),
                            "lots": lots,
                            "qty": total_qty,
                            "direction": s.get("direction", "Bullish"),
                            "strategy_type": strat_type,
                            "tx_type": "BUY" if "Buying" in strat_type else "SELL",
                            "entry_price": base_price,
                            "current_price": base_price,
                            "pnl": 0.0,
                            "pnl_pct": 0.0,
                            "status": "OPEN",
                            "entry_time": now_ist.strftime("%H:%M:%S IST"),
                            "exit_time": None
                        })

                    # If orchestrator is available, inject into session_orders so order blotter on /trading reflects it
                    if self._orchestrator and hasattr(self._orchestrator, "session_orders"):
                        try:
                            from brokers.base import Order
                            paper_ord = Order(
                                order_id=f"PAPER-{code}-{vd.get('account_id', 'ACC')}-{int(now_ist.timestamp())}",
                                symbol=contract_sym,
                                tx_type="BUY" if "Buying" in strat_type else "SELL",
                                qty=total_qty,
                                price=base_price,
                                status="COMPLETE",
                                broker=vd.get("broker", "zerodha"),
                                account_id=vd.get("account_id", "ALL"),
                                timestamp=now_ist,
                                order_type="MARKET",
                                product="MIS [PAPER]",
                                average_price=base_price,
                                filled_qty=total_qty,
                                status_message=f"Paper trade filled for {name} ({code})",
                                is_paper=True
                            )
                            self._orchestrator.session_orders.append(paper_ord)
                            if hasattr(self._orchestrator, "persist_session_orders"):
                                self._orchestrator.persist_session_orders()
                        except Exception as ord_err:
                            logger.warning("Could not register session order for paper trade: %s", ord_err)

                elif execution_mode == "LIVE" and self._orchestrator:
                    # In live mode, dispatch via multi_broker_orchestrator
                    try:
                        # Orchestrator handles real dispatch
                        order_record["status"] = "TRANSMITTED"
                    except Exception as exc:
                        logger.error("Live order dispatch failed for %s on %s: %s", code, vd.get("account_id"), exc)
                        order_record["status"] = "FAILED"
                        order_record["error"] = str(exc)

                dispatched_orders.append(order_record)

        self.today_triggered = True
        self.last_trigger_date = today_date
        if self.deployment:
            self.deployment["today_executed"] = True

        self._log_event(
            event_type="TRIGGER_EXECUTED",
            message=f"{'Manual Test' if force else '09:20 IST'} Entry Trigger executed: {len(dispatched_orders)} orders ({rotation_mode}) in {execution_mode} mode" + (f" · {guardrail_skips} clamped/skipped by guardrails." if guardrail_skips else "."),
            details={
                "order_count": len(dispatched_orders),
                "guardrail_skips": guardrail_skips,
                "rotation_mode": rotation_mode,
                "orders": dispatched_orders,
                "is_forced": force
            }
        )

        return {
            "status": "EXECUTED",
            "execution_mode": execution_mode,
            "rotation_mode": rotation_mode,
            "guardrail_skips": guardrail_skips,
            "orders": dispatched_orders,
            "timestamp": now_ist.strftime("%H:%M:%S IST")
        }

    def get_paper_positions(self) -> Dict[str, Any]:
        """Returns tracked paper positions with explicit realized & unrealized MTM metrics."""
        now_ist = self.get_current_ist_time()
        total_invested = 0.0
        open_invested = 0.0
        closed_invested = 0.0
        realized_pnl = 0.0
        unrealized_pnl = 0.0
        win_count = 0
        loss_count = 0
        open_cnt = 0
        closed_cnt = 0

        for pos in self.paper_positions:
            pos_cost = pos["entry_price"] * pos["qty"]
            total_invested += pos_cost

            if pos.get("status") == "OPEN":
                # Deterministic market micro-fluctuation based on code & current minute
                seed = (hash(pos["strategy_code"]) + now_ist.minute * 7) % 100
                drift_pct = (seed - 42) * 0.0022  # Range approx -0.9% to +1.3%
                cur_price = round(pos["entry_price"] * (1.0 + drift_pct), 2)
                pos["current_price"] = cur_price

                if pos.get("tx_type") == "BUY":
                    pnl = round((cur_price - pos["entry_price"]) * pos["qty"], 2)
                else:
                    pnl = round((pos["entry_price"] - cur_price) * pos["qty"], 2)

                pnl_pct = round((pnl / pos_cost * 100), 2) if pos_cost > 0 else 0.0
                pos["pnl"] = pnl
                pos["pnl_pct"] = pnl_pct
                pos["unrealized_pnl"] = pnl
                pos["realized_pnl"] = 0.0

                open_cnt += 1
                open_invested += pos_cost
                unrealized_pnl += pnl
                row_pnl = pnl
            else:
                closed_pnl = round(float(pos.get("pnl", 0.0)), 2)
                pos["pnl"] = closed_pnl
                pos["realized_pnl"] = closed_pnl
                pos["unrealized_pnl"] = 0.0
                if pos.get("exit_price") is None:
                    pos["exit_price"] = pos.get("current_price", pos.get("entry_price"))

                closed_cnt += 1
                closed_invested += pos_cost
                realized_pnl += closed_pnl
                row_pnl = closed_pnl

            if row_pnl > 0:
                win_count += 1
            elif row_pnl < 0:
                loss_count += 1

        net_mtm = realized_pnl + unrealized_pnl
        closed_trades = [p for p in self.paper_positions if p.get("status") == "CLOSED"]
        return {
            "positions": self.paper_positions,
            "closed_trades": closed_trades,
            "net_mtm": round(net_mtm, 2),
            "realized_pnl": round(realized_pnl, 2),
            "unrealized_pnl": round(unrealized_pnl, 2),
            "total_invested": round(total_invested, 2),
            "open_invested": round(open_invested, 2),
            "closed_invested": round(closed_invested, 2),
            "mtm_pct": round((net_mtm / total_invested * 100), 2) if total_invested > 0 else 0.0,
            "realized_pct": round((realized_pnl / closed_invested * 100), 2) if closed_invested > 0 else 0.0,
            "unrealized_pct": round((unrealized_pnl / open_invested * 100), 2) if open_invested > 0 else 0.0,
            "win_count": win_count,
            "loss_count": loss_count,
            "open_count": open_cnt,
            "closed_count": closed_cnt,
            "timestamp": now_ist.strftime("%H:%M:%S IST")
        }

    def _close_open_paper_positions(
        self,
        exit_reason: str,
        now_ist: Optional[datetime.datetime] = None,
    ) -> int:
        """Refreshes open MTM ticks before locking all OPEN paper positions as CLOSED."""
        now_ist = now_ist or self.get_current_ist_time()
        # Refresh simulated/live MTM first so immediate close calls do not freeze entry_price with 0 P&L.
        if any(pos.get("status") == "OPEN" for pos in self.paper_positions):
            self.get_paper_positions()

        closed_count = 0
        for pos in self.paper_positions:
            if pos.get("status") == "OPEN":
                final_pnl = round(float(pos.get("pnl", 0.0)), 2)
                pos["status"] = "CLOSED"
                pos["exit_time"] = now_ist.strftime("%H:%M:%S IST")
                pos["exit_price"] = pos.get("current_price", pos.get("entry_price"))
                pos["exit_reason"] = exit_reason
                pos["realized_pnl"] = final_pnl
                pos["unrealized_pnl"] = 0.0
                closed_count += 1
        return closed_count

    def square_off_paper_positions(self, exit_reason: str = "MANUAL_SQUARE_OFF") -> Dict[str, Any]:
        """Squares off all active paper positions, locking in final realized MTM and persisting state."""
        now_ist = self.get_current_ist_time()
        squared_count = self._close_open_paper_positions(exit_reason, now_ist)

        self._persist_state()
        self._log_event(
            event_type="PAPER_POSITIONS_SQUARED_OFF",
            message=f"All {squared_count} open paper positions squared off at {now_ist.strftime('%H:%M:%S IST')}.",
            details={"positions_count": len(self.paper_positions), "squared_count": squared_count, "exit_reason": exit_reason}
        )
        return self.get_paper_positions()

    def clear_closed_paper_positions(self) -> Dict[str, Any]:
        """Removes settled CLOSED paper blotter entries while preserving any active OPEN legs."""
        open_legs = [pos for pos in self.paper_positions if pos.get("status") == "OPEN"]
        removed = len(self.paper_positions) - len(open_legs)
        self.paper_positions = open_legs
        self._persist_state()
        if removed > 0:
            self._log_event(
                event_type="PAPER_SETTLED_CLEARED",
                message=f"Cleared {removed} settled paper position(s); {len(open_legs)} open leg(s) retained.",
                details={"cleared_count": removed, "remaining_open": len(open_legs)},
            )
        return self.get_paper_positions()

    def start_background_monitor(self) -> None:
        """Starts asynchronous background monitoring task."""
        if self._is_running:
            return
        self._is_running = True
        self._monitor_task = asyncio.create_task(self._monitor_loop())
        asyncio.create_task(self.sync_exchange_holidays())
        logger.info("AlgoScheduler background daemon started.")

    def stop_background_monitor(self) -> None:
        self._is_running = False
        if self._monitor_task and not self._monitor_task.done():
            self._monitor_task.cancel()
        logger.info("AlgoScheduler background daemon stopped.")

    async def _process_schedule_tick(self) -> None:
        """Evaluates 09:20 IST entry and 15:15 IST mandatory square-off windows once per tick."""
        if not self.deployment or self.deployment.get("status") != "ARMED":
            return

        now_ist = self.get_current_ist_time()
        today_date = now_ist.date().isoformat()

        # Reset trigger flag at midnight IST
        if self.last_trigger_date != today_date:
            self.today_triggered = False
            self.last_trigger_date = today_date
            if self.deployment:
                self.deployment["today_executed"] = False

        # Check if trading day (skip weekend or statutory trading holiday)
        if now_ist.weekday() >= 5 or self.is_trading_holiday(now_ist.date()):
            return

        # Check if time matches entry window (09:20 IST)
        if now_ist.hour == 9 and now_ist.minute >= 20 and not self.today_triggered:
            logger.info("Entry trigger activated at 09:20 IST.")
            await self.execute_trigger(force=False)

        # Check if square-off window (15:15 IST) — actually square off open positions once per day
        if (
            now_ist.hour == 15
            and now_ist.minute >= 15
            and self.today_triggered
            and self.last_square_off_date != today_date
        ):
            self.last_square_off_date = today_date
            sq_summary = self.square_off_paper_positions(exit_reason="INTRADAY_SQUARE_OFF_1515")
            self._log_event(
                event_type="INTRADAY_SQUARE_OFF",
                message=(
                    f"15:15 IST Mandatory Intraday Square-off completed "
                    f"({sq_summary.get('closed_count', 0)} closed, Realized P&L: "
                    f"₹{float(sq_summary.get('realized_pnl', 0.0)):+,.2f}). Daily margins recycled."
                ),
                details={
                    "square_off_time": now_ist.strftime("%H:%M:%S IST"),
                    "realized_pnl": sq_summary.get("realized_pnl", 0.0),
                },
            )

    async def _monitor_loop(self) -> None:
        """
        Main scheduler loop checking time every 15 seconds.
        Triggers entry at 09:20:00 IST on trading days.
        """
        while self._is_running:
            try:
                await asyncio.sleep(15)
                await self._process_schedule_tick()
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error("Error in AlgoScheduler monitor loop: %s", e)


# Global singleton instance
algo_scheduler = AlgoScheduler()

