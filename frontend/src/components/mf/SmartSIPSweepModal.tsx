import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import * as d3 from 'd3';
import { 
  X, 
  TrendingUp, 
  ShieldCheck, 
  ArrowRight, 
  CheckCircle2, 
  AlertTriangle, 
  Loader2, 
  Check
} from 'lucide-react';
import { Account, SIPItem } from '../../types';
import { AccountAvatar } from '../common/AccountAvatar';
import { formatCurrency, resolveSipFundDisplay } from '../../utils/formatters';
import { executeSmartSIPSweep, fetchSipSweepAdvisor, SipSweepAdvisorResponse, SmartEtfEvaluation } from '../../utils/api';
import { SectionHelpButton } from '../common/SectionHelpModal';
import './SmartSIPSweepModal.css';

export interface IndexETFOption {
  symbol: string;
  name: string;
  category: string;
  ter: number; // Total Expense Ratio %
  trackingError: string;
  aum: string;
}

export const POPULAR_INDEX_ETFS: IndexETFOption[] = [
  {
    symbol: 'NIFTYBEES',
    name: 'Nippon India Nifty 50 BeES ETF',
    category: 'Large Cap (India Top 50)',
    ter: 0.04,
    trackingError: '0.03%',
    aum: '₹32,400 Cr'
  },
  {
    symbol: 'JUNIORBEES',
    name: 'Nippon India Nifty Next 50 Junior BeES',
    category: 'Next 50 (Large-Mid Cap)',
    ter: 0.12,
    trackingError: '0.06%',
    aum: '₹6,800 Cr'
  },
  {
    symbol: 'MID150BEES',
    name: 'Mirae Asset Nifty Midcap 150 ETF',
    category: 'Mid Cap (Top 150 Midcaps)',
    ter: 0.05,
    trackingError: '0.05%',
    aum: '₹3,200 Cr'
  },
  {
    symbol: 'MON100',
    name: 'Motilal Oswal Nasdaq 100 ETF',
    category: 'US Mega-Cap Tech / Global',
    ter: 0.58,
    trackingError: '0.12%',
    aum: '₹7,500 Cr'
  }
];

export interface SmartSIPSweepModalProps {
  isOpen: boolean;
  onClose: () => void;
  sip: SIPItem | null;
  accounts: Account[];
  embedded?: boolean;
  initialTargetEtf?: {
    symbol: string;
    name: string;
    category?: string;
    ter?: number;
  } | null;
  onSuccess?: (res: any) => void;
}

