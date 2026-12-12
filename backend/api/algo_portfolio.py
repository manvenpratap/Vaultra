"""
backend/api/algo_portfolio.py - Mindfluential Trading 12 Algos & Portfolio Engine API.

Provides endpoints for:
- 12 Proprietary Index Option Strategies (IA-1 through IA-12 on Nifty & Sensex)
- Dynamic Portfolio Allocation Engine across 6 capital tiers and 3 risk postures
- Real-time capital recycling calculations (~3.3x efficiency through daily margin reuse)
- Same-day correlation matrix and non-overlapping risk breakdown
- Deployment and simulation integration with MultiBroker gateway
"""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field
from orchestrator.algo_scheduler import algo_scheduler, apportion_lots

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/algos", tags=["Algo Portfolio & Marketplace"])

# Load dataset
DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "algo_portfolio_dataset.json"

_DATA: Dict[str, Any] = {}

def load_data() -> Dict[str, Any]:
    global _DATA
    if not _DATA:
        if not DATA_FILE.exists():
            logger.error("Algo portfolio dataset file not found at %s", DATA_FILE)
            return {}
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            _DATA = json.load(f)
    return _DATA


class FamilyVaultAllocation(BaseModel):
    account_id: str
    user_id: str
    broker: str
    label: str
    weight: float
    allocated_capital: float = 0.0
    lots_breakdown: Optional[Dict[str, int]] = None


class RiskGuardsPayload(BaseModel):
    max_order_size_lots: int = 20
    max_open_positions: int = 12
    orders_per_min_limit: int = 24
    daily_loss_limit_inr: float = 25000.0
    warmup_bars_required: int = 50
    stagger_delay_sec: float = 0.4
    mpp_protection_pct: float = 2.0
    stop_loss_pct: float = 30.0
    nifty_spread_width_pts: int = 200
    sensex_spread_width_pts: int = 500


class DeployRequest(BaseModel):
    capital: int = 500000
    style: str = "Balanced"
    slippage: str = "0%"
    broker_account_id: Optional[str] = "ALL_VAULTS"
    execution_mode: str = "PAPER" # "PAPER" | "LIVE"
    rotation_mode: str = "PRO_RATA" # "PRO_RATA" | "ROUND_ROBIN" | "STAGGERED_FAMILY"
    risk_guards: Optional[RiskGuardsPayload] = None
    force_replace: bool = True
    family_allocations: Optional[List[FamilyVaultAllocation]] = None


class RiskGuardsUpdateRequest(BaseModel):
    max_order_size_lots: Optional[int] = None
    max_open_positions: Optional[int] = None
    orders_per_min_limit: Optional[int] = None
    daily_loss_limit_inr: Optional[float] = None
    warmup_bars_required: Optional[int] = None
    stagger_delay_sec: Optional[float] = None
    mpp_protection_pct: Optional[float] = None
    stop_loss_pct: Optional[float] = None
    nifty_spread_width_pts: Optional[int] = None
    sensex_spread_width_pts: Optional[int] = None
    rotation_mode: Optional[str] = None
    execution_mode: Optional[str] = None


class KillSwitchRequest(BaseModel):
    reason: str = "Emergency Kill-Switch Flatten"


class PromptDraftRequest(BaseModel):
    prompt: str
    current_capital: int = 500000
    current_style: str = "Balanced"
    current_slippage: str = "0%"
    current_rotation_mode: str = "PRO_RATA"
    current_guards: Optional[Dict[str, Any]] = None


@router.get("/catalog")
async def get_full_catalog():
    """Returns the algo portfolio dataset dynamically so the frontend does not bundle static JSON."""
    data = load_data()
    if not data:
        raise HTTPException(status_code=503, detail="Algo portfolio catalog unavailable")
    return data


@router.get("/overview")
async def get_overview():
    """Returns high-level metadata and portfolio summary."""
    data = load_data()
    if not data:
        raise HTTPException(status_code=500, detail="Portfolio dataset not available")

    meta = data.get("_meta", {})
    strategies = data.get("strategyCards", [])
    correlation = data.get("correlation", {})

    return {
        "title": "Mindfluential Institutional Algo Portfolio",
        "description": "12 Index Option Strategies on Nifty & Sensex built to run together as a diversified portfolio with daily capital reuse.",
        "version": meta.get("version"),
        "window": meta.get("window"),
        "strategyCount": len(strategies),
        "configurationCount": meta.get("configurationCount", 18),
        "benchmarkStats": {
            "headlineRmdd": "19.0 R/MDD",
            "rmddRange": "13.8 to 19.3 (0% slip)",
            "winRate": "53.5%",
            "rewardToRisk": "2.63:1",
            "capitalEfficiency": "~3.3x Daily Margin Reuse",
            "profitableMonths": "30/34 green months"
        },
        "indices": ["NIFTY", "SENSEX"],
        "expiriesCovered": ["0 DTE", "1 DTE", "2 DTE", "3 DTE", "4 DTE"],
        "weekdays": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        "correlation": {
            "pairCount": correlation.get("pairCount", 9),
            "range": f"{correlation.get('min', -0.15)} to +{correlation.get('max', 0.48)}",
            "average": correlation.get("avg", 0.07)
        }
    }


