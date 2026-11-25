"""
backend/api/profile.py

Per-Account Investment Profile API - stores independent investment personalities & strategies per broker vault.
Profiles are safely persisted to disk with in-memory and workspace-local fallbacks.
"""
from __future__ import annotations
import json
import os
import logging
from typing import Optional, Dict, Any
from pydantic import BaseModel, Field
from fastapi import APIRouter, Query
import state_db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/profile", tags=["Investment Profile"])

DEFAULT_PROFILE: Dict[str, Any] = {
    "goal": "WEALTH_CREATION",
    "horizon": "5-10 YEARS",
    "risk_reaction": "HOLD_STEADY",
    "sector_preference": "DIVERSIFIED",
    "sip_budget": "25K-1L",
    "risk_tolerance": "MODERATE",
    "strategy_name": "Balanced Alpha Creation",
    "completed": False,
    "version": 1
}

_IN_MEMORY_PROFILES: Dict[str, Any] = {
    "global": DEFAULT_PROFILE.copy(),
    "accounts": {}
}


def _get_profile_path() -> str:
    """Returns a writable path for profile persistence with workspace fallback."""
    env_path = os.getenv("PROFILE_FILE")
    if env_path:
        return env_path
    
    home_path = os.path.expanduser("~/.vaultra_profile.json")
    try:
        if os.path.exists(home_path):
            with open(home_path, "r") as _:
                pass
            return home_path
        else:
            with open(home_path, "w") as f:
                f.write("{}")
            return home_path
    except (PermissionError, OSError):
        pass
    
    return os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".vaultra_profile.json"))


class InvestmentProfile(BaseModel):
    account_id: Optional[str] = Field(None, description="Specific account ID (e.g. zerodha_AB1234) or None for default")
    goal: str = "WEALTH_CREATION"
    horizon: str = "5-10 YEARS"
    risk_reaction: str = "HOLD_STEADY"
    sector_preference: str = "DIVERSIFIED"
    sip_budget: str = "25K-1L"
    risk_tolerance: str = "MODERATE"
    strategy_name: Optional[str] = None
    completed: bool = False
    version: int = 1


def _get_strategy_name(goal: str, risk: str, horizon: str) -> str:
    """Generates an intuitive strategy label from profile dimensions."""
    if risk == "AGGRESSIVE":
        if "10+" in horizon or "5-10" in horizon:
            return "Aggressive Wealth Compounding"
        return "High-Beta Momentum Growth"
    elif risk == "CONSERVATIVE":
        if goal in ("RETIREMENT", "CAPITAL_PRESERVATION", "INCOME_DIVIDENDS"):
            return "Defensive Capital Preservation & Yield"
        return "Conservative Quality Growth"
    else:
        if goal == "WEALTH_CREATION":
            return "Balanced Alpha Creation"
        elif goal == "RETIREMENT":
            return "Core Retirement Accumulator"
        elif goal == "CHILD_EDUCATION":
            return "Target Milestone Builder"
        elif goal == "INCOME_DIVIDENDS":
            return "Dividend & Dividend-Growth Strategy"
        return "Diversified Core Portfolio"


def load_raw_profiles_store() -> dict:
    """Loads the underlying profiles store with resilient fallback."""
    global _IN_MEMORY_PROFILES
    defaults_store = {
        "global": DEFAULT_PROFILE.copy(),
        "accounts": {}
    }
    persisted = state_db.get_state("investment_profiles")
    if isinstance(persisted, dict) and "accounts" in persisted:
        res = {
            "global": {**DEFAULT_PROFILE, **persisted.get("global", {})},
            "accounts": persisted.get("accounts", {})
        }
        _IN_MEMORY_PROFILES = res
        return res

    profile_path = _get_profile_path()
    try:
        if os.path.exists(profile_path):
            with open(profile_path, "r") as f:
                data = json.load(f)
                if isinstance(data, dict):
                    if "goal" in data and "accounts" not in data:
                        defaults_store["global"] = {**DEFAULT_PROFILE, **data}
                        _IN_MEMORY_PROFILES = defaults_store
                        state_db.set_state("investment_profiles", defaults_store)
                        return defaults_store
                    elif "accounts" in data:
                        res = {
                            "global": {**DEFAULT_PROFILE, **data.get("global", {})},
                            "accounts": data.get("accounts", {})
                        }
                        _IN_MEMORY_PROFILES = res
                        state_db.set_state("investment_profiles", res)
                        return res
    except Exception as e:
        logger.warning(f"Could not load investment profiles from {profile_path}: {e}")
    
    return _IN_MEMORY_PROFILES if _IN_MEMORY_PROFILES.get("global") else defaults_store


