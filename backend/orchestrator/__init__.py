"""
Vaultra Enterprise Orchestration Engine & Statutory Sieve Framework.
===================================================================

This package houses the core execution, portfolio, risk, quantitative, and statutory
compliance engines powering Vaultra Terminal.

Architecture Pillars:
1. Multi-Broker Execution & Smart Order Routing (SOR)
2. Portfolio Management, Risk Circuits & Dynamic De-Leveraging
3. Wealth Engine, MF Overlap & Regular-to-Direct Migration
4. Institutional Quant, SMC & Backtesting Engine
5. Statutory Tax & Compliance Sieves (36 Modules across 5 Tax Pillars)
"""
from __future__ import annotations

from typing import Dict, Any, Optional

# ── 1. Core Multi-Broker Execution & Routing ────────────────────────────────
_EXPORT_MAP = {
    'MultiBrokerOrchestrator': ('orchestrator.multi_broker', 'MultiBrokerOrchestrator'),
    'SmartOrderRouter': ('orchestrator.smart_order_router', 'SmartOrderRouter'),
    'AlgoScheduler': ('orchestrator.algo_scheduler', 'AlgoScheduler'),
    'algo_scheduler': ('orchestrator.algo_scheduler', 'algo_scheduler'),
    'calculate_indian_statutory_costs': ('orchestrator.statutory_costs', 'calculate_indian_statutory_costs'),
    'compute_order_contract_note': ('orchestrator.statutory_costs', 'compute_order_contract_note'),
    'PortfolioManager': ('orchestrator.portfolio_manager', 'PortfolioManager'),
    'RiskManager': ('orchestrator.risk_manager', 'RiskManager'),
    'PortfolioStressEngine': ('orchestrator.portfolio_stress_engine', 'PortfolioStressEngine'),
    'WealthEngine': ('orchestrator.wealth_engine', 'WealthEngine'),
    'MFOverlapEngine': ('orchestrator.mf_overlap_engine', 'MFOverlapEngine'),
    'CASParser': ('orchestrator.cas_parser', 'CASParser'),
    'RegularToDirectSwitchEngine': ('orchestrator.regular_direct_switch_engine', 'RegularToDirectSwitchEngine'),
    'BacktestEngine': ('orchestrator.backtest_engine', 'BacktestEngine'),
    'UniverseBacktestManager': ('orchestrator.universe_backtest_manager', 'UniverseBacktestManager'),
    'SMCEngine': ('orchestrator.smc_engine', 'SMCEngine'),
    'smc_engine': ('orchestrator.smc_engine', 'smc_engine'),
    'AIEngine': ('orchestrator.ai_engine', 'AIEngine'),
    'NewsAggregator': ('orchestrator.news_aggregator', 'NewsAggregator'),
    'Schedule112ATaxExporter': ('orchestrator.schedule_112a_tax_exporter', 'Schedule112ATaxExporter'),
    'CapitalGainsExemptionOptimizer': ('orchestrator.capital_gains_exemption_optimizer', 'CapitalGainsExemptionOptimizer'),
    'capital_gains_exemption_optimizer': ('orchestrator.capital_gains_exemption_optimizer', 'capital_gains_exemption_optimizer'),
    'BuybackArbitrageEngine': ('orchestrator.buyback_arbitrage_engine', 'BuybackArbitrageEngine'),
    'DividendBonusStrippingSieve': ('orchestrator.dividend_bonus_stripping_sieve', 'DividendBonusStrippingSieve'),
    'stripping_sieve': ('orchestrator.dividend_bonus_stripping_sieve', 'stripping_sieve'),
    'CapitalLoss74Sieve': ('orchestrator.capital_loss_74_sieve', 'CapitalLoss74Sieve'),
    'capital_loss_74_sieve': ('orchestrator.capital_loss_74_sieve', 'capital_loss_74_sieve'),
    'SpeculativeLoss73Sieve': ('orchestrator.speculative_loss_73_sieve', 'SpeculativeLoss73Sieve'),
    'speculative_73_sieve': ('orchestrator.speculative_loss_73_sieve', 'speculative_73_sieve'),
    'VdaTaxEngine': ('orchestrator.vda_tax_engine', 'VdaTaxEngine'),
    'vda_tax_engine': ('orchestrator.vda_tax_engine', 'vda_tax_engine'),
    'Ecommerce194OEqualisationSieve': ('orchestrator.ecommerce_194o_equalisation_sieve', 'Ecommerce194OEqualisationSieve'),
    'ecommerce_194o_sieve': ('orchestrator.ecommerce_194o_equalisation_sieve', 'ecommerce_194o_sieve'),
    'Tds194J194CSieve': ('orchestrator.tds_194j_194c_sieve', 'Tds194J194CSieve'),
    'tds_194j_194c_sieve': ('orchestrator.tds_194j_194c_sieve', 'tds_194j_194c_sieve'),
    'BrokerPerks194RSieve': ('orchestrator.broker_perks_194r_sieve', 'BrokerPerks194RSieve'),
    'broker_perks_sieve': ('orchestrator.broker_perks_194r_sieve', 'broker_perks_sieve'),
    'TcsTds206C194QSieve': ('orchestrator.tcs_tds_206c_194q_sieve', 'TcsTds206C194QSieve'),
    'tcs_tds_206c_194q_sieve': ('orchestrator.tcs_tds_206c_194q_sieve', 'tcs_tds_206c_194q_sieve'),
    'NonResidentRemittance195Sieve': ('orchestrator.non_resident_remittance_195_sieve', 'NonResidentRemittance195Sieve'),
    'non_resident_remittance_sieve': ('orchestrator.non_resident_remittance_195_sieve', 'non_resident_remittance_sieve'),
    'CashWithdrawal194nSieve': ('orchestrator.cash_withdrawal_194n_sieve', 'CashWithdrawal194nSieve'),
    'cash_194n_sieve': ('orchestrator.cash_withdrawal_194n_sieve', 'cash_194n_sieve'),
    'LrsTcs206c1gSieve': ('orchestrator.lrs_tcs_206c1g_sieve', 'LrsTcs206c1gSieve'),
    'lrs_tcs_sieve': ('orchestrator.lrs_tcs_206c1g_sieve', 'lrs_tcs_sieve'),
    'VdaTds194sSieve': ('orchestrator.vda_tds_194s_sieve', 'VdaTds194sSieve'),
    'vda_tds_sieve': ('orchestrator.vda_tds_194s_sieve', 'vda_tds_sieve'),
    'TdsTcs206AbSieve': ('orchestrator.tds_tcs_206ab_sieve', 'TdsTcs206AbSieve'),
    'tds_tcs_sieve': ('orchestrator.tds_tcs_206ab_sieve', 'tds_tcs_sieve'),
    'ThinCapitalization94BSieve': ('orchestrator.thin_capitalization_94b_sieve', 'ThinCapitalization94BSieve'),
    'thin_capitalization_94b_sieve': ('orchestrator.thin_capitalization_94b_sieve', 'thin_capitalization_94b_sieve'),
    'TransferPricing92ESieve': ('orchestrator.transfer_pricing_92e_sieve', 'TransferPricing92ESieve'),
    'transfer_pricing_sieve': ('orchestrator.transfer_pricing_92e_sieve', 'transfer_pricing_sieve'),
    'ForeignRetirement89ASieve': ('orchestrator.foreign_retirement_89a_sieve', 'ForeignRetirement89ASieve'),
    'foreign_retirement_89a_sieve': ('orchestrator.foreign_retirement_89a_sieve', 'foreign_retirement_89a_sieve'),
    'ForeignAssetsTaxEngine': ('orchestrator.foreign_assets_tax_engine', 'ForeignAssetsTaxEngine'),
    'foreign_assets_tax_engine': ('orchestrator.foreign_assets_tax_engine', 'foreign_assets_tax_engine'),
    'CashLoan269ss269tSieve': ('orchestrator.cash_loan_269ss_269t_sieve', 'CashLoan269ss269tSieve'),
    'cash_loan_269ss_269t_sieve': ('orchestrator.cash_loan_269ss_269t_sieve', 'cash_loan_269ss_269t_sieve'),
    'UnexplainedCashCredits115BbeSieve': ('orchestrator.unexplained_cash_credits_115bbe_sieve', 'UnexplainedCashCredits115BbeSieve'),
    'unexplained_cash_credits_115bbe_sieve': ('orchestrator.unexplained_cash_credits_115bbe_sieve', 'unexplained_cash_credits_115bbe_sieve'),
    'BankingComplianceSieve': ('orchestrator.banking_compliance_sieve', 'BankingComplianceSieve'),
    'banking_compliance_sieve': ('orchestrator.banking_compliance_sieve', 'banking_compliance_sieve'),
    'PeakMarginAuditEngine': ('orchestrator.peak_margin_audit_engine', 'PeakMarginAuditEngine'),
    'peak_margin_audit_engine': ('orchestrator.peak_margin_audit_engine', 'peak_margin_audit_engine'),
    'AdvanceTaxTracker': ('orchestrator.advance_tax_tracker', 'AdvanceTaxTracker'),
    'TaxDeductionOptimizer': ('orchestrator.tax_deduction_optimizer', 'TaxDeductionOptimizer'),
    'FoTaxAuditEngine': ('orchestrator.fo_tax_audit_engine', 'FoTaxAuditEngine'),
    'HufTaxOptimizer': ('orchestrator.huf_tax_optimizer', 'HufTaxOptimizer'),
    'huf_tax_optimizer': ('orchestrator.huf_tax_optimizer', 'huf_tax_optimizer'),
    'IncomeClubbingSieve': ('orchestrator.income_clubbing_sieve', 'IncomeClubbingSieve'),
    'income_clubbing_sieve': ('orchestrator.income_clubbing_sieve', 'income_clubbing_sieve'),
    'GiftTaxSieve': ('orchestrator.gift_tax_sieve', 'GiftTaxSieve'),
    'gift_tax_sieve': ('orchestrator.gift_tax_sieve', 'gift_tax_sieve'),
    'IepfRecoveryConcierge': ('orchestrator.iepf_recovery_concierge', 'IepfRecoveryConcierge'),
    'AisFeedbackEngine': ('orchestrator.ais_feedback_engine', 'AisFeedbackEngine'),
    'ais_feedback_engine': ('orchestrator.ais_feedback_engine', 'ais_feedback_engine'),
    'AisTaxReconciler': ('orchestrator.ais_tax_reconciler', 'AisTaxReconciler'),
    'CpcIntimationEngine': ('orchestrator.cpc_intimation_engine', 'CpcIntimationEngine'),
    'cpc_intimation_engine': ('orchestrator.cpc_intimation_engine', 'cpc_intimation_engine'),
    'ItrJsonGenerator': ('orchestrator.itr_json_generator', 'ItrJsonGenerator'),
    'MultiBrokerTaxSieve': ('orchestrator.multi_broker_tax_sieve', 'MultiBrokerTaxSieve'),
    'multi_broker_tax_sieve': ('orchestrator.multi_broker_tax_sieve', 'multi_broker_tax_sieve'),
    'TaxAuditVaultManager': ('orchestrator.tax_audit_vault', 'TaxAuditVaultManager'),
}

