"""
backend/api/market_intel.py

FastAPI router exposing:
- /api/market/regime (O'Neil Nifty 50 / Bank Nifty Distribution Days & FTD status)
- /api/market/institutional-flow (Daily FII/DII Net Cash & F&O Open Interest Long Ratio)
- /api/screeners/vcp (Minervini Volatility Contraction Pattern candidates for Nifty 500)
- /api/screeners/stockbee (Stockbee Episodic Pivots & 4% Momentum Bursts)
- /api/risk/exposure-coach (Multi-account exposure posture & drawdown sentinel)
"""
from __future__ import annotations

import asyncio
import logging
from typing import Dict, Any, Optional, List, Union
from fastapi import APIRouter, Query, HTTPException, Request

from orchestrator.nifty_regime import NiftyRegimeEngine
from orchestrator.fii_dii_flow import FiiDiiFlowEngine
from orchestrator.vcp_screener import IndianVCPScreener
from orchestrator.stockbee_screener import StockbeeIndianScreener
from orchestrator.exposure_coach import VaultraExposureCoach
from orchestrator.risk_manager import RiskManager
from orchestrator.sector_rotation import NSESectorRotationEngine
from orchestrator.market_breadth import NSEMarketBreadthEngine
from orchestrator.market_valuation import NiftyFrothValuationEngine
from orchestrator.pair_trading import NSEPairTradingEngine
from orchestrator.exhaustion_reversal import ExhaustionReversalEngine
from orchestrator.statutory_costs import DalalStreetChargesEngine
from orchestrator.event_calendar import NSEEventCalendarEngine
from pydantic import BaseModel, Field
from dataclasses import asdict

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/market-intel", tags=["market-intel"])

class PositionSizeRequest(BaseModel):
    symbol: str
    entry_price: float
    stop_loss: float
    account_id: str = "vault_personal"
    account_capital: float = 1_000_000.0
    risk_pct: float = Field(default=1.0, ge=0.1, le=5.0)

class BrokerChargesRequest(BaseModel):
    segment: str = Field(..., description="'delivery' | 'intraday' | 'futures' | 'options'")
    buy_price: float = Field(..., gt=0, description="Purchase price per share / unit")
    sell_price: float = Field(..., gt=0, description="Sale price per share / unit")
    qty: int = Field(..., gt=0, description="Quantity / Lot shares")
    broker: Optional[str] = Field("all", description="Broker ID ('zerodha', 'groww', 'angelone', 'upstox', 'dhan', 'all')")

# Module singletons
_regime_engine: Optional[NiftyRegimeEngine] = None
_fii_dii_engine: Optional[FiiDiiFlowEngine] = None
_vcp_screener: Optional[IndianVCPScreener] = None
_stockbee_screener: Optional[StockbeeIndianScreener] = None
_exposure_coach: Optional[VaultraExposureCoach] = None
_risk_manager: Optional[RiskManager] = None
_sector_rotation_engine: Optional[NSESectorRotationEngine] = None
_market_breadth_engine: Optional[NSEMarketBreadthEngine] = None
_market_valuation_engine: Optional[NiftyFrothValuationEngine] = None
_pair_trading_engine: Optional[NSEPairTradingEngine] = None
_exhaustion_reversal_engine: Optional[ExhaustionReversalEngine] = None
_calendar_engine: Optional[NSEEventCalendarEngine] = None

def get_regime_engine() -> NiftyRegimeEngine:
    global _regime_engine
    if _regime_engine is None:
        _regime_engine = NiftyRegimeEngine()
    return _regime_engine

def get_fii_dii_engine() -> FiiDiiFlowEngine:
    global _fii_dii_engine
    if _fii_dii_engine is None:
        _fii_dii_engine = FiiDiiFlowEngine()
    return _fii_dii_engine

def get_vcp_screener() -> IndianVCPScreener:
    global _vcp_screener
    if _vcp_screener is None:
        _vcp_screener = IndianVCPScreener()
    return _vcp_screener

def get_stockbee_screener() -> StockbeeIndianScreener:
    global _stockbee_screener
    if _stockbee_screener is None:
        _stockbee_screener = StockbeeIndianScreener()
    return _stockbee_screener

