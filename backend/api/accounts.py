"""Accounts API supporting full frontend CRUD and credential management."""
from __future__ import annotations
from typing import Dict, Any, Optional
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel, Field
from config import AccountConfig

router = APIRouter(prefix="/api/accounts", tags=["Accounts"])

class AccountCreateUpdateRequest(BaseModel):
    account_id: Optional[str] = None
    user_id: str = Field(..., description="Zerodha User ID or Upstox Client ID")
    password: str = Field(..., description="Account Password or Upstox Secret")
    totp_secret: str = Field(..., description="2FA Base32 TOTP Secret Key")
    broker: str = Field(..., description="zerodha or upstox")
    label: str = Field(..., description="Account label (e.g., Father, Mother, Self)")
    allocation_weight: float = Field(0.20, description="Capital allocation weight (0.0 to 1.0)")

class WeightsUpdateRequest(BaseModel):
    weights: Dict[str, float]

@router.get("/")
async def list_accounts(request: Request):
    token_manager = request.app.state.token_manager
    return token_manager.get_account_status()

@router.get("/health")
async def get_session_health(request: Request):
    token_manager = request.app.state.token_manager
    return await token_manager.check_session_health()


@router.post("/")
@router.post("/save")
async def save_account(payload: AccountCreateUpdateRequest, request: Request):
    token_manager = request.app.state.token_manager
    
    # Generate account_id if not supplied
    acc_id = payload.account_id or f"{payload.broker.lower()}_{payload.user_id.strip()}"
    
    config = AccountConfig(
        account_id=acc_id,
        user_id=payload.user_id.strip(),
        password=payload.password.strip(),
        totp_secret=payload.totp_secret.strip(),
        broker=payload.broker.lower(),
        label=payload.label.strip(),
        allocation_weight=float(payload.allocation_weight)
    )
    
    success = await token_manager.add_or_update_account(config)
    return {
        "status": "success" if success else "warning",
        "message": f"Account '{config.label}' saved and authenticated.",
        "account": {
            "account_id": config.account_id,
            "broker": config.broker,
            "label": config.label,
            "allocation_weight": config.allocation_weight,
            "is_authenticated": success
        }
    }

@router.post("/test-credentials")
async def test_credentials(payload: AccountCreateUpdateRequest, request: Request):
    from brokers.zerodha import ZerodhaClient
    from brokers.upstox import UpstoxClient
    
    acc_id = payload.account_id or f"{payload.broker.lower()}_{payload.user_id.strip()}"
    config = AccountConfig(
        account_id=acc_id,
        user_id=payload.user_id.strip(),
        password=payload.password.strip(),
        totp_secret=payload.totp_secret.strip(),
        broker=payload.broker.lower(),
        label=payload.label.strip(),
        allocation_weight=float(payload.allocation_weight)
    )

    if config.broker == "zerodha":
        client = ZerodhaClient(config)
    elif config.broker == "upstox":
        client = UpstoxClient(config)
    else:
        raise HTTPException(status_code=400, detail="Unsupported broker")

    success, message = await client.test_connection()
    return {
        "status": "success" if success else "failed",
        "message": message,
        "is_authenticated": success
    }

@router.delete("/{account_id}")
async def delete_account(account_id: str, request: Request):
    token_manager = request.app.state.token_manager
    success = token_manager.delete_account(account_id)
    if not success:
        raise HTTPException(status_code=404, detail="Account not found")
    return {"status": "success", "message": f"Account {account_id} deleted."}

@router.post("/{account_id}/reconnect")
async def reconnect_account(account_id: str, request: Request):
    token_manager = request.app.state.token_manager
    client = token_manager.get_client(account_id)
    if not client:
        raise HTTPException(status_code=404, detail="Account not found")
    success = await client.authenticate()
    return {"status": "success" if success else "failed", "is_authenticated": success}

@router.post("/reconnect-all")
async def reconnect_all_accounts(request: Request):
    token_manager = request.app.state.token_manager
    await token_manager.connect_all()
    return {"status": "success", "accounts": token_manager.get_account_status()}

@router.post("/weights")
async def update_weights(payload: WeightsUpdateRequest, request: Request):
    token_manager = request.app.state.token_manager
    token_manager.update_allocation_weights(payload.weights)
    return {"status": "success", "accounts": token_manager.get_account_status()}