@router.get("/strategies")
async def list_strategies(
    index: Optional[str] = Query(None, description="Filter by index: NIFTY or SENSEX"),
    day: Optional[str] = Query(None, description="Filter by day: Mon, Tue, Wed, Thu, Fri"),
    strategy_type: Optional[str] = Query(None, description="Filter by type: Option Buying or Option Spread")
):
    """Returns all 12 strategies with filters."""
    data = load_data()
    cards = data.get("strategyCards", [])

    result = []
    for card in cards:
        if index and card.get("index", "").upper() != index.upper():
            continue
        if day and card.get("day", "").lower() != day.lower():
            continue
        if strategy_type and card.get("type", "").lower() != strategy_type.lower():
            continue
        result.append(card)

    return {
        "total": len(result),
        "strategies": result
    }


@router.get("/strategy/{code}")
async def get_strategy_detail(code: str):
    """Returns granular details for a single strategy (e.g. IA-1)."""
    data = load_data()
    cards = data.get("strategyCards", [])
    code_upper = code.upper().strip()

    for card in cards:
        if card.get("code") == code_upper:
            return card

    raise HTTPException(status_code=404, detail=f"Strategy '{code}' not found")


@router.get("/portfolio-engine")
async def calculate_portfolio_allocation(
    capital: int = Query(500000, description="Capital in INR: 50000, 100000, 200000, 300000, 500000, 1000000"),
    style: str = Query("Balanced", description="Defensive, Conservative, or Balanced"),
    slippage: str = Query("0%", description="0% or 1%")
):
    """Calculates exact portfolio allocation, daily margins, and monthly P&L."""
    data = load_data()
    configs = data.get("configurations", {})
    cards = data.get("strategyCards", [])
    card_map = {c["code"]: c for c in cards}

    # Map capital to tier string
    tier_map = {
        50000: "50K",
        100000: "1L",
        200000: "2L",
        300000: "3L",
        500000: "5L",
        1000000: "10L"
    }
    tier_str = tier_map.get(capital)
    if not tier_str:
        # Snap to nearest tier
        tiers = [50000, 100000, 200000, 300000, 500000, 1000000]
        closest = min(tiers, key=lambda x: abs(x - capital))
        tier_str = tier_map[closest]
        capital = closest

    style_clean = style.capitalize()
    if style_clean not in ["Defensive", "Conservative", "Balanced"]:
        style_clean = "Balanced"

    config_key = f"{style_clean}_{tier_str}"
    config = configs.get(config_key)
    if not config:
        raise HTTPException(status_code=404, detail=f"Configuration '{config_key}' not found")

    slip_key = "1%" if "1" in slippage else "0%"
    slip_data = config.get("slip", {}).get(slip_key, {})

    # Enrich strategy lot allocations
    enriched_strategies = []
    for s_alloc in slip_data.get("strategies", []):
        code = s_alloc.get("code")
        card = card_map.get(code, {})
        enriched_strategies.append({
            "code": code,
            "name": card.get("name", code),
            "index": card.get("index", ""),
            "dte": card.get("dte", ""),
            "day": card.get("day", ""),
            "type": card.get("type", ""),
            "direction": card.get("direction", ""),
            "marginPerLot": card.get("marginPerLot", 0),
            "lots": s_alloc.get("lots", 0),
            "totalMargin": card.get("marginPerLot", 0) * s_alloc.get("lots", 0),
            "profit": s_alloc.get("profit", 0),
            "winRate": s_alloc.get("winRate", 0),
            "rr": s_alloc.get("rr", 0),
            "maxDD": s_alloc.get("maxDD", 0)
        })

    return {
        "configKey": config_key,
        "style": config.get("style"),
        "tier": config.get("tier"),
        "tierCapital": config.get("tierCapital"),
        "slippage": slip_key,
        "peakDay": config.get("peakDay"),
        "peakCapital": config.get("peakCapital"),
        "peakPctOfCapital": config.get("peakPctOfCapital"),
        "sumAllMargins": config.get("sumAllMargins"),
        "capitalEfficiency": config.get("efficiency"),
        "dailySplit": config.get("dailySplit", {}),
        "strategyCount": config.get("strategyCount", 12),
        "performance": {
            "overallProfit": slip_data.get("overallProfit", 0),
            "maxDD": slip_data.get("maxDD", 0),
            "ddPctOfCapital": slip_data.get("ddPctOfCapital", 0),
            "rmddAvgYears": slip_data.get("rmddAvgYears", 0),
            "rmddWorstYear": slip_data.get("rmddWorstYear", 0),
            "winRate": slip_data.get("winRate", 0),
            "rr": slip_data.get("rr", 0),
            "expectancy": slip_data.get("expectancy", 0),
            "greenMonths": slip_data.get("greenMonths", 0),
            "redMonths": slip_data.get("redMonths", 0),
            "maxProfitDay": slip_data.get("maxProfitDay", 0),
            "maxLossDay": slip_data.get("maxLossDay", 0),
            "avgProfitWin": slip_data.get("avgProfitWin", 0),
            "avgLossLose": slip_data.get("avgLossLose", 0),
            "maxDaysInDD": slip_data.get("maxDaysInDD", 0),
            "maxWinStreak": slip_data.get("maxWinStreak", 0),
            "maxLoseStreak": slip_data.get("maxLoseStreak", 0),
            "trades": slip_data.get("trades", 0),
            "avgTradesPerMonth": slip_data.get("avgTradesPerMonth", 0),
            "brokerage": slip_data.get("brokerage", 0),
            "taxes": slip_data.get("taxes", 0),
            "years": slip_data.get("years", {})
        },
        "monthly": slip_data.get("monthly", {}),
        "strategies": enriched_strategies
    }


