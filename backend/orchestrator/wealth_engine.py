import json, os, logging, datetime
from typing import Dict, Any, List, Optional
from dataclasses import dataclass, field, asdict

logger = logging.getLogger(__name__)

PROFILE_PATH = os.path.expanduser("~/.vaultra_profile.json")
REBALANCE_PATH = os.path.expanduser("~/.vaultra_rebalance.json")

ALLOCATION_PRESETS = {
    "WEALTH_CREATION":      {"equity": 65, "mutual_fund": 30, "cash": 5},
    "AGGRESSIVE_GROWTH":    {"equity": 80, "mutual_fund": 15, "cash": 5},
    "CAPITAL_PRESERVATION": {"equity": 25, "mutual_fund": 50, "cash": 25},
    "REGULAR_INCOME":       {"equity": 35, "mutual_fund": 45, "cash": 20},
}

class WealthEngine:
    def __init__(self):
        self._schedule = self._load_schedule()
        self._plan_history: List[Dict[str, Any]] = self._load_history()
        self._custom_allocation: Optional[Dict[str, float]] = self._load_custom_allocation()
    
    def _load_profile(self) -> dict:
        defaults = {
            "goal": "WEALTH_CREATION", "horizon": "5-10 YEARS",
            "risk_reaction": "HOLD_STEADY", "sector_preference": "DIVERSIFIED",
            "sip_budget": "25K-1L", "risk_tolerance": "MODERATE", "completed": False
        }
        try:
            if os.path.exists(PROFILE_PATH):
                with open(PROFILE_PATH) as f:
                    return {**defaults, **json.load(f)}
        except Exception:
            pass
        return defaults

    def _load_schedule(self) -> Dict[str, Any]:
        defaults = {
            "frequency": "QUARTERLY",
            "drift_threshold_pct": 5.0,
            "last_rebalance_date": None,
            "next_review_date": None,
            "auto_execute": False,
        }
        try:
            if os.path.exists(REBALANCE_PATH):
                with open(REBALANCE_PATH) as f:
                    data = json.load(f)
                    return {**defaults, **data.get("schedule", {})}
        except: pass
        return defaults

    def _save_state(self):
        data = {
            "schedule": self._schedule,
            "custom_allocation": self._custom_allocation,
            "plan_history": self._plan_history[-20:]
        }
        with open(REBALANCE_PATH, "w") as f:
            json.dump(data, f, indent=2, default=str)

    def get_target_allocation(self) -> Dict[str, Any]:
        if self._custom_allocation:
            return {"source": "CUSTOM", "allocation": self._custom_allocation}
        profile = self._load_profile()
        alloc = self._derive_allocation(profile)
        return {"source": "AUTO", "profile_goal": profile.get("goal"), "allocation": alloc}

    def _derive_allocation(self, profile: dict) -> Dict[str, float]:
        goal = profile.get("goal", "WEALTH_CREATION")
        if goal not in ALLOCATION_PRESETS:
            goal = "WEALTH_CREATION"
            
        alloc = dict(ALLOCATION_PRESETS[goal])
        
        horizon = profile.get("horizon", "5-10 YEARS")
        if horizon == "1-3 YEARS":
            alloc["equity"] -= 10
            alloc["cash"] += 10
        elif horizon == "3-5 YEARS":
            alloc["equity"] -= 5
            alloc["mutual_fund"] += 5
        elif horizon == "10+ YEARS":
            alloc["equity"] += 5
            alloc["cash"] -= 5
            
        risk = profile.get("risk_tolerance", "MODERATE")
        if risk == "CONSERVATIVE":
            alloc["equity"] -= 10
            alloc["cash"] += 5
            alloc["mutual_fund"] += 5
        elif risk == "AGGRESSIVE":
            alloc["equity"] += 10
            alloc["mutual_fund"] -= 5
            alloc["cash"] -= 5
            
        # Enforce minimum cash floor (emergency reserve)
        alloc["cash"] = max(3, alloc["cash"])
        
        # Clamp and normalize
        for k in alloc:
            alloc[k] = max(0, min(100, alloc[k]))
            
        total = sum(alloc.values())
        if total > 0:
            alloc = {k: round(v * 100 / total, 2) for k, v in alloc.items()}
        
        # fix rounding to exact 100
        total_rnd = sum(alloc.values())
        if total_rnd != 100:
            diff = 100 - total_rnd
            alloc["equity"] = round(alloc["equity"] + diff, 2)
            
        return alloc

    def set_custom_allocation(self, allocation: Dict[str, float]) -> Dict[str, Any]:
        total = sum(allocation.values())
        if abs(total - 100) > 0.5:
            raise ValueError(f"Allocation must sum to 100, got {total}")
        self._custom_allocation = allocation
        self._save_state()
        return {"status": "saved", "allocation": allocation}

    def compute_current_allocation(self, stock_holdings, mf_holdings, summary) -> Dict[str, Any]:
        total_value = summary.get("total_value") or summary.get("totalValue") or 0.0
        if total_value <= 0:
            return {"equity": 0, "mutual_fund": 0, "cash": 0, "total_value": 0}
        
        stock_value = sum(
            (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0)
            for h in stock_holdings
        )
        mf_value = sum(
            m.get("current_value") or m.get("currentValue") or 0.0
            for m in mf_holdings
        )
        cash_value = summary.get("total_cash") or summary.get("totalCash") or 0.0
        
        return {
            "equity": round(stock_value / total_value * 100, 2),
            "mutual_fund": round(mf_value / total_value * 100, 2),
            "cash": round(cash_value / total_value * 100, 2),
            "equity_value": round(stock_value, 2),
            "mutual_fund_value": round(mf_value, 2),
            "cash_value": round(cash_value, 2),
            "total_value": round(total_value, 2),
        }

    def compute_drift(self, target: Dict[str, float], current: Dict[str, Any]) -> Dict[str, Any]:
        buckets = ["equity", "mutual_fund", "cash"]
        drift_details = []
        total_drift = 0.0
        max_drift = 0.0
        
        for bucket in buckets:
            target_pct = target.get(bucket, 0)
            actual_pct = current.get(bucket, 0)
            drift_pct = round(actual_pct - target_pct, 2)
            abs_drift = abs(drift_pct)
            
            if abs_drift < 2:
                severity = "ALIGNED"
            elif abs_drift < 5:
                severity = "MINOR"
            elif abs_drift < 10:
                severity = "MODERATE"
            else:
                severity = "CRITICAL"
            
            drift_details.append({
                "bucket": bucket,
                "target_pct": target_pct,
                "actual_pct": actual_pct,
                "drift_pct": drift_pct,
                "abs_drift": abs_drift,
                "severity": severity,
                "direction": "OVERWEIGHT" if drift_pct > 0 else ("UNDERWEIGHT" if drift_pct < 0 else "ALIGNED"),
            })
            total_drift += abs_drift
            max_drift = max(max_drift, abs_drift)
        
        avg_drift = round(total_drift / len(buckets), 2)
        
        if max_drift < 2:
            overall = "ALIGNED"
        elif max_drift < 5:
            overall = "MINOR_DRIFT"
        elif max_drift < 10:
            overall = "MODERATE_DRIFT"
        else:
            overall = "CRITICAL_DRIFT"
        
        needs_rebalance = max_drift >= self._schedule.get("drift_threshold_pct", 5.0)
        
        return {
            "overall_status": overall,
            "avg_drift_pct": avg_drift,
            "max_drift_pct": round(max_drift, 2),
            "needs_rebalance": needs_rebalance,
            "drift_threshold": self._schedule.get("drift_threshold_pct", 5.0),
            "buckets": drift_details,
        }

    def compute_wealth_score(self, drift: Dict, risk_profile: Dict, sips: List) -> int:
        score = 100
        score -= int(drift.get("avg_drift_pct", 0) * 5)
        risk_score = risk_profile.get("score", 50) if isinstance(risk_profile, dict) else 50
        score -= int(risk_score * 0.2)
        
        active_sips = [s for s in sips if (s.get("status") or "").upper() == "ACTIVE"]
        if active_sips:
            score += 5
        if len(active_sips) >= 3:
            score += 5
        return max(0, min(100, score))

    def generate_rebalance_plan(self, target_alloc, current_alloc, stock_holdings, mf_holdings, summary) -> Dict[str, Any]:
        total_value = current_alloc.get("total_value", 0)
        if total_value <= 0:
            return {"plan_id": None, "actions": [], "message": "No portfolio value to rebalance"}
        
        plan_id = f"PLAN-{datetime.datetime.now().strftime('%Y%m%d-%H%M%S')}"
        actions = []
        
        target = target_alloc if isinstance(target_alloc, dict) and "equity" in target_alloc else target_alloc.get("allocation", {})
        
        for bucket in ["equity", "mutual_fund", "cash"]:
            target_pct = target.get(bucket, 0)
            actual_pct = current_alloc.get(bucket, 0)
            drift = actual_pct - target_pct
            
            if abs(drift) < 1.0:
                continue
            
            target_value = total_value * target_pct / 100
            actual_value_key = f"{bucket}_value"
            actual_value = current_alloc.get(actual_value_key, 0)
            diff_value = actual_value - target_value
            
            if bucket == "equity" and drift > 1.0:
                sorted_holdings = sorted(
                    stock_holdings,
                    key=lambda h: (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0),
                    reverse=True
                )
                remaining_to_sell = abs(diff_value)
                for h in sorted_holdings:
                    if remaining_to_sell <= 0:
                        break
                    symbol = h.get("symbol") or h.get("tradingsymbol") or ""
                    qty = h.get("qty") or h.get("total_qty") or 0
                    price = h.get("currentPrice") or h.get("current_price") or 0
                    holding_val = qty * price
                    if holding_val <= 0:
                        continue
                    weight_pct = round(holding_val / total_value * 100, 2)
                    
                    sell_value = min(holding_val * 0.3, remaining_to_sell)
                    sell_qty = max(int(sell_value / price), 1) if price > 0 else 0
                    sell_value = sell_qty * price
                    
                    pnl_pct = h.get("pnl_pct") or h.get("pnlPct") or 0
                    tax_tag = "LTCG_LIKELY" if pnl_pct > 0 else "STCG_LIKELY"
                    
                    actions.append({
                        "action": "SELL",
                        "bucket": "equity",
                        "symbol": symbol,
                        "current_weight_pct": weight_pct,
                        "target_weight_pct": round(weight_pct - (sell_value / total_value * 100), 2),
                        "quantity": sell_qty,
                        "estimated_value": round(sell_value, 2),
                        "price": round(price, 2),
                        "tax_implication": tax_tag,
                        "reasoning": f"Reduce equity overweight by trimming {symbol} ({weight_pct:.1f}% portfolio weight)",
                        "account_id": h.get("account_id") or "Primary",
                    })
                    remaining_to_sell -= sell_value
            
            elif bucket == "equity" and drift < -1.0:
                actions.append({
                    "action": "DEPLOY_CASH",
                    "bucket": "equity",
                    "symbol": "—",
                    "current_weight_pct": round(actual_pct, 2),
                    "target_weight_pct": round(target_pct, 2),
                    "quantity": 0,
                    "estimated_value": round(abs(diff_value), 2),
                    "price": 0,
                    "tax_implication": "N/A",
                    "reasoning": f"Deploy ₹{abs(diff_value):,.0f} into equity to reach {target_pct:.0f}% target allocation",
                    "account_id": "ALL",
                })
            
            elif bucket == "mutual_fund" and drift > 1.0:
                sorted_mfs = sorted(
                    mf_holdings,
                    key=lambda m: m.get("current_value") or m.get("currentValue") or 0,
                    reverse=True
                )
                remaining_to_redeem = abs(diff_value)
                for mf in sorted_mfs[:3]:
                    if remaining_to_redeem <= 0:
                        break
                    fund_name = mf.get("fund_name") or mf.get("fundName") or "Unknown Fund"
                    cur_val = mf.get("current_value") or mf.get("currentValue") or 0
                    pnl_pct = mf.get("pnl_pct") or mf.get("pnlPct") or 0
                    redeem_val = min(cur_val * 0.25, remaining_to_redeem)
                    tax_tag = "LTCG_LIKELY" if pnl_pct > 0 else "STCG_LIKELY"
                    
                    actions.append({
                        "action": "REDEEM",
                        "bucket": "mutual_fund",
                        "symbol": fund_name,
                        "current_weight_pct": round(cur_val / total_value * 100, 2),
                        "target_weight_pct": round((cur_val - redeem_val) / total_value * 100, 2),
                        "quantity": 0,
                        "estimated_value": round(redeem_val, 2),
                        "price": 0,
                        "tax_implication": tax_tag,
                        "reasoning": f"Partial redemption from {fund_name} to reduce MF overweight",
                        "account_id": mf.get("account_id") or "Primary",
                    })
                    remaining_to_redeem -= redeem_val
            
            elif bucket == "mutual_fund" and drift < -1.0:
                actions.append({
                    "action": "INVEST",
                    "bucket": "mutual_fund",
                    "symbol": "—",
                    "current_weight_pct": round(actual_pct, 2),
                    "target_weight_pct": round(target_pct, 2),
                    "quantity": 0,
                    "estimated_value": round(abs(diff_value), 2),
                    "price": 0,
                    "tax_implication": "N/A",
                    "reasoning": f"Invest ₹{abs(diff_value):,.0f} into mutual funds (consider lump sum or increase SIP)",
                    "account_id": "ALL",
                })
            
            elif bucket == "cash" and drift < -2.0:
                actions.append({
                    "action": "RESERVE",
                    "bucket": "cash",
                    "symbol": "—",
                    "current_weight_pct": round(actual_pct, 2),
                    "target_weight_pct": round(target_pct, 2),
                    "quantity": 0,
                    "estimated_value": round(abs(diff_value), 2),
                    "price": 0,
                    "tax_implication": "N/A",
                    "reasoning": f"Build cash reserves: current {actual_pct:.1f}% vs target {target_pct:.0f}%",
                    "account_id": "ALL",
                })
        
        projected = dict(current_alloc)
        for a in actions:
            val = a["estimated_value"]
            if a["action"] in ("SELL", "REDEEM"):
                bkt_key = f"{a['bucket']}_value"
                projected[bkt_key] = projected.get(bkt_key, 0) - val
                projected["cash_value"] = projected.get("cash_value", 0) + val
            elif a["action"] in ("DEPLOY_CASH", "INVEST"):
                bkt_key = f"{a['bucket']}_value"
                projected[bkt_key] = projected.get(bkt_key, 0) + val
                projected["cash_value"] = projected.get("cash_value", 0) - val
        
        proj_total = projected.get("total_value", total_value)
        if proj_total > 0:
            projected["equity"] = round(projected.get("equity_value", 0) / proj_total * 100, 2)
            projected["mutual_fund"] = round(projected.get("mutual_fund_value", 0) / proj_total * 100, 2)
            projected["cash"] = round(projected.get("cash_value", 0) / proj_total * 100, 2)
        
        plan = {
            "plan_id": plan_id,
            "generated_at": datetime.datetime.now().isoformat(),
            "total_portfolio_value": round(total_value, 2),
            "actions": actions,
            "action_count": len(actions),
            "total_rebalance_value": round(sum(a["estimated_value"] for a in actions), 2),
            "current_allocation": {k: current_alloc.get(k) for k in ["equity", "mutual_fund", "cash"]},
            "projected_allocation": {k: projected.get(k) for k in ["equity", "mutual_fund", "cash"]},
            "target_allocation": {k: target.get(k) for k in ["equity", "mutual_fund", "cash"]},
            "status": "GENERATED",
        }
        
        return plan

    def get_schedule(self) -> Dict[str, Any]:
        sched = dict(self._schedule)
        next_date = sched.get("next_review_date")
        if next_date:
            try:
                nd = datetime.datetime.fromisoformat(next_date).date()
                today = datetime.date.today()
                sched["days_until_review"] = (nd - today).days
            except:
                sched["days_until_review"] = None
        else:
            sched["days_until_review"] = None
        return sched

    def update_schedule(self, frequency: str = None, drift_threshold: float = None, auto_execute: bool = None) -> Dict[str, Any]:
        if frequency:
            valid_freqs = ["MONTHLY", "QUARTERLY", "SEMI_ANNUAL", "ANNUAL", "MANUAL"]
            if frequency.upper() not in valid_freqs:
                raise ValueError(f"Invalid frequency. Must be one of {valid_freqs}")
            self._schedule["frequency"] = frequency.upper()
        if drift_threshold is not None:
            self._schedule["drift_threshold_pct"] = max(1.0, min(20.0, drift_threshold))
        if auto_execute is not None:
            self._schedule["auto_execute"] = auto_execute
        
        self._schedule["next_review_date"] = self._compute_next_review().isoformat()
        self._save_state()
        return self.get_schedule()

    def _compute_next_review(self) -> datetime.date:
        freq = self._schedule.get("frequency", "QUARTERLY")
        today = datetime.date.today()
        freq_days = {"MONTHLY": 30, "QUARTERLY": 90, "SEMI_ANNUAL": 180, "ANNUAL": 365, "MANUAL": 0}
        days = freq_days.get(freq, 90)
        if days == 0:
            return today + datetime.timedelta(days=365)
        last = self._schedule.get("last_rebalance_date")
        if last:
            try:
                base = datetime.datetime.fromisoformat(last).date()
                return base + datetime.timedelta(days=days)
            except: pass
        return today + datetime.timedelta(days=days)

    def record_rebalance_execution(self, plan: Dict[str, Any]) -> None:
        plan["status"] = "EXECUTED"
        plan["executed_at"] = datetime.datetime.now().isoformat()
        self._plan_history.insert(0, plan)
        self._schedule["last_rebalance_date"] = datetime.date.today().isoformat()
        self._schedule["next_review_date"] = self._compute_next_review().isoformat()
        self._save_state()

    def get_plan_history(self) -> List[Dict[str, Any]]:
        return self._plan_history

    def _load_history(self) -> List[Dict[str, Any]]:
        try:
            if os.path.exists(REBALANCE_PATH):
                with open(REBALANCE_PATH) as f:
                    data = json.load(f)
                    return data.get("plan_history", [])
        except: pass
        return []

    def _load_custom_allocation(self) -> Optional[Dict[str, float]]:
        try:
            if os.path.exists(REBALANCE_PATH):
                with open(REBALANCE_PATH) as f:
                    data = json.load(f)
                    return data.get("custom_allocation", None)
        except: pass
        return None