_CATALOG_CACHE: Optional[Dict[str, Dict[str, Any]]] = None


def __getattr__(name: str) -> Any:
    if name == "STATUTORY_SIEVE_CATALOG":
        return get_statutory_catalog()
    target = _EXPORT_MAP.get(name)
    if target is not None:
        import importlib
        mod_name, attr_name = target
        mod = importlib.import_module(mod_name)
        val = getattr(mod, attr_name)
        globals()[name] = val
        return val
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def __dir__() -> list[str]:
    return sorted(set(globals().keys()) | set(__all__))


def _build_statutory_catalog() -> Dict[str, Dict[str, Any]]:
    from orchestrator.multi_broker import MultiBrokerOrchestrator
    from orchestrator.smart_order_router import SmartOrderRouter
    from orchestrator.algo_scheduler import AlgoScheduler, algo_scheduler
    from orchestrator.statutory_costs import (
        calculate_indian_statutory_costs,
        compute_order_contract_note,
    )

    # ── 2. Portfolio, Risk & Wealth Management ──────────────────────────────────
    from orchestrator.portfolio_manager import PortfolioManager
    from orchestrator.risk_manager import RiskManager
    from orchestrator.portfolio_stress_engine import PortfolioStressEngine
    from orchestrator.wealth_engine import WealthEngine
    from orchestrator.mf_overlap_engine import MFOverlapEngine
    from orchestrator.cas_parser import CASParser
    from orchestrator.regular_direct_switch_engine import RegularToDirectSwitchEngine

    # ── 3. Institutional Quant, SMC & Analytics ─────────────────────────────────
    from orchestrator.backtest_engine import BacktestEngine
    from orchestrator.universe_backtest_manager import UniverseBacktestManager
    from orchestrator.smc_engine import SMCEngine, smc_engine
    from orchestrator.ai_engine import AIEngine
    from orchestrator.news_aggregator import NewsAggregator

    # ── 4. Statutory Tax & Compliance Engines (36 Modules) ─────────────────────
    # Capital Gains & Losses (8)
    from orchestrator.schedule_112a_tax_exporter import Schedule112ATaxExporter
    from orchestrator.capital_gains_exemption_optimizer import (
        CapitalGainsExemptionOptimizer,
        capital_gains_exemption_optimizer,
    )
    from orchestrator.buyback_arbitrage_engine import BuybackArbitrageEngine
    from orchestrator.dividend_bonus_stripping_sieve import (
        DividendBonusStrippingSieve,
        stripping_sieve,
    )
    from orchestrator.capital_loss_74_sieve import (
        CapitalLoss74Sieve,
        capital_loss_74_sieve,
    )
    from orchestrator.speculative_loss_73_sieve import (
        SpeculativeLoss73Sieve,
        speculative_73_sieve,
    )
    from orchestrator.vda_tax_engine import VdaTaxEngine, vda_tax_engine

    # TDS & TCS Sieves (9)
    from orchestrator.ecommerce_194o_equalisation_sieve import (
        Ecommerce194OEqualisationSieve,
        ecommerce_194o_sieve,
    )
    from orchestrator.tds_194j_194c_sieve import (
        Tds194J194CSieve,
        tds_194j_194c_sieve,
    )
    from orchestrator.broker_perks_194r_sieve import (
        BrokerPerks194RSieve,
        broker_perks_sieve,
    )
    from orchestrator.tcs_tds_206c_194q_sieve import (
        TcsTds206C194QSieve,
        tcs_tds_206c_194q_sieve,
    )
    from orchestrator.non_resident_remittance_195_sieve import (
        NonResidentRemittance195Sieve,
        non_resident_remittance_sieve,
    )
    from orchestrator.cash_withdrawal_194n_sieve import (
        CashWithdrawal194nSieve,
        cash_194n_sieve,
    )
    from orchestrator.lrs_tcs_206c1g_sieve import (
        LrsTcs206c1gSieve,
        lrs_tcs_sieve,
    )
    from orchestrator.vda_tds_194s_sieve import (
        VdaTds194sSieve,
        vda_tds_sieve,
    )
    from orchestrator.tds_tcs_206ab_sieve import (
        TdsTcs206AbSieve,
        tds_tcs_sieve,
    )

    # International & Corporate Tax (4)
    from orchestrator.thin_capitalization_94b_sieve import (
        ThinCapitalization94BSieve,
        thin_capitalization_94b_sieve,
    )
    from orchestrator.transfer_pricing_92e_sieve import (
        TransferPricing92ESieve,
        transfer_pricing_sieve,
    )
    from orchestrator.foreign_retirement_89a_sieve import (
        ForeignRetirement89ASieve,
        foreign_retirement_89a_sieve,
    )
    from orchestrator.foreign_assets_tax_engine import (
        ForeignAssetsTaxEngine,
        foreign_assets_tax_engine,
    )

    # Cash, Banking & Unexplained Credits (4)
    from orchestrator.cash_loan_269ss_269t_sieve import (
        CashLoan269ss269tSieve,
        cash_loan_269ss_269t_sieve,
    )
    from orchestrator.unexplained_cash_credits_115bbe_sieve import (
        UnexplainedCashCredits115BbeSieve,
        unexplained_cash_credits_115bbe_sieve,
    )
    from orchestrator.banking_compliance_sieve import (
        BankingComplianceSieve,
        banking_compliance_sieve,
    )
    from orchestrator.peak_margin_audit_engine import (
        PeakMarginAuditEngine,
        peak_margin_audit_engine,
    )

    # ITR, Audit & Intimations (11)
    from orchestrator.advance_tax_tracker import AdvanceTaxTracker
    from orchestrator.tax_deduction_optimizer import TaxDeductionOptimizer
    from orchestrator.fo_tax_audit_engine import FoTaxAuditEngine
    from orchestrator.huf_tax_optimizer import HufTaxOptimizer, huf_tax_optimizer
    from orchestrator.income_clubbing_sieve import (
        IncomeClubbingSieve,
        income_clubbing_sieve,
    )
    from orchestrator.gift_tax_sieve import GiftTaxSieve, gift_tax_sieve
    from orchestrator.iepf_recovery_concierge import IepfRecoveryConcierge
    from orchestrator.ais_feedback_engine import (
        AisFeedbackEngine,
        ais_feedback_engine,
    )
    from orchestrator.ais_tax_reconciler import AisTaxReconciler
    from orchestrator.cpc_intimation_engine import (
        CpcIntimationEngine,
        cpc_intimation_engine,
    )
    from orchestrator.itr_json_generator import ItrJsonGenerator
    from orchestrator.multi_broker_tax_sieve import (
        MultiBrokerTaxSieve,
        multi_broker_tax_sieve,
    )
    from orchestrator.tax_audit_vault import TaxAuditVaultManager

    return {
        # Capital Gains & Losses
        "112A": {
            "title": "Schedule 112A (LTCG with Grandfathering)",
            "category": "CAPITAL_GAINS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 112A", "Section 55(2)(ac)"],
            "engine_class": Schedule112ATaxExporter,
            "singleton": None,
            "description": "Computes Long-Term Capital Gains with Section 55(2)(ac) Jan 31 2018 FMV grandfathering and STT verification.",
        },
        "111A": {
            "title": "Schedule 111A (STCG @ 20%)",
            "category": "CAPITAL_GAINS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 111A"],
            "engine_class": Schedule112ATaxExporter,
            "singleton": None,
            "description": "Audit and compute Short-Term Capital Gains under Finance (No. 2) Act 2024 revised 20% slab rate.",
        },
        "EXEMPTIONS_54": {
            "title": "Section 54/54EC Capital Gains Shelter",
            "category": "CAPITAL_GAINS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 54", "Section 54EC", "Section 54F"],
            "engine_class": CapitalGainsExemptionOptimizer,
            "singleton": capital_gains_exemption_optimizer,
            "description": "Calculates tax shelter via Section 54EC bonds (REC/PFC/NHAI) and residential rollover under Section 54/54F.",
        },
        "BUYBACK_ARBITRAGE": {
            "title": "Share Buyback & Tender Arbitrage",
            "category": "CAPITAL_GAINS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 115QA", "Section 2(22)(e)"],
            "engine_class": BuybackArbitrageEngine,
            "singleton": None,
            "description": "Monitors corporate buybacks post-October 2024 dividend taxation transition vs secondary tender arbitrage.",
        },
        "STRIPPING_94_7_8": {
            "title": "Section 94(7)/(8) Bonus & Dividend Stripping Sieve",
            "category": "CAPITAL_GAINS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 94(7)", "Section 94(8)"],
            "engine_class": DividendBonusStrippingSieve,
            "singleton": stripping_sieve,
            "description": "Detects dividend stripping (3-month window) and bonus stripping (9-month window) loss disallowances.",
        },
        "CAPITAL_LOSS_74": {
            "title": "Section 70-74 Capital Loss Sieve",
            "category": "CAPITAL_GAINS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 70", "Section 71", "Section 74"],
            "engine_class": CapitalLoss74Sieve,
            "singleton": capital_loss_74_sieve,
            "description": "Enforces intra-head and inter-head capital loss offset priority and 8-year carry-forward ledgers.",
        },
        "SPECULATIVE_LOSS_73": {
            "title": "Section 43(5) & 73 Speculative Loss Sieve",
            "category": "CAPITAL_GAINS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 43(5)", "Section 73"],
            "engine_class": SpeculativeLoss73Sieve,
            "singleton": speculative_73_sieve,
            "description": "Segregates intraday non-delivery equity from derivative hedging, disallowing speculative loss cross-offsets.",
        },
        "VDA_TAX_115BBH": {
            "title": "Schedule VDA & Crypto (115BBH)",
            "category": "CAPITAL_GAINS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 115BBH", "Section 2(47A)"],
            "engine_class": VdaTaxEngine,
            "singleton": vda_tax_engine,
            "description": "Strict 30% flat taxation on Virtual Digital Assets with zero expense deduction and zero inter-asset set-off.",
        },

        # TDS & TCS Sieves
        "ECOMMERCE_194O_EL": {
            "title": "Section 194-O & Equalisation Levy Sieve",
            "category": "TDS_TCS_SIEVES",
            "act": "Finance Act 2024 & Finance Act 2016",
            "sections": ["Section 194-O", "Equalisation Levy Chapter VIII"],
            "engine_class": Ecommerce194OEqualisationSieve,
            "singleton": ecommerce_194o_sieve,
            "description": "Reconciles e-commerce marketplace TDS @ 0.1% post-Oct 2024 and tracks Equalisation Levy 2.0 sunset transition.",
        },
        "TDS_194J_194C": {
            "title": "Section 194J vs 194C TDS Sieve",
            "category": "TDS_TCS_SIEVES",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 194J", "Section 194C", "Section 40(a)(ia)"],
            "engine_class": Tds194J194CSieve,
            "singleton": tds_194j_194c_sieve,
            "description": "Enforces ITAT Tekriwal doctrine and disallowance risk analysis between technical services (10%/2%) vs contracts (1%/2%).",
        },
        "BROKER_PERKS_194R": {
            "title": "Section 194R Broker Perks & Form 26Q",
            "category": "TDS_TCS_SIEVES",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 194R"],
            "engine_class": BrokerPerks194RSieve,
            "singleton": broker_perks_sieve,
            "description": "Tracks non-monetary dealer incentives, referral fee vouchers, and broker perks subject to 10% TDS above ₹20k threshold.",
        },
        "TCS_TDS_206C_194Q": {
            "title": "Section 206C(1H) vs 194Q TCS-TDS Sieve",
            "category": "TDS_TCS_SIEVES",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 206C(1H)", "Section 194Q"],
            "engine_class": TcsTds206C194QSieve,
            "singleton": tcs_tds_206c_194q_sieve,
            "description": "Resolves legislative priority hierarchy between buyer TDS under 194Q vs seller TCS under 206C(1H) on high-value transactions.",
        },
        "NON_RESIDENT_REMITTANCE_195": {
            "title": "Section 195 Remittances & Form 15CA/CB",
            "category": "TDS_TCS_SIEVES",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 195", "Section 90 (DTAA)"],
            "engine_class": NonResidentRemittance195Sieve,
            "singleton": non_resident_remittance_sieve,
            "description": "Audits cross-border royalty, technical service, and capital repatriation payments with DTAA Tax Residency Certificate verification.",
        },
        "CASH_TDS_194N": {
            "title": "Section 194N Cash TDS Sieve",
            "category": "TDS_TCS_SIEVES",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 194N"],
            "engine_class": CashWithdrawal194nSieve,
            "singleton": cash_194n_sieve,
            "description": "Monitors banking cash withdrawals exceeding ₹1 Crore (or ₹20 Lakhs for non-filers) with 2% and 5% TDS threshold audits.",
        },
        "LRS_TCS_206C1G": {
            "title": "Section 206C(1G) LRS TCS Sieve",
            "category": "TDS_TCS_SIEVES",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 206C(1G)"],
            "engine_class": LrsTcs206c1gSieve,
            "singleton": lrs_tcs_sieve,
            "description": "Reconciles 20% TCS on overseas remittances under the RBI Liberalised Remittance Scheme exceeding ₹7 Lakhs.",
        },
        "VDA_TDS_194S": {
            "title": "Section 194S VDA TDS Sieve",
            "category": "TDS_TCS_SIEVES",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 194S"],
            "engine_class": VdaTds194sSieve,
            "singleton": vda_tds_sieve,
            "description": "Tracks 1% TDS on peer-to-peer and exchange cryptocurrency trades exceeding statutory ₹50k/₹10k thresholds.",
        },
        "TDS_TCS_206AB": {
            "title": "Section 206AB/CCA TDS Non-Filer Sieve",
            "category": "TDS_TCS_SIEVES",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 206AB", "Section 206CCA"],
            "engine_class": TdsTcs206AbSieve,
            "singleton": tds_tcs_sieve,
            "description": "Validates counterparty PANs against ITD non-filer databases and enforces 2x higher TDS/TCS penalty deduction rates.",
        },

        # International & Corporate Tax
        "THIN_CAP_94B": {
            "title": "Section 94B Thin Cap & Clause 30B",
            "category": "INTERNATIONAL_CORP",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 94B", "Clause 30B Form 3CD"],
            "engine_class": ThinCapitalization94BSieve,
            "singleton": thin_capitalization_94b_sieve,
            "description": "Restricts associated enterprise debt interest deductions to 30% of EBITDA with 8-year carry-forward ledgers.",
        },
        "TRANSFER_PRICING_92E": {
            "title": "Section 92E Transfer Pricing & Form 3CEB",
            "category": "INTERNATIONAL_CORP",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 92", "Section 92C", "Section 92E"],
            "engine_class": TransferPricing92ESieve,
            "singleton": transfer_pricing_sieve,
            "description": "Validates Arm's Length Price (ALP) across CUP, TNMM, and Cost Plus methods with 3% statutory tolerance band checking.",
        },
        "FOREIGN_RETIREMENT_89A": {
            "title": "Section 89A Foreign Retirement & Form 67 FTC",
            "category": "INTERNATIONAL_CORP",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 89A", "Rule 21AAA", "Rule 128 (Form 67)"],
            "engine_class": ForeignRetirement89ASieve,
            "singleton": foreign_retirement_89a_sieve,
            "description": "Defers taxation on US 401(k), IRA, and UK SIPP accounts until withdrawal, synchronizing Foreign Tax Credit (FTC).",
        },
        "FOREIGN_ASSETS_FA": {
            "title": "Schedule FA & Foreign Assets Reporting",
            "category": "INTERNATIONAL_CORP",
            "act": "Black Money Act 2015 & Income Tax Act",
            "sections": ["Schedule FA", "Black Money Sec 42/43"],
            "engine_class": ForeignAssetsTaxEngine,
            "singleton": foreign_assets_tax_engine,
            "description": "Audits reporting of foreign depository, custodian, and equity accounts with ₹10 Lakh statutory penalty audit.",
        },

        # Cash, Banking & Unexplained Credits
        "CASH_LOAN_269SS_269T": {
            "title": "Section 269SS & 269T Cash Loans",
            "category": "CASH_BANKING_CREDITS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 269SS", "Section 269T", "Section 271D", "Section 271E"],
            "engine_class": CashLoan269ss269tSieve,
            "singleton": cash_loan_269ss_269t_sieve,
            "description": "Flags cash loans, deposits, and repayments exceeding ₹20,000 threshold carrying 100% equivalent penalty risks.",
        },
        "UNEXPLAINED_CREDITS_115BBE": {
            "title": "Section 68/69 & 115BBE Cash Credits",
            "category": "CASH_BANKING_CREDITS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 68", "Section 69", "Section 69A", "Section 115BBE"],
            "engine_class": UnexplainedCashCredits115BbeSieve,
            "singleton": unexplained_cash_credits_115bbe_sieve,
            "description": "Screens unexplained cash credits, undisclosed bank deposits, and penny stock surges subject to 78% punitive taxation.",
        },
        "BANKING_COMPLIANCE": {
            "title": "Section 269ST & Banking Compliance Sieve",
            "category": "CASH_BANKING_CREDITS",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 269ST", "Section 271DA"],
            "engine_class": BankingComplianceSieve,
            "singleton": banking_compliance_sieve,
            "description": "Audits daily cash receipt ceilings (₹2 Lakhs per person per day or event) carrying 100% Section 271DA penalty risks.",
        },
        "PEAK_MARGIN_AUDIT": {
            "title": "SEBI Peak Margin & Shortfall Penalty Sieve",
            "category": "CASH_BANKING_CREDITS",
            "act": "SEBI Regulations & Circulars",
            "sections": ["SEBI/HO/MRD2/DDAP/CIR/P/2020/145"],
            "engine_class": PeakMarginAuditEngine,
            "singleton": peak_margin_audit_engine,
            "description": "Verifies 4 intraday snapshot peak margin obligations, checking broker shortfall penalty allocation.",
        },

        # ITR, Audit & Intimations
        "ADVANCE_TAX": {
            "title": "Section 234C Advance Tax (4 Quarters)",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 208", "Section 234B", "Section 234C"],
            "engine_class": AdvanceTaxTracker,
            "singleton": None,
            "description": "Simulates quarterly advance tax deadlines (15%, 45%, 75%, 100%) and optimizes interest under 234B/234C.",
        },
        "DEDUCTIONS_80C": {
            "title": "Section 80C/80D Deductions & ELSS Rebalancer",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 80C", "Section 80CCD(1B)", "Section 80D"],
            "engine_class": TaxDeductionOptimizer,
            "singleton": None,
            "description": "Maximizes Chapter VI-A deductions (₹1.5L 80C, ₹50k NPS 80CCD, Health 80D) and compares Old vs New regime.",
        },
        "FO_TAX_AUDIT": {
            "title": "Section 44AB F&O Turnover & Tax Audit",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 44AB", "Section 44AD"],
            "engine_class": FoTaxAuditEngine,
            "singleton": None,
            "description": "Calculates absolute profit turnover across Futures and Options, determining statutory Section 44AB audit triggers.",
        },
        "HUF_TAX_OPTIMIZER": {
            "title": "HUF Tax Partition & Arbitrage Optimizer",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 2(31)(ii)", "Section 171"],
            "engine_class": HufTaxOptimizer,
            "singleton": huf_tax_optimizer,
            "description": "Optimizes family capital splits across Karta, Coparceners, and Hindu Undivided Family tax brackets.",
        },
        "CLUBBING_SEC_64": {
            "title": "Section 64 Spousal & Minor Clubbing Sieve",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 64(1)(iv)", "Section 64(1A)"],
            "engine_class": IncomeClubbingSieve,
            "singleton": income_clubbing_sieve,
            "description": "Detects cross-gifts, indirect transfers, and spouse/minor portfolio allocations taxable in transferor's hands.",
        },
        "GIFT_TAX_56_2_X": {
            "title": "Section 56(2)(x) Relative & Trust Gift Sieve",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 56(2)(x)"],
            "engine_class": GiftTaxSieve,
            "singleton": gift_tax_sieve,
            "description": "Audits off-market shares, unlisted securities, and gifts against statutory linear relative exemptions.",
        },
        "IEPF_RECOVERY": {
            "title": "IEPF Inactive Folios & Sec 124(6) Recovery",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Companies Act, 2013",
            "sections": ["Section 124(6)", "IEPF Authority Rules"],
            "engine_class": IepfRecoveryConcierge,
            "singleton": None,
            "description": "Scans physical share certificates, dormant folio units, and dividends transferred to IEPF under Form IEPF-5.",
        },
        "AIS_TIS_FEEDBACK": {
            "title": "AIS / TIS Feedback & SFT Discrepancies",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 285BA (SFT)"],
            "engine_class": AisFeedbackEngine,
            "singleton": ais_feedback_engine,
            "description": "Reconciles High-Value SFT reporting from depositories against broker trades and generates portal feedback drafts.",
        },
        "CPC_INTIMATION_DIFF": {
            "title": "CPC 143(1) Intimation Diff & Sec 154 Rectifier",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 143(1)", "Section 154"],
            "engine_class": CpcIntimationEngine,
            "singleton": cpc_intimation_engine,
            "description": "Compares CPC 143(1) tax demand intimation with ITR e-filing, pinpointing variance and generating 154 petitions.",
        },
        "OFFICIAL_ITR_JSON": {
            "title": "Official ITR-2/3 JSON Schema (E-Filer)",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Income Tax Rules",
            "sections": ["Rule 12", "ITR-2 Schema", "ITR-3 Schema"],
            "engine_class": ItrJsonGenerator,
            "singleton": None,
            "description": "Compiles validated statutory schedules into official e-Filing Portal compliant JSON for direct upload.",
        },
        "MULTI_BROKER_SIEVE": {
            "title": "Multi-Broker Tax P&L Sieve & Ledger Merge",
            "category": "ITR_AUDIT_COMPLIANCE",
            "act": "Income Tax Act, 1961",
            "sections": ["Section 70", "Section 112A"],
            "engine_class": MultiBrokerTaxSieve,
            "singleton": multi_broker_tax_sieve,
            "description": "Consolidates tradebooks from Zerodha, Upstox, Groww, AngelOne, and ICICI into a single audited tax ledger.",
        },
    }


