"""
Section 44AB F&O Statutory Turnover & Tax Audit Applicability Engine
Calculates statutory turnover for Futures & Options under ICAI Guidance Note (2022 Revised),
evaluates mandatory tax audit applicability under Section 44AB / Section 44AD,
and maintains an 8-year statutory business & capital loss carry-forward matrix.
"""

import os
import json
import logging
from datetime import datetime, date
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
FO_AUDIT_LEDGER_FILE = os.path.join(DATA_DIR, "fo_tax_audit_ledger.json")

# Statutory Thresholds under Income Tax Act, 1961
THRESHOLD_44AB_DIGITAL = 100000000.0   # ₹10 Crore limit (if digital transactions >= 95%)
THRESHOLD_44AB_NON_DIGITAL = 10000000.0 # ₹1 Crore limit (if cash transactions > 5%)
THRESHOLD_44AD_MAX_TURNOVER = 30000000.0 # ₹3 Crore limit under Budget 2023/24 for 95%+ digital
PRESUMPTIVE_PROFIT_RATE_DIGITAL = 0.06  # 6% presumptive profit under Section 44AD
BASIC_EXEMPTION_LIMIT_OLD = 250000.0    # ₹2.5 Lakh basic exemption under Old Regime
BASIC_EXEMPTION_LIMIT_NEW = 300000.0    # ₹3.0 Lakh basic exemption under New Regime

# Default Sample Loss Carry-Forward Ledger Records
DEFAULT_LOSS_LEDGER = [
    {
        "loss_id": "LOSS-AY2324-001",
        "assessment_year": "AY 2023-24",
        "financial_year": "FY 2022-23",
        "loss_type": "FO_NON_SPECULATIVE_BUSINESS",
        "description": "F&O Derivatives Trading Net Loss (Index Options & Futures)",
        "original_loss_amount": 185000.0,
        "set_off_in_prior_years": 45000.0,
        "unabsorbed_loss_balance": 140000.0,
        "expiry_assessment_year": "AY 2031-32",
        "years_remaining_to_expire": 6,
        "can_set_off_against": "Business Income (Speculative or Non-Speculative)",
        "itr_filed_on_time": True,
        "acknowledgement_no": "992182910293812",
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    },
    {
        "loss_id": "LOSS-AY2425-002",
        "assessment_year": "AY 2024-25",
        "financial_year": "FY 2023-24",
        "loss_type": "SHORT_TERM_CAPITAL_LOSS",
        "description": "Short-Term Capital Loss under Section 111A (Equity delivery trades)",
        "original_loss_amount": 75000.0,
        "set_off_in_prior_years": 0.0,
        "unabsorbed_loss_balance": 75000.0,
        "expiry_assessment_year": "AY 2032-33",
        "years_remaining_to_expire": 7,
        "can_set_off_against": "Capital Gains (STCG or LTCG)",
        "itr_filed_on_time": True,
        "acknowledgement_no": "119283910294819",
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    },
    {
        "loss_id": "LOSS-AY2223-003",
        "assessment_year": "AY 2022-23",
        "financial_year": "FY 2021-22",
        "loss_type": "INTRADAY_SPECULATIVE_LOSS",
        "description": "Intraday Equity Speculative Loss under Section 43(5)",
        "original_loss_amount": 32000.0,
        "set_off_in_prior_years": 12000.0,
        "unabsorbed_loss_balance": 20000.0,
        "expiry_assessment_year": "AY 2026-27",
        "years_remaining_to_expire": 1,
        "can_set_off_against": "Speculative Business Profits Only",
        "itr_filed_on_time": True,
        "acknowledgement_no": "882910293819201",
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    }
]

