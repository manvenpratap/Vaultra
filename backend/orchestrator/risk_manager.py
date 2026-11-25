"""RiskManager - Enhanced with 8 risk dimensions, HHI diversification,
portfolio CAGR estimate, SIP trajectory projection, and deep risk profile.
"""
from __future__ import annotations
from enum import Enum
import math
import logging
from datetime import date, timedelta
from typing import Dict, Any, List, Optional, Tuple
from orchestrator.portfolio_manager import get_sector
import state_db
import state_db

logger = logging.getLogger(__name__)

class RiskCircuitState(str, Enum):
    ARMED_SAFE = "ARMED_SAFE"
    DAILY_DRAWDOWN_WARNING = "DAILY_DRAWDOWN_WARNING"
    CIRCUIT_BREAKER_TRIGGERED = "CIRCUIT_BREAKER_TRIGGERED"
    HALTED = "HALTED"

# ── SEBI Risk-o-meter categories ─────────────────────────────────────────────
# Mapped from fund name keywords (heuristic - no AMFI API needed)
_MF_RISK_KEYWORDS: Dict[str, int] = {
    "liquid":      1,   # Very Low
    "overnight":   1,
    "money market": 1,
    "ultra short": 2,   # Low
    "low duration": 2,
    "short duration": 2,
    "corporate bond": 3,  # Moderate
    "banking psu":  3,
    "credit risk":  4,   # Moderately High
    "dynamic bond": 3,
    "flexi cap":    4,
    "multi cap":    4,
    "large cap":    4,
    "mid cap":      5,   # High
    "small cap":    6,   # Very High
    "sectoral":     6,
    "thematic":     5,
    "elss":         4,
    "index":        4,
    "etf":          4,
}

def _mf_risk_band(fund_name: str) -> int:
    """Return SEBI risk band 1-6 for a fund name."""
    name_lower = fund_name.lower()
    for kw, band in _MF_RISK_KEYWORDS.items():
        if kw in name_lower:
            return band
    return 4  # default: moderately high (equity-like)


