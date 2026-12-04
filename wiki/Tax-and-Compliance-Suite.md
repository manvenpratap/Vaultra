# 36-Module Statutory Tax & Compliance Suite

Vaultra's **Tax & Reports Hub (`/vaults/accounting/*`)** consolidates multi-broker transaction ledgers, Indian Income Tax Act compliance checks, AIS/26AS verification, official ITR JSON export, and formula-live Excel CA packs under a unified **36-Engine Statutory Framework (`STATUTORY_SIEVE_CATALOG`)**.

---

## 📊 Consolidated Tax & Audit Pipeline

```mermaid
flowchart TD
    Ingest["Multi-Broker Importer\nZerodha · Upstox · Groww · Angel One · ICICI Direct\n+ User AIS / 26AS / CAS Uploads"] --> Engine["FIFO & Grandfathering Engine\nSec 112A (Jan 31 2018 FMV) · Sec 111A (20%)\nSingle Unified Rs 1.25L Exemption Guard"]
    Engine --> Sieves["36 Statutory Tax Modules Across 5 Pillars\nCapital Gains (8) · TDS/TCS (9) · Intl/Corp (4)\nCash/Banking/Margin (4) · ITR/Audit/Compliance (11)"]
    Sieves --> Reconcile["AIS & SFT-018 Invariant Check\nCPC 143(1) Diff Solver\nSec 44AB F&O Turnover Audit"]
    Reconcile --> Export["Auditable CA Exports\nITR-2 / ITR-3 Official JSON\n4-Sheet Formula-Live .xlsx · RFC-4180 CSV · Audit Vault"]
```

---

## 1. All 36 Statutory Engines Across 5 Pillars

| Pillar (Module Count) | Engine Coverage & Statutory Sections |
| :--- | :--- |
| **1. Capital Gains & Losses (8)** | `112A` (Schedule 112A LTCG + `Sec 55(2)(ac)` Jan 31 2018 grandfathering), `111A` (STCG @ 20%), `EXEMPTIONS_54` (`Sec 54/54EC/54F`), `BUYBACK_ARBITRAGE` (`Sec 2(22)(f)`), `STRIPPING_94_7_8` (Dividend & Bonus Stripping), `CAPITAL_LOSS_74` (8-AY carry-forward & STCL/LTCL set-off), `SPECULATIVE_LOSS_73` (`Sec 43(5)` intraday vs F&O segregation), `VDA_TAX_115BBH` (30% crypto flat tax & no loss set-off). |
| **2. TDS & TCS Sieves (9)** | `ECOMMERCE_194O_EL` (`Sec 194O`), `TDS_194J_194C` (Professional vs Contract classification), `BROKER_PERKS_194R` (Referral & incentive perks), `TCS_TDS_206C_194Q` (₹10Cr/₹50L threshold solver), `NON_RESIDENT_REMITTANCE_195` (DTAA & Form 15CA/15CB), `CASH_TDS_194N` (`>₹1Cr`/`>₹20L` cash withdrawals), `LRS_TCS_206C1G` (Liberalised Remittance Scheme thresholds), `VDA_TDS_194S` (1% VDA TDS check), `TDS_TCS_206AB` (Non-filer double-rate compliance). |
| **3. International & Corporate (4)** | `THIN_CAP_94B` (30% EBITDA interest ceiling), `TRANSFER_PRICING_92E` (Form 3CEB international transactions), `FOREIGN_RETIREMENT_89A` (`Form 67` Foreign Tax Credit & 89A deferral), `FOREIGN_ASSETS_FA` (Schedule FA & Black Money Act foreign asset disclosure). |
| **4. Cash, Banking & Margin (4)** | `CASH_LOAN_269SS_269T` (`₹20,000` cash loan/repayment prohibition), `UNEXPLAINED_CREDITS_115BBE` (`Sec 68–69D` audit defense), `BANKING_COMPLIANCE` (`Sec 269ST` ₹2L cash receipt & SFT-003/005 card checks), `PEAK_MARGIN_AUDIT` (SEBI upfront/peak margin shortfall & penalty dispute sieve). |
| **5. ITR, Audit & Compliance (11)** | `ADVANCE_TAX` (`234B/234C` quarterly installment tracker), `DEDUCTIONS_80C` (`80C/80CCD/80D` regime comparator), `FO_TAX_AUDIT` (`Sec 44AB` Rule 10UA turnover audit), `HUF_TAX_OPTIMIZER` (`Sec 171` family HUF splitting), `CLUBBING_SEC_64` (Spouse/minor asset clubbing trace), `GIFT_TAX_56_2_X` (Relative vs non-relative ₹50k exemption), `IEPF_RECOVERY` (Unclaimed share/dividend recovery tracker), `AIS_TIS_FEEDBACK` (AIS disagreement JSON builder), `CPC_INTIMATION_DIFF` (`Sec 143(1)` notice variance solver), `OFFICIAL_ITR_JSON` (`ITR-2`/`ITR-3` schema exporter), `MULTI_BROKER_SIEVE` (5-broker normalized statement importer). |

---

## 2. Formula-Live 4-Sheet Unified Tax Excel Workbook (`.xlsx`)

Accessible via **Export Excel (.xlsx)** inside `Schedule112ATaxExporterView.tsx` (`GET /api/reports/tax/unified-pack/export-xlsx`, generated cleanly with `openpyxl` in `schedule_112a_tax_exporter.py`), Vaultra compiles four cross-linked Excel worksheets with active spreadsheet formulas (`SUM`, `SUMIFS`, `MAX`, `MIN`) instead of static numbers:

1. **Executive Summary**: Computes total family STCG (20%), LTCG (12.5%), single unified **₹1,25,000 Section 112A Exemption**, taxable surplus, and surcharge-ready estimates.
2. **Schedule 112A (LTCG)**: Per-ISIN sale proceeds, Jan 31 2018 FMV grandfathering formula (`MAX(Cost, MIN(FMV_2018, Consideration))`), cost of acquisition, and net taxable LTCG.
3. **Schedule 111A (STCG)**: Scrip-level short-term FIFO trades with buy/sell dates, days held, brokerage/STT adjustments, and net STCG.
4. **AIS & SFT-018 Reconciliation**: Highlights variance between broker-reported turnover/capital gains and Income Tax Portal AIS/SFT-018 entries before submission, stored alongside reproducible snapshots in the **Tax Audit Vault**.