@router.get("/correlation")
async def get_correlation_matrix():
    """Returns same-day correlation matrix across strategies."""
    data = load_data()
    correlation = data.get("correlation", {})
    return correlation


async def get_connected_family_accounts(request: Request) -> List[Dict[str, Any]]:
    """Retrieves live connected family accounts and weights from TokenManager & PortfolioManager."""
    tm = getattr(request.app.state, "token_manager", None)
    pm = getattr(request.app.state, "portfolio_manager", None)
    accounts = []

    # Try getting dynamic breakdown from PortfolioManager
    dyn_breakdowns = {}
    if pm:
        try:
            analysis = await pm.get_family_portfolio_analysis()
            b_list = analysis.get("accounts_breakdown") or analysis.get("account_breakdown") or []
            for b in b_list:
                if b.get("account_id"):
                    dyn_breakdowns[b["account_id"]] = b
                if b.get("user_id"):
                    dyn_breakdowns[b["user_id"]] = b
        except Exception as e:
            logger.debug("Could not fetch family portfolio analysis: %s", e)

    if tm and hasattr(tm, "get_account_status"):
        accounts_status = tm.get_account_status()
        for a in accounts_status:
            acc_id = a.get("account_id", "")
            u_id = a.get("user_id", "")
            dyn = dyn_breakdowns.get(acc_id) or dyn_breakdowns.get(u_id) or {}

            # Prefer dynamic wealth or holdings allocation weight if available
            w = float(dyn.get("share_of_family_wealth_pct", 0.0)) / 100.0 if dyn.get("share_of_family_wealth_pct") else 0.0
            if w <= 0:
                w = float(a.get("allocation_weight") or 0.0)

            accounts.append({
                "account_id": acc_id,
                "user_id": u_id,
                "broker": a.get("broker", "zerodha"),
                "label": a.get("label", u_id),
                "weight": w,
                "is_authenticated": a.get("is_authenticated", True),
                "cash_balance": dyn.get("cash_balance", a.get("cash_balance", 0.0)),
                "total_account_value": dyn.get("total_account_value", a.get("total_account_value", 0.0))
            })

    # Normalize weights so sum is 1.0
    if accounts:
        total_w = sum(a["weight"] for a in accounts)
        if total_w <= 0:
            even_w = 1.0 / len(accounts)
            for a in accounts:
                a["weight"] = even_w

    # Normalize weights so sum is 1.0
    sum_w = sum(float(str(a.get("weight", 0.0))) for a in accounts) or 1.0
    for a in accounts:
        a["weight"] = round(float(str(a.get("weight", 0.0))) / sum_w, 4)

    return accounts


