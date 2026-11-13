"""WebSocket API."""
from __future__ import annotations
import json
import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

logger = logging.getLogger(__name__)

router = APIRouter(tags=["WebSocket"])

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    broadcaster = websocket.app.state.market_broadcaster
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
            try:
                msg = json.loads(data)
                mtype = msg.get("type")
                if mtype == "sor_subscribe":
                    await broadcaster.subscribe_sor(websocket, msg)
                elif mtype == "sor_unsubscribe":
                    broadcaster.unsubscribe_sor(websocket)
            except Exception as pe:
                logger.debug(f"WebSocket client message parsing notice: {pe}")
    except WebSocketDisconnect:
        broadcaster.disconnect(websocket)
