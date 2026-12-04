import asyncio
import datetime
from fastapi import APIRouter, HTTPException, Request, Query
from pydantic import BaseModel
from typing import Optional, Dict, List, Any
import logging
from orchestrator.statutory_costs import calculate_indian_statutory_costs

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/wealth", tags=["Wealth Management"])

class AllocationRequest(BaseModel):
    equity: float
    mutual_fund: float
    cash: float
    account_id: Optional[str] = None

class ScheduleRequest(BaseModel):
    frequency: Optional[str] = None
    drift_threshold_pct: Optional[float] = None
    auto_execute: Optional[bool] = None
    account_id: Optional[str] = None

class RebalancePlanRequest(BaseModel):
    account_id: Optional[str] = None
    mode: Optional[str] = "TACTICAL"  # TACTICAL or SIP_REBALANCE
    account_targets: Optional[Dict[str, float]] = None

class ExecutePlanRequest(BaseModel):
    plan_id: str
    account_id: Optional[str] = None
    actions: List[Dict[str, Any]]

@router.get("/dashboard")
async def get_dashboard(request: Request, account_id: Optional[str] = Query(None, description="Optional account ID filter")):
    pm = request.app.state.portfolio_manager
    we = request.app.state.wealth_engine
    rm = request.app.state.risk_manager
    tm = request.app.state.token_manager

    is_all = not account_id or account_id == "ALL"

    holdings, mf_holdings, summary, sips, positions = await asyncio.gather(
        pm.get_consolidated_holdings(None if is_all else account_id),
        pm.get_consolidated_mf_holdings(None if is_all else account_id),
        pm.get_portfolio_summary(None if is_all else account_id),
        pm.get_consolidated_sips(None if is_all else account_id),
        pm.get_consolidated_positions(None if is_all else account_id),
    )

    target_alloc = we.get_target_allocation(account_id)
    current_alloc = we.compute_current_allocation(holdings, mf_holdings, summary)

    target_dict = target_alloc if isinstance(target_alloc, dict) and "equity" in target_alloc else target_alloc.get("allocation", {})
    drift = we.compute_drift(target_dict, current_alloc, account_id)

    risk_profile = rm.calculate_portfolio_risk_metrics(holdings, mf_holdings, positions, summary)
    wealth_score = we.compute_wealth_score(drift, risk_profile, sips, account_id)

    # If consolidated view, compute per-account independent strategy status concurrently
    account_strategies = []
    if is_all:
        accounts_list = tm.get_account_status()

        async def fetch_account_strategy(acc: Dict[str, Any]) -> Optional[Dict[str, Any]]:
            acc_id = acc.get("id") or acc.get("account_id")
            if not acc_id:
                return None
            try:
                acc_holdings, acc_mf, acc_sum = await asyncio.gather(
                    pm.get_consolidated_holdings(acc_id),
                    pm.get_consolidated_mf_holdings(acc_id),
                    pm.get_portfolio_summary(acc_id),
                )
                acc_target = we.get_target_allocation(acc_id)
                acc_curr = we.compute_current_allocation(acc_holdings, acc_mf, acc_sum)
                acc_target_dict = acc_target.get("allocation", {})
                acc_drift = we.compute_drift(acc_target_dict, acc_curr, acc_id)
                acc_prof = we._load_profile(acc_id)
                acc_score = we.compute_wealth_score(acc_drift, {"score": 45}, [], acc_id)

                return {
                    "account_id": acc_id,
                    "label": acc.get("label", acc_id),
                    "broker": acc.get("broker", "zerodha"),
                    "user_id": acc.get("user_id", ""),
                    "strategy_name": acc_prof.get("strategy_name", "Balanced Core Portfolio"),
                    "goal": acc_prof.get("goal", "WEALTH_CREATION"),
                    "horizon": acc_prof.get("horizon", "5-10 YEARS"),
                    "risk_tolerance": acc_prof.get("risk_tolerance", "MODERATE"),
                    "total_value": acc_curr.get("total_value", 0.0),
                    "wealth_score": acc_score,
                    "target_allocation": acc_target_dict,
                    "current_allocation": {k: acc_curr.get(k) for k in ["equity", "mutual_fund", "cash"]},
                    "drift_status": acc_drift.get("overall_status", "ALIGNED"),
                    "max_drift_pct": acc_drift.get("max_drift_pct", 0.0),
                    "needs_rebalance": acc_drift.get("needs_rebalance", False)
                }
            except Exception as e:
                logger.warning(f"Error computing wealth stats for account {acc_id}: {e}")
                return None

        strat_results = await asyncio.gather(*(fetch_account_strategy(a) for a in accounts_list), return_exceptions=True)
        for res in strat_results:
            if isinstance(res, dict):
                account_strategies.append(res)

    return {
        "account_id": account_id or "ALL",
        "target_allocation": target_alloc,
        "current_allocation": current_alloc,
        "drift": drift,
        "drift_analysis": drift.get("drift_analysis", []),
        "buckets": [
            {
                "name": "Equity",
                "actual": current_alloc.get("equity", 0),
                "target": target_dict.get("equity", 60),
                "value": current_alloc.get("equity_value", 0)
            },
            {
                "name": "Mutual Fund",
                "actual": current_alloc.get("mutual_fund", 0),
                "target": target_dict.get("mutual_fund", 30),
                "value": current_alloc.get("mutual_fund_value", 0)
            },
            {
                "name": "Cash",
                "actual": current_alloc.get("cash", 0),
                "target": target_dict.get("cash", 10),
                "value": current_alloc.get("cash_value", 0)
            }
        ],
        "wealth_score": wealth_score,
        "schedule": we.get_schedule(account_id),
        "profile": we._load_profile(account_id),
        "account_strategies": account_strategies,
        "is_consolidated": is_all
    }