def get_exposure_coach() -> VaultraExposureCoach:
    global _exposure_coach
    if _exposure_coach is None:
        _exposure_coach = VaultraExposureCoach(get_regime_engine(), get_fii_dii_engine())
    return _exposure_coach

def get_risk_manager() -> RiskManager:
    global _risk_manager
    if _risk_manager is None:
        _risk_manager = RiskManager()
    return _risk_manager

def get_sector_rotation_engine() -> NSESectorRotationEngine:
    global _sector_rotation_engine
    if _sector_rotation_engine is None:
        _sector_rotation_engine = NSESectorRotationEngine()
    return _sector_rotation_engine

def get_market_breadth_engine() -> NSEMarketBreadthEngine:
    global _market_breadth_engine
    if _market_breadth_engine is None:
        _market_breadth_engine = NSEMarketBreadthEngine()
    return _market_breadth_engine

def get_market_valuation_engine() -> NiftyFrothValuationEngine:
    global _market_valuation_engine
    if _market_valuation_engine is None:
        _market_valuation_engine = NiftyFrothValuationEngine()
    return _market_valuation_engine

def get_pair_trading_engine() -> NSEPairTradingEngine:
    global _pair_trading_engine
    if _pair_trading_engine is None:
        _pair_trading_engine = NSEPairTradingEngine()
    return _pair_trading_engine

def get_exhaustion_reversal_engine() -> ExhaustionReversalEngine:
    global _exhaustion_reversal_engine
    if _exhaustion_reversal_engine is None:
        _exhaustion_reversal_engine = ExhaustionReversalEngine()
    return _exhaustion_reversal_engine

def get_calendar_engine() -> NSEEventCalendarEngine:
    global _calendar_engine
    if _calendar_engine is None:
        _calendar_engine = NSEEventCalendarEngine()
    return _calendar_engine


@router.get("/regime")
async def get_market_regime(
    symbol: str = Query("^NSEI", description="Index ticker: ^NSEI (Nifty 50) or ^NSEBANK (Bank Nifty)")
) -> Dict[str, Any]:
    """Return O'Neil IBD Distribution Day count, invalidation status, and market regime."""
    try:
        engine = get_regime_engine()
        state = await engine.evaluate_regime(symbol)
        return asdict(state)
    except Exception as e:
        logger.error(f"Error evaluating market regime for {symbol}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/institutional-flow")
async def get_institutional_flow() -> Dict[str, Any]:
    """Return latest FII/DII net cash market flows, F&O Participant Open Interest, and sentiment score."""
    try:
        engine = get_fii_dii_engine()
        snapshot = await asyncio.to_thread(engine.get_latest_sentiment)
        return asdict(snapshot)
    except Exception as e:
        logger.error(f"Error fetching institutional flow: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/screeners/vcp")
async def get_vcp_candidates(
    force_refresh: bool = Query(False, description="Bypass cache and rescan universe")
) -> Dict[str, Any]:
    """Screen Nifty universe for Minervini Volatility Contraction Pattern (VCP) setups."""
    try:
        screener = get_vcp_screener()
        candidates = await screener.scan_universe(force_refresh=force_refresh)
        return {
            "screener": "Minervini VCP",
            "count": len(candidates),
            "candidates": [asdict(c) for c in candidates]
        }
    except Exception as e:
        logger.error(f"Error executing VCP screener: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/screeners/stockbee")
async def get_stockbee_candidates(
    force_refresh: bool = Query(False, description="Bypass cache and rescan universe")
) -> Dict[str, Any]:
    """Screen Nifty universe for Stockbee Episodic Pivots (EP) and 4% Momentum Bursts (MB)."""
    try:
        screener = get_stockbee_screener()
        candidates = await screener.scan_universe(force_refresh=force_refresh)
        return {
            "screener": "Stockbee Momentum (EP / 4% MB)",
            "count": len(candidates),
            "candidates": [asdict(c) for c in candidates]
        }
    except Exception as e:
        logger.error(f"Error executing Stockbee screener: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/risk/exposure-coach")
