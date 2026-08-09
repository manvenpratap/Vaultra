"""PortfolioManager class with individual and family portfolio analyzer."""
from __future__ import annotations
import asyncio
from typing import List, Dict, Any, Optional
from brokers.base import BrokerClient, Holding, Position, MFHolding
from .multi_broker import MultiBrokerOrchestrator

SECTOR_MAPPING = {
    "TCS": "IT / Tech",
    "INFY": "IT / Tech",
    "WIPRO": "IT / Tech",
    "HCLTECH": "IT / Tech",
    "TECHM": "IT / Tech",
    "RELIANCE": "Energy & Oil",
    "HDFCBANK": "Banking & Financials",
    "ICICIBANK": "Banking & Financials",
    "SBIN": "Banking & Financials",
    "JIOFIN": "Banking & Financials",
    "POONAWALLA": "Banking & Financials",
    "GLENMARK": "Pharma & Healthcare",
    "GUFICBIO": "Pharma & Healthcare",
    "LUPIN": "Pharma & Healthcare",
    "ELGIEQUIP": "Capital Goods & Eng",
    "WABAG": "Infrastructure & Eng",
    "NATIONALUM": "Metals & Mining",
    "COALINDIA": "Metals & Mining",
    "NMDC": "Metals & Mining",
    "SAILIFE": "Metals & Mining",
    "PRESTIGE": "Real Estate",
    "EMCURE": "Pharma & Healthcare"
}

