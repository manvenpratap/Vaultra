"""
api/watchlists.py - Specialist Trading Terminal Watchlist Engine.
Supports automatic sync with live family holdings, benchmark indices, sector presets,
pinned symbol priority, batch import/export, reordering, and custom user watchlists.
"""
import os
import json
import uuid
import tempfile
import threading
import logging
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any, Optional

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/watchlists", tags=["Watchlists"])

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
WATCHLISTS_FILE = os.path.join(DATA_DIR, "custom_watchlists.json")
_WATCHLISTS_LOCK = threading.Lock()


class WatchlistSaveRequest(BaseModel):
    id: Optional[str] = None
    name: str
    symbols: List[str] = []
    description: Optional[str] = None
    pinned_symbols: Optional[List[str]] = None


class AddSymbolRequest(BaseModel):
    symbol: str


class BatchSymbolsRequest(BaseModel):
    symbols: List[str]


class PinSymbolRequest(BaseModel):
    symbol: str
    pinned: bool = True


class RenameWatchlistRequest(BaseModel):
    name: str


class ReorderSymbolsRequest(BaseModel):
    symbols: List[str]


class CloneWatchlistRequest(BaseModel):
    new_name: Optional[str] = None


# Institutional Built-in Thematic Presets
PRESET_WATCHLISTS = [
    {
        "id": "auto_indices",
        "name": "Index Benchmarks",
        "category": "indices",
        "is_auto": True,
        "description": "NSE & BSE benchmark market indices",
        "symbols": ["NIFTY 50", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY", "SENSEX", "INDIA VIX"],
        "pinned_symbols": ["NIFTY 50", "BANKNIFTY"]
    },
    {
        "id": "auto_nifty50",
        "name": "Nifty 50 Bluechips",
        "category": "sector",
        "is_auto": True,
        "description": "Top 50 NSE flagship heavyweights & index drivers",
        "symbols": [
            "RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "BHARTIARTL",
            "SBIN", "LT", "ITC", "HINDUNILVR", "AXISBANK", "KOTAKBANK",
            "TATAMOTORS", "MARUTI", "SUNPHARMA", "BAJFINANCE", "TITAN",
            "ASIANPAINT", "ULTRACEMCO", "NTPC"
        ],
        "pinned_symbols": ["RELIANCE", "HDFCBANK", "TCS"]
    },
    {
        "id": "auto_banknifty",
        "name": "Bank Nifty",
        "category": "sector",
        "is_auto": True,
        "description": "Tier-1 private and public banking titans",
        "symbols": [
            "HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK",
            "INDUSINDBK", "BANKBARODA", "PNB", "AUBANK", "FEDERALBNK"
        ],
        "pinned_symbols": ["HDFCBANK", "ICICIBANK"]
    },
    {
        "id": "auto_it",
        "name": "Tech & IT Titans",
        "category": "sector",
        "is_auto": True,
        "description": "Indian IT software, export & digital services leaders",
        "symbols": ["TCS", "INFY", "HCLTECH", "WIPRO", "TECHM", "LTIM", "COFORGE", "PERSISTENT"],
        "pinned_symbols": ["TCS", "INFY"]
    },
    {
        "id": "auto_auto",
        "name": "Auto & Mobility",
        "category": "sector",
        "is_auto": True,
        "description": "Automotive OEMs, EV mobility, and commercial vehicle leaders",
        "symbols": ["TATAMOTORS", "M&M", "MARUTI", "BAJAJ-AUTO", "HEROMOTOCO", "TVSMOTOR", "BHARATFORG", "EICHERMOT"],
        "pinned_symbols": ["TATAMOTORS", "M&M"]
    },
    {
        "id": "auto_pharma",
        "name": "Healthcare & Pharma",
        "category": "sector",
        "is_auto": True,
        "description": "Tier-1 pharmaceutical formulations, APIs, and hospital networks",
        "symbols": ["SUNPHARMA", "CIPLA", "DRREDDY", "DIVISLAB", "APOLLOHOSP", "LUPIN", "TORNTPHARM"],
        "pinned_symbols": ["SUNPHARMA", "CIPLA"]
    },
    {
        "id": "auto_energy",
        "name": "Energy & Metals",
        "category": "sector",
        "is_auto": True,
        "description": "Integrated energy, renewables, oil & gas, and mining leaders",
        "symbols": ["RELIANCE", "ONGC", "NTPC", "POWERGRID", "COALINDIA", "TATASTEEL", "JSWSTEEL", "HINDALCO"],
        "pinned_symbols": ["RELIANCE", "TATASTEEL"]
    },
    {
        "id": "auto_fmcg",
        "name": "FMCG & Consumption",
        "category": "sector",
        "is_auto": True,
        "description": "Household essentials, foods, retail, and beverage giants",
        "symbols": ["ITC", "HINDUNILVR", "NESTLEIND", "BRITANNIA", "TATACONSUM", "VBL", "MARICO", "DABUR"],
        "pinned_symbols": ["ITC", "HINDUNILVR"]
    }
]


def get_default_custom_watchlists(holding_symbols: List[str]) -> List[Dict[str, Any]]:
    top_symbols = holding_symbols[:6] if holding_symbols else ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK"]

    return [
        {
            "id": "wl_custom_1",
            "name": "Primary Watchlist",
            "category": "custom",
            "is_auto": False,
            "description": "High conviction personal focus list",
            "symbols": top_symbols,
            "pinned_symbols": top_symbols[:2] if len(top_symbols) >= 2 else []
        },
        {
            "id": "wl_custom_tech",
            "name": "Tech & Growth",
            "category": "custom",
            "is_auto": False,
            "description": "High growth technology and platform innovators",
            "symbols": ["TCS", "INFY", "WIPRO", "HCLTECH", "TECHM", "LTIM"],
            "pinned_symbols": ["TCS"]
        },
        {
            "id": "wl_custom_banking",
            "name": "Banking & Financials",
            "category": "custom",
            "is_auto": False,
            "description": "Tier-1 lending and credit franchises",
            "symbols": ["HDFCBANK", "ICICIBANK", "SBIN", "KOTAKBANK", "AXISBANK", "BAJFINANCE"],
            "pinned_symbols": ["HDFCBANK"]
        }
    ]


def load_custom_watchlists(holding_symbols: List[str]) -> List[Dict[str, Any]]:
    with _WATCHLISTS_LOCK:
        if os.path.exists(WATCHLISTS_FILE):
            try:
                with open(WATCHLISTS_FILE, "r") as f:
                    data = json.load(f)
                    if isinstance(data, list) and len(data) > 0:
                        for wl in data:
                            if "category" not in wl:
                                wl["category"] = "custom"
                            if "pinned_symbols" not in wl:
                                wl["pinned_symbols"] = []
                        return data
            except json.JSONDecodeError as je:
                logger.error(f"Corrupt watchlists file {WATCHLISTS_FILE}; refusing to overwrite user data: {je}")
                return get_default_custom_watchlists(holding_symbols)
            except Exception as e:
                logger.warning(f"Failed to read watchlists file: {e}")

        defaults = get_default_custom_watchlists(holding_symbols)
        _write_watchlists_atomic(defaults)
        return defaults


def _write_watchlists_atomic(watchlists: List[Dict[str, Any]]):
    os.makedirs(DATA_DIR, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".watchlists_", suffix=".tmp", dir=DATA_DIR)
    try:
        with os.fdopen(fd, "w") as f:
            json.dump(watchlists, f, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, WATCHLISTS_FILE)
    except Exception:
        if os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
        raise


def save_custom_watchlists(watchlists: List[Dict[str, Any]]):
    with _WATCHLISTS_LOCK:
        _write_watchlists_atomic(watchlists)


@router.get("/")
async def get_all_watchlists(request: Request):
    """Retrieve all automatic, sector presets, and custom user watchlists."""
    pm = getattr(request.app.state, 'portfolio_manager', None)
    holdings = await pm.get_consolidated_holdings() if pm and hasattr(pm, 'get_consolidated_holdings') else []
    holding_symbols = [
        h.get("symbol") or h.get("tradingsymbol")
        for h in holdings
        if h.get("symbol") or h.get("tradingsymbol")
    ]

    # Automatic Family Holdings Watchlist
    auto_holdings = {
        "id": "auto_holdings",
        "name": "Family Holdings",
        "category": "holdings",
        "is_auto": True,
        "description": "Automatically synced across all connected family broker vaults",
        "symbols": list(dict.fromkeys(holding_symbols)),
        "pinned_symbols": list(dict.fromkeys(holding_symbols))[:3]
    }

    # Custom Watchlists
    custom = load_custom_watchlists(holding_symbols)

    all_watchlists = [auto_holdings] + PRESET_WATCHLISTS + custom

    return {
        "status": "success",
        "watchlists": all_watchlists,
        "categories": [
            {"id": "all", "label": "All Universes", "count": len(all_watchlists)},
            {"id": "holdings", "label": "Portfolios", "count": 1},
            {"id": "indices", "label": "Indices", "count": 1},
            {"id": "sector", "label": "Sectors", "count": len(PRESET_WATCHLISTS) - 1},
            {"id": "custom", "label": "Custom Lists", "count": len(custom)}
        ]
    }


@router.post("/")
@router.post("/save")
async def save_watchlist(req: WatchlistSaveRequest) -> Dict[str, Any]:
    """Create or update a custom watchlist."""
    custom = load_custom_watchlists([])
    wl_id = req.id or f"wl_{uuid.uuid4().hex[:8]}"

    updated = False
    target_wl = None
    cleaned_symbols = [s.upper().strip() for s in req.symbols if s.strip()]
    cleaned_pinned = [s.upper().strip() for s in (req.pinned_symbols or []) if s.strip() and s.upper().strip() in cleaned_symbols]

    for wl in custom:
        if wl["id"] == wl_id:
            wl["name"] = req.name
            wl["symbols"] = cleaned_symbols
            wl["pinned_symbols"] = cleaned_pinned
            if req.description:
                wl["description"] = req.description
            updated = True
            target_wl = wl
            break

    if not updated:
        target_wl = {
            "id": wl_id,
            "name": req.name,
            "category": "custom",
            "is_auto": False,
            "description": req.description or "Custom user created watchlist",
            "symbols": cleaned_symbols,
            "pinned_symbols": cleaned_pinned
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


@router.post("/{wl_id}/symbols/batch")
async def add_symbols_batch(wl_id: str, req: BatchSymbolsRequest) -> Dict[str, Any]:
    """Add multiple symbols at once to a custom watchlist."""
    symbols = [s.upper().strip() for s in req.symbols if s.strip()]
    if not symbols:
        raise HTTPException(status_code=400, detail="No valid symbols provided")

    custom = load_custom_watchlists([])
    target_wl = None
    for wl in custom:
        if wl["id"] == wl_id:
            for s in symbols:
                if s not in wl["symbols"]:
                    wl["symbols"].append(s)
            target_wl = wl
            break

    if not target_wl:
        raise HTTPException(status_code=404, detail="Watchlist not found or is auto-managed")

    save_custom_watchlists(custom)
    return {"status": "success", "message": f"Added {len(symbols)} symbols", "watchlist": target_wl}


@router.delete("/{wl_id}/symbols/{symbol}")
async def remove_symbol(wl_id: str, symbol: str):
    """Remove a symbol from a custom watchlist."""
    sym = symbol.upper().strip()
    custom = load_custom_watchlists([])
    target_wl = None
    for wl in custom:
        if wl["id"] == wl_id:
            wl["symbols"] = [s for s in wl["symbols"] if s != sym]
            if "pinned_symbols" in wl:
                wl["pinned_symbols"] = [s for s in wl["pinned_symbols"] if s != sym]
            target_wl = wl
            break

    if not target_wl:
        raise HTTPException(status_code=404, detail="Watchlist not found or is auto-managed")

    save_custom_watchlists(custom)
    return {"status": "success", "message": f"Removed {sym}", "watchlist": target_wl}


@router.post("/{wl_id}/symbols/reorder")
async def reorder_symbols(wl_id: str, req: ReorderSymbolsRequest):
    """Reorder symbols within a custom watchlist."""
    custom = load_custom_watchlists([])
    target_wl = None
    for wl in custom:
        if wl["id"] == wl_id:
            target_wl = wl
            valid_existing = set(wl["symbols"])
            reordered = [s.upper().strip() for s in req.symbols if s.upper().strip() in valid_existing]
            # Keep any existing symbol not included in req at the end
            for s in wl["symbols"]:
                if s not in reordered:
                    reordered.append(s)
            wl["symbols"] = reordered
            break

    if not target_wl:
        raise HTTPException(status_code=404, detail="Watchlist not found or is auto-managed")

    save_custom_watchlists(custom)
    return {"status": "success", "message": "Symbols reordered", "watchlist": target_wl}


@router.post("/{wl_id}/pin")
async def toggle_pin_symbol(wl_id: str, req: PinSymbolRequest) -> Dict[str, Any]:
    """Pin or unpin a symbol within a custom watchlist."""
    sym = req.symbol.upper().strip()
    custom = load_custom_watchlists([])
    target_wl = None

    for wl in custom:
        if wl["id"] == wl_id:
            target_wl = wl
            if "pinned_symbols" not in wl:
                wl["pinned_symbols"] = []
            if req.pinned:
                if sym not in wl["pinned_symbols"] and sym in wl["symbols"]:
                    wl["pinned_symbols"].append(sym)
            else:
                wl["pinned_symbols"] = [s for s in wl["pinned_symbols"] if s != sym]
            break

    if not target_wl:
        raise HTTPException(status_code=404, detail="Watchlist not found or is auto-managed")

    save_custom_watchlists(custom)
    return {
        "status": "success",
        "message": f"Symbol {sym} {'pinned' if req.pinned else 'unpinned'}",
        "pinned_symbols": target_wl["pinned_symbols"]
    }


@router.put("/{wl_id}/rename")
async def rename_watchlist(wl_id: str, req: RenameWatchlistRequest):
    """Rename a custom watchlist."""
    new_name = req.name.strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="Name cannot be empty")

    custom = load_custom_watchlists([])
    target_wl = None
    for wl in custom:
        if wl["id"] == wl_id:
            wl["name"] = new_name
            target_wl = wl
            break

    if not target_wl:
        raise HTTPException(status_code=404, detail="Watchlist not found or is auto-managed")

    save_custom_watchlists(custom)
    return {"status": "success", "message": "Watchlist renamed", "watchlist": target_wl}


@router.post("/{wl_id}/clone")
async def clone_watchlist(wl_id: str, req: Optional[CloneWatchlistRequest] = None) -> Dict[str, Any]:
    """Clone an existing preset or custom watchlist into a new custom watchlist."""
    custom = load_custom_watchlists([])

    source_wl = None
    for p in PRESET_WATCHLISTS:
        if p["id"] == wl_id:
            source_wl = p
            break

    if not source_wl:
        for wl in custom:
            if wl["id"] == wl_id:
                source_wl = wl
                break

    if not source_wl:
        raise HTTPException(status_code=404, detail="Source watchlist not found")

    clone_name = (req.new_name.strip() if req and req.new_name else f"{source_wl['name']} (Copy)")
    raw_symbols = source_wl.get("symbols", [])
    raw_pinned = source_wl.get("pinned_symbols", [])
    cloned_wl = {
        "id": f"wl_{uuid.uuid4().hex[:8]}",
        "name": clone_name,
        "category": "custom",
        "is_auto": False,
        "description": f"Cloned from {source_wl['name']}",
        "symbols": [str(s) for s in raw_symbols] if isinstance(raw_symbols, list) else [],
        "pinned_symbols": [str(s) for s in raw_pinned] if isinstance(raw_pinned, list) else []
    }
    custom.append(cloned_wl)
    save_custom_watchlists(custom)

    return {"status": "success", "message": "Watchlist cloned", "watchlist": cloned_wl}


@router.delete("/{wl_id}")
async def delete_watchlist(wl_id: str) -> Dict[str, Any]:
    """Delete an entire custom watchlist."""
    custom = load_custom_watchlists([])
    custom = [wl for wl in custom if wl["id"] != wl_id]
    save_custom_watchlists(custom)
    return {"status": "success", "message": "Watchlist deleted"}


@router.get("/{wl_id}/export")
async def export_watchlist(wl_id: str):
    """Export watchlist symbols and metadata for terminal backup or external tooling."""
    custom = load_custom_watchlists([])
    target_wl = None
    for p in PRESET_WATCHLISTS:
        if p["id"] == wl_id:
            target_wl = p
            break
    if not target_wl:
        for wl in custom:
            if wl["id"] == wl_id:
                target_wl = wl
                break

    if not target_wl:
        raise HTTPException(status_code=404, detail="Watchlist not found")

    target_symbols = target_wl.get("symbols", [])
    symbols_list = [str(s) for s in target_symbols] if isinstance(target_symbols, list) else []
    return {
        "status": "success",
        "watchlist": target_wl,
        "symbols_csv": ", ".join(symbols_list)
    }