async def get_exposure_coach_posture(
    symbol: str = Query("^NSEI", description="Benchmark index for regime tracking")
) -> Dict[str, Any]:
    """Synthesizes O'Neil regime, FII/DII institutional flow, and 5-vault circuit health into global posture."""
    try:
        coach = get_exposure_coach()
        rm = get_risk_manager()
        posture = await coach.evaluate_posture(symbol=symbol, account_circuits=rm.account_circuits)
        return asdict(posture)
    except Exception as e:
        logger.error(f"Error evaluating exposure posture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/risk/position-size")
async def calculate_position_size(req: PositionSizeRequest) -> Dict[str, Any]:
    """Calculate ATR/Fixed Fractional position size and validate against account circuit breaker."""
    try:
        rm = get_risk_manager()
        result = rm.calculate_position_size(
            symbol=req.symbol,
            entry_price=req.entry_price,
            stop_loss=req.stop_loss,
            account_id=req.account_id,
            account_capital=req.account_capital,
            risk_pct=req.risk_pct
        )
        return result
    except Exception as e:
        logger.error(f"Error calculating position size: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/sector-rotation")
async def get_sector_rotation(
    force_refresh: bool = Query(False, description="Bypass cache and recalculate RRG rotation")
) -> Dict[str, Any]:
    """Return 12 NSE sectoral & thematic indices RRG quadrants (Leading, Weakening, Lagging, Improving) and Cyclical vs Defensive tilt."""
    try:
        engine = get_sector_rotation_engine()
        report = await engine.evaluate_rotation(force_refresh=force_refresh)
        return asdict(report)
    except Exception as e:
        logger.error(f"Error evaluating sector rotation: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/sector-rotation/replay")
async def get_sector_rotation_replay() -> Dict[str, Any]:
    """Return intraday sector rotation replay deltas and 20 Market-Lab NSE thematic baskets."""
    try:
        engine = get_sector_rotation_engine()
        await engine.evaluate_rotation(force_refresh=False)
        return await asyncio.to_thread(engine.get_intraday_replay)
    except Exception as e:
        logger.error(f"Error fetching sector rotation replay: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/market-breadth")
async def get_market_breadth(
    force_refresh: bool = Query(False, description="Bypass cache and recalculate market breadth")
) -> Dict[str, Any]:
    """Return multi-DMA participation (% > 20/50/200 DMA), McClellan Oscillator/Summation, Zweig thrust, and 0-100 Breadth Health Score."""
    try:
        engine = get_market_breadth_engine()
        snapshot = await engine.evaluate_breadth(force_refresh=force_refresh)
        return asdict(snapshot)
    except Exception as e:
        logger.error(f"Error evaluating market breadth: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/valuation-froth")
async def get_valuation_froth(
    pe: Optional[float] = Query(None, description="Optional custom Nifty Trailing Consolidated P/E"),
    gsec: Optional[float] = Query(None, description="Optional custom India 10Y G-Sec yield %"),
    vix: Optional[float] = Query(None, description="Optional custom India VIX"),
    force_refresh: bool = Query(False, description="Bypass cache")
) -> Dict[str, Any]:
    """Return Nifty P/E percentile (post-March 2021 consolidated basis), Yield Gap vs 10Y G-Sec (BEER), Buffett indicator, and 0-100 Froth Score."""
    try:
        engine = get_market_valuation_engine()
        breadth_score = None
        try:
            b_snap = await get_market_breadth_engine().evaluate_breadth(force_refresh=False)
            if b_snap and b_snap.status != "DATA_UNAVAILABLE":
                breadth_score = b_snap.breadth_health_score
        except Exception:
            pass
        report = await asyncio.to_thread(
            engine.evaluate_valuation,
            pe=pe, gsec_yield=gsec, vix=vix, breadth_score=breadth_score, force_refresh=force_refresh
        )
        return asdict(report)
    except Exception as e:
        logger.error(f"Error evaluating valuation froth: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/pairs")
async def get_pair_trading_signals(
    force_refresh: bool = Query(False, description="Bypass cache and recalculate cointegration spreads")
) -> Dict[str, Any]:
    """Return statistical cointegration, Ornstein-Uhlenbeck half-life, and live Z-score spread signals for liquid NSE pairs."""
    try:
        engine = get_pair_trading_engine()
        report = await engine.evaluate_pairs(force_refresh=force_refresh)
        return asdict(report)
    except Exception as e:
        logger.error(f"Error evaluating pairs: {e}")
        raise HTTPException(status_code=500, detail=str(e))


