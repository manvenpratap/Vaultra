"""Accounts API supporting full frontend CRUD and credential management."""
from __future__ import annotations
import os
import re
import logging
from typing import Dict, Optional
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel, Field
from config import AccountConfig
from auth.security_guards import validate_proxy_url, validate_safe_identifier

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/accounts", tags=["Accounts"])

_AVATAR_RE = re.compile(r"^data:image/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$", re.IGNORECASE)


def _validate_avatar_url(raw: Optional[str]) -> str:
    avatar = (raw or "").strip()
    if not avatar:
        return ""
    if len(avatar) > 512_000:
        raise HTTPException(status_code=400, detail="Avatar image payload too large (max ~380KB)")
    if not _AVATAR_RE.match(avatar):
        raise HTTPException(status_code=400, detail="Avatar must be a base64 JPEG, PNG, or WebP data URL")
    return avatar


class AccountCreateUpdateRequest(BaseModel):
    account_id: Optional[str] = None
    user_id: str = Field(..., description="Zerodha User ID or Upstox Client ID")
    password: str = Field(..., description="Account Password or Upstox Secret")
    totp_secret: str = Field(..., description="2FA Base32 TOTP Secret Key")
    broker: str = Field(..., description="zerodha or upstox")
    label: str = Field(..., description="Account label (e.g., Father, Mother, Self)")
    allocation_weight: Optional[float] = Field(None, description="Optional capital allocation weight (0.0 to 1.0)")
    proxy_url: Optional[str] = Field("", description="Optional Static Proxy URL (e.g. http://user:pass@static-ip:port)")
    avatar_url: Optional[str] = Field(None, description="Optional profile photo data URL")

class AvatarUpdateRequest(BaseModel):
    avatar_url: str = Field("", description="Base64 data URL or empty string to clear")

class WeightsUpdateRequest(BaseModel):
    weights: Dict[str, float]

@router.get("/")
async def list_accounts(request: Request):
    token_manager = request.app.state.token_manager
    accounts_status = token_manager.get_account_status()

    # Enrich accounts with live holdings & dynamic percentage allocation
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        try:
            analysis = await pm.get_family_portfolio_analysis()
            breakdowns_list = analysis.get("accounts_breakdown") or analysis.get("account_breakdown") or []
            breakdowns = {}
            for a in breakdowns_list:
                if a.get("account_id"):
                    breakdowns[a["account_id"]] = a
                if a.get("user_id"):
                    breakdowns[a["user_id"]] = a

            total_holdings = sum(
                (a.get("stock_value", 0.0) + a.get("mf_value", 0.0))
                for a in breakdowns_list
            )
            total_wealth = analysis.get("family_total_value", 0.0)

            # Check if all accounts have identical legacy/default weights (e.g. 0.2, 0.25, or 0.0)
            raw_weights = [acc.get("allocation_weight") for acc in accounts_status]
            is_legacy_default = (
                not getattr(token_manager, "has_custom_weights", False)
                and (
                    len(set(round(w, 2) for w in raw_weights if w is not None)) <= 1
                    or all(w is None or w <= 0.0 for w in raw_weights)
                )
            )

            # First pass: populate raw values
            for acc in accounts_status:
                acc_id = acc.get("account_id")
                u_id = acc.get("user_id")
                b = breakdowns.get(acc_id) or breakdowns.get(u_id) or {}
                stock_val = round(float(b.get("stock_value") or 0.0), 2)
                mf_val = round(float(b.get("mf_value") or 0.0), 2)
                cash_val = round(float(b.get("cash_balance") or 0.0), 2)
                holdings_val = round(stock_val + mf_val, 2)
                total_val = round(float(b.get("total_account_value") or (holdings_val + cash_val)), 2)

                acc["stock_value"] = stock_val
                acc["mf_value"] = mf_val
                acc["holdings_value"] = holdings_val
                acc["cash_balance"] = cash_val
                acc["total_account_value"] = total_val
                acc["sips_count"] = b.get("sips_count", 0)
                acc["sip_commitment"] = round(float(b.get("monthly_sip_commitment") or b.get("sip_commitment") or 0.0), 2)
                acc["monthly_sip_commitment"] = round(float(b.get("monthly_sip_commitment") or b.get("sip_commitment") or 0.0), 2)
                acc["periodic_sip_commitment"] = round(float(b.get("periodic_sip_commitment") or 0.0), 2)
                acc["has_weekly_sip"] = bool(b.get("has_weekly_sip", False))

            # Compute total holdings across accounts if total_holdings is 0
            if total_holdings <= 0:
                total_holdings = sum(acc.get("holdings_value", 0.0) for acc in accounts_status)
            if total_wealth <= 0:
                total_wealth = sum(acc.get("total_account_value", 0.0) for acc in accounts_status)

            # Second pass: calculate dynamic holdings allocation percentage
            for acc in accounts_status:
                acc_id = acc.get("account_id")
                holdings_val = acc.get("holdings_value", 0.0)
                total_val = acc.get("total_account_value", 0.0)
                holdings_pct = round((holdings_val / total_holdings * 100), 2) if total_holdings > 0 else 0.0
                wealth_pct = round((total_val / total_wealth * 100), 2) if total_wealth > 0 else 0.0

                acc["holdings_allocation_pct"] = holdings_pct
                acc["wealth_allocation_pct"] = wealth_pct

                if is_legacy_default:
                    derived_weight = round(holdings_pct / 100.0, 4)
                    acc["allocation_weight"] = derived_weight
                    if acc_id in token_manager.configs:
                        token_manager.configs[acc_id].allocation_weight = derived_weight
                    if acc_id in token_manager.clients:
                        token_manager.clients[acc_id].config.allocation_weight = derived_weight
        except Exception as e:
            logger.error(f"Error enriching accounts with holdings: {e}")

    return accounts_status

