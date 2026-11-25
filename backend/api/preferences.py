"""User and workspace preferences API backed by SQLite state_db."""
from __future__ import annotations

import logging
from typing import Any, Dict
from fastapi import APIRouter, Request
from pydantic import BaseModel

import state_db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/preferences", tags=["Preferences"])

PREF_STATE_KEY = "user_preferences"


class PreferencesPatchRequest(BaseModel):
    preferences: Dict[str, Any]


def _apply_backend_side_effects(request: Request, prefs: Dict[str, Any]) -> None:
    """Propagate risk and execution preferences to live backend orchestrators."""
    rm = getattr(request.app.state, "risk_manager", None)
    if rm is not None and "multitrader_max_drawdown" in prefs:
        try:
            val = float(prefs["multitrader_max_drawdown"])
            if 0.1 <= val <= 50.0:
                rm.max_daily_loss_pct = val
                if hasattr(rm, "_persist_state"):
                    rm._persist_state()
        except (TypeError, ValueError):
            pass


@router.get("/")
async def get_preferences(request: Request) -> Dict[str, Any]:
    prefs = state_db.get_state(PREF_STATE_KEY, {})
    if not isinstance(prefs, dict):
        prefs = {}
    rm = getattr(request.app.state, "risk_manager", None)
    if rm is not None and "multitrader_max_drawdown" not in prefs:
        prefs["multitrader_max_drawdown"] = str(rm.max_daily_loss_pct)
    return {"status": "success", "preferences": prefs}


@router.put("/")
@router.patch("/")
async def update_preferences(payload: PreferencesPatchRequest, request: Request) -> Dict[str, Any]:
    current = state_db.get_state(PREF_STATE_KEY, {})
    if not isinstance(current, dict):
        current = {}
    for k, v in (payload.preferences or {}).items():
        if v is None:
            current.pop(k, None)
        else:
            current[str(k)] = v
    state_db.set_state(PREF_STATE_KEY, current)
    _apply_backend_side_effects(request, current)
    return {"status": "success", "preferences": current}
