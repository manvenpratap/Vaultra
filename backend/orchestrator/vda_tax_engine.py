"""
Section 115BBH & Virtual Digital Assets (VDA / Crypto / Web3) Tax Invariant Engine.
Implements:
1. Section 115BBH flat 30% tax (+ 4% Health & Education Cess = 31.2% statutory rate) on gross VDA gains.
2. Section 115BBH(2)(b) strict loss ring-fencing invariant:
   - Zero set-off of losses against other income heads.
   - Zero set-off of losses against gains from other crypto tokens (intra-head set-off barred).
   - Zero loss carry-forward to subsequent assessment years.
3. Section 115BBH(2)(a) cost basis tracking:
   - Pure cost of acquisition allowed.
   - Disallowance of all expenditures (mining hardware depreciation, electricity, network gas fees, exchange fees).
4. Section 194S 1% TDS reconciliation from Indian and foreign exchanges (CoinDCX, WazirX, CoinSwitch, ZebPay, Binance).
5. Official ITR Schedule VDA table rows generation and CA-ready RFC-4180 CSV export.
"""

import os
import json
import logging
from typing import Dict, List, Any, Optional
from datetime import datetime

logger = logging.getLogger(__name__)

DATA_FILE_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "vda_tax_ledger.json"
)

# Statutory Income Tax Act 1961 Constants
SECTION_115BBH_TAX_RATE = 0.30       # 30% Flat Tax on VDA Gains
HEALTH_AND_EDUCATION_CESS = 0.04      # 4% Cess
EFFECTIVE_VDA_TAX_RATE = 0.312        # 30% * 1.04 = 31.2%
SECTION_194S_TDS_RATE = 0.01          # 1% TDS on VDA Consideration


