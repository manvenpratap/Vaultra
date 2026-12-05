"""Unified SQLite WAL state persistence for Vaultra runtime data."""
from __future__ import annotations

import contextlib
import datetime
import json
import logging
import os
import sqlite3
import threading
from collections.abc import Generator
from typing import Any, Dict, List

logger = logging.getLogger(__name__)

_DEFAULT_DB_PATH = os.path.join(os.path.dirname(__file__), "data", "vaultra_state.db")
STATE_DB_PATH = os.getenv("VAULTRA_STATE_DB", _DEFAULT_DB_PATH)

_LOCK = threading.Lock()
_INITIALIZED = False


@contextlib.contextmanager
def _get_conn() -> Generator[sqlite3.Connection, None, None]:
    db_path = os.path.abspath(STATE_DB_PATH)
    db_dir = os.path.dirname(db_path)
    os.makedirs(db_dir, exist_ok=True)
    conn = sqlite3.connect(db_path, timeout=10.0, check_same_thread=False)
    try:
        conn.execute("PRAGMA synchronous=NORMAL;")
        conn.execute("PRAGMA temp_store=MEMORY;")
        conn.execute("PRAGMA cache_size=-8000;")
        with conn:
            yield conn
    finally:
        conn.close()


def init_db() -> None:
    global _INITIALIZED
    if _INITIALIZED:
        return
    with _LOCK:
        if _INITIALIZED:
            return
        db_path = os.path.abspath(STATE_DB_PATH)
        db_dir = os.path.dirname(db_path)
        os.makedirs(db_dir, exist_ok=True)
        try:
            os.chmod(db_dir, 0o700)
        except OSError:
            pass
        with _get_conn() as conn:
            conn.execute("PRAGMA journal_mode=WAL;")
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
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_session_orders_sort ON session_orders(sort_idx)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_kv_state_updated ON kv_state(updated_at)"
            )
        try:
            os.chmod(db_path, 0o600)
        except OSError:
            pass
        _INITIALIZED = True
        logger.info(f"Initialized Vaultra SQLite state store at {db_path}")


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
    except Exception as e:
        logger.error(f"Failed saving state '{key}' to SQLite: {e}")


def load_session_orders(limit: int = 500) -> List[Dict[str, Any]]:
    """Load persisted session/paper orders in display order."""
    init_db()
    safe_limit = max(1, min(int(limit), 2000))
    try:
        with _LOCK, _get_conn() as conn:
            rows = conn.execute(
                "SELECT payload_json FROM session_orders ORDER BY sort_idx ASC LIMIT ?",
                (safe_limit,),
            ).fetchall()
            return [json.loads(r[0]) for r in rows if r and r[0]]
    except Exception as e:
        logger.error(f"Failed loading session_orders from SQLite: {e}")
        return []


def save_session_orders(orders: List[Any], limit: int = 500) -> None:
    """Persist the latest session/paper orders list atomically."""
    init_db()
    safe_limit = max(1, min(int(limit), 2000))
    try:
        rows = []
        for idx, o in enumerate(orders[:safe_limit]):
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
    except Exception as e:
        logger.error(f"Failed saving session_orders to SQLite: {e}")
