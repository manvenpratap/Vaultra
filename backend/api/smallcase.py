"""Smallcase REST API Endpoints."""
from __future__ import annotations
from fastapi import APIRouter, Request, HTTPException, Query
from pydantic import BaseModel
from typing import List, Optional

router = APIRouter(prefix="/api/smallcase", tags=["smallcase"])

class SmallcaseExecuteRequest(BaseModel):
    smallcase_id: str
    account_ids: List[str]
    multiplier: int = 1

class SmallcaseConnectRequest(BaseModel):
    broker: str = "ZERODHA"
    auth_token: Optional[str] = None

class SmallcaseAddHoldingRequest(BaseModel):
    smallcase_name: str
    account_id: str
    invested_amount: float
    current_value: float

@router.get("/status")
async def get_smallcase_status(request: Request):
    """Returns Smallcase Gateway session & authentication status."""
    smallcase_manager = request.app.state.smallcase_manager
    return smallcase_manager.get_status()

@router.post("/connect")
async def connect_smallcase_gateway(payload: SmallcaseConnectRequest, request: Request):
    """Authenticates Smallcase Gateway via Broker SSO session."""
    smallcase_manager = request.app.state.smallcase_manager
    return smallcase_manager.connect(broker=payload.broker, auth_token=payload.auth_token)

@router.post("/disconnect")
async def disconnect_smallcase_gateway(request: Request):
    """Disconnects & logs out Smallcase Gateway session."""
    smallcase_manager = request.app.state.smallcase_manager
    return smallcase_manager.disconnect()

@router.get("/baskets")
async def get_smallcase_baskets(request: Request):
    """Returns Smallcase thematic basket catalog."""
    smallcase_manager = request.app.state.smallcase_manager
    return smallcase_manager.get_baskets()

@router.get("/investments")
async def get_smallcase_investments(
    request: Request,
    account_id: Optional[str] = Query(None, description="Optional account ID filter")
):
    """Returns user's authentic Smallcase holdings directly."""
    smallcase_manager = request.app.state.smallcase_manager
    return await smallcase_manager.get_investments(account_id)

@router.post("/add-holding")
async def add_smallcase_holding(payload: SmallcaseAddHoldingRequest, request: Request):
    """Allows adding a custom Smallcase account holding directly."""
    smallcase_manager = request.app.state.smallcase_manager
    return smallcase_manager.add_custom_holding(
        smallcase_name=payload.smallcase_name,
        account_id=payload.account_id,
        invested_amount=payload.invested_amount,
        current_value=payload.current_value
    )

@router.post("/execute")
async def execute_smallcase_basket(payload: SmallcaseExecuteRequest, request: Request):
    """Executes a Smallcase thematic basket across specified family accounts."""
    smallcase_manager = request.app.state.smallcase_manager
    try:
        res = await smallcase_manager.execute_smallcase(
            smallcase_id=payload.smallcase_id,
            account_ids=payload.account_ids,
            multiplier=payload.multiplier
        )
        return res
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