class PairBasketExecuteRequest(BaseModel):
    pair_id: str
    symbol_a: str
    symbol_b: str
    action_a: str = "BUY"
    action_b: str = "SELL"
    qty_a: int = Field(..., gt=0)
    qty_b: int = Field(..., gt=0)
    product: str = "NRML"
    order_type: str = "MARKET"
    accounts: Union[List[str], str] = "ALL"
    autoslice: bool = False


@router.post("/pairs/execute")
async def execute_pair_basket(req: PairBasketExecuteRequest, request: Request) -> Dict[str, Any]:
    """
    Executes a 2-leg statistical arbitrage pairs trading basket simultaneously.
    Validates legs and dispatches atomic orders via orchestrator basket.
    """
    orchestrator = getattr(request.app.state, "orchestrator", None)
    if not orchestrator:
        raise HTTPException(status_code=503, detail="Broker orchestrator not initialized")

    sym_a = req.symbol_a.replace(".NS", "").strip().upper()
    sym_b = req.symbol_b.replace(".NS", "").strip().upper()
    act_a = req.action_a.strip().upper()
    act_b = req.action_b.strip().upper()

    if act_a not in ("BUY", "SELL") or act_b not in ("BUY", "SELL"):
        raise HTTPException(status_code=400, detail="Invalid transaction action for pair legs")

    results = []
    try:
        # Leg A
        resp_a = await orchestrator.execute_order_basket(
            symbol=sym_a,
            total_qty=req.qty_a,
            tx_type=act_a,
            order_type=req.order_type,
            product=req.product,
            accounts=req.accounts,
            autoslice=req.autoslice
        )
        results.append({
            "leg": "A",
            "symbol": sym_a,
            "action": act_a,
            "quantity": req.qty_a,
            "orders": [r.__dict__ if hasattr(r, "__dict__") else r for r in resp_a]
        })

        # Leg B
        resp_b = await orchestrator.execute_order_basket(
            symbol=sym_b,
            total_qty=req.qty_b,
            tx_type=act_b,
            order_type=req.order_type,
            product=req.product,
            accounts=req.accounts,
            autoslice=req.autoslice
        )
        results.append({
            "leg": "B",
            "symbol": sym_b,
            "action": act_b,
            "quantity": req.qty_b,
            "orders": [r.__dict__ if hasattr(r, "__dict__") else r for r in resp_b]
        })
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Error executing pair basket: {e}")
        raise HTTPException(status_code=500, detail=f"Pair execution failure: {e}")

    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        pm.invalidate_cache()

    return {
        "status": "success",
        "pair_id": req.pair_id,
        "legs": results,
        "message": f"Pair basket for {sym_a} ({act_a} {req.qty_a}) & {sym_b} ({act_b} {req.qty_b}) executed successfully."
    }


@router.get("/exhaustion-reversals")
async def get_exhaustion_reversals(
    force_refresh: bool = Query(False, description="Bypass cache and rescan for climax and washout pivots")
) -> Dict[str, Any]:
    """Return Parabolic Climax Tops and Washout Capitulation Bottoms across NSE F&O universe."""
    try:
        engine = get_exhaustion_reversal_engine()
        report = await engine.scan_exhaustion_reversals(force_refresh=force_refresh)
        return asdict(report)
    except Exception as e:
        logger.error(f"Error scanning exhaustion reversals: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/calculator/charges")
async def calculate_broker_charges(req: BrokerChargesRequest) -> Dict[str, Any]:
    """Calculate exact roundtrip April 2026 statutory charges, taxes, breakeven, and 5-broker comparison."""
    try:
        if req.broker and req.broker.lower() != "all":
            result = DalalStreetChargesEngine.calculate_roundtrip(
                segment=req.segment,
                buy_price=req.buy_price,
                sell_price=req.sell_price,
                qty=req.qty,
                broker_id=req.broker
            )
            return {"broker": result}
        else:
            return DalalStreetChargesEngine.compare_all_brokers(
                segment=req.segment,
                buy_price=req.buy_price,
                sell_price=req.sell_price,
                qty=req.qty
            )
    except Exception as e:
        logger.error(f"Error calculating broker charges: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/event-calendar")
