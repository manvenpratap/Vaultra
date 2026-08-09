"""AI Signals API (Stub)."""
from __future__ import annotations
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/ai", tags=["AI"])

@router.post("/analyze/{symbol}")
async def analyze(symbol: str):
    return {"status": "coming_soon", "message": "AI analysis will be available in Phase 2"}

@router.get("/signals")
async def get_signals():
    return []

@router.post("/signals/{ticket_id}/approve")
async def approve_signal(ticket_id: str):
    raise HTTPException(status_code=404, detail="No AI signals in Phase 1")

@router.post("/signals/{ticket_id}/reject")
async def reject_signal(ticket_id: str):
    raise HTTPException(status_code=404, detail="No AI signals in Phase 1")