class PortfolioManager:
    def __init__(self, orchestrator: MultiBrokerOrchestrator):
        self.orchestrator = orchestrator

    async def get_consolidated_holdings(self, account_id: Optional[str] = None) -> List[Dict[str, Any]]:
        clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if c.account_id == account_id]

        tasks = [client.get_holdings() for client in clients]
        results = await asyncio.gather(*tasks)
        
        aggregated: Dict[str, Dict[str, Any]] = {}
        for account_holdings in results:
            for holding in account_holdings:
                if holding.symbol not in aggregated:
                    aggregated[holding.symbol] = {
                        "symbol": holding.symbol,
                        "qty": 0,
                        "total_qty": 0,
                        "avgPrice": 0.0,
                        "avg_price": 0.0,
                        "currentPrice": holding.current_price,
                        "current_price": holding.current_price,
                        "pnl": 0.0,
                        "total_pnl": 0.0,
                        "pnlPct": 0.0,
                        "pnl_pct": 0.0,
                        "broker": holding.broker,
                        "accountId": holding.account_id,
                        "account_id": holding.account_id
                    }
                agg = aggregated[holding.symbol]
                total_cost = agg["qty"] * agg["avgPrice"] + holding.qty * holding.avg_price
                agg["qty"] += holding.qty
                agg["total_qty"] += holding.qty
                agg["pnl"] += holding.pnl
                agg["total_pnl"] += holding.pnl
                if agg["qty"] > 0:
                    agg["avgPrice"] = total_cost / agg["qty"]
                    agg["avg_price"] = agg["avgPrice"]
                    invested = agg["qty"] * agg["avgPrice"]
                    agg["pnlPct"] = round((agg["pnl"] / invested * 100), 2) if invested > 0 else 0.0
                    agg["pnl_pct"] = agg["pnlPct"]
        return list(aggregated.values())

    async def get_consolidated_mf_holdings(self, account_id: Optional[str] = None) -> List[Dict[str, Any]]:
        clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if c.account_id == account_id]

        tasks = [client.get_mf_holdings() for client in clients]
        results = await asyncio.gather(*tasks)
        
        mf_list = []
        for account_mf in results:
            for mf in account_mf:
                mf_list.append({
                    "fund_name": mf.fund_name,
                    "fundName": mf.fund_name,
                    "folio": mf.folio,
                    "quantity": mf.quantity,
                    "qty": mf.quantity,
                    "average_nav": mf.average_nav,
                    "averageNav": mf.average_nav,
                    "last_nav": mf.last_nav,
                    "lastNav": mf.last_nav,
                    "invested_amount": mf.invested_amount,
                    "investedAmount": mf.invested_amount,
                    "current_value": mf.current_value,
                    "currentValue": mf.current_value,
                    "pnl": mf.pnl,
                    "pnl_pct": mf.pnl_pct,
                    "pnlPct": mf.pnl_pct,
                    "broker": mf.broker,
                    "accountId": mf.account_id,
                    "account_id": mf.account_id
                })
        return mf_list

    async def get_consolidated_positions(self, account_id: Optional[str] = None) -> List[Dict[str, Any]]:
        clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if c.account_id == account_id]

        tasks = [client.get_positions() for client in clients]
        results = await asyncio.gather(*tasks)
        
        aggregated: Dict[str, Dict[str, Any]] = {}
        for account_positions in results:
            for pos in account_positions:
                if pos.symbol not in aggregated:
                    aggregated[pos.symbol] = {
                        "symbol": pos.symbol,
                        "qty": 0,
                        "total_qty": 0,
                        "avgPrice": pos.avg_price,
                        "avg_price": pos.avg_price,
                        "currentPrice": pos.current_price,
                        "current_price": pos.current_price,
                        "pnl": 0.0,
                        "total_pnl": 0.0,
                        "product": pos.product,
                        "broker": pos.broker,
                        "accountId": pos.account_id,
                        "account_id": pos.account_id
                    }
                agg = aggregated[pos.symbol]
                agg["qty"] += pos.qty
                agg["total_qty"] += pos.qty
                agg["pnl"] += pos.pnl
                agg["total_pnl"] += pos.pnl
        return list(aggregated.values())

    async def get_portfolio_summary(self, account_id: Optional[str] = None) -> Dict[str, Any]:
        clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if c.account_id == account_id]

        tasks = [client.get_margins() for client in clients]
        margins = await asyncio.gather(*tasks)
        
        total_cash = sum(m.available_cash for m in margins)
        total_used = sum(m.used_margin for m in margins)
        
        stock_holdings = await self.get_consolidated_holdings(account_id)
        stock_pnl = sum((h.get("pnl") or h.get("total_pnl") or 0.0) for h in stock_holdings)
        stock_holdings_value = sum((h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0) for h in stock_holdings)
        stock_invested = sum((h.get("qty") or h.get("total_qty") or 0) * (h.get("avgPrice") or h.get("avg_price") or 0.0) for h in stock_holdings)

        mf_holdings = await self.get_consolidated_mf_holdings(account_id)
        mf_pnl = sum((m.get("pnl") or 0.0) for m in mf_holdings)
        mf_value = sum((m.get("current_value") or m.get("currentValue") or 0.0) for m in mf_holdings)
        mf_invested = sum((m.get("invested_amount") or m.get("investedAmount") or 0.0) for m in mf_holdings)

        total_invested = stock_invested + mf_invested
        total_value = total_cash + stock_holdings_value + mf_value
        total_pnl = stock_pnl + mf_pnl
        total_pnl_pct = round((total_pnl / total_invested * 100), 2) if total_invested > 0 else 0.0

        return {
            "total_value": round(total_value, 2),
            "totalValue": round(total_value, 2),
            "total_invested": round(total_invested, 2),
            "totalInvested": round(total_invested, 2),
            "total_pnl": round(total_pnl, 2),
            "totalPnl": round(total_pnl, 2),
            "total_pnl_pct": total_pnl_pct,
            "totalPnlPct": total_pnl_pct,
            "total_cash": round(total_cash, 2),
            "totalCash": round(total_cash, 2),

            "total_stock_value": round(stock_holdings_value, 2),
            "totalStockValue": round(stock_holdings_value, 2),
            "total_stock_invested": round(stock_invested, 2),
            "totalStockInvested": round(stock_invested, 2),
            "total_stock_pnl": round(stock_pnl, 2),
            "totalStockPnl": round(stock_pnl, 2),
            "total_stock_pnl_pct": round((stock_pnl / stock_invested * 100), 2) if stock_invested > 0 else 0.0,
            "totalStockPnlPct": round((stock_pnl / stock_invested * 100), 2) if stock_invested > 0 else 0.0,

            "total_mf_value": round(mf_value, 2),
            "totalMfValue": round(mf_value, 2),
            "total_mf_invested": round(mf_invested, 2),
            "totalMfInvested": round(mf_invested, 2),
            "total_mf_pnl": round(mf_pnl, 2),
            "totalMfPnl": round(mf_pnl, 2),
            "total_mf_pnl_pct": round((mf_pnl / mf_invested * 100), 2) if mf_invested > 0 else 0.0,
            "totalMfPnlPct": round((mf_pnl / mf_invested * 100), 2) if mf_invested > 0 else 0.0,

            "total_used_margin": round(total_used, 2),
            "totalUsedMargin": round(total_used, 2)
        }

    async def get_family_portfolio_analysis(self) -> Dict[str, Any]:
        authenticated_clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        
        summary = await self.get_portfolio_summary()
        total_family_value = summary["total_value"] or 1.0

        account_analyses = []
        sector_totals: Dict[str, float] = {}
        concentration_risks = []

        all_holdings = await self.get_consolidated_holdings()

        # Compute sector weights
        for h in all_holdings:
            val = (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0)
            sec = SECTOR_MAPPING.get(h["symbol"], "Other Equities")
            sector_totals[sec] = sector_totals.get(sec, 0.0) + val
            pct = (val / total_family_value) * 100
            if pct >= 8.0:
                concentration_risks.append({
                    "symbol": h["symbol"],
                    "value": round(val, 2),
                    "percentage": round(pct, 2),
                    "risk_level": "HIGH" if pct >= 15.0 else "MEDIUM"
                })

        sector_breakdown = [
            {"sector": sec, "value": round(val, 2), "percentage": round((val / total_family_value) * 100, 2)}
            for sec, val in sector_totals.items()
        ]
        sector_breakdown.sort(key=lambda x: x["value"], reverse=True)

        for client in authenticated_clients:
            c_holdings = await client.get_holdings()
            c_mf = await client.get_mf_holdings()
            c_margins = await client.get_margins()

            c_stock_val = sum(h.qty * h.current_price for h in c_holdings)
            c_stock_inv = sum(h.qty * h.avg_price for h in c_holdings)
            c_stock_pnl = sum(h.pnl for h in c_holdings)
            
            c_mf_val = sum(m.current_value for m in c_mf)
            c_mf_inv = sum(m.invested_amount for m in c_mf)
            c_mf_pnl = sum(m.pnl for m in c_mf)
            
            c_cash = c_margins.available_cash
            c_total_val = c_stock_val + c_mf_val + c_cash
            c_total_inv = c_stock_inv + c_mf_inv
            c_total_pnl = c_stock_pnl + c_mf_pnl
            c_total_pnl_pct = round((c_total_pnl / c_total_inv * 100), 2) if c_total_inv > 0 else 0.0

            account_analyses.append({
                "account_id": client.account_id,
                "label": client.config.label,
                "broker": client.broker_name.upper(),
                "user_id": client.config.user_id,
                "allocation_weight": client.config.allocation_weight,
                "stock_holdings_count": len(c_holdings),
                "stock_value": round(c_stock_val, 2),
                "stock_invested": round(c_stock_inv, 2),
                "stock_pnl": round(c_stock_pnl, 2),
                "mf_holdings_count": len(c_mf),
                "mf_value": round(c_mf_val, 2),
                "mf_invested": round(c_mf_inv, 2),
                "mf_pnl": round(c_mf_pnl, 2),
                "cash_balance": round(c_cash, 2),
                "total_account_value": round(c_total_val, 2),
                "total_account_invested": round(c_total_inv, 2),
                "total_account_pnl": round(c_total_pnl, 2),
                "total_account_pnl_pct": c_total_pnl_pct,
                "share_of_family_wealth_pct": round((c_total_val / total_family_value) * 100, 2)
            })

        return {
            "family_total_value": round(total_family_value, 2),
            "family_total_invested": summary["total_invested"],
            "family_total_pnl": summary["total_pnl"],
            "family_total_pnl_pct": summary["total_pnl_pct"],
            "asset_allocation": {
                "stocks": round(summary["total_stock_value"], 2),
                "stocks_pct": round((summary["total_stock_value"] / total_family_value) * 100, 2),
                "mutual_funds": round(summary["total_mf_value"], 2),
                "mutual_funds_pct": round((summary["total_mf_value"] / total_family_value) * 100, 2),
                "cash": round(summary["total_cash"], 2),
                "cash_pct": round((summary["total_cash"] / total_family_value) * 100, 2)
            },
            "accounts_breakdown": account_analyses,
            "sector_breakdown": sector_breakdown,
            "concentration_risks": concentration_risks
        }
