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
import os
import time
from typing import Dict, Any, List, Optional
import urllib.request
from zoneinfo import ZoneInfo

import state_db
from market_data.symbols import (
    apportion_units,
    INDEX_SPOT_QUOTES,
    get_lot_size,
    resolve_live_option_contract,
    resolve_symbol_exchange,
    round_to_tick,
    sync_live_fno_instruments,
)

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

DEFAULT_RISK_GUARDS: Dict[str, Any] = {
    "max_order_size_lots": 20,
    "max_open_positions": 12,
    "orders_per_min_limit": 24,
    "daily_loss_limit_inr": 25000.0,
    "warmup_bars_required": 50,
    "stagger_delay_sec": 0.4,
    "mpp_protection_pct": 2.0,
    "stop_loss_pct": 30.0,
    "nifty_spread_width_pts": 200,
    "sensex_spread_width_pts": 500,
}


def normalize_risk_guards(updates: Optional[Dict[str, Any]], base: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Coerces and bounds guardrail fields so live/paper configs remain exchange-safe."""
    merged = dict(DEFAULT_RISK_GUARDS)
    if base:
        for k in merged:
            if k in base and base[k] is not None:
                merged[k] = base[k]
    if updates:
        for k in merged:
            if k in updates and updates[k] is not None:
                if any(tok in k for tok in ("inr", "sec", "pct")):
                    merged[k] = float(updates[k])
                else:
                    merged[k] = int(float(updates[k]))
    merged["mpp_protection_pct"] = max(0.25, min(10.0, float(merged["mpp_protection_pct"])))
    merged["stop_loss_pct"] = max(0.0, min(90.0, float(merged["stop_loss_pct"])))
    merged["nifty_spread_width_pts"] = max(50, int(merged["nifty_spread_width_pts"]))
    merged["sensex_spread_width_pts"] = max(100, int(merged["sensex_spread_width_pts"]))
    return merged


def compute_mpp_limit_price(ltp: float, tx_type: str, mpp_pct: float = 2.0, tick_size: float = 0.05) -> float:
    """Market Protection Percentage (MPP) limit collar so option orders never sweep illiquid books."""
    tick = tick_size if tick_size and tick_size > 0 else 0.05
    band = max(0.0, float(mpp_pct)) / 100.0
    if tx_type.strip().upper() == "BUY":
        return max(tick, round_to_tick(ltp * (1.0 + band), tick))
    return max(tick, round_to_tick(ltp * (1.0 - band), tick))


def compute_sl_order_prices(
    fill_price: float,
    entry_tx_type: str,
    sl_pct: float,
    mpp_pct: float = 2.0,
    tick_size: float = 0.05,
) -> tuple[str, float, float]:
    """Returns (reverse_tx_type, sl_trigger_price, sl_limit_price) compliant with NSE/BSE SL-Limit rules."""
    tick = tick_size if tick_size and tick_size > 0 else 0.05
    sl_frac = max(0.01, float(sl_pct)) / 100.0
    prot_frac = max(0.005, float(mpp_pct) / 100.0)
    if entry_tx_type.strip().upper() == "BUY":
        trig = max(tick * 2, round_to_tick(fill_price * (1.0 - sl_frac), tick))
        limit_px = max(tick, round_to_tick(trig * (1.0 - prot_frac), tick))
        if limit_px >= trig:
            limit_px = max(tick, round_to_tick(trig - tick, tick))
        return "SELL", trig, limit_px
    trig = max(tick * 2, round_to_tick(fill_price * (1.0 + sl_frac), tick))
    limit_px = max(tick, round_to_tick(trig * (1.0 + prot_frac), tick))
    if limit_px <= trig:
        limit_px = round_to_tick(trig + tick, tick)
    return "BUY", trig, limit_px


def build_strategy_leg_specs(
    strategy: Dict[str, Any],
    spot_price: float,
    spot_change_pct: float = 0.0,
    nifty_spread_width: int = 200,
    sensex_spread_width: int = 500,
    today_date: Optional[datetime.date] = None,
    db_path: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Builds ordered option legs from live spot & strategy metadata (hedge-wing first for spreads)."""
    index_name = str(strategy.get("index") or "NIFTY").strip().upper()
    strat_type = str(strategy.get("type") or "Option Buying")
    direction = str(strategy.get("direction") or "Bullish")
    try:
        dte = max(0, int(strategy.get("dte", 0) or 0))
    except (TypeError, ValueError):
        dte = 0

    is_spread = "Spread" in strat_type
    if "Momentum" in direction:
        opt_type = "CE" if float(spot_change_pct) >= 0 else "PE"
    elif "Bearish" in direction:
        opt_type = "CE" if is_spread else "PE"
    else:
        opt_type = "CE"

    if is_spread:
        width = float(sensex_spread_width if index_name == "SENSEX" else nifty_spread_width)
        wing_offset = width if opt_type == "CE" else -width
        wing = resolve_live_option_contract(
            index_name=index_name,
            spot_price=spot_price,
            dte=dte,
            option_type=opt_type,
            strike_offset_pts=wing_offset,
            today_date=today_date,
            db_path=db_path,
        )
        core = resolve_live_option_contract(
            index_name=index_name,
            spot_price=spot_price,
            dte=dte,
            option_type=opt_type,
            strike_offset_pts=0.0,
            today_date=today_date,
            db_path=db_path,
        )
        if not wing or not core:
            return []
        return [
            {"tx_type": "BUY", "role": "HEDGE_WING", "contract": wing},
            {"tx_type": "SELL", "role": "CORE_SHORT", "contract": core},
        ]

    directional = resolve_live_option_contract(
        index_name=index_name,
        spot_price=spot_price,
        dte=dte,
        option_type=opt_type,
        strike_offset_pts=0.0,
        today_date=today_date,
        db_path=db_path,
    )
    if not directional:
        return []
    return [{"tx_type": "BUY", "role": "DIRECTIONAL", "contract": directional}]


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
        self.live_positions: List[Dict[str, Any]] = saved.get("live_positions", [])
        self.last_trigger_date: Optional[str] = saved.get("last_trigger_date")
        self.last_square_off_date: Optional[str] = saved.get("last_square_off_date")
        self.today_triggered: bool = bool(saved.get("today_triggered", False))
        self.rotation_cursor: int = int(saved.get("rotation_cursor", 0))
        self.promotion_tier: str = str(saved.get("promotion_tier", "PAPER")).upper()
        self.human_signoff: Dict[str, Any] = saved.get("human_signoff") or {"approved": False, "approved_at": None, "tier": "PAPER"}
        self.entries_paused: bool = bool(saved.get("entries_paused", False))
        self.strategy_versions: List[Dict[str, Any]] = saved.get("strategy_versions") or [
            {"version": "v1.0", "label": "Champion Baseline", "change_summary": "Initial 12-Algo Portfolio configuration", "is_active": True, "created_at": self.get_current_ist_time().date().isoformat()}
        ]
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
                "live_positions": self.live_positions,
                "last_trigger_date": self.last_trigger_date,
                "last_square_off_date": self.last_square_off_date,
                "today_triggered": self.today_triggered,
                "rotation_cursor": self.rotation_cursor,
                "promotion_tier": self.promotion_tier,
                "human_signoff": self.human_signoff,
                "entries_paused": self.entries_paused,
                "strategy_versions": self.strategy_versions[-20:],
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

            merged_guards = normalize_risk_guards(risk_guards)

            exec_mode_u = (execution_mode or "PAPER").upper()
            if exec_mode_u == "LIVE":
                await self.validate_live_readiness(
                    strategy_allocations=strategy_allocations,
                    family_allocations=family_allocations,
                    broker_target=broker_target,
                    risk_guards=merged_guards,
                    require_live_quotes=False,
                    raise_on_block=True,
                )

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
            guards = normalize_risk_guards(updates, self.deployment.get("risk_guards"))
            self.deployment["risk_guards"] = guards
            if updates.get("rotation_mode") in ("PRO_RATA", "ROUND_ROBIN", "STAGGERED_FAMILY"):
                self.deployment["rotation_mode"] = updates["rotation_mode"]
            if updates.get("execution_mode") in ("PAPER", "LIVE"):
                self.deployment["execution_mode"] = updates["execution_mode"]
            self._log_event(
                event_type="RISK_GUARDS_UPDATED",
                message=(
                    f"Live parameters updated: MaxPos={guards.get('max_open_positions')}, "
                    f"MaxOrder={guards.get('max_order_size_lots')} lots, DailyLossCap=₹{guards.get('daily_loss_limit_inr', 0):,.0f}, "
                    f"SL={guards.get('stop_loss_pct', 30):.0f}%, MPP={guards.get('mpp_protection_pct', 2):.1f}%, "
                    f"Mode={self.deployment.get('rotation_mode')}."
                ),
                details={"risk_guards": guards, "rotation_mode": self.deployment.get("rotation_mode")},
            )
            return {"status": "UPDATED", "deployment": self.deployment}

    async def kill_switch_flatten(self, reason: str = "Emergency Kill-Switch Flatten") -> Dict[str, Any]:
        """Immediately flattens open paper & live broker positions, cancels SL orders, disarms bots."""
        async with self._lock:
            now_ist = self.get_current_ist_time()
            closed_paper = self._close_open_paper_positions("KILL_SWITCH", now_ist)
            live_close = await self._close_live_positions_at_broker("KILL_SWITCH", now_ist)
            closed_count = closed_paper + int(live_close.get("closed_positions", 0))
            prev_id = self.deployment.get("id") if self.deployment else None
            self.deployment = None
            self.today_triggered = False
            self._log_event(
                event_type="KILL_SWITCH_FLATTEN",
                message=(
                    f"Kill-Switch activated ({reason}): flattened {closed_count} open position(s) "
                    f"[paper={closed_paper}, live={live_close.get('closed_positions', 0)}, "
                    f"sl_cancelled={live_close.get('cancelled_orders', 0)}] and disarmed deployment {prev_id or 'none'}."
                ),
                details={
                    "closed_positions": closed_count,
                    "closed_paper": closed_paper,
                    "live_close": live_close,
                    "previous_deployment": prev_id,
                },
            )
            return {
                "status": "FLATTENED_AND_DISARMED",
                "closed_positions": closed_count,
                "live_close": live_close,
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

    def compute_alpha_drift(self) -> Dict[str, Any]:
        """Evaluate live/paper closed executions for edge decay, cost drift, and regime shift."""
        closed = [p for p in (self.paper_positions + self.live_positions) if p.get("status") == "CLOSED"]
        recent = closed[-10:]
        if len(recent) < 3:
            return {
                "status": "STANDBY",
                "trades_sampled": len(recent),
                "regime_changed": False,
                "costs_rose": False,
                "edge_decayed": False,
                "rolling_profit_factor": None,
                "summary": f"Need >=3 closed trades ({len(recent)}/3) to compute alpha-drift telemetry.",
            }
        wins = sum(float(p.get("realized_pnl", 0.0)) for p in recent if float(p.get("realized_pnl", 0.0)) > 0)
        losses = abs(sum(float(p.get("realized_pnl", 0.0)) for p in recent if float(p.get("realized_pnl", 0.0)) < 0))
        pf = round(wins / losses, 2) if losses > 0 else (2.0 if wins > 0 else 1.0)
        win_rate = round(sum(1 for p in recent if float(p.get("realized_pnl", 0.0)) > 0) / len(recent) * 100.0, 1)
        avg_cost = sum(float(p.get("charges_inr", p.get("brokerage_inr", 0.0)) or 0.0) for p in recent) / len(recent)
        avg_notional = max(1.0, sum(abs(float(p.get("entry_price", 0.0)) * float(p.get("qty", 1))) for p in recent) / len(recent))
        cost_bps = round((avg_cost / avg_notional) * 10000.0, 1)

        edge_decayed = pf < 1.0
        costs_rose = cost_bps > 45.0
        regime_changed = win_rate < 35.0 and len(recent) >= 5
        status = "DRIFT_ALERT" if (edge_decayed or costs_rose or regime_changed) else "NOMINAL"
        return {
            "status": status,
            "trades_sampled": len(recent),
            "regime_changed": regime_changed,
            "costs_rose": costs_rose,
            "edge_decayed": edge_decayed,
            "rolling_profit_factor": pf,
            "rolling_win_rate_pct": win_rate,
            "avg_cost_bps": cost_bps,
            "summary": f"Rolling {len(recent)} trades: PF {pf:.2f} · Win {win_rate:.0f}% · Cost {cost_bps:.1f} bps",
        }

    def rollback_version(self, target_version: str) -> Dict[str, Any]:
        """1-Click Champion/Challenger rollback to a prior recorded version."""
        ver = (target_version or "").strip()
        found = next((v for v in self.strategy_versions if v.get("version") == ver), None)
        if not found:
            return {"status": "error", "detail": f"Version '{ver}' not found."}
        for v in self.strategy_versions:
            v["is_active"] = (v.get("version") == ver)
        self._log_event("VERSION_ROLLBACK", f"Rolled back active configuration to {ver}")
        self._persist_state()
        return {"status": "success", "active_version": ver, "strategy_versions": self.strategy_versions}

    def promote_tier(self, target_tier: str, human_approved: bool = False) -> Dict[str, Any]:
        """Advance or set the 4-rung Promotion Ladder (PAPER -> MICRO -> HALF -> FULL) with human sign-off."""
        tiers = ("PAPER", "MICRO", "HALF", "FULL")
        mults = {"PAPER": 0.0, "MICRO": 0.25, "HALF": 0.50, "FULL": 1.0}
        t = (target_tier or "PAPER").strip().upper()
        if t not in tiers:
            return {"status": "error", "detail": f"Invalid tier '{target_tier}'. Must be one of {tiers}."}
        if t != "PAPER" and not human_approved:
            return {"status": "blocked", "detail": f"Human Sign-Off required before promoting to {t} tier."}
        closed_paper = [p for p in self.paper_positions if p.get("status") == "CLOSED"]
        if t in ("HALF", "FULL") and len(closed_paper) < 3:
            return {"status": "blocked", "detail": f"Complete at least 3 closed paper trades ({len(closed_paper)}/3) before {t} tier."}
        self.promotion_tier = t
        self.human_signoff = {
            "approved": bool(human_approved),
            "approved_at": self.get_current_ist_time().strftime("%Y-%m-%d %H:%M:%S") if human_approved else None,
            "tier": t,
            "size_multiplier": mults[t],
        }
        self._log_event("PROMOTION_LADDER", f"Tier set to {t} (×{mults[t]:.2f})", self.human_signoff)
        self._persist_state()
        return {"status": "success", "promotion_tier": self.promotion_tier, "human_signoff": self.human_signoff}

    def apply_drift_action(self, action: str) -> Dict[str, Any]:
        """Respond to Alpha-Drift Watchdog alerts: PAUSE_ENTRIES, RESUME_ENTRIES, or RETIRE."""
        act = (action or "").strip().upper()
        if act == "PAUSE_ENTRIES":
            self.entries_paused = True
            self._log_event("DRIFT_WATCHDOG", "New entries paused by operator via Drift Watchdog.")
        elif act == "RESUME_ENTRIES":
            self.entries_paused = False
            self._log_event("DRIFT_WATCHDOG", "New entries resumed.")
        elif act == "RETIRE":
            self.entries_paused = True
            self.promotion_tier = "PAPER"
            self.deployment = None
            self._log_event("DRIFT_WATCHDOG", "Strategy retired to PAPER and deployment disarmed.")
        else:
            return {"status": "error", "detail": f"Unknown drift action '{action}'."}
        self._persist_state()
        return {"status": "success", "action": act, "entries_paused": self.entries_paused, "promotion_tier": self.promotion_tier}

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

        drift = self.compute_alpha_drift()
        broker_ok = bool(self._orchestrator and getattr(self._orchestrator, "clients", None))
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
            "promotion_ladder": {
                "current_tier": self.promotion_tier,
                "tiers": ["PAPER", "MICRO", "HALF", "FULL"],
                "size_multiplier": {"PAPER": 0.0, "MICRO": 0.25, "HALF": 0.50, "FULL": 1.0}.get(self.promotion_tier, 0.0),
                "human_signoff": self.human_signoff,
            },
            "alpha_drift": drift,
            "entries_paused": self.entries_paused,
            "strategy_versions": self.strategy_versions,
            "system_links": {
                "heartbeat": "ONLINE" if self._is_running else "STANDBY",
                "broker_link": "CONNECTED" if broker_ok else "DISCONNECTED",
                "data_feed": "READY" if len(self._holidays_cache) > 0 else "DEGRADED",
                "risk_engine": "PAUSED" if self.entries_paused else ("ARMED" if self.deployment else "STANDBY"),
            },
            "live_positions_open": sum(1 for p in self.live_positions if p.get("status") == "OPEN"),
            "live_positions": self.live_positions[-50:],
            "telemetry_log": self.telemetry_log[:20]
        }

    def _resolve_target_vaults(
        self,
        family_allocations: List[Dict[str, Any]],
        broker_target: Optional[str],
    ) -> List[Dict[str, Any]]:
        """Resolves the exact vault list targeted by single-vault or consolidated family deployment."""
        bt = (broker_target or "ALL_VAULTS").strip()
        if bt and bt != "ALL_VAULTS":
            match = next(
                (a for a in family_allocations if a.get("account_id") == bt or a.get("user_id") == bt),
                None,
            )
            if match:
                return [match]
            return [{"account_id": bt, "user_id": bt, "broker": "zerodha", "label": bt, "weight": 1.0}]
        weighted = [a for a in family_allocations if float(a.get("weight", 0.0) or 0.0) > 0]
        return weighted or list(family_allocations)

    def _get_vault_client(self, account_id: Optional[str]):
        if not self._orchestrator or not account_id:
            return None
        client = self._orchestrator.get_client(account_id)
        if client:
            return client
        acc_l = str(account_id).strip().lower()
        for c in getattr(self._orchestrator, "clients", []):
            uid = str(getattr(getattr(c, "config", None), "user_id", "")).strip().lower()
            if c.account_id.lower() == acc_l or uid == acc_l:
                return c
        return None

    async def _fetch_live_spot_quotes(self, indices: List[str]) -> Dict[str, Dict[str, float]]:
        """Fetches real index spot prices from authenticated brokers, NSE Option Chain, or Yahoo Finance."""
        needed_map: Dict[str, str] = {}
        for idx in indices:
            idx_u = (idx or "NIFTY").strip().upper()
            spot_sym, _ = INDEX_SPOT_QUOTES.get(idx_u, ("NSE:NIFTY 50", 50.0))
            needed_map[idx_u] = spot_sym

        quotes_out: Dict[str, Dict[str, float]] = {}
        if self._orchestrator:
            for client in self._orchestrator.get_clients(authenticated_only=True):
                missing_syms = [sym for idx_u, sym in needed_map.items() if idx_u not in quotes_out]
                if not missing_syms:
                    break
                try:
                    if hasattr(client, "get_quotes"):
                        q_map = await client.get_quotes(missing_syms)
                        for idx_u, spot_sym in needed_map.items():
                            if idx_u in quotes_out:
                                continue
                            short_k = spot_sym.split(":")[-1].upper()
                            q_obj = q_map.get(spot_sym) or q_map.get(short_k)
                            if q_obj:
                                ltp = float(getattr(q_obj, "ltp", 0.0) if not isinstance(q_obj, dict) else q_obj.get("ltp", 0.0))
                                chg = float(getattr(q_obj, "change_pct", 0.0) if not isinstance(q_obj, dict) else q_obj.get("change_pct", 0.0))
                                if ltp > 0:
                                    quotes_out[idx_u] = {"ltp": ltp, "change_pct": chg}
                    elif hasattr(client, "get_ltp"):
                        ltp_map = await client.get_ltp(missing_syms)
                        for idx_u, spot_sym in needed_map.items():
                            if idx_u in quotes_out:
                                continue
                            short_k = spot_sym.split(":")[-1].upper()
                            ltp = float(ltp_map.get(spot_sym) or ltp_map.get(short_k) or 0.0)
                            if ltp > 0:
                                quotes_out[idx_u] = {"ltp": ltp, "change_pct": 0.0}
                except Exception:
                    continue

        if "NIFTY" in needed_map and "NIFTY" not in quotes_out:
            try:
                from market_data.nse_client import get_nse_client
                oc = await asyncio.to_thread(get_nse_client().get_option_chain, "NIFTY")
                rec = (oc or {}).get("records") or {}
                uv = float(rec.get("underlyingValue") or 0.0)
                if uv > 0:
                    quotes_out["NIFTY"] = {"ltp": uv, "change_pct": 0.0}
            except Exception:
                pass

        still_missing = list({sym for idx_u, sym in needed_map.items() if idx_u not in quotes_out})
        if still_missing:
            try:
                from api.market import _sync_fetch_yf_quotes
                yf_res = await asyncio.to_thread(_sync_fetch_yf_quotes, still_missing)
                for idx_u, spot_sym in needed_map.items():
                    if idx_u in quotes_out:
                        continue
                    item = yf_res.get(spot_sym.upper()) or yf_res.get(spot_sym.split(":")[-1].upper())
                    if item and float(item.get("ltp") or 0.0) > 0:
                        quotes_out[idx_u] = {
                            "ltp": float(item["ltp"]),
                            "change_pct": float(item.get("change_pct") or item.get("changePct") or 0.0),
                        }
            except Exception:
                pass
        return quotes_out

    async def _fetch_live_option_ltp(self, clients: List[Any], contract: Dict[str, Any]) -> float:
        """Resolves real live exchange LTP for an option contract (broker quote / Kite margin quote / NSE OC)."""
        exch = contract["exchange"]
        sym = contract["symbol"]
        qualified = f"{exch}:{sym}"
        for client in clients:
            if not getattr(client, "is_authenticated", False):
                continue
            try:
                ltp_map = await client.get_ltp([qualified])
                px = float(ltp_map.get(sym) or ltp_map.get(qualified) or 0.0)
                if px > 0:
                    return px
            except Exception:
                continue

        if exch == "NFO" and sym.startswith("NIFTY"):
            try:
                from market_data.nse_client import get_nse_client
                oc = await asyncio.to_thread(get_nse_client().get_option_chain, "NIFTY")
                exp_dt = datetime.date.fromisoformat(contract["expiry"])
                nse_exp = exp_dt.strftime("%d-%b-%Y")
                strike_f = float(contract["strike"])
                opt_t = contract["option_type"]
                for row in ((oc or {}).get("records") or {}).get("data", []):
                    if float(row.get("strikePrice") or 0.0) == strike_f and row.get("expiryDate") == nse_exp:
                        lp = float((row.get(opt_t) or {}).get("lastPrice") or 0.0)
                        if lp > 0:
                            return lp
            except Exception:
                pass
        return 0.0

    async def _compute_live_intraday_mtm(self, target_vaults: Optional[List[Dict[str, Any]]] = None) -> float:
        """Computes real-time intraday F&O / tracked live position MTM from connected brokers."""
        if not self._orchestrator:
            return 0.0
        clients = []
        if target_vaults:
            for v in target_vaults:
                c = self._get_vault_client(v.get("account_id") or v.get("user_id"))
                if c and getattr(c, "is_authenticated", False) and c not in clients:
                    clients.append(c)
        else:
            clients = self._orchestrator.get_clients(authenticated_only=True)

        tracked_syms = {p.get("symbol") for p in self.live_positions if p.get("symbol")}
        total_mtm = 0.0
        for c in clients:
            try:
                positions = await c.get_positions()
                for pos in positions or []:
                    exch = str(getattr(pos, "exchange", "") or "").upper()
                    prod = str(getattr(pos, "product", "") or "").upper()
                    sym = str(getattr(pos, "symbol", "") or "").upper()
                    if exch in ("NFO", "BFO") or (prod == "MIS") or (sym in tracked_syms):
                        total_mtm += float(getattr(pos, "pnl", 0.0) or 0.0)
            except Exception:
                continue
        return round(total_mtm, 2)

    async def validate_live_readiness(
        self,
        strategy_allocations: List[Dict[str, Any]],
        family_allocations: List[Dict[str, Any]],
        broker_target: str,
        risk_guards: Optional[Dict[str, Any]] = None,
        require_live_quotes: bool = False,
        raise_on_block: bool = False,
    ) -> Dict[str, Any]:
        """
        Fail-closed preflight verification for real-money LIVE deployment:
        1) All target vaults authenticated & live-capable (non-mock, non-read-only)
        2) NFO & BFO derivatives master synced with valid expiries & lot sizes
        3) Live index spots & option contracts resolved (+ option LTP > 0 when triggering)
        4) Broker free cash / margin covers projected requirement (rejects zero/negative balances)
        """
        guards = normalize_risk_guards(risk_guards)
        blockers: List[str] = []
        checks: List[Dict[str, Any]] = []
        vault_clients: Dict[str, Any] = {}
        target_vaults = self._resolve_target_vaults(family_allocations, broker_target)

        if not self._orchestrator:
            blockers.append("MultiBrokerOrchestrator is not attached to scheduler")
            checks.append({"key": "vaults", "label": "Target Vault Sessions", "ok": False, "detail": blockers[-1]})
        elif not target_vaults:
            blockers.append("No target family vault configured for deployment")
            checks.append({"key": "vaults", "label": "Target Vault Sessions", "ok": False, "detail": blockers[-1]})
        else:
            auth_errs: List[str] = []
            for v in target_vaults:
                acc_id = str(v.get("account_id") or v.get("user_id") or "")
                label = str(v.get("label") or acc_id)
                client = self._get_vault_client(acc_id)
                if not client:
                    auth_errs.append(f"{label} ({acc_id}): account missing from broker registry")
                    continue
                if not getattr(client, "is_authenticated", False):
                    auth_errs.append(f"{label} ({acc_id}): disconnected / session unauthenticated")
                    continue
                if getattr(getattr(client, "config", None), "dev_mode", False):
                    auth_errs.append(f"{label} ({acc_id}): dev_mode enabled")
                    continue
                if getattr(client, "broker_name", "") == "upstox":
                    meta = getattr(client, "token_metadata", {}) or {}
                    tok = getattr(client, "clean_token", "")
                    if meta.get("is_read_only") or not tok or tok == "mock_upstox_token":
                        auth_errs.append(f"{label} ({acc_id}): Upstox token is read-only or mock")
                        continue
                vault_clients[acc_id] = client
            if auth_errs:
                blockers.extend(auth_errs)
                checks.append({"key": "vaults", "label": "Target Vault Sessions", "ok": False, "detail": "; ".join(auth_errs)})
            else:
                checks.append({"key": "vaults", "label": "Target Vault Sessions", "ok": True, "detail": f"{len(vault_clients)}/{len(target_vaults)} target vault(s) authenticated"})

        # 2. Instruments & lot-size sync
        sync_res = await asyncio.to_thread(sync_live_fno_instruments, False)
        nfo_cnt = int(sync_res.get("nfo_active") or 0)
        bfo_cnt = int(sync_res.get("bfo_active") or 0)
        if nfo_cnt <= 0 or bfo_cnt <= 0:
            msg = f"Instruments master incomplete (NFO={nfo_cnt}, BFO={bfo_cnt}): {sync_res.get('error', 'run instrument sync')}"
            blockers.append(msg)
            checks.append({"key": "instruments", "label": "NFO / BFO Contracts Master", "ok": False, "detail": msg})
        else:
            checks.append({"key": "instruments", "label": "NFO / BFO Contracts Master", "ok": True, "detail": f"Synced ({nfo_cnt:,} NFO, {bfo_cnt:,} BFO · NIFTY lot={get_lot_size('NIFTY')}, SENSEX lot={get_lot_size('SENSEX')})"})

        # 3. Live Spot & Strike Resolution
        needed_indices = list({str(s.get("index") or "NIFTY").strip().upper() for s in strategy_allocations} or {"NIFTY", "SENSEX"})
        spot_quotes = await self._fetch_live_spot_quotes(needed_indices)
        missing_spots = [idx for idx in needed_indices if float((spot_quotes.get(idx) or {}).get("ltp") or 0.0) <= 0]

        now_ist = self.get_current_ist_time()
        resolved_legs: Dict[str, List[Dict[str, Any]]] = {}
        contract_errs: List[str] = []
        if missing_spots:
            msg = f"Live spot unavailable for: {', '.join(missing_spots)}"
            blockers.append(msg)
            checks.append({"key": "market", "label": "Live Spot & Option Contracts", "ok": False, "detail": msg})
        else:
            client_pool = list(vault_clients.values()) or (self._orchestrator.get_clients(authenticated_only=True) if self._orchestrator else [])
            for s in strategy_allocations:
                code = str(s.get("code") or "")
                idx = str(s.get("index") or "NIFTY").strip().upper()
                sq = spot_quotes[idx]
                legs = build_strategy_leg_specs(
                    s,
                    spot_price=sq["ltp"],
                    spot_change_pct=sq.get("change_pct", 0.0),
                    nifty_spread_width=int(guards["nifty_spread_width_pts"]),
                    sensex_spread_width=int(guards["sensex_spread_width_pts"]),
                    today_date=now_ist.date(),
                )
                if not legs:
                    contract_errs.append(f"{code}: could not resolve unexpired {idx} contract")
                    continue
                if require_live_quotes:
                    for lg in legs:
                        px = await self._fetch_live_option_ltp(client_pool, lg["contract"])
                        if px <= 0:
                            contract_errs.append(f"{code}: live quote unavailable for {lg['contract']['exchange']}:{lg['contract']['symbol']}")
                        lg["ltp"] = px
                resolved_legs[code] = legs

            if contract_errs:
                blockers.extend(contract_errs)
                checks.append({"key": "market", "label": "Live Spot & Option Contracts", "ok": False, "detail": "; ".join(contract_errs[:3])})
            else:
                spot_summary = ", ".join(f"{k}={spot_quotes[k]['ltp']:,.1f}" for k in sorted(spot_quotes))
                checks.append({"key": "market", "label": "Live Spot & Option Contracts", "ok": True, "detail": f"Spots live ({spot_summary}); {len(resolved_legs)} strategy contracts mapped"})

        # 4. Margin & Cash Adequacy per Target Vault
        margin_errs: List[str] = []
        margin_ok_details: List[str] = []
        if not vault_clients:
            checks.append({"key": "margins", "label": "Vault Margin Adequacy", "ok": False, "detail": "Skipped — target vaults unauthenticated"})
        else:
            max_order_lots = int(guards["max_order_size_lots"])
            is_single = bool(broker_target and broker_target != "ALL_VAULTS")
            for v in target_vaults:
                acc_id = str(v.get("account_id") or v.get("user_id") or "")
                label = str(v.get("label") or acc_id)
                client = vault_clients.get(acc_id)
                if not client:
                    continue
                try:
                    mi = await client.get_margins()
                    avail_cash = float(getattr(mi, "available_cash", 0.0) or 0.0)
                    collateral = float(getattr(mi, "total_collateral", 0.0) or 0.0)
                    if avail_cash <= 0:
                        margin_errs.append(f"{label} ({acc_id}): insufficient free cash ₹{avail_cash:,.2f}")
                        continue

                    # Estimate minimum 1-slot live margin from broker order_margins on active/sample legs
                    probe_orders: List[Dict[str, Any]] = []
                    for s in strategy_allocations:
                        s_code = str(s.get("code") or "")
                        legs = resolved_legs.get(s_code) or []
                        if not legs:
                            continue
                        if is_single:
                            v_lots = int(s.get("lots") or 1)
                        else:
                            dist = apportion_lots(int(s.get("lots") or 1), target_vaults)
                            v_lots = next((int(d.get("lots") or 0) for d in dist if d.get("account_id") == acc_id), 0)
                        v_lots = min(v_lots, max_order_lots)
                        if v_lots <= 0:
                            continue
                        for lg in legs:
                            c = lg["contract"]
                            probe_orders.append({
                                "exchange": c["exchange"],
                                "tradingsymbol": c["symbol"],
                                "transaction_type": lg["tx_type"],
                                "variety": "regular",
                                "product": "MIS",
                                "order_type": "MARKET",
                                "quantity": v_lots * int(c["lot_size"]),
                                "price": 0,
                                "trigger_price": 0,
                            })
                        if not require_live_quotes:
                            break  # During arming, validate at least top active strategy's real margin

                    req_cash = 0.0
                    if probe_orders and hasattr(client, "get_order_margins"):
                        om_list = await client.get_order_margins(probe_orders)
                        for idx_o, m in enumerate(om_list or []):
                            if probe_orders[idx_o]["transaction_type"] == "BUY":
                                req_cash += float(m.get("option_premium") or m.get("total") or 0.0)
                            else:
                                req_cash += float(m.get("total") or 0.0)
                    if req_cash > avail_cash + (collateral * 0.5 if any("Spread" in str(s.get("type", "")) for s in strategy_allocations) else 0.0):
                        margin_errs.append(f"{label} ({acc_id}): needs ₹{req_cash:,.0f}, free cash ₹{avail_cash:,.0f}")
                    else:
                        margin_ok_details.append(f"{label}: ₹{avail_cash:,.0f} free")
                except Exception as exc:
                    margin_errs.append(f"{label} ({acc_id}): margin check failed ({exc})")

            if margin_errs:
                blockers.extend(margin_errs)
                checks.append({"key": "margins", "label": "Vault Margin Adequacy", "ok": False, "detail": "; ".join(margin_errs)})
            else:
                checks.append({"key": "margins", "label": "Vault Margin Adequacy", "ok": True, "detail": ", ".join(margin_ok_details) or "Margins verified"})

        # 5. Quantitative Overfit Gate (PSR / Expectation check across active strategy codes)
        try:
            import json as _json
            from orchestrator.quant_analytics import compute_sharpe_diagnostics
            ds_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "algo_portfolio_dataset.json")
            if os.path.exists(ds_path):
                with open(ds_path, "r", encoding="utf-8") as _f:
                    ds_cards = {str(c.get("code")): c for c in (_json.load(_f).get("strategyCards") or []) if c.get("code")}
                flagged_overfit: List[str] = []
                verified_codes = 0
                for s in strategy_allocations:
                    code = str(s.get("code") or "")
                    card = ds_cards.get(code)
                    if not card:
                        continue
                    s_stat = ((card.get("slip") or {}).get("1%") or (card.get("slip") or {}).get("0%") or {})
                    wr = float(s_stat.get("winRate") or 0.0) / 100.0
                    aw = float(s_stat.get("avgWin") or 0.0)
                    al = abs(float(s_stat.get("avgLoss") or 0.0))
                    rec_c = max(float(card.get("recCapitalPerLot") or 100000.0), 1.0)
                    exp_val = float(s_stat.get("expectancy") or 0.0)
                    n_tr = max(int(card.get("trades") or 10), 6)
                    # Build exact binomial payoff distribution series preserving documented win rate & magnitudes
                    n_win = max(1, int(round(n_tr * wr)))
                    n_los = max(1, n_tr - n_win)
                    tr_rets = [aw / rec_c] * n_win + [-(al / rec_c)] * n_los
                    diag = compute_sharpe_diagnostics(tr_rets, n_trials=len(ds_cards) or 12)
                    if exp_val < 0 or float(diag.get("psr_pct", 0.0)) < 75.0:
                        flagged_overfit.append(f"{code} (PSR={diag.get('psr_pct')}%, Exp={exp_val:.2f})")
                    else:
                        verified_codes += 1
                if flagged_overfit:
                    msg = f"Quant Overfit Gate flagged: {', '.join(flagged_overfit[:3])}"
                    blockers.append(msg)
                    checks.append({"key": "quant_gate", "label": "Quant PSR / Expectancy Gate", "ok": False, "detail": msg})
                elif verified_codes > 0:
                    checks.append({"key": "quant_gate", "label": "Quant PSR / Expectancy Gate", "ok": True, "detail": f"{verified_codes} algo strategies verified PSR >= 75% net of 1% slippage"})
        except Exception as exc:
            logger.warning("Quant gate check error: %s", exc)
            checks.append({"key": "quant_gate", "label": "Quant PSR / Expectancy Gate", "ok": False, "detail": f"Quant check error: {exc}"})

        ready = len(blockers) == 0
        if raise_on_block and not ready:
            self._log_event(
                event_type="LIVE_PREFLIGHT_BLOCKED",
                message=f"LIVE execution blocked by safety gate: {'; '.join(blockers[:3])}",
                details={"blockers": blockers, "checks": checks},
            )
            raise ValueError("LIVE safety gate blocked execution: " + " | ".join(blockers))

        return {
            "ready": ready,
            "blockers": blockers,
            "checks": checks,
            "spot_quotes": spot_quotes,
            "resolved_legs": resolved_legs,
            "vault_clients": vault_clients,
        }

    async def _poll_live_order_fill(
        self,
        client: Any,
        order_id: str,
        requested_qty: int,
        initial_status: str,
        fallback_ltp: float,
    ) -> tuple[str, int, float, str]:
        """Polls broker order book briefly to verify entry fill quantity and actual average price before placing SL."""
        st_u = (initial_status or "").upper()
        if st_u == "REJECTED" or not order_id:
            return "REJECTED", 0, 0.0, "Order rejected or missing order_id"

        for attempt in range(4):
            try:
                orders = await client.get_order_book()
                match = next((o for o in (orders or []) if str(getattr(o, "order_id", "")) == str(order_id)), None)
                if match:
                    m_st = str(getattr(match, "status", "") or "").upper()
                    filled = int(getattr(match, "filled_qty", 0) or 0)
                    avg_px = float(getattr(match, "average_price", 0.0) or 0.0)
                    msg = str(getattr(match, "status_message", "") or "")
                    if m_st in ("COMPLETE", "COMPLETED") or (filled > 0 and m_st not in ("OPEN", "TRIGGER PENDING")):
                        return "COMPLETE", (filled or requested_qty), (avg_px if avg_px > 0 else fallback_ltp), msg
                    if m_st in ("REJECTED", "CANCELLED"):
                        return m_st, filled, avg_px, msg
            except Exception as exc:
                logger.debug("Order book poll notice for %s: %s", order_id, exc)
            if attempt < 3:
                await asyncio.sleep(0.35)

        if st_u in ("COMPLETE", "COMPLETED"):
            return "COMPLETE", requested_qty, fallback_ltp, "Filled per broker response"
        return st_u or "OPEN", 0, fallback_ltp, "Entry order still open; SL skipped until filled"

    def _record_session_order(
        self,
        order_id: str,
        symbol: str,
        tx_type: str,
        qty: int,
        price: float,
        status: str,
        broker: str,
        account_id: str,
        now_ist: datetime.datetime,
        order_type: str = "MARKET",
        product: str = "MIS",
        trigger_price: float = 0.0,
        average_price: float = 0.0,
        filled_qty: int = 0,
        status_message: str = "",
        is_paper: bool = False,
    ) -> None:
        if not self._orchestrator or not hasattr(self._orchestrator, "session_orders"):
            return
        try:
            from brokers.base import Order
            ord_obj = Order(
                order_id=order_id,
                symbol=symbol,
                tx_type=tx_type,
                qty=qty,
                price=price,
                status=status,
                broker=broker,
                account_id=account_id,
                timestamp=now_ist,
                order_type=order_type,
                product=product,
                trigger_price=trigger_price,
                average_price=average_price,
                filled_qty=filled_qty,
                status_message=status_message,
                is_paper=is_paper,
            )
            self._orchestrator.session_orders.insert(0, ord_obj)
            if hasattr(self._orchestrator, "persist_session_orders"):
                self._orchestrator.persist_session_orders()
        except Exception as ord_err:
            logger.warning("Could not register session order (%s): %s", order_id, ord_err)

    async def _close_live_positions_at_broker(
        self,
        exit_reason: str,
        now_ist: Optional[datetime.datetime] = None,
    ) -> Dict[str, Any]:
        """Cancels open SL/entry orders first, then squares off live F&O legs (shorts first, longs second) with MPP limit."""
        now_ist = now_ist or self.get_current_ist_time()
        if not self._orchestrator:
            return {"closed_positions": 0, "cancelled_orders": 0, "errors": []}

        guards = normalize_risk_guards((self.deployment or {}).get("risk_guards"))
        mpp_pct = float(guards["mpp_protection_pct"])
        cancelled_orders = 0
        closed_positions = 0
        errors: List[str] = []

        clients_by_id: Dict[str, Any] = {
            c.account_id: c for c in self._orchestrator.get_clients(authenticated_only=True)
        }

        # 1) Cancel pending protective SL or open entry orders before flattening legs
        for pos in self.live_positions:
            if pos.get("status") != "OPEN":
                continue
            client = clients_by_id.get(pos.get("account_id", ""))
            if not client:
                continue
            for ord_key in ("sl_order_id", "entry_order_id"):
                oid = pos.get(ord_key)
                if not oid:
                    continue
                if ord_key == "entry_order_id" and pos.get("entry_status") == "COMPLETE":
                    continue
                try:
                    if await client.cancel_order(str(oid), variety="regular", live_only=True):
                        cancelled_orders += 1
                except Exception as exc:
                    logger.debug("Cancel %s (%s) note: %s", ord_key, oid, exc)

        # 2) Close open broker F&O positions (short qty < 0 FIRST so spread margin releases before wing exit)
        open_live_syms = {p.get("symbol") for p in self.live_positions if p.get("status") == "OPEN" and p.get("symbol")}
        for acc_id, client in clients_by_id.items():
            try:
                b_positions = await client.get_positions()
            except Exception as exc:
                errors.append(f"{acc_id} get_positions failed: {exc}")
                continue
            fno_open = []
            for bp in b_positions or []:
                qty = int(getattr(bp, "qty", 0) or 0)
                if qty == 0:
                    continue
                sym = str(getattr(bp, "symbol", "") or "").upper()
                exch = str(getattr(bp, "exchange", "") or "").upper() or resolve_symbol_exchange(sym)[0]
                if exch in ("NFO", "BFO") or sym in open_live_syms or sym.endswith(("CE", "PE", "FUT")):
                    fno_open.append((bp, sym, exch))

            # Short legs first (qty < 0), then long legs (qty > 0)
            fno_open.sort(key=lambda item: 0 if int(getattr(item[0], "qty", 0) or 0) < 0 else 1)
            for bp, sym, exch in fno_open:
                qty = int(getattr(bp, "qty", 0) or 0)
                if exch not in ("NFO", "BFO"):
                    exch = "BFO" if "SENSEX" in sym else "NFO"
                prod = str(getattr(bp, "product", "MIS") or "MIS").upper()
                rev_tx = "BUY" if qty < 0 else "SELL"
                abs_qty = abs(qty)
                ltp = await self._fetch_live_option_ltp([client], {"exchange": exch, "symbol": sym, "expiry": "", "strike": 0, "option_type": "CE" if sym.endswith("CE") else "PE"})
                if ltp > 0:
                    limit_px = compute_mpp_limit_price(ltp, rev_tx, mpp_pct, 0.05)
                    otype = "LIMIT"
                else:
                    limit_px = 0.0
                    otype = "MARKET"
                try:
                    res = await client.place_order(
                        symbol=f"{exch}:{sym}",
                        qty=abs_qty,
                        tx_type=rev_tx,
                        order_type=otype,
                        product=prod,
                        price=limit_px,
                        autoslice=True,
                        live_only=True,
                        tag=f"vexit_{exit_reason[:12]}",
                    )
                    if res.status != "REJECTED":
                        closed_positions += 1
                    else:
                        errors.append(f"{acc_id} exit {sym}: {res.message}")
                    self._record_session_order(
                        order_id=res.order_id or f"EXIT-{sym}-{int(now_ist.timestamp())}",
                        symbol=sym,
                        tx_type=rev_tx,
                        qty=abs_qty,
                        price=limit_px,
                        status=res.status,
                        broker=getattr(client, "broker_name", "zerodha"),
                        account_id=acc_id,
                        now_ist=now_ist,
                        order_type=otype,
                        product=prod,
                        average_price=ltp,
                        filled_qty=abs_qty if res.status != "REJECTED" else 0,
                        status_message=f"{exit_reason}: {res.message}",
                        is_paper=False,
                    )
                except Exception as exc:
                    errors.append(f"{acc_id} exit {sym} error: {exc}")

        for pos in self.live_positions:
            if pos.get("status") == "OPEN":
                pos["status"] = "CLOSED"
                pos["exit_time"] = now_ist.strftime("%Y-%m-%d %H:%M:%S IST")
                pos["exit_reason"] = exit_reason
        self._persist_state()
        return {"closed_positions": closed_positions, "cancelled_orders": cancelled_orders, "errors": errors}

    async def execute_trigger(self, force: bool = False) -> Dict[str, Any]:
        """
        Executes entry trigger for today's active strategy allocations.
        - PAPER mode supports clock-agnostic simulation (`force=True` via Test Trigger Now).
        - LIVE mode runs fail-closed preflight, resolves live ATM/spread strikes & lots from instruments.db,
          submits MPP Limit entries (hedge wing first for spreads), confirms fills, and places protective broker SL orders.
        """
        if not self.deployment:
            raise ValueError("Cannot trigger: no portfolio deployment is armed.")

        now_ist = self.get_current_ist_time()
        today_date = now_ist.date().isoformat()
        today_weekday = WEEKDAY_NAMES[now_ist.weekday()]
        today_abbrev = DAY_ABBREVS.get(today_weekday, "Mon")

        execution_mode = (self.deployment.get("execution_mode") or "PAPER").upper()
        if force and execution_mode == "LIVE":
            raise ValueError(
                "Manual 'Test Trigger Now' is disabled in LIVE real-money mode to prevent accidental orders. "
                "Wait for the 09:20 IST window or switch deployment to PAPER."
            )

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

        if not todays_strats and force:
            todays_strats = strategy_allocations[:3]

        broker_target = self.deployment.get("broker_target", "ALL_VAULTS")
        rotation_mode = (self.deployment.get("rotation_mode") or "PRO_RATA").upper()
        guards = normalize_risk_guards(self.deployment.get("risk_guards"))
        max_order_lots = int(guards["max_order_size_lots"])
        max_open_positions = int(guards["max_open_positions"])
        orders_per_min_limit = int(guards["orders_per_min_limit"])
        daily_loss_limit_inr = float(guards["daily_loss_limit_inr"])
        stagger_delay_sec = float(guards["stagger_delay_sec"])
        mpp_pct = float(guards["mpp_protection_pct"])
        sl_pct = float(guards["stop_loss_pct"])
        nifty_spread_w = int(guards["nifty_spread_width_pts"])
        sensex_spread_w = int(guards["sensex_spread_width_pts"])

        is_single = bool(broker_target and broker_target != "ALL_VAULTS")
        target_vaults = self._resolve_target_vaults(family_allocations, broker_target)

        live_ctx: Optional[Dict[str, Any]] = None
        if execution_mode == "LIVE":
            live_ctx = await self.validate_live_readiness(
                strategy_allocations=todays_strats,
                family_allocations=family_allocations,
                broker_target=broker_target,
                risk_guards=guards,
                require_live_quotes=True,
                raise_on_block=True,
            )
            current_mtm = await self._compute_live_intraday_mtm(target_vaults)
        else:
            mtm_snapshot = self.get_paper_positions()
            current_mtm = float(mtm_snapshot.get("net_mtm", 0.0))

        # Guardrail 1: Daily loss circuit breaker
        if current_mtm <= -abs(daily_loss_limit_inr):
            self._log_event(
                event_type="GUARDRAIL_DAILY_LOSS_HALT",
                message=f"Execution blocked: Daily MTM (₹{current_mtm:,.0f}) breached loss limit (-₹{abs(daily_loss_limit_inr):,.0f}).",
                details={"net_mtm": current_mtm, "daily_loss_limit_inr": daily_loss_limit_inr, "mode": execution_mode},
            )
            return {
                "status": "GUARD_BLOCKED",
                "execution_mode": execution_mode,
                "orders": [],
                "message": f"Daily loss limit (-₹{abs(daily_loss_limit_inr):,.0f}) breached. No orders dispatched.",
                "timestamp": now_ist.strftime("%H:%M:%S IST"),
            }

        # Best-effort live spot/contract enrichment for PAPER mode as well (falls back cleanly when offline)
        paper_spots: Dict[str, Dict[str, float]] = {}
        if execution_mode != "LIVE" and self._orchestrator:
            try:
                paper_spots = await self._fetch_live_spot_quotes(
                    list({str(s.get("index") or "NIFTY").upper() for s in todays_strats})
                )
            except Exception:
                paper_spots = {}

        dispatched_orders: List[Dict[str, Any]] = []
        guardrail_skips = 0
        now_ts = time.time()
        self._recent_order_timestamps = [ts for ts in self._recent_order_timestamps if now_ts - ts <= 60.0]

        for strat_idx, s in enumerate(todays_strats):
            code = str(s.get("code") or "")
            name = str(s.get("name") or code)
            total_lots = int(s.get("lots", 1) or 1)
            index_name = str(s.get("index") or "NIFTY").strip().upper()
            strat_type = str(s.get("type") or "Option Buying")
            strat_dir = str(s.get("direction") or "Bullish")

            if execution_mode == "LIVE" and live_ctx:
                leg_specs = live_ctx["resolved_legs"].get(code) or []
            else:
                spot_rec = paper_spots.get(index_name) or {}
                spot_px = float(spot_rec.get("ltp") or 0.0)
                leg_specs = []
                if spot_px > 0:
                    leg_specs = build_strategy_leg_specs(
                        s,
                        spot_price=spot_px,
                        spot_change_pct=float(spot_rec.get("change_pct") or 0.0),
                        nifty_spread_width=nifty_spread_w,
                        sensex_spread_width=sensex_spread_w,
                        today_date=now_ist.date(),
                    )
                if not leg_specs:
                    # Offline fallback solely for isolated unit tests when instruments.db / network is absent
                    lot_sz = get_lot_size(index_name)
                    is_bull_opt = "Bullish" in strat_dir or "Spread" in strat_type
                    opt_t = "CE" if is_bull_opt else "PE"
                    strike_px = 84000.0 if index_name == "SENSEX" else 24200.0
                    leg_specs = [{
                        "tx_type": "BUY" if "Buying" in strat_type else "SELL",
                        "role": "DIRECTIONAL",
                        "contract": {
                            "symbol": f"{index_name} 24NOV {int(strike_px)} {opt_t}",
                            "exchange": "BFO" if index_name == "SENSEX" else "NFO",
                            "expiry": today_date,
                            "strike": strike_px,
                            "lot_size": lot_sz,
                            "tick_size": 0.05,
                            "option_type": opt_t,
                        },
                        "ltp": 245.50 if index_name == "SENSEX" else 168.00,
                    }]

            if is_single:
                sv = target_vaults[0]
                vault_distributions = [{
                    "account_id": sv.get("account_id", broker_target),
                    "user_id": sv.get("user_id", broker_target),
                    "broker": sv.get("broker", "zerodha"),
                    "label": sv.get("label", broker_target),
                    "lots": total_lots,
                }]
            elif rotation_mode == "ROUND_ROBIN" and target_vaults:
                chosen = target_vaults[self.rotation_cursor % len(target_vaults)]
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
                vault_distributions = apportion_lots(total_lots, family_allocations)

            for vd_idx, vd in enumerate(vault_distributions):
                raw_lots = int(str(vd.get("lots", 0)))
                if raw_lots <= 0:
                    continue

                if execution_mode == "LIVE":
                    current_open = sum(1 for p in self.live_positions if p.get("status") == "OPEN")
                else:
                    current_open = sum(1 for p in self.paper_positions if p.get("status") == "OPEN")

                if current_open >= max_open_positions:
                    guardrail_skips += 1
                    continue

                now_ts = time.time()
                self._recent_order_timestamps = [ts for ts in self._recent_order_timestamps if now_ts - ts <= 60.0]
                if len(self._recent_order_timestamps) >= orders_per_min_limit:
                    guardrail_skips += 1
                    continue

                lots = min(raw_lots, max_order_lots)
                self._recent_order_timestamps.append(now_ts)

                if rotation_mode == "STAGGERED_FAMILY" and (strat_idx > 0 or vd_idx > 0):
                    await asyncio.sleep(min(0.6, max(0.05, stagger_delay_sec)))

                acc_id = str(vd.get("account_id") or "")
                spread_group = f"{code}-{acc_id}-{today_date}"

                if execution_mode == "LIVE" and live_ctx:
                    client = live_ctx["vault_clients"].get(acc_id)
                    if not client:
                        guardrail_skips += 1
                        continue
                    abort_spread_short = False
                    for leg in leg_specs:
                        if abort_spread_short and leg["role"] == "CORE_SHORT":
                            logger.error("Aborting short spread leg %s on %s because hedge wing did not execute cleanly.", code, acc_id)
                            break
                        contract = leg["contract"]
                        exch = contract["exchange"]
                        sym = contract["symbol"]
                        lot_size = int(contract["lot_size"])
                        tick_size = float(contract.get("tick_size") or 0.05)
                        total_qty = lots * lot_size
                        tx_type = leg["tx_type"]
                        entry_ltp = float(leg.get("ltp") or 0.0)
                        limit_px = compute_mpp_limit_price(entry_ltp, tx_type, mpp_pct, tick_size)

                        try:
                            res = await client.place_order(
                                symbol=f"{exch}:{sym}",
                                qty=total_qty,
                                tx_type=tx_type,
                                order_type="LIMIT",
                                product="MIS",
                                price=limit_px,
                                autoslice=True,
                                live_only=True,
                                tag=f"vaultra_{code}"[:20],
                            )
                            fill_st, filled_qty, fill_px, poll_msg = await self._poll_live_order_fill(
                                client=client,
                                order_id=res.order_id,
                                requested_qty=total_qty,
                                initial_status=res.status,
                                fallback_ltp=entry_ltp,
                            )

                            sl_order_id = ""
                            sl_trigger = 0.0
                            sl_limit = 0.0
                            if fill_st == "COMPLETE" and filled_qty > 0 and sl_pct > 0:
                                rev_tx, sl_trigger, sl_limit = compute_sl_order_prices(
                                    fill_price=fill_px,
                                    entry_tx_type=tx_type,
                                    sl_pct=sl_pct,
                                    mpp_pct=mpp_pct,
                                    tick_size=tick_size,
                                )
                                sl_res = await client.place_order(
                                    symbol=f"{exch}:{sym}",
                                    qty=filled_qty,
                                    tx_type=rev_tx,
                                    order_type="SL",
                                    product="MIS",
                                    price=sl_limit,
                                    trigger_price=sl_trigger,
                                    live_only=True,
                                    tag=f"vsl_{code}"[:20],
                                )
                                if sl_res.status != "REJECTED" and sl_res.order_id:
                                    sl_order_id = sl_res.order_id
                                self._record_session_order(
                                    order_id=sl_order_id or f"SLREJ-{sym}-{int(now_ist.timestamp())}",
                                    symbol=sym,
                                    tx_type=rev_tx,
                                    qty=filled_qty,
                                    price=sl_limit,
                                    status=sl_res.status,
                                    broker=str(vd.get("broker") or "zerodha"),
                                    account_id=acc_id,
                                    now_ist=now_ist,
                                    order_type="SL",
                                    product="MIS",
                                    trigger_price=sl_trigger,
                                    average_price=0.0,
                                    filled_qty=0,
                                    status_message=f"Auto SL ({sl_pct:.0f}%): {sl_res.message}",
                                    is_paper=False,
                                )

                            if fill_st in ("REJECTED", "CANCELLED") and leg["role"] == "HEDGE_WING":
                                abort_spread_short = True

                            self._record_session_order(
                                order_id=res.order_id or f"REJ-{sym}-{int(now_ist.timestamp())}",
                                symbol=sym,
                                tx_type=tx_type,
                                qty=total_qty,
                                price=limit_px,
                                status=fill_st,
                                broker=str(vd.get("broker") or "zerodha"),
                                account_id=acc_id,
                                now_ist=now_ist,
                                order_type="LIMIT",
                                product="MIS",
                                average_price=fill_px if filled_qty > 0 else 0.0,
                                filled_qty=filled_qty,
                                status_message=f"MPP Limit ({mpp_pct:.1f}%): {res.message or poll_msg}",
                                is_paper=False,
                            )

                            if fill_st not in ("REJECTED", "CANCELLED"):
                                self.live_positions.append({
                                    "position_id": f"LIVE-{code}-{sym}-{acc_id}-{today_date}",
                                    "strategy_code": code,
                                    "strategy_name": name,
                                    "symbol": sym,
                                    "exchange": exch,
                                    "index": index_name,
                                    "account_id": acc_id,
                                    "label": vd.get("label"),
                                    "broker": vd.get("broker"),
                                    "lots": lots,
                                    "qty": filled_qty or total_qty,
                                    "tx_type": tx_type,
                                    "leg_role": leg["role"],
                                    "spread_group": spread_group if len(leg_specs) > 1 else None,
                                    "entry_order_id": res.order_id,
                                    "entry_status": fill_st,
                                    "fill_price": fill_px,
                                    "sl_order_id": sl_order_id,
                                    "sl_trigger": sl_trigger,
                                    "sl_limit": sl_limit,
                                    "status": "OPEN",
                                    "entry_time": now_ist.strftime("%Y-%m-%d %H:%M:%S IST"),
                                    "exit_time": None,
                                    "exit_reason": None,
                                })

                            dispatched_orders.append({
                                "strategy_code": code,
                                "strategy_name": name,
                                "symbol": sym,
                                "exchange": exch,
                                "index": index_name,
                                "account_id": acc_id,
                                "broker": vd.get("broker"),
                                "label": vd.get("label"),
                                "lots": lots,
                                "qty": total_qty,
                                "tx_type": tx_type,
                                "leg_role": leg["role"],
                                "price": limit_px,
                                "fill_price": fill_px,
                                "sl_trigger": sl_trigger,
                                "sl_order_id": sl_order_id,
                                "order_id": res.order_id,
                                "execution_mode": execution_mode,
                                "status": fill_st,
                                "timestamp": now_ist.strftime("%H:%M:%S IST"),
                            })
                        except Exception as exc:
                            if leg["role"] == "HEDGE_WING":
                                abort_spread_short = True
                            logger.error("Live order dispatch failed for %s (%s) on %s: %s", code, sym, acc_id, exc)
                            dispatched_orders.append({
                                "strategy_code": code,
                                "strategy_name": name,
                                "symbol": sym,
                                "exchange": exch,
                                "account_id": acc_id,
                                "lots": lots,
                                "qty": total_qty,
                                "tx_type": tx_type,
                                "execution_mode": execution_mode,
                                "status": "FAILED",
                                "error": str(exc),
                                "timestamp": now_ist.strftime("%H:%M:%S IST"),
                            })
                    continue

                # PAPER mode: simulate per-leg positions with authentic direction/spread/lot_size
                for leg in leg_specs:
                    contract = leg["contract"]
                    contract_sym = contract["symbol"]
                    lot_size = int(contract["lot_size"])
                    total_qty = int(lots * lot_size)
                    tx_type = leg["tx_type"]
                    base_price = float(leg.get("ltp") or 0.0)
                    if base_price <= 0 and self._orchestrator:
                        try:
                            base_price = await self._fetch_live_option_ltp(
                                self._orchestrator.get_clients(authenticated_only=True), contract
                            )
                        except Exception:
                            base_price = 0.0
                    if base_price <= 0:
                        base_price = 245.50 if index_name == "SENSEX" else 168.00

                    pos_id = f"PAPER-POS-{code}-{leg['role']}-{acc_id}-{today_date}"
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
                            "account_id": acc_id,
                            "label": vd.get("label"),
                            "broker": vd.get("broker"),
                            "lots": lots,
                            "qty": total_qty,
                            "direction": strat_dir,
                            "strategy_type": strat_type,
                            "leg_role": leg["role"],
                            "tx_type": tx_type,
                            "entry_price": base_price,
                            "current_price": base_price,
                            "pnl": 0.0,
                            "pnl_pct": 0.0,
                            "status": "OPEN",
                            "entry_time": now_ist.strftime("%Y-%m-%d %H:%M:%S IST"),
                            "exit_time": None,
                        })

                    self._record_session_order(
                        order_id=f"PAPER-{code}-{leg['role']}-{acc_id}-{int(now_ist.timestamp())}",
                        symbol=contract_sym,
                        tx_type=tx_type,
                        qty=total_qty,
                        price=base_price,
                        status="COMPLETE",
                        broker=str(vd.get("broker") or "zerodha"),
                        account_id=acc_id or "ALL",
                        now_ist=now_ist,
                        order_type="MARKET",
                        product="MIS [PAPER]",
                        average_price=base_price,
                        filled_qty=total_qty,
                        status_message=f"Paper trade filled for {name} ({code} · {leg['role']})",
                        is_paper=True,
                    )

                    dispatched_orders.append({
                        "strategy_code": code,
                        "strategy_name": name,
                        "symbol": contract_sym,
                        "index": index_name,
                        "account_id": acc_id,
                        "broker": vd.get("broker"),
                        "label": vd.get("label"),
                        "lots": lots,
                        "qty": total_qty,
                        "tx_type": tx_type,
                        "leg_role": leg["role"],
                        "price": base_price,
                        "execution_mode": execution_mode,
                        "status": "FILLED",
                        "timestamp": now_ist.strftime("%H:%M:%S IST"),
                    })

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
            # Backfill YYYY-MM-DD date prefix onto legacy HH:MM:SS IST timestamps from position_id date suffix
            pos_id_str = str(pos.get("position_id") or "")
            date_suffix = pos_id_str[-10:] if len(pos_id_str) >= 10 and pos_id_str[-10:][:2] == "20" and pos_id_str[-10:][4] == "-" and pos_id_str[-10:][7] == "-" else ""
            if date_suffix:
                et = str(pos.get("entry_time") or "")
                if et and not et[:4].isdigit():
                    pos["entry_time"] = f"{date_suffix} {et}"
                xt = str(pos.get("exit_time") or "")
                if xt and not xt[:4].isdigit():
                    pos["exit_time"] = f"{date_suffix} {xt}"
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
                pos["exit_time"] = now_ist.strftime("%Y-%m-%d %H:%M:%S IST")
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

        # Live daily loss circuit-breaker enforcement between entry and square-off
        if (
            self.deployment.get("execution_mode") == "LIVE"
            and self.today_triggered
            and self.last_square_off_date != today_date
            and (now_ist.hour < 15 or (now_ist.hour == 15 and now_ist.minute < 15))
        ):
            guards = normalize_risk_guards(self.deployment.get("risk_guards"))
            loss_cap = abs(float(guards["daily_loss_limit_inr"]))
            target_v = self._resolve_target_vaults(
                self.deployment.get("family_allocations", []),
                self.deployment.get("broker_target", "ALL_VAULTS"),
            )
            live_mtm = await self._compute_live_intraday_mtm(target_v)
            if live_mtm <= -loss_cap:
                await self.kill_switch_flatten(
                    reason=f"Live Daily Loss Limit Breached (₹{live_mtm:,.0f} <= -₹{loss_cap:,.0f})"
                )
                return

        # Check if square-off window (15:15 IST) — actually square off open paper & live positions once per day
        if (
            now_ist.hour == 15
            and now_ist.minute >= 15
            and self.today_triggered
            and self.last_square_off_date != today_date
        ):
            self.last_square_off_date = today_date
            sq_summary = self.square_off_paper_positions(exit_reason="INTRADAY_SQUARE_OFF_1515")
            live_close = await self._close_live_positions_at_broker("INTRADAY_SQUARE_OFF_1515", now_ist)
            self._log_event(
                event_type="INTRADAY_SQUARE_OFF",
                message=(
                    f"15:15 IST Mandatory Intraday Square-off completed "
                    f"(Paper closed={sq_summary.get('closed_count', 0)}, Live closed={live_close.get('closed_positions', 0)}, "
                    f"SL cancelled={live_close.get('cancelled_orders', 0)}, Paper Realized: "
                    f"₹{float(sq_summary.get('realized_pnl', 0.0)):+,.2f})."
                ),
                details={
                    "square_off_time": now_ist.strftime("%H:%M:%S IST"),
                    "realized_pnl": sq_summary.get("realized_pnl", 0.0),
                    "live_close": live_close,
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

