"""Market Hours Utility Engine with Master Manual Override Mode."""
from __future__ import annotations
import datetime

# Master Polling Mode: 'AUTO' (default), 'FORCE_ON', or 'PAUSED'
MASTER_POLLING_MODE: str = "AUTO"

def set_master_polling_mode(mode: str) -> str:
    global MASTER_POLLING_MODE
    mode_upper = mode.upper().strip()
    if mode_upper in ("AUTO", "FORCE_ON", "PAUSED"):
        MASTER_POLLING_MODE = mode_upper
    return MASTER_POLLING_MODE

def get_master_polling_mode() -> str:
    return MASTER_POLLING_MODE

def is_market_open() -> bool:
    """
    Returns True if Indian stock market (NSE/BSE) is currently open for live trading,
    or if the master polling override is set to FORCE_ON. Returns False if set to PAUSED.
    """
    global MASTER_POLLING_MODE

    if MASTER_POLLING_MODE == "FORCE_ON":
        return True
    if MASTER_POLLING_MODE == "PAUSED":
        return False

    # Standard AUTO logic: Current UTC time -> IST (+5h 30m)
    now_utc = datetime.datetime.now(datetime.timezone.utc)
    ist_offset = datetime.timedelta(hours=5, minutes=30)
    now_ist = now_utc + ist_offset

    # Check Weekend (5 = Saturday, 6 = Sunday)
    if now_ist.weekday() in (5, 6):
        return False

    # Check Market Time Range (09:00 AM to 15:30 PM IST)
    market_start = now_ist.replace(hour=9, minute=0, second=0, microsecond=0)
    market_end = now_ist.replace(hour=15, minute=30, second=0, microsecond=0)

    return market_start <= now_ist <= market_end