def get_statutory_catalog() -> Dict[str, Dict[str, Any]]:
    """Return the complete metadata catalog of all 36 statutory tax engines and sieves."""
    global _CATALOG_CACHE
    if _CATALOG_CACHE is None:
        _CATALOG_CACHE = _build_statutory_catalog()
    return _CATALOG_CACHE


def get_sieve_engine(section_code: str) -> Optional[Any]:
    """Retrieve singleton instance or create instance of statutory sieve by section code."""
    meta = get_statutory_catalog().get(section_code.upper())
    if not meta:
        return None
    if meta.get("singleton") is not None:
        return meta["singleton"]
    engine_class = meta.get("engine_class")
    if engine_class:
        return engine_class()
    return None


def get_statutory_category_counts() -> Dict[str, int]:
    """Return count of registered statutory engines per category."""
    counts: Dict[str, int] = {}
    for meta in get_statutory_catalog().values():
        cat = meta.get("category", "OTHER")
        counts[cat] = counts.get(cat, 0) + 1
    return counts


def get_orchestrator_summary() -> Dict[str, Any]:
    """Return a comprehensive health & registry summary of all orchestrator systems."""
    return {
        "status": "HEALTHY",
        "architecture_version": "2.4.0",
        "total_statutory_modules": len(get_statutory_catalog()),
        "category_breakdown": get_statutory_category_counts(),
        "core_engines": [
            "MultiBrokerOrchestrator",
            "SmartOrderRouter",
            "AlgoScheduler",
            "PortfolioManager",
            "RiskManager",
            "WealthEngine",
            "MFOverlapEngine",
            "BacktestEngine",
            "SMCEngine",
            "AIEngine",
        ],
        "registered_sections": list(get_statutory_catalog().keys()),
    }


