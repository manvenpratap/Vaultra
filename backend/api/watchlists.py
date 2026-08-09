"""Watchlist API for managing multiple custom watchlists and automatic smart watchlists."""
from __future__ import annotations
import os
import json
import logging
import time
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/watchlists", tags=["Watchlists"])
WATCHLISTS_FILE = os.path.expanduser("~/.omnitrader_watchlists.json")

class WatchlistCreateRequest(BaseModel):
    name: str
    symbols: Optional[List[str]] = []

class SymbolAddRequest(BaseModel):
    symbol: str

def load_custom_watchlists() -> List[Dict[str, Any]]:
    if os.path.exists(WATCHLISTS_FILE):
        try:
            with open(WATCHLISTS_FILE, "r") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading watchlists file: {e}")
    
    # Default custom watchlists
    return [
        {
            "id": "wl_custom_1",
            "name": "🔥 Top NIFTY Favorites",
            "is_auto": False,
            "symbols": ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK"]
        },
        {
            "id": "wl_custom_2",
            "name": "⚡ Tech & Growth",
            "is_auto": False,
            "symbols": ["TCS", "INFY", "WIPRO", "HCLTECH", "TECHM"]
        }
    ]

def save_custom_watchlists(watchlists: List[Dict[str, Any]]):
    with open(WATCHLISTS_FILE, "w") as f:
        json.dump(watchlists, f, indent=2)

@router.get("/")
async def get_all_watchlists(request: Request):
    # 1. Automatic Watchlist: Family Holdings (auto-populated from live portfolio)
    pm = request.app.state.portfolio_manager
    holdings = await pm.get_consolidated_holdings()
    holding_symbols = [h["symbol"] for h in holdings]
    
    auto_holdings = {
        "id": "auto_holdings",
        "name": "🛡️ Auto: Family Holdings",
        "is_auto": True,
        "description": "Automatically synced from all connected family Zerodha & Upstox accounts",
        "symbols": holding_symbols if holding_symbols else ["RELIANCE", "TCS", "ELGIEQUIP", "EMCURE", "GUFICBIO"]
    }

    # 2. Automatic Watchlist: Index Benchmarks
    auto_indices = {
        "id": "auto_indices",
        "name": "📊 Auto: Index Benchmarks",
        "is_auto": True,
        "description": "NSE & BSE benchmark market indices",
        "symbols": ["NIFTY 50", "BANKNIFTY", "RELIANCE", "TCS", "HDFCBANK", "INFY"]
    }

    # 3. Custom Watchlists
    custom = load_custom_watchlists()

    return {
        "watchlists": [auto_holdings, auto_indices] + custom
    }

@router.post("/")
async def create_watchlist(payload: WatchlistCreateRequest):
    custom = load_custom_watchlists()
    wl_id = f"wl_custom_{int(time.time())}"
    new_wl = {
        "id": wl_id,
        "name": payload.name.strip(),
        "is_auto": False,
        "symbols": [s.upper().strip() for s in payload.symbols if s.strip()]
    }
    custom.append(new_wl)
    save_custom_watchlists(custom)
    return {"status": "success", "watchlist": new_wl}

@router.post("/{watchlist_id}/symbols")
async def add_symbol(watchlist_id: str, payload: SymbolAddRequest):
    custom = load_custom_watchlists()
    for wl in custom:
        if wl["id"] == watchlist_id:
            if wl.get("is_auto"):
                raise HTTPException(status_code=400, detail="Cannot modify automatic watchlists")
            sym = payload.symbol.upper().strip()
            if sym not in wl["symbols"]:
                wl["symbols"].append(sym)
                save_custom_watchlists(custom)
            return {"status": "success", "watchlist": wl}
    raise HTTPException(status_code=404, detail="Watchlist not found")

@router.delete("/{watchlist_id}/symbols/{symbol}")
async def remove_symbol(watchlist_id: str, symbol: str):
    custom = load_custom_watchlists()
    for wl in custom:
        if wl["id"] == watchlist_id:
            if wl.get("is_auto"):
                raise HTTPException(status_code=400, detail="Cannot modify automatic watchlists")
            sym = symbol.upper().strip()
            if sym in wl["symbols"]:
                wl["symbols"].remove(sym)
                save_custom_watchlists(custom)
            return {"status": "success", "watchlist": wl}
    raise HTTPException(status_code=404, detail="Watchlist not found")

@router.delete("/{watchlist_id}")
async def delete_watchlist(watchlist_id: str):
    custom = load_custom_watchlists()
    filtered = [wl for wl in custom if wl["id"] != watchlist_id]
    if len(filtered) == len(custom):
        raise HTTPException(status_code=404, detail="Watchlist not found")
    save_custom_watchlists(filtered)
    return {"status": "success", "message": "Watchlist deleted"}
