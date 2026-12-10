"""
API router for Verified Financial Market News & AI Holding Rebalancing Engine.
"""
from __future__ import annotations
import asyncio
import logging
from fastapi import APIRouter, Request, Query, HTTPException
from typing import Dict, Any, Optional
from pydantic import BaseModel

from orchestrator.news_aggregator import NewsAggregator

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/news", tags=["Verified Market News & Rebalancing"])
news_aggregator = NewsAggregator()

class RebalanceActionRequest(BaseModel):
  account_id: str = "ALL"
  symbol: str
  action: str  # ACCUMULATE, HEDGE_OR_TRIM, REBALANCE_HOLD
  amount: float
  order_type: str = "LIMIT"

@router.get("", response_model=Dict[str, Any])
@router.get("/", response_model=Dict[str, Any])
async def get_market_news_and_suggestions(
  request: Request,
  account_id: str = Query("ALL", description="Filter by account vault ID or ALL")
):
  """
  Returns verified real-time financial market news, tagged with sentiment,
  impact level, and AI rebalancing suggestions tailored to user holdings.
  """
  stock_holdings = []
  mf_holdings = []
  pm = getattr(request.app.state, "portfolio_manager", None)
  if pm:
    try:
      stock_holdings, mf_holdings = await asyncio.gather(
        pm.get_consolidated_holdings(account_id),
        pm.get_consolidated_mf_holdings(account_id),
      )
    except Exception as e:
      logger.warning(f"News impact holdings fetch error: {e}")

  analysis = await asyncio.to_thread(news_aggregator.analyze_holding_impact, stock_holdings or [], mf_holdings or [])
  return analysis

@router.get("/holding-impact", response_model=Dict[str, Any])
async def get_holding_news_impact(
  request: Request,
  symbol: Optional[str] = Query(None, description="Optional symbol filter (e.g. HDFCBANK)")
):
  """
  Returns verified news items affecting specific portfolio holdings.
  """
  stock_holdings = []
  pm = getattr(request.app.state, "portfolio_manager", None)
  if pm:
    try:
      stock_holdings = await pm.get_consolidated_holdings("ALL")
    except Exception as e:
      logger.warning(f"News holding impact fetch error: {e}")

  analysis = await asyncio.to_thread(news_aggregator.analyze_holding_impact, stock_holdings or [])
  if symbol:
    sym_upper = symbol.upper()
    impact_list = analysis.get("holding_impact_map", {}).get(sym_upper, [])
    return {
      "symbol": sym_upper,
      "impact_count": len(impact_list),
      "news": impact_list
    }
  return analysis.get("holding_impact_map", {})

@router.post("/rebalance-action", response_model=Dict[str, Any])
async def execute_ai_news_rebalance(
  req: RebalanceActionRequest,
  request: Request
):
  """
  Executes or queues a 1-click AI news rebalance trade across connected broker vaults.
  """
  orchestrator = request.app.state.orchestrator
  sym = req.symbol.strip().upper()
  tx_type = "BUY" if req.action in ("ACCUMULATE", "BUY", "LONG_TERM_ADD") else "SELL"

  # Fetch live price via authenticated broker or yfinance
  last_price = 0.0
  broker = orchestrator.get_broker("zerodha") if hasattr(orchestrator, "get_broker") else None
  if broker and getattr(broker, "is_authenticated", False):
    try:
      quotes = await broker.get_quotes([sym])
      q = quotes.get(sym) or quotes.get(f"NSE:{sym}")
      if q:
        last_price = float(getattr(q, "ltp", 0.0) if not isinstance(q, dict) else q.get("ltp", 0.0))
    except Exception as e:
      logger.debug(f"Broker quote lookup failed for {sym}: {e}")

  if last_price <= 0:
    from api.market import _sync_fetch_yf_quotes
    yf_quotes = await asyncio.to_thread(_sync_fetch_yf_quotes, [sym])
    last_price = float((yf_quotes.get(sym) or {}).get("ltp", 0.0))

  if last_price <= 0:
    raise HTTPException(status_code=400, detail=f"Unable to fetch live price for {sym}. Ensure market data feed is active.")

  qty = max(1, int(req.amount / last_price))
  risk_manager = getattr(request.app.state, "risk_manager", None)
  if risk_manager and hasattr(risk_manager, "verify_order"):
    risk_res = risk_manager.verify_order(sym, qty, last_price)
    if not risk_res.get("approved", True):
      raise HTTPException(status_code=403, detail=risk_res.get("reason") or "Order blocked by risk circuit breaker")

  target_accounts = "ALL" if req.account_id == "ALL" else [req.account_id]
  try:
    responses = await orchestrator.execute_order_basket(
      symbol=sym,
      total_qty=qty,
      tx_type=tx_type,
      order_type=req.order_type.upper(),
      product="CNC",
      accounts=target_accounts,
      price=last_price,
    )
  except ValueError as ve:
    raise HTTPException(status_code=400, detail=str(ve))

  first_id = responses[0].order_id if responses else "ORD_NEWS"
  return {
    "status": "EXECUTED",
    "order_id": first_id,
    "responses": [r.__dict__ for r in responses],
    "symbol": sym,
    "action": req.action,
    "transaction_type": tx_type,
    "quantity": qty,
    "execution_price": last_price,
    "message": f"AI News Rebalance executed: {tx_type} {qty} shares of {sym} @ ₹{last_price}."
  }
