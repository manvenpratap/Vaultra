"""
api/watchlists.py — Watchlist Management API.
Supports automatic sync with live family holdings and custom user watchlists.
"""
import os
import json
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any

router = APIRouter(prefix="/api/watchlists", tags=["Watchlists"])

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
WATCHLISTS_FILE = os.path.join(DATA_DIR, "custom_watchlists.json")

class WatchlistSaveRequest(BaseModel):
    id: str
    name: str
    symbols: List[str]

def load_custom_watchlists(holding_symbols: List[str]) -> List[Dict[str, Any]]:
    if os.path.exists(WATCHLISTS_FILE):
        try:
            with open(WATCHLISTS_FILE, "r") as f:
                return json.load(f)
        except Exception:
            pass
    
    # Dynamic custom watchlists derived from holdings if available
    top_symbols = holding_symbols[:5] if holding_symbols else ["NIFTY 50", "BANKNIFTY"]
    tech_symbols = [s for s in holding_symbols if s in ("TCS", "INFY", "WIPRO", "HCLTECH", "TECHM", "LTIM")]
    if not tech_symbols:
        tech_symbols = top_symbols[:3]

    return [
        {
            "id": "wl_custom_1",
            "name": "🔥 Primary Watchlist",
            "is_auto": False,
            "symbols": top_symbols
        },
        {
            "id": "wl_custom_2",
            "name": "⚡ Tech & Growth Sector",
            "is_auto": False,
            "symbols": tech_symbols
        }
    ]

def save_custom_watchlists(watchlists: List[Dict[str, Any]]):
    os.makedirs(DATA_DIR, exist_ok=True)
    with open(WATCHLISTS_FILE, "w") as f:
        json.dump(watchlists, f, indent=2)

@router.get("/")
async def get_all_watchlists(request: Request):
    # 1. Automatic Watchlist: Family Holdings (auto-populated from live portfolio)
    pm = getattr(request.app.state, 'portfolio_manager', None)
    holdings = await pm.get_consolidated_holdings() if pm and hasattr(pm, 'get_consolidated_holdings') else []
    holding_symbols = [
        h.get("symbol") or h.get("tradingsymbol")
        for h in holdings
        if h.get("symbol") or h.get("tradingsymbol")
    ]
    
    auto_holdings = {
        "id": "auto_holdings",
        "name": "🛡️ Auto: Family Holdings",
        "is_auto": True,
        "description": "Automatically synced from all connected family broker accounts",
        "symbols": holding_symbols
    }

    # 2. Automatic Watchlist: Index Benchmarks
    auto_indices = {
        "id": "auto_indices",
        "name": "📊 Auto: Index Benchmarks",
        "is_auto": True,
        "description": "NSE & BSE benchmark market indices",
        "symbols": ["NIFTY 50", "BANKNIFTY", "NIFTY IT", "NIFTY PHARMA"]
    }

    # 3. Custom Watchlists
    custom = load_custom_watchlists(holding_symbols)

    return {
        "watchlists": [auto_holdings, auto_indices] + custom
    }

@router.post("/save")
async def save_watchlist(req: WatchlistSaveRequest):
    custom = load_custom_watchlists([])
    updated = False
    for wl in custom:
        if wl["id"] == req.id:
            wl["name"] = req.name
            wl["symbols"] = req.symbols
            updated = True
            break
    if not updated:
        custom.append({
            "id": req.id,
            "name": req.name,
            "is_auto": False,
            "symbols": req.symbols
        })
    save_custom_watchlists(custom)
    return {"status": "success", "message": "Watchlist saved successfully"}

@router.delete("/{wl_id}")
async def delete_watchlist(wl_id: str):
    custom = load_custom_watchlists([])
    custom = [wl for wl in custom if wl["id"] != wl_id]
    save_custom_watchlists(custom)
    return {"status": "success", "message": "Watchlist deleted"}
