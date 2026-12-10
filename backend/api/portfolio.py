"""Portfolio & Risk API supporting consolidated, individual, and family portfolio analysis."""
from __future__ import annotations
import asyncio
import datetime
import logging
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Request, HTTPException, Query
from pydantic import BaseModel, Field
import state_db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/portfolio", tags=["Portfolio"])


def _snapshot_or_persist(key: str, live_data: Any, is_non_empty: bool) -> Any:
    if is_non_empty:
        state_db.set_state(key, live_data)
        return live_data
    cached = state_db.get_state(key)
    return cached if cached is not None else live_data

class OrderVerifyRequest(BaseModel):
    symbol: str
    quantity: int
    price: float

class SimulateStressTestRequest(BaseModel):
    scenario_id: str = "COVID_2020"
    shock_multiplier: float = 1.0
    custom_market_shock_pct: Optional[float] = None
    account_id: Optional[str] = None

class KellySizeRequest(BaseModel):
    win_rate_pct: float
    avg_win: float
    avg_loss: float
    capital: float = 100000.0
    fraction: float = 0.5
    target_annual_vol_pct: Optional[float] = 15.0
    forecast_annual_vol_pct: Optional[float] = None
    use_garch_vol: bool = True

class HrpWeightsRequest(BaseModel):
    returns_by_asset: Dict[str, List[float]]
    method: str = "hrp"
    cov_method: str = "ledoit_wolf"


async def load_holdings_return_matrix(
    holdings: List[Dict[str, Any]],
    days: int = 365,
    max_syms: int = 15,
) -> Dict[str, Any]:
    """Load aligned 1Y daily return series & live portfolio weights from HistoricalDataService."""
    import pandas as pd
    from market_data.historical import HistoricalDataService
    from market_data.symbols import clean_symbol, extract_val

    vals_by_sym: Dict[str, float] = {}
    for h in holdings or []:
        sym = str(extract_val(h, "symbol") or extract_val(h, "tradingsymbol") or "").strip().upper()
        qty = float(extract_val(h, "qty") or extract_val(h, "total_qty") or 0.0)
        px = float(extract_val(h, "current_price") or extract_val(h, "last_price") or extract_val(h, "avg_price") or 0.0)
        if sym and qty * px > 0:
            vals_by_sym[sym] = vals_by_sym.get(sym, 0.0) + qty * px

    top_syms = [s for s, _ in sorted(vals_by_sym.items(), key=lambda kv: kv[1], reverse=True)[:max_syms]]
    if len(top_syms) < 2:
        return {"status": "insufficient_holdings", "vals_by_sym": vals_by_sym, "returns_by_asset": {}, "dates": []}

    ds = HistoricalDataService()
    end_dt = datetime.date.today()
    start_dt = end_dt - datetime.timedelta(days=days)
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
        return {"status": "unavailable", "vals_by_sym": vals_by_sym, "returns_by_asset": {}, "dates": []}

    aligned = pd.concat(series_map, axis=1, join="inner").dropna()
    if len(aligned) < 15:
        aligned = pd.concat(series_map, axis=1).fillna(0.0).tail(252)

    rets_dict = {col: aligned[col].tolist() for col in aligned.columns}
    dates = [str(idx)[:10] for idx in aligned.index]
    return {"status": "success", "vals_by_sym": vals_by_sym, "returns_by_asset": rets_dict, "dates": dates}

class MarkovTrajectoryRequest(BaseModel):
    account_id: Optional[str] = None
    horizon_years: int = Field(default=5, ge=1, le=20)
    n_paths: int = Field(default=500, ge=100, le=2000)
    portfolio_value: Optional[float] = Field(default=None, ge=0.0)
    monthly_sip: Optional[float] = Field(default=None, ge=0.0)
    portfolio_beta: Optional[float] = Field(default=None, ge=0.1, le=3.0)
    lookback_years: int = Field(default=10, ge=2, le=20)
    seed: Optional[int] = None
    force_refresh: bool = False