__all__ = [
    # Core Multi-Broker Execution
    "MultiBrokerOrchestrator",
    "SmartOrderRouter",
    "AlgoScheduler",
    "algo_scheduler",
    "calculate_indian_statutory_costs",
    "compute_order_contract_note",
    # Portfolio, Risk & Wealth
    "PortfolioManager",
    "RiskManager",
    "PortfolioStressEngine",
    "WealthEngine",
    "MFOverlapEngine",
    "CASParser",
    "RegularToDirectSwitchEngine",
    # Quant, SMC & Analytics
    "BacktestEngine",
    "UniverseBacktestManager",
    "SMCEngine",
    "smc_engine",
    "AIEngine",
    "NewsAggregator",
    # Statutory Catalog & Registry
    "STATUTORY_SIEVE_CATALOG",
    "get_statutory_catalog",
    "get_sieve_engine",
    "get_statutory_category_counts",
    "get_orchestrator_summary",
    # Statutory Engines
    "Schedule112ATaxExporter",
    "CapitalGainsExemptionOptimizer",
    "capital_gains_exemption_optimizer",
    "BuybackArbitrageEngine",
    "DividendBonusStrippingSieve",
    "stripping_sieve",
    "CapitalLoss74Sieve",
    "capital_loss_74_sieve",
    "SpeculativeLoss73Sieve",
    "speculative_73_sieve",
    "VdaTaxEngine",
    "vda_tax_engine",
    "Ecommerce194OEqualisationSieve",
    "ecommerce_194o_sieve",
    "Tds194J194CSieve",
    "tds_194j_194c_sieve",
    "BrokerPerks194RSieve",
    "broker_perks_sieve",
    "TcsTds206C194QSieve",
    "tcs_tds_206c_194q_sieve",
    "NonResidentRemittance195Sieve",
    "non_resident_remittance_sieve",
    "CashWithdrawal194nSieve",
    "cash_194n_sieve",
    "LrsTcs206c1gSieve",
    "lrs_tcs_sieve",
    "VdaTds194sSieve",
    "vda_tds_sieve",
    "TdsTcs206AbSieve",
    "tds_tcs_sieve",
    "ThinCapitalization94BSieve",
    "thin_capitalization_94b_sieve",
    "TransferPricing92ESieve",
    "transfer_pricing_sieve",
    "ForeignRetirement89ASieve",
    "foreign_retirement_89a_sieve",
    "ForeignAssetsTaxEngine",
    "foreign_assets_tax_engine",
    "CashLoan269ss269tSieve",
    "cash_loan_269ss_269t_sieve",
    "UnexplainedCashCredits115BbeSieve",
    "unexplained_cash_credits_115bbe_sieve",
    "BankingComplianceSieve",
    "banking_compliance_sieve",
    "PeakMarginAuditEngine",
    "peak_margin_audit_engine",
    "AdvanceTaxTracker",
    "TaxDeductionOptimizer",
    "FoTaxAuditEngine",
    "HufTaxOptimizer",
    "huf_tax_optimizer",
    "IncomeClubbingSieve",
    "income_clubbing_sieve",
    "GiftTaxSieve",
    "gift_tax_sieve",
    "IepfRecoveryConcierge",
    "AisFeedbackEngine",
    "ais_feedback_engine",
    "AisTaxReconciler",
    "CpcIntimationEngine",
    "cpc_intimation_engine",
    "ItrJsonGenerator",
    "MultiBrokerTaxSieve",
    "multi_broker_tax_sieve",
    "TaxAuditVaultManager",
]