async def get_event_calendar(
    horizon_days: int = Query(30, description="Horizon in days to look ahead for events")
) -> Dict[str, Any]:
    """Return Dalal Street statutory trading holidays, Tuesday/Thursday expiry holiday shifts, RBI MPC, and FOMC macro risks."""
    try:
        engine = get_calendar_engine()
        return await asyncio.to_thread(engine.generate_calendar_report)
    except Exception as e:
        logger.error(f"Error generating event calendar: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/event-watcher")
async def get_active_event_watcher(
    request: Request,
    symbol: str = Query("NIFTY 50", description="Target benchmark/symbol for spread check"),
) -> Dict[str, Any]:
    """Active News-Candle Event Watcher: T-minus countdown and 5-point pre-flight checklist."""
    try:
        engine = get_calendar_engine()
        orch = getattr(request.app.state, "orchestrator", None)
        clients = getattr(orch, "clients", None) or []
        feed_connected = len(clients) > 0
        live_spread_pct: Optional[float] = None
        if feed_connected:
            try:
                quotes = await clients[0].get_quote([f"NSE:{symbol}"])
                q = quotes.get(f"NSE:{symbol}") if isinstance(quotes, dict) else None
                if isinstance(q, dict):
                    ohlc = q.get("ohlc") or {}
                    high = float(ohlc.get("high") or 0.0)
                    low = float(ohlc.get("low") or 0.0)
                    last_p = float(q.get("last_price") or 0.0)
                    if last_p > 0 and high >= low > 0:
                        live_spread_pct = round(((high - low) / last_p) * 100.0, 2)
            except Exception:
                live_spread_pct = None
        return engine.get_active_event_watcher(symbol=symbol, live_spread_pct=live_spread_pct, feed_connected=feed_connected)
    except Exception as e:
        logger.error(f"Error in event-watcher: {e}")
        raise HTTPException(status_code=500, detail=str(e))


_multibagger_engine = None


def get_multibagger_engine():
    global _multibagger_engine
    if _multibagger_engine is None:
        from orchestrator.multibagger_engine import MultibaggerResearchEngine
        _multibagger_engine = MultibaggerResearchEngine()
    return _multibagger_engine


@router.get("/multibagger/analyze/{symbol}")
async def analyze_multibagger_symbol(
    symbol: str,
    force_refresh: bool = Query(False),
) -> Dict[str, Any]:
    """Run the 80-point India Multibagger Scorecard & Red-Flag audit for a single NSE/BSE symbol."""
    try:
        engine = get_multibagger_engine()
        data = await engine.analyze_symbol(symbol, force_refresh=force_refresh)
        return {"status": "success", "analysis": data}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Multibagger analysis error for {symbol}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/multibagger/themes")
async def get_multibagger_themes(
    theme_id: Optional[str] = Query(None),
    scan: bool = Query(False),
) -> Dict[str, Any]:
    """List India structural themes (PLI, China+1, Defence, Infra, EV, Digital, Healthcare) and optionally score constituents."""
    from orchestrator.multibagger_engine import INDIA_THEMES

    themes_list = list(INDIA_THEMES.values())
    scanned_results: List[Dict[str, Any]] = []
    if theme_id and theme_id in INDIA_THEMES and scan:
        engine = get_multibagger_engine()
        scanned_results = await engine.scan_symbols(INDIA_THEMES[theme_id]["symbols"], limit=6)

    return {
        "status": "success",
        "themes": themes_list,
        "selected_theme": theme_id,
        "candidates": scanned_results,
    }


class MultibaggerMarketScanRequest(BaseModel):
    scope: str = Field("ALL_500", description="ALL_500 or ABOVE_200DMA")
    sector: Optional[str] = Field(None, description="Optional NSE sector filter")
    max_symbols: int = Field(50, ge=10, le=150, description="Max Stage-1 qualified symbols to deeply score")


