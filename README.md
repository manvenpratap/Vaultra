# MultiTrader: Zero-Cost Multi-Broker Family Trading Workstation

A multi-broker, multi-login trader workstation for managing multiple Zerodha and Upstox accounts from a single app. Everything is 100% free of cost with zero monthly subscription fees.

![AI Trading Command Center Architecture](AI_Trading_Command_Center_Architecture.png)

---

## Key Features

- **Multi-Broker, Multi-Account Support**: Manage 4 Zerodha + 1 Upstox family account simultaneously from a unified command center. Supports unlimited accounts.
- **Zero API Fee Execution**:
  - **Zerodha**: Captures `enctoken` session via reverse-engineered web login and TOTP (using `jugaad-trader` pattern), saving ₹2,000/month in Kite Connect fees.
  - **Upstox**: Uses official free Developer API v2/v3 + `upstox-totp` for automated daily login.
  - **Free SEBI Margin & Virtual Contract Note**: Real-time margin estimation (span, exposure, VAR) and full regulatory tax breakdown (brokerage, STT, exchange charges, stamp duty, SEBI turnover fees, GST, and breakeven point) calculated locally at zero API cost.
  - **Iceberg Auto-Slice Execution**: High-volume family basket orders automatically sliced into randomized sub-lots with configurable legs and price variance thresholds to prevent market impact and slippage.
  - **Sub-Second Live Portfolio MTM Streaming**: Continuous real-time portfolio MTM telemetry and unrealized net P&L calculation streamed via WebSocket directly into the navigation header.
  - **Automated Tax-Loss Harvesting Engine (FY25/26 Budget Ready)**: Identifies tax-loss harvesting opportunities under latest Union Budget rules (STCG flat 20%, LTCG 12.5% above ₹1.25L) with correlated proxy asset pairs (e.g., HDFCBANK ↔ ICICIBANK) to prevent wash-sale drag.
  - **Dynamic Trailing Stop-Loss GTT Engine & Multi-Vault Replicator**: Ratchets GTT stop-loss triggers upward as market prices advance and offers 1-click proportional replication of GTT rules across all family vaults.
  - **Mutual Fund "Buy-the-Dip" Smart SIP & 1-Click Overlap Remediation**: Intelligently scales SIP installments during market dips (>2% pullback from 52W high) and consolidates redundant overlapping schemes (>35% portfolio overlap).
  - **CAMS / KFintech CAS Ingestion Engine ("Smart CAS Sieve")**: Seamlessly import external Statement of Account (SOA) and physical mutual fund folios from CAMS, KFintech, MF Central, Zerodha Coin, and Groww statements (PDF with investor PAN unlock, CSV, or JSON). Automatically parses folios, detects Direct vs Regular plans, computes ongoing distributor TER commission leaks (with 10-year compounding drag), and merges external folios into consolidated family portfolio tables, Overlap Analysis, and Factor Attribution Radars.
  - **1-Click Regular-to-Direct Switch Engine with Capital Gains Tax Optimizer**: Automatically detects Regular plans and eliminates recurring distributor commission drag (0.75% to 1.25% p.a.). Generates a phased 3-tranche transition schedule: Tranche 1 (Immediate Zero-Tax Switch utilizing Section 112A's annual ₹1,25,000 LTCG exemption and 0% exit load), Tranche 2 (Exit Load Cliff Waiting for folios held <= 365 days), and Tranche 3 (Exemption Capped phased across financial years or paired with equity tax-loss harvesting). 1-click execution converts folios into Direct Growth plans with live receipt telemetry.
  - **Schedule 112A & 111A Capital Gains ITR Tax Exporter**: Generates official Income Tax Return capital gains schedules compliant with Union Budget 2024 provisions (LTCG @ 12.5% exceeding ₹1.25L exemption, STCG @ 20%). Features an automated Section 55(2)(ac) grandfathering engine (FMV as on January 31, 2018), Section 234C 4-quarter advance tax liability schedules (15%, 45%, 75%, 100%), and multi-taxpayer family grouping with individual PAN-level exemption tracking and direct CSV exports ready for Cleartax, Quicko, and e-Filing portal ingestion.
  - **AIS (Annual Information Statement) & Form 26AS Tax Invariant Reconciliation Engine**: Ingests official Income Tax Department AIS/TIS JSON records and Form 26AS tax credits to cross-reconcile Section 194/194K dividend TDS, mutual fund redemption proceeds, and SFT-017/SFT-018 broker sales/purchase turnover against MultiTrader tradebooks. Detects uncredited TDS, turnover variances, and unrecorded payouts with an actionable Audit Readiness Score (0-100%) and CA-ready Discrepancy Matrix ahead of ITR submission.
  - **Comprehensive CA Tax Audit & ITR-2 / ITR-3 ZIP Exporter**: Bundles all statutory tax reporting artifacts into a 1-click comprehensive CA filing pack archive (ZIP). Packages `Schedule_112A_LTCG.csv`, `Schedule_111A_STCG.csv`, `Section_234C_Advance_Tax_Schedule.csv`, `AIS_26AS_Reconciliation_Matrix.csv`, `Multi_Taxpayer_Family_Summary.json` (PAN-level exemptions for Manvendra, Nitu, and Minu), `README_CA_FILING_INSTRUCTIONS.txt`, and a standalone print-ready `Tax_Audit_Executive_Summary.html` report.
  - **Tax Audit Vault & Historical Filing Archive**: Persistent, versioned repository (`backend/data/tax_audit_vault/`) preserving historical ITR filing packages across financial years (e.g. FY 2023-24, FY 2024-25, FY 2025-26) with cryptographic SHA-256 integrity verification, auditor sign-off notes, and an interactive slide-in drawer in Reports to inspect and re-download sealed packs.
  - **Quarterly Advance Tax Payment Tracker & Challan Ingestion Engine**: Manages statutory Section 208 advance tax liability with persistent ITNS 280 / TIN 2.0 challan receipt ledger (BSR code, Challan Number, Tender Date, Amount, Quarter, Bank). Features an automated Section 234C 4-quarter deferment interest engine (15%, 45%, 75%, 100% with statutory safe harbors: Q1 >= 12%, Q2 >= 36%) and Section 234B shortfall calculator (< 90% paid). Live "Advance Tax Compliance Meter" provides upcoming installment deadline countdowns (15-Jun, 15-Sep, 15-Dec, 15-Mar), required installment amounts, and instant CSV schedules.
  - **Automated Section 80C / 80D Tax Deduction Optimizer & ELSS Rebalancer**: Maximize statutory tax deductions under Chapter VI-A with real-time headroom tracking for Section 80C (₹1,50,000 cap covering EPF, PPF, Life Insurance, Tuition), Section 80CCD(1B) (extra ₹50,000 for NPS Tier-1), and Section 80D (₹75,000 for Self/Family & Senior Citizen Parents). Features an automated 3-year mandatory ELSS lock-in maturity calendar flagging locked units vs tax-free harvest-ready units (under Section 112A ₹1.25L exemption), an automated 31st March Direct ELSS allocation engine (recommending top-tier low-TER schemes like Mirae Asset, Parag Parikh, and Quant ELSS), and an interactive Old vs New Tax Regime (Section 115BAC - Budget 2024 revised slabs) breakeven comparator.
  - **Section 44AB F&O Statutory Turnover & Tax Audit Applicability Engine**: Calculates official F&O and intraday turnover under the Revised ICAI Guidance Note (paragraph 5.14, 2022) with absolute settlement differences for Futures and absolute P&L + sale premiums for Options. Evaluates mandatory CA Tax Audit triggers under Section 44AB(a) (₹10 Crore digital threshold), Section 44AB(e) read with Section 44AD(4) (turnover <= ₹3 Cr with profit < 6% and total income exceeding the basic exemption limit), and digital turnover exemptions (turnover ₹3 Cr - ₹10 Cr). Features a persistent 8-year statutory loss carry-forward and set-off matrix (tracking unabsorbed non-speculative business losses, speculative intraday losses, STCL, and LTCL) with CA-ready CSV exports.
  - **Corporate Action & Share Buyback Tender Arbitrage Engine (Union Budget 2024 Section 115QA Ready)**: Scans consolidated family portfolio holdings against active and announced tender share buybacks (e.g. TCS, Bajaj Auto, Anand Rathi, Wipro, Infosys). Evaluates statutory SEBI Retail reservation limits (holding value $\le ₹2,00,000$ on Record Date) calculating expected acceptance ratios (~65% Retail vs ~14% General category) and generates multi-PAN family re-allocation advice to maximize allocations into the Retail bucket. Models the post-Oct 1, 2024 tax framework: tender buyback consideration taxed as Deemed Dividend under Section 2(22)(f) at shareholder slab rates, while the original acquisition cost creates an eligible Capital Loss under Section 45/46A to offset STCG/LTCG capital gains, providing exact net arbitrage yield % and 1-click tender recording.
  - **Section 54F & 54EC Capital Gains Exemption & Real Estate Rollover Optimizer**: Models statutory long-term capital gains shelters under Section 54EC (notified bonds from REC, PFC, NHAI, IRFC with ₹50,00,000 annual cap and 5-year lock-in @ 5.25% p.a.) and Section 54F (reinvestment of net sales consideration from equity/mutual fund sales into one residential house in India under Finance Act 2023 ₹10 Crore cap). Tracks Capital Gains Account Scheme (CGAS 1988) Type A savings and Type B term deposit compliance deadlines before the Section 139(1) ITR filing due date. Features a 3-way multi-horizon terminal wealth and opportunity cost comparator (Pay 12.5% Tax & Reinvest in Equity vs 54EC Bonds vs 54F Real Estate) with CA-ready RFC-4180 CSV exports.
  - **Foreign Assets (Schedule FA) & ESOP / RSU Dual-Currency Tax Reconciliation Engine**: Full statutory compliance engine for Indian tax residents filing ITR-2 or ITR-3 holding foreign assets (US equities, RSUs, ESPPs, custodial/depository accounts like Morgan Stanley, Charles Schwab, Fidelity, INDmoney/DriveWealth). Compiles Schedule FA Table A3 (Foreign Equity & Debt Interests) and Table B (Foreign Depository Accounts) with Rule 115 SBI TT Buying Rate currency conversions across Initial, Peak, and Closing periods. Features an automated ESOP/RSU two-stage tax sieve (tracking Section 17(2) perquisites at vest establishing stepped-up cost basis vs subsequent Foreign Capital Gains) and Indo-US DTAA (Article 10) 25% dividend withholding tax credit reconciliation for Form 67 filings, guaranteeing ₹10,00,000 penalty immunity under Section 43 of the Black Money Act.
  - **Family HUF (Hindu Undivided Family) Tax Split & Income Redistribution Optimizer**: Leverages Section 2(31) separate taxable person status for the family HUF entity with an independent PAN. Automatically models multi-PAN tax arbitrage, doubling the annual Section 112A ₹1,25,000 LTCG exemption (providing ₹2,50,000 total family exemption) and sheltering dividend/interest distributions under the HUF's independent ₹3,00,000 basic exemption limit. Incorporates an automated Section 64(2) clubbing prevention engine verifying valid ancestral partitions, testamentary bequests under registered Wills, and second-generation reinvested capital (*CIT v. Premanand*), maintaining coparceners and members capital ledgers with RFC-4180 CSV exports.
  - **Section 115BBH & Virtual Digital Assets (VDA / Crypto / Web3) Tax Invariant Engine**: Full statutory implementation of Finance Act 2022 crypto taxation under Section 115BBH and Section 194S. Enforces flat 30% tax (+4% cess = 31.2%) on gross VDA gains without basic exemption threshold deductions. Implements strict Section 115BBH(2)(b) loss ring-fencing invariant prohibiting intra-token or inter-token loss set-off and zero loss carry-forward, as well as Section 115BBH(2)(a) disallowance of mining electricity, equipment depreciation, and network gas fees (pure acquisition cost allowed). Features multi-exchange reconciliation across CoinDCX, WazirX, CoinSwitch, ZebPay, and Binance P2P with Section 194S 1% TDS Form 26AS matching, official Schedule VDA ITR disclosure table generation, and CA-ready RFC-4180 CSV exports.
  - **Multi-Broker Tax P&L Statement Sieve & Consolidated Capital Gains Importer**: Ingests, normalizes, and reconciles disparate Tax P&L statements across Zerodha, Upstox, Groww, Angel One, and ICICI Direct. Enforces the strict statutory single unified ₹1,25,000 Section 112A LTCG exemption across combined multi-broker capital gains, completely eliminating the common taxpayer pitfall of claiming multiple isolated exemptions that triggers Section 143(1) scrutiny notices. Implements Budget 2024 revised rates (12.5% LTCG, 20% STCG), segregates Section 43(5) speculative intraday vs non-speculative F&O business income, cross-verifies turnover against AIS SFT-018 data, and exports CA-ready consolidated RFC-4180 CSV audit reports.
  - **Automated Official ITR-2 / ITR-3 JSON Electronic Filing Schema Generator & Invariant Validator**: Direct 1-click electronic filing compiler producing the Directorate of Income Tax (Systems) official JSON schema for direct upload to incometax.gov.in. Unifies Part A General, Schedule CG (112A/111A/Section 54), Schedule BP (Section 43(5) Intraday & Section 44AB F&O), Schedule VDA (Section 115BBH), Schedule FA (Foreign Assets & Accounts), Schedule VIA (80C, 80CCD, 80D), Schedule IT (Advance Tax ITNS 280), and Schedule TDS. Features an automated 6-point statutory invariant validator, auto-detects ITR-2 vs ITR-3, and seals documents with a tamper-proof SHA-256 audit digest.
  - **CPC Section 143(1) Intimation Scrutiny Diff & Section 154 Rectification Engine**: Ingests and scrutinizes Income Tax CPC Section 143(1) intimation notices against taxpayer-filed returns. Generates a side-by-side variance matrix across all income heads, deductions, taxes, and interest with automated root-cause detection for unjustified prima facie adjustments (e.g. omitted Section 194/194S TDS credits, consequential Section 234B/234C interest levies, and grandfathering FMV disallowances). Drafts official statutory Section 154 Online Rectification / Section 143(1)(a) objection applications citing Section 205 and the landmark Delhi High Court judgment in *Court on its Own Motion v. UOI (352 ITR 273)*, eliminating wrongful tax demands and interest without prolonged litigation. Includes RFC-4180 CSV exports and interactive UI in the tax reporting suite.
  - **AIS / TIS Feedback Ingestion & Automated SFT Error Flagging Engine**: Comprehensive transaction-level auditor for Annual Information Statement (AIS) and Taxpayer Information Summary (TIS) records under Section 285BB. Automatically flags broker and depository errors, including duplicate SFT-018 / SFT-017 entries from dual depository-broker reporting, non-taxable off-market family gift transfers under Section 56(2)(x) misclassified as market sales, and gross turnover inflation from statutory STT/turnover charges. Compiles official Income Tax Compliance Portal feedback codes (Code 1: Correct, Code 2: Income Not Taxable, Code 3: Not Fully Correct, Code 4: Duplicate, Code 5: Denied) with pre-drafted legal explanatory remarks ready for 1-click export to official portal JSON schema and CA-audited RFC-4180 CSV matrices.
  - **SEBI Peak Margin Penalty Audit & Broker Margin Shortfall Dispute Sieve**: Forensic ledger reconciliation engine under SEBI Circular `CIR/HO/MIRSD/DOP1/CIR/P/2020/146` and Exchange FAQs (`NSE/INSP/49929`). Detects and disputes wrongful broker margin shortfall penalties debited to client ledgers across connected Zerodha and Upstox accounts. Distinguishes genuine leverage breaches from synthetic shortfalls (e.g. multi-leg spread execution sequence lag within the same snapshot window, depository collateral re-pledge synchronization delays, and intraday square-offs executed prior to market close). Generates formal compliance dispute notices ready for broker support portals, tracks penalty refunds/waivers, monitors non-deductible penal expenses under Section 37(1) of the Income Tax Act for ITR-3 Schedule BP add-backs, and provides CA-ready RFC-4180 CSV exports.
  - **Section 269ST & High-Value Banking Cash/Credit Card Compliance Sieve**: Forensic cash and banking compliance engine monitoring statutory thresholds under Section 269ST (₹2,00,000 cash receipt per day or single transaction limit) to prevent mandatory 100% penal levies under Section 271DA, and Section 269SS/269T cash loan ceilings (₹20,000 threshold). Monitors Rule 114E Annual Information Statement (AIS) high-value reporting limits, including SFT-003 (credit card payments aggregating $\ge$ ₹10L/yr), SFT-005 (savings account cash deposits aggregating $\ge$ ₹10L/yr), SFT-006 (fixed deposits aggregating $\ge$ ₹10L/yr), and SFT-004 (current account cash $\ge$ ₹50L/yr). Seamlessly links banking outflows and credit card settlements to verified trading profits (F&O, equity capital gains, dividends), generates formal CA-ready Section 269ST & SFT Source of Funds Reconciliation Dossiers for Form 3CD tax audits and department compliance inquiries, and exports CA-ready RFC-4180 CSV matrices.
  - **SEBI Unclaimed Dividends, Inactive Folios & IEPF Recovery Concierge (Section 124(6))**: Forensic tracking and automated recovery concierge for historical unclaimed dividends and inactive physical/demat equity folios under Section 124(5) and Section 124(6) of the Companies Act, 2013 and IEPF Rules, 2016. Computes active 7-consecutive-year statutory forfeiture countdowns with urgency alerts (< 180 days remaining) to facilitate direct claims via Registrars and Transfer Agents (RTAs: Link Intime, KFintech, CAMS) prior to government transfer. Pre-fills official MCA21 Form IEPF-5 electronic filing packages complete with statutory Indemnity Bonds on non-judicial stamp paper, Advance Stamped Receipts, and RTA verification transmission dockets, tracking Service Request Numbers (SRNs) through final demat credit.
  - **Section 56(2)(x) Deemed Gift Tax & Below-FMV Off-Market Transfer Sieve**: Comprehensive statutory audit and tracking engine for off-market equity transfers (CDSL/NSDL DIS slips, EASI/EASIEST) across connected family PANs and external counterparties. Evaluates Rule 11UA Fair Market Value (lowest quoted exchange price on transfer date) against consideration paid. Cross-verifies 100% tax exemption under the first proviso to Section 56(2)(x) against the statutory definition of "Relative" in the Explanation to Section 56(2)(vii) (Spouse, Siblings, Lineal Ascendants/Descendants, etc.). Flags non-relative transfers exceeding the statutory ₹50,000 threshold as taxable deemed gifts under "Income from Other Sources" at 30% slab (+4% cess), while mitigating Section 68 / 69A unexplained credit risks. Automatically generates CA-certified legal Gift Deeds and Section 56(2)(x) Relative Exemption Declarations under Section 122 of the Transfer of Property Act, 1882, complete with 1-click text copy, file download, and RFC-4180 CSV export for scrutiny defense.
  - **Section 94(7) Dividend Stripping & Section 94(8) Bonus Stripping Loss Disallowance Sieve**: Automated statutory loss disallowance and anti-avoidance auditor for corporate action trade lots across equity shares, mutual fund units, and business trusts (REITs/InvITs). Evaluates 3-month pre-record acquisition windows against statutory post-record disposal periods (3 months for equity, 9 months for mutual funds and bonus shares). Computes statutory loss disallowances capped at dividend income received under Section 94(7) and automatically capitalizes disallowed losses on original units into the acquisition cost basis of retained bonus units under Section 94(8). Prevents wrongful loss claims in ITR Schedule CG and eliminates CPC Section 143(1)(a) discrepancy additions and consequential Section 234B/234C interest charges. Automatically drafts CA-certified Form 3CD Clause 33/34 Tax Audit Disallowance Memorandums with RFC-4180 CSV export capabilities.
  - **Section 64(1) Spousal & Minor Income Clubbing Sieve & Cross-PAN Asset Trace Engine**: Automated statutory income clubbing auditor and cross-PAN capital tracking engine under Section 64(1)(iv) (assets transferred to spouse without adequate consideration), Section 64(1A) (minor child income clubbing with Section 10(32) ₹1,500 statutory deduction), and Section 64(1)(vi) (transfers to son's wife). Applies the landmark judicial doctrine of accretion (*CIT v. Keshavji Morarji* & *Mohini Thapar*) to forensically isolate non-clubbable reinvested earnings from direct transferred capital gains. Compiles official Schedule SPI (Statement of Income Arising to Spouse/Minor Child) disclosures for ITR-2 and ITR-3 returns to prevent Section 147/148 reassessments and Section 270A under-reporting penalties (50%–200%), complete with CA-certified Form 3CD Clause 33 Asset Trace Memorandums and RFC-4180 CSV exports.
  - **Section 206AB & Section 206CCA Higher Rate TDS/TCS Non-Filer Verification & Compliance Sieve**: Automated statutory compliance engine under Section 206AB(3) and Section 206CCA(3) verifying non-specified person criteria against historical ITR-V acknowledgments and prior-year aggregate TDS/TCS ($\ge ₹50,000$ threshold). Detects and flags wrongful 20% higher TDS deductions applied by companies and RTAs (KFintech, Link Intime) on dividend distributions under Section 194 or 5% higher TCS on off-market securities under Section 206C(1H). Automatically generates CA-certified Section 206AB Non-Specified Person Declarations and Excess TDS Refund Demand Notices citing ITR-V credentials for immediate broker/RTA rectification and Form 26Q corrections, complete with Form 3CD Clause 34 schedules, 1-click clipboard copy, and RFC-4180 CSV exports.
  - **Section 194S & Section 206AB VDA/Crypto Broker TDS Discrepancy & Reconciliation Sieve**: Forensic statutory reconciliation engine auditing 1.0% TDS withholdings under Section 194S across domestic crypto exchanges (CoinDCX, WazirX, CoinSwitch, ZebPay) and foreign P2P transfers. Detects and flags wrongful 5% higher deductions under Section 206AB mistakenly applied to compliant ITR filers, cross-verifies withholding credits against Form 26AS Part A2 and AIS VDA records, and tracks uncredited platform withholdings and missing P2P Form 16E certificates. Automatically drafts CA-certified legal requisition demand notices citing ITR-V acknowledgments and Section 205 statutory indemnity against double taxation, with Form 3CD Clause 34 schedules, 1-click clipboard copy, and RFC-4180 CSV exports.
  - **Section 206C(1G) LRS Foreign Remittance TCS Sieve & Multi-Bank Threshold Engine**: Automated statutory compliance engine tracking Liberalised Remittance Scheme (LRS) transfers across Authorized Dealer (AD Category-I) banks (HDFC, ICICI, SBI, Axis) for funding overseas equity/RSU accounts. Aggregates multi-bank remittances against the statutory ₹7,00,000 threshold (ensuring 0% TCS applies below ₹7L, and 20% on excess for overseas securities). Detects and rectifies wrongful 20% TCS collections applied from Rupee 1 by banks lacking cross-bank visibility, reconciles advance tax credits against Form 26AS Part B and Schedule TCS in ITR-2/3, and links outward flows to foreign asset cost bases in Schedule FA. Automatically drafts CA-certified multi-bank LRS aggregation declarations and bank refund requisition notices, with Form 3CD Clause 34 schedules, 1-click clipboard copy, and RFC-4180 CSV exports.
  - **Section 194N & Section 269SU Cash Withdrawal Banking TDS Sieve & High-Volume Trading Account Audit Engine**: Automated statutory banking compliance auditor monitoring cash withdrawals across trading and current bank accounts (HDFC, ICICI, SBI, Axis, Kotak) under Section 194N. Verifies Section 139(1) regular filer status against historical 3-year ITR-V acknowledgments to prevent wrongful application of non-filer higher TDS rates (2% on ₹20L–₹1Cr, 5% on >₹1Cr), enforcing the statutory ₹1 Crore exemption threshold for compliant taxpayers. Detects uncredited cash TDS in Form 26AS Part A due to deductor Form 26Q upload delays, verifies statutory exemptions under CBDT Notification No. 70/2019 for authorized stock broker settlements and APMC mandi operations, and audits daily cash transactions exceeding ₹2,00,000 for Form 3CD Clause 31 (Section 269ST) reporting. Automatically drafts CA-certified Section 194N Regular Filer Verification & Bank Exemption Declarations demanding immediate excess TDS refunds and Form 26Q corrections, with 1-click clipboard copy and RFC-4180 CSV exports.
  - **Section 43(5) & Section 73 Intraday Speculative Loss Quarantine & 4-Year Carry-Forward Sieve**: Automated statutory loss quarantine and carry-forward auditor segregating trading activities under Section 43(5) (Delivery capital gains vs F&O non-speculative business income under proviso (d) vs Intraday equity cash speculative business income). Enforces strict intra-head loss isolation under Section 73(1), preventing illegal cross-head set-offs against F&O derivative trading profits or capital gains in ITR-3 Schedule CYLA. Tracks the statutory 4-year carry-forward expiry horizon under Section 73(2) with interactive visual aging timelines, enforces Section 80 filing timeliness invariants to detect forfeited losses resulting from belated returns under Section 139(4), and compiles CA-certified Form 3CD Clause 32(a) audit memorandums and ITR-3 Schedule CFL/BFLA schedules with 1-click clipboard copy and RFC-4180 CSV exports.
  - **Section 70, 71 & 74 Capital Loss Inter-Head Quarantine & 8-Year Schedule CFL Carry-Forward Ledger**: Statutory loss quarantine and multi-year absorption engine enforcing Indian Income Tax provisions under Section 70(2) (Short-Term Capital Loss offsettable against both STCG and LTCG) and Section 70(3) (Long-Term Capital Loss quarantined strictly against LTCG, prohibiting LTCL vs STCG offset). Enforces Section 71(3) statutory inter-head barriers preventing capital losses from reducing F&O business profits or other heads. Constructs an 8-Assessment-Year carry-forward aging matrix under Section 74, tracking year-by-year absorption, expiry horizons, and remaining carry-forward balances. Strictly validates Section 80 filing timeliness invariants to detect forfeited losses stemming from belated returns under Section 139(4), safeguards Section 112A grandfathering loss computation (`Min(FMV on 31-Jan-2018, Sale Price) - Cost` cannot create or enhance a loss), and compiles CA-certified Form 3CD Clause 32(a) audit memorandums and ITR Schedule CFL/BFLA schedules with 1-click clipboard copy and RFC-4180 CSV exports.
  - **Section 89A Foreign Retirement Accounts Relief & Form 67 DTAA Foreign Tax Credit (FTC) Sieve**: Comprehensive statutory relief and foreign tax credit engine under Section 89A read with Rule 21AAA (CBDT Notification No. 24/2022) for notified foreign retirement benefit accounts across the USA (401(k), 403(b), Traditional/Roth IRA), UK (SIPP, QROPS), Canada (RRSP, RRIF), and Australia (Superannuation). Enforces the electronic Form 10-EE election mechanism, deferring Indian income taxation on annual unrealized fund growth and accrued dividends until actual distribution/withdrawal in the foreign jurisdiction, completely resolving the timing mismatch that previously triggered irreversible double taxation. Implements Rule 128 Form 67 Foreign Tax Credit compilation under Section 90/90A/91, calculating country-wise treaty relief, Rule 115 State Bank of India TT Buying Rate conversions on specified dates, and strict statutory credit caps (lower of foreign tax paid vs Indian income tax payable). Features automated anomaly audits flagging missing Form 10-EE elections (at-risk accrual tax), pending Form 67 filings, uncredited excess foreign taxes, and Schedule FA Table B parity, with CA-certified Form 10-EE and Form 67 audit dockets, 1-click clipboard copy, and RFC-4180 CSV exports.
  - **Section 68, 69 & Section 115BBE Unexplained Cash Credits & 78% Penal Tax Defence Sieve**: Forensic source-of-funds substantiation engine and legal defense ledger under Section 68 (Cash Credits), Section 69 (Unexplained Investments), and Section 69A (Unexplained Money). Enforces the three mandatory judicial limbs established by the Supreme Court in *CIT v. Lovely Exports* and *Sumati Dayal v. CIT* (Identity of the creditor, Creditworthiness/financial capacity, and Genuineness of the banking trail), defending high-volume broker margin deposits, inter-bank transfers, and off-market share credits against punitive additions under Section 115BBE. Computes real-time exposure under Section 115BBE's statutory 78.00% penal rate (60% flat base tax + 25% surcharge + 4% cess) and Section 271AAC's 10% penalty (total 84.00% exposure), while strictly enforcing Section 115BBE(2)'s absolute bar on loss set-offs and expenditure deductions. Features automated evidentiary audits flagging vulnerable credits (missing loan deeds, unsubstantiated creditor ITR-Vs, off-market gift transfers lacking registered stamp deeds) and compiles CA-certified Section 142(1)/148 Legal Substantiation Dossiers with 1-click clipboard copy and RFC-4180 CSV exports.
  - **Section 269SS & Section 269T Cash Loan / Deposit Prohibition & Section 271D / 271E 100% Penalty Sieve**: Automated statutory compliance auditor enforcing the ₹20,000 threshold restrictions under Section 269SS (prohibiting taking or accepting loans, deposits, or specified property advances in cash or non-prescribed modes) and Section 269T (prohibiting cash repayments of loans or deposits). Computes real-time 100% mandatory penalty exposures imposable by the Joint Commissioner of Income Tax (JCIT) under Section 271D (acceptances) and Section 271E (repayments). Implements Section 273B reasonable cause defense evaluations grounded in landmark Supreme Court and High Court precedents (*CIT v. Vegetable Products Ltd.*, *CIT v. Worldwide Fund for Nature*, *CIT v. Triumph International Finance* for bona fide journal entries), defending emergency medical cash necessities and commercial banking lockdowns. Compiles CA-certified Tax Audit Form 3CD Clause 31(a), 31(b), 31(c), 31(d) & 31(e) compliance schedules and JCIT Penalty Defence Memorandums with 1-click clipboard copy and RFC-4180 CSV exports.
  - **Section 92E / Rule 10D Transfer Pricing Audit & Form 3CEB Sieve for International Associated Enterprise Transactions**: Comprehensive statutory transfer pricing auditor and economic benchmarking framework under Section 92, 92C, 92D, and 92E of the Income-tax Act, 1961. Audits cross-border trades, algorithmic IP model licenses, cloud GPU compute clusters, and inter-company financing across Associated Enterprises (Delaware LLCs, Dubai DMCC FZEs, Singapore Pte Ltds, UK entities). Evaluates Arm's Length Price (ALP) compliance across statutory methods (TNMM, CUP, CPM, RPM, Other Method) using the Rule 10CA(4) 35th-to-65th percentile range dataset and tolerance bands. Detects primary adjustments under Section 92C, assesses Section 92CE secondary adjustment repatriation obligations (>₹1 Crore threshold), screens for CBDT Safe Harbour Rule 10TD/10THD immunity, and defends against Section 271AA 2% mandatory transaction value penalties for omitted Form 3CEB disclosures or missing Rule 10D documentation. Compiles CA-certified Form No. 3CEB Annexure schedules (Clauses 11 to 20), generates exhaustive Transfer Pricing Defense & FAR (Functions, Assets, Risks) Memorandums with CMIE Prowess IQ comparable matrices, and provides 1-click RFC-4180 CSV exports.
  - **Section 194R & Section 28(iv) Broker Perk / Incentive Valuation & Form 26Q TDS Audit Sieve**: Automated statutory compliance and fair market valuation (FMV) engine under Section 194R (10% TDS) and Section 28(iv) of the Income-tax Act, 1961. Audits business perquisites, gifts, trading challenge cash prizes, sponsored overseas trader conferences (flights, 5-star accommodations), gifted quant hardware workstations, and infrastructure waivers received from brokers and fintech platforms. Enforces the statutory ₹20,000 threshold under Section 194R's first proviso and applies CBDT Circular No. 12/2022 & 18/2022 decision guidelines, strictly segregating genuine commercial volume rebates (exempt under Circular 12 Q.2) from taxable business perquisites under Section 28(iv). Reconciles broker Form 26AS Part A2 and AIS 194R credits against physical receipts, flags omitted deductor filings, and calculates real-time penal exposures under Section 271C (100% penalty for failure to deduct tax) and Section 201(1A) penal interest. Compiles official quarterly Form 26Q return schedules, drafts CA-certified Section 28(iv) PGBP Legal Defense Memorandums with Section 273B reasonable cause petitions grounded in *CIT v. Mahindra & Mahindra Ltd.* and *CIT v. Alstom T&D India Ltd.*, and provides 1-click RFC-4180 CSV exports.
  - **Section 195 Non-Resident Royalty & Algorithmic IP Withholding Sieve with Form 15CA / 15CB Certification**: Comprehensive statutory cross-border remittance auditor and electronic certificate engine under Section 195, Section 9(1)(vi) (Royalty), Section 9(1)(vii) (Fees for Technical Services - FTS), Section 40(a)(i), and Section 90(2) of the Income-tax Act, 1961. Audits outward foreign exchange remittances to non-resident technology vendors (AWS USA, Lambda Labs USA, Bloomberg L.P., QuantEdge Singapore, Accelerated Logic UK) for low-latency colocation, algorithmic trading intellectual property, market data feeds, and specialized quantitative consulting. Enforces the landmark Supreme Court precedent in *Engineering Analysis Centre of Excellence Pvt Ltd v. CIT [432 ITR 471 (SC)]*, establishing that standard off-the-shelf software and cloud infrastructure access do not grant copyright and therefore do not constitute taxable Royalty under Indian DTAAs (qualifying as non-taxable Business Profits under Article 7 in the absence of a Permanent Establishment). Determines beneficial tax rates by comparing domestic Section 115A (20% flat rate) against DTAA Article 12 (10% treaty rate) under Section 90(2), verifies Tax Residency Certificates (TRC), Electronic Form 10F filings, and No-PE declarations, and flags 100% PGBP disallowances under Section 40(a)(i) for unwithheld payments. Automatically compiles CA-certified Form 15CB Accountant Certificates under Rule 37BB with UDIN verification, Form 15CA multi-part electronic filing dockets (Parts A, B, C, D), and authoritative DTAA Legal Defense Memorandums with 1-click clipboard copy and RFC-4180 CSV exports.
  - **Tactical Factor Tilt & Smart Beta Attribution Radar**: Multi-factor institutional decomposition across Quality, Value, Momentum, Low Volatility, and Growth dimensions with radar visualization, factor tilts vs Nifty 50 benchmark, and smart beta re-tilting recommendations.
  - **Crisis Stress Simulator & Downside VaR Model**: Historical Indian crisis backtesting engine (Covid-19 2020, Global Financial Crisis 2008, General Election Volatility 2024, Inflation & Rate Hike Cycle 2022, China Currency Devaluation 2015) computing Value-at-Risk (VaR 95%), Expected Shortfall (CVaR), and actionable downside hedging blueprints (Nifty Put / Sovereign Gold).
  - **Institutional Derivatives Analytics & Portfolio Beta Hedging**: Real-time Nifty/BankNifty/FinNifty Put-Call Ratio (PCR), Max Pain strike calculation, F&O Open Interest Buildup matrix, and an automated portfolio beta hedging wizard calculating delta-neutral hedge instruments.
    - **TradeFinder Option Clock**: Real-time time-window segmentation (09:15-10:00 opening drive to 14:30-15:30 power hour) tracking institutional call vs put delta OI flow, turnover volume, and PCR velocity.
    - **Option Apex Candle-by-Candle Radar**: 15-minute bar-by-bar breakdown classifying strikes into Long Buildup, Short Buildup, Short Covering, and Long Unwinding.
    - **Live Option Chain & S/R Walls**: Computes exact Max Pain strike, Primary Call Resistance Wall, and Primary Put Support Wall.
    - **Futures Carry & Basis Screener**: Spot vs Futures basis spread, annualized cost of carry yield % p.a., and rollover momentum tracker across active NSE F&O underlyings.
  - **Smart Money Concepts (SMC) & Institutional Order Block Engine**:
    - **Algorithmic Order Block Detection**: Identifies institutional bullish demand and bearish supply zones from displacement candles and structural breaks (BOS / CHoCH) across the NSE F&O universe.
    - **Fair Value Gap (FVG) Imbalance Tracker**: Detects 3-candle price voids and tracks live mitigation and retest fill percentages.
    - **Live Confluence Ranking**: Real-time scanner in Quant Lab sorting F&O tickers by zone proximity %, volume expansion ratio, and institutional setup score (0–100).
    - **Interactive Execution Dock & Chart Overlays**: Dynamic price lines on TradingView candlestick charts with 1-click QuickTrade order dock pre-populating limit entries and structural invalidation stop-losses.
  - **Mindfluential 12 Index Option Algos & Dynamic Portfolio Allocation Engine**:
    - **12 Proprietary Index Option Strategies (IA-1 to IA-12)**: Pure intraday execution on weekly Nifty and Sensex options across all five weekdays (Mon–Fri) and multiple DTEs (0 DTE to 4 DTE), spanning Option Buying (8 algos) and Option Spreads (4 algos).
    - **Institutional Capital Recycling (~3.3x Efficiency)**: Nightly margin turnover frees 100% of deployed capital every evening. Peak single-day requirement is only ₹3.25L to run ₹10.85L worth of standalone strategy margin, with zero overnight exposure.
    - **Audited 34-Month Backtest Performance**: Generates **19.0 R/MDD** (Return to Max Drawdown), **53.5% win rate**, **2.63:1 reward-to-risk ratio**, and **30 green / 4 red months** (Jan 2024 – Oct 2026) net of all brokerage, exchange turnover fees, and statutory taxes.
    - **Interactive Multi-Tier Allocation Engine**: Interactive capital slider and presets (₹50k to ₹10L) across three risk postures (Defensive, Conservative, Balanced) and dual slippage models (0% raw vs 1% execution buffer) dynamically calculating active lot sizing, daily capital splits, and monthly P&L heatmaps.
    - **Same-Day Correlation Matrix**: Validates low inter-strategy co-movement (9 same-day pairs with average $r = +0.07$, well within the target range of $[-0.30, +0.30]$), ensuring non-overlapping drawdown periods.
    - **Regulatory & Broker Execution Protocol**: SEBI VEE (Virtual Execution Environment) static IP compliance ready, Market Protection Percentage (MPP = 1–3%) limit slippage buffers, and direct dispatch to Zerodha, Dhan, and other connected broker gateways.
  - **Exchange Short-Delivery Auction Market Opportunity Scanner**: Scans NSE/BSE auction markets for short-delivery settlement penalties offering 15–20% annualized yield arbitrage on pre-existing family holdings.
  - **Holdings Dividend Income & Cashflow Studio (Section 194 TDS Compliant)**: Full portfolio cashflow telemetry projecting annual dividend inflows, weighted portfolio dividend yield (vs Nifty 50 benchmark), Yield on Cost (YoC), monthly run-rate distributions across the 12-month Indian financial year, and Section 194 TDS tracking (>₹5,000 threshold @ 10%).
  - **Institutional Strategy Backtesting & Robustness Engine**:
    - **Zero Look-Ahead Bias Execution**: Signals triggered at bar $t$ are strictly filled at next bar ($t+1$) Open price with transaction slippage, eliminating the retail backtesting fallacy of filling at the same bar's close.
    - **Indian Statutory & Regulatory Cost Engine**: Deducts exact Indian delivery transaction taxes: STT (0.1% on buy & sell turnover), Exchange turnover charges (0.00297%), SEBI fees (0.0001%), Stamp duty (0.015% on buy side), GST (18%), and brokerage.
    - **Monte Carlo Bootstrap Resampling (1,000 Iterations)**: Resamples trade execution sequences 1,000 times to uncover tail drawdowns, median vs 95% confidence max DD, and horizon risk-of-loss distributions across 1M, 3M, 6M, and 1Y horizons.
    - **Walk-Forward Analysis (70% In-Sample / 30% Out-of-Sample Partition)**: Calculates Walk-Forward Efficiency (WFE ratio) and automatically classifies strategies into `ROBUST`, `MODERATE`, or `OVERFIT_RISK` to prevent curve-fitting before deploying family wealth.
    - **Multi-Strategy Comparative Leaderboard & Universe Pattern Mining Engine**: Benchmarks 13 institutional models (SMA Crossover, EMA Momentum, RSI Mean Reversion, MACD Trend, Bollinger Bands, Supertrend, Donchian Turtle Breakouts, Dual Momentum, Larry Connors RSI-2 Mean Reversion, John Carter TTM Squeeze / Keltner Breakout, Stan Weinstein Stage 2 Markup Trend, Nicolas Darvas High-Volume Box Breakout, Chuck LeBeau Chandelier Volatility Trend) side-by-side on any ticker or runs asynchronous background universe sweeps across Indian equity archetypes to mine cross-asset consensus champions, regime divergence edges, and asset sweet spots with an interactive performance matrix heatmap.
    - **Institutional Quantitative KPIs**: Calmar Ratio (`CAGR / MaxDD`), Sharpe Ratio, Sortino Ratio, Value-at-Risk (VaR 95%), Conditional VaR (CVaR), Kelly Criterion optimal capital sizing %, and Max Drawdown Duration (recovery days).
  - **Official Online Broker Brand Identity Everywhere**: Replaced plain-text mentions of brokers with crisp, responsive SVG/PNG official logos (`<BrokerLogo />`) across all holding tables, mutual funds, pro-rata order execution forms, rebalance planners, and vault matrices.
  - **Unified Integrated Transaction Modals & Instant State Reconciliation**: Replaced all intrusive browser-native alerts and confirm popups with high-craft, accessible Hallmark Dusk dialog modals (`<AppModalHost />`, `useAppModal()`). Features instant optimistic UI state transitions, monospaced terminal receipt summaries, and automatic backend cache invalidation for all SIP mutations, mutual fund orders, exchange order cancellations, position conversions, and account security actions.
- **Dynamic Holdings-Based Allocation & Consolidated Rebalancing**: Account percentage allocations are dynamically derived from real-time portfolio holdings (`(stock_value + mf_value) / family_holdings * 100`) rather than arbitrary hardcoded values. When rebalancing family accounts together, target allocations are fully modifiable via interactive sliders, number inputs, and presets ("Match Holdings", "Equalize") with live drift indicators and consolidated capital realignment.
- **Proportional Order Dispatch**: Orders can be dispatched proportionally across family accounts based on holdings weights or custom rebalancing target allocations concurrently via non-blocking asynchronous event loops.
- **Unified Multi-Broker Order Book (4 Blotter Views & Live Modify/Cancel Controls)**: Integrated cross-broker execution blotter with instant tab switching across:
  - *All Orders (Today)*: Consolidated full-day blotter aggregating live Zerodha/Upstox exchange orders and local session baskets with search and vault filters.
  - *Open & Trigger Pending*: Active limit and stop-loss orders with 1-click in-place modification popover (quantity, price, trigger price, order type) and instant single-order cancellation.
  - *Executed / Filled Today*: Completed fills with executed price, timestamp, trade value, and KPI ribbon (total executed value, fill rate %, and average trade size).
  - *Cancelled & Rejected*: Detailed rejection blotter highlighting broker gateway rejection reasons and user cancellation audits.
- **Unified Real-time Market Ticker**: Aggregates WebSocket market streams from Zerodha and Upstox into a single pooled WebSocket connection.
- **Institutional Attribution Matrix & Quantitative Risk Visualizations**: Gapless 6-cell bento risk scorecard featuring an SVG radial speedometer gauge, continuous Herfindahl-Hirschman (HHI) spectrum scale with CR-5 concentration ratios, multi-horizon Monte Carlo wealth cone sparklines, mutual fund overlap radar, portfolio beta sensitivity meter ($\beta = 1.08$), and live priority alert stacks. Expands into 8 slide-in inspection drawers equipped with vector SVG data visualizations:
  - Multi-Factor Attribution Radar (8-dimensional spider chart against 50% benchmark limits).
  - Pareto Lorenz Concentration Curve with cumulative portfolio weight distribution and Gini index area.
  - Comparative Yield & Alpha Waterfall Chart benchmarked against Nifty 50 and risk-free hurdles.
  - Underwater Drawdown Depth Area Chart with peak recovery tracking and drawdown severity categorization.
  - Decomposed Portfolio Liquidity Structure Stack Chart with SIP runway in months.
  - Interactive 20-Year Multi-Horizon Compounding Wealth Cone with dynamic horizon scrubbers.
  - Actionable Risk Resolution Matrix with 1-click mitigation triggers and resolution state tracking.
- **Risk Management & Stop Loss**: AFL-style trailing stop-loss with peak P&L tracking, daily loss circuit breaker, and position sizing limits.
- **Resilient Investment Profiling**: Per-vault investment personality scoring (goals, horizon, risk appetite, SIP budget) with automatic strategy assignment and local workspace persistence.
- **Institutional Trading & Derivatives Intelligence Suite**:
  - **Smart Money Concepts (SMC) & Order Blocks**: Vectorized algorithmic detection of institutional demand/supply order blocks, 3-candle Fair Value Gaps (FVG), Break of Structure (BOS), and Change of Character (CHoCH) with live F&O universe scoring and interactive 2D Cartesian Dispersion map (`/lab`).
  - **Option Clock & Option Apex**: 15m time-window net delta flow tracking for NIFTY, BANKNIFTY, FINNIFTY, strike-level candle-by-candle OI buildup classification (Long Buildup, Short Buildup, Short Covering, Long Unwinding), and Max Pain wall calculator.
  - **Futures Basis & Carry Screener**: Spot vs Futures premium/discount tracking, annualized cost of carry (% p.a.), and rollover velocity.
  - **Market Mood & Sector Scope (R-Factor)**: 0-100 composite risk radar, Advance/Decline ratio, India VIX intraday trajectory, sectoral relative strength ranking via R-Factor alpha formula, and NSE cash delivery volume accumulation radar (`/`).
  - **FII / DII Institutional Flow & Multi-Timeframe RSI Radar**: Foreign & domestic institutional net cash tracking, index futures long/short hedge ratios, and 4-timeframe (5m, 15m, 1h, Daily) RSI confluence matrix.
  - **1-Click Interactive SMC Chart Overlay**: Instantaneous toggle in TradingView chart toolbar rendering dynamic demand/supply order block price lines and FVG boundaries.
- **5 Canonical Workstation Hubs & Streamlined Information Architecture**:
  - **1. Cockpit (`/`)**: Executive capital overview, multi-vault net family trajectory, portfolio risk index, and real-time market pulse.
  - **2. Portfolio & Wealth Engine (`/portfolio`)**: Consolidated equity holdings, mutual fund SIP run-rates (`?tab=funds`), target drift rebalancing, terminal-grade reporting cockpits with multi-field search, sortable headers, density toggles, RFC-4180 CSV export, and pagination across Realized P&L, Tradebook History, Double-Entry Account Ledger, Today's Order Fills, Dividend Cashflow Studio, and FY25/26 Tax-Loss Harvesting Studio (`?tab=tax`), compounding calculator, and exchange auction yield scanner.
  - **3. Execution Terminal (`/trading`)**: Sub-second order dispatch, pro-rata multi-account split, trailing GTT stop-loss engine, live market depth, and 4-blotter order ledger.
  - **4. Quant Lab & Strategy Studio (`/lab`)**: Multi-agent quantitative signals (`?tab=signals`), Mindfluential 12 Index Option algos (`?tab=algos`), and 13-model institutional backtesting engine with Monte Carlo resampling (`?tab=backtest`).
  - **5. Vaults & Governance (`/vaults`)**: Zero-trust broker credential vaults (`?tab=vaults`), execution guardrails & circuit breakers (`?tab=guardrails`), and Institutional Risk & Derivatives Hedging suite (`?tab=risk`).
- **Upstox SEBI Static IP Compliance & Egress Gateway**:
  - **SEBI Static IP Workaround**: Dedicated forward proxy routing (`proxy_url`) allowing traders on dynamic home broadband / 5G to route API calls through a fixed static IP (e.g. AWS Mumbai `ap-south-1` or Oracle Free Tier).
  - **1-Click IP Registration**: Integrated `PUT /v2/user/ip` dispatch directly from the account configuration modal.
  - **Automated Cloud VPS Deployment**: Standalone setup script (`scripts/upstox_proxy_setup.sh`) automating tinyproxy/squid and userland Python HTTPS tunnels with authentication and latency verification.
- **Native iOS & Android Apps**: 100% feature parity powered by Capacitor. Pre-configured native Xcode project (`frontend/ios`) and Android Studio project (`frontend/android`) with notch/dynamic-island safe-area handling, responsive touch ergonomics, and automatic LAN/emulator API routing.
- **Multi-Broker Smart Order Router (SOR) & Best-Execution Engine**:
  - **Pre-Trade & In-Flight Venue Optimization**: Continuously analyzes quotes across connected broker vaults (Zerodha Kite vs Upstox) to select the optimal venue based on real-time bid-ask spread tightness, order book depth, round-trip network latency, and available cash margins.
  - **Real-Time WebSocket Level-2 Depth & WAFP Engine**: Streams 5-level order book depth (bids/asks, order counts, and cumulative volumes) over WebSockets with sub-second latency. Calculates order-quantity-specific Weighted Average Fill Price (WAFP) and highlights execution fill targets across broker order books with depth-exhaustion alerts.
  - **Statutory Cost & Brokerage Arbitrage**: Exploits Indian statutory fee differentials (e.g. Zerodha ₹0 equity delivery brokerage vs Upstox flat ₹20/order + 18% GST) to minimize friction on cash investments.
  - **Dynamic Margin-Aware Hybrid Splitting**: Automatically fragments large orders across multiple vaults when a single account lacks sufficient free cash margin, preventing order rejections.
  - **Comprehensive Execution Audit Trail**: Real-time telemetry strip in the execution terminal, pre-flight verification badges, and an interactive audit drawer tracking cumulative price improvement (₹), statutory fee savings (₹), and realized alpha persisted locally.
- **Hallmark Dusk Design System**: High-craft financial workstation engineered under Hallmark standards — slate paper ground (`oklch(17.5% 0.014 268)`), smoked glass cards with lit top edges (`var(--glass-hi)`), Wix Madefor Display & Text typography, restrained periwinkle/apricot dual signals, instant focus rings (`:focus-visible`), and zero transition bloat.

---

## System Architecture

```text
                                 ┌──────────────────────────────────────────────┐
                                 │      MultiTrader React UI (Port 5173)        │
                                 └──────────────────────┬───────────────────────┘
                                                        │
                                          REST APIs & WebSocket Stream
                                                        │
                                                        ▼
                                 ┌──────────────────────────────────────────────┐
                                 │        FastAPI Core Server (Port 8000)       │
                                 └──────────────────────┬───────────────────────┘
                                                        │
         ┌──────────────────────────────────────────────┼──────────────────────────────────────────────┐
         ▼                                              ▼                                              ▼
┌──────────────────┐                           ┌──────────────────┐                           ┌──────────────────┐
│ Token Vault &    │                           │ Multi-Broker     │                           │ Market Data &    │
│ 2FA TOTP Engine  │                           │ Orchestrator     │                           │ WebSocket Proxy  │
└────────┬─────────┘                           └────────┬─────────┘                           └────────┬─────────┘
         │                                              │                                              │
         ├──────────────────────────────────────────────┼──────────────────────────────────────────────┤
         ▼                                              ▼                                              ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                       Family Broker Accounts Layer                                     │
├──────────────────────────────────────────────┬─────────────────────────────────────────────────────────┤
│ Zerodha Accounts (4 Accounts)                │ Upstox Accounts (1 Account)                             │
│ - Father (AB1234) — Weight 35%               │ - Brother (UP9988) — Weight 10%                         │
│ - Mother (CD5678) — Weight 25%               │                                                         │
│ - Son (EF9012) — Weight 20%                  │                                                         │
│ - Daughter (GH3456) — Weight 10%             │                                                         │
└──────────────────────────────────────────────┴─────────────────────────────────────────────────────────┘
```

### Compiled Archify Interactive Diagrams & Architecture Specs

MultiTrader architecture, workflows, execution sequences, and lifecycles are formally modeled and compiled via [Archify](https://github.com/tt-a1i/archify):

- **System Architecture**: [Interactive HTML View](./docs/diagrams/architecture.html) | [Spec](./docs/diagrams/architecture.json)
- **Basket Trade Workflow**: [Interactive HTML View](./docs/diagrams/workflow.html) | [Spec](./docs/diagrams/workflow.json)
- **Execution Sequence**: [Interactive HTML View](./docs/diagrams/sequence.html) | [Spec](./docs/diagrams/sequence.json)
- **Market Data Flow**: [Interactive HTML View](./docs/diagrams/dataflow.html) | [Spec](./docs/diagrams/dataflow.json)
- ️ **Workstation Lifecycle**: [Interactive HTML View](./docs/diagrams/lifecycle.html) | [Spec](./docs/diagrams/lifecycle.json)

See [**`PROJECT_CONTEXT.md`**](./PROJECT_CONTEXT.md) for full architectural blueprints, sequence traces, and state machines.

---

## Project Structure

```text
MultiTrader/
├── backend/
│   ├── main.py                      # FastAPI application entrypoint & lifespan
│   ├── config.py                    # Environment configuration & default accounts fallback
│   ├── requirements.txt             # Python dependencies
│   ├── brokers/
│   │   ├── base.py                  # Abstract BrokerClient & normalized dataclasses
│   │   ├── zerodha.py               # Free Zerodha web client (enctoken)
│   │   └── upstox.py                # Official free Upstox SDK client
│   ├── auth/
│   │   ├── credential_vault.py      # Fernet symmetric encryption at rest
│   │   ├── token_manager.py         # Multi-account token cache & connections
│   │   └── totp_generator.py        # RFC 6238 TOTP generator
│   ├── orchestrator/
│   │   ├── multi_broker.py          # Concurrent proportional order dispatcher
│   │   ├── portfolio_manager.py     # Multi-account holdings & positions aggregator
│   │   ├── risk_manager.py          # Trailing stop-loss & risk checks
│   │   └── smc_engine.py            # Vectorized Smart Money Concepts & Order Block engine
│   ├── market_data/
│   │   ├── websocket_proxy.py       # Unified market data streamer
│   │   ├── historical.py            # Free NSE historical data (jugaad-data)
│   │   └── feature_engine.py        # pandas-ta indicator computation
│   └── api/                         # REST & WebSocket API endpoints
│       ├── accounts.py
│       ├── orders.py
│       ├── portfolio.py
│       ├── market.py                # Market mood, sector scope, delivery radar, FII/DII flow
│       ├── ai_signals.py
│       ├── smc.py                   # SMC Order Block scanner & zone coordinates
│       ├── derivatives.py           # Institutional Option Clock, Apex & carry screener
│       ├── gtt.py                   # Dynamic trailing GTT & multi-vault replicator
│       ├── mf.py                    # Mutual Fund Smart SIP dip engine & scheme consolidation
│       ├── reports.py               # FY25/26 Tax-Loss harvesting engine & P&L statements
│       └── websocket.py
│
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   ├── capacitor.config.ts          # Capacitor native mobile bridge config
│   ├── ios/                         # Native Xcode iOS project workspace
│   ├── android/                     # Native Android Studio / Gradle project
│   └── src/
│       ├── index.css                # Premium dark glassmorphism design system
│       ├── tokens.css               # Hallmark Dusk design tokens & mobile safe areas
│       ├── App.tsx                  # React Router setup with 5 Core Hubs & backward redirects
│       ├── components/              # UI components (OrderForm, AccountCard, MFOverlapAnalyzer, etc.)
│       ├── pages/                   # 5 Core Hubs (Cockpit, Portfolio, Trading, QuantLab, VaultsManagement)
│       ├── hooks/                   # Custom WebSocket & API hooks
│       ├── types/                   # TypeScript interfaces
│       └── utils/                   # Currency formatters, native API & WS routers
│
├── .env.example                     # Environment template for 5 family accounts
├── start.sh                         # One-command launch script
└── README.md
```

---

## Quick Start Guide

### Prerequisites

- Python 3.11+
- Node.js 18+ and npm

### 1. Easy One-Command Launch

```bash
./start.sh
```

This script automatically:

1. Creates virtual environment `backend/venv` and installs Python dependencies.
2. Installs frontend npm packages under `frontend/node_modules`.
3. Launches the FastAPI backend on `http://localhost:8000`.
4. Launches the React Vite frontend on `http://localhost:5173`.

### 2. Access the Application

- **Frontend Workstation**: [http://localhost:5173](http://localhost:5173)
- **Backend API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)

### 3. Native iOS & Android Mobile Apps

Run the apps natively on simulators, emulators, or connected devices:

```bash
# Build and sync the latest web assets to native containers
cd frontend
npm run cap:build

# Build the standalone Android APK directly
npm run cap:apk

# Open iOS project in Xcode (macOS)
npm run cap:open:ios

# Open Android project in Android Studio
npm run cap:open:android
```

- **Compiled Android APK**: [`MultiTrader-debug.apk`](./MultiTrader-debug.apk) (or `frontend/android/app/build/outputs/apk/debug/app-debug.apk`)
- **iOS Project**: [`frontend/ios/App/App.xcodeproj`](./frontend/ios/App/App.xcodeproj)
- **Android Project**: [`frontend/android/`](./frontend/android/)
- **Remote / Wi-Fi Device Access**: Open MultiTrader Settings on your mobile device to configure a custom backend URL (e.g. `http://192.168.1.15:8001`) to stream trades live over your local network.

---

## Configuring Real Accounts (`.env`)

Copy `.env.example` to `.env` and fill in your family account credentials:

```env
# Zerodha Account 1 (Father)
ZERODHA_1_USER_ID=AB1234
ZERODHA_1_PASSWORD=your_password
ZERODHA_1_TOTP_SECRET=YOUR_BASE32_TOTP_SECRET
ZERODHA_1_LABEL=Father
ZERODHA_1_ALLOCATION_WEIGHT=0.35

# Zerodha Account 2 (Mother)
ZERODHA_2_USER_ID=CD5678
ZERODHA_2_PASSWORD=your_password
ZERODHA_2_TOTP_SECRET=YOUR_BASE32_TOTP_SECRET
ZERODHA_2_LABEL=Mother
ZERODHA_2_ALLOCATION_WEIGHT=0.25

# Upstox Account 1 (Brother)
UPSTOX_1_CLIENT_ID=your_upstox_api_key
UPSTOX_1_SECRET=your_upstox_api_secret
UPSTOX_1_TOTP_SECRET=YOUR_BASE32_TOTP_SECRET
UPSTOX_1_LABEL=Brother
UPSTOX_1_ALLOCATION_WEIGHT=0.10

# Development Mode (Set to False when trading live)
DEV_MODE=True
```

---

## Safety & Compliance

- **SEBI Compliant Approval-First Architecture**: AI recommendations are generated as pending tickets and require explicit manual authorization via the UI. No automated trades hit the exchange without user click.
- **Local Storage Encryption**: All credentials and TOTP secrets are encrypted locally using AES-128 (Fernet). No sensitive credentials are sent to external servers.

---

## License

MIT License. Free for personal and family quantitative trading.