@router.get("/target-allocation")
async def get_target_allocation(request: Request, account_id: Optional[str] = Query(None)):
    we = request.app.state.wealth_engine
    return we.get_target_allocation(account_id)

@router.put("/target-allocation")
async def set_target_allocation(request: Request, alloc: AllocationRequest, account_id: Optional[str] = Query(None)):
    we = request.app.state.wealth_engine
    target_acc = account_id or alloc.account_id
    try:
        return we.set_custom_allocation({
            "equity": alloc.equity,
            "mutual_fund": alloc.mutual_fund,
            "cash": alloc.cash
        }, target_acc)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/drift")
async def get_drift(request: Request, account_id: Optional[str] = Query(None)):
    pm = request.app.state.portfolio_manager
    we = request.app.state.wealth_engine

    is_all = not account_id or account_id == "ALL"

    holdings, mf_holdings, summary = await asyncio.gather(
        pm.get_consolidated_holdings(None if is_all else account_id),
        pm.get_consolidated_mf_holdings(None if is_all else account_id),
        pm.get_portfolio_summary(None if is_all else account_id),
    )

    target_alloc = we.get_target_allocation(account_id)
    current_alloc = we.compute_current_allocation(holdings, mf_holdings, summary)

    target_dict = target_alloc if isinstance(target_alloc, dict) and "equity" in target_alloc else target_alloc.get("allocation", {})
    return we.compute_drift(target_dict, current_alloc, account_id)

@router.post("/rebalance-plan")
async def generate_rebalance_plan(
    request: Request,
    account_id: Optional[str] = Query(None),
    payload: Optional[RebalancePlanRequest] = None
):
    pm = request.app.state.portfolio_manager
    we = request.app.state.wealth_engine
    ai_engine = getattr(request.app.state, "ai_engine", None)
    mf_engine = getattr(request.app.state, "mf_overlap_engine", None)

    target_acc = (payload.account_id if payload else None) or account_id
    mode = (payload.mode if payload else None) or "TACTICAL"
    account_targets = (payload.account_targets if payload else None)
    is_all = not target_acc or target_acc == "ALL"

    tasks = [
        pm.get_consolidated_holdings(None if is_all else target_acc),
        pm.get_consolidated_mf_holdings(None if is_all else target_acc),
        pm.get_portfolio_summary(None if is_all else target_acc),
    ]
    if is_all:
        tasks.append(pm.get_family_portfolio_analysis())

    gathered = await asyncio.gather(*tasks, return_exceptions=True)
    holdings = gathered[0] if not isinstance(gathered[0], Exception) else []
    mf_holdings = gathered[1] if not isinstance(gathered[1], Exception) else []
    summary = gathered[2] if not isinstance(gathered[2], Exception) else {}

    accounts_data = None
    if is_all and len(gathered) > 3 and isinstance(gathered[3], dict):
        accounts_data = gathered[3].get("accounts_breakdown") or gathered[3].get("account_breakdown", [])

    target_alloc = we.get_target_allocation(target_acc)
    current_alloc = we.compute_current_allocation(holdings, mf_holdings, summary)

    plan = we.generate_rebalance_plan(
        target_alloc=target_alloc,
        current_alloc=current_alloc,
        stock_holdings=holdings,
        mf_holdings=mf_holdings,
        summary=summary,
        account_id=target_acc,
        mode=mode,
        ai_engine=ai_engine,
        mf_overlap_engine=mf_engine,
        account_targets=account_targets,
        accounts_data=accounts_data
    )
    return plan