@router.post("/multibagger/market-scan/start")
async def start_multibagger_market_scan(req: MultibaggerMarketScanRequest = MultibaggerMarketScanRequest()) -> Dict[str, Any]:
    """Start 2-stage entire-market-span Multibagger scan across Nifty 500 / Market-Lab NSE Mainboard."""
    engine = get_multibagger_engine()
    return await engine.start_market_scan(scope=req.scope, sector=req.sector, max_symbols=req.max_symbols)


@router.get("/multibagger/market-scan/status")
async def get_multibagger_market_scan_status() -> Dict[str, Any]:
    """Poll live progress of the background Multibagger market-span scan."""
    engine = get_multibagger_engine()
    return engine.get_market_scan_status()


@router.get("/multibagger/market-scan/results")
async def get_multibagger_market_scan_results(
    min_score: int = Query(0),
    cap_10x_only: bool = Query(False),
    min_roce: Optional[float] = Query(None),
    max_de: Optional[float] = Query(None),
    min_promoter: Optional[float] = Query(None),
    above_200dma: bool = Query(False),
    tier: Optional[str] = Query("ALL"),
) -> Dict[str, Any]:
    """Return filtered market-span Multibagger candidates and market-cap tier distribution."""
    engine = get_multibagger_engine()
    return engine.get_market_scan_results(
        min_score=min_score,
        cap_10x_only=cap_10x_only,
        min_roce=min_roce,
        max_de=max_de,
        min_promoter=min_promoter,
        above_200dma=above_200dma,
        tier=tier,
    )


@router.post("/multibagger/market-scan/cancel")
async def cancel_multibagger_market_scan() -> Dict[str, Any]:
    """Cancel active background Multibagger market-span scan."""
    engine = get_multibagger_engine()
    return engine.cancel_market_scan()


@router.get("/multibagger/portfolio-audit")
async def audit_portfolio_multibagger(request: Request) -> Dict[str, Any]:
    """Score the user's real connected equity holdings using the 80-point Multibagger framework."""
    try:
        pm = getattr(request.app.state, "portfolio_manager", None)
        orchestrator = getattr(request.app.state, "orchestrator", None)
        symbols: List[str] = []

        if pm and hasattr(pm, "get_consolidated_holdings"):
            holdings = await pm.get_consolidated_holdings()
            for h in holdings or []:
                sym = getattr(h, "symbol", None) or (h.get("symbol") if isinstance(h, dict) else None)
                if sym:
                    symbols.append(str(sym))
        elif orchestrator and hasattr(orchestrator, "get_all_holdings"):
            holdings = await orchestrator.get_all_holdings()
            for h in holdings or []:
                sym = getattr(h, "symbol", None) or (h.get("symbol") if isinstance(h, dict) else None)
                if sym:
                    symbols.append(str(sym))

        if not symbols:
            return {
                "status": "success",
                "holdings_count": 0,
                "results": [],
                "message": "No connected equity holdings found to audit.",
            }

        engine = get_multibagger_engine()
        results = await engine.scan_symbols(symbols, limit=12)
        return {
            "status": "success",
            "holdings_count": len(results),
            "results": results,
        }
    except Exception as e:
        logger.error(f"Portfolio multibagger audit error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/multibagger/watchlist-audit")
async def audit_watchlist_multibagger(
    request: Request,
    watchlist_id: str = Query(default="ALL_CUSTOM", description="Watchlist ID, ALL_CUSTOM, or ALL"),
) -> Dict[str, Any]:
    """Score all watchlisted equity symbols using the 80-point Multibagger framework."""
    try:
        from api.watchlists import get_all_watchlists

        wl_res = await get_all_watchlists(request)
        watchlists = wl_res.get("watchlists", []) if isinstance(wl_res, dict) else []

        symbols: List[str] = []
        seen = set()
        for wl in watchlists:
            cat = str(wl.get("category") or "").lower()
            wl_id = str(wl.get("id") or "")
            if cat == "indices":
                continue
            if watchlist_id == "ALL_CUSTOM":
                if cat != "custom":
                    continue
            elif watchlist_id != "ALL" and wl_id != watchlist_id:
                continue

            for s in wl.get("symbols") or []:
                clean = str(s).strip().upper()
                if clean and clean not in seen and " " not in clean:
                    seen.add(clean)
                    symbols.append(clean)

        if not symbols:
            return {
                "status": "success",
                "watchlist_id": watchlist_id,
                "scanned_count": 0,
                "results": [],
                "message": "No watchlisted equity symbols found to scan.",
            }

        engine = get_multibagger_engine()
        results = await engine.scan_symbols(symbols, limit=min(24, len(symbols)))
        return {
            "status": "success",
            "watchlist_id": watchlist_id,
            "scanned_count": len(results),
            "results": results,
        }
    except Exception as e:
        logger.error(f"Watchlist multibagger audit error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/markov-regime")