@router.get("/family-vaults-preview")
async def preview_family_vault_distributions(
    request: Request,
    capital: int = Query(500000, description="Capital in INR"),
    style: str = Query("Balanced", description="Defensive, Conservative, or Balanced"),
    slippage: str = Query("0%", description="0% or 1%"),
    target_account: Optional[str] = Query(None, description="ALL_VAULTS or specific account_id")
):
    """Calculates exact pro-rata lot distributions across connected family vaults for pre-flight confirmation."""
    data = load_data()
    configs = data.get("configurations", {})
    cards = data.get("strategyCards", [])
    card_map = {c["code"]: c for c in cards}

    tier_map = {
        50000: "50K", 100000: "1L", 200000: "2L",
        300000: "3L", 500000: "5L", 1000000: "10L"
    }
    tier_str = tier_map.get(capital)
    if not tier_str:
        tiers = [50000, 100000, 200000, 300000, 500000, 1000000]
        closest = min(tiers, key=lambda x: abs(x - capital))
        tier_str = tier_map[closest]
        capital = closest

    style_clean = style.capitalize()
    if style_clean not in ["Defensive", "Conservative", "Balanced"]:
        style_clean = "Balanced"

    config_key = f"{style_clean}_{tier_str}"
    config = configs.get(config_key)
    if not config:
        raise HTTPException(status_code=404, detail=f"Configuration '{config_key}' not found")

    slip_key = "1%" if "1" in slippage else "0%"
    slip_data = config.get("slip", {}).get(slip_key, {})
    strategies = slip_data.get("strategies", [])

    accounts = await get_connected_family_accounts(request)

    is_single = bool(target_account and target_account != "ALL_VAULTS")
    matched_single = None
    if is_single:
        for a in accounts:
            if a["account_id"] == target_account or a["user_id"] == target_account:
                matched_single = a
                break

    # Initialize per-account lot counters and strategy map
    account_lots = {acc["account_id"]: 0 for acc in accounts}
    account_strat_map: Dict[str, Dict[str, int]] = {acc["account_id"]: {} for acc in accounts}

    strategy_matrix = []
    total_lots_all = 0

    for s in strategies:
        code = s.get("code")
        card = card_map.get(code, {})
        strat_lots = s.get("lots", 0)
        total_lots_all += strat_lots

        if is_single and matched_single:
            # 100% of lots go to the single target account
            target_id = matched_single["account_id"]
            vault_lot_split = {target_id: strat_lots}
            account_lots[target_id] = account_lots.get(target_id, 0) + strat_lots
            account_strat_map[target_id][code] = strat_lots
            for acc in accounts:
                if acc["account_id"] != target_id:
                    vault_lot_split[acc["account_id"]] = 0
                    account_strat_map[acc["account_id"]][code] = 0
        else:
            # Apportion lots for this strategy across vaults
            apportioned = apportion_lots(strat_lots, accounts)
            vault_lot_split = {}
            for item in apportioned:
                acc_id = item["account_id"]
                allocated = item["lots"]
                vault_lot_split[acc_id] = allocated
                account_lots[acc_id] = account_lots.get(acc_id, 0) + allocated
                account_strat_map[acc_id][code] = allocated

        strategy_matrix.append({
            "code": code,
            "name": card.get("name", code),
            "index": card.get("index", ""),
            "day": card.get("day", ""),
            "dte": card.get("dte", ""),
            "type": card.get("type", ""),
            "totalLots": strat_lots,
            "vaultSplit": vault_lot_split
        })

    # Enrich account objects with allocated capital and total lots
    enriched_accounts = []
    for acc in accounts:
        acc_id = acc["account_id"]
        if is_single:
            is_this_target = bool(matched_single and matched_single["account_id"] == acc_id)
            effective_weight = 1.0 if is_this_target else 0.0
            pro_rata_cap = float(capital) if is_this_target else 0.0
        else:
            effective_weight = acc["weight"]
            pro_rata_cap = round(capital * acc["weight"], 2)

        enriched_accounts.append({
            "account_id": acc_id,
            "user_id": acc["user_id"],
            "broker": acc["broker"],
            "label": acc["label"],
            "weight": effective_weight,
            "allocated_capital": pro_rata_cap,
            "total_lots": account_lots.get(acc_id, 0),
            "strategy_lots": account_strat_map.get(acc_id, {}),
            "is_target": is_single and (matched_single and matched_single["account_id"] == acc_id),
            "is_authenticated": acc["is_authenticated"],
            "cash_balance": acc.get("cash_balance", 0.0),
            "total_account_value": acc.get("total_account_value", 0.0)
        })

    peak_cap = config.get("peakCapital", 0)
    cushion_cap = max(0, capital - peak_cap)
    cushion_pct = round((cushion_cap / capital) * 100, 1) if capital > 0 else 0

    return {
        "capital": capital,
        "style": style_clean,
        "slippage": slip_key,
        "tier": tier_str,
        "configKey": config_key,
        "accounts": enriched_accounts,
        "strategyMatrix": strategy_matrix,
        "totalStrategyCount": len(strategies),
        "totalLots": total_lots_all,
        "peakMargin": peak_cap,
        "peakMarginPct": config.get("peakPctOfCapital", 30),
        "peakDay": config.get("peakDay", "Thursday"),
        "cashCushion": cushion_cap,
        "cashCushionPct": cushion_pct,
        "isSingleVault": is_single,
        "targetAccount": target_account if is_single else "ALL_VAULTS",
        "targetAccountLabel": matched_single.get("label", target_account) if matched_single else "Consolidated Family",
        "entryWindow": "09:20:00 IST",
        "exitWindow": "15:15:00 IST"
    }


