"""Centralized symbol mapping, lot sizes, Hamilton apportionment, and JSON sanitization."""
from __future__ import annotations
import functools
import math
import os
import sqlite3
from typing import Dict, Set, List, Any, Optional, Tuple

def get_lot_size(symbol: str) -> int:
    """Resolve canonical F&O lot size from instruments.db first, then FNO_LOT_SIZES."""
    sym_u = symbol.strip().upper().replace("NSE:", "").replace("NFO:", "")
    db_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "instruments.db")
    if os.path.exists(db_path):
        try:
            conn = sqlite3.connect(db_path)
            row = conn.execute(
                "SELECT lot_size FROM instruments WHERE name = ? AND segment LIKE '%FUT%' AND lot_size > 0 LIMIT 1",
                (sym_u,),
            ).fetchone()
            conn.close()
            if row and int(row[0]) > 0:
                return int(row[0])
        except Exception:
            pass
    return FNO_LOT_SIZES.get(sym_u, 1)


FNO_LOT_SIZES: Dict[str, int] = {
    "NIFTY": 25,
    "BANKNIFTY": 15,
    "FINNIFTY": 25,
    "MIDCPNIFTY": 50,
    "SENSEX": 10,
    "RELIANCE": 250,
    "TCS": 175,
    "HDFCBANK": 550,
    "ICICIBANK": 700,
    "INFY": 400,
    "BHARTIARTL": 475,
    "ITC": 1600,
    "SBIN": 750,
    "LT": 150,
    "KOTAKBANK": 400,
    "AXISBANK": 625,
    "BAJFINANCE": 125,
    "TATAMOTORS": 575,
    "MARUTI": 50,
    "SUNPHARMA": 700,
    "TITAN": 175,
    "TATASTEEL": 5500,
    "JSWSTEEL": 675,
    "ONGC": 3850,
    "WIPRO": 1500,
    "BEL": 2850,
    "HAL": 150,
    "ZOMATO": 3000,
    "COALINDIA": 2100,
    "VEDL": 1400,
    "POWERGRID": 1900,
    "NTPC": 1500,
    "HINDALCO": 1400,
    "BAJAJ-AUTO": 75,
    "ADANIENT": 300,
    "ADANIPORTS": 400,
    "ASIANPAINT": 200,
    "RAMCOSYS": 500,
    "GUFICBIO": 1000,
    "GLENMARK": 500,
    "ACE": 500,
    "CASTROLIND": 2500,
    "ELGIEQUIP": 1000,
}

SYMBOL_MAP: Dict[str, str] = {
    "NIFTY 50": "^NSEI",
    "NIFTY50": "^NSEI",
    "NIFTY": "^NSEI",
    "BANKNIFTY": "^NSEBANK",
    "NIFTY BANK": "^NSEBANK",
    "FINNIFTY": "NIFTY_FIN_SERVICE.NS",
    "MIDCPNIFTY": "NIFTY_MID_SELECT.NS",
    "INDIA VIX": "^INDIAVIX",
    "INDIAVIX": "^INDIAVIX",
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
    "FINNIFTY", "MIDCPNIFTY", "INDIA VIX", "INDIAVIX", "SENSEX", "BSE:SENSEX"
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


def extract_val(obj: Any, *keys: Any, default: Any = None) -> Any:
    """Safe universal property accessor for dicts or class objects supporting multiple alias keys and camelCase auto-resolution."""
    if obj is None:
        return default

    actual_default = default
    search_keys = []
    for k in keys:
        if isinstance(k, str):
            search_keys.append(k)
            if "_" in k:
                parts = k.split("_")
                camel = parts[0].lower() + "".join(w.capitalize() for w in parts[1:])
                search_keys.append(camel)
        else:
            if actual_default is None:
                actual_default = k

    if isinstance(obj, dict):
        for k in search_keys:
            if k in obj and obj[k] is not None:
                return obj[k]
        return actual_default

    for k in search_keys:
        if hasattr(obj, k):
            v = getattr(obj, k)
            if v is not None:
                return v

    return actual_default


def apportion_units(total_units: int, weights: List[float]) -> List[int]:
    """
    Distribute total_units across slots using Hamilton's largest-remainder algorithm.
    Excludes zero-weight slots whenever positive total weight exists and guarantees sum(result) == total_units.
    """
    n = len(weights)
    if total_units <= 0 or n == 0:
        return [0] * n

    clean_weights = [max(0.0, float(w or 0.0)) for w in weights]
    total_weight = sum(clean_weights)
    active_indices = [i for i, w in enumerate(clean_weights) if w > 0] if total_weight > 0 else list(range(n))

    assigned = [0] * n
    remainders = []
    for i in active_indices:
        norm_w = (clean_weights[i] / total_weight) if total_weight > 0 else (1.0 / n)
        exact = total_units * norm_w
        base = int(exact)
        assigned[i] = base
        remainders.append((i, exact - base, norm_w))

    unassigned = total_units - sum(assigned)
    if unassigned > 0 and remainders:
        remainders.sort(key=lambda item: (item[1], item[2]), reverse=True)
        for k in range(unassigned):
            assigned[remainders[k % len(remainders)][0]] += 1
    return assigned


def sanitize_json_values(obj: Any) -> Any:
    """Recursively converts NaN, Infinity, and numpy scalars/containers to JSON-compliant Python primitives."""
    if isinstance(obj, float):
        return None if (math.isnan(obj) or math.isinf(obj)) else obj
    if hasattr(obj, "item") and callable(getattr(obj, "item")) and type(obj).__module__ == "numpy":
        try:
            val = obj.item()
            return sanitize_json_values(val)
        except Exception:
            pass
    if isinstance(obj, dict):
        return {k: sanitize_json_values(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [sanitize_json_values(v) for v in obj]
    return obj


@functools.lru_cache(maxsize=2048)
def _lookup_instrument_exchange(clean_sym: str) -> str:
    """Look up authoritative exchange for a tradingsymbol from instruments.db (cached)."""
    db_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "instruments.db"))
    if not os.path.exists(db_path):
        return "NSE"
    try:
        conn = sqlite3.connect(db_path, timeout=2.0)
        try:
            row = conn.execute(
                "SELECT exchange FROM instruments WHERE symbol = ? AND series != 'INDEX' LIMIT 1",
                (clean_sym,),
            ).fetchone()
            if row and row[0]:
                return str(row[0]).strip().upper()
        finally:
            conn.close()
    except Exception:
        pass
    return "NSE"


def resolve_symbol_exchange(symbol: str, explicit_exchange: Optional[str] = None) -> Tuple[str, str]:
    """Resolve (exchange, clean_tradingsymbol) from prefix, explicit arg, or instruments.db."""
    raw = (symbol or "").strip().upper()
    if ":" in raw:
        prefix, clean_sym = raw.split(":", 1)
        exch = (explicit_exchange or prefix or "NSE").strip().upper()
        return exch, clean_sym.strip()
    if explicit_exchange and explicit_exchange.strip():
        return explicit_exchange.strip().upper(), raw
    return _lookup_instrument_exchange(raw), raw
