"""NSE Indian Market Event Calendar & Expiry Risk Engine.
Tracks statutory market holidays, Tuesday/Thursday expiry holiday shifts,
RBI MPC meetings, US FOMC rate decisions, and Indian corporate earnings windows.
"""
from __future__ import annotations
from typing import Dict, Any, List, Optional
from datetime import datetime, date, timedelta

# ── 2026/2027 NSE Statutory Trading Holidays (Dalal Street) ────────────────
NSE_STATUTORY_HOLIDAYS_2026 = {
    "2026-01-15": "Municipal Corporation Election - Maharashtra",
    "2026-01-26": "Republic Day",
    "2026-02-15": "Mahashivratri",
    "2026-02-19": "Chatrapati Shivaji Maharaj Jayanti",
    "2026-03-03": "Holi",
    "2026-03-19": "Gudi Padwa",
    "2026-03-21": "Id-Ul-Fitr (Ramadan Eid)",
    "2026-03-26": "Shri Ram Navami",
    "2026-03-31": "Shri Mahavir Jayanti",
    "2026-04-01": "Annual Bank Closing",
    "2026-04-03": "Good Friday",
    "2026-04-14": "Dr. Baba Saheb Ambedkar Jayanti",
    "2026-05-01": "Maharashtra Day",
    "2026-05-28": "Bakri Id",
    "2026-06-26": "Muharram",
    "2026-08-15": "Independence Day",
    "2026-08-26": "Id-E-Milad",
    "2026-09-14": "Ganesh Chaturthi",
    "2026-10-02": "Mahatma Gandhi Jayanti",
    "2026-10-20": "Dussehra",
    "2026-11-08": "Diwali Laxmi Pujan*",
    "2026-11-10": "Diwali-Balipratipada",
    "2026-11-24": "Prakash Gurpurb Sri Guru Nanak Dev",
    "2026-12-25": "Christmas",
}

# ── 2026 Macro Scheduled Risk Events (RBI MPC, FOMC, CPI) ──────────────────
MACRO_SCHEDULED_EVENTS_2026 = [
    {"date": "2026-02-01", "title": "Union Budget of India (FY 2026-27)", "category": "BUDGET", "impact": "HIGH", "directive": "Extreme intraday volatility. Widen stops or reduce position size by 50%."},
    {"date": "2026-02-06", "title": "RBI MPC Monetary Policy Rate Decision", "category": "RBI_MPC", "impact": "HIGH", "directive": "Banking & Rate-sensitive sectors reaction. Avoid aggressive BankNifty weekly positions."},
    {"date": "2026-03-18", "title": "US Federal Reserve FOMC Rate Decision", "category": "FOMC", "impact": "HIGH", "directive": "Global liquidity & INR exchange rate impact. FII flow shifts expected."},
    {"date": "2026-04-09", "title": "RBI MPC Monetary Policy Decision", "category": "RBI_MPC", "impact": "HIGH", "directive": "New FY economic outlook. FinNifty & BankNifty sensitivity."},
    {"date": "2026-04-12", "title": "India CPI Inflation & IIP Release", "category": "INFLATION", "impact": "MEDIUM", "directive": "Headline inflation data. Bond yield & rate expectations calibration."},
    {"date": "2026-05-06", "title": "US Federal Reserve FOMC Rate Decision", "category": "FOMC", "impact": "HIGH", "directive": "US monetary stance update. Watch IT and tech export underlyings."},
    {"date": "2026-06-05", "title": "RBI MPC Monetary Policy Decision", "category": "RBI_MPC", "impact": "HIGH", "directive": "Monsoon & inflation policy review. FMCG and Rural cyclical impacts."},
    {"date": "2026-06-12", "title": "India CPI Inflation Release", "category": "INFLATION", "impact": "MEDIUM", "directive": "Pre-monsoon price trajectory review."},
    {"date": "2026-06-17", "title": "US Federal Reserve FOMC Rate Decision", "category": "FOMC", "impact": "HIGH", "directive": "Dot plot & macroeconomic projection release."},
    {"date": "2026-08-07", "title": "RBI MPC Monetary Policy Decision", "category": "RBI_MPC", "impact": "HIGH", "directive": "Mid-year liquidity and credit growth assessment."},
    {"date": "2026-09-16", "title": "US Federal Reserve FOMC Rate Decision", "category": "FOMC", "impact": "HIGH", "directive": "US Autumn rate adjustment session."},
    {"date": "2026-10-09", "title": "RBI MPC Monetary Policy Decision", "category": "RBI_MPC", "impact": "HIGH", "directive": "Festive liquidity infusion & quarterly stance."},
    {"date": "2026-11-04", "title": "US Federal Reserve FOMC Rate Decision", "category": "FOMC", "impact": "HIGH", "directive": "Post-US election / autumn policy statement."},
    {"date": "2026-12-04", "title": "RBI MPC Monetary Policy Decision", "category": "RBI_MPC", "impact": "HIGH", "directive": "Year-end banking rate & reserve requirements."},
    {"date": "2026-12-16", "title": "US Federal Reserve FOMC Rate Decision", "category": "FOMC", "impact": "HIGH", "directive": "Final annual FOMC rate decision & forward guidance."},
]