async def get_markov_regime(
    lookback_years: int = Query(10, ge=2, le=20, description="Multi-year ^NSEI & ^INDIAVIX lookback window"),
    force_refresh: bool = Query(False, description="Bypass cache and refit 3-state Gaussian HMM"),
) -> Dict[str, Any]:
    """
    Return 3-state Gaussian HMM regime classification (Bull / Chop / Bear) on aligned
    Nifty 50 (^NSEI) & India VIX (^INDIAVIX), empirical 3x3 transition matrix P_ij,
    5-day transition probabilities P^5, stationary distribution pi, and expected durations.
    """
    try:
        from orchestrator.markov_regime import get_markov_regime_engine
        engine = get_markov_regime_engine()
        return await engine.get_regime_analysis(
            lookback_years=lookback_years,
            force_refresh=force_refresh,
        )
    except Exception as e:
        logger.error(f"Error evaluating Markov regime: {e}")
        raise HTTPException(status_code=500, detail=str(e))


class StrategyNoteCreateRequest(BaseModel):
    title: str
    thesis_markdown: str
    strategy_id: Optional[str] = "GENERAL"
    symbol: Optional[str] = ""
    tags: List[str] = Field(default_factory=list)
    robustness_score: Optional[str] = None
    wfe_ratio: Optional[float] = None
    post_mortem_verdict: Optional[str] = None
    verdict: Optional[str] = None
    snapshot_id: Optional[str] = None
    failure_reasons: Optional[List[str]] = None


class PostMortemRequest(BaseModel):
    strategy_id: str = "PORTFOLIO_DESK"
    operating_cost_inr: float = 0.0
    trades: Optional[List[Dict[str, Any]]] = None


@router.get("/global-timezone")
async def get_global_timezone_macro(force_refresh: bool = Query(False)) -> Dict[str, Any]:
    """Global Timezone & Cross-Session Macro Lead-Lag Scanner (Feature 2.3)."""
    try:
        from orchestrator.macro_timezone import get_global_timezone_scanner
        return await get_global_timezone_scanner().scan(force_refresh=force_refresh)
    except Exception as e:
        logger.error(f"Error scanning global timezone macro: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/safety-check/{symbol}")
async def get_equity_safety_check(symbol: str) -> Dict[str, Any]:
    """Equity Governance, Promoter/Inst Ownership & Microstructure Trap Risk Shield (Feature 3.2)."""
    try:
        from orchestrator.trap_shield import evaluate_equity_safety
        return await evaluate_equity_safety(symbol)
    except Exception as e:
        logger.error(f"Error evaluating safety shield for {symbol}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/strategy-brain")
async def get_strategy_brain_notes(
    query: Optional[str] = Query(None),
    strategy_tag: Optional[str] = Query(None),
    verdict: Optional[str] = Query(None),
) -> Dict[str, Any]:
    """AI Strategy Knowledge Base / Second Brain notes (Feature 6.2)."""
    from orchestrator.strategy_brain import list_brain_notes
    notes = list_brain_notes(query=query, strategy_tag=strategy_tag, verdict=verdict)
    return {"status": "success", "count": len(notes), "notes": notes}


@router.post("/strategy-brain")
async def create_strategy_brain_note(req: StrategyNoteCreateRequest) -> Dict[str, Any]:
    """Persist a research thesis, parameter insight, or post-mortem into Second Brain."""
    from orchestrator.strategy_brain import add_brain_note
    note = add_brain_note(
        title=req.title,
        thesis_markdown=req.thesis_markdown,
        strategy_id=req.strategy_id,
        symbol=req.symbol,
        tags=req.tags,
        robustness_score=req.robustness_score,
        wfe_ratio=req.wfe_ratio,
        post_mortem_verdict=req.post_mortem_verdict,
        verdict=req.verdict,
        snapshot_id=req.snapshot_id,
        failure_reasons=req.failure_reasons,
    )
    return {"status": "success", "note": note}