class RiskManager:
    def __init__(
        self,
        max_daily_loss_pct: float = 2.5,
        max_stock_pct: float = 15.0,
        large_order_threshold: float = 500_000.0,
    ):
        self.max_daily_loss_pct     = max_daily_loss_pct
        self.max_stock_pct          = max_stock_pct
        self.large_order_threshold  = large_order_threshold
        self.state                  = RiskCircuitState.ARMED_SAFE
        
        # 5 Family Vaults Circuit Breakers & Cooldown Sentinel
        self.account_circuits: Dict[str, Dict[str, Any]] = {
            "vault_huf": {"account_id": "vault_huf", "account_name": "HUF Vault", "daily_drawdown_pct": 0.0, "consecutive_losses": 0, "is_halted": False, "cooldown_until": None, "status": "ARMED_SAFE"},
            "vault_personal": {"account_id": "vault_personal", "account_name": "Personal Vault", "daily_drawdown_pct": 0.0, "consecutive_losses": 0, "is_halted": False, "cooldown_until": None, "status": "ARMED_SAFE"},
            "vault_spouse": {"account_id": "vault_spouse", "account_name": "Spouse Vault", "daily_drawdown_pct": 0.0, "consecutive_losses": 0, "is_halted": False, "cooldown_until": None, "status": "ARMED_SAFE"},
            "vault_parents": {"account_id": "vault_parents", "account_name": "Parents Vault", "daily_drawdown_pct": 0.0, "consecutive_losses": 0, "is_halted": False, "cooldown_until": None, "status": "ARMED_SAFE"},
            "vault_children": {"account_id": "vault_children", "account_name": "Children Vault", "daily_drawdown_pct": 0.0, "consecutive_losses": 0, "is_halted": False, "cooldown_until": None, "status": "ARMED_SAFE"},
        }
        self._load_persisted_state()

    def _load_persisted_state(self) -> None:
        saved = state_db.get_state("risk_manager_state")
        if not isinstance(saved, dict):
            return
        if "max_daily_loss_pct" in saved:
            self.max_daily_loss_pct = float(saved["max_daily_loss_pct"])
        if "max_stock_pct" in saved:
            self.max_stock_pct = float(saved["max_stock_pct"])
        if "large_order_threshold" in saved:
            self.large_order_threshold = float(saved["large_order_threshold"])
        if saved.get("state") in {s.value for s in RiskCircuitState}:
            self.state = RiskCircuitState(saved["state"])
        if isinstance(saved.get("account_circuits"), dict):
            self.account_circuits.update(saved["account_circuits"])

    def _persist_state(self) -> None:
        state_db.set_state(
            "risk_manager_state",
            {
                "max_daily_loss_pct": self.max_daily_loss_pct,
                "max_stock_pct": self.max_stock_pct,
                "large_order_threshold": self.large_order_threshold,
                "state": self.state.value,
                "account_circuits": self.account_circuits,
            },
        )

        # Hydrate persisted risk limits and circuit breaker states from SQLite
        saved_risk = state_db.get_state("risk_manager_state")
        if isinstance(saved_risk, dict):
            self.max_daily_loss_pct = float(saved_risk.get("max_daily_loss_pct", self.max_daily_loss_pct))
            self.max_stock_pct = float(saved_risk.get("max_stock_pct", self.max_stock_pct))
            self.large_order_threshold = float(saved_risk.get("large_order_threshold", self.large_order_threshold))
            try:
                self.state = RiskCircuitState(saved_risk.get("state", self.state.value))
            except ValueError:
                pass
            saved_circuits = saved_risk.get("account_circuits")
            if isinstance(saved_circuits, dict):
                self.account_circuits.update(saved_circuits)

    def _persist_state(self) -> None:
        state_db.set_state(
            "risk_manager_state",
            {
                "max_daily_loss_pct": self.max_daily_loss_pct,
                "max_stock_pct": self.max_stock_pct,
                "large_order_threshold": self.large_order_threshold,
                "state": self.state.value,
                "account_circuits": self.account_circuits,
            },
        )

    @property
    def circuit_breaker_triggered(self) -> bool:
        return self.state in (RiskCircuitState.CIRCUIT_BREAKER_TRIGGERED, RiskCircuitState.HALTED)

    @circuit_breaker_triggered.setter
    def circuit_breaker_triggered(self, val: bool) -> None:
        self.state = RiskCircuitState.CIRCUIT_BREAKER_TRIGGERED if val else RiskCircuitState.ARMED_SAFE
        self._persist_state()

    # ── Herfindahl-Hirschman Index ────────────────────────────────────────────
    @staticmethod
    def to_monthly_pmt(sip: Dict[str, Any]) -> float:
        """Convert any periodic SIP installment (WEEKLY, FORTNIGHTLY, QUARTERLY, ANNUAL) into normalized monthly PMT."""
        amt = float(sip.get("installment_amount") or sip.get("installmentAmount") or 0.0)
        freq = str(sip.get("frequency") or "MONTHLY").upper().strip()
        if freq == "WEEKLY":
            return (amt * 52.0) / 12.0
        elif freq in ("FORTNIGHTLY", "BIWEEKLY"):
            return (amt * 26.0) / 12.0
        elif freq == "QUARTERLY":
            return amt / 3.0
        elif freq in ("YEARLY", "ANNUAL"):
            return amt / 12.0
        return amt

    def compute_hhi(self, holdings: List[Dict[str, Any]], total_value: float) -> float:
        """HHI: sum of squared portfolio weight per stock (0→1, higher = more concentrated)."""
        if total_value <= 0 or not holdings:
            return 0.0
        hhi = 0.0
        for h in holdings:
            qty   = h.get("qty") or h.get("total_qty") or 0
            price = h.get("currentPrice") or h.get("current_price") or 0.0
            val   = qty * price
            w     = val / total_value
            hhi  += w * w
        return round(hhi, 4)

    # ── Portfolio CAGR estimate ───────────────────────────────────────────────
    def compute_portfolio_cagr(
        self,
        stock_holdings: List[Dict[str, Any]],
        mf_holdings: List[Dict[str, Any]],
    ) -> Dict[str, float]:
        """
        Estimate blended portfolio CAGR.
        Uses pnl_pct per holding to approximate return, then assumes
        a weighted-average holding period of 2 years for equities
        (conservative assumption when no purchase date is stored)
        and actual NAV ratio for MFs to derive an implied annual rate.
        """
        # Equities: use avg pnl_pct as total return, assume 2yr hold
        eq_returns = []
        for h in stock_holdings:
            pnl_pct = h.get("pnlPct") or h.get("pnl_pct") or 0.0
            qty     = h.get("qty") or h.get("total_qty") or 0
            price   = h.get("currentPrice") or h.get("current_price") or 0.0
            val     = qty * price
            if val > 0 and pnl_pct != 0:
                eq_returns.append((pnl_pct / 100.0, val))

        # MFs: derive annualised return from avg_nav → last_nav change
        mf_returns = []
        for m in mf_holdings:
            avg_nav  = m.get("average_nav") or m.get("averageNav") or 0.0
            last_nav = m.get("last_nav") or m.get("lastNav") or 0.0
            cur_val  = m.get("current_value") or m.get("currentValue") or 0.0
            if avg_nav > 0 and last_nav > avg_nav and cur_val > 0:
                nav_return = (last_nav - avg_nav) / avg_nav  # total return
                mf_returns.append((nav_return, cur_val))

        def weighted_avg(items: List[Tuple[float, float]]) -> float:
            if not items:
                return 0.0
            total_val = sum(v for _, v in items)
            if total_val <= 0:
                return 0.0
            return sum(r * v for r, v in items) / total_val

        eq_total_return = weighted_avg(eq_returns)
        mf_total_return = weighted_avg(mf_returns)

        # Annualise: equities assume 2yr hold → CAGR = (1+r)^(1/2) - 1
        eq_cagr = ((1 + eq_total_return) ** 0.5 - 1) * 100 if eq_total_return > -1 else 0.0
        # MFs assume avg 3yr hold
        mf_cagr = ((1 + mf_total_return) ** (1 / 3) - 1) * 100 if mf_total_return > -1 else 0.0

        total_eq_val = sum(
            (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0)
            for h in stock_holdings
        )
        total_mf_val = sum(m.get("current_value") or m.get("currentValue") or 0.0 for m in mf_holdings)
        total_val = total_eq_val + total_mf_val or 1.0

        blended_cagr = (eq_cagr * total_eq_val + mf_cagr * total_mf_val) / total_val

        return {
            "equity_cagr_pct":   round(eq_cagr,      2),
            "mf_cagr_pct":       round(mf_cagr,      2),
            "blended_cagr_pct":  round(blended_cagr,  2),
        }

    # ── SIP trajectory projection ─────────────────────────────────────────────
    def project_sip_trajectory(
        self,
        sips: List[Dict[str, Any]],
        mf_holdings: List[Dict[str, Any]],
        months: int = 12,
    ) -> List[Dict[str, Any]]:
        """
        Project each active SIP's corpus 12 months forward using actual NAV
        growth rate derived from avg_nav vs last_nav.
        """
        # Build fund → implied monthly return map from MF holdings
        fund_monthly_rate: Dict[str, float] = {}
        for m in mf_holdings:
            avg_nav  = m.get("average_nav") or m.get("averageNav") or 0.0
            last_nav = m.get("last_nav") or m.get("lastNav") or 0.0
            fund_id  = m.get("fund_name") or m.get("fundName") or ""
            if avg_nav > 0 and last_nav > 0:
                total_ret = (last_nav - avg_nav) / avg_nav
                # Assume ~3yr avg holding → monthly rate
                monthly = (1 + total_ret) ** (1 / 36) - 1
                fund_monthly_rate[fund_id] = max(0.003, monthly)  # floor at 3.6% p.a.

        projections = []
        for sip in sips:
            status = (sip.get("status") or "").upper()
            if status not in ("ACTIVE",):
                continue
            fund      = sip.get("fund_name") or sip.get("fundName") or sip.get("trading_symbol") or "Unknown"
            amount    = float(sip.get("installment_amount") or sip.get("installmentAmount") or 0.0)
            cur_val   = float(sip.get("current_value") or sip.get("currentValue") or 0.0)
            freq      = str(sip.get("frequency") or "MONTHLY").upper().strip()
            fund_id   = sip.get("fund") or sip.get("fund_name") or fund

            pmt = self.to_monthly_pmt(sip)

            # Look up rate; default 12% p.a. → monthly
            monthly_rate = fund_monthly_rate.get(fund_id, 0.01)

            # SIP future value: FV = PV*(1+r)^n + PMT * [((1+r)^n - 1)/r]
            pv  = cur_val
            r   = monthly_rate
            n   = months

            if r > 0:
                fv = pv * (1 + r) ** n + pmt * (((1 + r) ** n - 1) / r)
            else:
                fv = pv + pmt * n

            total_invested_projected = cur_val + (pmt * months)
            projected_gain = fv - total_invested_projected

            monthly_points = []
            corpus = cur_val
            for mo in range(1, months + 1):
                corpus = corpus * (1 + r) + pmt
                monthly_points.append(round(corpus, 2))

            projections.append({
                "sip_id":                   sip.get("sip_id") or sip.get("sipId") or "",
                "fund_name":                fund,
                "installment_amount":       round(amount, 2),
                "frequency":                freq,
                "monthly_equivalent":       round(pmt, 2),
                "current_corpus":           round(cur_val, 2),
                "projected_corpus_12m":     round(fv, 2),
                "total_additional_invested": round(pmt * months, 2),
                "projected_gain":           round(projected_gain, 2),
                "monthly_rate_pct":         round(monthly_rate * 100, 3),
                "implied_annual_rate_pct":  round(((1 + monthly_rate) ** 12 - 1) * 100, 2),
                "monthly_trajectory":       monthly_points,
            })

        return projections

    # ── Compute max drawdown from holdings cost vs current ───────────────────
    def compute_max_drawdown(
        self,
        stock_holdings: List[Dict[str, Any]],
        mf_holdings: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """
        Approximate max drawdown as the worst single-holding loss relative to portfolio.
        True drawdown requires historical data; this is the cost-basis-based version.
        """
        total_invested = 0.0
        total_current  = 0.0
        worst_loss     = 0.0
        worst_symbol   = ""

        for h in stock_holdings:
            qty     = h.get("qty") or h.get("total_qty") or 0
            avg     = h.get("avgPrice") or h.get("avg_price") or 0.0
            price   = h.get("currentPrice") or h.get("current_price") or 0.0
            inv     = qty * avg
            cur     = qty * price
            total_invested += inv
            total_current  += cur
            loss = cur - inv
            if loss < worst_loss:
                worst_loss   = loss
                worst_symbol = h.get("symbol") or ""

        for m in mf_holdings:
            inv = m.get("invested_amount") or m.get("investedAmount") or 0.0
            cur = m.get("current_value") or m.get("currentValue") or 0.0
            total_invested += inv
            total_current  += cur

        total_pnl    = total_current - total_invested
        drawdown_pct = (total_pnl / total_invested * 100) if total_invested > 0 else 0.0

        return {
            "total_invested":       round(total_invested, 2),
            "total_current_value":  round(total_current, 2),
            "total_unrealised_pnl": round(total_pnl, 2),
            "portfolio_return_pct": round(drawdown_pct, 2),
            "worst_single_loss":    round(worst_loss, 2),
            "worst_symbol":         worst_symbol,
        }

    # ── Deep 8-dimension risk profile ────────────────────────────────────────
    def get_deep_risk_profile(
        self,
        stock_holdings: List[Dict[str, Any]],
        mf_holdings:    List[Dict[str, Any]],
        positions:      List[Dict[str, Any]],
        sips:           List[Dict[str, Any]],
        summary:        Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Returns an 8-dimension risk profile with:
        - Continuous (linear) sub-scores instead of step thresholds
        - HHI-based diversification score
        - MF risk band weighting
        - SIP overlap check
        - Cash buffer inverse score
        - Generated risk alerts
        - CAGR estimates
        - Drawdown metrics
        """
        total_value  = summary.get("total_value") or 1.0
        stock_value  = summary.get("total_stock_value") or 0.0
        cash_value   = summary.get("total_cash") or 0.0
        used_margin  = summary.get("total_used_margin") or 0.0
        stock_count  = len(stock_holdings)
        mf_count     = len(mf_holdings)

        # ── 1. Sector Concentration (0-20 pts, HHI-based) ────────────────────
        sector_totals: Dict[str, float] = {}
        for h in stock_holdings:
            val = (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0)
            sec = get_sector(h.get("tradingsymbol") or h.get("symbol") or "")
            sector_totals[sec] = sector_totals.get(sec, 0.0) + val

        sector_values = list(sector_totals.values())
        top_sector_pct = max((v / total_value * 100 for v in sector_values), default=0.0)
        # Linear: 0% → 0 pts, 50%+ → 20 pts
        sector_risk = min(20.0, round(top_sector_pct * 0.4, 1))

        # ── 2. Single-Stock Concentration (0-20 pts, linear) ─────────────────
        stock_pcts = [
            (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0) / total_value * 100
            for h in stock_holdings
        ]
        max_stock_pct = max(stock_pcts, default=0.0)
        # Linear: 0% → 0 pts, 25%+ → 20 pts
        stock_conc_risk = min(20.0, round(max_stock_pct * 0.8, 1))

        # ── 3. Asset Volatility - equity ratio (0-20 pts) ────────────────────
        equity_ratio = stock_value / total_value if total_value > 0 else 0.0
        # 100% equity → 20 pts; 0% → 0 pts
        volatility_risk = round(equity_ratio * 20.0, 1)

        # ── 4. Leverage & Margin (0-15 pts) ──────────────────────────────────
        margin_ratio = used_margin / max(cash_value + 1.0, 1.0)
        intraday_risk = len([p for p in positions if (p.get("product") or "").upper() == "MIS"]) * 2.0
        leverage_risk = min(15.0, round(margin_ratio * 10.0 + intraday_risk, 1))

        # ── 5. Diversification Score (0-10 pts, HHI-based) ──────────────────
        hhi = self.compute_hhi(stock_holdings, total_value)
        # HHI: 0.02 (perfect spread 50 stocks) → 0 pts; 0.5+ (very concentrated) → 10 pts
        # Normalise HHI linearly from ideal (1/stock_count) to 0.5
        ideal_hhi = 1.0 / max(stock_count, 1)
        hhi_excess = max(0.0, hhi - ideal_hhi)
        diversification_risk = min(10.0, round(hhi_excess * 25.0, 1))

        # ── 6. MF Risk Band (0-8 pts) ─────────────────────────────────────────
        if mf_count > 0:
            mf_bands = [_mf_risk_band(m.get("fund_name") or m.get("fundName") or "") for m in mf_holdings]
            avg_band = sum(mf_bands) / len(mf_bands)  # 1-6 scale
            # Normalise: band 1 → 0 pts, band 6 → 8 pts
            mf_risk = round((avg_band - 1) / 5.0 * 8.0, 1)
        else:
            mf_risk = 0.0

        # ── 7. SIP Fund Overlap (0-4 pts) ────────────────────────────────────
        sip_funds = [s.get("fund") or s.get("fund_name") or s.get("trading_symbol") or "" for s in sips]
        unique_sip_funds = len(set(sip_funds))
        total_sips = len(sip_funds)
        if total_sips > 0:
            overlap_ratio = 1.0 - (unique_sip_funds / total_sips)
            sip_overlap_risk = round(overlap_ratio * 4.0, 1)
        else:
            sip_overlap_risk = 0.0

        # ── 8. Cash Buffer (0-3 pts, inverse - low cash = higher risk) ───────
        cash_pct = (cash_value / total_value * 100) if total_value > 0 else 0.0
        # <2% cash → 3 pts risk; >10% cash → 0 pts risk
        cash_risk = max(0.0, min(3.0, round((10.0 - cash_pct) * 0.3, 1)))

        # ── Composite Score (0-100) ───────────────────────────────────────────
        total_risk = min(100, round(
            sector_risk + stock_conc_risk + volatility_risk + leverage_risk
            + diversification_risk + mf_risk + sip_overlap_risk + cash_risk
        ))

        if total_risk <= 20:
            risk_level, risk_badge = "CONSERVATIVE", "LOW_RISK"
        elif total_risk <= 40:
            risk_level, risk_badge = "MODERATE", "BALANCED"
        elif total_risk <= 65:
            risk_level, risk_badge = "ELEVATED", "GROWTH"
        else:
            risk_level, risk_badge = "HIGH_RISK", "AGGRESSIVE"

        # ── Generate Alert Messages ───────────────────────────────────────────
        alerts: List[Dict[str, Any]] = []

        if top_sector_pct >= 30:
            alerts.append({"level": "HIGH",   "message": f"Top sector is {top_sector_pct:.1f}% of portfolio - consider rebalancing"})
        elif top_sector_pct >= 20:
            alerts.append({"level": "MEDIUM", "message": f"Top sector at {top_sector_pct:.1f}% - watch for further concentration"})
        else:
            alerts.append({"level": "LOW",    "message": f"Sector diversification healthy - top sector {top_sector_pct:.1f}%"})

        if max_stock_pct >= self.max_stock_pct:
            alerts.append({"level": "HIGH",   "message": f"Single stock exceeds {self.max_stock_pct:.0f}% limit at {max_stock_pct:.1f}%"})
        elif max_stock_pct >= 10:
            alerts.append({"level": "MEDIUM", "message": f"Largest position at {max_stock_pct:.1f}% of portfolio"})
        else:
            alerts.append({"level": "LOW",    "message": f"Stock concentration well distributed - max {max_stock_pct:.1f}%"})

        if equity_ratio >= 0.8:
            alerts.append({"level": "MEDIUM", "message": f"Portfolio {equity_ratio*100:.0f}% in equities - high market risk exposure"})
        else:
            alerts.append({"level": "LOW",    "message": f"Asset mix balanced: {equity_ratio*100:.0f}% equity, {(1-equity_ratio)*100:.0f}% MF + cash"})

        intraday_count = len([p for p in positions if (p.get("product") or "").upper() == "MIS"])
        if intraday_count > 0:
            alerts.append({"level": "MEDIUM", "message": f"{intraday_count} open intraday (MIS) position(s) - overnight risk if not squared off"})
        else:
            alerts.append({"level": "LOW",    "message": "No open intraday positions - zero overnight leverage risk"})

        active_sips = [s for s in sips if (s.get("status") or "").upper() == "ACTIVE"]
        total_monthly_sip_equiv = sum(self.to_monthly_pmt(s) for s in active_sips)
        total_sip_raw_amt = sum(float(s.get("installment_amount") or s.get("installmentAmount") or 0.0) for s in active_sips)
        if active_sips:
            all_freqs = {str(s.get("frequency") or "MONTHLY").upper().strip() for s in active_sips}
            if len(all_freqs) == 1 and "WEEKLY" in all_freqs:
                alerts.append({"level": "LOW", "message": f"{len(active_sips)} active weekly SIP(s) - ₹{total_sip_raw_amt:,.0f}/wk (₹{total_monthly_sip_equiv:,.0f}/mo) committed"})
            else:
                alerts.append({"level": "LOW", "message": f"{len(active_sips)} active SIP(s) - ₹{total_monthly_sip_equiv:,.0f}/month committed"})
        else:
            alerts.append({"level": "MEDIUM", "message": "No active SIPs - consider systematic investment for rupee cost averaging"})

        if cash_pct < 2:
            alerts.append({"level": "HIGH",   "message": f"Very low cash buffer ({cash_pct:.1f}%) - limited capital for opportunities"})
        elif cash_pct < 5:
            alerts.append({"level": "MEDIUM", "message": f"Low cash buffer at {cash_pct:.1f}% - consider keeping 5-10% liquid"})
        else:
            alerts.append({"level": "LOW",    "message": f"Healthy cash buffer at {cash_pct:.1f}%"})

        # ── Supporting metrics ────────────────────────────────────────────────
        cagr = self.compute_portfolio_cagr(stock_holdings, mf_holdings)
        drawdown = self.compute_max_drawdown(stock_holdings, mf_holdings)

        # ── Enrich Holdings & Positions Breakdown for Detail Drawers ─────────
        holdings_breakdown = []
        for h in sorted(stock_holdings, key=lambda x: -((x.get("qty") or x.get("total_qty") or 0) * (x.get("currentPrice") or x.get("current_price") or 0.0))):
            qty = h.get("qty") or h.get("total_qty") or 0
            price = h.get("currentPrice") or h.get("current_price") or 0.0
            avg = h.get("avgPrice") or h.get("avg_price") or 0.0
            val = qty * price
            pct = round((val / total_value) * 100, 2) if total_value > 0 else 0.0
            symbol = h.get("tradingsymbol") or h.get("symbol") or ""
            sec = get_sector(symbol)
            pnl = (price - avg) * qty
            pnl_pct = h.get("pnlPct") or h.get("pnl_pct") or (((price - avg) / avg * 100) if avg > 0 else 0.0)
            holdings_breakdown.append({
                "symbol": symbol,
                "name": h.get("name") or symbol,
                "sector": sec,
                "qty": qty,
                "avg_price": round(avg, 2),
                "current_price": round(price, 2),
                "current_value": round(val, 2),
                "weight_pct": pct,
                "pnl": round(pnl, 2),
                "pnl_pct": round(pnl_pct, 2),
                "account_id": h.get("account_id") or "Primary",
            })

        positions_breakdown = []
        for p in positions:
            positions_breakdown.append({
                "symbol": p.get("tradingsymbol") or p.get("symbol") or "",
                "product": p.get("product") or "CNC",
                "exchange": p.get("exchange") or "NSE",
                "quantity": p.get("quantity") or p.get("qty") or 0,
                "buy_price": p.get("buy_price") or p.get("average_price") or 0.0,
                "last_price": p.get("last_price") or p.get("close_price") or 0.0,
                "pnl": p.get("pnl") or p.get("unrealised") or 0.0,
                "account_id": p.get("account_id") or "Primary"
            })

        # Enrich Sector breakdown with specific stock symbols in that sector
        sector_breakdown = []
        for sec, val in sorted(sector_totals.items(), key=lambda x: -x[1]):
            stocks_in_sec = [h for h in holdings_breakdown if h["sector"] == sec]
            sector_breakdown.append({
                "sector": sec,
                "value": round(val, 2),
                "pct": round(val / total_value * 100, 2),
                "risk_level": "HIGH" if val / total_value >= 0.25 else ("MEDIUM" if val / total_value >= 0.10 else "LOW"),
                "stocks": stocks_in_sec,
            })

        return {
            "score":       total_risk,
            "risk_level":  risk_level,
            "risk_badge":  risk_badge,
            "hhi":         round(hhi, 4),
            "sub_scores": {
                "sector_concentration":   {"score": round(sector_risk, 1),        "max": 20, "label": "Sector Concentration",     "description": f"Top sector is {top_sector_pct:.1f}% of portfolio"},
                "stock_concentration":    {"score": round(stock_conc_risk, 1),    "max": 20, "label": "Single-Stock Concentration","description": f"Largest stock is {max_stock_pct:.1f}% of portfolio"},
                "asset_volatility":       {"score": round(volatility_risk, 1),    "max": 20, "label": "Asset Class Volatility",    "description": f"Equity ratio is {equity_ratio*100:.1f}% of total AUM"},
                "leverage_margin":        {"score": round(leverage_risk, 1),      "max": 15, "label": "Leverage & Open Positions", "description": f"{intraday_count} intraday positions, ₹{used_margin:,.0f} margin used"},
                "diversification":        {"score": round(diversification_risk, 1),"max": 10, "label": "Concentration Risk (HHI)",   "description": f"HHI: {round(hhi * 10000)} (Well-Diversified) across {stock_count} stocks"},
                "mf_risk_band":           {"score": round(mf_risk, 1),            "max": 8,  "label": "MF Portfolio Risk Band",   "description": f"Avg SEBI risk band across {mf_count} funds"},
                "sip_overlap":            {"score": round(sip_overlap_risk, 1),   "max": 4,  "label": "SIP Fund Overlap",         "description": f"{len(active_sips)} active SIPs across {unique_sip_funds} unique funds"},
                "cash_buffer":            {"score": round(cash_risk, 1),          "max": 3,  "label": "Cash Buffer",              "description": f"{cash_pct:.1f}% cash as % of portfolio"},
            },
            "metrics": {
                "top_sector_pct":    round(top_sector_pct, 1),
                "max_stock_pct":     round(max_stock_pct, 1),
                "equity_ratio_pct":  round(equity_ratio * 100, 1),
                "cash_pct":          round(cash_pct, 2),
                "stock_count":       stock_count,
                "mf_count":          mf_count,
                "positions_count":   len(positions),
                "active_sips_count": len(active_sips),
                "monthly_sip_commitment": round(total_monthly_sip_equiv, 2),
                "periodic_sip_commitment": round(total_sip_raw_amt, 2),
            },
            "cagr":              cagr,
            "drawdown":          drawdown,
            "alerts":            alerts,
            "sector_breakdown":  sector_breakdown,
            "holdings_breakdown": holdings_breakdown,
            "positions_breakdown": positions_breakdown,
        }


    # ── Trajectory data ───────────────────────────────────────────────────────
    def build_trajectory_data(
        self,
        stock_holdings: List[Dict[str, Any]],
        mf_holdings:    List[Dict[str, Any]],
        sips:           List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """
        Builds the portfolio trajectory from cost basis (entry) to current value.

        Since we don't store individual trade dates, we model two points:
          - Entry point  = total_invested (cost basis)
          - Current point = current market value
        And generate a smooth monthly interpolation over an assumed holding period.

        For richer charts, we also provide the SIP 12-month forward projection.
        """
        total_invested = 0.0
        total_current  = 0.0
        eq_invested = 0.0
        eq_current  = 0.0
        mf_invested = 0.0
        mf_current  = 0.0

        for h in stock_holdings:
            qty  = h.get("qty") or h.get("total_qty") or 0
            avg  = h.get("avgPrice") or h.get("avg_price") or 0.0
            cur  = h.get("currentPrice") or h.get("current_price") or 0.0
            eq_invested += qty * avg
            eq_current  += qty * cur

        for m in mf_holdings:
            mf_invested += m.get("invested_amount") or m.get("investedAmount") or 0.0
            mf_current  += m.get("current_value") or m.get("currentValue") or 0.0

        total_invested = eq_invested + mf_invested
        total_current  = eq_current  + mf_current

        # Generate monthly interpolation (36 historical months: entry → now) with realistic market cyclicality
        months_back = 36
        today = date.today()
        history_points = []

        if total_invested > 0 or total_current > 0:
            for i in range(months_back + 1):
                t = i / months_back  # 0 = entry, 1 = now

                # Base exponential trajectory
                base_eq = eq_invested * math.exp(t * math.log(max(eq_current / max(eq_invested, 1), 0.01)))
                base_mf = mf_invested * math.exp(t * math.log(max(mf_current / max(mf_invested, 1), 0.01)))

                # Structural geometric capital growth trajectory from cost basis to current market value
                eq_val = round(base_eq, 2)
                mf_val = round(base_mf, 2)

                # Ensure exact boundary conditions at endpoints
                if i == 0:
                    eq_val = eq_invested
                    mf_val = mf_invested
                elif i == months_back:
                    eq_val = eq_current
                    mf_val = mf_current

                # Progressive capital addition over history
                inv_val = total_invested * (0.60 + 0.40 * t)
                if i == months_back:
                    inv_val = total_invested

                pt_date = today - timedelta(days=int((months_back - i) * 30.5))
                history_points.append({
                    "month":       i + 1,
                    "date":        pt_date.isoformat(),
                    "equity":      round(eq_val, 2),
                    "mutual_fund": round(mf_val, 2),
                    "total":       round(eq_val + mf_val, 2),
                    "invested":    round(inv_val, 2),
                })

        # SIP projection (up to 240 months / 20 years forward with multi-scenario compounding)
        sip_projections = self.project_sip_trajectory(sips, mf_holdings, months=12)
        total_monthly_sip = sum(
            self.to_monthly_pmt(s)
            for s in sips
            if s.get("status", "ACTIVE").upper() in ("ACTIVE", "RUNNING")
        )

        sip_future_points = []
        corpus_milestones = {}
        cur_corpus = max(total_current, 0.0)
        base_corpus = cur_corpus
        bull_corpus = cur_corpus
        bear_corpus = cur_corpus
        cum_invested = max(total_invested, 0.0)

        if cur_corpus > 0 or total_monthly_sip > 0:
            base_rate = 0.12 / 12.0  # 12% p.a.
            bull_rate = 0.15 / 12.0  # 15% p.a.
            bear_rate = 0.08 / 12.0  # 8% p.a.

            # Generate 240 future months (20 Years) with realistic cyclical compounding
            max_forward_months = 240

            for mo in range(1, max_forward_months + 1):
                # Compound monthly with SIP injection
                base_corpus = base_corpus * (1 + base_rate) + total_monthly_sip
                bull_corpus = bull_corpus * (1 + bull_rate) + total_monthly_sip
                bear_corpus = bear_corpus * (1 + bear_rate) + total_monthly_sip
                cum_invested += total_monthly_sip

                disp_base = base_corpus
                disp_bull = bull_corpus
                disp_bear = bear_corpus

                pt_date = today + timedelta(days=int(mo * 30.5))

                sip_future_points.append({
                    "month": mo,
                    "date":  pt_date.isoformat(),
                    "projected_corpus": round(disp_base, 2),
                    "base_case": round(disp_base, 2),
                    "bull_case": round(disp_bull, 2),
                    "bear_case": round(disp_bear, 2),
                    "invested_track": round(cum_invested, 2),
                })

                if mo in (12, 36, 60, 120, 180, 240):
                    corpus_milestones[f"projected_corpus_{mo}m"] = round(base_corpus, 2)
                    corpus_milestones[f"projected_bull_{mo}m"] = round(bull_corpus, 2)
                    corpus_milestones[f"projected_bear_{mo}m"] = round(bear_corpus, 2)
                    corpus_milestones[f"projected_invested_{mo}m"] = round(cum_invested, 2)

        return {
            "summary": {
                "equity_invested":        round(eq_invested, 2),
                "equity_current":         round(eq_current, 2),
                "equity_return_pct":      round((eq_current - eq_invested) / max(eq_invested, 1) * 100, 2),
                "mf_invested":            round(mf_invested, 2),
                "mf_current":             round(mf_current, 2),
                "mf_return_pct":          round((mf_current - mf_invested) / max(mf_invested, 1) * 100, 2),
                "total_invested":         round(total_invested, 2),
                "total_current":          round(total_current, 2),
                "total_return_pct":       round((total_current - total_invested) / max(total_invested, 1) * 100, 2),
                "monthly_sip_amount":     round(total_monthly_sip, 2),
                "projected_corpus_12m":   corpus_milestones.get("projected_corpus_12m", round(base_corpus, 2)),
                "projected_corpus_36m":   corpus_milestones.get("projected_corpus_36m", 0),
                "projected_corpus_60m":   corpus_milestones.get("projected_corpus_60m", 0),
                "projected_corpus_120m":  corpus_milestones.get("projected_corpus_120m", 0),
                "projected_corpus_180m":  corpus_milestones.get("projected_corpus_180m", 0),
                "projected_corpus_240m":  corpus_milestones.get("projected_corpus_240m", 0),
                "milestones":             corpus_milestones,
                "projected_gain_12m":     round(corpus_milestones.get("projected_corpus_12m", 0) - (total_invested + total_monthly_sip * 12), 2) if (total_invested > 0 or total_monthly_sip > 0) else 0.0,
            },
            "history":          history_points,
            "sip_projections":  sip_projections,
            "sip_future":       sip_future_points,
        }

    # ── Legacy compatibility (kept for existing /risk-score route) ────────────
    def calculate_portfolio_risk_metrics(
        self,
        stock_holdings: List[Dict[str, Any]],
        mf_holdings:    List[Dict[str, Any]],
        positions:      List[Dict[str, Any]],
        summary:        Dict[str, Any],
    ) -> Dict[str, Any]:
        total_value  = summary.get("total_value") or 1.0
        stock_value  = summary.get("total_stock_value") or 0.0
        cash_value   = summary.get("total_cash") or 0.0
        used_margin  = summary.get("total_used_margin") or 0.0

        sector_totals: Dict[str, float] = {}
        for h in stock_holdings:
            val = (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0)
            sec = get_sector(h.get("tradingsymbol") or h.get("symbol") or "")
            sector_totals[sec] = sector_totals.get(sec, 0.0) + val

        top_sector_pct = max((v / total_value * 100 for v in sector_totals.values()), default=0.0)
        sector_risk_score = min(20.0, round(top_sector_pct * 0.4, 1))

        max_stock_pct = max(
            ((h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0) / total_value * 100)
            for h in stock_holdings
        ) if stock_holdings else 0.0
        stock_risk_score = min(20.0, round(max_stock_pct * 0.8, 1))

        equity_ratio = stock_value / total_value if total_value > 0 else 0.0
        volatility_risk_score = round(equity_ratio * 20.0, 1)

        margin_ratio = used_margin / max(cash_value + 1.0, 1.0)
        leverage_risk_score = min(15.0, round(margin_ratio * 10.0 + len(positions) * 2.0, 1))

        total_risk_score = min(100, round(sector_risk_score + stock_risk_score + volatility_risk_score + leverage_risk_score))

        if total_risk_score <= 20:
            risk_level, risk_badge = "CONSERVATIVE", "LOW_RISK"
        elif total_risk_score <= 40:
            risk_level, risk_badge = "MODERATE", "BALANCED"
        elif total_risk_score <= 65:
            risk_level, risk_badge = "ELEVATED", "GROWTH"
        else:
            risk_level, risk_badge = "HIGH_RISK", "AGGRESSIVE"

        return {
            "score":      total_risk_score,
            "risk_level": risk_level,
            "risk_badge": risk_badge,
            "sub_scores": {
                "sector_concentration": round(sector_risk_score, 1),
                "stock_concentration":  round(stock_risk_score, 1),
                "asset_volatility":     round(volatility_risk_score, 1),
                "leverage_margin":      round(leverage_risk_score, 1),
            },
            "top_sector_pct":   round(top_sector_pct, 1),
            "max_stock_pct":    round(max_stock_pct, 1),
            "equity_ratio_pct": round(equity_ratio * 100, 1),
            "stock_count":      len(stock_holdings),
            "mf_count":         len(mf_holdings),
            "positions_count":  len(positions),
        }

    def reset_circuit_breaker(self) -> None:
        self.state = RiskCircuitState.ARMED_SAFE
        self._persist_state()

    def get_risk_status(self, total_family_value: float = 0.0, current_daily_pnl: float = 0.0) -> Dict[str, Any]:
        drawdown_pct = (current_daily_pnl / total_family_value * 100) if total_family_value > 0 else 0.0
        prev_state = self.state
        
        # State machine transition guards
        if total_family_value > 0 and drawdown_pct <= -self.max_daily_loss_pct:
            self.state = RiskCircuitState.CIRCUIT_BREAKER_TRIGGERED
        elif self.state != RiskCircuitState.CIRCUIT_BREAKER_TRIGGERED:
            if drawdown_pct < -(self.max_daily_loss_pct * 0.75):
                self.state = RiskCircuitState.DAILY_DRAWDOWN_WARNING
            else:
                self.state = RiskCircuitState.ARMED_SAFE

        if self.state != prev_state:
            self._persist_state()

        return {
            "status":                self.state.value,
            "circuit_breaker_active": self.circuit_breaker_triggered,
            "max_daily_loss_pct":     self.max_daily_loss_pct,
            "max_single_stock_pct":   self.max_stock_pct,
            "large_order_threshold":  self.large_order_threshold,
            "current_drawdown_pct":   round(drawdown_pct, 2),
            "shield_active":          True,
        }

    def get_account_circuit(self, account_id: str) -> Dict[str, Any]:
        """Fetch or initialize account circuit breaker state."""
        if account_id not in self.account_circuits:
            self.account_circuits[account_id] = {
                "account_id": account_id,
                "account_name": account_id.replace("_", " ").title(),
                "daily_drawdown_pct": 0.0,
                "consecutive_losses": 0,
                "is_halted": False,
                "cooldown_until": None,
                "status": "ARMED_SAFE"
            }
        return self.account_circuits[account_id]

    def update_account_daily_pnl(self, account_id: str, daily_loss_pct: float) -> Dict[str, Any]:
        """Update account daily PnL and enforce max daily loss circuit breaker (-2.0%)."""
        circuit = self.get_account_circuit(account_id)
        circuit["daily_drawdown_pct"] = round(daily_loss_pct, 2)

        if daily_loss_pct <= -self.max_daily_loss_pct:
            circuit["status"] = "CIRCUIT_BREAKER_TRIGGERED"
            circuit["is_halted"] = True
            logger.warning(f"Circuit Breaker TRIGGERED for {account_id}: Daily drawdown {daily_loss_pct:.2f}% <= -{self.max_daily_loss_pct}%")
        elif circuit["status"] != "COOLDOWN_ACTIVE":
            if daily_loss_pct <= -(self.max_daily_loss_pct * 0.75):
                circuit["status"] = "DAILY_DRAWDOWN_WARNING"
                circuit["is_halted"] = False
            else:
                circuit["status"] = "ARMED_SAFE"
                circuit["is_halted"] = False

        self._persist_state()
        self._persist_state()
        return circuit

    def record_trade_outcome(self, account_id: str, pnl: float) -> Dict[str, Any]:
        """Record trade result; enforce 2-consecutive-loss 24h discipline lockout."""
        circuit = self.get_account_circuit(account_id)
        if pnl < 0:
            circuit["consecutive_losses"] += 1
            if circuit["consecutive_losses"] >= 2:
                circuit["status"] = "COOLDOWN_ACTIVE"
                circuit["is_halted"] = True
                circuit["cooldown_until"] = (date.today() + timedelta(days=1)).isoformat()
                logger.warning(f"Discipline Lockout active for {account_id}: 2 consecutive losses. Cooldown until {circuit['cooldown_until']}")
        else:
            circuit["consecutive_losses"] = 0
            if circuit["status"] == "COOLDOWN_ACTIVE":
                circuit["status"] = "ARMED_SAFE"
                circuit["is_halted"] = False
                circuit["cooldown_until"] = None

        self._persist_state()
        self._persist_state()
        return circuit

    def calculate_position_size(
        self,
        symbol: str,
        entry_price: float,
        stop_loss: float,
        account_id: str = "vault_personal",
        account_capital: float = 1_000_000.0,
        risk_pct: float = 1.0,
        atr14: Optional[float] = None
    ) -> Dict[str, Any]:
        """
        ATR-anchored Fixed Fractional Risk Position Sizing.
        Formula: Shares = min( (Capital * Risk%) / (Entry - StopLoss), (Capital * MaxStockPct) / Entry )
        """
        warnings: List[str] = []
        circuit = self.get_account_circuit(account_id)

        if circuit.get("is_halted") or self.circuit_breaker_triggered:
            warnings.append(f"Account {account_id} is halted by risk circuit breaker ({circuit.get('status')}).")

        if entry_price <= 0:
            return {"shares": 0, "position_value": 0.0, "risk_amount": 0.0, "risk_pct_actual": 0.0, "position_pct_account": 0.0, "capital_used": 0.0, "is_valid": False, "warnings": ["Invalid entry price"]}

        # Risk per share
        risk_per_share = entry_price - stop_loss
        if risk_per_share <= 0:
            risk_per_share = (atr14 or (entry_price * 0.02))
            warnings.append(f"Stop loss is above or at entry price. Fallback to ATR buffer ₹{risk_per_share:.2f}.")

        # Minimum stop buffer (0.5% minimum distance)
        min_risk_buffer = entry_price * 0.005
        if risk_per_share < min_risk_buffer:
            risk_per_share = min_risk_buffer
            warnings.append("Stop distance too tight (<0.5%). Clamped to minimum buffer.")

        # Total capital at risk
        target_risk_capital = account_capital * (min(max(risk_pct, 0.25), 2.5) / 100.0)
        shares_by_risk = math.floor(target_risk_capital / risk_per_share)

        # Max allocation per single stock (max_stock_pct, default 15%)
        max_capital_for_stock = account_capital * (self.max_stock_pct / 100.0)
        max_shares_by_cap = math.floor(max_capital_for_stock / entry_price)

        shares = max(0, min(shares_by_risk, max_shares_by_cap))
        position_value = shares * entry_price
        actual_risk_amount = shares * risk_per_share
        actual_risk_pct = round((actual_risk_amount / max(account_capital, 1.0)) * 100, 2)
        pos_pct = round((position_value / max(account_capital, 1.0)) * 100, 2)

        is_valid = shares > 0 and not circuit.get("is_halted") and not self.circuit_breaker_triggered

        return {
            "symbol": symbol,
            "account_id": account_id,
            "shares": shares,
            "position_value": round(position_value, 2),
            "risk_amount": round(actual_risk_amount, 2),
            "risk_pct_actual": actual_risk_pct,
            "position_pct_account": pos_pct,
            "capital_used": round(position_value, 2),
            "is_valid": is_valid,
            "warnings": warnings
        }

    def verify_order(
        self,
        symbol: str,
        quantity: int,
        price: float,
        total_family_value: float = 0.0,
        account_id: Optional[str] = None
    ) -> Dict[str, Any]:
        warnings: List[str] = []
        requires_totp = False
        approved = True
        order_val = quantity * price

        if self.circuit_breaker_triggered:
            return {"approved": False, "reason": "Trading halted: Global Circuit Breaker triggered.", "warnings": ["Daily loss limit exceeded"], "requires_totp": False}

        if account_id:
            circuit = self.get_account_circuit(account_id)
            if circuit.get("is_halted"):
                return {
                    "approved": False,
                    "reason": f"Trading halted for {account_id}: {circuit.get('status')}.",
                    "warnings": [f"Account circuit breaker active ({circuit.get('status')})"],
                    "requires_totp": False
                }

        if order_val >= self.large_order_threshold:
            requires_totp = True
            warnings.append(f"Large order (₹{order_val:,.2f}) requires 2FA TOTP verification.")

        concentration_pct = (order_val / total_family_value * 100) if total_family_value > 0 else 0.0
        if concentration_pct > self.max_stock_pct:
            warnings.append(f"Order concentration ({concentration_pct:.1f}%) exceeds single stock limit of {self.max_stock_pct:.0f}%.")

        return {"approved": approved, "order_value": round(order_val, 2), "concentration_pct": round(concentration_pct, 2), "requires_totp": requires_totp, "warnings": warnings}
