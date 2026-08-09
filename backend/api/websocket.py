"""WebSocket API."""
from __future__ import annotations
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Request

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
            # Handle incoming msgs if needed
    except WebSocketDisconnect:
        broadcaster.disconnect(websocket)