@router.post("/rebalance-plan/execute")
async def execute_rebalance_plan(request: Request, payload: ExecutePlanRequest):
    we = request.app.state.wealth_engine
    orchestrator = request.app.state.orchestrator

    sell_actions = [a for a in payload.actions if a.get("action") in ("SELL", "TRIM")]
    buy_actions = [a for a in payload.actions if a.get("action") in ("BUY", "BUY_OPPORTUNITY", "INFLOW") and a.get("quantity", 0) > 0 and not (a.get("symbol") or "").startswith("AI_")]
    order_actions = sell_actions + buy_actions
    results = []

    total_statutory = {
        "brokerage": 0.0,
        "stt": 0.0,
        "exchange_txn": 0.0,
        "stamp_duty": 0.0,
        "sebi": 0.0,
        "gst": 0.0,
        "total": 0.0
    }

    for a in order_actions:
        sym = (a.get("symbol") or a.get("asset") or "").strip().upper()
        qty = int(a.get("quantity") or 0)
        price = float(a.get("price") or 0.0)
        acc = a.get("account_id") or payload.account_id
        tx = "SELL" if a.get("action") in ("SELL", "TRIM") else "BUY"
        if not sym or qty <= 0:
            continue

        turnover = price * qty
        costs = calculate_indian_statutory_costs(turnover=turnover, side=tx, product="CNC", brokerage_fixed=0.0)
        for k, prev_val in total_statutory.items():
            total_statutory[k] = round(prev_val + costs.get(k, 0.0), 2)

        target_accounts = [acc] if acc and acc != "ALL" else "ALL"
        if hasattr(orchestrator, "execute_order_basket"):
            try:
                res = await orchestrator.execute_order_basket(
                    symbol=sym,
                    total_qty=qty,
                    tx_type=tx,
                    order_type="MARKET",
                    product="CNC",
                    accounts=target_accounts,
                    price=price,
                )
                for r in res:
                    r_dict = r.__dict__ if hasattr(r, "__dict__") else r
                    r_dict["charges"] = costs
                    results.append(r_dict)
            except Exception as e:
                logger.warning(f"Live order basket dispatch failed for {sym}: {e}")
                err_res = {
                    "order_id": "",
                    "symbol": sym,
                    "quantity": qty,
                    "price": price,
                    "tx_type": tx,
                    "status": "FAILED",
                    "account_id": acc or "ALL",
                    "charges": costs,
                    "message": f"Broker order failed: {e}"
                }
                results.append(err_res)
        else:
            err_res = {
                "order_id": "",
                "symbol": sym,
                "quantity": qty,
                "price": price,
                "tx_type": tx,
                "status": "FAILED",
                "account_id": acc or "ALL",
                "charges": costs,
                "message": "No active broker client available"
            }
            results.append(err_res)

    # Acknowledge capital realignments, MF consolidations, and SIP adjustments
    other_actions = [a for a in payload.actions if a not in order_actions]
    for a in other_actions:
        results.append({
            "order_id": f"ACK-{abs(hash(str(a.get('id', '')) + str(a.get('asset', '')))) % 100000:05d}",
            "action_id": a.get("id"),
            "action": a.get("action"),
            "asset": a.get("asset") or a.get("symbol"),
            "amount": a.get("amount") or a.get("estimated_value") or 0.0,
            "status": "REALIGNED",
            "account_id": a.get("account_id") or payload.account_id or "ALL",
            "message": a.get("rationale") or "Rebalancing directive acknowledged."
        })

    # Invalidate portfolio manager cache to reflect updated holdings
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        pm.invalidate_cache()

    plan_record = {
        "plan_id": payload.plan_id,
        "account_id": payload.account_id or "global",
        "actions": payload.actions,
        "execution_results": results,
        "charges_summary": total_statutory,
        "timestamp": datetime.datetime.now().isoformat()
    }
    we.record_rebalance_execution(plan_record, payload.account_id)

    return {
        "status": "executed",
        "plan_id": payload.plan_id,
        "results": results,
        "charges_summary": total_statutory,
        "total_orders": len(results)
    }

