"""WebSocket API."""
from __future__ import annotations
import json
import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from auth.security_guards import (
    MAX_WS_CONNECTIONS,
    MAX_WS_MESSAGE_BYTES,
    constant_time_equals,
    is_allowed_ws_origin,
    is_loopback_peer,
)

logger = logging.getLogger(__name__)

router = APIRouter(tags=["WebSocket"])

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    # Prevent Cross-Site WebSocket Hijacking (CSWSH) by validating handshake Origin
    origin = websocket.headers.get("origin")
    if not is_allowed_ws_origin(origin):
        logger.warning(f"Rejected WebSocket connection from untrusted Origin: {origin}")
        await websocket.close(code=1008)
        return

    peer_ip = websocket.client.host if websocket.client else ""
    if not is_loopback_peer(peer_ip):
        expected_tok = getattr(websocket.app.state, "lan_pair_token", "")
        auth_hdr = websocket.headers.get("authorization", "")
        bearer_tok = auth_hdr[7:].strip() if auth_hdr.lower().startswith("bearer ") else ""
        ws_tok = (
            websocket.query_params.get("pair_token", "").strip()
            or websocket.headers.get("x-vaultra-pair-token", "").strip()
            or bearer_tok
        )
        if not expected_tok or not constant_time_equals(ws_tok, expected_tok):
            logger.warning(f"Rejected WebSocket connection from unauthenticated LAN peer: {peer_ip}")
            await websocket.close(code=1008)
            return

    broadcaster = websocket.app.state.market_broadcaster
    if len(getattr(broadcaster, "active_connections", ())) >= MAX_WS_CONNECTIONS:
        await websocket.close(code=1008)
        return

    await broadcaster.connect(websocket)
    try:
        # Initial snapshot
        pm = websocket.app.state.portfolio_manager
        summary = await pm.get_portfolio_summary()
        await websocket.send_json({"type": "snapshot", "data": summary})

        while True:
            data = await websocket.receive_text()
            if not data:
                continue
            if len(data.encode("utf-8", errors="ignore")) > MAX_WS_MESSAGE_BYTES:
                logger.warning("Closed WebSocket connection after oversized message frame")
                await websocket.close(code=1009)
                broadcaster.disconnect(websocket)
                return
            try:
                msg = json.loads(data)
                if not isinstance(msg, dict):
                    continue
                mtype = msg.get("type")
                if mtype == "sor_subscribe":
                    await broadcaster.subscribe_sor(websocket, msg)
                elif mtype == "sor_unsubscribe":
                    broadcaster.unsubscribe_sor(websocket)
            except Exception as pe:
                logger.debug(f"WebSocket client message parsing notice: {pe}")
    except WebSocketDisconnect:
        broadcaster.disconnect(websocket)
