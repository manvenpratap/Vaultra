"""
backend/orchestrator/strategy_brain.py

AI Strategy Knowledge Base ("Second Brain"), Closed-Loop Post-Mortem Engine,
and Strategy Survival Edge Controller (Features 5.2, 5.3 & 6.2).
Stores research hypotheses, parameter learnings, and backtest robustness notes
linked to live/paper strategies without any fabricated market figures.
"""
from __future__ import annotations

import datetime
import json
import math
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np


DATA_DIR = Path(__file__).resolve().parent.parent / "data"
BRAIN_FILE = DATA_DIR / "strategy_brain.json"


def _ensure_store() -> List[Dict[str, Any]]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not BRAIN_FILE.exists():
        BRAIN_FILE.write_text("[]", encoding="utf-8")
        return []
    try:
        data = json.loads(BRAIN_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_store(entries: List[Dict[str, Any]]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    BRAIN_FILE.write_text(json.dumps(entries, indent=2, ensure_ascii=False), encoding="utf-8")


def list_brain_notes(
    query: Optional[str] = None,
    strategy_tag: Optional[str] = None,
    verdict: Optional[str] = None,
) -> List[Dict[str, Any]]:
    notes = _ensure_store()
    q = (query or "").strip().lower()
    st = (strategy_tag or "").strip().lower()
    vd = (verdict or "").strip().upper()
    filtered = []
    for n in reversed(notes):
        if vd and vd != "ALL":
            note_verdict = str(n.get("verdict") or n.get("post_mortem_verdict") or "TESTING").strip().upper()
            if note_verdict != vd:
                continue
        if st and st != "all":
            tags = [str(t).lower() for t in (n.get("tags") or [])]
            sid = str(n.get("strategy_id") or "").lower()
            if st != sid and st not in tags:
                continue
        if q:
            hay = " ".join([
                str(n.get("title", "")),
                str(n.get("symbol", "")),
                str(n.get("strategy_id", "")),
                str(n.get("thesis_markdown", "")),
                " ".join(str(t) for t in (n.get("tags") or [])),
            ]).lower()
            if q not in hay:
                continue
        filtered.append(n)
    return filtered


def add_brain_note(
    title: str,
    thesis_markdown: str,
    strategy_id: Optional[str] = None,
    symbol: Optional[str] = None,
    tags: Optional[List[str]] = None,
    robustness_score: Optional[str] = None,
    wfe_ratio: Optional[float] = None,
    post_mortem_verdict: Optional[str] = None,
    verdict: Optional[str] = None,
    snapshot_id: Optional[str] = None,
    failure_reasons: Optional[List[str]] = None,
) -> Dict[str, Any]:
    notes = _ensure_store()
    norm_verdict = (verdict or post_mortem_verdict or "TESTING").strip().upper()
    if norm_verdict not in ("KEPT", "WORSE", "TESTING", "DROPPED"):
        norm_verdict = "KEPT" if norm_verdict in ("ROBUST", "ACTIVE", "PASS") else ("DROPPED" if "FRAGILE" in norm_verdict or "KILL" in norm_verdict else "TESTING")
    entry = {
        "id": f"NOTE-{uuid.uuid4().hex[:8].upper()}",
        "title": title.strip() or "Untitled Strategy Thesis",
        "strategy_id": (strategy_id or "GENERAL").strip(),
        "symbol": (symbol or "").strip().upper(),
        "tags": [str(t).strip() for t in (tags or []) if str(t).strip()],
        "robustness_score": robustness_score,
        "wfe_ratio": wfe_ratio,
        "post_mortem_verdict": post_mortem_verdict,
        "verdict": norm_verdict,
        "snapshot_id": (snapshot_id or "").strip() or None,
        "failure_reasons": [str(r).strip() for r in (failure_reasons or []) if str(r).strip()],
        "thesis_markdown": thesis_markdown.strip(),
        "created_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    notes.append(entry)
    _save_store(notes[-200:])
    return entry


def delete_brain_note(note_id: str) -> bool:
    notes = _ensure_store()
    kept = [n for n in notes if str(n.get("id")) != str(note_id)]
    if len(kept) == len(notes):
        return False
    _save_store(kept)
    return True


def compute_execution_leak_heatmap(trades: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Analyze closed executions by IST hour (09:00-15:00) to surface time-of-day
    and regime leakage ('Find Your Leaks').
    """
    hour_buckets: Dict[str, Dict[str, Any]] = {
        f"{h:02d}:00": {"hour": f"{h:02d}:00", "trades": 0, "wins": 0, "losses": 0, "net_pnl": 0.0}
        for h in range(9, 16)
    }
    total_loss_abs = 0.0
    after_14_loss_abs = 0.0
    for tr in trades:
        ts_raw = str(tr.get("entry_time") or tr.get("closed_at") or tr.get("created_at") or "")
        pnl = float(tr.get("realized_pnl", tr.get("pnl", 0.0)) or 0.0)
        hr = None
        for part in ts_raw.replace("T", " ").split():
            if ":" in part and len(part) >= 5:
                try:
                    h_int = int(part.split(":")[0])
                    if 9 <= h_int <= 15:
                        hr = f"{h_int:02d}:00"
                        break
                except ValueError:
                    pass
        if hr is None:
            hr = "09:00"
        b = hour_buckets[hr]
        b["trades"] += 1
        b["net_pnl"] = round(b["net_pnl"] + pnl, 2)
        if pnl > 0:
            b["wins"] += 1
        elif pnl < 0:
            b["losses"] += 1
            total_loss_abs += abs(pnl)
            if int(hr[:2]) >= 14:
                after_14_loss_abs += abs(pnl)

    cells = list(hour_buckets.values())
    worst = min(cells, key=lambda c: c["net_pnl"]) if cells else None
    after_14_pct = round((after_14_loss_abs / total_loss_abs) * 100.0, 1) if total_loss_abs > 0 else 0.0
    leak_callout = (
        f"{after_14_pct:.0f}% of total losses occurred at or after 14:00 IST."
        if after_14_loss_abs > 0 else
        (f"Weakest window: {worst['hour']} (Rs {worst['net_pnl']:+,.0f})." if worst and worst["net_pnl"] < 0 else "No concentrated time-of-day leak detected.")
    )
    return {"hours": cells, "after_14_loss_pct": after_14_pct, "leak_callout": leak_callout}


def run_trade_post_mortem(
    trades: List[Dict[str, Any]],
    strategy_id: str = "PORTFOLIO_DESK",
    operating_cost_inr: float = 0.0,
) -> Dict[str, Any]:
    """
    Feature 5.2 & 5.3: Closed-Loop Post-Mortem Diagnostic & Survival ROI Audit.
    Analyzes actual executed trades (no synthetic fabrication) and produces
    actionable parameter tuning + Bot Survival Mode verdict.
    """
    if not trades:
        return {
            "status": "empty",
            "strategy_id": strategy_id,
            "trades_analyzed": 0,
            "summary": "No closed trades found yet. Run a Strategy Backtest or complete Paper/Live Blotter executions to generate a Post-Mortem.",
            "classifications": [],
            "recommendations": [],
            "survival_status": {
                "state": "STANDBY",
                "net_after_cost_inr": round(-float(operating_cost_inr or 0.0), 2),
                "cost_drag_pct": 0.0,
                "reason": "Awaiting closed trades for rolling expectancy check.",
            },
        }

    pnls: List[float] = []
    fees_total = 0.0
    cats: Dict[str, int] = {
        "CLEAN_TREND_CAPTURE": 0,
        "EARLY_STOP_WHIPSAW": 0,
        "COST_DRAG_OVERTRADING": 0,
        "OVERSIZED_DRAWDOWN": 0,
        "GIVEBACK_REVERSAL": 0,
    }
    abs_pnls = [abs(float(t.get("pnl", 0.0))) for t in trades if float(t.get("pnl", 0.0)) != 0]
    median_abs = float(np.median(abs_pnls)) if abs_pnls else 500.0

    for t in trades:
        pnl = float(t.get("pnl", 0.0))
        fee = float(t.get("statutory_fees", t.get("charges", 40.0)))
        pnls.append(pnl)
        fees_total += fee
        giveback = float(t.get("giveback_pct", 0.0))
        mae = abs(float(t.get("mae_pct", 0.0)))

        if pnl > fee * 2.0:
            cats["CLEAN_TREND_CAPTURE"] += 1
        elif pnl > 0:
            cats["COST_DRAG_OVERTRADING"] += 1
        elif giveback > 4.0:
            cats["GIVEBACK_REVERSAL"] += 1
        elif mae > 4.0 and abs(pnl) > median_abs * 1.8:
            cats["OVERSIZED_DRAWDOWN"] += 1
        else:
            cats["EARLY_STOP_WHIPSAW"] += 1

    total = len(pnls)
    wins = [p for p in pnls if p > 0]
    losses = [abs(p) for p in pnls if p <= 0]
    net_pnl = float(sum(pnls))
    gross_profit = float(sum(wins))
    gross_loss = float(sum(losses))
    pf = round(gross_profit / (gross_loss + 1e-9), 2) if gross_loss > 0 else (round(gross_profit, 2) if gross_profit > 0 else 0.0)
    win_rate = round(len(wins) / total * 100.0, 1)
    expectancy = round(net_pnl / total, 2)
    pnl_std = float(np.std(pnls, ddof=1)) if total >= 2 else 0.0
    sqn = round((expectancy / pnl_std) * math.sqrt(min(total, 100)), 2) if pnl_std > 1e-9 else 0.0

    recs: List[Dict[str, str]] = []
    if cats["COST_DRAG_OVERTRADING"] + (fees_total > abs(net_pnl) * 0.45 and net_pnl >= 0) >= max(2, int(total * 0.2)):
        recs.append({
            "priority": "HIGH",
            "title": "Reduce Low-Expectancy Churn (Fee Drag Elevated)",
            "action": f"Statutory fees (Rs {fees_total:,.0f}) consume a high share of gross alpha; enable Whipsaw Noise Filter or widen target-to-stop ratio >= 2:1.",
        })
    if cats["EARLY_STOP_WHIPSAW"] >= max(2, int(total * 0.35)):
        recs.append({
            "priority": "HIGH",
            "title": "Widen Initial Stop / Enable Breakeven Buffer",
            "action": f"{cats['EARLY_STOP_WHIPSAW']}/{total} trades stopped out cleanly before trend follow-through; shift initial SL to >= 1.5x ATR or delay entry confirmation.",
        })
    if cats["GIVEBACK_REVERSAL"] >= max(2, int(total * 0.2)):
        recs.append({
            "priority": "MEDIUM",
            "title": "Engage Chandelier Trailing Ratchet",
            "action": f"{cats['GIVEBACK_REVERSAL']} winners gave back >4% from peak MFE; activate Trailing Stop % or Breakeven Trigger.",
        })
    if cats["OVERSIZED_DRAWDOWN"] > 0:
        recs.append({
            "priority": "HIGH",
            "title": "Cap Per-Trade Loss Variance (Half-Kelly Sizing)",
            "action": f"{cats['OVERSIZED_DRAWDOWN']} outlier losses exceeded 1.8x median trade size; enforce ATR fixed-risk caps in OrderForm.",
        })
    if not recs:
        recs.append({
            "priority": "INFO",
            "title": "Edge Healthy — Continue Closed-Loop Monitoring",
            "action": f"Win rate {win_rate}% with Profit Factor {pf} and SQN {sqn}. Keep parameters locked and monitor rolling OOS drift.",
        })

    op_cost = float(operating_cost_inr or 0.0)
    net_after_op = round(net_pnl - op_cost, 2)
    cost_drag_pct = round(((fees_total + op_cost) / max(gross_profit, 1.0)) * 100.0, 1) if gross_profit > 0 else 100.0
    if total >= 6 and (net_after_op < 0 or pf < 0.85):
        surv_state = "SURVIVAL_TRIGGERED"
        surv_reason = f"Net ROI after fees/infra cost is negative (Rs {net_after_op:,.0f}, PF {pf}); Survival Guard recommends auto-pausing live deployment until re-tuned."
    elif net_after_op > 0 and pf >= 1.2:
        surv_state = "HEALTHY_POSITIVE_EDGE"
        surv_reason = f"Net surplus Rs {net_after_op:+,.0f} after fees & operating overhead (PF {pf}, SQN {sqn})."
    else:
        surv_state = "WATCH_MARGINAL_EDGE"
        surv_reason = f"Marginal edge (PF {pf}, net Rs {net_after_op:+,.0f}); monitor across next 5 closed executions."

    classifications = [
        {"category": k.replace("_", " ").title(), "key": k, "count": v, "pct": round(v / total * 100.0, 1)}
        for k, v in cats.items()
    ]
    leak_heatmap = compute_execution_leak_heatmap(trades)

    return {
        "status": "success",
        "strategy_id": strategy_id,
        "trades_analyzed": total,
        "leak_heatmap": leak_heatmap,
        "metrics": {
            "net_pnl": round(net_pnl, 2),
            "gross_profit": round(gross_profit, 2),
            "gross_loss": round(gross_loss, 2),
            "statutory_fees_paid": round(fees_total, 2),
            "win_rate": win_rate,
            "profit_factor": pf,
            "expectancy_per_trade": expectancy,
            "sqn": sqn,
        },
        "classifications": classifications,
        "recommendations": recs,
        "survival_status": {
            "state": surv_state,
            "net_after_cost_inr": net_after_op,
            "cost_drag_pct": min(999.0, cost_drag_pct),
            "reason": surv_reason,
        },
        "summary": f"Audited {total} closed trades ({win_rate}% WR, PF {pf}, Expectancy Rs {expectancy:+,.0f}/trade). Survival verdict: {surv_state}.",
    }