@router.get("/health")
async def get_session_health(request: Request):
    token_manager = request.app.state.token_manager
    return await token_manager.check_session_health()


@router.post("/")
@router.post("/save")
async def save_account(payload: AccountCreateUpdateRequest, request: Request):
    token_manager = request.app.state.token_manager

    try:
        clean_broker = validate_safe_identifier(payload.broker, "broker", max_len=24, ascii_strict=True).lower()
        if clean_broker not in {"zerodha", "upstox"}:
            raise ValueError("Unsupported broker")
        clean_user_id = validate_safe_identifier(payload.user_id, "user_id", max_len=48, ascii_strict=True)
        clean_label = validate_safe_identifier(payload.label, "label", max_len=64, ascii_strict=False)
        acc_id = (
            validate_safe_identifier(payload.account_id, "account_id", max_len=80, ascii_strict=True)
            if payload.account_id
            else f"{clean_broker}_{clean_user_id}"
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))

    # Block case-insensitive / NFKC alias shadowing distinct existing vaults
    if not payload.account_id:
        for existing_id in token_manager.configs:
            if existing_id.lower() == acc_id.lower() and existing_id != acc_id:
                raise HTTPException(status_code=409, detail="Account identifier conflicts with an existing vault")

    # Retain existing password/totp if empty on update
    existing_client = token_manager.get_client(acc_id)

    pwd = payload.password.strip()
    totp = payload.totp_secret.strip()
    try:
        proxy = validate_proxy_url(payload.proxy_url)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    if existing_client:
        if not pwd:
            pwd = getattr(existing_client.config, "password", "")
        if not totp:
            totp = getattr(existing_client.config, "totp_secret", "")
        if not proxy and hasattr(existing_client.config, "proxy_url"):
            proxy = getattr(existing_client.config, "proxy_url", "")

    alloc_weight = float(payload.allocation_weight) if payload.allocation_weight is not None else (
        getattr(existing_client.config, "allocation_weight", 0.0) if existing_client else 0.0
    )
    avatar = _validate_avatar_url(payload.avatar_url) if payload.avatar_url is not None else (
        getattr(existing_client.config, "avatar_url", "") if existing_client else ""
    )

    config = AccountConfig(
        account_id=acc_id,
        user_id=clean_user_id,
        password=pwd,
        totp_secret=totp,
        broker=clean_broker,
        label=clean_label,
        allocation_weight=alloc_weight,
        proxy_url=proxy,
        avatar_url=avatar
    )

    success = await token_manager.add_or_update_account(config)

    return {
        "status": "success" if success else "warning",
        "message": (
            f"Account '{config.label}' saved and authenticated."
            if success
            else f"Account '{config.label}' saved locally (broker connection not verified)."
        ),
        "account": {
            "account_id": config.account_id,
            "broker": config.broker,
            "label": config.label,
            "allocation_weight": config.allocation_weight,
            "avatar_url": config.avatar_url,
            "is_authenticated": success
        }
    }

