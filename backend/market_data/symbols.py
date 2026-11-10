"""Centralized symbol mapping and normalization registry for Indian markets and Yahoo Finance."""
from __future__ import annotations
from typing import Dict, Set

SYMBOL_MAP: Dict[str, str] = {
    "NIFTY 50": "^NSEI",
    "NIFTY50": "^NSEI",
    "NIFTY": "^NSEI",
    "BANKNIFTY": "^NSEBANK",
    "NIFTY BANK": "^NSEBANK",
    "FINNIFTY": "NIFTY_FIN_SERVICE.NS",
    "MIDCPNIFTY": "NIFTY_MID_SELECT.NS",
    "SENSEX": "^BSESN",
    "BSE:SENSEX": "^BSESN",
    "NSE": "NSE.BO",
    "BSE:NSE": "NSE.BO",
    "NSE:NSE": "NSE.BO",
    "NSDL": "NSDL.BO",
    "BSE:NSDL": "NSDL.BO",
    "NSE:NSDL": "NSDL.BO",
    "RELIANCE": "RELIANCE.NS",
    "TCS": "TCS.NS",
    "HDFCBANK": "HDFCBANK.NS",
    "INFY": "INFY.NS",
    "TATAMOTORS": "TMPV.NS",
}

INDEX_SYMBOLS: Set[str] = {
    "NIFTY 50", "NIFTY50", "NIFTY", "BANKNIFTY", "NIFTY BANK",
    "FINNIFTY", "MIDCPNIFTY", "SENSEX", "BSE:SENSEX"
}

TRACKED_SYMBOLS: Dict[str, str] = {
    "NIFTY 50": "^NSEI",
    "NIFTY50": "^NSEI",
    "BANKNIFTY": "^NSEBANK",
    "RELIANCE": "RELIANCE.NS",
    "TCS": "TCS.NS",
    "HDFCBANK": "HDFCBANK.NS",
    "INFY": "INFY.NS",
    "TATAMOTORS": "TMPV.NS",
}

def clean_symbol(sym: str) -> str:
    """Normalize symbol to standard yfinance-compatible ticker."""
    if not sym:
        return ""
    sym_upper = sym.strip().upper()
    if sym_upper in SYMBOL_MAP:
        return SYMBOL_MAP[sym_upper]
    if sym_upper.startswith("BSE:"):
        raw = sym_upper[4:].strip()
        if raw in SYMBOL_MAP:
            return SYMBOL_MAP[raw]
        return f"{raw}.BO"
    if sym_upper.startswith("NSE:"):
        raw = sym_upper[4:].strip()
        if raw in SYMBOL_MAP:
            return SYMBOL_MAP[raw]
        return f"{raw}.NS"
    if sym_upper.endswith(".BO") or sym_upper.endswith(".NS") or sym_upper.startswith("^"):
        return sym_upper
    return f"{sym_upper}.NS"


def extract_val(obj: Any, *keys: str, default: Any = None) -> Any:
    """Safe universal property accessor for dicts or class objects supporting multiple alias keys and camelCase auto-resolution."""
    if obj is None:
        return default

    search_keys = []
    for k in keys:
        search_keys.append(k)
        if "_" in k:
            parts = k.split("_")
            camel = parts[0].lower() + "".join(w.capitalize() for w in parts[1:])
            search_keys.append(camel)

    if isinstance(obj, dict):
        for k in search_keys:
            if k in obj and obj[k] is not None:
                return obj[k]
        return default

    for k in search_keys:
        if hasattr(obj, k):
            v = getattr(obj, k)
            if v is not None:
                return v

    return default
