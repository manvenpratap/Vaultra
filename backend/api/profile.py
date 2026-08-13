"""
backend/api/profile.py

Investment Profile API — stores user's investment personality locally.
Profile is saved to ~/.vaultra_profile.json (outside git).
"""
from __future__ import annotations
import json
import os
import logging
from typing import Optional
from pydantic import BaseModel
from fastapi import APIRouter

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/profile", tags=["Investment Profile"])

PROFILE_PATH = os.path.expanduser("~/.vaultra_profile.json")

DEFAULT_PROFILE = {
    "goal": "WEALTH_CREATION",
    "horizon": "5-10 YEARS",
    "risk_reaction": "HOLD_STEADY",
    "sector_preference": "DIVERSIFIED",
    "sip_budget": "25K-1L",
    "risk_tolerance": "MODERATE",
    "completed": False,
    "version": 1
}


class InvestmentProfile(BaseModel):
    goal: str = "WEALTH_CREATION"
    horizon: str = "5-10 YEARS"
    risk_reaction: str = "HOLD_STEADY"
    sector_preference: str = "DIVERSIFIED"
    sip_budget: str = "25K-1L"
    risk_tolerance: str = "MODERATE"
    completed: bool = False
    version: int = 1


def load_profile() -> dict:
    """Load profile from disk, falling back to defaults."""
    try:
        if os.path.exists(PROFILE_PATH):
            with open(PROFILE_PATH, "r") as f:
                data = json.load(f)
                return {**DEFAULT_PROFILE, **data}
    except Exception as e:
        logger.warning(f"Could not load investment profile: {e}")
    return DEFAULT_PROFILE.copy()


def save_profile(profile: dict) -> None:
    """Persist profile to disk."""
    with open(PROFILE_PATH, "w") as f:
        json.dump(profile, f, indent=2)


@router.get("")
async def get_profile():
    """Return the current investment profile."""
    return load_profile()


@router.post("")
async def update_profile(profile: InvestmentProfile):
    """Save updated investment profile to disk."""
    data = profile.model_dump()
    data["completed"] = True
    save_profile(data)
    return {"status": "saved", "profile": data}


@router.delete("")
async def reset_profile():
    """Reset profile to defaults."""
    save_profile(DEFAULT_PROFILE.copy())
    return {"status": "reset", "profile": DEFAULT_PROFILE}