export const SmartSIPSweepModal: React.FC<SmartSIPSweepModalProps> = ({
  isOpen,
  onClose,
  sip,
  accounts,
  embedded = false,
  initialTargetEtf = null,
  onSuccess
}) => {
  const [selectedSweepMode, setSelectedSweepMode] = useState<'ETF' | 'VAULT'>('ETF');
  const [selectedEtfSymbol, setSelectedEtfSymbol] = useState<string>('NIFTYBEES');
  const [selectedVaultId, setSelectedVaultId] = useState<string>('');
  const [pauseSourceSip, setPauseSourceSip] = useState(true);
  const [expectedCagr, setExpectedCagr] = useState<number>(12.0);
  const [sourceExpenseRatio, setSourceExpenseRatio] = useState<number>(0);

  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<any | null>(null);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const [advisorData, setAdvisorData] = useState<SipSweepAdvisorResponse | null>(null);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [showAuditMath, setShowAuditMath] = useState(false);
  const [constituentFilter, setConstituentFilter] = useState<'all' | 'shared' | 'mf_only' | 'etf_only'>('all');
  const [hoveredTriggerIdx, setHoveredTriggerIdx] = useState<number | null>(null);

  // Initialize vault selection
  useEffect(() => {
    if (accounts.length > 0 && !selectedVaultId) {
      setSelectedVaultId(accounts[0].id);
    }
  }, [accounts, selectedVaultId]);

  // Reset modal state & fetch intelligent ETF matching / valuation advisor on open
  useEffect(() => {
    if (!isOpen || !sip) return;
    const controller = new AbortController();
    setExecutionResult(null);
    setExecutionError(null);
    setIsExecuting(false);
    if (initialTargetEtf?.symbol) {
      setSelectedSweepMode('ETF');
      setSelectedEtfSymbol(initialTargetEtf.symbol);
    }
    const fd = resolveSipFundDisplay(sip);
    setSourceExpenseRatio(0);
    const amt = sip.installment_amount ?? (sip as any).installmentAmount ?? 5000;
    const isin = sip.tradingsymbol || (sip as any).isin || '';
    setAdvisorLoading(true);
    fetchSipSweepAdvisor(fd.displayName, amt, null, isin, controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !res) return;
        setAdvisorData(res);
        if (typeof res?.source_ter === 'number' && res.source_ter >= 0) {
          setSourceExpenseRatio(res.source_ter);
        }
        if (!initialTargetEtf?.symbol && res?.matched_etf_symbol) {
          setSelectedEtfSymbol(res.matched_etf_symbol);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setAdvisorData(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAdvisorLoading(false);
      });
    return () => controller.abort();
  }, [isOpen, sip, initialTargetEtf?.symbol]);

  // Lock body scroll
  useEffect(() => {
    if (!isOpen || embedded) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = orig;
    };
  }, [isOpen, embedded]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen || embedded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExecuting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, embedded, isExecuting, onClose]);

  const etfCatalog: SmartEtfEvaluation[] = useMemo(() => {
    const base: SmartEtfEvaluation[] =
      advisorData?.etfs && advisorData.etfs.length > 0
        ? advisorData.etfs
        : POPULAR_INDEX_ETFS.map(e => ({
            ...e,
            ltp: 0,
            fair_value_est: 0,
            mispricing_pct: 0,
            valuation_status: 'FAIR_VALUE' as const,
            est_slippage_pct: 0.05,
            net_year1_edge_pct: Math.max(0, sourceExpenseRatio - e.ter - 0.05),
            avg_daily_turnover_cr: 0,
          }));
    if (
      initialTargetEtf?.symbol &&
      !base.some(e => e.symbol === initialTargetEtf.symbol)
    ) {
      const targetTer = initialTargetEtf.ter ?? 0.3;
      return [
        {
          symbol: initialTargetEtf.symbol,
          name: initialTargetEtf.name,
          category: initialTargetEtf.category || 'Smart Beta Factor ETF',
          ter: targetTer,
          trackingError: '0.05%',
          aum: 'Smart Beta ETF',
          ltp: 0,
          fair_value_est: 0,
          mispricing_pct: 0,
          valuation_status: 'FAIR_VALUE',
          est_slippage_pct: 0.05,
          net_year1_edge_pct: Math.max(0, sourceExpenseRatio - targetTer - 0.05),
          avg_daily_turnover_cr: 0,
        },
        ...base,
      ];
    }
    return base;
  }, [advisorData, sourceExpenseRatio, initialTargetEtf]);

  const activeEtf = useMemo(() => {
    return etfCatalog.find(e => e.symbol === selectedEtfSymbol) || etfCatalog[0];
  }, [etfCatalog, selectedEtfSymbol]);

  const monthlyAmount = useMemo(() => {
    if (!sip) return 5000;
    const amt = sip.installment_amount ?? (sip as any).installmentAmount ?? 5000;
    if (sip.frequency?.toUpperCase() === 'WEEKLY') {
      return amt * 4.33;
    }
    return amt;
  }, [sip]);

  const targetExpenseRatio = useMemo(() => {
    return selectedSweepMode === 'ETF' ? activeEtf.ter : 0.0;
  }, [selectedSweepMode, activeEtf]);

  const terDelta = useMemo(() => {
    return Math.max(0, sourceExpenseRatio - targetExpenseRatio);
  }, [sourceExpenseRatio, targetExpenseRatio]);

  const annualSavings = useMemo(() => {
    return (monthlyAmount * 12 * terDelta) / 100;
  }, [monthlyAmount, terDelta]);

  // Compounding math: 3Y, 5Y, 10Y
  const projections = useMemo(() => {
    const calc = (years: number, ter: number) => {
      const netCagr = Math.max(0.01, (expectedCagr - ter) / 100);
      const monthlyRate = Math.pow(1 + netCagr, 1 / 12) - 1;
      const months = years * 12;
      const invested = monthlyAmount * months;
      const corpus = monthlyRate > 0 
        ? monthlyAmount * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate)
        : invested;
      return { invested, corpus };
    };

    return [3, 5, 10].map(years => {
      const base = calc(years, sourceExpenseRatio);
      const sweep = calc(years, targetExpenseRatio);
      const wealthGain = sweep.corpus - base.corpus;
      return {
        years,
        invested: base.invested,
        baseCorpus: base.corpus,
        sweepCorpus: sweep.corpus,
        wealthGain,
        wealthGainPct: ((wealthGain / base.corpus) * 100)
      };
    });
  }, [monthlyAmount, expectedCagr, sourceExpenseRatio, targetExpenseRatio]);

  // Smart SIP Dip-Boost Trigger Timeline (D3.js) derived strictly from real SIP & advisor data
  const dipBoostTimeline = useMemo(() => {
    if (!sip) return null;
    const rawNextDate = sip.next_trigger_date || (sip as any).nextTriggerDate;
    const rawInstallment = Number(sip.installment_amount ?? (sip as any).installmentAmount ?? 0);
    if (!rawNextDate || !(rawInstallment > 0)) return null;

    const startDate = new Date(rawNextDate);
    if (Number.isNaN(startDate.getTime())) return null;

    const freq = String(sip.frequency || 'MONTHLY').toUpperCase();
    const hasLiveEtfQuote = selectedSweepMode === 'ETF' && activeEtf.ltp > 0;
    const liveMispricing = hasLiveEtfQuote ? Number(activeEtf.mispricing_pct || 0) : 0;

    interface TimelinePoint {
      idx: number;
      date: Date;
      baseAmount: number;
      boostedAmount: number;
      triggerPct: number;
      isDipBoost: boolean;
      isOverpriced: boolean;
      triggerLabel: string;
    }

    const points: TimelinePoint[] = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(startDate.getTime());
      if (freq === 'WEEKLY') {
        d.setDate(d.getDate() + i * 7);
      } else if (freq === 'QUARTERLY') {
        d.setMonth(d.getMonth() + i * 3);
      } else {
        d.setMonth(d.getMonth() + i);
      }

      const isFirst = i === 0;
      const triggerPct = isFirst && hasLiveEtfQuote ? liveMispricing : 0;
      const isDipBoost =
        isFirst &&
        hasLiveEtfQuote &&
        (activeEtf.valuation_status === 'DISCOUNT_GLITCH' || triggerPct <= -0.5);
      const isOverpriced =
        isFirst &&
        hasLiveEtfQuote &&
        (activeEtf.valuation_status === 'OVERVALUED_PREMIUM' || triggerPct >= 0.5);

      const boostPct = (isDipBoost ? Math.abs(triggerPct) : 0) + terDelta;
      const boostedAmount = Math.round(rawInstallment * (1 + boostPct / 100));

      let triggerLabel = `Scheduled Sweep · +${terDelta.toFixed(2)}% TER Edge`;
      if (isFirst && hasLiveEtfQuote) {
        if (triggerPct < 0) {
          triggerLabel = `Discount ${triggerPct.toFixed(2)}% vs FV · +${terDelta.toFixed(2)}% TER`;
        } else if (triggerPct > 0) {
          triggerLabel = `Premium +${triggerPct.toFixed(2)}% vs FV · +${terDelta.toFixed(2)}% TER`;
        } else {
          triggerLabel = `Fair Value (0.00%) · +${terDelta.toFixed(2)}% TER`;
        }
      }

      return {
        idx: i,
        date: d,
        baseAmount: rawInstallment,
        boostedAmount,
        triggerPct,
        isDipBoost,
        isOverpriced,
        triggerLabel,
      };
    });

    const width = 640;
    const height = 210;
    const margin = { top: 20, right: 24, bottom: 32, left: 66 };

    const xExtent = d3.extent(points, p => p.date) as [Date, Date];
    const xScale = d3.scaleTime().domain(xExtent).range([margin.left, width - margin.right]);

    const minVal = Math.min(rawInstallment, d3.min(points, p => p.boostedAmount) ?? rawInstallment);
    const maxVal = Math.max(rawInstallment, d3.max(points, p => p.boostedAmount) ?? rawInstallment);
    const pad = Math.max(rawInstallment * 0.015, (maxVal - minVal) * 0.35);

    const yScale = d3
      .scaleLinear()
      .domain([Math.max(0, minVal - pad * 0.4), maxVal + pad])
      .range([height - margin.bottom, margin.top])
      .nice();

    const lineGen = d3
      .line<TimelinePoint>()
      .x(p => xScale(p.date))
      .y(p => yScale(p.boostedAmount))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<TimelinePoint>()
      .x(p => xScale(p.date))
      .y0(yScale(rawInstallment))
      .y1(p => yScale(p.boostedAmount))
      .curve(d3.curveMonotoneX);

    return {
      width,
      height,
      margin,
      rawInstallment,
      points,
      xScale,
      yScale,
      yTicks: yScale.ticks(4),
      linePath: lineGen(points) || '',
      areaPath: areaGen(points) || '',
      formatShortDate: d3.timeFormat('%d %b'),
      formatFullDate: d3.timeFormat('%d %b %Y'),
    };
  }, [sip, selectedSweepMode, activeEtf, terDelta]);

  const handleExecute = async () => {
    if (!sip || isExecuting) return;
    setIsExecuting(true);
    setExecutionError(null);
    try {
      const sipId = sip.sip_id || (sip as any).sipId || 'SIP-UNKNOWN';
      const fundDisplay = resolveSipFundDisplay(sip);
      const fundSymbol = fundDisplay.displaySymbol || sip.tradingsymbol || (sip as any).symbol || 'MF-SCHEME';
      const fundName = fundDisplay.displayName;
      const accId = sip.account_id || (sip as any).accountId || 'ALL';

      const res = await executeSmartSIPSweep({
        source_sip_id: sipId,
        source_fund_symbol: fundSymbol,
        source_fund_name: fundName,
        monthly_amount: monthlyAmount,
        action: selectedSweepMode === 'ETF' ? 'SWEEP_TO_ETF' : 'SWEEP_TO_VAULT',
        target_symbol: selectedSweepMode === 'ETF' ? activeEtf.symbol : `VAULT:${selectedVaultId}`,
        target_name: selectedSweepMode === 'ETF' ? activeEtf.name : `Vault Allocation (${selectedVaultId})`,
        target_account_id: selectedSweepMode === 'ETF' ? accId : selectedVaultId,
        pause_source: pauseSourceSip,
        expected_cagr: expectedCagr,
        source_expense_ratio: sourceExpenseRatio,
        target_expense_ratio: targetExpenseRatio,
        account_id: accId
      });

      setExecutionResult(res);
      if (onSuccess) {
        onSuccess(res);
      }
    } catch (err: any) {
      setExecutionError(err?.message || 'Failed to execute Smart SIP Sweep. Please verify broker connectivity.');
    } finally {
      setIsExecuting(false);
    }
  };

  if (!isOpen || !sip) return null;

  const fundDisplay = resolveSipFundDisplay(sip);
  const fundName = fundDisplay.displayName;
  const sipId = sip.sip_id || (sip as any).sipId || 'N/A';
  const brokerName = sip.broker || 'ZERODHA';

  const containerBody = (
      <div role="presentation" className="sip-sweep-container" style={embedded ? { maxWidth: '100%', maxHeight: 'none', boxShadow: 'none' } : undefined} onClick={e => e.stopPropagation()}>
        {/* ── Modal Header ── */}
        <div className="sip-sweep-header">
          <div className="sip-sweep-title-stack">
            <div className="sip-sweep-badge-row">
              <span className="sip-sweep-pill-badge amber">
                <TrendingUp size={11} /> SMART SIP SWEEP ROUTER
              </span>
              <span className="sip-sweep-pill-badge cyan">
                <ShieldCheck size={11} /> ZERO EXPENSE DRAG
              </span>
            </div>
            <h2 id="sip-sweep-title" className="sip-sweep-title">
              SIP Pause &amp; Direct Reallocation Router
            </h2>
            <div className="sip-sweep-meta-sub">
              <span>Source Commitment: <strong>{formatCurrency(monthlyAmount)}/mo</strong></span>
              <span className="meta-dot">·</span>
              <span className="mono" title={sipId}>SIP #{String(sipId).slice(0, 8)}</span>
              <span className="meta-dot">·</span>
              <span>Vault: <strong>{sip.account_id || 'Primary'}</strong> ({brokerName})</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <SectionHelpButton guideKey="mfSweep" title="Smart SIP Sweep Guide" />
            {!embedded && (
            <button 
              type="button" 
              className="sip-sweep-close-btn" 
              onClick={onClose}
              disabled={isExecuting}
              aria-label="Close Smart SIP Sweep modal"
            >
              <X size={16} />
            </button>
            )}
          </div>
        </div>

        {/* ── Modal Body ── */}
        <div className="sip-sweep-body">
          {/* Execution Error Banner */}
          {executionError && (
            <div className="sip-sweep-alert error">
              <AlertTriangle size={16} />
              <div>
                <strong>Reallocation Error</strong>
                <p>{executionError}</p>
              </div>
            </div>
          )}

          {/* Results View */}
          {executionResult ? (
            <div className="sip-sweep-result-view">
              <div className="sip-sweep-result-banner success">
                <CheckCircle2 size={28} className="text-emerald" />
                <div>
                  <h3 className="result-heading">Smart SIP Sweep Executed Successfully</h3>
                  <p className="result-sub">
                    Source monthly outflow of {formatCurrency(monthlyAmount)} redirected to <strong>{executionResult.target_name}</strong>.
                  </p>
                </div>
              </div>

              {/* Annual Savings Trophy */}
              <div className="sip-sweep-savings-trophy">
                <div className="trophy-metric">
                  <span className="label">ANNUAL TER FEE ELIMINATED</span>
                  <span className="val text-amber mono">
                    +{formatCurrency(executionResult.annual_fee_savings)} / year
                  </span>
                </div>
                <div className="trophy-metric">
                  <span className="label">FEE DRAG REDUCTION</span>
                  <span className="val text-emerald mono">
                    -{executionResult.ter_savings_pct}% TER
                  </span>
                </div>
                <div className="trophy-metric">
                  <span className="label">10-YEAR COMPOUNDING BONUS</span>
                  <span className="val text-cyan mono">
                    +{formatCurrency(executionResult.projections?.[2]?.wealth_gain || 0)}
                  </span>
                </div>
              </div>

              {/* Receipt Box */}
              <div className="sip-sweep-receipt-card">
                <div className="receipt-row">
                  <span className="label">Source Scheme:</span>
                  <span className="val">{executionResult.source_fund_name}</span>
                </div>
                <div className="receipt-row">
                  <span className="label">Source SIP Status:</span>
                  <span className="val"><strong className="text-amber">{executionResult.pause_status}</strong></span>
                </div>
                <div className="receipt-row">
                  <span className="label">Redirected Target:</span>
                  <span className="val"><strong>{executionResult.target_symbol}</strong> ({executionResult.target_name})</span>
                </div>
                <div className="receipt-row">
                  <span className="label">Target Monthly Commitment:</span>
                  <span className="val mono">{formatCurrency(executionResult.monthly_reallocated_amount)}</span>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Source Scheme Overview Card */}
              <div className="sip-source-overview-card">
                <div className="source-top-row">
                  <div className="source-info">
                    <span className="source-label">ACTIVE OUTFLOW SOURCE</span>
                    <h3 className="source-fund-name">{fundName}</h3>
                    <div className="source-meta-tags">
                      <span className="tag mono">{sip.tradingsymbol || 'MF_SCHEME'}</span>
                      <span className="tag">{sip.frequency || 'MONTHLY'}</span>
                      <span className="tag">Installment: {formatCurrency(monthlyAmount)}</span>
                    </div>
                  </div>

                  <div className="source-ter-box">
                    <span className="ter-label">
                      {advisorData?.source_ter_is_live ? 'LIVE FACTSHEET TER' : 'EXPENSE RATIO (TER)'}
                    </span>
                    <div className="ter-input-wrap">
                      <input 
                        type="number" 
                        step="0.05"
                        min="0.1" 
                        max="3.0"
                        value={sourceExpenseRatio}
                        onChange={e => setSourceExpenseRatio(parseFloat(e.target.value) || 0)}
                        className="ter-input mono"
                        aria-label="Source fund expense ratio"
                      />
                      <span className="unit">%</span>
                    </div>
                    <span className="ter-sub">Active Fund Drag</span>
                  </div>
                </div>

                <div className="source-toggle-row">
                  <label className="source-checkbox-label">
                    <input 
                      type="checkbox" 
                      checked={pauseSourceSip}
                      onChange={e => setPauseSourceSip(e.target.checked)}
                      className="source-checkbox"
                    />
                    <span>Pause source SIP commitment immediately upon sweep (prevent duplicate cash outflow)</span>
                  </label>
                </div>
              </div>

              {/* Intelligent Sweep Advisor & Glitch Opportunity Banner */}
              {advisorLoading && !advisorData && (
                <div
                  style={{
                    background: 'rgba(0, 245, 212, 0.06)',
                    border: '1px solid rgba(0, 245, 212, 0.25)',
                    borderRadius: '10px',
                    padding: '10px 14px',
                    marginBottom: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '12px',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Loader2 size={14} className="spin" />
                  <span>Scanning live ETF iNAV, expense ratio, and market mispricing…</span>
                </div>
              )}
              {advisorData && (
                <div
                  style={{
                    background: advisorData.verdict === 'DO_NOT_SWEEP_OVERPRICED'
                      ? 'rgba(255, 42, 109, 0.10)'
                      : advisorData.verdict === 'KEEP_SPECIALIZED_MF'
                        ? 'rgba(255, 171, 0, 0.10)'
                        : 'rgba(0, 245, 212, 0.08)',
                    border: `1px solid ${
                      advisorData.verdict === 'DO_NOT_SWEEP_OVERPRICED'
                        ? 'rgba(255, 42, 109, 0.45)'
                        : advisorData.verdict === 'KEEP_SPECIALIZED_MF'
                          ? 'rgba(255, 171, 0, 0.45)'
                          : 'rgba(0, 245, 212, 0.35)'
                    }`,
                    borderRadius: '10px',
                    padding: '12px 14px',
                    marginBottom: '14px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                    <span className="mono" style={{
                      fontSize: '11.5px',
                      fontWeight: 800,
                      color: advisorData.verdict === 'DO_NOT_SWEEP_OVERPRICED'
                        ? 'var(--loss-red)'
                        : advisorData.verdict === 'KEEP_SPECIALIZED_MF'
                          ? 'var(--accent-amber)'
                          : 'var(--accent-cyan)',
                    }}>
                      {advisorData.verdict === 'DO_NOT_SWEEP_OVERPRICED'
                        ? `DO NOT SWEEP NOW: ${advisorData.matched_etf_symbol} OVERPRICED`
                        : advisorData.verdict === 'KEEP_SPECIALIZED_MF'
                          ? 'SPECIALIZED ALPHA WARNING: CONSIDER KEEPING MF'
                          : `MATCHED ETF: ${advisorData.matched_etf_symbol}`}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {advisorLoading && <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Scanning iNAV...</span>}
                      <button
                        type="button"
                        onClick={() => setShowAuditMath(v => !v)}
                        className="mono"
                        style={{
                          fontSize: '10.5px',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          border: '1px solid rgba(255,255,255,0.16)',
                          background: 'rgba(255,255,255,0.05)',
                          color: 'var(--text-primary)',
                          cursor: 'pointer',
                        }}
                      >
                        {showAuditMath ? 'Hide Overlap & Edge Math' : 'Show Overlap & Edge Math'}
                      </button>
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    {advisorData.advisor_reason}
                  </div>
                  {showAuditMath && activeEtf?.overlap_detail && (() => {
                    const od = activeEtf.overlap_detail;
                    const terSave = Math.max(0, sourceExpenseRatio - activeEtf.ter);
                    const premiumDrag = Math.max(0, activeEtf.mispricing_pct);
                    const totalDrag = premiumDrag + activeEtf.est_slippage_pct;
                    const breakEvenYears = terSave > 0 && totalDrag > 0 ? (totalDrag / terSave) : 0;
                    const sectorKeys = Array.from(new Set([...Object.keys(od.mf_sectors || {}), ...Object.keys(od.etf_sectors || {})]));

                    return (
                      <div className="audit-math-panel">
                        <div className="audit-math-header">
                          <span className="mono audit-math-title">
                            INTERNAL LOGIC &amp; OVERLAP BREAKDOWN · {activeEtf.symbol}
                          </span>
                          <span className="mono audit-math-formula">
                            Blend = 0.70 × Stock ({od.stock_cosine_pct}%) + 0.30 × Sector ({od.sector_cosine_pct}%) = {od.blended_similarity_pct}%
                          </span>
                        </div>

                        {/* 1. Year-1 Economic Edge Waterfall */}
                        <div className="audit-edge-grid">
                          <div className="audit-edge-cell">
                            <span className="audit-cell-lbl">TER Saving / Yr</span>
                            <span className="audit-cell-val mono text-emerald">+{terSave.toFixed(2)}%</span>
                            <span className="audit-cell-sub">{sourceExpenseRatio.toFixed(2)}% → {activeEtf.ter.toFixed(2)}%</span>
                          </div>
                          <div className="audit-edge-cell">
                            <span className="audit-cell-lbl">ETF Valuation</span>
                            <span className={`audit-cell-val mono ${activeEtf.mispricing_pct > 0 ? 'text-rose' : 'text-emerald'}`}>
                              {activeEtf.mispricing_pct > 0 ? `-${activeEtf.mispricing_pct.toFixed(2)}%` : `+${Math.abs(activeEtf.mispricing_pct).toFixed(2)}%`}
                            </span>
                            <span className="audit-cell-sub">
                              {activeEtf.mispricing_pct > 0 ? 'Premium' : 'Discount'} (₹{activeEtf.ltp} vs FV ₹{activeEtf.fair_value_est})
                            </span>
                          </div>
                          <div className="audit-edge-cell">
                            <span className="audit-cell-lbl">Est. Slippage</span>
                            <span className="audit-cell-val mono text-amber">-{activeEtf.est_slippage_pct.toFixed(2)}%</span>
                            <span className="audit-cell-sub">Turnover: ₹{activeEtf.avg_daily_turnover_cr} Cr/d</span>
                          </div>
                          <div className="audit-edge-cell highlight">
                            <span className="audit-cell-lbl">Net Year-1 Edge</span>
                            <span className={`audit-cell-val mono ${activeEtf.net_year1_edge_pct > 0 ? 'text-emerald' : 'text-rose'}`}>
                              {activeEtf.net_year1_edge_pct >= 0 ? '+' : ''}{activeEtf.net_year1_edge_pct.toFixed(2)}%
                            </span>
                            <span className="audit-cell-sub">
                              {breakEvenYears > 0 ? `Payback: ~${breakEvenYears.toFixed(1)} yrs` : 'Immediate positive edge'}
                            </span>
                          </div>
                        </div>

                        {/* 2. Constituents Breakdown (Shared + Remaining MF/ETF) & Sector Distribution */}
                        <div className="audit-detail-cols">
                          <div className="audit-subcard">
                            {(() => {
                              const sharedRows = (od.shared_stocks || []).map(s => ({
                                symbol: s.symbol,
                                mf_weight: s.mf_weight,
                                etf_weight: s.etf_weight,
                                kind: 'shared' as const,
                              }));
                              const sharedSet = new Set(sharedRows.map(s => s.symbol));
                              const mfOnlyRows = (
                                od.mf_only_stocks && od.mf_only_stocks.length > 0
                                  ? od.mf_only_stocks
                                  : (od.mf_top_holdings || []).filter(h => !sharedSet.has(h.symbol)).map(h => ({ symbol: h.symbol, mf_weight: h.weight, etf_weight: 0 }))
                              ).map(s => ({ ...s, kind: 'mf_only' as const }));
                              const etfOnlyRows = (
                                od.etf_only_stocks && od.etf_only_stocks.length > 0
                                  ? od.etf_only_stocks
                                  : (od.etf_top_holdings || []).filter(h => !sharedSet.has(h.symbol)).map(h => ({ symbol: h.symbol, mf_weight: 0, etf_weight: h.weight }))
                              ).map(s => ({ ...s, kind: 'etf_only' as const }));

                              const allRows = [...sharedRows, ...mfOnlyRows, ...etfOnlyRows];
                              const filteredRows =
                                constituentFilter === 'shared' ? sharedRows
                                : constituentFilter === 'mf_only' ? mfOnlyRows
                                : constituentFilter === 'etf_only' ? etfOnlyRows
                                : allRows;

                              return (
                                <>
                                  <div className="audit-subcard-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    <span>
                                      Constituents Breakdown ({sharedRows.length} Shared · {mfOnlyRows.length + etfOnlyRows.length} Remaining)
                                    </span>
                                    <div style={{ display: 'inline-flex', gap: '4px', flexWrap: 'wrap' }}>
                                      {([
                                        ['all', `All (${allRows.length})`],
                                        ['shared', `Shared (${sharedRows.length})`],
                                        ['mf_only', `MF Only (${mfOnlyRows.length})`],
                                        ['etf_only', `ETF Only (${etfOnlyRows.length})`],
                                      ] as const).map(([key, label]) => (
                                        <button
                                          key={key}
                                          type="button"
                                          onClick={() => setConstituentFilter(key)}
                                          style={{
                                            padding: '2px 7px',
                                            borderRadius: '6px',
                                            fontSize: '10px',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            border: constituentFilter === key ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
                                            background: constituentFilter === key ? 'var(--color-accent-soft, rgba(56,189,248,0.14))' : 'transparent',
                                            color: constituentFilter === key ? 'var(--accent-cyan)' : 'var(--text-muted)',
                                          }}
                                        >
                                          {label}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                  {filteredRows.length > 0 ? (
                                    <div style={{ maxHeight: '260px', overflowY: 'auto' }}>
                                      <table className="audit-mini-table mono mobile-card-table">
                                        <thead>
                                          <tr>
                                            <th>Symbol</th>
                                            <th>Scope</th>
                                            <th className="num">MF %</th>
                                            <th className="num">ETF %</th>
                                            <th className="num">Diff</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {filteredRows.map(s => {
                                            const diff = s.etf_weight - s.mf_weight;
                                            const badgeColor =
                                              s.kind === 'shared' ? 'var(--profit-green)'
                                              : s.kind === 'mf_only' ? 'var(--accent-amber)'
                                              : 'var(--accent-cyan)';
                                            const badgeLabel =
                                              s.kind === 'shared' ? 'SHARED'
                                              : s.kind === 'mf_only' ? 'MF ONLY'
                                              : 'ETF ONLY';
                                            return (
                                              <tr key={`${s.kind}-${s.symbol}`}>
                                                <td className="sym">{s.symbol}</td>
                                                <td data-label="Scope">
                                                  <span style={{ fontSize: '9.5px', fontWeight: 700, color: badgeColor }}>
                                                    {badgeLabel}
                                                  </span>
                                                </td>
                                                <td className="num" data-label="MF %">{s.mf_weight.toFixed(1)}%</td>
                                                <td className="num" data-label="ETF %">{s.etf_weight.toFixed(1)}%</td>
                                                <td className="num" data-label="Diff" style={{ color: s.kind === 'shared' && Math.abs(diff) <= 3 ? 'var(--profit-green)' : 'var(--accent-amber)' }}>
                                                  {diff >= 0 ? '+' : ''}{diff.toFixed(1)}%
                                                </td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                    </div>
                                  ) : (
                                    <div className="audit-empty-note">No constituents match the selected filter for {activeEtf.symbol}.</div>
                                  )}
                                </>
                              );
                            })()}
                          </div>

                          <div className="audit-subcard">
                            <div className="audit-subcard-title">
                              Sector Weight Comparison (Cosine {od.sector_cosine_pct}%)
                            </div>
                            <table className="audit-mini-table mono mobile-card-table">
                              <thead>
                                <tr>
                                  <th>Sector</th>
                                  <th className="num">MF %</th>
                                  <th className="num">ETF %</th>
                                </tr>
                              </thead>
                              <tbody>
                                {sectorKeys.slice(0, 6).map(sec => (
                                  <tr key={sec}>
                                    <td>{sec}</td>
                                    <td className="num" data-label="MF %">{(od.mf_sectors?.[sec] || 0).toFixed(1)}%</td>
                                    <td className="num" data-label="ETF %">{(od.etf_sectors?.[sec] || 0).toFixed(1)}%</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                  {advisorData.glitch_opportunities && advisorData.glitch_opportunities.length > 0 && (
                    <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--profit-green)' }}>
                        DISCOUNT / GLITCH OPPORTUNITIES:
                      </span>
                      {advisorData.glitch_opportunities.map(g => (
                        <button
                          key={g.symbol}
                          type="button"
                          onClick={() => { setSelectedSweepMode('ETF'); setSelectedEtfSymbol(g.symbol); }}
                          style={{
                            fontSize: '11px',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            border: '1px solid rgba(0, 245, 160, 0.4)',
                            background: 'rgba(0, 245, 160, 0.12)',
                            color: 'var(--profit-green)',
                            cursor: 'pointer',
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 700,
                          }}
                        >
                          {g.symbol} ({g.mispricing_pct}% vs Fair Val)
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Target Reallocation Strategy Selector */}
              <div className="sip-target-section">
                <div className="section-header-row">
                  <span className="section-title">
                    <ArrowRight size={13} className="text-cyan" /> Select Sweep Target Reallocation Strategy
                  </span>
                  <div className="sweep-mode-tabs">
                    <button 
                      type="button" 
                      className={`sweep-tab-btn ${selectedSweepMode === 'ETF' ? 'active' : ''}`}
                      onClick={() => setSelectedSweepMode('ETF')}
                    >
                      Low-Cost Index ETF (Recommended)
                    </button>
                    <button 
                      type="button" 
                      className={`sweep-tab-btn ${selectedSweepMode === 'VAULT' ? 'active' : ''}`}
                      onClick={() => setSelectedSweepMode('VAULT')}
                    >
                      Target Family Vault
                    </button>
                  </div>
                </div>

                {selectedSweepMode === 'ETF' ? (
                  /* ETF Selection Grid */
                  <div className="etf-selection-grid">
                    {etfCatalog.map(etf => {
                      const isSelected = selectedEtfSymbol === etf.symbol;
                      const isMatched = advisorData?.matched_etf_symbol === etf.symbol;
                      const expenseSaving = Math.max(0, sourceExpenseRatio - etf.ter);

                      return (
                        <div 
                          key={etf.symbol}
                          className={`etf-card ${isSelected ? 'selected' : ''}`}
                          onClick={() => setSelectedEtfSymbol(etf.symbol)}
                        >
                          <div className="etf-card-top">
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <strong className="etf-symbol mono">{etf.symbol}</strong>
                                {typeof etf.holdings_similarity_pct === 'number' && etf.holdings_similarity_pct > 0 && (
                                  <span className="mono" style={{ fontSize: '9.5px', padding: '1px 5px', borderRadius: '4px', background: 'rgba(139, 92, 246, 0.16)', color: '#c4b5fd', fontWeight: 700 }}>
                                    {etf.holdings_similarity_pct.toFixed(0)}% MATCH
                                  </span>
                                )}
                                {isMatched && advisorData?.verdict === 'MATCHED_ETF_FOUND' && (
                                  <span className="mono" style={{ fontSize: '9.5px', padding: '1px 5px', borderRadius: '4px', background: 'rgba(0, 245, 212, 0.16)', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                                    BEST FIT
                                  </span>
                                )}
                                {etf.valuation_status === 'DISCOUNT_GLITCH' && (
                                  <span className="mono" style={{ fontSize: '9.5px', padding: '1px 5px', borderRadius: '4px', background: 'rgba(0, 245, 160, 0.16)', color: 'var(--profit-green)', fontWeight: 700 }}>
                                    GLITCH {etf.mispricing_pct}%
                                  </span>
                                )}
                                {etf.valuation_status === 'OVERVALUED_PREMIUM' && (
                                  <span className="mono" style={{ fontSize: '9.5px', padding: '1px 5px', borderRadius: '4px', background: 'rgba(255, 42, 109, 0.16)', color: 'var(--loss-red)', fontWeight: 700 }}>
                                    PREMIUM +{etf.mispricing_pct}%
                                  </span>
                                )}
                              </div>
                              <div className="etf-category">{etf.category}</div>
                            </div>
                            <span className="etf-ter-pill mono">
                              {etf.ter}% TER
                            </span>
                          </div>

                          <div className="etf-name">{etf.name}</div>

                          {etf.ltp > 0 && (
                            <div className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '6px', display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                              <span>LTP: ₹{etf.ltp} (FV: ₹{etf.fair_value_est})</span>
                              <span>Slip: ~{etf.est_slippage_pct}%</span>
                            </div>
                          )}

                          <div className="etf-card-footer">
                            <span className="etf-meta">Net Yr1 Edge: {etf.net_year1_edge_pct >= 0 ? '+' : ''}{etf.net_year1_edge_pct}%</span>
                            <span className="etf-saving-tag text-emerald">
                              Save ~{expenseSaving.toFixed(2)}% fee/yr
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Vault Selection */
                  <div className="vault-selection-card">
                    <span className="vault-selector-label">
                      Select Target Family Account to Absorb Monthly Capital:
                    </span>
                    <div className="vault-options-grid">
                      {accounts.map(acc => {
                        const isSelected = selectedVaultId === acc.id;
                        return (
                          <div 
                            key={acc.id}
                            className={`vault-option-card ${isSelected ? 'selected' : ''}`}
                            onClick={() => setSelectedVaultId(acc.id)}
                          >
                            <AccountAvatar account={acc} size={28} />
                            <div>
                              <strong>{acc.label}</strong>
                              <div className="vault-acc-id mono">ID: {acc.id}</div>
                            </div>
                            {isSelected && <Check size={14} className="text-cyan checkmark" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Compounding Simulation Studio */}
              <div className="compounding-studio-card">
                <div className="compounding-header">
                  <div className="compounding-title">
                    <TrendingUp size={14} color="var(--accent-cyan)" />
                    <span>Compounding Wealth Delta Simulation Studio</span>
                  </div>

                  <div className="cagr-control-group">
                    <span className="cagr-label">Benchmark Market CAGR:</span>
                    <div className="cagr-preset-pills">
                      {[10, 12, 14].map(cagr => (
                        <button
                          key={cagr}
                          type="button"
                          className={`cagr-pill ${expectedCagr === cagr ? 'active' : ''}`}
                          onClick={() => setExpectedCagr(cagr)}
                        >
                          {cagr}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Savings Trophy Banner */}
                <div className="compounding-summary-strip">
                  <div className="summary-item">
                    <span className="sub">Annual Expense Savings</span>
                    <span className="main text-amber mono">
                      +{formatCurrency(annualSavings)} / year
                    </span>
                  </div>
                  <div className="summary-item">
                    <span className="sub">10-Year Fee Arbitrage Delta</span>
                    <span className="main text-emerald mono">
                      +{formatCurrency(projections[2].wealthGain)} ({projections[2].wealthGainPct.toFixed(1)}% extra corpus)
                    </span>
                  </div>
                </div>

                {/* Horizon Grid */}
                <div className="projections-horizon-grid">
                  {projections.map(p => (
                    <div key={p.years} className="horizon-card">
                      <div className="horizon-title mono">{p.years}-YEAR HORIZON</div>
                      <div className="horizon-invested">Invested: {formatCurrency(p.invested)}</div>
                      <div className="horizon-compare">
                        <div className="corpus-row">
                          <span className="corpus-label">Active Scheme (TER {sourceExpenseRatio}%):</span>
                          <span className="corpus-val mono">{formatCurrency(p.baseCorpus)}</span>
                        </div>
                        <div className="corpus-row highlight">
                          <span className="corpus-label">Index Sweep (TER {targetExpenseRatio}%):</span>
                          <span className="corpus-val text-emerald mono">{formatCurrency(p.sweepCorpus)}</span>
                        </div>
                      </div>
                      <div className="horizon-delta text-cyan mono">
                        Net Profit Delta: +{formatCurrency(p.wealthGain)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Smart SIP Dip-Boost Trigger Timeline (D3.js) */}
              <div className="dip-boost-timeline-card">
                <div className="dip-boost-header">
                  <div className="dip-boost-title-wrap">
                    <TrendingUp size={14} color="var(--accent-cyan)" />
                    <span className="dip-boost-title">Smart SIP Dip-Boost Trigger Timeline</span>
                  </div>
                  {dipBoostTimeline && (
                    <span
                      className={`dip-boost-status-pill mono ${
                        dipBoostTimeline.points[0]?.isDipBoost
                          ? 'dip'
                          : dipBoostTimeline.points[0]?.isOverpriced
                            ? 'premium'
                            : 'steady'
                      }`}
                    >
                      {dipBoostTimeline.points[0]?.isDipBoost
                        ? 'LIVE DIP TRIGGER'
                        : dipBoostTimeline.points[0]?.isOverpriced
                          ? 'PREMIUM CAUTION'
                          : 'TER ARBITRAGE SCHEDULE'}
                    </span>
                  )}
                </div>

                {!dipBoostTimeline ? (
                  <div className="dip-boost-empty">
                    Upcoming sweep schedule unavailable — no valid next trigger date on this SIP mandate.
                  </div>
                ) : (
                  <div className="dip-boost-chart-wrap" onMouseLeave={() => setHoveredTriggerIdx(null)}>
                    <svg
                      viewBox={`0 0 ${dipBoostTimeline.width} ${dipBoostTimeline.height}`}
                      className="dip-boost-svg"
                      role="img"
                      aria-label="Smart SIP Dip-Boost Trigger Timeline"
                    >
                      <defs>
                        <linearGradient id="dipBoostAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="var(--accent-cyan)" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>

                      {/* Horizontal Gridlines & Y-Axis Ticks */}
                      {dipBoostTimeline.yTicks.map((tick) => {
                        const y = dipBoostTimeline.yScale(tick);
                        return (
                          <g key={tick}>
                            <line
                              x1={dipBoostTimeline.margin.left}
                              x2={dipBoostTimeline.width - dipBoostTimeline.margin.right}
                              y1={y}
                              y2={y}
                              stroke="var(--border-subtle, rgba(255,255,255,0.08))"
                              strokeDasharray="3 3"
                            />
                            <text
                              x={dipBoostTimeline.margin.left - 8}
                              y={y + 3.5}
                              textAnchor="end"
                              className="dip-boost-axis-text mono"
                            >
                              {formatCurrency(tick)}
                            </text>
                          </g>
                        );
                      })}

                      {/* Base SIP Reference Line */}
                      <line
                        x1={dipBoostTimeline.margin.left}
                        x2={dipBoostTimeline.width - dipBoostTimeline.margin.right}
                        y1={dipBoostTimeline.yScale(dipBoostTimeline.rawInstallment)}
                        y2={dipBoostTimeline.yScale(dipBoostTimeline.rawInstallment)}
                        stroke="var(--text-muted, #8b949e)"
                        strokeOpacity={0.45}
                        strokeDasharray="5 4"
                      />

                      {/* Area & Line */}
                      <path d={dipBoostTimeline.areaPath} fill="url(#dipBoostAreaGrad)" />
                      <path
                        d={dipBoostTimeline.linePath}
                        fill="none"
                        stroke="var(--accent-cyan)"
                        strokeWidth={2.2}
                      />

                      {/* Hovered Vertical Guide */}
                      {hoveredTriggerIdx !== null && dipBoostTimeline.points[hoveredTriggerIdx] && (
                        <line
                          x1={dipBoostTimeline.xScale(dipBoostTimeline.points[hoveredTriggerIdx].date)}
                          x2={dipBoostTimeline.xScale(dipBoostTimeline.points[hoveredTriggerIdx].date)}
                          y1={dipBoostTimeline.margin.top}
                          y2={dipBoostTimeline.height - dipBoostTimeline.margin.bottom}
                          stroke="var(--accent-cyan)"
                          strokeOpacity={0.4}
                          strokeDasharray="2 2"
                        />
                      )}

                      {/* X-Axis Date Labels & Boosted Installment Markers */}
                      {dipBoostTimeline.points.map((pt) => {
                        const cx = dipBoostTimeline.xScale(pt.date);
                        const cy = dipBoostTimeline.yScale(pt.boostedAmount);
                        const isHovered = hoveredTriggerIdx === pt.idx;
                        const markerColor = pt.isDipBoost
                          ? 'var(--profit-green)'
                          : pt.isOverpriced
                            ? 'var(--loss-red)'
                            : 'var(--accent-cyan)';

                        return (
                          <g key={pt.idx}>
                            <text
                              x={cx}
                              y={dipBoostTimeline.height - 8}
                              textAnchor="middle"
                              className="dip-boost-axis-text mono"
                            >
                              {dipBoostTimeline.formatShortDate(pt.date)}
                            </text>
                            {pt.isDipBoost && (
                              <circle
                                cx={cx}
                                cy={cy}
                                r={9}
                                fill="none"
                                stroke="var(--profit-green)"
                                strokeOpacity={0.4}
                                strokeWidth={1.5}
                              />
                            )}
                            <circle
                              cx={cx}
                              cy={cy}
                              r={isHovered ? 6 : 4.5}
                              fill={markerColor}
                              stroke="var(--bg-card, #0d1117)"
                              strokeWidth={1.8}
                            />
                            <circle
                              cx={cx}
                              cy={cy}
                              r={14}
                              fill="transparent"
                              style={{ cursor: 'pointer' }}
                              tabIndex={0}
                              aria-label={`${dipBoostTimeline.formatFullDate(pt.date)}: ${formatCurrency(pt.boostedAmount)}`}
                              onMouseEnter={() => setHoveredTriggerIdx(pt.idx)}
                              onFocus={() => setHoveredTriggerIdx(pt.idx)}
                              onBlur={() => setHoveredTriggerIdx(null)}
                            />
                          </g>
                        );
                      })}
                    </svg>

                    {hoveredTriggerIdx !== null && dipBoostTimeline.points[hoveredTriggerIdx] && (() => {
                      const pt = dipBoostTimeline.points[hoveredTriggerIdx];
                      const deltaAmt = pt.boostedAmount - pt.baseAmount;
                      const leftPct = (dipBoostTimeline.xScale(pt.date) / dipBoostTimeline.width) * 100;
                      return (
                        <div
                          className="dip-boost-tooltip"
                          style={{
                            left: `${Math.min(82, Math.max(18, leftPct))}%`,
                          }}
                        >
                          <div className="dip-tooltip-date mono">
                            {dipBoostTimeline.formatFullDate(pt.date)}
                          </div>
                          <div className="dip-tooltip-metric">
                            {pt.triggerLabel}
                          </div>
                          <div className="dip-tooltip-amount mono">
                            Effective SIP: <strong>{formatCurrency(pt.boostedAmount)}</strong>
                            {deltaAmt > 0 && (
                              <span className="text-emerald"> (+{formatCurrency(deltaAmt)})</span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* ── Modal Footer ── */}
        <div className="sip-sweep-footer">
          <div className="footer-left">
            <span className="protection-note">
              <ShieldCheck size={13} className="text-cyan" />
              <span>Automated exchange mandate modification via Kite Coin API</span>
            </span>
          </div>

          <div className="footer-right">
            {executionResult ? (
              <button 
                type="button" 
                className="sip-btn-confirm finish" 
                onClick={onClose}
              >
                <Check size={14} /> Done &amp; Refresh SIPs
              </button>
            ) : (
              <>
                {!embedded && (
                <button 
                  type="button" 
                  className="sip-btn-cancel" 
                  onClick={onClose}
                  disabled={isExecuting}
                >
                  Cancel
                </button>
                )}
                <button 
                  type="button" 
                  className="sip-btn-confirm" 
                  onClick={handleExecute}
                  disabled={isExecuting}
                >
                  {isExecuting ? (
                    <>
                      <Loader2 size={14} className="spinning" />
                      <span>Executing Sweep...</span>
                    </>
                  ) : (
                    <>
                      <TrendingUp size={14} />
                      <span>Authorize Smart SIP Sweep</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
  );

  if (embedded) {
    return containerBody;
  }

  const modalContent = (
    <div className="sip-sweep-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="sip-sweep-title">
      {containerBody}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
