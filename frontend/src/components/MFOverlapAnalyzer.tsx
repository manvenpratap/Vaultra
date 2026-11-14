import { useState, useEffect } from 'react';
import {
  Layers, AlertTriangle, PieChart, Sparkles,
  CheckCircle2, TrendingUp,
  Info, RefreshCw, Filter, ShieldAlert,
  Briefcase, Zap, Clock, HelpCircle, Scale,
  Compass, Target, BarChart2
} from 'lucide-react';
import { fetchMFOverlapAnalysis, consolidateSchemes } from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import { SectionHelpModal } from './common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../content/sectionHelpData';
import { DirectConflictResolverModal } from './DirectConflictResolverModal';
import './MFOverlapAnalyzer.css';

interface MFOverlapAnalyzerProps {
  accountId?: string;
}

export function MFOverlapAnalyzer({ accountId = 'ALL' }: MFOverlapAnalyzerProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPair, setSelectedPair] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'matrix' | 'funds' | 'stocks' | 'sectors' | 'mcap' | 'observations'>('matrix');
  const [stockSearch, setStockSearch] = useState('');
  const [showDirectOnly, setShowDirectOnly] = useState(false);
  const [expandedStockSchemes, setExpandedStockSchemes] = useState<Record<string, boolean>>({});
  const [isConsolidating, setIsConsolidating] = useState(false);
  const [consolidationResult, setConsolidationResult] = useState<string | null>(null);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [conflictStock, setConflictStock] = useState<any | null>(null);
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
  const [sectorViewMode, setSectorViewMode] = useState<'unified' | 'delta' | 'direct' | 'mf'>('unified');
  const [expandedSectors, setExpandedSectors] = useState<Record<string, boolean>>({});
  const [selectedRiskProfile, setSelectedRiskProfile] = useState<'CONSERVATIVE' | 'MODERATE' | 'AGGRESSIVE'>('MODERATE');
  const [expandedMcapTiers, setExpandedMcapTiers] = useState<Record<string, boolean>>({});

  const handleConsolidate = async (pair: any) => {
    if (!pair) return;
    setIsConsolidating(true);
    setConsolidationResult(null);
    try {
      const res = await consolidateSchemes({
        source_fund_symbol: pair.fund_b_id || pair.fund_b_name,
        target_fund_symbol: pair.fund_a_id || pair.fund_a_name,
        source_fund_name: pair.fund_b_name,
        target_fund_name: pair.fund_a_name,
        redeem_all: true,
        redirect_sip: true,
        account_id: accountId
      });
      setConsolidationResult(res.message || 'Consolidation order routed successfully');
      setTimeout(() => setConsolidationResult(null), 6000);
    } catch (err: any) {
      setConsolidationResult('Failed to execute consolidation order: ' + (err.message || 'Unknown error'));
    } finally {
      setIsConsolidating(false);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchMFOverlapAnalysis(accountId);
      setData(res);
      if (res && res.pairwise_matrix && res.pairwise_matrix.length > 0) {
        const validPairs = res.pairwise_matrix.filter((p: any) => p.overlap_pct > 0 || p.common_stocks_count > 0);
        setSelectedPair(validPairs.length > 0 ? validPairs[0] : null);
      }
    } catch (err) {
      console.error('Error fetching MF overlap analysis:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [accountId]);

  if (loading) {
    return (
      <div className="mf-overlap-card" style={{ padding: '32px', textAlign: 'center' }}>
        <RefreshCw className="spin" size={24} style={{ color: 'var(--color-accent)', margin: '0 auto 12px' }} />
        <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
          Deconstructing mutual fund portfolios & calculating constituent overlap…
        </div>
      </div>
    );
  }

  if (!data || !data.funds || data.funds.length === 0) {
    return (
      <div className="mf-overlap-card" style={{ padding: '32px', textAlign: 'center' }}>
        <Layers size={32} style={{ color: 'var(--text-muted)', margin: '0 auto 12px', opacity: 0.5 }} />
        <h4 style={{ color: 'var(--text-primary)', marginBottom: '6px' }}>No Mutual Funds in Portfolio</h4>
        <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
          Connect mutual fund folios or add schemes to analyze underlying stock overlap and portfolio duplication.
        </p>
      </div>
    );
  }

  const {
    funds, pairwise_matrix, overlap_index, overlap_rating,
    underlying_stocks, underlying_sectors, unified_sectors,
    sector_rebalancing_blueprint, market_cap_distribution,
    observations, optimization_suggestions, total_mf_value,
    unique_stocks_count
  } = data;

  const getRatingBadge = (rating: string) => {
    switch (rating) {
      case 'CONCURRENT_SIP_DUPLICATION':
        return { text: 'DUAL SIP DUPLICATION', color: 'var(--loss-red)', bg: 'rgba(251, 113, 133, 0.12)', border: 'rgba(251, 113, 133, 0.28)' };
      case 'PASSIVE_PORTFOLIO_OVERLAP':
        return { text: 'PASSIVE OVERLAP (NO DUAL SIP)', color: 'var(--accent-cyan)', bg: 'rgba(6, 182, 212, 0.12)', border: 'rgba(6, 182, 212, 0.28)' };
      case 'HIGH_DUPLICATION':
        return { text: 'HIGH DUPLICATION', color: 'var(--loss-red)', bg: 'rgba(251, 113, 133, 0.12)', border: 'rgba(251, 113, 133, 0.28)' };
      case 'MODERATE_OVERLAP':
      case 'MODERATE_SIP_OVERLAP':
        return { text: 'MODERATE OVERLAP', color: 'var(--color-accent-2)', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.28)' };
      default:
        return { text: 'OPTIMAL DIVERSIFICATION', color: 'var(--profit-green)', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.28)' };
    }
  };

  const badgeStyle = getRatingBadge(overlap_rating);

  // Filter underlying stocks
  const filteredStocks = underlying_stocks.filter((s: any) => {
    const matchesSearch = s.symbol.toLowerCase().includes(stockSearch.toLowerCase()) ||
      s.name.toLowerCase().includes(stockSearch.toLowerCase()) ||
      s.sector.toLowerCase().includes(stockSearch.toLowerCase());
    const matchesDirect = showDirectOnly ? s.has_direct_overlap : true;
    return matchesSearch && matchesDirect;
  });

  // Filter pairwise matrix to ONLY show overlapping pairs (>0% overlap)
  const overlappingPairs = (pairwise_matrix || []).filter((pair: any) => pair.overlap_pct > 0 || pair.common_stocks_count > 0);

  return (
    <div className="mf-overlap-card">
      {/* ── Header & KPI Strip ── */}
      <div className="mf-overlap-header">
        <div className="mf-header-title-stack">
          <h3 className="mf-header-title">
            MF Overlap &amp; Underlying Composition Analyzer
          </h3>
          <div className="mf-header-desc-row">
            <span className="mf-header-desc">
              Look-through duplication, cross-asset concentration, and active SIP cash-flow drag.
            </span>
            <button
              type="button"
              className="mf-help-trigger-btn"
              onClick={() => setShowHelpModal(true)}
              title="View Mutual Fund Overlap Methodology & Look-Through Guide"
            >
              <HelpCircle size={11} />
              <span>Overlap Guide</span>
            </button>
          </div>
        </div>

        <div className="mf-kpi-strip">
          <div className="mf-kpi-box">
            <div className="kpi-label">Overlap Index</div>
            <div className="kpi-val mono" style={{ color: badgeStyle.color }}>
              {overlap_index}%
            </div>
            <span className="badge" style={{ background: badgeStyle.bg, color: badgeStyle.color, border: `1px solid ${badgeStyle.border}` }}>
              {badgeStyle.text}
            </span>
          </div>

          <div className="mf-kpi-box">
            <div className="kpi-label">Analyzed Schemes</div>
            <div className="kpi-val mono" style={{ color: 'var(--color-accent)' }}>
              {funds.length}
            </div>
            <div className="kpi-sub mono">{formatCurrency(total_mf_value)}</div>
          </div>

          <div className="mf-kpi-box">
            <div className="kpi-label">Active SIP Discipline</div>
            <div className="kpi-val mono" style={{
              color: (data.concurrent_sip_conflicts_count ?? 0) > 0 ? 'var(--loss-red)' : 'var(--profit-green)'
            }}>
              {(data.concurrent_sip_conflicts_count ?? 0) > 0
                ? `${data.concurrent_sip_conflicts_count} Dual Inflows`
                : 'Clean Inflows'}
            </div>
            <div className="kpi-sub">
              {data.active_sips_funds_count ?? 0} active SIPs · {data.legacy_funds_count ?? 0} legacy
            </div>
          </div>

          <div className="mf-kpi-box">
            <div className="kpi-label">Underlying Stocks</div>
            <div className="kpi-val mono" style={{ color: 'var(--text-primary)' }}>
              {unique_stocks_count}
            </div>
            <div className="kpi-sub">Across all connected folios</div>
          </div>
        </div>
      </div>

      {/* ── Navigation Tabs ── */}
      <div className="mf-overlap-tabs" role="tablist" aria-label="Mutual Fund Analysis Modes">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'matrix'}
          className={`mf-tab-btn ${activeTab === 'matrix' ? 'active' : ''}`}
          onClick={() => setActiveTab('matrix')}
        >
          <Layers size={14} aria-hidden="true" /> Overlapping Pairs ({overlappingPairs.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'funds'}
          className={`mf-tab-btn ${activeTab === 'funds' ? 'active' : ''}`}
          onClick={() => setActiveTab('funds')}
        >
          <Briefcase size={14} aria-hidden="true" /> Holding Scheme Profiles ({funds.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'stocks'}
          className={`mf-tab-btn ${activeTab === 'stocks' ? 'active' : ''}`}
          onClick={() => setActiveTab('stocks')}
        >
          <TrendingUp size={14} aria-hidden="true" /> Underlying Stock Exposure ({underlying_stocks.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sectors'}
          className={`mf-tab-btn ${activeTab === 'sectors' ? 'active' : ''}`}
          onClick={() => setActiveTab('sectors')}
        >
          <PieChart size={14} aria-hidden="true" /> Underlying Sector Mix ({underlying_sectors.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'mcap'}
          className={`mf-tab-btn ${activeTab === 'mcap' ? 'active' : ''}`}
          onClick={() => setActiveTab('mcap')}
        >
          <BarChart2 size={14} aria-hidden="true" /> Market-Cap Drift ({market_cap_distribution?.tiers?.length || 3})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'observations'}
          className={`mf-tab-btn ${activeTab === 'observations' ? 'active' : ''}`}
          onClick={() => setActiveTab('observations')}
        >
          <Sparkles size={14} aria-hidden="true" /> Diagnostic Observations ({observations.length})
        </button>
      </div>

      {/* ── TAB 1: PAIRWISE OVERLAP MATRIX & INSPECTOR ── */}
      {activeTab === 'matrix' && (
        <div className="mf-tab-content">
          {funds.length < 2 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
              You currently hold 1 mutual fund. Add at least 2 funds to compute pairwise portfolio overlap matrices.
            </div>
          ) : overlappingPairs.length === 0 ? (
            <div style={{ padding: '36px 24px', textAlign: 'center', background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: '12px', margin: '12px 0' }}>
              <CheckCircle2 size={32} color="var(--profit-green)" style={{ margin: '0 auto 10px' }} />
              <h4 style={{ color: 'var(--text-primary)', marginBottom: '6px', fontSize: '15px' }}>Zero Stock Overlap Detected</h4>
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', maxWidth: '520px', margin: '0 auto', lineHeight: 1.5 }}>
                All mutual funds held in this portfolio invest in completely distinct companies with 0% duplication. Your portfolio achieves optimal multi-asset diversification without redundant management fees.
              </p>
            </div>
          ) : (
            <div className="pairwise-layout">
              {/* Overlap Pairs List */}
              <div className="pairs-list-col">
                <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: '10px', fontWeight: 700 }}>
                  Overlapping Fund Pairs ({overlappingPairs.length})
                </div>
                <div className="pairs-container">
                  {overlappingPairs.map((pair: any, idx: number) => {
                    const isSelected = selectedPair && selectedPair.fund_a_id === pair.fund_a_id && selectedPair.fund_b_id === pair.fund_b_id;
                    const isConcurrent = Boolean(pair.is_concurrent_sip);
                    const isSingleSip = pair.inflow_classification === 'SINGLE_ACTIVE_SIP';

                    return (
                      <div
                        key={idx}
                        className={`pair-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => setSelectedPair(pair)}
                      >
                        <div className="pair-card-header">
                          <span className="pair-pct mono" style={{
                            color: isConcurrent
                              ? (pair.overlap_pct > 40 ? 'var(--loss-red)' : 'var(--color-accent-2)')
                              : (pair.overlap_pct > 40 ? 'var(--color-accent-2)' : 'var(--text-primary)'),
                            fontWeight: 800,
                            fontSize: '15px'
                          }}>
                            {pair.overlap_pct}% Overlap
                          </span>
                          <div className="pair-badges-wrap">
                            {isConcurrent ? (
                              <span className="badge badge-sip-concurrent" title={pair.inflow_summary}>
                                <Zap size={10} /> Dual Active SIPs
                              </span>
                            ) : isSingleSip ? (
                              <span className="badge badge-sip-single" title={pair.inflow_summary}>
                                <CheckCircle2 size={10} /> 1 Active SIP · Legacy
                              </span>
                            ) : (
                              <span className="badge badge-sip-passive" title={pair.inflow_summary}>
                                <Clock size={10} /> Passive Holdings
                              </span>
                            )}
                            <span className="badge" style={{
                              fontSize: '11px',
                              background: 'var(--color-shade)',
                              color: 'var(--text-muted)'
                            }}>
                              {pair.common_stocks_count} Shared
                            </span>
                          </div>
                        </div>

                        <div className="pair-fund-names">
                          <div className="p-name">
                            <span className="fund-name-txt" title={pair.fund_a_name}>{pair.fund_a_name}</span>
                            {pair.fund_a_has_sip && (
                              <span className="sip-badge mono">
                                SIP ₹{Math.round(pair.fund_a_sip_commitment || 0).toLocaleString()}/mo
                              </span>
                            )}
                          </div>
                          <div className="p-divider">⟷</div>
                          <div className="p-name">
                            <span className="fund-name-txt" title={pair.fund_b_name}>{pair.fund_b_name}</span>
                            {pair.fund_b_has_sip && (
                              <span className="sip-badge mono">
                                SIP ₹{Math.round(pair.fund_b_sip_commitment || 0).toLocaleString()}/mo
                              </span>
                            )}
                          </div>
                        </div>

                        {pair.inflow_summary && (
                          <div className="pair-inflow-note" title={pair.inflow_summary}>
                            {isConcurrent ? <AlertTriangle size={11} color="var(--loss-red)" style={{ flexShrink: 0 }} /> : <Info size={11} color="var(--accent-cyan)" style={{ flexShrink: 0 }} />}
                            <span>{pair.inflow_summary}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Selected Pair Deep Dive Inspector */}
              <div className="pair-inspector-col">
                {selectedPair ? (
                  <div className="inspector-panel">
                    <div className="inspector-header">
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--color-accent-2)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700 }}>
                          Pairwise Portfolio Deep Dive
                        </div>
                        <h4 style={{ color: 'var(--text-primary)', marginTop: '4px', fontSize: '14.5px', lineHeight: 1.4 }}>
                          <span>{selectedPair.fund_a_name}</span>
                          {selectedPair.fund_a_symbol && <span className="mono" style={{ fontSize: '11px', color: 'var(--color-accent-2)', marginLeft: '6px', background: 'oklch(83% 0.095 62 / 0.1)', padding: '1px 5px', borderRadius: '4px' }}>{selectedPair.fund_a_symbol}</span>}
                          <span style={{ color: 'var(--color-accent)', margin: '0 8px' }}>vs</span>
                          <span>{selectedPair.fund_b_name}</span>
                          {selectedPair.fund_b_symbol && <span className="mono" style={{ fontSize: '11px', color: 'var(--color-accent-2)', marginLeft: '6px', background: 'oklch(83% 0.095 62 / 0.1)', padding: '1px 5px', borderRadius: '4px' }}>{selectedPair.fund_b_symbol}</span>}
                        </h4>
                      </div>
                      <div className="inspector-score mono">
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Overlap:</span>
                        <strong style={{
                          fontSize: '18px',
                          color: selectedPair.is_concurrent_sip && selectedPair.overlap_pct > 40
                            ? 'var(--loss-red)'
                            : 'var(--color-accent-2)'
                        }}>
                          {selectedPair.overlap_pct}%
                        </strong>
                      </div>
                    </div>

                    {/* Smart Context-Aware Inflow & Overlap Guidance */}
                    {selectedPair.is_concurrent_sip ? (
                      <div className="overlap-alert-banner">
                        <AlertTriangle size={16} color="var(--loss-red)" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', flex: 1 }}>
                          <strong style={{ color: 'var(--loss-red)' }}>Active Concurrent SIP Inflow Warning:</strong>{' '}
                          You have active recurring SIP commitments running simultaneously in both funds ({selectedPair.inflow_summary}).
                          With {selectedPair.overlap_pct}% constituent overlap across {selectedPair.common_stocks_count} common stocks, fresh capital is actively duplicating stock exposure and paying dual ongoing management fee drag on new investments.
                          <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn-primary"
                              style={{ fontSize: '12px', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'var(--accent-amber)', color: '#000', fontWeight: 700 }}
                              onClick={() => handleConsolidate(selectedPair)}
                              disabled={isConsolidating}
                            >
                              <Zap size={13} />
                              <span>{isConsolidating ? 'Routing Consolidation Orders…' : `1-Click Consolidate: Redirect SIPs into ${selectedPair.fund_a_name.split(' - ')[0]}`}</span>
                            </button>
                            {consolidationResult && (
                              <span className="mono" style={{ fontSize: '12px', color: 'var(--profit-green)', fontWeight: 600 }}>
                                ✓ {consolidationResult}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="overlap-passive-banner">
                        <Info size={16} color="var(--accent-cyan)" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', flex: 1 }}>
                          <strong style={{ color: 'var(--accent-cyan)' }}>Passive Portfolio Overlap · Clean Inflow Discipline:</strong>{' '}
                          These two funds share {selectedPair.overlap_pct}% constituent overlap ({selectedPair.common_stocks_count} common stocks). However, you are <strong>not investing in both concurrently</strong>. {selectedPair.inflow_summary}
                          <div style={{ marginTop: '5px', color: 'var(--text-muted)', fontSize: '12px', lineHeight: 1.45 }}>
                            Management fees (TER) are only deducted from each fund's existing AUM balance — you are <em>not paying duplicate fees on incoming capital</em>. No immediate rebalancing is required unless you wish to consolidate legacy units for administrative convenience.
                          </div>
                          <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ fontSize: '12px', padding: '5px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}
                              onClick={() => handleConsolidate(selectedPair)}
                              disabled={isConsolidating}
                              title="Consolidate legacy units into primary fund"
                            >
                              <Layers size={12} />
                              <span>{isConsolidating ? 'Routing Orders…' : `Consolidate Legacy Units into ${selectedPair.fund_a_name.split(' - ')[0]}`}</span>
                            </button>
                            {consolidationResult && (
                              <span className="mono" style={{ fontSize: '11px', color: 'var(--profit-green)', fontWeight: 600 }}>
                                ✓ {consolidationResult}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div style={{ marginTop: '14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Shared Underlying Stock Holdings ({selectedPair.shared_holdings.length})
                        </span>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          Sorted by overlapping weight
                        </span>
                      </div>

                      <div className="shared-table-wrapper">
                        <table>
                          <thead>
                            <tr>
                              <th>Stock Constituent</th>
                              <th>Sector</th>
                              <th className="right-align" title="Weight in Fund A">Fund A Wt</th>
                              <th className="right-align" title="Weight in Fund B">Fund B Wt</th>
                              <th className="right-align" title="Shared Overlap Weight">Overlap Wt</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedPair.shared_holdings.length === 0 ? (
                              <tr>
                                <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>
                                  No overlapping stocks found between these two schemes.
                                </td>
                              </tr>
                            ) : (
                              selectedPair.shared_holdings.map((sh: any, i: number) => (
                                <tr key={i}>
                                  <td>
                                    <div className="shared-stock-name" title={sh.name}>{sh.name}</div>
                                    <div className="mono shared-stock-sym">{sh.symbol}</div>
                                  </td>
                                  <td>
                                    <span className="badge" style={{ fontSize: '11px', whiteSpace: 'nowrap' }}>{sh.sector}</span>
                                  </td>
                                  <td className="mono right-align">{sh.weight_fund_a}%</td>
                                  <td className="mono right-align">{sh.weight_fund_b}%</td>
                                  <td className="mono right-align overlap-highlight">
                                    {sh.overlap_weight}%
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Select a fund pair from the left list to inspect shared stock holdings.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB: HOLDING SCHEME PROFILES ── */}
      {activeTab === 'funds' && (
        <div className="mf-tab-content">
          <div className="scheme-profiles-grid">
            {funds.map((fund: any) => (
              <div key={fund.id || fund.symbol} className="scheme-profile-card">
                <div className="scheme-profile-head">
                  <div>
                    <h4 className="scheme-profile-title">{fund.name}</h4>
                    <div className="scheme-profile-isin mono">{fund.symbol} · {fund.broker || 'PORTFOLIO'}</div>
                  </div>
                  <span className="scheme-profile-category">{fund.category}</span>
                </div>

                <div className="scheme-profile-metrics">
                  <div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Corpus Value: </span>
                    <span className="scheme-profile-val mono">{formatCurrency(fund.value)}</span>
                  </div>
                  <div className="scheme-profile-weight mono">{fund.weight_pct}% of MF Corpus</div>
                </div>

                <div className="scheme-top-holdings-block">
                  <div className="scheme-top-holdings-title">Top Underlying Stock Holdings ({fund.holdings?.length || 0})</div>
                  <div className="scheme-holdings-chips">
                    {(fund.holdings || []).map((h: any, hIdx: number) => (
                      <div key={hIdx} className="scheme-holding-pill" title={`${h.name || h.symbol} (${h.sector || ''})`}>
                        <span className="stk-sym">{h.symbol}</span>
                        <span className="stk-wt mono">{h.weight}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB 2: UNDERLYING STOCK EXPOSURE BREAKDOWN ── */}
      {activeTab === 'stocks' && (
        <div className="mf-tab-content">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <input
                type="text"
                placeholder="Search underlying stocks or sectors…"
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                className="table-filter-input"
                style={{
                  background: 'var(--color-paper-2)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  padding: '7px 12px',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  width: '260px'
                }}
              />
              <button
                type="button"
                onClick={() => setShowDirectOnly(!showDirectOnly)}
                className={`btn-secondary ${showDirectOnly ? 'active' : ''}`}
                style={{ fontSize: '11px', padding: '6px 10px', borderColor: showDirectOnly ? 'var(--color-accent-2)' : 'inherit' }}
              >
                <Filter size={12} /> {showDirectOnly ? 'Showing Direct Equity Overlaps' : 'Filter Direct Overlaps'}
              </button>
            </div>

            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Showing {filteredStocks.length} of {underlying_stocks.length} underlying assets
            </div>
          </div>

          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Stock Constituent</th>
                  <th>Industry / Sector</th>
                  <th>Holding Scheme Details</th>
                  <th className="right-align">Effective MF Value</th>
                  <th className="right-align">Weight in MF Corpus</th>
                  <th className="right-align">Direct Equity Value</th>
                  <th className="right-align">True Combined Exposure</th>
                </tr>
              </thead>
              <tbody>
                {filteredStocks.map((stock: any, idx: number) => {
                  const isExpanded = !!expandedStockSchemes[stock.symbol];
                  const holdingFunds = stock.holding_funds || [];
                  const visibleSchemes = isExpanded ? holdingFunds : holdingFunds.slice(0, 2);

                  return (
                    <tr key={stock.symbol || idx}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <div>
                            <strong style={{ color: 'var(--text-primary)' }}>{stock.name}</strong>
                            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{stock.symbol}</div>
                          </div>
                          {stock.has_direct_overlap && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span className="badge" style={{ background: 'oklch(83% 0.095 62 / 0.14)', color: 'var(--color-accent-2)', borderColor: 'var(--color-accent-2)', fontSize: '11px' }} title="Also held in Direct Equity Demat portfolio">
                                Direct + MF
                              </span>
                              <button
                                type="button"
                                className="mf-conflict-resolve-pill"
                                title="Resolve cross-asset direct equity vs mutual fund conflict"
                                onClick={() => {
                                  setConflictStock(stock);
                                  setIsConflictModalOpen(true);
                                }}
                              >
                                <Scale size={11} />
                                <span>Resolve</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                          <span className="badge" style={{ fontSize: '11px' }}>{stock.sector}</span>
                          {stock.market_cap_tier && (
                            <span className={`mcap-pill ${stock.market_cap_tier.toLowerCase()}`}>
                              {stock.market_cap_tier === 'LARGE_CAP' ? 'Large Cap' : (stock.market_cap_tier === 'MID_CAP' ? 'Mid Cap' : 'Small Cap')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="scheme-details-cell">
                        {holdingFunds.length === 0 ? (
                          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>—</span>
                        ) : (
                          <div className="scheme-chips-container">
                            {visibleSchemes.map((hf: any, sIdx: number) => (
                              <div key={sIdx} className="scheme-detail-chip">
                                <span className="scheme-chip-name" title={hf.fund_name}>{hf.fund_name}</span>
                                <div className="scheme-chip-meta">
                                  <span className="scheme-chip-weight mono">{hf.fund_weight}%</span>
                                  <span className="scheme-chip-amt mono">({formatCurrency(hf.allocated_value)})</span>
                                </div>
                              </div>
                            ))}
                            {holdingFunds.length > 2 && (
                              <button
                                type="button"
                                className="scheme-more-toggle-btn"
                                onClick={() => {
                                  setExpandedStockSchemes(prev => ({
                                    ...prev,
                                    [stock.symbol]: !prev[stock.symbol]
                                  }));
                                }}
                              >
                                {isExpanded ? 'Show less ▴' : `+${holdingFunds.length - 2} more schemes ▾`}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="mono right-align" style={{ fontWeight: 700 }}>
                        {formatCurrency(stock.mf_exposure_val)}
                      </td>
                      <td className="right-align" style={{ width: '150px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                          <div className="progress-bg" style={{ width: '60px', height: '6px', background: 'var(--color-shade)', borderRadius: '3px', overflow: 'hidden' }}>
                            <div
                              className="progress-fill"
                              style={{
                                width: `${Math.min(100, stock.mf_weight_pct * 8)}%`,
                                height: '100%',
                                background: stock.mf_weight_pct > 6 ? 'var(--color-accent-2)' : 'var(--color-accent)'
                              }}
                            />
                          </div>
                          <span className="mono" style={{ fontSize: '11px', fontWeight: 600 }}>{stock.mf_weight_pct}%</span>
                        </div>
                      </td>
                      <td className="mono right-align" style={{ color: stock.direct_stock_val > 0 ? 'var(--color-accent-2)' : 'var(--text-muted)' }}>
                        {stock.direct_stock_val > 0 ? formatCurrency(stock.direct_stock_val) : '—'}
                      </td>
                      <td className="mono right-align" style={{
                        color: stock.has_direct_overlap ? 'var(--color-accent)' : 'var(--text-primary)',
                        fontWeight: stock.has_direct_overlap ? 800 : 500
                      }}>
                        {formatCurrency(stock.combined_total_val)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 3: UNIFIED RISK & SECTOR ATTRIBUTION RADAR ── */}
      {activeTab === 'sectors' && (
        <div className="mf-tab-content">
          {/* Sub-header & View Mode Switcher */}
          <div className="sector-sieve-header">
            <div className="sector-sieve-intro">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Compass size={16} color="var(--color-accent)" />
                <h3 className="sector-sieve-title">Unified Sector Sieve &amp; Attribution Radar</h3>
              </div>
              <p className="sector-sieve-desc">
                True look-through sector exposure combining direct Demat equities and underlying mutual fund constituents against NIFTY 50 benchmark weights.
              </p>
            </div>

            <div className="sector-view-controls">
              <div className="sector-pill-selector">
                <button
                  type="button"
                  className={`sector-mode-btn ${sectorViewMode === 'unified' ? 'active' : ''}`}
                  onClick={() => setSectorViewMode('unified')}
                >
                  <Layers size={12} />
                  <span>Consolidated</span>
                </button>
                <button
                  type="button"
                  className={`sector-mode-btn ${sectorViewMode === 'delta' ? 'active' : ''}`}
                  onClick={() => setSectorViewMode('delta')}
                >
                  <Target size={12} />
                  <span>Active Risk (&plusmn;&Delta;)</span>
                </button>
                <button
                  type="button"
                  className={`sector-mode-btn ${sectorViewMode === 'direct' ? 'active' : ''}`}
                  onClick={() => setSectorViewMode('direct')}
                >
                  <span>Direct Demat</span>
                </button>
                <button
                  type="button"
                  className={`sector-mode-btn ${sectorViewMode === 'mf' ? 'active' : ''}`}
                  onClick={() => setSectorViewMode('mf')}
                >
                  <span>Mutual Funds</span>
                </button>
              </div>
            </div>
          </div>

          {/* Sector Diversification Blueprint Banner */}
          {sector_rebalancing_blueprint?.suggested_reallocations?.length > 0 && (
            <div className="sector-blueprint-card">
              <div className="blueprint-header-row">
                <div className="blueprint-title-stack">
                  <span className="blueprint-pill">
                    <Sparkles size={11} /> SECTOR REBALANCING BLUEPRINT
                  </span>
                  <strong className="blueprint-heading">
                    Overweight {sector_rebalancing_blueprint.top_overweight_sector} Detected
                  </strong>
                </div>
                <button
                  type="button"
                  className="blueprint-action-btn"
                  onClick={() => {
                    setActiveTab('stocks');
                    setStockSearch(sector_rebalancing_blueprint.top_overweight_sector);
                  }}
                >
                  <Filter size={12} />
                  <span>Filter {sector_rebalancing_blueprint.top_overweight_sector} in Stock Holdings</span>
                </button>
              </div>
              <p className="blueprint-rationale">
                {sector_rebalancing_blueprint.suggested_reallocations[0].rationale}
              </p>
            </div>
          )}

          {/* Sector Attribution Grid */}
          <div className="sector-attribution-grid">
            {(unified_sectors || underlying_sectors || []).map((sec: any, idx: number) => {
              const status = sec.risk_status || (sec.weight_pct > 25.0 ? 'OVERWEIGHT' : 'BALANCED');
              const isExpanded = !!expandedSectors[sec.sector];

              const combinedVal = sec.combined_value ?? sec.value ?? 0;
              const directVal = sec.direct_value ?? 0;
              const mfVal = sec.mf_value ?? sec.value ?? 0;
              const combinedWt = sec.combined_weight_pct ?? sec.weight_pct ?? 0;
              const benchWt = sec.benchmark_weight_pct ?? 4.0;
              const activeDelta = sec.active_weight_pct ?? (combinedWt - benchWt);

              return (
                <div key={idx} className={`sector-attr-card ${status.toLowerCase()}`}>
                  {/* Card Header */}
                  <div className="sector-attr-header">
                    <div className="sector-name-row">
                      <span className="sector-title">{sec.sector}</span>
                      <span className={`sector-risk-badge ${status.toLowerCase()}`}>
                        {status}
                      </span>
                    </div>

                    <div className="sector-main-metric mono">
                      {sectorViewMode === 'unified' && (
                        <>
                          <span className="metric-primary">{combinedWt}%</span>
                          <span className="metric-delta" style={{ color: activeDelta >= 0 ? (activeDelta > 5 ? 'var(--loss-red)' : 'var(--color-accent-2)') : 'var(--accent-cyan)' }}>
                            {activeDelta >= 0 ? `+${activeDelta.toFixed(1)}%` : `${activeDelta.toFixed(1)}%`} vs Nifty
                          </span>
                        </>
                      )}
                      {sectorViewMode === 'delta' && (
                        <>
                          <span className="metric-primary" style={{ color: activeDelta >= 0 ? 'var(--color-accent-2)' : 'var(--accent-cyan)' }}>
                            {activeDelta >= 0 ? `+${activeDelta.toFixed(1)}%` : `${activeDelta.toFixed(1)}%`}
                          </span>
                          <span className="metric-sub">Bmk: {benchWt}%</span>
                        </>
                      )}
                      {sectorViewMode === 'direct' && (
                        <>
                          <span className="metric-primary cyan">{sec.direct_weight_pct ?? 0}%</span>
                          <span className="metric-sub">{formatCurrency(directVal)}</span>
                        </>
                      )}
                      {sectorViewMode === 'mf' && (
                        <>
                          <span className="metric-primary purple">{sec.mf_weight_pct ?? 0}%</span>
                          <span className="metric-sub">{formatCurrency(mfVal)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Visual Multi-Layer Stack Bar */}
                  <div className="sector-bar-wrapper">
                    {sectorViewMode === 'delta' ? (
                      <div className="diverging-bar-container">
                        <div className="diverging-center-line" />
                        {activeDelta >= 0 ? (
                          <div 
                            className="diverging-fill right"
                            style={{ 
                              width: `${Math.min(50, activeDelta * 3.5)}%`,
                              background: activeDelta > 5 ? 'var(--loss-red)' : 'var(--color-accent-2)'
                            }}
                          />
                        ) : (
                          <div 
                            className="diverging-fill left"
                            style={{ 
                              width: `${Math.min(50, Math.abs(activeDelta) * 3.5)}%`,
                              background: 'var(--accent-cyan)'
                            }}
                          />
                        )}
                      </div>
                    ) : (
                      <div className="stacked-sector-progress">
                        {/* Direct Equity Slice (Cyan) */}
                        <div 
                          className="slice-direct" 
                          style={{ width: `${Math.min(100, (directVal / (combinedVal || 1)) * combinedWt * 2.5)}%` }}
                          title={`Direct Equity: ${sec.direct_weight_pct || 0}%`}
                        />
                        {/* MF Look-Through Slice (Purple) */}
                        <div 
                          className="slice-mf" 
                          style={{ width: `${Math.min(100, (mfVal / (combinedVal || 1)) * combinedWt * 2.5)}%` }}
                          title={`Mutual Funds: ${sec.mf_weight_pct || 0}%`}
                        />
                        {/* Benchmark Marker */}
                        <div 
                          className="benchmark-marker" 
                          style={{ left: `${Math.min(98, benchWt * 2.5)}%` }}
                          title={`NIFTY 50 Benchmark: ${benchWt}%`}
                        />
                      </div>
                    )}
                  </div>

                  {/* Capital Breakdown Footer */}
                  <div className="sector-breakdown-row mono">
                    <span className="total-cap">{formatCurrency(combinedVal)}</span>
                    <div className="split-pills">
                      {directVal > 0 && (
                        <span className="split-tag direct">Demat: {formatCurrency(directVal)}</span>
                      )}
                      {mfVal > 0 && (
                        <span className="split-tag mf">MF: {formatCurrency(mfVal)}</span>
                      )}
                    </div>
                  </div>

                  {/* Expandable Contributors Drawer */}
                  {((sec.top_direct_contributors?.length > 0) || (sec.top_mf_contributors?.length > 0)) && (
                    <div className="sector-contributors-wrap">
                      <button
                        type="button"
                        className="contributors-toggle-btn"
                        onClick={() => {
                          setExpandedSectors(prev => ({
                            ...prev,
                            [sec.sector]: !prev[sec.sector]
                          }));
                        }}
                      >
                        <span>{isExpanded ? 'Hide Top Contributors ▴' : 'View Top Holdings & Schemes ▾'}</span>
                      </button>

                      {isExpanded && (
                        <div className="contributors-panel">
                          {sec.top_direct_contributors?.length > 0 && (
                            <div className="contributors-col">
                              <span className="col-header cyan">Direct Stocks:</span>
                              {sec.top_direct_contributors.map((stk: any, sIdx: number) => (
                                <div key={sIdx} className="contrib-item">
                                  <span className="contrib-name mono">{stk.symbol}</span>
                                  <span className="contrib-val mono">{formatCurrency(stk.value)}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {sec.top_mf_contributors?.length > 0 && (
                            <div className="contributors-col">
                              <span className="col-header purple">Allocated Mutual Funds:</span>
                              {sec.top_mf_contributors.map((fnd: any, fIdx: number) => (
                                <div key={fIdx} className="contrib-item">
                                  <span className="contrib-name" title={fnd.fund_name}>{fnd.fund_name}</span>
                                  <span className="contrib-val mono">{formatCurrency(fnd.allocated_value)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 4: UNIFIED MARKET-CAP ALLOCATION & LOOK-THROUGH DRIFT ── */}
      {activeTab === 'mcap' && (
        <div className="mf-tab-content">
          {/* Header & Risk Profile Switcher */}
          <div className="mcap-sieve-header">
            <div className="mcap-sieve-intro">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <BarChart2 size={16} color="var(--color-accent)" />
                <h3 className="mcap-sieve-title">Look-Through Market-Cap Allocation &amp; Drift Radar</h3>
              </div>
              <p className="mcap-sieve-desc">
                True consolidated capitalization distribution across direct Demat equities and underlying mutual funds compared against SEBI risk profile models.
              </p>
            </div>

            <div className="mcap-profile-controls">
              <span className="profile-label">Risk Profile Target:</span>
              <div className="mcap-profile-selector">
                <button
                  type="button"
                  className={`mcap-profile-btn ${selectedRiskProfile === 'CONSERVATIVE' ? 'active' : ''}`}
                  onClick={() => setSelectedRiskProfile('CONSERVATIVE')}
                >
                  <span>Conservative (75/20/5)</span>
                </button>
                <button
                  type="button"
                  className={`mcap-profile-btn ${selectedRiskProfile === 'MODERATE' ? 'active' : ''}`}
                  onClick={() => setSelectedRiskProfile('MODERATE')}
                >
                  <span>Moderate (60/25/15)</span>
                </button>
                <button
                  type="button"
                  className={`mcap-profile-btn ${selectedRiskProfile === 'AGGRESSIVE' ? 'active' : ''}`}
                  onClick={() => setSelectedRiskProfile('AGGRESSIVE')}
                >
                  <span>Aggressive (45/35/20)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Drift Telemetry Strip */}
          <div className="mcap-telemetry-grid">
            <div className="mcap-kpi-card">
              <span className="mcap-kpi-label">Market-Cap Drift Score</span>
              <div className="mcap-kpi-val-row">
                <span className={`mcap-kpi-val mono ${
                  (market_cap_distribution?.drift_index || 0) > 15 ? 'text-rose' : ((market_cap_distribution?.drift_index || 0) > 8 ? 'text-amber' : 'text-emerald')
                }`}>
                  {market_cap_distribution?.drift_index || 0}%
                </span>
                <span className={`mcap-drift-badge ${(market_cap_distribution?.drift_rating || 'BALANCED').toLowerCase()}`}>
                  {market_cap_distribution?.drift_rating || 'BALANCED'}
                </span>
              </div>
              <span className="mcap-kpi-sub">Variance vs {selectedRiskProfile} Model</span>
            </div>

            {(market_cap_distribution?.tiers || []).map((t: any) => {
              const targetProfiles = market_cap_distribution?.target_profiles || {};
              const activeProfile = targetProfiles[selectedRiskProfile] || {};
              const currentTgt = activeProfile[t.tier] ?? t.target_weight_pct;
              const delta = (t.combined_weight_pct || 0) - currentTgt;

              return (
                <div key={t.tier} className="mcap-kpi-card">
                  <span className="mcap-kpi-label">{t.label.split(' (')[0]}</span>
                  <div className="mcap-kpi-val-row">
                    <span className="mcap-kpi-val mono">
                      {t.combined_weight_pct}%
                    </span>
                    <span className={`mcap-delta-tag mono ${delta > 5 ? 'over' : (delta < -5 ? 'under' : 'opt')}`}>
                      {delta >= 0 ? `+${delta.toFixed(1)}%` : `${delta.toFixed(1)}%`}
                    </span>
                  </div>
                  <span className="mcap-kpi-sub">Target: {currentTgt}% · {formatCurrency(t.combined_value)}</span>
                </div>
              );
            })}
          </div>

          {/* Inflow Steering Blueprint Banner */}
          {market_cap_distribution?.rebalancing_blueprint && (
            <div className="mcap-blueprint-banner">
              <div className="mcap-blueprint-header">
                <div className="blueprint-title-stack">
                  <span className="blueprint-pill amber">
                    <Sparkles size={11} /> INFLOW STEERING DIRECTIVE
                  </span>
                  <strong className="mcap-blueprint-heading">
                    {market_cap_distribution.rebalancing_blueprint.excess_small_cap_pct > 0
                      ? `Excess Small-Cap Concentration (+${market_cap_distribution.rebalancing_blueprint.excess_small_cap_pct.toFixed(1)}%)`
                      : 'Market-Cap Drift Adjustment'}
                  </strong>
                </div>
                <button
                  type="button"
                  className="mcap-blueprint-btn"
                  onClick={() => setActiveTab('stocks')}
                >
                  <Filter size={12} />
                  <span>Review Underlying Small-Caps</span>
                </button>
              </div>
              <p className="mcap-blueprint-desc">
                {market_cap_distribution.rebalancing_blueprint.rationale}
              </p>
            </div>
          )}

          {/* Detailed Tier Breakdown Cards */}
          <div className="mcap-tiers-grid">
            {(market_cap_distribution?.tiers || []).map((tier: any) => {
              const targetProfiles = market_cap_distribution?.target_profiles || {};
              const activeProfile = targetProfiles[selectedRiskProfile] || {};
              const currentTgt = activeProfile[tier.tier] ?? tier.target_weight_pct;
              const currentDelta = (tier.combined_weight_pct || 0) - currentTgt;
              const isExpanded = !!expandedMcapTiers[tier.tier];

              const isHazard = tier.tier === 'SMALL_CAP' && (tier.combined_weight_pct > (activeProfile.max_small_cap_tolerance || 18.0));
              const tierStatus = isHazard ? 'VOLATILITY_HAZARD' : (currentDelta > 6.0 ? 'OVERWEIGHT' : (currentDelta < -6.0 ? 'UNDERWEIGHT' : 'OPTIMAL'));

              return (
                <div key={tier.tier} className={`mcap-tier-card ${tierStatus.toLowerCase()}`}>
                  <div className="tier-card-header">
                    <div>
                      <h4 className="tier-card-title">{tier.label}</h4>
                      <div className="tier-cap-meta mono">
                        <span>Total: {formatCurrency(tier.combined_value)}</span>
                      </div>
                    </div>

                    <div className="tier-header-right">
                      <span className={`tier-status-pill ${tierStatus.toLowerCase()}`}>
                        {tierStatus === 'VOLATILITY_HAZARD' ? 'VOLATILITY HAZARD' : tierStatus}
                      </span>
                      <div className="tier-big-pct mono">
                        <span>{tier.combined_weight_pct}%</span>
                      </div>
                    </div>
                  </div>

                  {/* Multi-Layer Stacked Progress Bar */}
                  <div className="tier-bar-box">
                    <div className="stacked-tier-progress">
                      <div 
                        className="tier-slice-direct" 
                        style={{ width: `${Math.min(100, ((tier.direct_value || 0) / (tier.combined_value || 1)) * tier.combined_weight_pct * 1.5)}%` }}
                        title={`Direct Equity: ${tier.direct_weight_pct || 0}%`}
                      />
                      <div 
                        className="tier-slice-mf" 
                        style={{ width: `${Math.min(100, ((tier.mf_value || 0) / (tier.combined_value || 1)) * tier.combined_weight_pct * 1.5)}%` }}
                        title={`Mutual Funds: ${tier.mf_weight_pct || 0}%`}
                      />
                      <div 
                        className="tier-target-marker" 
                        style={{ left: `${Math.min(98, currentTgt * 1.5)}%` }}
                        title={`Target Weight: ${currentTgt}%`}
                      />
                    </div>
                  </div>

                  {/* Split Telemetry Row */}
                  <div className="tier-split-row mono">
                    <span className="split-info">
                      Demat: <strong className="text-cyan">{formatCurrency(tier.direct_value)}</strong> ({tier.direct_weight_pct}%)
                    </span>
                    <span className="split-dot">·</span>
                    <span className="split-info">
                      MF: <strong className="text-purple">{formatCurrency(tier.mf_value)}</strong> ({tier.mf_weight_pct}%)
                    </span>
                    <span className="split-dot">·</span>
                    <span className="split-info">
                      Delta: <strong style={{ color: currentDelta >= 0 ? 'var(--color-accent-2)' : 'var(--accent-cyan)' }}>
                        {currentDelta >= 0 ? `+${currentDelta.toFixed(1)}%` : `${currentDelta.toFixed(1)}%`}
                      </strong>
                    </span>
                  </div>

                  {/* Contributors Drawer Toggle */}
                  {((tier.top_direct_contributors?.length > 0) || (tier.top_mf_contributors?.length > 0)) && (
                    <div className="tier-contributors-drawer">
                      <button
                        type="button"
                        className="tier-contrib-toggle-btn"
                        onClick={() => {
                          setExpandedMcapTiers(prev => ({
                            ...prev,
                            [tier.tier]: !prev[tier.tier]
                          }));
                        }}
                      >
                        <span>{isExpanded ? 'Hide Constituents ▴' : 'View Top Stocks & Mutual Funds ▾'}</span>
                      </button>

                      {isExpanded && (
                        <div className="tier-contrib-content">
                          {tier.top_direct_contributors?.length > 0 && (
                            <div className="tier-contrib-col">
                              <span className="contrib-col-label cyan">Demat Stocks:</span>
                              {tier.top_direct_contributors.map((stk: any, sIdx: number) => (
                                <div key={sIdx} className="mcap-contrib-row mono">
                                  <span>{stk.symbol}</span>
                                  <span>{formatCurrency(stk.value)}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {tier.top_mf_contributors?.length > 0 && (
                            <div className="tier-contrib-col">
                              <span className="contrib-col-label purple">Active Mutual Funds:</span>
                              {tier.top_mf_contributors.map((fnd: any, fIdx: number) => (
                                <div key={fIdx} className="mcap-contrib-row">
                                  <span className="truncate" title={fnd.fund_name}>{fnd.fund_name}</span>
                                  <span className="mono">{formatCurrency(fnd.allocated_value)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 5: AI DIAGNOSTIC OBSERVATIONS & REBALANCING ── */}
      {activeTab === 'observations' && (
        <div className="mf-tab-content">
          <div className="obs-container">
            <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: '12px', fontWeight: 700 }}>
              AI Portfolio Diagnostic Observations
            </div>

            <div className="obs-grid">
              {observations.map((obs: any, idx: number) => {
                const isCrit = obs.severity === 'CRITICAL';
                const isWarn = obs.severity === 'WARNING';
                const isPos = obs.severity === 'POSITIVE';

                return (
                  <div key={idx} className={`obs-card ${obs.severity.toLowerCase()}`}>
                    <div className="obs-card-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {isCrit && <ShieldAlert size={16} color="var(--loss-red)" />}
                        {isWarn && <AlertTriangle size={16} color="var(--color-accent-2)" />}
                        {isPos && <CheckCircle2 size={16} color="var(--profit-green)" />}
                        {!isCrit && !isWarn && !isPos && <Info size={16} color="var(--color-accent)" />}
                        <span className="obs-title">{obs.title}</span>
                      </div>
                      <span className="badge" style={{
                        fontSize: '11px',
                        background: isCrit ? 'rgba(239, 68, 68, 0.15)' : (isWarn ? 'oklch(83% 0.095 62 / 0.15)' : 'rgba(16, 185, 129, 0.15)'),
                        color: isCrit ? 'var(--loss-red)' : (isWarn ? 'var(--color-accent-2)' : 'var(--profit-green)')
                      }}>
                        {obs.severity}
                      </span>
                    </div>

                    <p className="obs-message">{obs.message}</p>

                    {obs.shared_top && (
                      <div style={{ marginTop: '8px', fontSize: '11px', color: 'var(--text-muted)' }}>
                        <strong>Common Top Holdings:</strong> {obs.shared_top.join(', ')}
                      </div>
                    )}

                    {obs.category === 'DIRECT_EQUITY_OVERLAP' && (
                      <div style={{ marginTop: '12px' }}>
                        <button
                          type="button"
                          className="mf-obs-resolve-btn"
                          onClick={() => {
                            setConflictStock(obs);
                            setIsConflictModalOpen(true);
                          }}
                        >
                          <Scale size={13} />
                          <span>Resolve Cross-Asset Conflict</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {optimization_suggestions && optimization_suggestions.length > 0 && (
              <div style={{ marginTop: '24px' }}>
                <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-accent-2)', marginBottom: '12px', fontWeight: 700 }}>
                  Recommended Folio Optimization Steps
                </div>

                <div className="suggestions-list">
                  {optimization_suggestions.map((sug: any, i: number) => (
                    <div key={i} className="sug-item">
                      <Sparkles size={16} color="var(--color-accent)" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)', marginBottom: '2px' }}>
                          {sug.action.replace('_', ' ')}: {sug.fund_a} ⟷ {sug.fund_b}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {sug.recommendation}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Help / Methodology Modal ── */}
      <SectionHelpModal
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        content={SECTION_HELP_DATA.mfOverlap}
      />

      {/* ── Direct Stock vs MF Conflict Resolver Modal ── */}
      <DirectConflictResolverModal
        isOpen={isConflictModalOpen}
        onClose={() => setIsConflictModalOpen(false)}
        stock={conflictStock}
        accountId={accountId}
        onSuccess={() => {
          loadData();
        }}
      />
    </div>
  );
}
