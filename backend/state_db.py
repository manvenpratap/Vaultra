"""Unified SQLite WAL state persistence for Vaultra runtime data."""
from __future__ import annotations

import json
import logging
import os
import sqlite3
import threading
import datetime
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)

_DEFAULT_DB_PATH = os.path.join(os.path.dirname(__file__), "data", "vaultra_state.db")
STATE_DB_PATH = os.getenv("VAULTRA_STATE_DB", _DEFAULT_DB_PATH)

_LOCK = threading.Lock()
_INITIALIZED = False


def _get_conn() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(STATE_DB_PATH), exist_ok=True)
    conn = sqlite3.connect(STATE_DB_PATH, timeout=10.0, check_same_thread=False)
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    return conn


def init_db() -> None:
    global _INITIALIZED
    if _INITIALIZED:
        return
    with _LOCK:
        if _INITIALIZED:
            return
        with _get_conn() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS kv_state (
                    key TEXT PRIMARY KEY,
                    value_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS session_orders (
                    order_id TEXT PRIMARY KEY,
                    payload_json TEXT NOT NULL,
                    sort_idx INTEGER NOT NULL
                )
                """
            )
            conn.commit()
        _INITIALIZED = True
        logger.info(f"Initialized Vaultra SQLite state store at {STATE_DB_PATH}")


def get_state(key: str, default: Any = None) -> Any:
    """Load a JSON-serialized state blob by key."""
    init_db()
    try:
        with _LOCK, _get_conn() as conn:
            row = conn.execute("SELECT value_json FROM kv_state WHERE key = ?", (key,)).fetchone()
            if row and row[0] is not None:
                return json.loads(row[0])
    except Exception as e:
        logger.error(f"Failed loading state '{key}' from SQLite: {e}")
    return default


def set_state(key: str, value: Any) -> None:
    """Persist a JSON-serializable state blob atomically."""
    init_db()
    try:
        payload = json.dumps(value, default=str)
        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        with _LOCK, _get_conn() as conn:
            conn.execute(
                """
                INSERT INTO kv_state (key, value_json, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    value_json = excluded.value_json,
                    updated_at = excluded.updated_at
                """,
                (key, payload, now_iso),
            )
            conn.commit()
    except Exception as e:
        logger.error(f"Failed saving state '{key}' to SQLite: {e}")


def load_session_orders(limit: int = 500) -> List[Dict[str, Any]]:
    """Load persisted session/paper orders in display order."""
    init_db()
    try:
        with _LOCK, _get_conn() as conn:
            rows = conn.execute(
                "SELECT payload_json FROM session_orders ORDER BY sort_idx ASC LIMIT ?",
                (limit,),
            ).fetchall()
            return [json.loads(r[0]) for r in rows if r and r[0]]
    except Exception as e:
        logger.error(f"Failed loading session_orders from SQLite: {e}")
        return []


def save_session_orders(orders: List[Any], limit: int = 500) -> None:
    """Persist the latest session/paper orders list atomically."""
    init_db()
    try:
        rows = []
        for idx, o in enumerate(orders[:limit]):
            if hasattr(o, "__dict__"):
                raw = dict(vars(o))
            elif isinstance(o, dict):
                raw = dict(o)
            else:
                continue
            oid = str(raw.get("order_id") or f"ORD-{idx}")
            rows.append((oid, json.dumps(raw, default=str), idx))

        with _LOCK, _get_conn() as conn:
            conn.execute("DELETE FROM session_orders")
            if rows:
                conn.executemany(
                    "INSERT INTO session_orders (order_id, payload_json, sort_idx) VALUES (?, ?, ?)",
                    rows,
                )
            conn.commit()
    except Exception as e:
        logger.error(f"Failed saving session_orders to SQLite: {e}")