# Sample Synthetic F&O Trades for Seed / Verification
DEFAULT_FO_TRADES = [
    {
        "trade_id": "FO-TRD-01",
        "tradingsymbol": "NIFTY24DEC24500CE",
        "instrument_type": "OPTIDX",
        "segment": "NFO",
        "tx_type": "BUY",
        "quantity": 150,
        "price": 120.0,
        "trade_date": "2024-11-05",
        "sell_price": 185.0,
        "account_id": "zerodha_LV5439",
        "taxpayer_pan": "ABCDE1234F"
    },
    {
        "trade_id": "FO-TRD-02",
        "tradingsymbol": "BANKNIFTY24DECFUT",
        "instrument_type": "FUTIDX",
        "segment": "NFO",
        "tx_type": "BUY",
        "quantity": 60,
        "price": 51200.0,
        "trade_date": "2024-11-08",
        "sell_price": 50850.0,
        "account_id": "zerodha_LV5439",
        "taxpayer_pan": "ABCDE1234F"
    },
    {
        "trade_id": "FO-TRD-03",
        "tradingsymbol": "NIFTY24NOV24000PE",
        "instrument_type": "OPTIDX",
        "segment": "NFO",
        "tx_type": "SELL",
        "quantity": 225,
        "price": 85.0,
        "trade_date": "2024-11-12",
        "sell_price": 40.0,
        "account_id": "zerodha_LV5439",
        "taxpayer_pan": "ABCDE1234F"
    },
    {
        "trade_id": "FO-TRD-04",
        "tradingsymbol": "RELIANCE24DECFUT",
        "instrument_type": "FUTSTK",
        "segment": "NFO",
        "tx_type": "BUY",
        "quantity": 250,
        "price": 1280.0,
        "trade_date": "2024-11-14",
        "sell_price": 1315.0,
        "account_id": "zerodha_LV5439",
        "taxpayer_pan": "ABCDE1234F"
    }
]


