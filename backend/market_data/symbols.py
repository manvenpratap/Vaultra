"""Centralized symbol mapping, lot sizes, Hamilton apportionment, and JSON sanitization."""
from __future__ import annotations
import csv
import datetime
import functools
import io
import math
import os
import sqlite3
import ssl
import threading
import time
import urllib.request
from typing import Dict, Set, List, Any, Optional, Tuple

DEFAULT_INSTRUMENTS_DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "instruments.db")
_INST_LOCAL = threading.local()
_INST_INDEXED_PATHS: set[str] = set()
_LOT_SIZE_CACHE: Dict[Tuple[str, str], Tuple[float, int]] = {}


def get_instruments_conn(db_path: str = DEFAULT_INSTRUMENTS_DB_PATH) -> sqlite3.Connection:
    """Return a thread-local SQLite connection to instruments.db with WAL/mmap tuned once."""
    abs_path = os.path.abspath(db_path)
    conns: Dict[str, sqlite3.Connection] = getattr(_INST_LOCAL, "conns", None) or {}
    _INST_LOCAL.conns = conns
    conn = conns.get(abs_path)
    if conn is not None:
        try:
            conn.execute("SELECT 1")
            return conn
        except sqlite3.Error:
            try:
                conn.close()
            except Exception:
                pass
            conns.pop(abs_path, None)
    conn = sqlite3.connect(abs_path, timeout=3.0, check_same_thread=False)
    conn.execute("PRAGMA temp_store=MEMORY;")
    conn.execute("PRAGMA cache_size=-16000;")
    conn.execute("PRAGMA mmap_size=67108864;")
    if abs_path not in _INST_INDEXED_PATHS:
        try:
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute("PRAGMA synchronous=NORMAL;")
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_inst_exch_ser_exp_sym "
                "ON instruments(exchange, series, expiry, symbol)"
            )
            conn.commit()
        except Exception:
            pass
        _INST_INDEXED_PATHS.add(abs_path)
    conns[abs_path] = conn
    return conn

INDEX_SPOT_QUOTES: Dict[str, Tuple[str, float]] = {
    "NIFTY": ("NSE:NIFTY 50", 50.0),
    "NIFTY50": ("NSE:NIFTY 50", 50.0),
    "NIFTY 50": ("NSE:NIFTY 50", 50.0),
    "SENSEX": ("BSE:SENSEX", 100.0),
    "BSE:SENSEX": ("BSE:SENSEX", 100.0),
    "BANKNIFTY": ("NSE:NIFTY BANK", 100.0),
    "FINNIFTY": ("NSE:NIFTY FIN SERVICE", 50.0),
}


def round_to_tick(price: float, tick_size: float = 0.05) -> float:
    """Round an order/trigger price cleanly to exchange tick size (e.g. Rs 0.05)."""
    tick = tick_size if tick_size and tick_size > 0 else 0.05
    steps = round(float(price) / tick)
    return round(steps * tick, 2)


def get_lot_size(symbol: str) -> int:
    """Resolve canonical F&O lot size from instruments.db first, then FNO_LOT_SIZES."""
    sym_u = symbol.strip().upper().replace("NSE:", "").replace("NFO:", "").replace("BSE:", "").replace("BFO:", "")
    if not sym_u:
        return 1
    today_str = datetime.date.today().isoformat()
    cache_key = (sym_u, today_str)
    cached = _LOT_SIZE_CACHE.get(cache_key)
    if cached is not None and (time.monotonic() - cached[0]) < 300.0:
        return cached[1]
    db_path = DEFAULT_INSTRUMENTS_DB_PATH
    if os.path.exists(db_path):
        try:
            conn = get_instruments_conn(db_path)
            row = conn.execute(
                """
                SELECT lot_size FROM instruments
                WHERE symbol = ? AND exchange IN ('NFO', 'BFO', 'MCX')
                  AND series IN ('FUT', 'CE', 'PE') AND lot_size > 0
                LIMIT 1
                """,
                (sym_u,),
            ).fetchone()
            if not row:
                row = conn.execute(
                    """
                    SELECT lot_size FROM instruments
                    WHERE exchange IN ('NFO', 'BFO')
                      AND series IN ('FUT', 'CE', 'PE')
                      AND (symbol LIKE ? OR name LIKE ?)
                      AND (expiry IS NULL OR expiry >= ?)
                      AND lot_size > 0
                    ORDER BY expiry ASC LIMIT 1
                    """,
                    (f"{sym_u}%", f"{sym_u} %", today_str),
                ).fetchone()
            if row and int(row[0]) > 0:
                val = int(row[0])
                _LOT_SIZE_CACHE[cache_key] = (time.monotonic(), val)
                return val
        except Exception:
            pass
    val = FNO_LOT_SIZES.get(sym_u, 1)
    _LOT_SIZE_CACHE[cache_key] = (time.monotonic(), val)
    return val