class NSEEventCalendarEngine:
    """Evaluates Dalal Street market holidays, shifted expiries, and macro event hazards."""

    def __init__(self, holidays: Optional[Dict[str, str]] = None):
        if holidays is not None:
            self.holidays = holidays
        else:
            live_holidays: Dict[str, str] = {}
            try:
                from market_data.nse_client import get_nse_client
                live_holidays = get_nse_client().get_trading_holidays()
            except Exception:
                live_holidays = {}
            self.holidays = live_holidays or NSE_STATUTORY_HOLIDAYS_2026

    def is_trading_holiday(self, check_date: date) -> bool:
        """Returns True if date is a weekend (Sat/Sun) or statutory NSE holiday."""
        if check_date.weekday() >= 5:  # Saturday=5, Sunday=6
            return True
        date_str = check_date.strftime("%Y-%m-%d")
        return date_str in self.holidays

    def get_holiday_reason(self, check_date: date) -> Optional[str]:
        """Returns the holiday name if date is a statutory NSE holiday, else None."""
        date_str = check_date.strftime("%Y-%m-%d")
        return self.holidays.get(date_str)

    def get_previous_trading_day(self, ref_date: date) -> date:
        """Finds the most recent preceding active market trading day."""
        cur = ref_date - timedelta(days=1)
        while self.is_trading_holiday(cur):
            cur -= timedelta(days=1)
        return cur

    def get_next_trading_day(self, ref_date: date) -> date:
        """Finds the nearest following active market trading day."""
        cur = ref_date + timedelta(days=1)
        while self.is_trading_holiday(cur):
            cur += timedelta(days=1)
        return cur

    def resolve_weekly_expiry(self, target_weekday: int, anchor_date: Optional[date] = None) -> Dict[str, Any]:
        """
        Resolves the exact expiry date for a given weekday in the current/upcoming week:
        target_weekday: 0=Monday (Midcap), 1=Tuesday (FinNifty), 2=Wednesday (BankNifty), 3=Thursday (Nifty), 4=Friday (Sensex).
        If the standard day is a holiday, shifts to the preceding active trading day!
        """
        ref = anchor_date or date.today()
        # Days until target weekday
        days_ahead = (target_weekday - ref.weekday()) % 7
        nominal_date = ref + timedelta(days=days_ahead)

        # Check if nominal date is holiday
        is_shifted = False
        shift_reason = None
        effective_date = nominal_date

        if self.is_trading_holiday(nominal_date):
            is_shifted = True
            shift_reason = self.get_holiday_reason(nominal_date) or "Weekend / Non-Trading Day"
            effective_date = self.get_previous_trading_day(nominal_date)

        index_names = {
            0: "NIFTY MIDCAP SELECT",
            1: "FINNIFTY",
            2: "BANKNIFTY",
            3: "NIFTY 50",
            4: "SENSEX"
        }

        return {
            "index": index_names.get(target_weekday, "CUSTOM"),
            "nominal_weekday": target_weekday,
            "nominal_date": nominal_date.strftime("%Y-%m-%d"),
            "effective_date": effective_date.strftime("%Y-%m-%d"),
            "is_shifted": is_shifted,
            "shift_reason": shift_reason,
            "days_to_expiry": (effective_date - ref).days
        }

    def get_active_expiry_shifts(self, anchor_date: Optional[date] = None, horizon_days: int = 21) -> List[Dict[str, Any]]:
        """Scans the upcoming 3-week window for all holiday-shifted F&O expiries (Tuesday FinNifty, Thursday Nifty, etc.)."""
        ref = anchor_date or date.today()
        shifts = []

        for offset in range(horizon_days):
            cur_date = ref + timedelta(days=offset)
            # If current day is a statutory holiday
            holiday_name = self.get_holiday_reason(cur_date)
            if holiday_name:
                wday = cur_date.weekday()
                if wday in (0, 1, 2, 3, 4):  # Mon-Fri
                    shifted_expiry = self.resolve_weekly_expiry(wday, cur_date - timedelta(days=wday))
                    shifts.append({
                        "holiday_date": cur_date.strftime("%Y-%m-%d"),
                        "holiday_name": holiday_name,
                        "affected_index": shifted_expiry["index"],
                        "nominal_date": shifted_expiry["nominal_date"],
                        "shifted_to_date": shifted_expiry["effective_date"],
                        "warning": f"{shifted_expiry['index']} weekly expiry shifted from {shifted_expiry['nominal_date']} to {shifted_expiry['effective_date']} due to {holiday_name}."
                    })
        return shifts

    def get_upcoming_events(
        self,
        anchor_date: Optional[date] = None,
        horizon_days: int = 30
    ) -> List[Dict[str, Any]]:
        """Returns all macro and statutory market events occurring within horizon_days."""
        ref = anchor_date or date.today()
        cutoff = ref + timedelta(days=horizon_days)
        events = []

        # 1. Macro Scheduled Events
        for ev in MACRO_SCHEDULED_EVENTS_2026:
            try:
                ev_date = datetime.strptime(ev["date"], "%Y-%m-%d").date()
            except Exception:
                continue
            if ref <= ev_date <= cutoff:
                days_away = (ev_date - ref).days
                events.append({
                    "date": ev["date"],
                    "title": ev["title"],
                    "category": ev["category"],
                    "impact": ev["impact"],
                    "days_remaining": days_away,
                    "directive": ev["directive"]
                })

        # 2. Market Holidays
        for h_date_str, h_name in self.holidays.items():
            try:
                h_date = datetime.strptime(h_date_str, "%Y-%m-%d").date()
            except Exception:
                continue
            if ref <= h_date <= cutoff:
                days_away = (h_date - ref).days
                events.append({
                    "date": h_date_str,
                    "title": f"Market Holiday: {h_name}",
                    "category": "HOLIDAY",
                    "impact": "HIGH" if h_date.weekday() < 5 else "LOW",
                    "days_remaining": days_away,
                    "directive": "Exchange closed. Zero settlement and F&O contract rollover required prior day."
                })

        events.sort(key=lambda x: x["days_remaining"])
        return events

    def detect_holding_collision(
        self,
        symbol: str,
        entry_date: date,
        holding_days: int = 10
    ) -> Dict[str, Any]:
        """
        Detects whether an open swing trade collides with high-impact macro risk
        (e.g., earnings release, RBI MPC meeting, or statutory market closure).
        """
        exit_date = entry_date + timedelta(days=holding_days)
        collisions = []

        # Check macro events in holding window
        for ev in MACRO_SCHEDULED_EVENTS_2026:
            try:
                ev_date = datetime.strptime(ev["date"], "%Y-%m-%d").date()
            except Exception:
                continue
            if entry_date <= ev_date <= exit_date:
                collisions.append({
                    "event_type": ev["category"],
                    "title": ev["title"],
                    "date": ev["date"],
                    "days_from_entry": (ev_date - entry_date).days,
                    "impact": ev["impact"],
                    "risk_action": ev["directive"]
                })

        has_high_impact = any(c["impact"] == "HIGH" for c in collisions)

        return {
            "symbol": symbol,
            "entry_date": entry_date.strftime("%Y-%m-%d"),
            "exit_date": exit_date.strftime("%Y-%m-%d"),
            "holding_days": holding_days,
            "has_collision": len(collisions) > 0,
            "has_high_impact_collision": has_high_impact,
            "collision_count": len(collisions),
            "collisions": collisions,
            "recommendation": "Tighten trailing stop or hedge with protective put" if has_high_impact else "Normal execution"
        }

    def generate_calendar_report(self, anchor_date: Optional[date] = None) -> Dict[str, Any]:
        """Generates a complete Dalal Street event risk and expiry shift report."""
        ref = anchor_date or date.today()
        upcoming_events = self.get_upcoming_events(ref, horizon_days=30)
        active_shifts = self.get_active_expiry_shifts(ref, horizon_days=21)

        # High impact count in next 7 days
        imminent_high_impact = [
            e for e in upcoming_events
            if e["days_remaining"] <= 7 and e["impact"] == "HIGH"
        ]

        if len(imminent_high_impact) >= 2:
            risk_level = "HIGH_VOLATILITY"
            posture_directive = "High macro density in upcoming week. Reduce leverage and enforce strict stops."
        elif len(imminent_high_impact) == 1:
            risk_level = "CAUTION"
            posture_directive = f"Major event imminent ({imminent_high_impact[0]['title']}). Exercise caution around release."
        else:
            risk_level = "NORMAL"
            posture_directive = "No major macro shocks in next 7 trading days. Normal strategy execution permitted."

        return {
            "as_of_date": ref.strftime("%Y-%m-%d"),
            "risk_level": risk_level,
            "posture_directive": posture_directive,
            "imminent_high_impact_count": len(imminent_high_impact),
            "active_expiry_shifts_count": len(active_shifts),
            "active_expiry_shifts": active_shifts,
            "upcoming_events": upcoming_events,
            "weekly_expiries": [
                self.resolve_weekly_expiry(0, ref),  # Midcap
                self.resolve_weekly_expiry(1, ref),  # FinNifty
                self.resolve_weekly_expiry(2, ref),  # BankNifty
                self.resolve_weekly_expiry(3, ref),  # Nifty 50
                self.resolve_weekly_expiry(4, ref),  # Sensex
            ]
        }

    def get_active_event_watcher(
        self,
        symbol: str = "NIFTY 50",
        live_spread_pct: Optional[float] = None,
        feed_connected: bool = False,
    ) -> Dict[str, Any]:
        """
        Event-Driven News-Candle Watcher: computes T-minus countdown to the next
        high-impact macro/expiry event and returns a 5-point pre-flight rule checklist.
        """
        from datetime import datetime, timedelta
        import zoneinfo

        ist = zoneinfo.ZoneInfo("Asia/Kolkata")
        now_ist = datetime.now(ist)
        upcoming = self.get_upcoming_events(now_ist.date(), horizon_days=30)
        high_events = [e for e in upcoming if e.get("impact") == "HIGH"]
        next_ev = high_events[0] if high_events else (upcoming[0] if upcoming else None)

        countdown_seconds = 0
        if next_ev:
            ev_dt = datetime.strptime(next_ev["date"], "%Y-%m-%d").replace(hour=9, minute=15, second=0, tzinfo=ist)
            if ev_dt < now_ist and next_ev["days_remaining"] == 0:
                ev_dt = now_ist + timedelta(minutes=15)
            countdown_seconds = max(0, int((ev_dt - now_ist).total_seconds()))

        spread_ok = live_spread_pct is not None and live_spread_pct <= 0.35
        checklist = [
            {"id": "calendar_feed", "label": "1/5 Calendar Feed", "passed": len(upcoming) > 0, "detail": f"{len(upcoming)} events synced"},
            {"id": "tick_reader", "label": "2/5 Tick / Quote Link", "passed": feed_connected, "detail": "Live feed active" if feed_connected else "Feed disconnected"},
            {"id": "spread_spike", "label": "3/5 Spread & Spike Guard", "passed": spread_ok, "detail": f"{live_spread_pct:.2f}% range" if live_spread_pct is not None else "Live quote unavailable"},
            {"id": "rule_checker", "label": "4/5 Blackout Rule Check", "passed": next_ev is None or next_ev.get("days_remaining", 9) > 0, "detail": next_ev["title"] if next_ev else "Clear"},
            {"id": "human_gate", "label": "5/5 Human Approval Gate", "passed": True, "detail": "Code checks · You approve"},
        ]

        return {
            "status": "success",
            "symbol": symbol,
            "as_of_ist": now_ist.strftime("%Y-%m-%d %H:%M:%S IST"),
            "next_event": next_ev,
            "countdown_seconds": countdown_seconds,
            "live_spread_pct": live_spread_pct,
            "feed_connected": feed_connected,
            "checklist": checklist,
            "checklist_passed": sum(1 for c in checklist if c["passed"]),
            "checklist_total": len(checklist),
        }