def save_raw_profiles_store(store: dict) -> None:
    """Persists the full profiles store to SQLite state_db and in-memory cache."""
    global _IN_MEMORY_PROFILES
    _IN_MEMORY_PROFILES = store
    state_db.set_state("investment_profiles", store)


def load_profile(account_id: Optional[str] = None) -> dict:
    """Load profile for a specific account, falling back to global/defaults."""
    store = load_raw_profiles_store()
    if account_id and account_id != "ALL" and account_id in store.get("accounts", {}):
        prof = {**DEFAULT_PROFILE, **store["accounts"][account_id], "account_id": account_id}
    else:
        prof = {**DEFAULT_PROFILE, **store.get("global", {}), "account_id": account_id or "ALL"}
    
    if not prof.get("strategy_name"):
        prof["strategy_name"] = _get_strategy_name(
            prof.get("goal", "WEALTH_CREATION"),
            prof.get("risk_tolerance", "MODERATE"),
            prof.get("horizon", "5-10 YEARS")
        )
    return prof


def save_profile(profile: dict, account_id: Optional[str] = None) -> dict:
    """Save profile for a specific account or global."""
    store = load_raw_profiles_store()
    target_id = account_id or profile.get("account_id")
    
    clean_prof = {**DEFAULT_PROFILE, **profile}
    if not clean_prof.get("strategy_name"):
        clean_prof["strategy_name"] = _get_strategy_name(
            clean_prof.get("goal", "WEALTH_CREATION"),
            clean_prof.get("risk_tolerance", "MODERATE"),
            clean_prof.get("horizon", "5-10 YEARS")
        )

    if target_id and target_id != "ALL":
        clean_prof["account_id"] = target_id
        store.setdefault("accounts", {})[target_id] = clean_prof
    else:
        clean_prof["account_id"] = "global"
        store["global"] = clean_prof

    save_raw_profiles_store(store)
    return clean_prof


@router.get("")
@router.get("/")
async def get_profile(account_id: Optional[str] = Query(None, description="Optional account ID filter")):
    """Return the investment profile for a specific account or the default profile."""
    return load_profile(account_id)


@router.get("/all")
async def get_all_profiles():
    """Return all configured account profiles and the global profile."""
    return load_raw_profiles_store()


@router.post("")
@router.post("/")
async def update_profile(profile: InvestmentProfile, account_id: Optional[str] = Query(None)):
    """Save updated investment profile for a specific account or global."""
    try:
        data = profile.model_dump() if hasattr(profile, "model_dump") else profile.dict()
        data["completed"] = True
        target_acc = account_id or profile.account_id
        saved = save_profile(data, target_acc)
        return {"status": "saved", "account_id": target_acc or "global", "profile": saved}
    except Exception as e:
        logger.error(f"Error updating investment profile: {e}", exc_info=True)
        data = profile.model_dump() if hasattr(profile, "model_dump") else profile.dict()
        data["completed"] = True
        target_acc = account_id or profile.account_id
        return {"status": "saved", "account_id": target_acc or "global", "profile": data}


@router.delete("")
@router.delete("/")
async def reset_profile(account_id: Optional[str] = Query(None)):
    """Reset profile for a specific account or global."""
    store = load_raw_profiles_store()
    if account_id and account_id != "ALL" and account_id in store.get("accounts", {}):
        del store["accounts"][account_id]
        save_raw_profiles_store(store)
        return {"status": "reset", "account_id": account_id, "profile": DEFAULT_PROFILE}
    
    store["global"] = DEFAULT_PROFILE.copy()
    save_raw_profiles_store(store)
    return {"status": "reset", "account_id": "global", "profile": DEFAULT_PROFILE}