@router.patch("/{account_id}/avatar")
async def update_account_avatar(account_id: str, payload: AvatarUpdateRequest, request: Request):
    from config import save_accounts
    token_manager = request.app.state.token_manager
    cfg = token_manager.configs.get(account_id)
    if not cfg:
        raise HTTPException(status_code=404, detail=f"Account {account_id} not found")
    avatar = _validate_avatar_url(payload.avatar_url)
    cfg.avatar_url = avatar
    client = token_manager.clients.get(account_id)
    if client and hasattr(client, "config") and client.config:
        client.config.avatar_url = avatar
    token_manager._health_cache = None
    save_accounts(list(token_manager.configs.values()))
    return {"status": "success", "account_id": account_id, "avatar_url": avatar}

@router.post("/test-credentials")
async def test_credentials(payload: AccountCreateUpdateRequest, request: Request):
    from brokers.zerodha import ZerodhaClient
    from brokers.upstox import UpstoxClient

    token_manager = request.app.state.token_manager
    try:
        clean_broker = validate_safe_identifier(payload.broker, "broker", max_len=24, ascii_strict=True).lower()
        clean_user_id = validate_safe_identifier(payload.user_id, "user_id", max_len=48, ascii_strict=True)
        clean_label = validate_safe_identifier(payload.label, "label", max_len=64, ascii_strict=False)
        acc_id = (
            validate_safe_identifier(payload.account_id, "account_id", max_len=80, ascii_strict=True)
            if payload.account_id
            else f"{clean_broker}_{clean_user_id}"
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))

    existing_client = token_manager.get_client(acc_id)
    pwd = payload.password.strip()
    totp = payload.totp_secret.strip()
    if existing_client:
        if not pwd:
            pwd = getattr(existing_client.config, "password", "")
        if not totp:
            totp = getattr(existing_client.config, "totp_secret", "")

    alloc_weight = float(payload.allocation_weight) if payload.allocation_weight is not None else 0.0

    try:
        proxy = validate_proxy_url(payload.proxy_url)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    if existing_client and not proxy and hasattr(existing_client.config, "proxy_url"):
        proxy = getattr(existing_client.config, "proxy_url", "")

    config = AccountConfig(
        account_id=acc_id,
        user_id=clean_user_id,
        password=pwd,
        totp_secret=totp,
        broker=clean_broker,
        label=clean_label,
        allocation_weight=alloc_weight,
        proxy_url=proxy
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
@router.post("/{account_id}/reauthenticate")
async def reconnect_account(account_id: str, request: Request):
    token_manager = request.app.state.token_manager
    client = token_manager.get_client(account_id)
    if not client:
        raise HTTPException(status_code=404, detail="Account not found")

    # Authenticate using stored encrypted vault credentials (respecting retry limit)
    success = await token_manager.reauthenticate_account(account_id)
    auth_err = getattr(client, "_last_auth_error", "")
    client_label = getattr(getattr(client, "config", None), "label", getattr(client, "account_id", account_id))
    attempts = getattr(token_manager, "_reauth_attempts", {}).get(account_id, 0)
    max_retries = getattr(token_manager, "MAX_REAUTH_ATTEMPTS", 3)
    msg = (
        f"Broker session for '{client_label}' auto-restored via encrypted local vault credentials."
        if success else
        (f"Failed to restore session for '{client_label}': {auth_err}" if auth_err else f"Failed to restore session for '{client_label}'. Token may be expired.")
    )
    return {
        "status": "success" if success else "failed",
        "account_id": account_id,
        "label": client_label,
        "is_authenticated": success,
        "auth_error": auth_err,
        "reauth_attempts": attempts,
        "max_retries_reached": attempts >= max_retries,
        "message": msg
    }

@router.post("/reconnect-all")
@router.post("/reauthenticate-all")
async def reconnect_all_accounts(request: Request):
    token_manager = request.app.state.token_manager
    results = await token_manager.reauthenticate_all()
    all_success = all(results.values()) if results else True
    failed = [acc_id for acc_id, ok in results.items() if not ok]
    attempts_map = getattr(token_manager, "_reauth_attempts", {})
    max_retries = getattr(token_manager, "MAX_REAUTH_ATTEMPTS", 3)
    any_limit_reached = any(attempts_map.get(acc_id, 0) >= max_retries for acc_id in failed)

    if all_success:
        msg = "All broker sessions auto-restored using locally saved encrypted credentials."
    elif any_limit_reached:
        msg = f"Reconnection stopped: Retry limit reached ({max_retries}/{max_retries}) for disconnected accounts. Token expired - manual renewal required in Vaults."
    else:
        msg = f"Restored {len(results) - len(failed)} of {len(results)} sessions. {len(failed)} session(s) failed authentication (tokens may have expired)."

    return {
        "status": "success" if all_success else ("failed" if not any(results.values()) else "partial"),
        "reauthenticated_results": results,
        "failed_accounts": failed,
        "accounts": token_manager.get_account_status(),
        "max_retries_reached": any_limit_reached,
        "message": msg
    }

@router.post("/reset-reconnect-attempts")
async def reset_reconnect_attempts(request: Request):
    token_manager = request.app.state.token_manager
    token_manager.reset_reauth_attempts()
    return {"status": "success", "message": "Reconnection retry attempts reset."}

@router.post("/weights")
async def update_weights(payload: WeightsUpdateRequest, request: Request):
    token_manager = request.app.state.token_manager
    token_manager.update_allocation_weights(payload.weights)
    return {"status": "success", "message": "Allocation weights updated."}


# ── Upstox Static IP & Proxy Management Endpoints ──────────────────────────

class ProxyTestRequest(BaseModel):
    proxy_url: str = Field(..., description="Proxy URL to test (e.g. http://user:pass@host:port)")

class UpstoxIpRegisterRequest(BaseModel):
    account_id: Optional[str] = None
    access_token: Optional[str] = None
    primary_ip: str = Field(..., description="Primary static IP address")
    secondary_ip: Optional[str] = Field("", description="Optional secondary static IP address")
    proxy_url: Optional[str] = None

class UpstoxTokenInspectRequest(BaseModel):
    token: Optional[str] = None
    account_id: Optional[str] = None

class UpstoxExchangeCodeRequest(BaseModel):
    code: str = Field(..., description="Authorization code from Upstox redirect URL")
    client_id: str = Field(..., description="Upstox API Key")
    client_secret: str = Field(..., description="Upstox API Secret")
    redirect_uri: str = Field(..., description="Registered Redirect URI")
    account_id: Optional[str] = None
    proxy_url: Optional[str] = None

@router.post("/upstox/test-proxy")
async def api_test_proxy(payload: ProxyTestRequest):
    """Test connecting through a proxy URL to measure latency and verify public egress IP."""
    from brokers.upstox import test_proxy_egress
    import asyncio
    res = await asyncio.to_thread(test_proxy_egress, payload.proxy_url.strip())
    return res

@router.get("/upstox/network-diagnostic")
async def api_upstox_network_diagnostic(request: Request, account_id: Optional[str] = None, proxy_url: Optional[str] = None):
    """Diagnose current public egress IP vs Upstox registered static IP."""
    from brokers.upstox import _get_public_ip, test_proxy_egress, UpstoxClient
    import asyncio

    local_ip = await asyncio.to_thread(_get_public_ip)
    proxy_to_test = proxy_url or os.getenv("UPSTOX_PROXY") or ""

    token_manager = request.app.state.token_manager
    client = token_manager.get_client(account_id) if account_id else None
    if client and hasattr(client, "config") and getattr(client.config, "proxy_url", ""):
        proxy_to_test = client.config.proxy_url

    proxy_result = None
    active_egress_ip = local_ip
    if proxy_to_test:
        proxy_result = await asyncio.to_thread(test_proxy_egress, proxy_to_test)
        if proxy_result.get("success"):
            active_egress_ip = proxy_result.get("egress_ip") or local_ip

    registered_ip_data = None
    if client and isinstance(client, UpstoxClient):
        registered_ip_data = await client.get_registered_static_ip()

    return {
        "local_broadband_ip": local_ip,
        "active_egress_ip": active_egress_ip,
        "proxy_configured": bool(proxy_to_test),
        "proxy_test": proxy_result,
        "upstox_registered_ip": registered_ip_data
    }

@router.get("/upstox/registered-ip")
async def api_get_upstox_registered_ip(request: Request, account_id: str):
    """Query Upstox GET /v2/user/ip for a specific connected Upstox account."""
    from brokers.upstox import UpstoxClient
    token_manager = request.app.state.token_manager
    client = token_manager.get_client(account_id)
    if not client or not isinstance(client, UpstoxClient):
        raise HTTPException(status_code=404, detail="Upstox account not found")
    res = await client.get_registered_static_ip()
    return res

@router.post("/upstox/register-ip")
async def api_register_upstox_ip(payload: UpstoxIpRegisterRequest, request: Request):
    """Register primary and optional secondary static IP with Upstox via PUT /v2/user/ip."""
    from brokers.upstox import UpstoxClient
    token_manager = request.app.state.token_manager

    client = None
    if payload.account_id:
        client = token_manager.get_client(payload.account_id)

    if not client and payload.access_token:
        # Create ad-hoc client for direct registration
        cfg = AccountConfig(
            account_id="adhoc_upstox",
            user_id="adhoc",
            password=payload.access_token.strip(),
            totp_secret="",
            broker="upstox",
            label="Adhoc Upstox",
            proxy_url=payload.proxy_url or ""
        )
        client = UpstoxClient(cfg)

    if not client or not isinstance(client, UpstoxClient):
        raise HTTPException(status_code=400, detail="Valid Upstox account or access_token required")

    res = await client.update_registered_static_ip(payload.primary_ip, payload.secondary_ip)
    return res


@router.post("/upstox/inspect-token")
async def api_inspect_upstox_token(payload: UpstoxTokenInspectRequest, request: Request):
    """Inspect an Upstox JWT token payload to check if it is an Analytics (Read-Only) or Interactive Trading token."""
    from brokers.upstox import inspect_token_payload, UpstoxClient
    tok = (payload.token or "").strip()
    if not tok and payload.account_id:
        token_manager = request.app.state.token_manager
        client = token_manager.get_client(payload.account_id)
        if client and isinstance(client, UpstoxClient):
            tok = client.clean_token
    if not tok:
        raise HTTPException(status_code=400, detail="Token or account_id required")
    return inspect_token_payload(tok)


@router.post("/upstox/exchange-code")
async def api_exchange_upstox_code(payload: UpstoxExchangeCodeRequest, request: Request):
    """Exchange Upstox OAuth authorization code for a daily interactive trading access token."""
    from brokers.upstox import exchange_upstox_auth_code_sync
    import urllib.error
    import json
    import asyncio

    proxy_url = payload.proxy_url or os.getenv("UPSTOX_PROXY") or ""
    try:
        res = await asyncio.to_thread(
            exchange_upstox_auth_code_sync,
            code=payload.code,
            client_id=payload.client_id,
            client_secret=payload.client_secret,
            redirect_uri=payload.redirect_uri,
            proxy_url=proxy_url
        )
    except urllib.error.HTTPError as he:
        try:
            err_json = json.loads(he.read().decode("utf-8"))
            detail = err_json.get("errors", [{}])[0].get("message") or f"Upstox HTTP {he.code}"
        except Exception:
            detail = f"Upstox HTTP {he.code}"
        raise HTTPException(status_code=he.code if he.code in (400, 401, 403) else 500, detail=detail)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OAuth exchange failed: {e}")

    access_token = res.get("access_token")
    if not access_token:
        errors = res.get("errors") or []
        msg = errors[0].get("message") if errors else "Failed to obtain access token from Upstox"
        raise HTTPException(status_code=400, detail=msg)

    # If account_id provided, update account's stored token
    if payload.account_id:
        token_manager = request.app.state.token_manager
        cfg = token_manager.configs.get(payload.account_id)
        if cfg:
            cfg.password = access_token
            from auth.credential_vault import vault
            from config import _get_accounts_file
            try:
                fpath = _get_accounts_file()
                if os.path.exists(fpath):
                    with open(fpath, "r") as f:
                        acc_list = json.load(f)
                    for item in acc_list:
                        if item.get("account_id") == payload.account_id:
                            item["encrypted_password"] = vault.encrypt(access_token)
                    with open(fpath, "w") as f:
                        json.dump(acc_list, f, indent=2)
                token_manager.load_accounts()
            except Exception as e:
                logger.warning(f"Failed to persist updated Upstox token to disk: {e}")

    return {
        "status": "success",
        "access_token": access_token,
        "user_id": res.get("user_id"),
        "user_name": res.get("user_name"),
        "email": res.get("email"),
        "is_active": res.get("is_active", True)
    }


@router.get("/upstox/kill-switch")
async def get_upstox_kill_switch(request: Request):
    """Retrieve SEBI Kill Switch status across trading segments for connected Upstox accounts."""
    orchestrator = getattr(request.app.state, 'orchestrator', None)
    if not orchestrator:
        raise HTTPException(status_code=503, detail="Orchestrator unavailable")
    upstox_client = None
    for c in orchestrator.clients:
        if getattr(c, 'broker_name', '') == 'upstox':
            upstox_client = c
            break
    if not upstox_client or not hasattr(upstox_client, 'get_kill_switch'):
        return {"status": "success", "segments": []}
    segments = await upstox_client.get_kill_switch()
    return {"status": "success", "account_id": upstox_client.account_id, "segments": segments}


@router.post("/upstox/kill-switch")
async def set_upstox_kill_switch(request: Request):
    """Toggle SEBI Kill Switch (ENABLE or DISABLE) for Upstox segments."""
    orchestrator = getattr(request.app.state, 'orchestrator', None)
    if not orchestrator:
        raise HTTPException(status_code=503, detail="Orchestrator unavailable")
    upstox_client = next((c for c in orchestrator.clients if getattr(c, 'broker_name', '') == 'upstox'), None)
    if not upstox_client or not hasattr(upstox_client, 'set_kill_switch'):
        raise HTTPException(status_code=400, detail="No active Upstox account found")

    body = await request.json()
    updates = body.get("updates", [])
    if not updates or not isinstance(updates, list):
        raise HTTPException(status_code=400, detail="Missing or invalid updates array")

    res = await upstox_client.set_kill_switch(updates)
    return {"status": "success", "result": res}


@router.post("/upstox/positions/exit")
async def exit_upstox_positions(request: Request, segment: Optional[str] = None, tag: Optional[str] = None):
    """Emergency positions exit flusher via Upstox POST /order/positions/exit."""
    orchestrator = getattr(request.app.state, 'orchestrator', None)
    if not orchestrator:
        raise HTTPException(status_code=503, detail="Orchestrator unavailable")
    upstox_client = next((c for c in orchestrator.clients if getattr(c, 'broker_name', '') == 'upstox'), None)
    if not upstox_client or not hasattr(upstox_client, 'exit_positions'):
        raise HTTPException(status_code=400, detail="No active Upstox account found")

    res = await upstox_client.exit_positions(segment=segment, tag=tag)
    return {"status": "success", "result": res}


@router.post("/upstox/panic-kill")
async def upstox_panic_kill(request: Request):
    """
    1-Click Emergency Panic Flusher & Segment Freeze:
    1. Flushes and squares off all open positions immediately with Market Price Protection (MPP).
    2. Engages SEBI Kill Switch to lock F&O and Equity segments.
    """
    orchestrator = getattr(request.app.state, 'orchestrator', None)
    if not orchestrator:
        raise HTTPException(status_code=503, detail="Orchestrator unavailable")
    upstox_client = next((c for c in orchestrator.clients if getattr(c, 'broker_name', '') == 'upstox'), None)
    if not upstox_client:
        raise HTTPException(status_code=400, detail="No active Upstox account found")

    # Step 1: Exit all positions
    exit_res = await upstox_client.exit_positions()

    # Step 2: Toggle kill switch for active F&O segments
    kill_updates = [
        {"segment": "NSE_FO", "action": "DISABLE"},
        {"segment": "BSE_FO", "action": "DISABLE"},
    ]
    kill_res = await upstox_client.set_kill_switch(kill_updates)

    return {
        "status": "success",
        "action": "PANIC_KILL_ENGAGED",
        "position_exit": exit_res,
        "kill_switch": kill_res,
        "message": "Emergency positions exit submitted and F&O segments locked."
    }





