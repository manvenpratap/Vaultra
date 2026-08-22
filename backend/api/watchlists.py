"""
api/watchlists.py — Watchlist Management API.
Supports automatic sync with live family holdings, benchmark indices, sector presets, and custom user watchlists.
"""
import os
import json
import uuid
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any, Optional

router = APIRouter(prefix="/api/watchlists", tags=["Watchlists"])

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
WATCHLISTS_FILE = os.path.join(DATA_DIR, "custom_watchlists.json")

class WatchlistSaveRequest(BaseModel):
    id: Optional[str] = None
    name: str
    symbols: List[str] = []

class AddSymbolRequest(BaseModel):
    symbol: str

def get_default_custom_watchlists(holding_symbols: List[str]) -> List[Dict[str, Any]]:
    top_symbols = holding_symbols[:6] if holding_symbols else ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK"]
    
    return [
        {
            "id": "wl_custom_1",
            "name": "🔥 Primary Watchlist",
            "is_auto": False,
            "description": "High conviction personal watch list",
            "symbols": top_symbols
        },
        {
            "id": "wl_custom_tech",
            "name": "⚡ Tech & Growth",
            "is_auto": False,
            "description": "Indian IT titans & growth tech equities",
            "symbols": ["TCS", "INFY", "WIPRO", "HCLTECH", "TECHM", "LTIM"]
        },
        {
            "id": "wl_custom_banking",
            "name": "🏦 Banking & Financials",
            "is_auto": False,
            "description": "Tier-1 private & public banking leaders",
            "symbols": ["HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK", "BAJFINANCE"]
        }
    ]

def load_custom_watchlists(holding_symbols: List[str]) -> List[Dict[str, Any]]:
    if os.path.exists(WATCHLISTS_FILE):
        try:
            with open(WATCHLISTS_FILE, "r") as f:
                data = json.load(f)
                if isinstance(data, list) and len(data) > 0:
                    return data
        except Exception:
            pass
    
    defaults = get_default_custom_watchlists(holding_symbols)
    save_custom_watchlists(defaults)
    return defaults

def save_custom_watchlists(watchlists: List[Dict[str, Any]]):
    os.makedirs(DATA_DIR, exist_ok=True)
    with open(WATCHLISTS_FILE, "w") as f:
        json.dump(watchlists, f, indent=2)

@router.get("/")
async def get_all_watchlists(request: Request):
    """Retrieve all automatic and custom watchlists."""
    pm = getattr(request.app.state, 'portfolio_manager', None)
    holdings = await pm.get_consolidated_holdings() if pm and hasattr(pm, 'get_consolidated_holdings') else []
    holding_symbols = [
        h.get("symbol") or h.get("tradingsymbol")
        for h in holdings
        if h.get("symbol") or h.get("tradingsymbol")
    ]
    
    # 1. Automatic: Live Family Holdings
    auto_holdings = {
        "id": "auto_holdings",
        "name": "🛡️ Family Holdings",
        "is_auto": True,
        "description": "Automatically synced from all connected family broker accounts",
        "symbols": list(dict.fromkeys(holding_symbols))
    }

    # 2. Automatic: Market Benchmark Indices
    auto_indices = {
        "id": "auto_indices",
        "name": "📊 Index Benchmarks",
        "is_auto": True,
        "description": "NSE & BSE benchmark market indices",
        "symbols": ["NIFTY 50", "BANKNIFTY", "NIFTY IT", "NIFTY AUTO", "NIFTY PHARMA", "NIFTY FMCG"]
    }

    # 3. Custom Watchlists
    custom = load_custom_watchlists(holding_symbols)

    return {
        "watchlists": [auto_holdings, auto_indices] + custom
    }

@router.post("/")
@router.post("/save")
async def save_watchlist(req: WatchlistSaveRequest):
    """Create or update a custom watchlist."""
    custom = load_custom_watchlists([])
    wl_id = req.id or f"wl_{uuid.uuid4().hex[:8]}"
    
    updated = False
    target_wl = None
    for wl in custom:
        if wl["id"] == wl_id:
            wl["name"] = req.name
            wl["symbols"] = [s.upper().strip() for s in req.symbols if s.strip()]
            updated = True
            target_wl = wl
            break
            
    if not updated:
        target_wl = {
            "id": wl_id,
            "name": req.name,
            "is_auto": False,
            "description": "Custom user created watchlist",
            "symbols": [s.upper().strip() for s in req.symbols if s.strip()]
        }
        custom.append(target_wl)
        
    save_custom_watchlists(custom)
    return {"status": "success", "message": "Watchlist saved successfully", "watchlist": target_wl}

@router.post("/{wl_id}/symbols")
async def add_symbol(wl_id: str, req: AddSymbolRequest):
    """Add a symbol to a custom watchlist."""
    sym = req.symbol.upper().strip()
    if not sym:
        raise HTTPException(status_code=400, detail="Symbol cannot be empty")
        
    custom = load_custom_watchlists([])
    target_wl = None
    for wl in custom:
        if wl["id"] == wl_id:
            if sym not in wl["symbols"]:
                wl["symbols"].append(sym)
            target_wl = wl
            break
            
    if not target_wl:
        raise HTTPException(status_code=404, detail="Watchlist not found or is auto-managed")
        
    save_custom_watchlists(custom)
    return {"status": "success", "message": f"Added {sym}", "watchlist": target_wl}

@router.delete("/{wl_id}/symbols/{symbol}")
async def remove_symbol(wl_id: str, symbol: str):
    """Remove a symbol from a custom watchlist."""
    sym = symbol.upper().strip()
    custom = load_custom_watchlists([])
    target_wl = None
    for wl in custom:
        if wl["id"] == wl_id:
            wl["symbols"] = [s for s in wl["symbols"] if s != sym]
            target_wl = wl
            break
            
    if not target_wl:
        raise HTTPException(status_code=404, detail="Watchlist not found or is auto-managed")
        
    save_custom_watchlists(custom)
    return {"status": "success", "message": f"Removed {sym}", "watchlist": target_wl}

@router.delete("/{wl_id}")
async def delete_watchlist(wl_id: str):
    """Delete an entire custom watchlist."""
    custom = load_custom_watchlists([])
    custom = [wl for wl in custom if wl["id"] != wl_id]
    save_custom_watchlists(custom)
    return {"status": "success", "message": "Watchlist deleted"}
