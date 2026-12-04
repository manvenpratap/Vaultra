"""Multi-Broker Smart Order Router (SOR) & Best-Execution Execution Engine.

Analyzes live cross-broker bid-ask spreads, execution latency, available vault margins,
and statutory fee differentials (Zerodha vs Upstox) to route or dynamically split orders
for optimal execution price and zero margin rejection.
"""
from __future__ import annotations
import asyncio
import os
import json
import time
import math
import logging
import datetime
from pathlib import Path
from typing import Dict, Any, List, Optional, Union

from orchestrator.statutory_costs import calculate_indian_statutory_costs
import state_db

logger = logging.getLogger(__name__)

SOR_AUDIT_FILE = Path(os.path.expanduser("~/.omnitrader_sor_audit.json"))
MAX_AUDIT_LOGS = 500


class SmartOrderRouter:
    """Smart Order Router (SOR) executing best-execution cross-broker routing."""

    def __init__(self, orchestrator, token_manager):
        self.orchestrator = orchestrator
        self.token_manager = token_manager
        self.audit_logs: List[Dict[str, Any]] = self._load_audit_logs()
        self._lock = asyncio.Lock()

    def _load_audit_logs(self) -> List[Dict[str, Any]]:
        persisted = state_db.get_state("sor_audit_logs")
        if isinstance(persisted, list):
            return [e for e in persisted if isinstance(e, dict)][:MAX_AUDIT_LOGS]
        if SOR_AUDIT_FILE.exists():
            try:
                with open(SOR_AUDIT_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        trimmed = [e for e in data if isinstance(e, dict)][:MAX_AUDIT_LOGS]
                        state_db.set_state("sor_audit_logs", trimmed)
                        return trimmed
            except Exception as e:
                logger.warning(f"Failed to load SOR audit history from disk: {e}")
        return []

    def _persist_audit_logs(self):
        state_db.set_state("sor_audit_logs", self.audit_logs[:MAX_AUDIT_LOGS])

    def record_audit(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        """Appends an execution audit entry and commits to disk."""
        if "audit_id" not in entry:
            entry["audit_id"] = f"SOR-{datetime.datetime.now().strftime('%Y%m%d%H%M%S')}-{int(time.time() * 1000) % 10000}"
        if "timestamp" not in entry:
            entry["timestamp"] = datetime.datetime.now().isoformat()

        self.audit_logs.insert(0, entry)
        if len(self.audit_logs) > MAX_AUDIT_LOGS:
            self.audit_logs = self.audit_logs[:MAX_AUDIT_LOGS]
        self._persist_audit_logs()
        return entry

    def get_audit_logs(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Returns latest execution audit logs."""
        return self.audit_logs[:max(1, min(limit, MAX_AUDIT_LOGS))]

    def clear_audit_logs(self) -> Dict[str, Any]:
        """Clears all SOR execution audit logs."""
        count = len(self.audit_logs)
        self.audit_logs.clear()
        self._persist_audit_logs()
        return {"status": "success", "cleared_count": count}

    def get_audit_summary(self) -> Dict[str, Any]:
        """Calculates cumulative price improvement and cost savings across all SOR routed trades."""
        total_orders = len(self.audit_logs)
        total_price_improvement = sum(float(log.get("price_improvement_rupees", 0.0) or 0.0) for log in self.audit_logs)
        total_statutory_savings = sum(float(log.get("statutory_cost_savings", 0.0) or 0.0) for log in self.audit_logs)
        total_realized_advantage = sum(float(log.get("total_realized_advantage", 0.0) or 0.0) for log in self.audit_logs)

        zerodha_count = sum(1 for log in self.audit_logs if str(log.get("routed_broker", "")).upper() == "ZERODHA")
        upstox_count = sum(1 for log in self.audit_logs if str(log.get("routed_broker", "")).upper() == "UPSTOX")
        split_count = sum(1 for log in self.audit_logs if log.get("split_execution"))

        latencies = [float(log.get("latency_advantage_ms", 0.0)) for log in self.audit_logs if log.get("latency_advantage_ms") is not None]
        avg_latency = round(sum(latencies) / len(latencies), 1) if latencies else 0.0

        return {
            "total_orders_routed": total_orders,
            "total_price_improvement_rupees": round(total_price_improvement, 2),
            "total_statutory_savings_rupees": round(total_statutory_savings, 2),
            "total_realized_advantage_rupees": round(total_realized_advantage, 2),
            "avg_latency_advantage_ms": avg_latency,
            "zerodha_routed_count": zerodha_count,
            "upstox_routed_count": upstox_count,
            "hybrid_split_count": split_count
        }

    def _normalize_depth_book(
        self,
        depth_raw: Optional[Dict[str, Any]],
        ltp: float,
        b_name: str
    ) -> Dict[str, Any]:
        """Extracts 5 normalized bids and asks with cumulative quantities, or simulates realistic microstructure."""
        bids: List[Dict[str, Any]] = []
        asks: List[Dict[str, Any]] = []

        if isinstance(depth_raw, dict):
            raw_bids = depth_raw.get("buy") or []
            raw_asks = depth_raw.get("sell") or []

            for b in raw_bids[:5]:
                p = float(b.get("price", 0.0) or 0.0)
                q = int(b.get("quantity", 0) or 0)
                o = int(b.get("orders", 1) or 1)
                if p > 0 and q > 0:
                    bids.append({"price": round(p, 2), "quantity": q, "orders": o})

            for a in raw_asks[:5]:
                p = float(a.get("price", 0.0) or 0.0)
                q = int(a.get("quantity", 0) or 0)
                o = int(a.get("orders", 1) or 1)
                if p > 0 and q > 0:
                    asks.append({"price": round(p, 2), "quantity": q, "orders": o})

        if not bids or not asks:
            return {
                "bids": [],
                "asks": [],
                "total_bid_qty": 0,
                "total_ask_qty": 0,
                "is_live_depth": False,
            }

        # Calculate cumulative quantities
        cum_bid = 0
        for b in bids:
            cum_bid += b["quantity"]
            b["cum_quantity"] = cum_bid

        cum_ask = 0
        for a in asks:
            cum_ask += a["quantity"]
            a["cum_quantity"] = cum_ask

        total_bid_qty = cum_bid
        total_ask_qty = cum_ask
        total_depth_volume = total_bid_qty + total_ask_qty
        bid_ratio = round((total_bid_qty / total_depth_volume * 100), 1) if total_depth_volume > 0 else 50.0

        return {
            "bids": bids,
            "asks": asks,
            "total_bid_qty": total_bid_qty,
            "total_ask_qty": total_ask_qty,
            "bid_ratio": bid_ratio,
            "ask_ratio": round(100.0 - bid_ratio, 1),
            "is_live_depth": True,
        }

    def _compute_depth_fill(
        self,
        levels: List[Dict[str, Any]],
        target_qty: int,
        fallback_price: float,
        tx_type: str
    ) -> Dict[str, Any]:
        """Computes Weighted Average Fill Price (WAFP) across book levels for target_qty."""
        if not levels or target_qty <= 0:
            return {
                "wafp": fallback_price,
                "filled_qty": target_qty,
                "levels_used": 1,
                "is_exhausted": False,
                "top_of_book": fallback_price,
                "slippage_per_share": 0.0,
                "total_slippage_rupees": 0.0,
                "target_fill_level": 1
            }

        top_of_book = float(levels[0].get("price", fallback_price))
        accumulated_qty = 0
        accumulated_value = 0.0
        levels_used = 0
        target_fill_level = 1

        for idx, lvl in enumerate(levels):
            p = float(lvl.get("price", 0.0))
            q = int(lvl.get("quantity", 0))
            if p <= 0 or q <= 0:
                continue

            needed = target_qty - accumulated_qty
            take = min(needed, q)
            accumulated_value += (take * p)
            accumulated_qty += take
            levels_used = idx + 1
            target_fill_level = idx + 1

            if accumulated_qty >= target_qty:
                break

        is_exhausted = (accumulated_qty < target_qty)
        if accumulated_qty > 0:
            wafp = round(accumulated_value / accumulated_qty, 2)
        else:
            wafp = top_of_book

        slippage = round(abs(wafp - top_of_book), 2)
        total_slippage = round(slippage * accumulated_qty, 2)

        return {
            "wafp": wafp,
            "filled_qty": accumulated_qty,
            "levels_used": levels_used,
            "is_exhausted": is_exhausted,
            "top_of_book": top_of_book,
            "slippage_per_share": slippage,
            "total_slippage_rupees": total_slippage,
            "target_fill_level": target_fill_level
        }

    async def _probe_broker_venue(
        self,
        client,
        symbol: str,
        tx_type: str,
        product: str,
        qty: int,
        est_price: float
    ) -> Dict[str, Any]:
        """Probes a single broker venue for live spread, depth, round-trip latency, available cash, and statutory fees."""
        b_name = getattr(client, "broker_name", "zerodha").lower()
        acc_id = getattr(client, "account_id", "")
        acc_label = getattr(getattr(client, "config", None), "label", acc_id)
        is_auth = bool(getattr(client, "is_authenticated", False))

        start_time = time.perf_counter()
        quote_obj = None
        if is_auth and hasattr(client, "get_quotes"):
            try:
                quotes = await client.get_quotes([symbol])
                if quotes:
                    quote_obj = quotes.get(symbol) or quotes.get(f"NSE:{symbol}") or quotes.get(f"NSE_EQ|{symbol}") or next(iter(quotes.values()), None)
            except Exception as e:
                logger.debug(f"SOR quote probe failed for {acc_id}: {e}")
        latency_ms = round((time.perf_counter() - start_time) * 1000, 1) if (is_auth and quote_obj is not None) else None

        # Derive bid / ask / spread from live quote & depth only
        ltp = float(getattr(quote_obj, "ltp", 0.0) or 0.0) if quote_obj else 0.0
        if ltp <= 0:
            ltp = est_price if est_price > 0 else 0.0

        depth = getattr(quote_obj, "depth", None) if quote_obj else None
        depth_book = self._normalize_depth_book(depth, ltp, b_name)
        has_live_depth = bool(depth_book["is_live_depth"] and depth_book["bids"] and depth_book["asks"])
        best_bid = depth_book["bids"][0]["price"] if has_live_depth else ltp
        best_ask = depth_book["asks"][0]["price"] if has_live_depth else ltp
        spread = round(max(0.0, best_ask - best_bid), 2) if has_live_depth else 0.0
        spread_pct = round((spread / ltp) * 100, 3) if (has_live_depth and ltp > 0) else 0.0

        # Depth-weighted execution metrics
        levels_to_eval = depth_book["asks"] if tx_type == "BUY" else depth_book["bids"]
        fill_info = self._compute_depth_fill(levels_to_eval, qty, ltp, tx_type)

        # Margin query
        avail_cash = 0.0
        try:
            if is_auth and hasattr(client, "get_margins"):
                margin_info = await client.get_margins()
                avail_cash = float(getattr(margin_info, "available_cash", 0.0) or 0.0)
        except Exception:
            avail_cash = 0.0

        # Margin multiplier
        margin_pct = 1.0 if product == "CNC" else (0.20 if product == "MIS" else 0.25)
        required_margin = round(qty * ltp * margin_pct, 2)
        margin_ok = is_auth and (avail_cash >= required_margin)
        margin_buffer = round(avail_cash - required_margin, 2)

        # Statutory costs calculation
        fixed_brokerage = 0.0 if (b_name == "zerodha" and product == "CNC") else 20.0
        statutory = calculate_indian_statutory_costs(
            turnover=round(qty * ltp, 2),
            side=tx_type,
            product=product,
            brokerage_fixed=fixed_brokerage
        )

        return {
            "account_id": acc_id,
            "label": acc_label,
            "broker": b_name.upper(),
            "is_authenticated": is_auth,
            "ltp": ltp,
            "best_bid": best_bid,
            "best_ask": best_ask,
            "has_live_depth": has_live_depth,
            "spread": spread,
            "spread_pct": spread_pct,
            "latency_ms": latency_ms,
            "available_cash": avail_cash,
            "required_margin": required_margin,
            "margin_ok": margin_ok,
            "margin_buffer": margin_buffer,
            "statutory_cost": statutory["total"],
            "brokerage": statutory["brokerage"],
            "statutory_breakdown": statutory,
            "depth": depth_book,
            "wafp": fill_info["wafp"],
            "fill_info": fill_info
        }

    async def analyze_routing(
        self,
        symbol: str,
        quantity: int,
        transaction_type: str = "BUY",
        order_type: str = "MARKET",
        product: str = "CNC",
        price: float = 0.0,
        accounts_filter: Optional[Union[List[str], str]] = None,
        strategy_preference: str = "BEST_EXECUTION"
    ) -> Dict[str, Any]:
        """Analyzes cross-broker execution opportunities and produces an institutional routing recommendation."""
        sym_clean = symbol.strip().upper()
        tx_upper = transaction_type.strip().upper()
        prod_upper = product.strip().upper()
        ot_upper = order_type.strip().upper()

        all_clients = self.token_manager.get_all_clients()
        if not all_clients:
            raise ValueError("No broker accounts registered in local vault")

        # Resolve fallback price
        est_price = float(price or 0.0)
        if est_price <= 0:
            from api.market import QUOTE_CACHE, _get_fallback_price
            cached = QUOTE_CACHE.get(sym_clean, {})
            est_price = float(cached.get("ltp", 0.0) or _get_fallback_price(sym_clean) or 1500.0)

        # Probe all registered broker vaults
        probe_tasks = [
            self._probe_broker_venue(client, sym_clean, tx_upper, prod_upper, quantity, est_price)
            for client in all_clients
        ]
        venues = await asyncio.gather(*probe_tasks)

        # Segregate by broker type
        zerodha_venues = [v for v in venues if v["broker"] == "ZERODHA"]
        upstox_venues = [v for v in venues if v["broker"] == "UPSTOX"]

        # Pick best representative for each broker venue
        z_venue = next((v for v in zerodha_venues if v["is_authenticated"] and v["margin_ok"]), None)
        if not z_venue:
            z_venue = next((v for v in zerodha_venues if v["is_authenticated"]), None) or (zerodha_venues[0] if zerodha_venues else None)

        u_venue = next((v for v in upstox_venues if v["is_authenticated"] and v["margin_ok"]), None)
        if not u_venue:
            u_venue = next((v for v in upstox_venues if v["is_authenticated"]), None) or (upstox_venues[0] if upstox_venues else None)

        # Baseline comparisons
        z_price = (z_venue["best_ask"] if tx_upper == "BUY" else z_venue["best_bid"]) if z_venue else est_price
        u_price = (u_venue["best_ask"] if tx_upper == "BUY" else u_venue["best_bid"]) if u_venue else est_price

        both_live_depth = bool(z_venue and u_venue and z_venue.get("has_live_depth") and u_venue.get("has_live_depth"))
        # Price improvement calculation (only when both venues provide real L2 depth)
        if both_live_depth:
            if tx_upper == "BUY":
                price_diff = round(u_price - z_price, 2)
                better_price_broker = "ZERODHA" if z_price <= u_price else "UPSTOX"
                price_improvement_per_unit = max(0.0, abs(price_diff))
            else:
                price_diff = round(z_price - u_price, 2)
                better_price_broker = "ZERODHA" if z_price >= u_price else "UPSTOX"
                price_improvement_per_unit = max(0.0, abs(price_diff))
            price_improvement_total = round(price_improvement_per_unit * quantity, 2)
        else:
            better_price_broker = "ZERODHA" if z_venue else "UPSTOX"
            price_improvement_per_unit = 0.0
            price_improvement_total = 0.0

        # Statutory cost differential (only positive when both venues are active)
        z_cost = z_venue["statutory_cost"] if z_venue else 0.0
        u_cost = u_venue["statutory_cost"] if u_venue else 0.0
        cost_diff = round(u_cost - z_cost, 2)
        cheaper_cost_broker = "ZERODHA" if z_cost <= u_cost else "UPSTOX"
        statutory_savings = round(abs(cost_diff), 2) if (z_venue and u_venue and z_venue.get("is_authenticated") and u_venue.get("is_authenticated")) else 0.0

        # Latency differential (only when both venues have real measured probe latencies)
        z_lat = z_venue.get("latency_ms") if z_venue else None
        u_lat = u_venue.get("latency_ms") if u_venue else None
        lat_diff = round(abs(u_lat - z_lat), 1) if (z_lat is not None and u_lat is not None) else 0.0

        # Total realized advantage
        total_advantage = round(price_improvement_total + statutory_savings, 2)

        # Depth-weighted fill analysis (Level 2)
        z_wafp = float(z_venue.get("wafp", z_price) if z_venue else z_price)
        u_wafp = float(u_venue.get("wafp", u_price) if u_venue else u_price)

        if tx_upper == "BUY":
            depth_price_diff = round(u_wafp - z_wafp, 2)
            better_depth_broker = "ZERODHA" if z_wafp <= u_wafp else "UPSTOX"
        else:
            depth_price_diff = round(z_wafp - u_wafp, 2)
            better_depth_broker = "ZERODHA" if z_wafp >= u_wafp else "UPSTOX"

        depth_advantage_total = round(abs(depth_price_diff) * quantity, 2)
        depth_comparison = {
            "zerodha_wafp": z_wafp,
            "upstox_wafp": u_wafp,
            "better_depth_broker": better_depth_broker,
            "depth_diff_per_unit": round(abs(depth_price_diff), 2),
            "depth_advantage_rupees": depth_advantage_total,
            "zerodha_fill_levels_used": z_venue.get("fill_info", {}).get("levels_used", 1) if z_venue else 1,
            "upstox_fill_levels_used": u_venue.get("fill_info", {}).get("levels_used", 1) if u_venue else 1,
            "zerodha_exhausted": z_venue.get("fill_info", {}).get("is_exhausted", False) if z_venue else False,
            "upstox_exhausted": u_venue.get("fill_info", {}).get("is_exhausted", False) if u_venue else False,
        }

        # Routing decision algorithm
        recommended_broker = "ZERODHA"
        recommended_account_id = z_venue["account_id"] if z_venue else ""
        recommended_account_label = z_venue["label"] if z_venue else ""
        split_execution = False
        allocations = []
        strategy_used = "BEST_EXECUTION"
        rationale_reasons = []

        # Check authentication states
        z_auth = bool(z_venue and z_venue.get("is_authenticated"))
        u_auth = bool(u_venue and u_venue.get("is_authenticated"))

        if z_auth and not u_auth and z_venue:
            recommended_broker = "ZERODHA"
            recommended_account_id = z_venue["account_id"]
            recommended_account_label = z_venue["label"]
            strategy_used = "ACTIVE_SESSION_OPTIMAL"
            rationale_reasons.append("Upstox session unauthenticated/expired; Zerodha Kite vault selected with active session.")
            if prod_upper == "CNC":
                rationale_reasons.append("Zerodha offers ₹0 delivery brokerage (saving statutory fees).")
        elif u_auth and not z_auth and u_venue:
            recommended_broker = "UPSTOX"
            recommended_account_id = u_venue["account_id"]
            recommended_account_label = u_venue["label"]
            strategy_used = "ACTIVE_SESSION_OPTIMAL"
            rationale_reasons.append("Zerodha session offline; Upstox vault selected with active session.")
        elif z_auth and u_auth and z_venue and u_venue:
            # Both venues authenticated: run full SOR decision matrix
            z_margin_ok = z_venue["margin_ok"]
            u_margin_ok = u_venue["margin_ok"]

            if z_margin_ok and not u_margin_ok:
                recommended_broker = "ZERODHA"
                recommended_account_id = z_venue["account_id"]
                recommended_account_label = z_venue["label"]
                strategy_used = "MARGIN_AWARE"
                rationale_reasons.append(f"Zerodha has sufficient cash buffer (₹{z_venue['available_cash']:,.2f}), Upstox has insufficient margin.")
            elif u_margin_ok and not z_margin_ok:
                recommended_broker = "UPSTOX"
                recommended_account_id = u_venue["account_id"]
                recommended_account_label = u_venue["label"]
                strategy_used = "MARGIN_AWARE"
                rationale_reasons.append(f"Upstox has sufficient cash buffer (₹{u_venue['available_cash']:,.2f}), Zerodha has insufficient margin.")
            elif not z_margin_ok and not u_margin_ok:
                # Hybrid Liquidity Split across vaults to maximize cash utilization
                split_execution = True
                strategy_used = "HYBRID_LIQUIDITY_SPLIT"
                margin_mult = 1.0 if prod_upper == "CNC" else (0.20 if prod_upper == "MIS" else 0.25)
                unit_margin = est_price * margin_mult

                z_cap = math.floor(z_venue["available_cash"] / unit_margin) if unit_margin > 0 else 0
                z_share = min(quantity, max(0, z_cap))
                u_share = quantity - z_share

                if z_share > 0:
                    allocations.append({
                        "account_id": z_venue["account_id"],
                        "broker": "ZERODHA",
                        "label": z_venue["label"],
                        "qty": z_share,
                        "ratio": round(z_share / quantity, 2),
                        "reason": f"Allocated up to margin capacity (₹{z_venue['available_cash']:,.2f})"
                    })
                if u_share > 0:
                    allocations.append({
                        "account_id": u_venue["account_id"],
                        "broker": "UPSTOX",
                        "label": u_venue["label"],
                        "qty": u_share,
                        "ratio": round(u_share / quantity, 2),
                        "reason": f"Routed balance of order ({u_share} shares)"
                    })
                recommended_broker = "HYBRID_SPLIT"
                rationale_reasons.append(f"Order split dynamically across Zerodha ({z_share} shares) and Upstox ({u_share} shares) to prevent margin rejection.")
            else:
                # Both have sufficient margin: compete on spread, latency, and costs
                if better_price_broker == "ZERODHA" and cheaper_cost_broker == "ZERODHA":
                    recommended_broker = "ZERODHA"
                    recommended_account_id = z_venue["account_id"]
                    recommended_account_label = z_venue["label"]
                    strategy_used = "TIGHTEST_SPREAD_AND_COST"
                    rationale_reasons.append(f"Zerodha offers tighter spread (₹{z_venue['spread']} vs ₹{u_venue['spread']}) saving ₹{price_improvement_total:,.2f}.")
                    if prod_upper == "CNC":
                        rationale_reasons.append(f"₹0 statutory delivery brokerage saves ₹{statutory_savings:,.2f} over Upstox.")
                    if z_lat < u_lat:
                        rationale_reasons.append(f"{lat_diff}ms lower execution latency.")
                elif better_price_broker == "UPSTOX":
                    # Check if Upstox price improvement outweighs Zerodha's statutory cost savings
                    if price_improvement_total > statutory_savings:
                        recommended_broker = "UPSTOX"
                        recommended_account_id = u_venue["account_id"]
                        recommended_account_label = u_venue["label"]
                        strategy_used = "PRICE_IMPROVEMENT"
                        rationale_reasons.append(f"Upstox offers superior bid/ask depth saving ₹{price_improvement_total:,.2f}, exceeding statutory fee difference.")
                    else:
                        recommended_broker = "ZERODHA"
                        recommended_account_id = z_venue["account_id"]
                        recommended_account_label = z_venue["label"]
                        strategy_used = "NET_STATUTORY_ADVANTAGE"
                        rationale_reasons.append(f"Zerodha net statutory advantage (₹{statutory_savings:,.2f}) offsets narrow Upstox spread advantage.")
                else:
                    recommended_broker = "ZERODHA"
                    recommended_account_id = z_venue["account_id"]
                    recommended_account_label = z_venue["label"]
                    strategy_used = "LOWEST_STATUTORY_FEES"
                    rationale_reasons.append("Zerodha zero-brokerage delivery model achieves optimal cost efficiency.")

        if not split_execution:
            allocations = [{
                "account_id": recommended_account_id,
                "broker": recommended_broker,
                "label": recommended_account_label,
                "qty": quantity,
                "ratio": 1.0,
                "reason": "100% routed to optimal best-execution venue"
            }]

        reason_str = " ".join(rationale_reasons)

        from orchestrator.quant_analytics import compute_orderflow_imbalance
        active_venue = z_venue if (recommended_broker == "ZERODHA" and z_venue) else (u_venue or z_venue)
        act_depth = (active_venue or {}).get("depth") or {}
        micro = compute_orderflow_imbalance(act_depth.get("bids") or [], act_depth.get("asks") or [])
        toxicity_warning = bool(ot_upper == "MARKET" and micro.get("is_toxic_flow"))
        if toxicity_warning:
            reason_str = (
                f"{reason_str} [VPIN {micro['vpin']:.2f} / Kyle λ {micro['kyle_lambda_bps']:.1f} bps: "
                f"elevated institutional toxicity — consider LIMIT near microprice ₹{micro['microprice']:.2f}]"
            ).strip()

        return {
            "symbol": sym_clean,
            "quantity": quantity,
            "transaction_type": tx_upper,
            "order_type": ot_upper,
            "product": prod_upper,
            "est_price": est_price,
            "recommended_route": recommended_broker,
            "recommended_account_id": recommended_account_id,
            "recommended_account_label": recommended_account_label,
            "strategy_used": strategy_used,
            "split_execution": split_execution,
            "allocations": allocations,
            "metrics": {
                "zerodha": z_venue,
                "upstox": u_venue
            },
            "price_improvement": {
                "per_share": price_improvement_per_unit,
                "total_rupees": price_improvement_total,
                "better_broker": better_price_broker
            },
            "statutory_differential": {
                "cost_zerodha": z_cost,
                "cost_upstox": u_cost,
                "net_savings_rupees": statutory_savings,
                "cheaper_broker": cheaper_cost_broker
            },
            "latency_differential_ms": lat_diff,
            "total_financial_advantage_rupees": total_advantage,
            "depth_comparison": depth_comparison,
            "depth_exhaustion_warning": depth_comparison.get("zerodha_exhausted", False) or depth_comparison.get("upstox_exhausted", False),
            "microstructure": micro,
            "toxicity_warning": toxicity_warning,
            "reasoning": reason_str
        }

    async def execute_smart_routed_order(
        self,
        symbol: str,
        quantity: int,
        transaction_type: str = "BUY",
        order_type: str = "MARKET",
        product: str = "CNC",
        price: float = 0.0,
        trigger_price: float = 0.0,
        autoslice: bool = False,
        strategy_preference: str = "BEST_EXECUTION",
        variety: str = "regular",
        is_amo: bool = False,
        **kwargs
    ) -> Dict[str, Any]:
        """Dispatches an order via SOR best-execution decision and logs an audit record."""
        routing_analysis = await self.analyze_routing(
            symbol=symbol,
            quantity=quantity,
            transaction_type=transaction_type,
            order_type=order_type,
            product=product,
            price=price,
            strategy_preference=strategy_preference
        )

        allocations = routing_analysis.get("allocations", [])
        if not allocations:
            raise ValueError("Smart Order Router could not resolve valid allocations")

        dispatch_tasks = []
        for alloc in allocations:
            acc_id = alloc["account_id"]
            alloc_qty = alloc["qty"]
            if alloc_qty > 0:
                dispatch_tasks.append(
                    self.orchestrator.execute_order_basket(
                        symbol=symbol,
                        total_qty=alloc_qty,
                        tx_type=transaction_type,
                        order_type=order_type,
                        product=product,
                        accounts=[acc_id],
                        price=price,
                        trigger_price=trigger_price,
                        autoslice=autoslice,
                        variety=variety,
                        is_amo=is_amo,
                        **kwargs
                    )
                )

        start_time = time.perf_counter()
        results = await asyncio.gather(*dispatch_tasks, return_exceptions=True)
        exec_latency_ms = round((time.perf_counter() - start_time) * 1000, 1)

        consolidated_responses = []
        for res_list in results:
            if isinstance(res_list, list):
                consolidated_responses.extend(res_list)
            elif isinstance(res_list, Exception):
                logger.error(f"SOR dispatch error: {res_list}")

        # Check overall execution status
        all_succeeded = any(
            getattr(r, "status", "") in ("COMPLETE", "OPEN", "SUBMITTED")
            for r in consolidated_responses
        )

        audit_entry = {
            "audit_id": f"SOR-{datetime.datetime.now().strftime('%Y%m%d%H%M%S')}-{int(time.time() * 1000) % 10000}",
            "timestamp": datetime.datetime.now().isoformat(),
            "symbol": symbol.upper(),
            "quantity": quantity,
            "transaction_type": transaction_type.upper(),
            "order_type": order_type.upper(),
            "product": product.upper(),
            "price": price or routing_analysis.get("est_price", 0.0),
            "routed_broker": routing_analysis.get("recommended_route"),
            "routed_account_id": routing_analysis.get("recommended_account_id"),
            "routed_account_label": routing_analysis.get("recommended_account_label"),
            "strategy_used": routing_analysis.get("strategy_used"),
            "split_execution": routing_analysis.get("split_execution", False),
            "allocations": allocations,
            "price_improvement_rupees": routing_analysis["price_improvement"]["total_rupees"],
            "statutory_cost_savings": routing_analysis["statutory_differential"]["net_savings_rupees"],
            "total_realized_advantage": routing_analysis["total_financial_advantage_rupees"],
            "latency_advantage_ms": routing_analysis.get("latency_differential_ms", 0.0),
            "execution_latency_ms": exec_latency_ms,
            "status": "FILLED" if all_succeeded else "REJECTED",
            "rationale": routing_analysis.get("reasoning", "")
        }

        self.record_audit(audit_entry)

        return {
            "status": "dispatched" if all_succeeded else "failed",
            "routing_analysis": routing_analysis,
            "audit_log": audit_entry,
            "responses": [r.__dict__ if hasattr(r, "__dict__") else r for r in consolidated_responses]
        }