FNO_LOT_SIZES: Dict[str, int] = {
    "NIFTY": 65,
    "BANKNIFTY": 30,
    "FINNIFTY": 65,
    "MIDCPNIFTY": 120,
    "SENSEX": 20,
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


_FNO_SYNC_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}


def sync_live_fno_instruments(force: bool = False, db_path: Optional[str] = None) -> Dict[str, Any]:
    """Synchronizes active NFO (NSE F&O) & BFO (BSE F&O) option/futures masters from Kite instruments feed."""
    target_db = db_path or DEFAULT_INSTRUMENTS_DB_PATH
    today_str = datetime.date.today().isoformat()

    if not force:
        cached = _FNO_SYNC_CACHE.get(target_db)
        if cached is not None and (time.monotonic() - cached[0]) < 300.0:
            return cached[1]

    if not force and os.path.exists(target_db):
        age_sec = time.time() - os.path.getmtime(target_db)
        try:
            conn = get_instruments_conn(target_db)
            nfo_cnt = conn.execute(
                "SELECT COUNT(*) FROM instruments WHERE exchange = 'NFO' AND series IN ('CE', 'PE') AND expiry >= ?",
                (today_str,),
            ).fetchone()[0]
            bfo_cnt = conn.execute(
                "SELECT COUNT(*) FROM instruments WHERE exchange = 'BFO' AND series IN ('CE', 'PE') AND expiry >= ?",
                (today_str,),
            ).fetchone()[0]
            if age_sec < 12 * 3600 and nfo_cnt > 0 and bfo_cnt > 0:
                res = {"synced": False, "reason": "FRESH", "nfo_active": nfo_cnt, "bfo_active": bfo_cnt}
                _FNO_SYNC_CACHE[target_db] = (time.monotonic(), res)
                return res
        except Exception:
            pass

    if not os.path.exists(target_db):
        return {"synced": False, "error": f"Instruments database missing at {target_db}", "nfo_active": 0, "bfo_active": 0}

    records: List[Dict[str, Any]] = []
    errors: List[str] = []
    for exch in ("NFO", "BFO"):
        url = f"https://api.kite.trade/instruments/{exch}"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Vaultra/1.0"})
            ssl_ctx = None
            try:
                import certifi
                ssl_ctx = ssl.create_default_context(cafile=certifi.where())
            except Exception:
                ssl_ctx = ssl.create_default_context()
            with urllib.request.urlopen(req, timeout=20, context=ssl_ctx) as resp:
                text = resp.read().decode("utf-8", errors="ignore")
            for row in csv.DictReader(io.StringIO(text)):
                sym = (row.get("tradingsymbol") or "").strip().upper()
                underlying = (row.get("name") or "").strip().upper()
                inst_type = (row.get("instrument_type") or "").strip().upper()
                expiry = (row.get("expiry") or "").strip()
                if not sym or inst_type not in ("FUT", "CE", "PE") or (expiry and expiry < today_str):
                    continue
                if underlying not in ("NIFTY", "SENSEX", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY"):
                    continue
                try:
                    strike = float(row.get("strike") or 0.0)
                except ValueError:
                    strike = 0.0
                try:
                    lot_size = int(float(row.get("lot_size") or 1))
                except ValueError:
                    lot_size = 1
                try:
                    tick_size = float(row.get("tick_size") or 0.05)
                except ValueError:
                    tick_size = 0.05

                name = (
                    f"{underlying} Future ({expiry})"
                    if inst_type == "FUT"
                    else f"{underlying} {int(strike) if strike.is_integer() else strike} {inst_type} ({expiry})"
                )
                records.append({
                    "symbol": sym,
                    "name": name,
                    "exchange": exch,
                    "series": inst_type,
                    "isin": "",
                    "expiry": expiry,
                    "lot_size": lot_size,
                    "strike": strike,
                    "tick_size": tick_size,
                })
        except Exception as exc:
            errors.append(f"{exch}: {exc}")

    if not records:
        return {"synced": False, "error": "; ".join(errors) or "No derivative records downloaded", "nfo_active": 0, "bfo_active": 0}

    conn = sqlite3.connect(target_db, timeout=5.0)
    try:
        cols = {c[1] for c in conn.execute("PRAGMA table_info(instruments)").fetchall()}
        if "tick_size" not in cols:
            conn.execute("ALTER TABLE instruments ADD COLUMN tick_size REAL DEFAULT 0.05")
        conn.execute("DELETE FROM instruments WHERE exchange IN ('NFO', 'BFO') AND series IN ('FUT', 'CE', 'PE')")
        conn.executemany(
            """
            INSERT OR REPLACE INTO instruments
            (symbol, name, exchange, series, isin, expiry, lot_size, strike, tick_size)
            VALUES (:symbol, :name, :exchange, :series, :isin, :expiry, :lot_size, :strike, :tick_size)
            """,
            records,
        )
        conn.execute("INSERT INTO instruments_fts(instruments_fts) VALUES('rebuild')")
        conn.commit()
        nfo_active = conn.execute(
            "SELECT COUNT(*) FROM instruments WHERE exchange = 'NFO' AND series IN ('CE', 'PE') AND expiry >= ?",
            (today_str,),
        ).fetchone()[0]
        bfo_active = conn.execute(
            "SELECT COUNT(*) FROM instruments WHERE exchange = 'BFO' AND series IN ('CE', 'PE') AND expiry >= ?",
            (today_str,),
        ).fetchone()[0]
    finally:
        conn.close()

    _lookup_instrument_exchange.cache_clear()
    return {"synced": True, "errors": errors, "nfo_active": nfo_active, "bfo_active": bfo_active}


def resolve_live_option_contract(
    index_name: str,
    spot_price: float,
    dte: int = 0,
    option_type: str = "CE",
    strike_offset_pts: float = 0.0,
    today_date: Optional[datetime.date] = None,
    db_path: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Resolves exact unexpired tradingsymbol, exchange, lot_size, tick_size, expiry, and strike
    from instruments.db for a live spot price, DTE, option type ('CE'/'PE'), and optional wing offset.
    """
    if spot_price <= 0:
        return None
    idx = (index_name or "NIFTY").strip().upper()
    opt = (option_type or "CE").strip().upper()
    if opt not in ("CE", "PE"):
        return None
    exch = "BFO" if idx == "SENSEX" else "NFO"
    step = 100.0 if idx == "SENSEX" else 50.0
    today = today_date or datetime.date.today()
    today_str = today.isoformat()
    min_exp_str = (today + datetime.timedelta(days=max(0, int(dte)))).isoformat()
    target_strike = round((float(spot_price) + float(strike_offset_pts)) / step) * step

    target_db = db_path or DEFAULT_INSTRUMENTS_DB_PATH
    if not os.path.exists(target_db):
        return None

    conn = get_instruments_conn(target_db)
    cols = {c[1] for c in conn.execute("PRAGMA table_info(instruments)").fetchall()}
    has_tick = "tick_size" in cols
    exp_row = conn.execute(
        """
        SELECT MIN(expiry) FROM instruments
        WHERE exchange = ? AND series = ? AND symbol LIKE ? AND expiry >= ? AND lot_size > 0
        """,
        (exch, opt, f"{idx}%", min_exp_str),
    ).fetchone()
    chosen_expiry = exp_row[0] if exp_row and exp_row[0] else None
    if not chosen_expiry:
        exp_row = conn.execute(
            """
            SELECT MIN(expiry) FROM instruments
            WHERE exchange = ? AND series = ? AND symbol LIKE ? AND expiry >= ? AND lot_size > 0
            """,
            (exch, opt, f"{idx}%", today_str),
        ).fetchone()
        chosen_expiry = exp_row[0] if exp_row and exp_row[0] else None
    if not chosen_expiry:
        return None

    tick_expr = "COALESCE(tick_size, 0.05)" if has_tick else "0.05"
    row = conn.execute(
        f"""
        SELECT symbol, exchange, expiry, strike, lot_size, {tick_expr}
        FROM instruments
        WHERE exchange = ? AND series = ? AND symbol LIKE ? AND expiry = ? AND lot_size > 0
        ORDER BY ABS(strike - ?) ASC LIMIT 1
        """,
        (exch, opt, f"{idx}%", chosen_expiry, target_strike),
    ).fetchone()
    if not row:
        return None
    return {
        "symbol": row[0],
        "exchange": row[1],
        "expiry": row[2],
        "strike": float(row[3]),
        "lot_size": int(row[4]),
        "tick_size": float(row[5] or 0.05),
        "option_type": opt,
    }
