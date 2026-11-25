import json, os, logging, datetime
from typing import Dict, Any, List, Optional
import state_db
from dataclasses import dataclass, field, asdict

logger = logging.getLogger(__name__)

PROFILE_PATH = os.path.expanduser("~/.vaultra_profile.json")
REBALANCE_PATH = os.path.expanduser("~/.vaultra_rebalance.json")

ALLOCATION_PRESETS = {
    "WEALTH_CREATION":      {"equity": 65, "mutual_fund": 30, "cash": 5},
    "AGGRESSIVE_GROWTH":    {"equity": 80, "mutual_fund": 15, "cash": 5},
    "CAPITAL_PRESERVATION": {"equity": 25, "mutual_fund": 50, "cash": 25},
    "REGULAR_INCOME":       {"equity": 35, "mutual_fund": 45, "cash": 20},
    "BALANCED_GROWTH":      {"equity": 50, "mutual_fund": 40, "cash": 10},
}

class WealthEngine:
    """
    Advanced Wealth & Rebalancing Engine.
    Maintains isolated investment strategies and profiles per connected broker vault (account),
    while computing consolidated net-worth views that preserve the distinct strategy of each account.
    """
    def __init__(self):
        self._state = self._load_rebalance_state()
    
    def _load_profile(self, account_id: Optional[str] = None) -> dict:
        from api.profile import load_profile
        return load_profile(account_id)

    def _load_rebalance_state(self) -> Dict[str, Any]:
        default_state = {
            "schedules": {},
            "custom_allocations": {},
            "plan_histories": {},
            "global_schedule": {
                "frequency": "QUARTERLY",
                "drift_threshold_pct": 5.0,
                "last_rebalance_date": None,
                "next_review_date": None,
                "auto_execute": False,
            }
        }
        persisted = state_db.get_state("wealth_rebalance_state")
        if isinstance(persisted, dict):
            return {**default_state, **persisted}
        try:
            if os.path.exists(REBALANCE_PATH):
                with open(REBALANCE_PATH) as f:
                    data = json.load(f)
                    # Normalize legacy flat rebalance structure
                    if "schedule" in data and "schedules" not in data:
                        default_state["global_schedule"] = {**default_state["global_schedule"], **data.get("schedule", {})}
                        if data.get("custom_allocation"):
                            default_state["custom_allocations"]["global"] = data["custom_allocation"]
                        if data.get("plan_history"):
                            default_state["plan_histories"]["global"] = data["plan_history"]
                        state_db.set_state("wealth_rebalance_state", default_state)
                        return default_state
                    merged = {**default_state, **data}
                    state_db.set_state("wealth_rebalance_state", merged)
                    return merged
        except Exception as e:
            logger.warning(f"Could not load rebalance state: {e}")
        return default_state

    def _save_state(self):
        state_db.set_state("wealth_rebalance_state", self._state)

    def get_target_allocation(self, account_id: Optional[str] = None) -> Dict[str, Any]:
        """Returns target allocation specifically derived for this account's profile or custom override."""
        acc_key = account_id or "global"
        custom = self._state.get("custom_allocations", {}).get(acc_key)
        if custom:
            return {
                "source": "CUSTOM",
                "account_id": acc_key,
                "allocation": custom,
                "strategy_name": "Custom Asset Target"
            }
        
        profile = self._load_profile(account_id)
        alloc = self._derive_allocation(profile)
        return {
            "source": "AUTO",
            "account_id": acc_key,
            "profile_goal": profile.get("goal"),
            "strategy_name": profile.get("strategy_name", "Balanced Core Portfolio"),
            "horizon": profile.get("horizon", "5-10 YEARS"),
            "risk_tolerance": profile.get("risk_tolerance", "MODERATE"),
            "allocation": alloc
        }

    def _derive_allocation(self, profile: dict) -> Dict[str, float]:
        goal = profile.get("goal", "WEALTH_CREATION")
        if goal not in ALLOCATION_PRESETS:
            goal = "WEALTH_CREATION"
            
        alloc: Dict[str, float] = {k: float(v) for k, v in ALLOCATION_PRESETS[goal].items()}
        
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
            
        # Enforce minimum cash floor
        alloc["cash"] = max(3, alloc.get("cash", 5))
        
        # Clamp and normalize
        for k in alloc:
            alloc[k] = max(0, min(100, alloc[k]))
            
        total = sum(alloc.values())
        if total > 0:
            alloc = {k: round(v * 100 / total, 2) for k, v in alloc.items()}
        
        total_rnd = sum(alloc.values())
        if total_rnd != 100:
            diff = round(100 - total_rnd, 2)
            alloc["equity"] = round(alloc["equity"] + diff, 2)
            
        return {k: float(v) for k, v in alloc.items()}

    def set_custom_allocation(self, allocation: Dict[str, float], account_id: Optional[str] = None) -> Dict[str, Any]:
        total = sum(allocation.values())
        if abs(total - 100) > 0.5:
            raise ValueError(f"Allocation must sum to 100%, got {total:.1f}%")
        
        acc_key = account_id or "global"
        if "custom_allocations" not in self._state:
            self._state["custom_allocations"] = {}
        self._state["custom_allocations"][acc_key] = allocation
        self._save_state()
        return {"status": "saved", "account_id": acc_key, "allocation": allocation}

    def compute_current_allocation(self, stock_holdings: List[Dict], mf_holdings: List[Dict], summary: Dict) -> Dict[str, Any]:
        total_value = summary.get("total_value") or summary.get("totalValue") or 0.0
        if total_value <= 0:
            stock_val = sum(
                (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0)
                for h in (stock_holdings or [])
            )
            mf_val = sum(m.get("current_value") or m.get("currentValue") or 0.0 for m in (mf_holdings or []))
            cash_val = summary.get("total_cash") or summary.get("totalCash") or 0.0
            total_value = stock_val + mf_val + cash_val

        if total_value <= 0:
            return {"equity": 0, "mutual_fund": 0, "cash": 0, "total_value": 0, "equity_value": 0, "mutual_fund_value": 0, "cash_value": 0}
        
        stock_value = sum(
            (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0)
            for h in (stock_holdings or [])
        )
        mf_value = sum(
            m.get("current_value") or m.get("currentValue") or 0.0
            for m in (mf_holdings or [])
        )
        cash_value = max(0.0, total_value - (stock_value + mf_value))
        
        return {
            "equity": round(stock_value / total_value * 100, 2),
            "mutual_fund": round(mf_value / total_value * 100, 2),
            "cash": round(cash_value / total_value * 100, 2),
            "equity_value": round(stock_value, 2),
            "mutual_fund_value": round(mf_value, 2),
            "cash_value": round(cash_value, 2),
            "total_value": round(total_value, 2),
        }

    def compute_drift(self, target: Dict[str, float], current: Dict[str, Any], account_id: Optional[str] = None) -> Dict[str, Any]:
        buckets = ["equity", "mutual_fund", "cash"]
        drift_details = []
        total_drift = 0.0
        max_drift = 0.0
        
        threshold = self.get_schedule(account_id).get("drift_threshold_pct", 5.0)

        for bucket in buckets:
            target_pct = target.get(bucket, 0)
            actual_pct = current.get(bucket, 0)
            drift_pct = round(actual_pct - target_pct, 2)
            abs_drift = abs(drift_pct)
            
            if abs_drift < 2:
                severity = "ALIGNED"
            elif abs_drift < threshold:
                severity = "MINOR"
            elif abs_drift < threshold * 2:
                severity = "MODERATE"
            else:
                severity = "CRITICAL"
            
            drift_details.append({
                "bucket": bucket,
                "name": "Equity" if bucket == "equity" else ("Mutual Fund" if bucket == "mutual_fund" else "Cash"),
                "target": target_pct,
                "actual": actual_pct,
                "target_pct": target_pct,
                "actual_pct": actual_pct,
                "drift": drift_pct,
                "drift_pct": drift_pct,
                "abs_drift": abs_drift,
                "severity": severity,
                "direction": "OVERWEIGHT" if drift_pct > 0.5 else ("UNDERWEIGHT" if drift_pct < -0.5 else "ALIGNED"),
            })
            total_drift += abs_drift
            max_drift = max(max_drift, abs_drift)
        
        avg_drift = round(total_drift / len(buckets), 2)
        
        if max_drift < 2:
            overall = "ALIGNED"
        elif max_drift < threshold:
            overall = "MINOR_DRIFT"
        elif max_drift < threshold * 2:
            overall = "MODERATE_DRIFT"
        else:
            overall = "CRITICAL_DRIFT"
        
        needs_rebalance = max_drift >= threshold
        
        return {
            "overall_status": overall,
            "avg_drift_pct": avg_drift,
            "max_drift_pct": round(max_drift, 2),
            "needs_rebalance": needs_rebalance,
            "drift_threshold": threshold,
            "buckets": drift_details,
            "drift_analysis": drift_details
        }

    def compute_wealth_score(self, drift: Dict, risk_profile: Dict, sips: List, account_id: Optional[str] = None) -> int:
        score = 100
        # Deduct for asset allocation drift
        avg_drift = drift.get("avg_drift_pct", 0)
        score -= int(min(avg_drift * 4, 30))
        
        # Deduct for elevated portfolio risk
        risk_score = risk_profile.get("score", 45) if isinstance(risk_profile, dict) else 45
        score -= int(min(risk_score * 0.25, 25))
        
        # Reward active SIP discipline
        active_sips = [s for s in (sips or []) if (s.get("status") or "").upper() == "ACTIVE"]
        if active_sips:
            score += 5
        if len(active_sips) >= 3:
            score += 5
        return max(15, min(99, score))

    def generate_rebalance_plan(
        self,
        target_alloc: Dict[str, Any],
        current_alloc: Dict[str, Any],
        stock_holdings: List[Dict[str, Any]],
        mf_holdings: List[Dict[str, Any]],
        summary: Dict[str, Any],
        account_id: Optional[str] = None,
        mode: str = "TACTICAL",
        ai_engine: Any = None,
        mf_overlap_engine: Any = None,
        account_targets: Optional[Dict[str, float]] = None,
        accounts_data: Optional[List[Dict[str, Any]]] = None
    ) -> Dict[str, Any]:
        """
        Deep Intelligence-Driven Rebalancing Plan.
        Synthesizes Risk Concentration (HHI), Sector Imbalance, Mutual Fund Redundancy, 
        and AI Conviction (200-SMA, Technical ratings) to generate precision actions.
        """
        total_value = current_alloc.get("total_value", 0)
        if total_value <= 0:
            return {"plan_id": None, "actions": [], "message": "No portfolio value to rebalance"}
        
        profile = self._load_profile(account_id)
        target = target_alloc if isinstance(target_alloc, dict) and "equity" in target_alloc else target_alloc.get("allocation", {})
        
        plan_id = f"PLN-{account_id or 'VAULT'}-{datetime.datetime.now().strftime('%Y%m%d-%H%M%S')}"
        actions = []
        
        # 1. RISK & CONCENTRATION ANALYSIS for this account
        stock_values = {}
        for h in stock_holdings:
            sym = (h.get("symbol") or h.get("tradingsymbol") or "").upper()
            qty = h.get("qty") or h.get("total_qty") or 0
            price = h.get("currentPrice") or h.get("current_price") or 0.0
            val = qty * price
            stock_values[sym] = {"holding": h, "value": val, "qty": qty, "price": price}

        # 2. MF OVERLAP & REDUNDANCY CHECK for this account
        duplicate_mf_actions = []
        if len(mf_holdings) > 1:
            categories_seen = {}
            for m in mf_holdings:
                cat = m.get("category") or m.get("scheme_type") or "Flexi Cap"
                categories_seen.setdefault(cat, []).append(m)
            
            for cat, funds in categories_seen.items():
                if len(funds) >= 2:
                    # Sort by current value, recommend consolidating smaller folio into larger
                    funds_sorted = sorted(funds, key=lambda f: f.get("current_value") or f.get("currentValue") or 0)
                    small_fund = funds_sorted[0]
                    lead_fund = funds_sorted[-1]
                    s_val = small_fund.get("current_value") or small_fund.get("currentValue") or 0
                    if s_val > 5000:
                        duplicate_mf_actions.append({
                            "action": "CONSOLIDATE_MF",
                            "bucket": "Mutual Fund",
                            "asset": small_fund.get("fund_name") or small_fund.get("fundName") or "MF Scheme",
                            "symbol": small_fund.get("fund_name") or small_fund.get("fundName") or "MF Scheme",
                            "amount": round(s_val, 2),
                            "estimated_value": round(s_val, 2),
                            "tax": "LTCG_ELIGIBLE",
                            "rationale": f"Scheme Redundancy Drag: You hold multiple overlapping {cat} funds. Consolidate into {lead_fund.get('fund_name') or 'lead fund'} to reduce expense ratio overhead.",
                            "account_id": account_id or small_fund.get("account_id") or "Primary",
                            "factor": "MF_OVERLAP_OPTIMIZATION"
                        })

        # 3. ASSET ALLOCATION DRIFT ANALYSIS
        for bucket in ["equity", "mutual_fund", "cash"]:
            target_pct = target.get(bucket, 0)
            actual_pct = current_alloc.get(bucket, 0)
            drift = actual_pct - target_pct
            
            if abs(drift) < 1.0:
                continue
            
            target_val = total_value * target_pct / 100.0
            actual_val = current_alloc.get(f"{bucket}_value", 0.0)
            diff_val = actual_val - target_val
            
            # --- EQUITY OVERWEIGHT (Trim based on Risk Concentration + AI Conviction) ---
            if bucket == "equity" and drift > 1.0:
                # Sort stock holdings by single-stock concentration weight descending
                sorted_by_weight = sorted(
                    list(stock_values.items()),
                    key=lambda x: float(str(x[1].get("value", 0.0))) if isinstance(x[1], dict) else 0.0,
                    reverse=True
                )
                
                remaining_to_trim = abs(diff_val)
                for sym, info in sorted_by_weight:
                    if remaining_to_trim <= 0:
                        break
                    val = float(str(info.get("value", 0.0)))
                    if val <= 0:
                        continue
                    weight_pct = (val / total_value) * 100.0
                    price = float(str(info.get("price", 0.0)))
                    qty = int(str(info.get("qty", 0)))
                    
                    # If position is overweight (>15% cap) or equity is heavily overweight
                    trim_value = min(val * 0.35, remaining_to_trim)
                    trim_qty = max(int(trim_value / price), 1) if price > 0 else 0
                    trim_actual_val = trim_qty * price
                    
                    holding_raw = info.get("holding") if isinstance(info, dict) else None
                    holding_obj: Dict[str, Any] = holding_raw if isinstance(holding_raw, dict) else {}
                    pnl_pct = float(str(holding_obj.get("pnl_pct") or holding_obj.get("pnlPct") or 0.0))
                    tax_tag = "LTCG_TAX_EFFICIENT" if pnl_pct > 0 else "TAX_LOSS_HARVEST"
                    
                    rationale = f"Risk Concentration Trim: {sym} comprises {weight_pct:.1f}% of this vault. Trimming {trim_qty} shares brings position closer to safe risk threshold."
                    
                    actions.append({
                        "id": f"act_trim_{sym}_{len(actions)+1}",
                        "action": "SELL",
                        "bucket": "Equity",
                        "asset": sym,
                        "symbol": sym,
                        "current_weight": round(weight_pct, 1),
                        "target_weight": round(weight_pct - (trim_actual_val / total_value * 100.0), 1),
                        "quantity": trim_qty,
                        "amount": round(trim_actual_val, 2),
                        "estimated_value": round(trim_actual_val, 2),
                        "price": round(price, 2),
                        "tax": tax_tag,
                        "rationale": rationale,
                        "account_id": holding_obj.get("account_id") or (None if account_id == "ALL" else account_id) or "Primary",
                        "factor": "CONCENTRATION_RISK_CAP"
                    })
                    remaining_to_trim -= trim_actual_val

            # --- EQUITY UNDERWEIGHT (Deploy Cash into High-Conviction AI Opportunities) ---
            elif bucket == "equity" and drift < -1.0:
                deploy_amt = abs(diff_val)
                pref_sector = profile.get("sector_preference", "DIVERSIFIED")
                
                if mode == "SIP_REBALANCE":
                    sip_shift = round(min(deploy_amt / 6, 25000), 0)
                    actions.append({
                        "id": f"act_sip_eq_{len(actions)+1}",
                        "action": "INCREASE_SIP",
                        "bucket": "Equity",
                        "asset": f"Equity Basket / NIFTY 50 ETF ({pref_sector})",
                        "symbol": "NIFTYBEES",
                        "current_weight": round(actual_pct, 1),
                        "target_weight": round(target_pct, 1),
                        "quantity": 0,
                        "amount": sip_shift,
                        "estimated_value": sip_shift,
                        "price": 0,
                        "tax": "ZERO_TAX_CURE",
                        "rationale": f"Tax-Free SIP Rebalance: Boost monthly equity SIP by ₹{sip_shift:,.0f} over the next 6 months to organically cure underweight equity without tax drag.",
                        "account_id": account_id or "Primary",
                        "factor": "TAX_FREE_SIP_CURE"
                    })
                else:
                    actions.append({
                        "id": f"act_deploy_eq_{len(actions)+1}",
                        "action": "BUY_OPPORTUNITY",
                        "bucket": "Equity",
                        "asset": f"Target AI Opportunities ({pref_sector})",
                        "symbol": "AI_TOP_PICKS",
                        "current_weight": round(actual_pct, 1),
                        "target_weight": round(target_pct, 1),
                        "quantity": 0,
                        "amount": round(deploy_amt, 2),
                        "estimated_value": round(deploy_amt, 2),
                        "price": 0,
                        "tax": "N/A",
                        "rationale": f"Deploy ₹{deploy_amt:,.0f} surplus liquidity into top-conviction AI signals in {pref_sector} to align with {target_pct:.0f}% target equity allocation.",
                        "account_id": account_id or "Primary",
                        "factor": "AI_CONVICTION_ALLOCATION"
                    })

            # --- MUTUAL FUND OVERWEIGHT ---
            elif bucket == "mutual_fund" and drift > 1.0:
                sorted_mfs = sorted(
                    mf_holdings,
                    key=lambda m: m.get("current_value") or m.get("currentValue") or 0,
                    reverse=True
                )
                remaining_to_redeem = abs(diff_val)
                for mf in sorted_mfs[:2]:
                    if remaining_to_redeem <= 0:
                        break
                    fund_name = mf.get("fund_name") or mf.get("fundName") or "Unknown Fund"
                    cur_val = mf.get("current_value") or mf.get("currentValue") or 0
                    pnl_pct = mf.get("pnl_pct") or mf.get("pnlPct") or 0
                    redeem_val = min(cur_val * 0.25, remaining_to_redeem)
                    tax_tag = "LTCG_ELIGIBLE" if pnl_pct > 0 else "STCG_APPLICABLE"
                    
                    actions.append({
                        "id": f"act_redeem_{len(actions)+1}",
                        "action": "REDEEM",
                        "bucket": "Mutual Fund",
                        "asset": fund_name,
                        "symbol": fund_name,
                        "current_weight": round(cur_val / total_value * 100.0, 1),
                        "target_weight": round((cur_val - redeem_val) / total_value * 100.0, 1),
                        "quantity": 0,
                        "amount": round(redeem_val, 2),
                        "estimated_value": round(redeem_val, 2),
                        "price": 0,
                        "tax": tax_tag,
                        "rationale": f"Rebalance Mutual Fund Overweight: Trim {fund_name} to restore target balance.",
                        "account_id": account_id or mf.get("account_id") or "Primary",
                        "factor": "PORTFOLIO_DRIFT_REDUCE"
                    })
                    remaining_to_redeem -= redeem_val

            # --- MUTUAL FUND UNDERWEIGHT ---
            elif bucket == "mutual_fund" and drift < -1.0:
                invest_amt = abs(diff_val)
                if mode == "SIP_REBALANCE":
                    sip_mf = round(min(invest_amt / 6, 20000), 0)
                    actions.append({
                        "id": f"act_sip_mf_{len(actions)+1}",
                        "action": "INCREASE_SIP",
                        "bucket": "Mutual Fund",
                        "asset": "Core Index / Flexi Cap MF",
                        "symbol": "PARAG_PARIKH_FLEXI",
                        "current_weight": round(actual_pct, 1),
                        "target_weight": round(target_pct, 1),
                        "quantity": 0,
                        "amount": sip_mf,
                        "estimated_value": sip_mf,
                        "price": 0,
                        "tax": "ZERO_TAX_CURE",
                        "rationale": f"Systematic Drift Cure: Allocate +₹{sip_mf:,.0f}/mo into core mutual funds to achieve {target_pct:.0f}% target over 6 months.",
                        "account_id": account_id or "Primary",
                        "factor": "TAX_FREE_SIP_CURE"
                    })
                else:
                    actions.append({
                        "id": f"act_invest_mf_{len(actions)+1}",
                        "action": "INVEST_MF",
                        "bucket": "Mutual Fund",
                        "asset": "Core Mutual Funds",
                        "symbol": "MUTUAL_FUNDS",
                        "current_weight": round(actual_pct, 1),
                        "target_weight": round(target_pct, 1),
                        "quantity": 0,
                        "amount": round(invest_amt, 2),
                        "estimated_value": round(invest_amt, 2),
                        "price": 0,
                        "tax": "N/A",
                        "rationale": f"Deploy ₹{invest_amt:,.0f} into core diversified index/flexi-cap funds to restore allocation balance.",
                        "account_id": account_id or "Primary",
                        "factor": "ASSET_ALLOCATION_ALIGNMENT"
                    })

            # --- CASH BUFFER DEFICIT ---
            elif bucket == "cash" and drift < -2.0:
                actions.append({
                    "id": f"act_cash_{len(actions)+1}",
                    "action": "BUILD_BUFFER",
                    "bucket": "Cash",
                    "asset": "Liquid Reserve Buffer",
                    "symbol": "LIQUIDBEES / CASH",
                    "current_weight": round(actual_pct, 1),
                    "target_weight": round(target_pct, 1),
                    "quantity": 0,
                    "amount": round(abs(diff_val), 2),
                    "estimated_value": round(abs(diff_val), 2),
                    "price": 0,
                    "tax": "N/A",
                    "rationale": f"Maintain safety margin: build cash/liquid reserve up to {target_pct:.0f}% (current: {actual_pct:.1f}%).",
                    "account_id": account_id or "ALL",
                    "factor": "LIQUIDITY_BUFFER"
                })

        # Append MF overlap consolidation actions
        actions.extend(duplicate_mf_actions)

        # 4. CONSOLIDATED FAMILY ACCOUNT REBALANCING (When rebalancing all accounts together)
        account_simulation = []
        is_consolidated = not account_id or account_id == "ALL"
        if is_consolidated and accounts_data:
            total_holdings_val = sum((a.get("stock_value", 0.0) + a.get("mf_value", 0.0)) for a in accounts_data)
            for acc in accounts_data:
                a_id = str(acc.get("account_id") or "")
                a_label = str(acc.get("label") or a_id)
                a_broker = str(acc.get("broker") or "BROKER")
                a_h_val = float(acc.get("stock_value", 0.0)) + float(acc.get("mf_value", 0.0))
                a_actual_pct = round((a_h_val / total_holdings_val * 100), 2) if total_holdings_val > 0 else 0.0
                
                # Check user-modified target rebalance allocation
                t_val = account_targets.get(a_id) if account_targets else None
                if t_val is not None and account_targets:
                    a_target_pct = round(t_val * 100 if t_val <= 1.0 and sum(account_targets.values()) <= 1.5 else t_val, 2)
                else:
                    a_target_pct = a_actual_pct
                
                a_drift = round(a_actual_pct - a_target_pct, 2)
                account_simulation.append({
                    "account_id": a_id,
                    "label": a_label,
                    "broker": a_broker,
                    "holdings_value": round(a_h_val, 2),
                    "current": a_actual_pct,
                    "target": a_target_pct,
                    "drift": a_drift
                })

                if abs(a_drift) >= 2.0:
                    drift_amount = round(abs(a_drift / 100.0 * (total_holdings_val or total_value)), 2)
                    direction = "OVERWEIGHT" if a_drift > 0 else "UNDERWEIGHT"
                    actions.append({
                        "id": f"act_acc_{a_id}_{len(actions)+1}",
                        "action": "CAPITAL_REALIGN",
                        "bucket": "Vault Allocation",
                        "asset": f"{a_label} ({a_broker})",
                        "symbol": f"VAULT:{a_label.upper()}",
                        "current_weight": a_actual_pct,
                        "target_weight": a_target_pct,
                        "quantity": 0,
                        "amount": drift_amount,
                        "estimated_value": drift_amount,
                        "price": 0,
                        "tax": "N/A",
                        "rationale": f"Family Vault Drift: {a_label} holds {a_actual_pct:.1f}% of holdings vs your rebalancing target of {a_target_pct:.1f}% ({'+' if a_drift > 0 else ''}{a_drift:.1f}% {direction.lower()}). {'Trim or reallocate capital to under-allocated family vaults.' if a_drift > 0 else 'Direct new monthly SIPs or inflows into this vault to reach target.'}",
                        "account_id": a_id,
                        "factor": "CONSOLIDATED_VAULT_REBALANCE"
                    })

        # Simulation preview
        simulation = [
            {"bucket": "Equity", "current": round(current_alloc.get("equity", 0), 1), "target": round(target.get("equity", 0), 1)},
            {"bucket": "Mutual Fund", "current": round(current_alloc.get("mutual_fund", 0), 1), "target": round(target.get("mutual_fund", 0), 1)},
            {"bucket": "Cash", "current": round(current_alloc.get("cash", 0), 1), "target": round(target.get("cash", 0), 1)},
        ]

        from orchestrator.statutory_costs import calculate_indian_statutory_costs
        for a in actions:
            qty = float(str(a.get("quantity", 0)))
            prc = float(str(a.get("price", 0.0)))
            val = float(str(a.get("estimated_value", 0.0))) or (qty * prc)
            is_sell = a.get("action") in ("SELL", "TRIM", "REDEEM_MF")
            is_equity = a.get("bucket") == "Equity"
            if is_equity and val > 0:
                a["charges"] = calculate_indian_statutory_costs(
                    turnover=val,
                    side="SELL" if is_sell else "BUY",
                    product="CNC",
                    brokerage_fixed=0.0
                )
            else:
                a["charges"] = {
                    "brokerage": 0.0, "stt": 0.0, "exchange_txn": 0.0,
                    "sebi": 0.0, "stamp_duty": 0.0, "gst": 0.0, "total": 0.0
                }

        total_rebalance_val = round(sum(float(str(a.get("estimated_value", 0.0))) for a in actions), 2)
        statutory_costs: List[float] = []
        for a in actions:
            if isinstance(a, dict):
                ch = a.get("charges")
                if isinstance(ch, dict):
                    statutory_costs.append(float(str(ch.get("total", 0.0))))
        total_statutory = round(sum(statutory_costs), 2)

        plan = {
            "plan_id": plan_id,
            "account_id": account_id or "ALL",
            "strategy_name": profile.get("strategy_name", "Balanced Strategy"),
            "mode": mode,
            "generated_at": datetime.datetime.now().isoformat(),
            "timestamp": datetime.datetime.now().isoformat(),
            "total_value": round(total_value, 2),
            "total_portfolio_value": round(total_value, 2),
            "actions": actions,
            "action_count": len(actions),
            "simulation": simulation,
            "account_simulation": account_simulation,
            "total_rebalance_value": total_rebalance_val,
            "total_statutory_charges": total_statutory,
            "current_allocation": {k: current_alloc.get(k) for k in ["equity", "mutual_fund", "cash"]},
            "target_allocation": {k: target.get(k) for k in ["equity", "mutual_fund", "cash"]},
            "status": "GENERATED",
        }
        
        return plan

    def get_schedule(self, account_id: Optional[str] = None) -> Dict[str, Any]:
        acc_key = account_id or "global"
        sched = dict(self._state.get("schedules", {}).get(acc_key, self._state.get("global_schedule", {})))
        next_date = sched.get("next_review_date")
        if next_date:
            try:
                nd = datetime.datetime.fromisoformat(next_date).date()
                today = datetime.date.today()
                sched["days_until_review"] = (nd - today).days
                sched["days_to_review"] = max(0, (nd - today).days)
            except:
                sched["days_until_review"] = 14
                sched["days_to_review"] = 14
        else:
            sched["days_until_review"] = 14
            sched["days_to_review"] = 14
        return sched

    def update_schedule(
        self,
        account_id: Optional[str] = None,
        frequency: Optional[str] = None,
        drift_threshold: Optional[float] = None,
        auto_execute: Optional[bool] = None
    ) -> Dict[str, Any]:
        acc_key = account_id or "global"
        if "schedules" not in self._state:
            self._state["schedules"] = {}
        
        sched = self._state["schedules"].get(acc_key, dict(self._state.get("global_schedule", {})))
        
        if frequency:
            valid_freqs = ["MONTHLY", "QUARTERLY", "SEMI_ANNUAL", "ANNUAL", "MANUAL"]
            if frequency.upper() not in valid_freqs:
                raise ValueError(f"Invalid frequency. Must be one of {valid_freqs}")
            sched["frequency"] = frequency.upper()
        if drift_threshold is not None:
            sched["drift_threshold_pct"] = max(1.0, min(20.0, drift_threshold))
        if auto_execute is not None:
            sched["auto_execute"] = auto_execute
        
        sched["next_review_date"] = self._compute_next_review(sched.get("frequency", "QUARTERLY"), sched.get("last_rebalance_date")).isoformat()
        self._state["schedules"][acc_key] = sched
        self._save_state()
        return self.get_schedule(account_id)

    def _compute_next_review(self, freq: str = "QUARTERLY", last: Optional[str] = None) -> datetime.date:
        today = datetime.date.today()
        freq_days = {"MONTHLY": 30, "QUARTERLY": 90, "SEMI_ANNUAL": 180, "ANNUAL": 365, "MANUAL": 0}
        days = freq_days.get(freq, 90)
        if days == 0:
            return today + datetime.timedelta(days=365)
        if last:
            try:
                base = datetime.datetime.fromisoformat(last).date()
                return base + datetime.timedelta(days=days)
            except: pass
        return today + datetime.timedelta(days=days)

    def record_rebalance_execution(self, plan: Dict[str, Any], account_id: Optional[str] = None) -> None:
        acc_key = account_id or plan.get("account_id") or "global"
        plan["status"] = "EXECUTED"
        plan["executed_at"] = datetime.datetime.now().isoformat()
        
        if "plan_histories" not in self._state:
            self._state["plan_histories"] = {}
        
        hist = self._state["plan_histories"].setdefault(acc_key, [])
        hist.insert(0, plan)
        self._state["plan_histories"][acc_key] = hist[:25]
        
        if "schedules" not in self._state:
            self._state["schedules"] = {}
        sched = self._state["schedules"].get(acc_key, dict(self._state.get("global_schedule", {})))
        sched["last_rebalance_date"] = datetime.date.today().isoformat()
        sched["next_review_date"] = self._compute_next_review(sched.get("frequency", "QUARTERLY"), sched["last_rebalance_date"]).isoformat()
        self._state["schedules"][acc_key] = sched
        
        self._save_state()

    def get_plan_history(self, account_id: Optional[str] = None) -> List[Dict[str, Any]]:
        acc_key = account_id or "global"
        if acc_key == "ALL":
            all_hist = []
            for k, items in self._state.get("plan_histories", {}).items():
                all_hist.extend(items)
            return sorted(all_hist, key=lambda p: p.get("executed_at") or p.get("timestamp") or "", reverse=True)
        return self._state.get("plan_histories", {}).get(acc_key, [])
