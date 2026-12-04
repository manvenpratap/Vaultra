"""Market Hours, Indian Exchange Calendar (XBOM/XNSE) & T+1 Settlement Utility Engine."""
from __future__ import annotations

import asyncio
import datetime
import functools
from enum import Enum
from typing import Optional
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
TRADING_DAYS_PER_YEAR = 252.0
NSE_SESSION_MINUTES = 375.0  # 09:15 to 15:30 IST


@functools.lru_cache(maxsize=1)
def get_indian_exchange_calendar():
    """Cached exchange_calendars instance for Indian equities/derivatives (XBOM)."""
    try:
        import exchange_calendars as xcals
        return xcals.get_calendar("XBOM")
    except Exception:
        return None


def is_trading_session(date_val: datetime.date | str) -> bool:
    """Return True if given date is a valid Indian exchange session (offline calendar + weekday)."""
    d = datetime.date.fromisoformat(date_val) if isinstance(date_val, str) else date_val
    cal = get_indian_exchange_calendar()
    if cal is not None:
        try:
            return bool(cal.is_session(d.isoformat()))
        except Exception:
            pass
    return d.weekday() < 5


def count_trading_sessions(start_date: datetime.date | str, end_date: datetime.date | str) -> int:
    """Count exact Indian exchange trading sessions in [start_date, end_date] inclusive."""
    d0 = datetime.date.fromisoformat(start_date) if isinstance(start_date, str) else start_date
    d1 = datetime.date.fromisoformat(end_date) if isinstance(end_date, str) else end_date
    if d1 < d0:
        return 0
    cal = get_indian_exchange_calendar()
    if cal is not None:
        try:
            return int(len(cal.sessions_in_range(d0.isoformat(), d1.isoformat())))
        except Exception:
            pass
    cur, cnt = d0, 0
    while cur <= d1:
        if cur.weekday() < 5:
            cnt += 1
        cur += datetime.timedelta(days=1)
    return cnt


def trading_years_to_expiry(
    expiry_date: datetime.date | str,
    now_dt: Optional[datetime.datetime | datetime.date] = None,
) -> float:
    """
    Compute exact NSE trading-session fraction of a 252-day year remaining until 15:30 IST expiry.
    Prevents weekend/holiday theta distortion from calendar day / 365 formulas.
    """
    exp_dt = datetime.date.fromisoformat(expiry_date) if isinstance(expiry_date, str) else expiry_date
    if now_dt is None:
        now_ist = datetime.datetime.now(IST)
    elif isinstance(now_dt, datetime.datetime):
        now_ist = now_dt.astimezone(IST) if now_dt.tzinfo else now_dt.replace(tzinfo=IST)
    else:
        now_ist = datetime.datetime.combine(now_dt, datetime.time(9, 15), tzinfo=IST)
    today = now_ist.date()
    if exp_dt < today:
        return 1e-6

    future_sessions = count_trading_sessions(today + datetime.timedelta(days=1), exp_dt)
    today_mins_left = 0.0
    if is_trading_session(today):
        close_dt = now_ist.replace(hour=15, minute=30, second=0, microsecond=0)
        open_dt = now_ist.replace(hour=9, minute=15, second=0, microsecond=0)
        if now_ist <= open_dt:
            today_mins_left = NSE_SESSION_MINUTES
        elif now_ist < close_dt:
            today_mins_left = (close_dt - now_ist).total_seconds() / 60.0

    # Include expiry-day close if expiry == today and already past close
    if exp_dt == today and today_mins_left <= 0.0:
        return 1e-6

    eff_sessions = float(future_sessions) + (today_mins_left / NSE_SESSION_MINUTES)
    return max(1e-6, eff_sessions / TRADING_DAYS_PER_YEAR)


def next_settlement_date(trade_date: datetime.date | str, t_plus: int = 1) -> datetime.date:
    """Compute exact NSE/BSE T+1 (or T+N) equity settlement date skipping exchange holidays."""
    d = datetime.date.fromisoformat(trade_date) if isinstance(trade_date, str) else trade_date
    cal = get_indian_exchange_calendar()
    remaining = max(0, int(t_plus))
    cur = d
    while remaining > 0:
        cur += datetime.timedelta(days=1)
        if cal is not None:
            try:
                if cal.is_session(cur.isoformat()):
                    remaining -= 1
                continue
            except Exception:
                pass
        if cur.weekday() < 5:
            remaining -= 1
    return cur


class PollingModeState(str, Enum):
    AUTO = "AUTO"
    FORCE_ON = "FORCE_ON"
    PAUSED = "PAUSED"