@router.get("/holdings")
async def get_holdings(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    data = await pm.get_consolidated_holdings(account_id, force_refresh=refresh)
    return _snapshot_or_persist(f"snapshot_holdings_{account_id or 'all'}", data, bool(data))

@router.get("/mf-holdings")
async def get_mf_holdings(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    data = await pm.get_consolidated_mf_holdings(account_id, force_refresh=refresh)
    return _snapshot_or_persist(f"snapshot_mf_{account_id or 'all'}", data, bool(data))

@router.get("/sips")
async def get_sips(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    data = await pm.get_consolidated_sips(account_id, force_refresh=refresh)
    return _snapshot_or_persist(f"snapshot_sips_{account_id or 'all'}", data, bool(data))

@router.get("/positions")
async def get_positions(request: Request, account_id: Optional[str] = None, refresh: bool = False, execution_mode: Optional[str] = None):
    mode = (execution_mode or "REAL").upper()
    if mode == "PAPER":
        try:
            from orchestrator.algo_scheduler import algo_scheduler
            paper_data = algo_scheduler.get_paper_positions()
            raw_paper = paper_data.get("positions", [])
            formatted = []
            for p in raw_paper:
                formatted.append({
                    "symbol": p.get("symbol"),
                    "qty": p.get("qty", 0),
                    "total_qty": p.get("qty", 0),
                    "avgPrice": p.get("entry_price", 0.0),
                    "avg_price": p.get("entry_price", 0.0),
                    "currentPrice": p.get("current_price", 0.0),
                    "current_price": p.get("current_price", 0.0),
                    "pnl": p.get("pnl", 0.0),
                    "total_pnl": p.get("pnl", 0.0),
                    "product": "MIS [PAPER]",
                    "broker": p.get("broker", "PAPER"),
                    "accountId": p.get("account_id", "PAPER_SIM"),
                    "account_id": p.get("account_id", "PAPER_SIM"),
                    "is_paper": True,
                    "direction": p.get("direction", "Bullish"),
                    "strategy_name": p.get("strategy_name", "")
                })
            return formatted
        except Exception as exc:
            logger.warning(f"Failed to fetch paper positions: {exc}")
            return []

    pm = request.app.state.portfolio_manager
    positions = await pm.get_consolidated_positions(account_id, force_refresh=refresh)
    # Ensure real positions have is_paper = False and filter out any simulated orders
    clean_real = []
    for p in positions:
        pos_dict = dict(p) if isinstance(p, dict) else dict(p.__dict__)
        sym = str(pos_dict.get("symbol", ""))
        prod = str(pos_dict.get("product", ""))
        if "[PAPER]" in prod or sym.startswith("PAPER-"):
            continue
        pos_dict["is_paper"] = False
        clean_real.append(pos_dict)
    return clean_real

@router.get("/summary")
async def get_summary(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    data = await pm.get_portfolio_summary(account_id, force_refresh=refresh)
    has_val = isinstance(data, dict) and float(data.get("total_value") or 0) > 0
    return _snapshot_or_persist(f"snapshot_summary_{account_id or 'all'}", data, has_val)


@router.get("/daily-summary")
async def get_daily_summary(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    norm_account_id = None if (not account_id or account_id == "ALL") else account_id
    scope_key = norm_account_id or "all"
    fallback_holdings = state_db.get_state(f"snapshot_holdings_{scope_key}") or []
    fallback_mf = state_db.get_state(f"snapshot_mf_{scope_key}") or []
    account_labels: Dict[str, str] = {}
    try:
        from auth.credential_vault import credential_vault
        for acc in credential_vault.get_accounts():
            aid = str(acc.get("account_id") or "")
            lbl = str(acc.get("label") or "")
            if aid and lbl:
                account_labels[aid] = lbl
    except Exception:
        pass
    data = await pm.get_daily_pnl_summary(
        account_id=norm_account_id,
        force_refresh=refresh,
        fallback_holdings=fallback_holdings if isinstance(fallback_holdings, list) else [],
        fallback_mf=fallback_mf if isinstance(fallback_mf, list) else [],
        account_labels=account_labels,
    )
    return _snapshot_or_persist(
        f"snapshot_daily_summary_{scope_key}",
        data,
        isinstance(data, dict) and bool(data.get("available")),
    )

@router.get("/risk-score")
async def get_risk_score(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    rm = request.app.state.risk_manager

    holdings, mf_holdings, positions, summary = await asyncio.gather(
        pm.get_consolidated_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_mf_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_positions(account_id, force_refresh=refresh),
        pm.get_portfolio_summary(account_id, force_refresh=refresh),
    )

    return rm.calculate_portfolio_risk_metrics(holdings, mf_holdings, positions, summary)

@router.get("/risk/deep")
async def get_deep_risk_profile(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    rm = request.app.state.risk_manager

    holdings, mf_holdings, positions, sips, summary = await asyncio.gather(
        pm.get_consolidated_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_mf_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_positions(account_id, force_refresh=refresh),
        pm.get_consolidated_sips(account_id, force_refresh=refresh),
        pm.get_portfolio_summary(account_id, force_refresh=refresh),
    )

    return rm.get_deep_risk_profile(holdings, mf_holdings, positions, sips, summary)

@router.get("/risk/trajectory")
async def get_risk_trajectory(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    rm = request.app.state.risk_manager

    holdings, mf_holdings, sips = await asyncio.gather(
        pm.get_consolidated_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_mf_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_sips(account_id, force_refresh=refresh),
    )

    return rm.build_trajectory_data(holdings, mf_holdings, sips, account_id=account_id)

@router.get("/risk/mf-overlap")
async def get_mf_overlap(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    from orchestrator.mf_overlap_engine import MFOverlapEngine
    pm = request.app.state.portfolio_manager
    mf_holdings, holdings, sips = await asyncio.gather(
        pm.get_consolidated_mf_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_sips(account_id, force_refresh=refresh),
    )

    engine = MFOverlapEngine()
    return await asyncio.to_thread(engine.analyze_overlap, mf_holdings, holdings, sips)

@router.post("/risk/simulate-stress-test")
async def simulate_stress_test(req: SimulateStressTestRequest, request: Request):
    """
    Execute historical crisis scenario stress-testing across consolidated direct Demat equity + MF folios.
    Simulates portfolio drawdown, sector impacts, 1-month VaR 95/99%, CVaR, and defensive hedging blueprint.
    """
    from orchestrator.mf_overlap_engine import MFOverlapEngine
    from orchestrator.portfolio_stress_engine import PortfolioStressEngine
    pm = request.app.state.portfolio_manager
    mf_holdings, holdings, sips = await asyncio.gather(
        pm.get_consolidated_mf_holdings(req.account_id, force_refresh=False),
        pm.get_consolidated_holdings(req.account_id, force_refresh=False),
        pm.get_consolidated_sips(req.account_id, force_refresh=False),
    )
    overlap_engine = MFOverlapEngine()
    overlap_res = await asyncio.to_thread(overlap_engine.analyze_overlap, mf_holdings, holdings, sips)

    stress_engine = PortfolioStressEngine()
    return await asyncio.to_thread(
        stress_engine.simulate_stress_test,
        unified_sectors=overlap_res.get("unified_sectors", []),
        market_cap_distribution=overlap_res.get("market_cap_distribution", {}),
        combined_portfolio_total=overlap_res.get("combined_portfolio_total", 0.0),
        direct_portfolio_total=overlap_res.get("direct_portfolio_total", 0.0),
        total_mf_value=overlap_res.get("total_mf_value", 0.0),
        selected_scenario_id=req.scenario_id,
        shock_multiplier=req.shock_multiplier,
        custom_market_shock_pct=req.custom_market_shock_pct,
    )

@router.get("/analyzer")
async def get_analyzer(request: Request, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    return await pm.get_family_portfolio_analysis(force_refresh=refresh)

@router.get("/margins")
async def get_margins(request: Request, account_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Retrieve consolidated or per-account margin utilization across all active broker vaults (Zerodha & Upstox).
    Calculates intraday margin utilization %, SEBI peak margin deficit hazard, and buffer to penalty thresholds.
    """
    orchestrator = getattr(request.app.state, "orchestrator", None)
    clients: List[Any] = []
    if orchestrator:
        cls = getattr(orchestrator, "clients", [])
        clients.extend(list(cls.values()) if isinstance(cls, dict) else list(cls))
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm and hasattr(pm, "get_all_brokers"):
        clients.extend(pm.get_all_brokers() or [])

    if account_id and account_id != "ALL":
        clients = [c for c in clients if getattr(c, "account_id", "") == account_id or getattr(getattr(c, "config", None), "user_id", "") == account_id]

    seen = set()
    auth_clients = []
    for c in clients:
        aid = getattr(c, "account_id", id(c))
        if aid not in seen and getattr(c, "is_authenticated", False):
            seen.add(aid)
            auth_clients.append(c)

    if not auth_clients:
        cached = state_db.get_state(f"snapshot_margins_{account_id or 'all'}")
        return cached if isinstance(cached, dict) else {"margins": [], "summary": {}}

    results = await asyncio.gather(*(c.get_margins() for c in auth_clients), return_exceptions=True)
    margins_list = []
    for m in results:
        if isinstance(m, BaseException) or m is None:
            continue
        m_dict: Dict[str, Any] = dict(m.__dict__) if hasattr(m, "__dict__") else (dict(m) if isinstance(m, dict) else {})
        cash = float(m_dict.get("available_cash", 0.0) or 0.0)
        used = float(m_dict.get("used_margin", 0.0) or 0.0)
        collateral = float(m_dict.get("total_collateral", 0.0) or 0.0)
        total_limit = max(0.0, cash + collateral + used)

        util_pct = round((used / total_limit * 100), 2) if total_limit > 0 else 0.0

        # Risk band & SEBI peak penalty classification
        net_available = cash + collateral
        if net_available < 0:
            status = "DEFICIT"
            risk_level = "CRITICAL"
            deficit_amount = round(abs(net_available), 2)
            sebi_penalty_risk = True
        elif util_pct >= 90.0:
            status = "MARGIN_CALL_HAZARD"
            risk_level = "CRITICAL"
            deficit_amount = 0.0
            sebi_penalty_risk = True
        elif util_pct >= 80.0:
            status = "HIGH_UTILIZATION"
            risk_level = "WARNING"
            deficit_amount = 0.0
            sebi_penalty_risk = False
        elif util_pct >= 70.0:
            status = "ELEVATED"
            risk_level = "CAUTION"
            deficit_amount = 0.0
            sebi_penalty_risk = False
        else:
            status = "NORMAL"
            risk_level = "SAFE"
            deficit_amount = 0.0
            sebi_penalty_risk = False

        buffer_to_80 = round(max(0.0, (total_limit * 0.80) - used), 2)
        buffer_to_90 = round(max(0.0, (total_limit * 0.90) - used), 2)

        m_dict["total_margin_limit"] = round(total_limit, 2)
        m_dict["utilization_pct"] = util_pct
        m_dict["status"] = status
        m_dict["risk_level"] = risk_level
        m_dict["deficit_amount"] = deficit_amount
        m_dict["buffer_to_80pct"] = buffer_to_80
        m_dict["buffer_to_90pct"] = buffer_to_90
        m_dict["sebi_penalty_risk"] = sebi_penalty_risk
        margins_list.append(m_dict)

    tot_cash = sum(m.get("available_cash", 0.0) for m in margins_list)
    tot_used = sum(m.get("used_margin", 0.0) for m in margins_list)
    tot_collateral = sum(m.get("total_collateral", 0.0) for m in margins_list)
    tot_limit = sum(m.get("total_margin_limit", 0.0) for m in margins_list)
    tot_deficit = sum(m.get("deficit_amount", 0.0) for m in margins_list)
    overall_util = round((tot_used / tot_limit * 100), 2) if tot_limit > 0 else 0.0

    at_risk_accounts = [m["account_id"] for m in margins_list if m.get("risk_level") in ("WARNING", "CRITICAL")]

    summary = {
        "total_available_cash": round(tot_cash, 2),
        "total_used_margin": round(tot_used, 2),
        "total_collateral": round(tot_collateral, 2),
        "total_margin_limit": round(tot_limit, 2),
        "portfolio_utilization_pct": overall_util,
        "total_deficit": round(tot_deficit, 2),
        "at_risk_vaults_count": len(at_risk_accounts),
        "at_risk_accounts": at_risk_accounts,
        "overall_status": "CRITICAL" if tot_deficit > 0 or overall_util >= 90 else ("WARNING" if overall_util >= 80 else ("CAUTION" if overall_util >= 70 else "SAFE")),
        "sebi_peak_penalty_active": any(m.get("sebi_penalty_risk") for m in margins_list)
    }

    payload = {"margins": margins_list, "summary": summary}
    return _snapshot_or_persist(f"snapshot_margins_{account_id or 'all'}", payload, bool(margins_list))


@router.get("/margins/alerts")
async def get_margin_alerts(request: Request, account_id: Optional[str] = None) -> Dict[str, Any]:
    """Real-time margin utilization alerts and peak deficit detection across all broker vaults."""
    data = await get_margins(request, account_id=account_id)
    summary = data.get("summary", {})
    margins = data.get("margins", [])
    alerts = []

    for m in margins:
        acc = m.get("account_id", "")
        broker = m.get("broker", "")
        util = m.get("utilization_pct", 0.0)
        deficit = m.get("deficit_amount", 0.0)

        if deficit > 0:
            alerts.append({
                "severity": "CRITICAL",
                "account_id": acc,
                "broker": broker,
                "title": f"Margin Call Deficit on {broker.upper()} ({acc})",
                "message": f"Active margin shortfall of ₹{deficit:,.2f}. Immediate pay-in or position square-off required to avoid exchange penalty.",
                "utilization_pct": util,
                "deficit_amount": deficit
            })
        elif util >= 90.0:
            alerts.append({
                "severity": "CRITICAL",
                "account_id": acc,
                "broker": broker,
                "title": f"Peak Margin Hazard (>90%) on {broker.upper()} ({acc})",
                "message": f"Account is utilizing {util}% of margin limit. Buffer before deficit is only ₹{m.get('buffer_to_90pct', 0.0):,.2f}.",
                "utilization_pct": util,
                "buffer_remaining": m.get("buffer_to_90pct", 0.0)
            })
        elif util >= 80.0:
            alerts.append({
                "severity": "WARNING",
                "account_id": acc,
                "broker": broker,
                "title": f"High Margin Utilization (80-90%) on {broker.upper()} ({acc})",
                "message": f"Account is utilizing {util}% of margin limit. Restrict fresh naked F&O / MIS positions.",
                "utilization_pct": util,
                "buffer_remaining": m.get("buffer_to_80pct", 0.0)
            })

    return {
        "status": "success",
        "timestamp": datetime.datetime.now().isoformat(),
        "summary": summary,
        "active_alerts": alerts
    }

@router.get("/risk-status")
async def get_risk_status(request: Request):
    rm = request.app.state.risk_manager
    pm = request.app.state.portfolio_manager
    summary = await pm.get_portfolio_summary()
    tot_val = summary.get("total_value") or 0.0
    tot_pnl = summary.get("total_pnl") or 0.0
    return rm.get_risk_status(tot_val, tot_pnl)

class PositionConvertRequest(BaseModel):
    account_id: str
    exchange: str
    tradingsymbol: str
    transaction_type: str
    position_type: str
    quantity: int
    old_product: str
    new_product: str

@router.post("/positions/convert")
async def convert_position(request: Request, payload: PositionConvertRequest):
    orchestrator = getattr(request.app.state, "orchestrator", None)
    client = orchestrator.get_client(payload.account_id) if orchestrator else None
    if not client:
        pm = getattr(request.app.state, "portfolio_manager", None)
        client = pm.get_broker(payload.account_id) if pm else None

    if not client:
        raise HTTPException(status_code=404, detail=f"Account {payload.account_id} not found")
    if hasattr(client, "convert_position"):
        res = await client.convert_position(
            exchange=payload.exchange,
            tradingsymbol=payload.tradingsymbol,
            transaction_type=payload.transaction_type,
            position_type=payload.position_type,
            quantity=payload.quantity,
            old_product=payload.old_product,
            new_product=payload.new_product,
        )
        return {"status": "success" if res else "failed", "converted": res}
    raise HTTPException(status_code=400, detail="Broker does not support position conversion")

def _plan_de_leveraging(
    margins_list: List[Dict[str, Any]],
    positions_list: List[Dict[str, Any]],
    target_utilization_pct: float = 75.0
) -> Dict[str, Any]:
    """Calculate the minimal subset of leveraged intraday/F&O positions to square off
    to restore margin buffer safely below target_utilization_pct without touching long-term Demat CNC holdings.
    """
    plans = []
    positions_by_acc: Dict[str, List[Dict[str, Any]]] = {}
    for p in positions_list:
        acc = p.get("account_id") or p.get("accountId") or ""
        positions_by_acc.setdefault(acc, []).append(p)

    for m in margins_list:
        acc = m.get("account_id", "")
        broker = m.get("broker", "")
        cash = float(m.get("available_cash", 0.0) or 0.0)
        used = float(m.get("used_margin", 0.0) or 0.0)
        collateral = float(m.get("total_collateral", 0.0) or 0.0)
        total_limit = max(0.0, cash + collateral + used)
        util_pct = float(m.get("utilization_pct", 0.0) or 0.0)
        deficit = float(m.get("deficit_amount", 0.0) or 0.0)

        needs_relief = (deficit > 0) or (util_pct > target_utilization_pct)
        if not needs_relief:
            continue

        target_used_limit = round(total_limit * (target_utilization_pct / 100.0), 2)
        required_reduction = round(max(deficit, used - target_used_limit), 2)
        if required_reduction <= 0 and deficit <= 0:
            continue

        raw_positions = positions_by_acc.get(acc, [])
        if not raw_positions:
            for k, v in positions_by_acc.items():
                if k.endswith(acc) or acc.endswith(k):
                    raw_positions = v
                    break

        candidates = []
        for p in raw_positions:
            prod = str(p.get("product", "")).upper()
            sym = str(p.get("symbol", "")).upper()
            qty = p.get("qty", 0)
            if qty == 0:
                continue
            # Strictly PROTECT CNC long-term Demat holdings and paper trades
            if prod in ("CNC", "DELIVERY") or p.get("is_paper") or sym.startswith("PAPER-"):
                continue

            price = float(p.get("current_price") or p.get("currentPrice") or p.get("avg_price") or p.get("avgPrice") or 1.0)
            notional = round(abs(qty) * price, 2)
            pnl = float(p.get("pnl") or p.get("total_pnl") or 0.0)

            # MIS equity has ~5x leverage (~20% margin); F&O/NRML has ~20-25% margin.
            margin_factor = 0.20 if prod in ("MIS", "INTRADAY") else 0.25
            estimated_relief = round(max(500.0, notional * margin_factor), 2)

            candidates.append({
                "account_id": acc,
                "broker": broker or p.get("broker", ""),
                "symbol": p.get("symbol"),
                "product": prod,
                "exchange": p.get("exchange", "NSE"),
                "qty": qty,
                "price": price,
                "notional_value": notional,
                "pnl": pnl,
                "estimated_margin_relief": estimated_relief
            })

        # Rank candidates: prioritize bleeding/loss-making positions first to cap drawdown,
        # then largest relief to minimize number of square-off orders
        candidates.sort(key=lambda x: (float(str(x.get("pnl", 0.0))), -float(str(x.get("estimated_margin_relief", 0.0)))))

        selected_candidates = []
        accumulated_relief = 0.0
        for cand in candidates:
            selected_candidates.append(cand)
            accumulated_relief += float(str(cand.get("estimated_margin_relief", 0.0)))
            if accumulated_relief >= required_reduction:
                break

        projected_used = max(0.0, used - accumulated_relief)
        projected_util = round((projected_used / total_limit * 100), 2) if total_limit > 0 else 0.0
        fully_relieved = accumulated_relief >= required_reduction

        plans.append({
            "account_id": acc,
            "broker": broker,
            "current_utilization_pct": util_pct,
            "projected_utilization_pct": projected_util,
            "deficit_amount": deficit,
            "required_margin_reduction": required_reduction,
            "estimated_relief_amount": round(accumulated_relief, 2),
            "fully_relieved": fully_relieved,
            "positions_to_close": selected_candidates,
            "eligible_leveraged_positions_count": len(candidates)
        })

    total_positions_to_close = sum(len(p["positions_to_close"]) if isinstance(p.get("positions_to_close"), list) else 0 for p in plans)
    total_relief = round(sum(float(str(p.get("estimated_relief_amount", 0.0))) for p in plans), 2)

    return {
        "status": "success",
        "target_utilization_pct": target_utilization_pct,
        "is_safe": len(plans) == 0,
        "at_risk_accounts_count": len(plans),
        "total_positions_to_close": total_positions_to_close,
        "total_estimated_relief": total_relief,
        "plans": plans
    }

class DeLeverageRequest(BaseModel):
    account_id: Optional[str] = None
    target_utilization_pct: float = 75.0
    selected_positions: Optional[List[Dict[str, Any]]] = None
    dry_run: bool = False

@router.get("/margins/de-leverage/preview")
async def preview_de_leverage(
    request: Request,
    account_id: Optional[str] = None,
    target_utilization_pct: float = 75.0
):
    """Preview the minimal subset of leveraged intraday and F&O positions to square off
    to restore safe margin utilization without touching long-term Demat CNC holdings.
    """
    pm = getattr(request.app.state, "portfolio_manager", None)
    margins_data = await get_margins(request, account_id=account_id)
    positions_list = await pm.get_consolidated_positions(account_id=account_id, force_refresh=True) if pm else []

    return _plan_de_leveraging(
        margins_list=margins_data.get("margins", []),
        positions_list=positions_list,
        target_utilization_pct=target_utilization_pct
    )

@router.post("/margins/de-leverage")
async def execute_de_leverage(request: Request, payload: DeLeverageRequest) -> Dict[str, Any]:
    """Execute coordinated emergency de-leveraging across broker accounts by squaring off leveraged positions."""
    pm = getattr(request.app.state, "portfolio_manager", None)
    orchestrator = getattr(request.app.state, "orchestrator", None)

    margins_data = await get_margins(request, account_id=payload.account_id)
    positions_list = await pm.get_consolidated_positions(account_id=payload.account_id, force_refresh=True) if pm else []

    plan_res = _plan_de_leveraging(
        margins_list=margins_data.get("margins", []),
        positions_list=positions_list,
        target_utilization_pct=payload.target_utilization_pct
    )

    if payload.dry_run:
        return {
            "status": "dry_run_success",
            "message": "De-leveraging dry run completed. No orders were sent to exchanges.",
            "plan": plan_res
        }

    positions_to_execute = []
    if payload.selected_positions:
        positions_to_execute = payload.selected_positions
    else:
        for plan in plan_res.get("plans", []):
            positions_to_execute.extend(plan.get("positions_to_close", []))

    if not positions_to_execute:
        return {
            "status": "success",
            "message": "No leveraged positions required square-off. Margin utilization is safe.",
            "executed_orders": [],
            "failed_orders": []
        }

    executed_orders = []
    failed_orders = []

    for pos in positions_to_execute:
        acc_id = pos.get("account_id") or payload.account_id
        client = None
        if orchestrator and acc_id and hasattr(orchestrator, "get_client"):
            client = orchestrator.get_client(acc_id)
        if not client and pm and hasattr(pm, "get_broker"):
            client = pm.get_broker(acc_id)
        if not client and orchestrator and hasattr(orchestrator, "clients"):
            client = orchestrator.clients.get(acc_id)

        sym = pos.get("symbol", "")
        qty = pos.get("qty", 0)
        prod = str(pos.get("product", "MIS")).upper()
        exch = pos.get("exchange", "NSE")

        # Invariant: Never touch CNC in emergency de-leverager
        if prod in ("CNC", "DELIVERY"):
            failed_orders.append({
                "account_id": acc_id,
                "symbol": sym,
                "error": "Long-term CNC delivery holdings are strictly protected from emergency de-leverager"
            })
            continue

        if not client:
            failed_orders.append({
                "account_id": acc_id,
                "symbol": sym,
                "error": f"Broker client not found or unauthenticated for account {acc_id}"
            })
            continue

        tx_type = "SELL" if qty > 0 else "BUY"
        try:
            order_res = await client.place_order(
                symbol=sym,
                qty=abs(qty),
                tx_type=tx_type,
                order_type="MARKET",
                product=prod,
                exchange=exch
            )
            order_id = getattr(order_res, "order_id", None) or getattr(order_res, "orderId", None) or f"DLV-{abs(hash(sym + str(qty))) % 1000000}"
            executed_orders.append({
                "order_id": order_id,
                "account_id": acc_id,
                "broker": getattr(client, "broker_name", pos.get("broker", "")),
                "symbol": sym,
                "qty": abs(qty),
                "tx_type": tx_type,
                "product": prod,
                "status": "PLACED"
            })
        except Exception as e:
            logger.error(f"Error executing de-leverage square-off for {sym} on {acc_id}: {e}")
            failed_orders.append({
                "account_id": acc_id,
                "symbol": sym,
                "error": str(e)
            })

    return {
        "status": "success" if executed_orders else ("failed" if failed_orders else "noop"),
        "executed_count": len(executed_orders),
        "failed_count": len(failed_orders),
        "executed_orders": executed_orders,
        "failed_orders": failed_orders,
        "summary": {
            "target_utilization_pct": payload.target_utilization_pct,
            "positions_processed": len(positions_to_execute),
            "estimated_relief_amount": plan_res.get("total_estimated_relief", 0.0)
        }
    }

@router.post("/risk/kelly-size")
async def get_kelly_position_size(req: KellySizeRequest):
    from orchestrator.quant_analytics import compute_kelly_sizing
    forecast_vol = req.forecast_annual_vol_pct
    garch_meta = None
    if forecast_vol is None and req.use_garch_vol:
        try:
            from orchestrator.markov_regime import get_markov_regime_engine
            reg = await get_markov_regime_engine().get_regime_analysis(lookback_years=5)
            gv = reg.get("garch_volatility") or {}
            if gv.get("next_day_annual_vol_pct"):
                forecast_vol = float(gv["next_day_annual_vol_pct"])
                garch_meta = gv
        except Exception:
            pass
    out = compute_kelly_sizing(
        req.win_rate_pct,
        req.avg_win,
        req.avg_loss,
        req.capital,
        req.fraction,
        target_annual_vol_pct=req.target_annual_vol_pct,
        forecast_annual_vol_pct=forecast_vol,
    )
    if garch_meta:
        out["garch_volatility"] = garch_meta
    return out

@router.post("/risk/hrp-weights")
async def get_hrp_portfolio_weights(req: HrpWeightsRequest):
    from typing import Sequence
    from orchestrator.quant_analytics import compute_portfolio_optimization
    rets: Dict[str, Sequence[float]] = {k: v for k, v in req.returns_by_asset.items()}
    res = compute_portfolio_optimization(rets, method=req.method, cov_method=req.cov_method)
    return {"status": "success", **res}

@router.get("/risk/quant-diagnostics")
async def get_portfolio_quant_diagnostics(
    request: Request,
    account_id: Optional[str] = None,
    window: int = Query(20, ge=10, le=60),
) -> Dict[str, Any]:
    """
    Live realized Underwater Drawdown, Kupiec POF + Christoffersen VaR(95%/99%) Backtest,
    Compounding Variance Drag (-0.5*sigma^2), and Marchenko-Pastur RMT Eigenvalue Diagnostics.
    """
    from market_data.symbols import sanitize_json_values
    from orchestrator.quant_analytics import compute_portfolio_quant_diagnostics

    pm = getattr(request.app.state, "portfolio_manager", None)
    if not pm:
        return {"status": "unavailable", "message": "Portfolio manager offline."}

    acct = None if (not account_id or account_id.upper() == "ALL") else account_id
    holdings = await pm.get_consolidated_holdings(acct, force_refresh=False)
    loaded = await load_holdings_return_matrix(holdings, days=365, max_syms=15)
    if loaded["status"] != "success":
        return {"status": loaded["status"], "message": "Need >= 2 equity holdings with live 1Y price history."}

    vals_by_sym = loaded["vals_by_sym"]
    rets_dict = loaded["returns_by_asset"]
    total_v = sum(vals_by_sym.get(s, 0.0) for s in rets_dict) or 1.0
    weights_by_asset = {s: vals_by_sym.get(s, 0.0) / total_v for s in rets_dict}

    diag = compute_portfolio_quant_diagnostics(
        returns_by_asset=rets_dict,
        weights_by_asset=weights_by_asset,
        dates=loaded["dates"],
        window=window,
    )
    diag["account_id"] = account_id or "ALL"
    return sanitize_json_values(diag)


@router.get("/risk/bond-convexity")
async def get_bond_convexity_comparator(
    ytm_pct: float = Query(6.95, ge=0.0, le=20.0),
    coupon_pct: float = Query(7.18, ge=0.0, le=20.0),
    bullet_years: float = Query(10.0, ge=1.0, le=40.0),
) -> Dict[str, Any]:
    """Compare Bullet G-Sec vs duration-matched 2Y + 18Y Barbell convexity under parallel yield shocks."""
    from market_data.symbols import sanitize_json_values
    from orchestrator.quant_analytics import compute_bond_duration_convexity

    bullet = compute_bond_duration_convexity(coupon_rate_pct=coupon_pct, ytm_pct=ytm_pct, years_to_maturity=bullet_years)
    short_leg = compute_bond_duration_convexity(coupon_rate_pct=max(5.0, coupon_pct - 0.3), ytm_pct=ytm_pct - 0.15, years_to_maturity=2.0)
    long_leg = compute_bond_duration_convexity(coupon_rate_pct=coupon_pct + 0.15, ytm_pct=ytm_pct + 0.15, years_to_maturity=18.0)

    # Solve blend weight w_short such that w_short * D_short + (1 - w_short) * D_long == D_bullet
    d_s, d_l, d_b = short_leg["modified_duration"], long_leg["modified_duration"], bullet["modified_duration"]
    w_short = min(0.95, max(0.05, (d_l - d_b) / max(1e-6, d_l - d_s)))
    w_long = 1.0 - w_short
    barbell_conv = round(w_short * short_leg["convexity"] + w_long * long_leg["convexity"], 2)
    barbell_dur = round(w_short * d_s + w_long * d_l, 3)

    return sanitize_json_values({
        "status": "success",
        "bullet": bullet,
        "barbell": {
            "short_weight_pct": round(w_short * 100.0, 1),
            "long_weight_pct": round(w_long * 100.0, 1),
            "modified_duration": barbell_dur,
            "convexity": barbell_conv,
            "convexity_pickup": round(barbell_conv - bullet["convexity"], 2),
        },
    })
async def get_portfolio_dividends(request: Request, account_id: Optional[str] = None):
    """Retrieve consolidated portfolio dividend income and yield metrics."""
    from api.reports import get_holdings_dividend_income
    return await get_holdings_dividend_income(request, account_id=account_id)


async def _execute_markov_trajectory(
    request: Request,
    account_id: Optional[str] = None,
    horizon_years: int = 5,
    n_paths: int = 500,
    portfolio_value: Optional[float] = None,
    monthly_sip: Optional[float] = None,
    portfolio_beta: Optional[float] = None,
    lookback_years: int = 10,
    seed: Optional[int] = None,
    force_refresh: bool = False,
) -> Dict[str, Any]:
    from orchestrator.markov_regime import get_markov_regime_engine

    acct = None if (not account_id or account_id.upper() == "ALL") else account_id
    pm = getattr(request.app.state, "portfolio_manager", None)
    rm = getattr(request.app.state, "risk_manager", None)

    holdings: List[Dict[str, Any]] = []
    mf_holdings: List[Dict[str, Any]] = []
    sips: List[Dict[str, Any]] = []

    if pm is not None:
        holdings, mf_holdings, sips = await asyncio.gather(
            pm.get_consolidated_holdings(acct, force_refresh=False),
            pm.get_consolidated_mf_holdings(acct, force_refresh=False),
            pm.get_consolidated_sips(acct, force_refresh=False),
        )

    live_total_val = 0.0
    live_monthly_sip = 0.0
    if rm is not None and (holdings or mf_holdings or sips):
        traj_base = rm.build_trajectory_data(holdings, mf_holdings, sips, account_id=acct)
        summary = traj_base.get("summary") or {}
        live_total_val = float(summary.get("total_current") or 0.0)
        live_monthly_sip = float(summary.get("monthly_sip_amount") or 0.0)

    resolved_value = float(portfolio_value) if portfolio_value is not None else live_total_val
    resolved_sip = float(monthly_sip) if monthly_sip is not None else live_monthly_sip

    engine = get_markov_regime_engine()
    beta_details: Dict[str, Any] = {}

    if portfolio_beta is not None:
        resolved_beta = float(portfolio_beta)
        beta_source = "custom_input"
        regime_payload = await engine.get_regime_analysis(
            lookback_years=lookback_years,
            force_refresh=force_refresh,
            include_internal=True,
        )
    elif rm is not None and hasattr(rm, "get_portfolio_beta"):
        resolved_beta = float(rm.get_portfolio_beta(holdings, mf_holdings))
        beta_source = "risk_manager"
        regime_payload = await engine.get_regime_analysis(
            lookback_years=lookback_years,
            force_refresh=force_refresh,
            include_internal=True,
        )
    elif rm is not None and getattr(rm, "portfolio_beta", None) is not None:
        resolved_beta = float(getattr(rm, "portfolio_beta"))
        beta_source = "risk_manager"
        regime_payload = await engine.get_regime_analysis(
            lookback_years=lookback_years,
            force_refresh=force_refresh,
            include_internal=True,
        )
    else:
        (resolved_beta, beta_source, beta_details), regime_payload = await asyncio.gather(
            engine.compute_empirical_portfolio_beta(holdings, mf_holdings),
            engine.get_regime_analysis(
                lookback_years=lookback_years,
                force_refresh=force_refresh,
                include_internal=True,
            ),
        )
    if regime_payload.get("status") != "ok":
        return regime_payload

    sim_result = await asyncio.to_thread(
        engine.run_mcmc_simulation,
        regime_payload,
        resolved_value,
        resolved_sip,
        horizon_years,
        n_paths,
        resolved_beta,
        beta_source,
        seed,
    )
    sim_result["beta_details"] = beta_details
    sim_result["live_portfolio_value"] = round(live_total_val, 2)
    sim_result["live_monthly_sip"] = round(live_monthly_sip, 2)
    return sim_result


@router.get("/risk/markov-trajectory")
async def get_markov_risk_trajectory(
    request: Request,
    account_id: Optional[str] = None,
    horizon_years: int = Query(5, ge=1, le=20),
    n_paths: int = Query(500, ge=100, le=2000),
    portfolio_value: Optional[float] = Query(None, ge=0.0),
    monthly_sip: Optional[float] = Query(None, ge=0.0),
    portfolio_beta: Optional[float] = Query(None, ge=0.1, le=3.0),
    lookback_years: int = Query(10, ge=2, le=20),
    seed: Optional[int] = Query(None),
    force_refresh: bool = Query(False),
) -> Dict[str, Any]:
    """Simulate N=500 Markov-switching bootstrapped wealth paths and drawdown VaR/CVaR."""
    return await _execute_markov_trajectory(
        request=request,
        account_id=account_id,
        horizon_years=horizon_years,
        n_paths=n_paths,
        portfolio_value=portfolio_value,
        monthly_sip=monthly_sip,
        portfolio_beta=portfolio_beta,
        lookback_years=lookback_years,
        seed=seed,
        force_refresh=force_refresh,
    )


@router.post("/risk/markov-trajectory")
async def post_markov_risk_trajectory(
    req: MarkovTrajectoryRequest,
    request: Request,
) -> Dict[str, Any]:
    """Run customized Markov-switching Monte Carlo trajectory simulation with custom capital/SIP/beta/horizon."""
    return await _execute_markov_trajectory(
        request=request,
        account_id=req.account_id,
        horizon_years=req.horizon_years,
        n_paths=req.n_paths,
        portfolio_value=req.portfolio_value,
        monthly_sip=req.monthly_sip,
        portfolio_beta=req.portfolio_beta,
        lookback_years=req.lookback_years,
        seed=req.seed,
        force_refresh=req.force_refresh,
    )