@router.delete("/strategy-brain/{note_id}")
async def delete_strategy_brain_note(note_id: str) -> Dict[str, Any]:
    """Remove a Strategy Second Brain entry."""
    from orchestrator.strategy_brain import delete_brain_note
    removed = delete_brain_note(note_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Note not found")
    return {"status": "success", "deleted_id": note_id}


@router.post("/strategy-postmortem")
async def analyze_strategy_postmortem(req: PostMortemRequest) -> Dict[str, Any]:
    """Closed-Loop Post-Mortem & Bot Survival ROI Audit (Features 5.2 & 5.3)."""
    from orchestrator.strategy_brain import run_trade_post_mortem
    trades = list(req.trades or [])
    if not trades:
        try:
            from orchestrator.algo_scheduler import algo_scheduler
            closed = algo_scheduler.get_paper_positions().get("closed_trades", []) if hasattr(algo_scheduler, "get_paper_positions") else []
            trades = closed or []
        except Exception:
            trades = []
    return run_trade_post_mortem(
        trades=trades,
        strategy_id=req.strategy_id,
        operating_cost_inr=req.operating_cost_inr,
    )


@router.get("/market-lab/status")
async def get_market_lab_status() -> Dict[str, Any]:
    """Return Market-Lab backfill cache inventory and lagged pre-session Nifty/VIX regime."""
    from orchestrator.market_lab_bridge import get_backfill_status, get_pre_session_market_regime
    return {
        "status": "success",
        "backfill": await asyncio.to_thread(get_backfill_status),
        "pre_session_regime": await asyncio.to_thread(get_pre_session_market_regime),
    }


@router.get("/research-dossier/{symbol}")
async def get_nse_research_dossier(
    symbol: str,
    force_refresh: bool = Query(False),
) -> Dict[str, Any]:
    """Return Market-Lab NSE Integrated Filings, Delivery %, 11-driver macro scorecard & SWOT dossier."""
    from orchestrator.market_lab_bridge import fetch_nse_research_dossier
    clean = (symbol or "").strip().upper()
    if not clean:
        raise HTTPException(status_code=400, detail="Symbol is required")
    return await asyncio.to_thread(fetch_nse_research_dossier, clean, force_refresh)


@router.get("/premarket-brief")
async def get_premarket_brief() -> Dict[str, Any]:
    """Unified 08:45 IST Pre-Market Brief combining Regime, FII/DII Flow, Global Timezones, and Event Calendar."""
    import datetime as dt
    import zoneinfo

    ist = zoneinfo.ZoneInfo("Asia/Kolkata")
    now_ist = dt.datetime.now(ist)

    async def _safe_regime():
        try:
            return await get_regime_engine().get_regime_report()
        except Exception:
            return None

    async def _safe_flow():
        try:
            return await get_fii_dii_engine().get_latest_flows()
        except Exception:
            return None

    async def _safe_cal():
        try:
            return await asyncio.to_thread(get_calendar_engine().generate_calendar_report)
        except Exception:
            return None

    async def _safe_tz():
        try:
            from orchestrator.macro_timezone import get_global_timezone_radar
            return await asyncio.to_thread(get_global_timezone_radar, False)
        except Exception:
            return None

    regime, flow, calendar, tz_macro = await asyncio.gather(
        _safe_regime(), _safe_flow(), _safe_cal(), _safe_tz()
    )

    return {
        "status": "success",
        "generated_at_ist": now_ist.strftime("%Y-%m-%d %H:%M IST"),
        "regime": regime,
        "institutional_flow": flow,
        "event_calendar": {
            "risk_level": calendar.get("risk_level") if isinstance(calendar, dict) else "UNAVAILABLE",
            "posture_directive": calendar.get("posture_directive") if isinstance(calendar, dict) else None,
            "next_event": (calendar.get("upcoming_events") or [None])[0] if isinstance(calendar, dict) else None,
        },
        "global_macro": tz_macro,
    }