# Master Polling Mode: 'AUTO' (default), 'FORCE_ON', or 'PAUSED'
MASTER_POLLING_MODE: PollingModeState = PollingModeState.AUTO
_MODE_CHANGE_EVENT: asyncio.Event | None = None

def get_mode_change_event() -> asyncio.Event:
    global _MODE_CHANGE_EVENT
    if _MODE_CHANGE_EVENT is None:
        _MODE_CHANGE_EVENT = asyncio.Event()
    return _MODE_CHANGE_EVENT

def set_master_polling_mode(mode: str) -> str:
    global MASTER_POLLING_MODE
    mode_upper = mode.upper().strip()
    if mode_upper in (PollingModeState.AUTO.value, PollingModeState.FORCE_ON.value, PollingModeState.PAUSED.value):
        MASTER_POLLING_MODE = PollingModeState(mode_upper)
        ev = get_mode_change_event()
        ev.set()
    return MASTER_POLLING_MODE.value

def get_master_polling_mode() -> str:
    return MASTER_POLLING_MODE.value

def is_market_open() -> bool:
    """
    Returns True if Indian stock market (NSE/BSE) is currently open for live trading,
    or if the master polling override is set to FORCE_ON. Returns False if set to PAUSED.
    """
    if MASTER_POLLING_MODE == PollingModeState.FORCE_ON:
        return True
    if MASTER_POLLING_MODE == PollingModeState.PAUSED:
        return False

    now_ist = datetime.datetime.now(IST)

    # Check Weekend / Exchange Calendar offline first, then live NSE holiday feed
    if now_ist.weekday() in (5, 6) or not is_trading_session(now_ist.date()):
        return False
    try:
        from market_data.nse_client import get_nse_client
        holidays = get_nse_client().get_trading_holidays()
        if now_ist.strftime("%Y-%m-%d") in holidays:
            return False
    except Exception:
        pass

    # Check Market Time Range (09:00 AM to 15:30 PM IST)
    market_start = now_ist.replace(hour=9, minute=0, second=0, microsecond=0)
    market_end = now_ist.replace(hour=15, minute=30, second=0, microsecond=0)

    return market_start <= now_ist <= market_end


def is_amo_window(segment: str = "EQUITY", now_ist: datetime.datetime | None = None) -> bool:
    """
    Returns True if current time is within Indian exchange AMO (After Market Order) window.
    Equity AMO (NSE/BSE):
      - Weekdays: 15:45 PM to 08:57 AM next morning
      - Weekends (Saturday & Sunday): 24 hours
    F&O AMO (NSE/BSE Derivatives):
      - Weekdays: 15:45 PM to 09:10 AM next morning
      - Weekends: 24 hours
    """
    if now_ist is None:
        now_ist = datetime.datetime.now(ZoneInfo("Asia/Kolkata"))

    # Weekends (Saturday=5, Sunday=6) are fully open for AMO
    if now_ist.weekday() in (5, 6):
        return True

    seg = (segment or "EQUITY").upper()
    cutoff_h, cutoff_m = (9, 10) if seg in ("FO", "NFO", "BFO", "DERIVATIVES") else (8, 57)
    cutoff = datetime.time(cutoff_h, cutoff_m)
    open_time = datetime.time(15, 45)
    t = now_ist.time()

    return t >= open_time or t < cutoff


def get_amo_window_status(segment: str = "EQUITY") -> dict:
    """
    Returns structured AMO status, timings, and explanatory metadata for exchange and broker routing.
    """
    now_ist = datetime.datetime.now(ZoneInfo("Asia/Kolkata"))
    is_open = is_amo_window(segment, now_ist=now_ist)
    is_weekend = now_ist.weekday() in (5, 6)

    seg_upper = (segment or "EQUITY").upper()
    is_fo = seg_upper in ("FO", "NFO", "BFO", "DERIVATIVES")
    close_time_str = "09:10 AM" if is_fo else "08:57 AM"

    if is_weekend:
        timing_desc = f"Weekend 24h Window (Executes Monday at {close_time_str} IST)"
        status_text = "Weekend AMO Active"
    elif is_open:
        timing_desc = f"Overnight Window (15:45 - {close_time_str} IST)"
        status_text = "AMO Window Active"
    else:
        timing_desc = f"Live Market Active (AMO opens at 15:45 IST, closes {close_time_str} IST)"
        status_text = "Live Market Hours"

    return {
        "is_amo_open": is_open,
        "is_weekend": is_weekend,
        "current_ist_time": now_ist.strftime("%H:%M:%S IST"),
        "current_ist_date": now_ist.strftime("%Y-%m-%d"),
        "status_text": status_text,
        "timing_description": timing_desc,
        "segment": seg_upper,
        "window_start": "15:45 IST",
        "window_end": f"{close_time_str} IST"
    }