class FoTaxAuditEngine:
    """
    Statutory F&O Turnover, Section 44AB Tax Audit Evaluator,
    and 8-Year Loss Carry-Forward Engine.
    """

    def __init__(self, data_file: Optional[str] = None, seed_defaults: bool = True):
        self.data_file = data_file or FO_AUDIT_LEDGER_FILE
        self.seed_defaults = seed_defaults
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        os.makedirs(os.path.dirname(self.data_file), exist_ok=True)
        if not os.path.exists(self.data_file):
            initial_data = {
                "loss_ledger": DEFAULT_LOSS_LEDGER if self.seed_defaults else [],
                "fo_trades": DEFAULT_FO_TRADES if self.seed_defaults else []
            }
            try:
                with open(self.data_file, "w", encoding="utf-8") as f:
                    json.dump(initial_data, f, indent=2)
            except Exception as e:
                logger.error(f"Failed to create FO tax audit storage: {e}")

    def _load_data(self) -> Dict[str, Any]:
        try:
            if os.path.exists(self.data_file):
                with open(self.data_file, "r", encoding="utf-8") as f:
                    return json.load(f)
        except Exception as e:
            logger.error(f"Error reading FO tax audit storage: {e}")
        return {
            "loss_ledger": DEFAULT_LOSS_LEDGER if self.seed_defaults else [],
            "fo_trades": DEFAULT_FO_TRADES if self.seed_defaults else []
        }

    def _save_data(self, data: Dict[str, Any]) -> None:
        try:
            with open(self.data_file, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.error(f"Error saving FO tax audit storage: {e}")

    def compute_fo_statutory_turnover(
        self,
        trades: Optional[List[Dict[str, Any]]] = None,
        pan: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Computes statutory turnover under the Revised ICAI Guidance Note on Tax Audit:
        - Futures: Sum of absolute differences between purchase and sale values.
        - Options: Sum of absolute profit/loss + premium received on sale of options.
        - Intraday Equity: Sum of absolute profit or loss on each trade.
        """
        active_trades: List[Dict[str, Any]]
        if trades is None:
            data = self._load_data()
            raw_trades = data.get("fo_trades")
            active_trades = list(raw_trades) if isinstance(raw_trades, list) else []
        else:
            active_trades = list(trades)

        if pan and pan != "ALL":
            active_trades = [t for t in active_trades if t.get("taxpayer_pan") == pan]

        futures_turnover = 0.0
        options_turnover = 0.0
        intraday_turnover = 0.0

        futures_pnl = 0.0
        options_pnl = 0.0
        intraday_pnl = 0.0

        trade_breakdown = []

        for t in active_trades:
            sym = str(t.get("tradingsymbol", "")).upper()
            qty = abs(float(t.get("quantity", 0)))
            b_price = float(t.get("price", 0.0))
            s_price = float(t.get("sell_price", b_price))
            seg = str(t.get("segment", "NFO")).upper()
            inst_type = str(t.get("instrument_type", ""))

            # Categorize trade
            is_futures = "FUT" in sym or "FUT" in inst_type or seg in ("NFO-FUT", "BFO-FUT")
            is_options = ("CE" in sym or "PE" in sym or "OPT" in inst_type or seg in ("NFO-OPT", "BFO-OPT")) and not is_futures
            is_intraday = seg == "EQ" and t.get("product") in ("MIS", "INTRADAY")

            diff = round((s_price - b_price) * qty, 2)
            abs_diff = abs(diff)
            turnover_contrib = 0.0

            if is_futures:
                turnover_contrib = abs_diff
                futures_turnover += turnover_contrib
                futures_pnl += diff
                trade_cat = "FUTURES"
            elif is_options:
                # ICAI 2022 revised: Absolute difference + premium received on sale
                # If transaction was a SELL leg, sale premium = s_price * qty
                sale_premium = s_price * qty if t.get("tx_type") == "SELL" else 0.0
                turnover_contrib = abs_diff + sale_premium
                options_turnover += turnover_contrib
                options_pnl += diff
                trade_cat = "OPTIONS"
            elif is_intraday:
                turnover_contrib = abs_diff
                intraday_turnover += turnover_contrib
                intraday_pnl += diff
                trade_cat = "INTRADAY_EQUITY"
            else:
                # Default F&O fallback
                turnover_contrib = abs_diff
                futures_turnover += turnover_contrib
                futures_pnl += diff
                trade_cat = "FUTURES"

            trade_breakdown.append({
                "trade_id": str(t.get("trade_id", "")),
                "tradingsymbol": sym,
                "category": trade_cat,
                "trade_date": str(t.get("trade_date", "")),
                "quantity": qty,
                "buy_price": b_price,
                "sell_price": s_price,
                "pnl": diff,
                "statutory_turnover_contribution": round(turnover_contrib, 2),
                "account_id": str(t.get("account_id", "")),
                "taxpayer_pan": str(t.get("taxpayer_pan", ""))
            })

        total_turnover = futures_turnover + options_turnover + intraday_turnover
        total_pnl = futures_pnl + options_pnl + intraday_pnl
        net_profit_margin_pct = round((total_pnl / total_turnover * 100), 2) if total_turnover > 0 else 0.0

        return {
            "total_statutory_turnover": round(total_turnover, 2),
            "futures_turnover": round(futures_turnover, 2),
            "options_turnover": round(options_turnover, 2),
            "intraday_turnover": round(intraday_turnover, 2),
            "total_net_pnl": round(total_pnl, 2),
            "futures_net_pnl": round(futures_pnl, 2),
            "options_net_pnl": round(options_pnl, 2),
            "intraday_net_pnl": round(intraday_pnl, 2),
            "net_profit_margin_pct": net_profit_margin_pct,
            "total_trades_count": len(active_trades),
            "trade_breakdown": trade_breakdown
        }

    def evaluate_tax_audit_applicability(
        self,
        turnover: float,
        net_pnl: float,
        total_taxable_income: float = 1200000.0,
        is_digital_above_95_pct: bool = True,
        is_opted_out_of_44ad_in_past_5_years: bool = False
    ) -> Dict[str, Any]:
        """
        Evaluates Section 44AB Tax Audit applicability based on:
        1. Turnover threshold (₹10 Cr for digital, ₹1 Cr for non-digital).
        2. Presumptive taxation rules under Section 44AD (turnover <= ₹3 Cr).
        3. Net profit rate vs 6% statutory presumptive threshold.
        4. Total taxable income vs basic exemption threshold.
        """
        turnover = max(0.0, float(turnover))
        net_pnl = float(net_pnl)
        total_taxable_income = float(total_taxable_income)

        effective_limit_44ab = THRESHOLD_44AB_DIGITAL if is_digital_above_95_pct else THRESHOLD_44AB_NON_DIGITAL
        presumptive_rate = PRESUMPTIVE_PROFIT_RATE_DIGITAL
        min_presumptive_profit_required = round(turnover * presumptive_rate, 2)
        basic_exemption = BASIC_EXEMPTION_LIMIT_NEW

        is_turnover_above_10cr = turnover > effective_limit_44ab
        is_turnover_within_44ad = turnover <= THRESHOLD_44AD_MAX_TURNOVER and turnover > 0
        is_profit_below_6_pct = net_pnl < min_presumptive_profit_required
        is_total_income_above_exemption = total_taxable_income > basic_exemption

        audit_mandatory = False
        audit_code = "NO_AUDIT_REQUIRED"
        audit_headline = "Tax Audit Not Required"
        applicable_section = "Section 44AA (Maintenance of Books)"
        filing_deadline = "July 31, 2025"
        reason = ""
        required_forms = ["ITR-3"]

        if is_turnover_above_10cr:
            # Case 1: Exceeds ₹10 Cr limit
            audit_mandatory = True
            audit_code = "AUDIT_MANDATORY_TURNOVER_LIMIT"
            audit_headline = "Mandatory CA Tax Audit under Section 44AB(a)"
            applicable_section = "Section 44AB(a)"
            filing_deadline = "October 31, 2025 (Tax Audit Report: Sep 30, 2025)"
            reason = f"Statutory turnover of ₹{turnover:,.2f} exceeds the ₹10 Crore threshold under Section 44AB(a)."
            required_forms = ["Form 3CA/3CB", "Form 3CD", "ITR-3"]

        elif is_turnover_within_44ad and is_profit_below_6_pct and is_total_income_above_exemption:
            # Case 2: Turnover <= 2/3 Cr, Profit < 6% or Net Loss, and Total Income > Basic Exemption
            audit_mandatory = True
            audit_code = "AUDIT_MANDATORY_LOSS_PRESUMPTIVE"
            audit_headline = "Mandatory CA Tax Audit under Section 44AB(e) read with Section 44AD(4)"
            applicable_section = "Section 44AB(e) / Section 44AD(4)"
            filing_deadline = "October 31, 2025 (Tax Audit Report: Sep 30, 2025)"
            reason = (
                f"Turnover is ₹{turnover:,.2f} (<= ₹3 Cr) but declared net profit of ₹{net_pnl:,.2f} is below 6% "
                f"(₹{min_presumptive_profit_required:,.2f}) and total income exceeds the basic exemption limit."
            )
            required_forms = ["Form 3CB", "Form 3CD", "ITR-3"]

        elif is_turnover_within_44ad and is_profit_below_6_pct and not is_total_income_above_exemption:
            # Case 3: Loss or profit < 6%, but total income <= Basic exemption
            audit_mandatory = False
            audit_code = "NO_AUDIT_TOTAL_INCOME_BELOW_EXEMPTION"
            audit_headline = "Tax Audit Exempt (Total Income Below Basic Exemption)"
            applicable_section = "Section 44AD Proviso"
            filing_deadline = "July 31, 2025"
            reason = (
                f"Even though net profit is below 6%, total taxable income of ₹{total_taxable_income:,.2f} does not exceed "
                f"the basic exemption limit of ₹{basic_exemption:,.2f}. No CA audit is required to carry forward losses."
            )
            required_forms = ["ITR-3"]

        elif is_turnover_within_44ad and not is_profit_below_6_pct:
            # Case 4: Eligible for 44AD Presumptive Taxation
            audit_mandatory = False
            audit_code = "PRESUMPTIVE_44AD_ELIGIBLE"
            audit_headline = "Eligible for Section 44AD Presumptive Taxation (No Audit)"
            applicable_section = "Section 44AD"
            filing_deadline = "July 31, 2025"
            reason = f"Net profit of ₹{net_pnl:,.2f} is >= 6% (₹{min_presumptive_profit_required:,.2f}). You can declare income under Section 44AD without audit."
            required_forms = ["ITR-4 / ITR-3"]

        elif turnover > THRESHOLD_44AD_MAX_TURNOVER and turnover <= effective_limit_44ab:
            # Case 5: Turnover between ₹3 Cr and ₹10 Cr, 100% digital
            audit_mandatory = False
            audit_code = "AUDIT_EXEMPT_DIGITAL_BETWEEN_3CR_10CR"
            audit_headline = "Tax Audit Exempt (Turnover between ₹3 Cr and ₹10 Cr)"
            applicable_section = "Section 44AB Proviso (Digital >= 95%)"
            filing_deadline = "July 31, 2025"
            reason = (
                f"Turnover of ₹{turnover:,.2f} is between ₹3 Cr and ₹10 Cr with >95% digital transactions. "
                "Section 44AB(a) limit is ₹10 Cr and Section 44AD does not apply. No CA audit required, but maintain books under Section 44AA."
            )
            required_forms = ["ITR-3"]

        else:
            audit_mandatory = False
            audit_code = "NO_AUDIT_REQUIRED"
            audit_headline = "Tax Audit Not Required"
            applicable_section = "Section 44AA"
            filing_deadline = "July 31, 2025"
            reason = "Statutory turnover and profit metrics do not trigger audit thresholds under Section 44AB."
            required_forms = ["ITR-3"]

        return {
            "status": "SUCCESS",
            "is_audit_mandatory": audit_mandatory,
            "audit_code": audit_code,
            "headline": audit_headline,
            "applicable_section": applicable_section,
            "reason": reason,
            "filing_deadline": filing_deadline,
            "tax_audit_report_due_date": "September 30, 2025" if audit_mandatory else "N/A",
            "required_forms": required_forms,
            "statutory_turnover": turnover,
            "net_pnl": net_pnl,
            "presumptive_profit_required": min_presumptive_profit_required,
            "effective_turnover_limit": effective_limit_44ab,
            "is_digital_channel": is_digital_above_95_pct,
            "total_taxable_income": total_taxable_income,
            "basic_exemption_limit": basic_exemption
        }

    def get_loss_carry_forward_ledger(
        self,
        pan: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Returns the 8-year statutory loss carry-forward and set-off matrix."""
        data = self._load_data()
        losses = data.get("loss_ledger", [])

        if pan and pan != "ALL":
            losses = [l for l in losses if l.get("taxpayer_pan") == pan]

        # Calculate remaining years to expire dynamically
        current_ay_year = datetime.now().year if datetime.now().month > 3 else datetime.now().year - 1
        
        updated_losses = []
        for l in losses:
            exp_ay = l.get("expiry_assessment_year", "AY 2031-32")
            try:
                exp_year = int(exp_ay.split("-")[0].replace("AY", "").strip())
                years_left = max(0, exp_year - current_ay_year)
            except Exception:
                years_left = 6

            updated_losses.append({
                **l,
                "years_remaining_to_expire": years_left,
                "is_expired": years_left == 0
            })

        return updated_losses

    def add_loss_ledger_entry(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        """Records a prior year carried-forward loss entry."""
        data = self._load_data()
        losses = data.get("loss_ledger", [])

        loss_id = entry.get("loss_id") or f"LOSS-{int(datetime.now().timestamp())}"
        orig_amt = float(entry.get("original_loss_amount", 0.0))
        set_off = float(entry.get("set_off_in_prior_years", 0.0))
        unabsorbed = max(0.0, orig_amt - set_off)

        new_entry = {
            "loss_id": loss_id,
            "assessment_year": str(entry.get("assessment_year", "AY 2024-25")),
            "financial_year": str(entry.get("financial_year", "FY 2023-24")),
            "loss_type": str(entry.get("loss_type", "FO_NON_SPECULATIVE_BUSINESS")),
            "description": str(entry.get("description", "")),
            "original_loss_amount": orig_amt,
            "set_off_in_prior_years": set_off,
            "unabsorbed_loss_balance": unabsorbed,
            "expiry_assessment_year": str(entry.get("expiry_assessment_year", "AY 2032-33")),
            "years_remaining_to_expire": int(entry.get("years_remaining_to_expire", 8)),
            "can_set_off_against": str(entry.get("can_set_off_against", "Business Income")),
            "itr_filed_on_time": bool(entry.get("itr_filed_on_time", True)),
            "acknowledgement_no": str(entry.get("acknowledgement_no", "")),
            "taxpayer_pan": str(entry.get("taxpayer_pan", "ABCDE1234F")),
            "taxpayer_name": str(entry.get("taxpayer_name", "Manvendra Pratap Singh"))
        }

        losses.append(new_entry)
        data["loss_ledger"] = losses
        self._save_data(data)
        return new_entry

    def delete_loss_ledger_entry(self, loss_id: str) -> bool:
        """Deletes a loss ledger record by ID."""
        data = self._load_data()
        losses = data.get("loss_ledger", [])
        init_len = len(losses)
        losses = [l for l in losses if str(l.get("loss_id")) != str(loss_id)]
        if len(losses) < init_len:
            data["loss_ledger"] = losses
            self._save_data(data)
            return True
        return False

    def generate_fo_audit_csv(
        self,
        turnover_data: Dict[str, Any],
        audit_eval: Dict[str, Any],
        losses: List[Dict[str, Any]]
    ) -> str:
        """Generates CA-ready Section 44AB Tax Audit & F&O Turnover Summary CSV."""
        import csv
        import io

        output = io.StringIO()
        writer = csv.writer(output)

        writer.writerow(["================================================================"])
        writer.writerow(["SECTION 44AB F&O STATUTORY TURNOVER & TAX AUDIT APPLICABILITY REPORT"])
        writer.writerow(["Generated via MultiTrader AI Trading Command Center"])
        writer.writerow(["================================================================"])
        writer.writerow([])

        writer.writerow(["--- EXECUTIVE SUMMARY ---"])
        writer.writerow(["Total Statutory Turnover (ICAI 2022)", f"INR {turnover_data.get('total_statutory_turnover', 0):,.2f}"])
        writer.writerow(["Futures Turnover", f"INR {turnover_data.get('futures_turnover', 0):,.2f}"])
        writer.writerow(["Options Turnover (Abs P&L + Sale Premium)", f"INR {turnover_data.get('options_turnover', 0):,.2f}"])
        writer.writerow(["Intraday Speculative Turnover", f"INR {turnover_data.get('intraday_turnover', 0):,.2f}"])
        writer.writerow(["Total Net Business P&L", f"INR {turnover_data.get('total_net_pnl', 0):,.2f}"])
        writer.writerow(["Net Profit Margin %", f"{turnover_data.get('net_profit_margin_pct', 0)}%"])
        writer.writerow(["Section 44AB Tax Audit Mandatory?", "YES" if audit_eval.get("is_audit_mandatory") else "NO"])
        writer.writerow(["Audit Verdict", audit_eval.get("headline", "")])
        writer.writerow(["Applicable Section", audit_eval.get("applicable_section", "")])
        writer.writerow(["Statutory Reason", audit_eval.get("reason", "")])
        writer.writerow(["Filing Deadline", audit_eval.get("filing_deadline", "")])
        writer.writerow([])

        writer.writerow(["--- F&O TRADES STATUTORY TURNOVER BREAKDOWN ---"])
        writer.writerow(["Trade ID", "Symbol", "Category", "Trade Date", "Qty", "Buy Price", "Sell Price", "Net P&L", "Statutory Turnover Contribution"])
        for t in turnover_data.get("trade_breakdown", []):
            writer.writerow([
                t.get("trade_id"),
                t.get("tradingsymbol"),
                t.get("category"),
                t.get("trade_date"),
                t.get("quantity"),
                t.get("buy_price"),
                t.get("sell_price"),
                t.get("pnl"),
                t.get("statutory_turnover_contribution")
            ])
        writer.writerow([])

        writer.writerow(["--- 8-YEAR STATUTORY LOSS CARRY-FORWARD LEDGER ---"])
        writer.writerow(["Loss ID", "Assessment Year", "Loss Type", "Original Loss", "Set-off Utilized", "Unabsorbed Balance", "Expiry AY", "Years Left", "Eligible Set-off Head"])
        for l in losses:
            writer.writerow([
                l.get("loss_id"),
                l.get("assessment_year"),
                l.get("loss_type"),
                l.get("original_loss_amount"),
                l.get("set_off_in_prior_years"),
                l.get("unabsorbed_loss_balance"),
                l.get("expiry_assessment_year"),
                l.get("years_remaining_to_expire"),
                l.get("can_set_off_against")
            ])

        return output.getvalue()
