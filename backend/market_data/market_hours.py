"""Market Hours Utility Engine with Master Manual Override Mode & FSM State Machine."""
from __future__ import annotations
import datetime
import asyncio
from enum import Enum
from zoneinfo import ZoneInfo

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
    global MASTER_POLLING_MODE

    if MASTER_POLLING_MODE == PollingModeState.FORCE_ON:
        return True
    if MASTER_POLLING_MODE == PollingModeState.PAUSED:
        return False

    now_ist = datetime.datetime.now(ZoneInfo("Asia/Kolkata"))

    # Check Weekend (5 = Saturday, 6 = Sunday) or NSE statutory holiday
    if now_ist.weekday() in (5, 6):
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