class VdaTaxEngine:
    def __init__(self, data_path: str = DATA_FILE_PATH):
        self.data_path = data_path
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        """Initializes storage file with realistic default crypto/VDA transactions if missing."""
        if not os.path.exists(self.data_path):
            os.makedirs(os.path.dirname(self.data_path), exist_ok=True)
            initial_data = {
                "version": "1.0",
                "last_updated": datetime.now().isoformat(),
                "taxpayer_profile": {
                    "pan": "ABCDE1234F",
                    "assessment_year": "2026-27",
                    "financial_year": "2025-26",
                    "status": "RESIDENT_INDIVIDUAL"
                },
                "transactions": [
                    {
                        "entry_id": "VDA-TX-001",
                        "symbol": "BTC",
                        "token_name": "Bitcoin",
                        "acquisition_date": "2024-05-10",
                        "transfer_date": "2025-06-15",
                        "exchange": "CoinDCX",
                        "wallet_or_tx_ref": "CDX-ORD-9841029",
                        "quantity": 0.25,
                        "cost_of_acquisition": 1250000.0,
                        "gross_consideration": 1750000.0,
                        "gain_or_loss": 500000.0,
                        "is_profit": True,
                        "tds_194s_deducted": 17500.0,
                        "tds_form26as_ref": "26AS-Q1-CDX-17500",
                        "head_of_income": "CAPITAL_GAINS",
                        "notes": "Spot trade on CoinDCX; 1% TDS credited in Form 26AS."
                    },
                    {
                        "entry_id": "VDA-TX-002",
                        "symbol": "ETH",
                        "token_name": "Ethereum",
                        "acquisition_date": "2024-08-20",
                        "transfer_date": "2025-09-10",
                        "exchange": "WazirX",
                        "wallet_or_tx_ref": "WZX-TX-4910284",
                        "quantity": 3.5,
                        "cost_of_acquisition": 850000.0,
                        "gross_consideration": 650000.0,
                        "gain_or_loss": -200000.0,
                        "is_profit": False,
                        "tds_194s_deducted": 6500.0,
                        "tds_form26as_ref": "26AS-Q2-WZX-6500",
                        "head_of_income": "CAPITAL_GAINS",
                        "notes": "Loss trade. Per Section 115BBH(2)(b), this ₹2L loss CANNOT offset BTC gain."
                    },
                    {
                        "entry_id": "VDA-TX-003",
                        "symbol": "SOL",
                        "token_name": "Solana",
                        "acquisition_date": "2024-11-05",
                        "transfer_date": "2025-11-28",
                        "exchange": "CoinSwitch",
                        "wallet_or_tx_ref": "CSW-ORD-8812903",
                        "quantity": 40.0,
                        "cost_of_acquisition": 350000.0,
                        "gross_consideration": 520000.0,
                        "gain_or_loss": 170000.0,
                        "is_profit": True,
                        "tds_194s_deducted": 5200.0,
                        "tds_form26as_ref": "26AS-Q3-CSW-5200",
                        "head_of_income": "CAPITAL_GAINS",
                        "notes": "Profitable swing trade; subject to flat 31.2% tax."
                    },
                    {
                        "entry_id": "VDA-TX-004",
                        "symbol": "MATIC",
                        "token_name": "Polygon",
                        "acquisition_date": "2024-04-12",
                        "transfer_date": "2025-12-05",
                        "exchange": "Binance P2P",
                        "wallet_or_tx_ref": "BIN-P2P-1092841",
                        "quantity": 5000.0,
                        "cost_of_acquisition": 300000.0,
                        "gross_consideration": 220000.0,
                        "gain_or_loss": -80000.0,
                        "is_profit": False,
                        "tds_194s_deducted": 2200.0,
                        "tds_form26as_ref": "SELF-TDS-CHALLAN-280",
                        "head_of_income": "CAPITAL_GAINS",
                        "notes": "Foreign P2P sale; buyer TDS deducted or deposited via Form 26QB."
                    }
                ]
            }
            self._write_data(initial_data)

    def _read_data(self) -> Dict[str, Any]:
        try:
            with open(self.data_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading VDA tax ledger from {self.data_path}: {e}")
            return {"version": "1.0", "transactions": []}

    def _write_data(self, data: Dict[str, Any]) -> None:
        try:
            data["last_updated"] = datetime.now().isoformat()
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.error(f"Error writing VDA tax ledger to {self.data_path}: {e}")

    def get_ledger(self) -> Dict[str, Any]:
        """Returns the full VDA tax ledger."""
        return self._read_data()

    def add_transaction(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        """
        Records a new VDA transaction with automatic gain/loss and Section 194S TDS calculation.
        Enforces Section 115BBH(2)(a) validation on cost of acquisition.
        """
        data = self._read_data()
        txs = data.get("transactions", [])

        # Auto generate entry ID if not provided
        entry_id = entry.get("entry_id") or f"VDA-TX-{len(txs) + 1:03d}"

        symbol = str(entry.get("symbol", "")).strip().upper()
        if not symbol:
            raise ValueError("Token symbol is required (e.g. BTC, ETH, SOL).")

        cost = float(entry.get("cost_of_acquisition", 0.0))
        consideration = float(entry.get("gross_consideration", 0.0))
        if cost < 0 or consideration < 0:
            raise ValueError("Cost and consideration must be non-negative numbers.")

        gain_or_loss = round(consideration - cost, 2)
        is_profit = gain_or_loss > 0

        # Section 194S 1% TDS default calculation if not explicitly provided
        tds_194s = float(entry.get("tds_194s_deducted", round(consideration * SECTION_194S_TDS_RATE, 2)))

        new_entry = {
            "entry_id": entry_id,
            "symbol": symbol,
            "token_name": entry.get("token_name", symbol),
            "acquisition_date": entry.get("acquisition_date", datetime.now().strftime("%Y-%m-%d")),
            "transfer_date": entry.get("transfer_date", datetime.now().strftime("%Y-%m-%d")),
            "exchange": entry.get("exchange", "CoinDCX"),
            "wallet_or_tx_ref": entry.get("wallet_or_tx_ref", ""),
            "quantity": float(entry.get("quantity", 1.0)),
            "cost_of_acquisition": cost,
            "gross_consideration": consideration,
            "gain_or_loss": gain_or_loss,
            "is_profit": is_profit,
            "tds_194s_deducted": tds_194s,
            "tds_form26as_ref": entry.get("tds_form26as_ref", ""),
            "head_of_income": entry.get("head_of_income", "CAPITAL_GAINS"),
            "notes": entry.get("notes", "")
        }

        # Replace existing if ID matches or append
        existing_idx = next((i for i, t in enumerate(txs) if t.get("entry_id") == entry_id), None)
        if existing_idx is not None:
            txs[existing_idx] = new_entry
        else:
            txs.append(new_entry)

        data["transactions"] = txs
        self._write_data(data)
        return new_entry

    def delete_transaction(self, entry_id: str) -> bool:
        """Deletes a VDA transaction by entry ID."""
        data = self._read_data()
        txs = data.get("transactions", [])
        initial_len = len(txs)
        txs = [t for t in txs if t.get("entry_id") != entry_id]
        if len(txs) < initial_len:
            data["transactions"] = txs
            self._write_data(data)
            return True
        return False

    def evaluate_vda_tax(self) -> Dict[str, Any]:
        """
        Executes Section 115BBH & Section 194S Statutory Tax Evaluation:
        - Segregates profitable trades from loss trades (strict ring-fencing invariant).
        - Computes Section 115BBH Flat 30% tax + 4% cess on gross gains.
        - Calculates quarantined losses that receive zero tax benefit.
        - Reconciles Section 194S 1% TDS credits against gross tax liability.
        - Prepares structured rows for ITR Schedule VDA.
        """
        data = self._read_data()
        txs = data.get("transactions", [])

        total_tx_count = len(txs)
        profitable_trades_count = 0
        loss_trades_count = 0

        total_cost = 0.0
        total_consideration = 0.0
        gross_taxable_gains = 0.0
        quarantined_disallowed_losses = 0.0
        total_tds_deducted = 0.0

        token_breakdown: Dict[str, Dict[str, Any]] = {}
        exchange_breakdown: Dict[str, Dict[str, Any]] = {}
        schedule_vda_rows: List[Dict[str, Any]] = []

        for idx, t in enumerate(txs, 1):
            cost = float(t.get("cost_of_acquisition", 0.0))
            consideration = float(t.get("gross_consideration", 0.0))
            pnl = float(t.get("gain_or_loss", consideration - cost))
            tds = float(t.get("tds_194s_deducted", 0.0))
            symbol = t.get("symbol", "VDA").upper()
            exchange = t.get("exchange", "Unknown")

            total_cost += cost
            total_consideration += consideration
            total_tds_deducted += tds

            if pnl > 0:
                profitable_trades_count += 1
                gross_taxable_gains += pnl
            else:
                loss_trades_count += 1
                quarantined_disallowed_losses += abs(pnl)

            # Token Breakdown
            if symbol not in token_breakdown:
                token_breakdown[symbol] = {
                    "symbol": symbol,
                    "trade_count": 0,
                    "total_cost": 0.0,
                    "total_consideration": 0.0,
                    "taxable_gains": 0.0,
                    "disallowed_losses": 0.0,
                    "tds_deducted": 0.0
                }
            tb = token_breakdown[symbol]
            tb["trade_count"] += 1
            tb["total_cost"] += cost
            tb["total_consideration"] += consideration
            tb["tds_deducted"] += tds
            if pnl > 0:
                tb["taxable_gains"] += pnl
            else:
                tb["disallowed_losses"] += abs(pnl)

            # Exchange Breakdown
            if exchange not in exchange_breakdown:
                exchange_breakdown[exchange] = {
                    "exchange": exchange,
                    "trade_count": 0,
                    "total_volume": 0.0,
                    "tds_collected": 0.0
                }
            eb = exchange_breakdown[exchange]
            eb["trade_count"] += 1
            eb["total_volume"] += consideration
            eb["tds_collected"] += tds

            # Official ITR Schedule VDA row mapping
            schedule_vda_rows.append({
                "sl_no": idx,
                "date_of_acquisition": t.get("acquisition_date", ""),
                "date_of_transfer": t.get("transfer_date", ""),
                "head_of_income": t.get("head_of_income", "CAPITAL_GAINS"),
                "cost_of_acquisition": round(cost, 2),
                "consideration_received": round(consideration, 2),
                "income_from_transfer_of_vda": round(pnl if pnl > 0 else 0.0, 2),
                "disallowed_loss": round(abs(pnl) if pnl < 0 else 0.0, 2),
                "token_symbol": symbol,
                "exchange": exchange,
                "section_194s_tds": round(tds, 2),
                "form_26as_ref": t.get("tds_form26as_ref", "")
            })

        # Section 115BBH Statutory Tax Computation
        base_tax_30 = round(gross_taxable_gains * SECTION_115BBH_TAX_RATE, 2)
        cess_4 = round(base_tax_30 * HEALTH_AND_EDUCATION_CESS, 2)
        total_vda_tax_liability = round(base_tax_30 + cess_4, 2)

        net_economic_profit = round(gross_taxable_gains - quarantined_disallowed_losses, 2)
        net_tax_payable_after_tds = round(max(0.0, total_vda_tax_liability - total_tds_deducted), 2)
        refund_due = round(max(0.0, total_tds_deducted - total_vda_tax_liability), 2) if total_tds_deducted > total_vda_tax_liability else 0.0

        # Loss Ring-Fence Penalty: extra tax paid because loss cannot offset profit
        loss_ringfence_penalty = round(quarantined_disallowed_losses * EFFECTIVE_VDA_TAX_RATE, 2)

        # Real effective tax rate on actual economic gains
        if net_economic_profit > 0:
            effective_tax_rate_on_net_profit = round((total_vda_tax_liability / net_economic_profit) * 100.0, 2)
        else:
            effective_tax_rate_on_net_profit = 100.0 if total_vda_tax_liability > 0 else 0.0

        return {
            "summary": {
                "total_transactions": total_tx_count,
                "profitable_trades_count": profitable_trades_count,
                "loss_trades_count": loss_trades_count,
                "total_cost_of_acquisition": round(total_cost, 2),
                "total_gross_consideration": round(total_consideration, 2),
                "gross_taxable_gains": round(gross_taxable_gains, 2),
                "quarantined_disallowed_losses": round(quarantined_disallowed_losses, 2),
                "net_economic_profit": net_economic_profit,
                "section_115bbh_base_tax_30pct": base_tax_30,
                "health_and_education_cess_4pct": cess_4,
                "total_vda_tax_liability": total_vda_tax_liability,
                "effective_statutory_tax_rate_pct": round(EFFECTIVE_VDA_TAX_RATE * 100, 1),
                "total_section_194s_tds_deducted": round(total_tds_deducted, 2),
                "net_tax_payable_after_tds": net_tax_payable_after_tds,
                "refund_due": refund_due,
                "loss_ringfence_penalty_inr": loss_ringfence_penalty,
                "effective_tax_rate_on_net_profit_pct": effective_tax_rate_on_net_profit
            },
            "statutory_rules": {
                "section_115bbh": "Flat 30% tax on gains from transfer of Virtual Digital Assets (+ 4% cess = 31.2%).",
                "loss_setoff_disallowance": "Under Section 115BBH(2)(b), loss from one crypto token cannot be set off against gains from another crypto token or any other income.",
                "loss_carry_forward": "Crypto losses cannot be carried forward to subsequent assessment years.",
                "expenditure_disallowance": "Under Section 115BBH(2)(a), no deduction is permitted for mining electricity, equipment depreciation, gas fees, or transfer charges. Only acquisition cost is deductible.",
                "section_194s_tds": "1% TDS deducted at source by exchanges/buyers; creditable against Section 115BBH final liability."
            },
            "token_breakdown": list(token_breakdown.values()),
            "exchange_breakdown": list(exchange_breakdown.values()),
            "schedule_vda_rows": schedule_vda_rows,
            "raw_transactions": txs
        }

    def generate_vda_csv(self) -> str:
        """
        Generates official RFC-4180 CSV export formatted for CA audit
        and Schedule VDA ITR electronic filing reconciliation.
        """
        eval_data = self.evaluate_vda_tax()
        summary = eval_data.get("summary", {})
        vda_rows = eval_data.get("schedule_vda_rows", [])

        lines = [
            "SCHEDULE VDA & SECTION 115BBH CRYPTO TAX AUDIT REPORT",
            f"Assessment Year,2026-27",
            f"Financial Year,2025-26",
            f"Total Transactions Count,{summary.get('total_transactions', 0)}",
            f"Total Gross Consideration (INR),{summary.get('total_gross_consideration', 0.0):.2f}",
            f"Total Cost of Acquisition (INR),{summary.get('total_cost_of_acquisition', 0.0):.2f}",
            f"Gross Taxable VDA Gains (INR),{summary.get('gross_taxable_gains', 0.0):.2f}",
            f"Quarantined Disallowed Losses (INR),{summary.get('quarantined_disallowed_losses', 0.0):.2f}",
            f"Net Economic Profit (INR),{summary.get('net_economic_profit', 0.0):.2f}",
            f"Section 115BBH Base Tax @ 30% (INR),{summary.get('section_115bbh_base_tax_30pct', 0.0):.2f}",
            f"Health & Education Cess @ 4% (INR),{summary.get('health_and_education_cess_4pct', 0.0):.2f}",
            f"Total Section 115BBH Tax Liability @ 31.2% (INR),{summary.get('total_vda_tax_liability', 0.0):.2f}",
            f"Section 194S TDS Claimable (INR),{summary.get('total_section_194s_tds_deducted', 0.0):.2f}",
            f"Net Tax Payable After TDS (INR),{summary.get('net_tax_payable_after_tds', 0.0):.2f}",
            f"Effective Tax Rate on Net Economic Profit,{summary.get('effective_tax_rate_on_net_profit_pct', 0.0)}%",
            "",
            "SCHEDULE VDA ITR DISCLOSURE TABLE",
            "Sl No,Date of Acquisition,Date of Transfer,Head of Income,Token,Exchange,Cost of Acquisition (INR),Consideration Received (INR),Taxable Gain (INR),Disallowed Loss (INR),Section 194S TDS (INR),Form 26AS Ref"
        ]

        for r in vda_rows:
            lines.append(
                f"{r.get('sl_no')},{r.get('date_of_acquisition')},{r.get('date_of_transfer')},{r.get('head_of_income')},{r.get('token_symbol')},{r.get('exchange')},{float(r.get('cost_of_acquisition', 0.0)):.2f},{float(r.get('consideration_received', 0.0)):.2f},{float(r.get('income_from_transfer_of_vda', 0.0)):.2f},{float(r.get('disallowed_loss', 0.0)):.2f},{float(r.get('section_194s_tds', 0.0)):.2f},\"{r.get('form_26as_ref', '')}\""
            )

        return "\n".join(lines)


# Singleton Instance
vda_tax_engine = VdaTaxEngine()
