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

    # Check Weekend (5 = Saturday, 6 = Sunday)
    if now_ist.weekday() in (5, 6):
        return False

    # Check Market Time Range (09:00 AM to 15:30 PM IST)
    market_start = now_ist.replace(hour=9, minute=0, second=0, microsecond=0)
    market_end = now_ist.replace(hour=15, minute=30, second=0, microsecond=0)

    return market_start <= now_ist <= market_end