@router.get("/schedule")
async def get_schedule(request: Request, account_id: Optional[str] = Query(None)):
    we = request.app.state.wealth_engine
    return we.get_schedule(account_id)

@router.put("/schedule")
async def update_schedule(request: Request, req: ScheduleRequest, account_id: Optional[str] = Query(None)):
    we = request.app.state.wealth_engine
    target_acc = account_id or req.account_id
    try:
        return we.update_schedule(
            account_id=target_acc,
            frequency=req.frequency,
            drift_threshold=req.drift_threshold_pct,
            auto_execute=req.auto_execute
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/history")
async def get_history(request: Request, account_id: Optional[str] = Query(None)):
    we = request.app.state.wealth_engine
    return we.get_plan_history(account_id)


@router.post("/hrp-optimize")
async def optimize_wealth_hrp(
    request: Request,
    account_id: Optional[str] = Query(None),
    method: str = Query("hrp", pattern=r"^(hrp|nco|cvar)$"),
):
    """Compute Ledoit-Wolf + López de Prado HRP/NCO/CVaR optimal weights over live equity holdings."""
    import pandas as pd
    from market_data.historical import HistoricalDataService
    from market_data.symbols import clean_symbol, extract_val, sanitize_json_values
    from orchestrator.quant_analytics import compute_portfolio_optimization

    pm = request.app.state.portfolio_manager
    is_all = not account_id or account_id == "ALL"
    holdings = await pm.get_consolidated_holdings(None if is_all else account_id)

    vals_by_sym: Dict[str, float] = {}
    for h in holdings:
        sym = str(extract_val(h, "symbol") or extract_val(h, "tradingsymbol") or "").strip().upper()
        qty = float(extract_val(h, "qty") or extract_val(h, "total_qty") or 0.0)
        px = float(extract_val(h, "current_price") or extract_val(h, "last_price") or extract_val(h, "avg_price") or 0.0)
        if sym and qty * px > 0:
            vals_by_sym[sym] = vals_by_sym.get(sym, 0.0) + qty * px

    top_syms = [s for s, _ in sorted(vals_by_sym.items(), key=lambda kv: kv[1], reverse=True)[:15]]
    if len(top_syms) < 2:
        return {"status": "insufficient_holdings", "message": "Need >= 2 equity holdings with live valuation for covariance clustering.", "weights": {}}

    ds = HistoricalDataService()
    end_dt = datetime.date.today()
    start_dt = end_dt - datetime.timedelta(days=365)
    hist_dfs = await asyncio.gather(
        *[ds.get_stock_history(clean_symbol(s), start_dt, end_dt) for s in top_syms],
        return_exceptions=True,
    )

    series_map: Dict[str, pd.Series] = {}
    for sym, df in zip(top_syms, hist_dfs):
        if isinstance(df, Exception) or not isinstance(df, pd.DataFrame) or df.empty or len(df) < 30:
            continue
        s = pd.Series(df["CLOSE"].to_numpy(dtype=float), index=pd.to_datetime(df["DATE"]))
        s = s[~s.index.duplicated(keep="last")].pct_change().dropna()
        if len(s) >= 20:
            series_map[sym] = s

    if len(series_map) < 2:
        return {"status": "unavailable", "message": "Historical return series unavailable for held equities.", "weights": {}}

    aligned = pd.concat(series_map, axis=1, join="inner").dropna()
    if len(aligned) < 15:
        aligned = pd.concat(series_map, axis=1).fillna(0.0).tail(252)

    rets_dict = {col: aligned[col].tolist() for col in aligned.columns}
    opt = compute_portfolio_optimization(rets_dict, method=method)

    held_total = sum(vals_by_sym[s] for s in rets_dict if s in vals_by_sym) or 1.0
    comparison = []
    for s in opt.get("cluster_order") or list(rets_dict.keys()):
        cur_w = round(vals_by_sym.get(s, 0.0) / held_total, 4)
        opt_w = float(opt["weights"].get(s, 0.0))
        comparison.append({
            "symbol": s,
            "current_weight_pct": round(cur_w * 100.0, 2),
            "optimal_weight_pct": round(opt_w * 100.0, 2),
            "delta_pct": round((opt_w - cur_w) * 100.0, 2),
            "risk_contribution_pct": opt.get("risk_contributions", {}).get(s, 0.0),
        })

    return sanitize_json_values({
        "status": "success",
        "account_id": account_id or "ALL",
        "sample_days": int(len(aligned)),
        **opt,
        "comparison": comparison,
    })


