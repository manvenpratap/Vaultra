"""User and workspace preferences API backed by SQLite state_db."""
from __future__ import annotations

import logging
import math
from typing import Any, Dict
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

import state_db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/preferences", tags=["Preferences"])

PREF_STATE_KEY = "user_preferences"


class PreferencesPatchRequest(BaseModel):
    preferences: Dict[str, Any]


def _validate_and_apply(request: Request, prefs: Dict[str, Any]) -> None:
    """Validate and propagate risk and execution preferences to live backend orchestrators."""
    rm = getattr(request.app.state, "risk_manager", None)
    if "multitrader_max_drawdown" in prefs:
        try:
            val = float(prefs["multitrader_max_drawdown"])
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Invalid multitrader_max_drawdown value")
        if not math.isfinite(val) or val < 0.25 or val > 15.0:
            raise HTTPException(status_code=400, detail="multitrader_max_drawdown must be between 0.25% and 15.0%")
        if rm is not None:
            rm.max_daily_loss_pct = val
            if hasattr(rm, "_persist_state"):
                rm._persist_state()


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
    candidate = dict(current)
    for k, v in (payload.preferences or {}).items():
        key = str(k)
        if not (key.startswith("vaultra_") or key.startswith("multitrader_")) or key.startswith("multitrader_cached_"):
            continue
        if v is None:
            candidate.pop(key, None)
        else:
            candidate[key] = v
    _validate_and_apply(request, candidate)
    state_db.set_state(PREF_STATE_KEY, candidate)
    return {"status": "success", "preferences": candidate}