def _enrich_strategy_allocations(strategies: List[Dict[str, Any]], card_map: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Enriches allocation rows with authoritative type/direction/DTE metadata from strategyCards."""
    enriched: List[Dict[str, Any]] = []
    for s in strategies:
        code = s.get("code")
        card = card_map.get(code, {})
        enriched.append({
            "code": code,
            "name": card.get("name", code),
            "index": card.get("index", ""),
            "day": card.get("day", ""),
            "dte": card.get("dte", 0),
            "type": card.get("type", "Option Buying"),
            "direction": card.get("direction", "Bullish"),
            "lots": s.get("lots", 1),
        })
    return enriched


async def _build_config_and_allocations(
    request: Request,
    capital: int,
    style: str,
    slippage: str,
    broker_account_id: Optional[str],
    explicit_allocations: Optional[List[FamilyVaultAllocation]] = None,
) -> tuple[str, List[Dict[str, Any]], List[Dict[str, Any]]]:
    data = load_data()
    configs = data.get("configurations", {})
    cards = data.get("strategyCards", [])
    card_map = {c["code"]: c for c in cards}

    tier_map = {
        50000: "50K", 100000: "1L", 200000: "2L",
        300000: "3L", 500000: "5L", 1000000: "10L"
    }
    tier_str = tier_map.get(capital, "5L")
    config_key = f"{style.capitalize()}_{tier_str}"
    config = configs.get(config_key)
    if not config:
        raise HTTPException(status_code=400, detail="Invalid capital or style configuration")

    slip_data = config.get("slip", {}).get(slippage if slippage in ["0%", "1%"] else "0%", {})
    enriched_strategies = _enrich_strategy_allocations(slip_data.get("strategies", []), card_map)

    family_allocs: List[Dict[str, Any]] = []
    is_single = bool(broker_account_id and broker_account_id != "ALL_VAULTS")
    if explicit_allocations:
        for fa in explicit_allocations:
            family_allocs.append(fa.model_dump() if hasattr(fa, "model_dump") else fa.dict())
    else:
        accounts = await get_connected_family_accounts(request)
        for acc in accounts:
            is_match = acc["account_id"] == broker_account_id or acc["user_id"] == broker_account_id
            w = 1.0 if (is_single and is_match) else (0.0 if is_single else acc["weight"])
            cap = float(capital) if (is_single and is_match) else (0.0 if is_single else round(capital * acc["weight"], 2))
            family_allocs.append({
                "account_id": acc["account_id"],
                "user_id": acc["user_id"],
                "broker": acc["broker"],
                "label": acc["label"],
                "weight": w,
                "allocated_capital": cap,
            })
    return config_key, enriched_strategies, family_allocs


_PREFLIGHT_CACHE: Dict[Tuple[Any, ...], Tuple[float, Dict[str, Any]]] = {}


@router.get("/live-preflight")
async def get_live_preflight_status(
    request: Request,
    capital: int = Query(500000),
    style: str = Query("Balanced"),
    slippage: str = Query("0%"),
    broker_account_id: Optional[str] = Query("ALL_VAULTS"),
    max_order_size_lots: int = Query(20),
    mpp_protection_pct: float = Query(2.0),
    stop_loss_pct: float = Query(30.0),
    nifty_spread_width_pts: int = Query(200),
    sensex_spread_width_pts: int = Query(500),
    force_refresh: bool = Query(False),
):
    """Evaluates live real-money readiness checks without raising, returning blockers and check details."""
    import time as _time
    cache_k = (
        capital, style, slippage, broker_account_id or "ALL_VAULTS",
        max_order_size_lots, mpp_protection_pct, stop_loss_pct,
        nifty_spread_width_pts, sensex_spread_width_pts,
    )
    now_m = _time.monotonic()
    if not force_refresh and cache_k in _PREFLIGHT_CACHE:
        ts, cached_res = _PREFLIGHT_CACHE[cache_k]
        if (now_m - ts) < 15.0:
            return cached_res

    _, enriched_strategies, family_allocs = await _build_config_and_allocations(
        request=request,
        capital=capital,
        style=style,
        slippage=slippage,
        broker_account_id=broker_account_id,
    )
    preflight = await algo_scheduler.validate_live_readiness(
        strategy_allocations=enriched_strategies,
        family_allocations=family_allocs,
        broker_target=broker_account_id or "ALL_VAULTS",
        risk_guards={
            "max_order_size_lots": max_order_size_lots,
            "mpp_protection_pct": mpp_protection_pct,
            "stop_loss_pct": stop_loss_pct,
            "nifty_spread_width_pts": nifty_spread_width_pts,
            "sensex_spread_width_pts": sensex_spread_width_pts,
        },
        require_live_quotes=False,
        raise_on_block=False,
    )
    res = {
        "ready": preflight["ready"],
        "blockers": preflight["blockers"],
        "checks": preflight["checks"],
        "spot_quotes": preflight["spot_quotes"],
    }
    _PREFLIGHT_CACHE[cache_k] = (_time.monotonic(), res)
    return res


@router.post("/deploy")
async def deploy_portfolio_allocation(req: DeployRequest, request: Request):
    """Arms the 12-algo portfolio in the background scheduler daemon (Paper or Live)."""
    config_key, enriched_strategies, family_allocs = await _build_config_and_allocations(
        request=request,
        capital=req.capital,
        style=req.style,
        slippage=req.slippage,
        broker_account_id=req.broker_account_id,
        explicit_allocations=req.family_allocations,
    )

    # Arm scheduler daemon with Roboquant risk guardrails and turn rotation
    try:
        deployment_record = await algo_scheduler.arm_deployment(
            capital=req.capital,
            style=req.style,
            slippage=req.slippage,
            execution_mode=req.execution_mode,
            broker_target=req.broker_account_id or "ALL_VAULTS",
            family_allocations=family_allocs,
            strategy_allocations=enriched_strategies,
            rotation_mode=req.rotation_mode,
            risk_guards=(req.risk_guards.model_dump() if hasattr(req.risk_guards, "model_dump") else req.risk_guards.dict()) if req.risk_guards else None,
            force_replace=req.force_replace,
        )
    except ValueError as err:
        msg = str(err)
        code = 409 if "Duplicate deployment blocked" in msg else 400
        raise HTTPException(status_code=code, detail=msg)

    countdown = algo_scheduler.compute_countdown_seconds()

    return {
        "status": "ARMED",
        "message": f"Successfully armed 12-algo portfolio for Rs {req.capital:,} ({req.style}) in {req.execution_mode.upper()} mode.",
        "configKey": config_key,
        "deployment": deployment_record,
        "countdown": countdown,
        "compliance": {
            "veeRequired": True,
            "staticIpCompliant": True,
            "entryTrigger": "09:20 IST",
            "intradaySquareOff": "15:15 IST",
            "maxConcurrentSlots": 5
        }
    }


@router.get("/deployment-status")
async def get_deployment_status():
    """Returns current scheduler armed state, countdown to 09:20 IST, and telemetry logs."""
    return algo_scheduler.get_status()


@router.post("/trigger-now")
async def trigger_now_manual_test(request: Request):
    """Manually triggers today's entry execution immediately (for testing / simulation)."""
    try:
        # If no deployment is currently armed or armed with empty strategies, auto-arm a default 5L Balanced Paper deployment
        if not algo_scheduler.deployment or not algo_scheduler.deployment.get("strategy_allocations"):
            data = load_data()
            configs = data.get("configurations", {})
            strategy_cards = data.get("strategyCards", [])
            card_map = {c.get("code"): c for c in strategy_cards}

            config_key = "Balanced_5L"
            config = configs.get(config_key, {})
            slip_data = config.get("slip", {}).get("0%", {})
            strategies = slip_data.get("strategies", [])

            enriched_strategies = _enrich_strategy_allocations(strategies, card_map)

            accounts = await get_connected_family_accounts(request)
            family_allocs = [
                {
                    "account_id": acc["account_id"],
                    "user_id": acc["user_id"],
                    "broker": acc["broker"],
                    "label": acc["label"],
                    "weight": acc["weight"],
                    "allocated_capital": round(500000 * acc["weight"], 2)
                }
                for acc in accounts
            ]

            await algo_scheduler.arm_deployment(
                capital=500000,
                style="Balanced",
                slippage="0%",
                execution_mode="PAPER",
                broker_target="ALL_VAULTS",
                family_allocations=family_allocs,
                strategy_allocations=enriched_strategies
            )

        res = await algo_scheduler.execute_trigger(force=True)
        return res
    except ValueError as val_err:
        raise HTTPException(status_code=400, detail=str(val_err))


@router.post("/cancel")
async def cancel_active_deployment():
    """Disarms and cancels the active portfolio deployment in the scheduler."""
    return algo_scheduler.cancel_deployment()


@router.get("/paper-positions")
async def get_paper_positions():
    """Returns active paper trading positions with live MTM P&L metrics."""
    return algo_scheduler.get_paper_positions()


@router.post("/paper-positions/square-off")
async def square_off_paper_positions():
    """Squares off all active paper positions early, locking in final realized MTM."""
    return algo_scheduler.square_off_paper_positions()


@router.delete("/paper-positions/closed")
async def clear_closed_paper_positions():
    """Clears settled CLOSED paper blotter rows while keeping active OPEN contracts."""
    return algo_scheduler.clear_closed_paper_positions()


@router.get("/holidays")
async def get_exchange_holidays():
    """Returns official exchange trading holidays calendar and current day status."""
    today_hol = algo_scheduler.is_trading_holiday()
    countdown = algo_scheduler.compute_countdown_seconds()
    return {
        "status": "success",
        "today_is_holiday": today_hol is not None,
        "today_holiday": today_hol,
        "phase": countdown.get("phase"),
        "status_text": countdown.get("status_text"),
        "holidays": list(algo_scheduler._holidays_cache.values())
    }


@router.post("/holidays/sync")
async def sync_exchange_holidays():
    """Forces an on-demand synchronization with the Upstox market holidays API."""
    holidays = await algo_scheduler.sync_exchange_holidays(force=True)
    return {
        "status": "success",
        "synced_count": len(holidays),
        "holidays": holidays
    }


@router.post("/update-risk-guards")
async def update_active_risk_guards(req: RiskGuardsUpdateRequest):
    """Edit-while-running: adjusts risk limits or rotation mode without tearing down positions."""
    return await algo_scheduler.update_risk_guards(
        req.model_dump(exclude_none=True) if hasattr(req, "model_dump") else req.dict(exclude_none=True)
    )


@router.post("/kill-switch-flatten")
async def trigger_kill_switch_flatten(req: KillSwitchRequest = KillSwitchRequest()):
    """Emergency Kill-Switch: closes open positions immediately and disarms bots."""
    return await algo_scheduler.kill_switch_flatten(reason=req.reason)


class PromoteTierRequest(BaseModel):
    target_tier: str = Field("MICRO", description="PAPER, MICRO, HALF, FULL")
    human_approved: bool = Field(False, description="Explicit operator sign-off")


@router.post("/promote-tier")
async def promote_algo_tier(req: PromoteTierRequest):
    """Promote or set the 4-rung Capital Ladder tier with explicit human sign-off."""
    return algo_scheduler.promote_tier(target_tier=req.target_tier, human_approved=req.human_approved)


class DriftActionRequest(BaseModel):
    action: str = Field("PAUSE_ENTRIES", description="PAUSE_ENTRIES, RESUME_ENTRIES, RETIRE")


@router.post("/drift-action")
async def apply_algo_drift_action(req: DriftActionRequest):
    """Execute operator response to Alpha-Drift Watchdog (pause entries, resume, or retire)."""
    return algo_scheduler.apply_drift_action(action=req.action)


class VersionRollbackRequest(BaseModel):
    version: str = Field("v1.0", description="Target version ID to roll back to")


@router.post("/version-rollback")
async def rollback_algo_version(req: VersionRollbackRequest):
    """1-click Champion/Challenger version rollback."""
    return algo_scheduler.rollback_version(target_version=req.version)


@router.post("/draft-from-prompt")
async def draft_strategy_from_prompt(req: PromptDraftRequest):
    """
    AI Strategy Draft Assistant: deterministically extracts structured portfolio tier,
    style, turn-rotation, safety guardrails, and Backtest strategy parameters from natural language.
    """
    import re
    txt = (req.prompt or "").strip()
    if not txt:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty")
    if len(txt) > 2000:
        raise HTTPException(status_code=400, detail="Prompt exceeds 2000-character limit")
    low = txt.lower()

    capital = req.current_capital
    for m_lakh in re.finditer(r"(\d+(?:\.\d+)?)\s*(?:l|lac|lakh|lakhs)\b", low):
        inr = int(float(m_lakh.group(1)) * 100000)
        tiers = [50000, 100000, 200000, 300000, 500000, 1000000]
        capital = min(tiers, key=lambda t: abs(t - inr))
    m_k = re.search(r"(\d+(?:\.\d+)?)\s*k\b(?!.*loss)", low)
    if m_k and "lakh" not in low and "l " not in low:
        inr = int(float(m_k.group(1)) * 1000)
        if inr >= 40000:
            tiers = [50000, 100000, 200000, 300000, 500000, 1000000]
            capital = min(tiers, key=lambda t: abs(t - inr))

    style = req.current_style
    if "defensive" in low or "safe" in low or "low risk" in low:
        style = "Defensive"
    elif "conservative" in low or "moderate" in low:
        style = "Conservative"
    elif "balanced" in low or "aggressive" in low or "growth" in low:
        style = "Balanced"

    slippage = "1%" if ("1%" in low or "high slip" in low or "stress" in low) else ("0%" if "0%" in low else req.current_slippage)

    rotation_mode = req.current_rotation_mode
    if "round robin" in low or "round-robin" in low or "rotate" in low or "turn" in low:
        rotation_mode = "ROUND_ROBIN"
    elif "stagger" in low or "delay" in low:
        rotation_mode = "STAGGERED_FAMILY"
    elif "pro rata" in low or "pro-rata" in low:
        rotation_mode = "PRO_RATA"

    cur_g = dict(req.current_guards or {
        "max_order_size_lots": 20,
        "max_open_positions": 12,
        "orders_per_min_limit": 24,
        "daily_loss_limit_inr": 25000,
        "warmup_bars_required": 50,
    })
    new_g = dict(cur_g)

    m_loss = re.search(r"(?:max\s*(?:daily\s*)?loss|daily\s*loss|stop\s*loss\s*cap)[^\d]*(\d+(?:\.\d+)?)\s*(k)?", low)
    if m_loss:
        val = float(m_loss.group(1))
        if m_loss.group(2) == "k":
            val *= 1000.0
        new_g["daily_loss_limit_inr"] = int(max(1000, val))

    m_pos = re.search(r"max(?:imum)?\s*(\d+)\s*(?:open\s*)?position", low)
    if m_pos:
        new_g["max_open_positions"] = max(1, min(30, int(m_pos.group(1))))

    m_lot = re.search(r"max(?:imum)?\s*(\d+)\s*lot", low)
    if m_lot:
        new_g["max_order_size_lots"] = max(1, min(100, int(m_lot.group(1))))

    m_rate = re.search(r"(\d+)\s*orders?\s*/?\s*min", low)
    if m_rate:
        new_g["orders_per_min_limit"] = max(1, min(60, int(m_rate.group(1))))

    # Backtest / single-symbol strategy hint extraction
    strat_type = "supertrend" if "supertrend" in low else ("rsi" if "rsi" in low else ("donchian" if "donchian" in low else "ema_cross"))
    sym = "BANKNIFTY" if "banknifty" in low else ("RELIANCE" if "reliance" in low else ("SENSEX" if "sensex" in low else "NIFTY 50"))
    m_tsl = re.search(r"(\d+(?:\.\d+)?)\s*%?\s*trail", low)
    m_sl = re.search(r"(\d+(?:\.\d+)?)\s*%?\s*(?:sl|stop\s*loss)", low)
    m_tp = re.search(r"(\d+(?:\.\d+)?)\s*%?\s*(?:tp|target)", low)

    changes = []
    if capital != req.current_capital:
        changes.append({"field": "Capital Tier", "from": f"₹{req.current_capital:,}", "to": f"₹{capital:,}"})
    if style != req.current_style:
        changes.append({"field": "Risk Posture", "from": req.current_style, "to": style})
    if slippage != req.current_slippage:
        changes.append({"field": "Slippage", "from": req.current_slippage, "to": slippage})
    if rotation_mode != req.current_rotation_mode:
        changes.append({"field": "Rotation Mode", "from": req.current_rotation_mode, "to": rotation_mode})
    for gk, label in [
        ("daily_loss_limit_inr", "Daily Loss Limit (₹)"),
        ("max_open_positions", "Max Open Positions"),
        ("max_order_size_lots", "Max Order Size (Lots)"),
        ("orders_per_min_limit", "Order Rate Limit (/min)"),
    ]:
        if new_g.get(gk) != cur_g.get(gk):
            changes.append({"field": label, "from": str(cur_g.get(gk)), "to": str(new_g.get(gk))})

    return {
        "status": "DRAFT_READY",
        "prompt": txt,
        "draft": {
            "capital": capital,
            "style": style,
            "slippage": slippage,
            "rotation_mode": rotation_mode,
            "risk_guards": new_g,
            "backtest_prefill": {
                "symbol": sym,
                "strategy_type": strat_type,
                "stop_loss_pct": float(m_sl.group(1)) if m_sl else 4.0,
                "target_pct": float(m_tp.group(1)) if m_tp else 10.0,
                "trailing_stop_pct": float(m_tsl.group(1)) if m_tsl else 3.5,
            },
        },
        "changes": changes,
    }


@router.get("/hrp-allocation")
async def get_algo_hrp_allocation(
    capital: int = Query(500000, ge=50000),
    slippage: str = Query("0%"),
    kelly_fraction: float = Query(0.5, ge=0.1, le=1.0),
):
    """
    Compute Ledoit-Wolf / López de Prado HRP weights & GARCH-adjusted Fractional Kelly sizing
    across IA-1..IA-12 using empirical pairwise correlations and slippage-tier performance.
    """
    import numpy as np
    from orchestrator.markov_regime import get_markov_regime_engine
    from orchestrator.quant_analytics import compute_hrp_from_corr_vols, compute_kelly_sizing

    data = load_data()
    cards = data.get("strategyCards") or []
    corr_meta = data.get("correlation") or {}
    if not cards:
        raise HTTPException(status_code=503, detail="Algo portfolio catalog unavailable")

    codes = [str(c.get("code")) for c in cards if c.get("code")]
    n = len(codes)
    idx_of = {code: i for i, code in enumerate(codes)}
    corr_mat = np.eye(n, dtype=float)
    for grp in corr_meta.get("groups") or []:
        for pair in grp.get("pairs") or []:
            ia = idx_of.get(str(pair.get("a")))
            ib = idx_of.get(str(pair.get("b")))
            if ia is not None and ib is not None:
                r = float(pair.get("r") or 0.0)
                corr_mat[ia, ib] = r
                corr_mat[ib, ia] = r

    slip_key = "1%" if "1" in str(slippage) else "0%"
    vols: List[float] = []
    kelly_rows: List[Dict[str, Any]] = []

    forecast_vol = None
    garch_info: Dict[str, Any] = {}
    try:
        reg = await get_markov_regime_engine().get_regime_analysis(lookback_years=5)
        garch_info = reg.get("garch_volatility") or {}
        if garch_info.get("next_day_annual_vol_pct"):
            forecast_vol = float(garch_info["next_day_annual_vol_pct"])
    except Exception:
        pass

    for c in cards:
        code = str(c.get("code"))
        s_stats = ((c.get("slip") or {}).get(slip_key) or (c.get("slip") or {}).get("0%") or {})
        rec_cap = float(c.get("recCapitalPerLot") or 100000.0)
        dd_abs = abs(float(s_stats.get("maxDDat1Lot") or 3000.0))
        dd_vol = max(0.005, dd_abs / max(rec_cap, 1.0))
        vols.append(dd_vol)

        kelly = compute_kelly_sizing(
            win_rate_pct=float(s_stats.get("winRate") or 50.0),
            avg_win=float(s_stats.get("avgWin") or 1000.0),
            avg_loss=abs(float(s_stats.get("avgLoss") or 1000.0)),
            capital=float(capital),
            fraction=kelly_fraction,
            max_cap_pct=20.0,
            target_annual_vol_pct=15.0,
            forecast_annual_vol_pct=forecast_vol,
        )
        kelly_rows.append({
            "code": code,
            "name": c.get("name"),
            "index": c.get("index"),
            "win_rate_pct": float(s_stats.get("winRate") or 0.0),
            "expectancy": float(s_stats.get("expectancy") or 0.0),
            **kelly,
        })

    hrp_res = compute_hrp_from_corr_vols(codes, corr_mat, vols)
    for row in kelly_rows:
        w = float(hrp_res["weights"].get(row["code"], 0.0))
        row["hrp_weight_pct"] = round(w * 100.0, 2)
        row["hrp_capital_inr"] = round(float(capital) * w, 2)

    return {
        "status": "success",
        "capital": capital,
        "slippage": slip_key,
        "garch_volatility": garch_info,
        **hrp_res,
        "strategies": kelly_rows,
    }






