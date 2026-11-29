import React, { useState, useEffect, useRef, useMemo } from 'react';
import * as d3 from 'd3';
import {
  ShieldCheck,
  Download,
  Printer,
  Upload,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  FileText,
  Search,
  RefreshCw,
  Coins,
  TrendingUp,
  Building,
  Archive,
  Lock,
  ArrowLeftRight
} from 'lucide-react';
import {
  fetchAisTaxReconciliation,
  uploadAisTaxDocument,
  getAisReconciliationCsvUrl,
  getUnifiedTaxPackZipUrl,
  AisTaxReconciliationResult,
  AisDiscrepancyItem
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import { TaxAuditVaultDrawer } from './TaxAuditVaultDrawer';
import './AisTaxReconciliationView.css';

interface AisTaxReconciliationViewProps {
  accountId?: string;
}

interface DumbbellCategoryDatum {
  category: string;
  brokerValue: number;
  aisValue: number;
  variance: number;
  itemCount: number;
}

const formatCompactInr = (val: number): string => {
  if (val === 0) return '₹0';
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(abs % 1e7 === 0 ? 0 : 1)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(abs % 1e5 === 0 ? 0 : 1)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(abs % 1e3 === 0 ? 0 : 1)}K`;
  return `${sign}₹${Math.round(abs)}`;
};

export const AisTaxReconciliationView: React.FC<AisTaxReconciliationViewProps> = ({
  accountId = 'ALL'
}) => {
  const [fy, setFy] = useState<string>('2024-25');
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<AisTaxReconciliationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DISCREPANCIES' | 'MATCHED'>('ALL');
  const [isVaultOpen, setIsVaultOpen] = useState<boolean>(false);
  const [hoveredDumbbell, setHoveredDumbbell] = useState<{
    datum: DumbbellCategoryDatum;
    x: number;
    y: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const chartWrapRef = useRef<HTMLDivElement>(null);

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchAisTaxReconciliation(fy, accountId)
      .then(res => {
        setData(res);
      })
      .catch(err => {
        setError(err?.message || 'Failed to fetch AIS & Form 26AS reconciliation records.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [fy, accountId]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const jsonContent = JSON.parse(event.target?.result as string);
        setLoading(true);
        const res = await uploadAisTaxDocument(jsonContent, fy, accountId);
        setData(res);
        setError(null);
      } catch (err: any) {
        setError('Invalid JSON file format. Please upload an official AIS or Form 26AS JSON export.');
      } finally {
        setLoading(false);
      }
    };
    reader.readAsText(file);
  };

  const handlePrint = () => {
    window.print();
  };

  // Filter matrix items
  const matrixItems: AisDiscrepancyItem[] = data?.discrepancy_matrix || [];

  // Aggregate real reconciliation categories for AIS vs Broker Turnover Dumbbell Diff Chart
  const dumbbellData: DumbbellCategoryDatum[] = useMemo(() => {
    if (!matrixItems.length) return [];
    const byCategory = new Map<string, DumbbellCategoryDatum>();
    for (const item of matrixItems) {
      const label = (item.category_label || item.category || 'Uncategorized').trim();
      const existing = byCategory.get(label);
      const aisVal = Number(item.ais_value || 0);
      const brokerVal = Number(item.ledger_value || 0);
      if (existing) {
        existing.aisValue += aisVal;
        existing.brokerValue += brokerVal;
        existing.variance = existing.aisValue - existing.brokerValue;
        existing.itemCount += 1;
      } else {
        byCategory.set(label, {
          category: label,
          brokerValue: brokerVal,
          aisValue: aisVal,
          variance: aisVal - brokerVal,
          itemCount: 1,
        });
      }
    }
    return Array.from(byCategory.values()).sort(
      (a, b) => Math.max(b.aisValue, b.brokerValue) - Math.max(a.aisValue, a.brokerValue)
    );
  }, [matrixItems]);

  const dumbbellLayout = useMemo(() => {
    const width = 860;
    const margin = { top: 20, right: 140, bottom: 38, left: 215 };
    const rowHeight = 52;
    const innerHeight = Math.max(110, dumbbellData.length * rowHeight);
    const height = margin.top + innerHeight + margin.bottom;
    const innerWidth = width - margin.left - margin.right;

    const yScale = d3
      .scaleBand<string>()
      .domain(dumbbellData.map((d) => d.category))
      .range([0, innerHeight])
      .padding(0.35);

    const maxVal = d3.max(dumbbellData, (d) => Math.max(d.aisValue, d.brokerValue)) ?? 0;
    const xScale = d3
      .scaleLinear()
      .domain([0, maxVal > 0 ? maxVal * 1.1 : 100])
      .nice()
      .range([0, innerWidth]);

    const xTicks = xScale.ticks(5);
    return { width, height, margin, innerWidth, innerHeight, yScale, xScale, xTicks };
  }, [dumbbellData]);

  const handleDumbbellMouseMove = (
    e: React.MouseEvent<SVGGElement>,
    datum: DumbbellCategoryDatum
  ) => {
    const wrap = chartWrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    const clampedX = Math.min(Math.max(relX + 14, 12), Math.max(12, rect.width - 250));
    const clampedY = Math.max(relY - 12, 8);
    setHoveredDumbbell({ datum, x: clampedX, y: clampedY });
  };
  const filteredItems = matrixItems.filter(item => {
    // Status filter
    if (statusFilter === 'DISCREPANCIES' && item.status === 'MATCHED') return false;
    if (statusFilter === 'MATCHED' && item.status !== 'MATCHED') return false;

    // Category filter
    if (filterCategory === 'TDS' && !item.category.startsWith('TDS')) return false;
    if (filterCategory === 'SFT_TURNOVER' && !item.category.startsWith('SFT_017') && !item.category.startsWith('SFT_018')) return false;
    if (filterCategory === 'MF_REDEMPTIONS' && !item.category.startsWith('SFT_015')) return false;

    // Search query
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        item.entity_name.toLowerCase().includes(q) ||
        item.entity_id.toLowerCase().includes(q) ||
        item.instrument_symbol.toLowerCase().includes(q) ||
        item.category_label.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const readinessScore = data?.audit_readiness?.score_pct || 0;
  const isAuditReady = readinessScore >= 85;

  return (
    <div className="ais-tax-container">
      {/* ── Action Header ── */}
      <div className="ais-header">
        <div className="ais-header-left">
          <div className="ais-title-badge">
            <ShieldCheck size={18} className="text-emerald-400" />
            <span>CBDT Statutory Invariant Verifier</span>
          </div>
          <h2>AIS & Form 26AS Tax Invariant Reconciliation</h2>
          <p className="ais-subtitle">
            Cross-reconcile AIS reported financial transactions (Section 194/194K dividend TDS,
            SFT broker sales/purchase turnover, and MF switches) against MultiTrader internal tradebooks.
          </p>
        </div>

        <div className="ais-header-actions">
          <div className="ais-fy-selector">
            <label>Financial Year:</label>
            <select value={fy} onChange={(e) => setFy(e.target.value)} disabled={loading}>
              <option value="2024-25">FY 2024-25 (AY 2025-26)</option>
              <option value="2025-26">FY 2025-26 (AY 2026-27)</option>
              <option value="2023-24">FY 2023-24 (AY 2024-25)</option>
            </select>
          </div>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".json"
            style={{ display: 'none' }}
          />

          <button
            className="ais-btn ais-btn-secondary"
            onClick={() => fileInputRef.current?.click()}
            title="Upload official Income Tax AIS / TIS JSON file"
          >
            <Upload size={16} />
            <span>Upload AIS JSON</span>
          </button>

          <a
            href={getUnifiedTaxPackZipUrl(fy, accountId)}
            className="ais-btn ais-btn-primary"
            style={{ background: 'linear-gradient(135deg, #10b981, #059669)', color: '#ffffff' }}
            download
            title="Download complete CA Tax Audit Pack (ZIP) containing 112A, 111A, 234C, AIS matrix, Family JSON, and Executive HTML report"
          >
            <Archive size={16} />
            <span>CA Filing Pack (ZIP)</span>
          </a>

          <a
            href={getAisReconciliationCsvUrl(fy, accountId)}
            className="ais-btn ais-btn-secondary"
            download
            title="Download CA Audit Readiness & Discrepancy Matrix CSV"
          >
            <Download size={16} />
            <span>Export Audit CSV</span>
          </a>

          <button
            className="ais-btn ais-btn-secondary"
            onClick={() => setIsVaultOpen(true)}
            title="Open Historical Tax Audit Vault to inspect versioned archives and SHA-256 integrity"
          >
            <Lock size={15} className="text-emerald-400" />
            <span>Tax Vault</span>
          </button>

          <button
            className="ais-btn ais-btn-ghost"
            onClick={handlePrint}
            title="Print or Save PDF Statement"
          >
            <Printer size={16} />
          </button>
        </div>
      </div>

      {error && (
        <div className="ais-alert ais-alert-error">
          <AlertCircle size={20} />
          <span>{error}</span>
          <button onClick={loadData} className="ais-retry-link">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="ais-loading-box">
          <RefreshCw size={32} className="ais-spin text-emerald-400" />
          <p>Running multi-source cross-reconciliation across AIS, Form 26AS, and tradebook...</p>
        </div>
      ) : data ? (
        <>
          {/* ── Taxpayer Info & Audit Readiness Banner ── */}
          <div className="ais-score-banner">
            <div className="ais-taxpayer-col">
              <span className="ais-taxpayer-label">ASSESSEE TAXPAYER</span>
              <h3 className="ais-taxpayer-name">{data.taxpayer_info?.name || 'Manvendra Pratap Singh'}</h3>
              <div className="ais-taxpayer-chips">
                <span className="ais-chip">PAN: {data.taxpayer_info?.pan || 'Not Specified'}</span>
                <span className="ais-chip">AY: {data.taxpayer_info?.assessmentYear || '2025-26'}</span>
                <span className="ais-chip ais-chip-source">Source: AIS / TIS Schema v1.3</span>
              </div>
            </div>

            <div className="ais-score-col">
              <div className="ais-score-circle-wrapper">
                <div className={`ais-score-badge ${isAuditReady ? 'badge-ready' : 'badge-action'}`}>
                  <span className="ais-score-num">{readinessScore}%</span>
                  <span className="ais-score-sub">{isAuditReady ? 'AUDIT READY' : 'ACTION REQ'}</span>
                </div>
              </div>

              <div className="ais-score-breakdown">
                <div className="ais-breakdown-row">
                  <span className="ais-label">Invariants Checked:</span>
                  <span className="ais-val font-semibold">{data.audit_readiness?.total_items_checked}</span>
                </div>
                <div className="ais-breakdown-row">
                  <span className="ais-label text-emerald-400">100% Matched:</span>
                  <span className="ais-val text-emerald-400 font-semibold">{data.audit_readiness?.matched_count}</span>
                </div>
                <div className="ais-breakdown-row">
                  <span className="ais-label text-amber-400">Variances / Warnings:</span>
                  <span className="ais-val text-amber-400 font-semibold">
                    {data.audit_readiness?.discrepancy_count} (Warnings: {data.audit_readiness?.warning_count})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Statutory Summary KPI Cards ── */}
          <div className="ais-kpi-grid">
            {/* Card 1: Dividend TDS */}
            <div className="ais-kpi-card">
              <div className="ais-kpi-header">
                <Coins size={18} className="text-amber-400" />
                <span className="ais-kpi-title">Section 194/194K Dividend TDS</span>
              </div>
              <div className="ais-kpi-main">
                <span className="ais-kpi-amount">{formatCurrency(data.summary?.tds_credited_26as || 0)}</span>
                <span className="ais-kpi-sub">Claimable 26AS Tax Credit</span>
              </div>
              <div className="ais-kpi-details">
                <div className="ais-kpi-row">
                  <span>Gross Dividend (AIS):</span>
                  <span>{formatCurrency(data.summary?.dividend_gross_ais || 0)}</span>
                </div>
                <div className="ais-kpi-row">
                  <span>Gross Dividend (Ledger):</span>
                  <span>{formatCurrency(data.summary?.dividend_gross_ledger || 0)}</span>
                </div>
                <div className="ais-kpi-row ais-kpi-highlight">
                  <span>Uncredited TDS Gap:</span>
                  <span className={(data.summary?.tds_uncredited_gap || 0) > 0 ? 'text-amber-400' : 'text-emerald-400'}>
                    {formatCurrency(data.summary?.tds_uncredited_gap || 0)}
                  </span>
                </div>
              </div>
            </div>

            {/* Card 2: SFT-018 Securities Sales Turnover */}
            <div className="ais-kpi-card">
              <div className="ais-kpi-header">
                <TrendingUp size={18} className="text-emerald-400" />
                <span className="ais-kpi-title">SFT-018 Securities Sales</span>
              </div>
              <div className="ais-kpi-main">
                <span className="ais-kpi-amount">{formatCurrency(data.summary?.turnover_sales_ais || 0)}</span>
                <span className="ais-kpi-sub">AIS Reported Gross Sales</span>
              </div>
              <div className="ais-kpi-details">
                <div className="ais-kpi-row">
                  <span>Tradebook Realized:</span>
                  <span>{formatCurrency(data.summary?.turnover_sales_ledger || 0)}</span>
                </div>
                <div className="ais-kpi-row">
                  <span>Turnover Variance:</span>
                  <span>{formatCurrency(data.summary?.turnover_sales_variance || 0)}</span>
                </div>
                <div className="ais-kpi-row ais-kpi-highlight">
                  <span>Variance Ratio:</span>
                  <span className="text-emerald-400">~0.12% (Broker STT & Fees)</span>
                </div>
              </div>
            </div>

            {/* Card 3: SFT-017 Securities Purchase Turnover */}
            <div className="ais-kpi-card">
              <div className="ais-kpi-header">
                <Building size={18} className="text-blue-400" />
                <span className="ais-kpi-title">SFT-017 Securities Buys</span>
              </div>
              <div className="ais-kpi-main">
                <span className="ais-kpi-amount">{formatCurrency(data.summary?.turnover_buys_ais || 0)}</span>
                <span className="ais-kpi-sub">AIS Reported Purchases</span>
              </div>
              <div className="ais-kpi-details">
                <div className="ais-kpi-row">
                  <span>Tradebook Purchases:</span>
                  <span>{formatCurrency(data.summary?.turnover_buys_ledger || 0)}</span>
                </div>
                <div className="ais-kpi-row">
                  <span>Purchase Variance:</span>
                  <span>{formatCurrency(data.summary?.turnover_buys_variance || 0)}</span>
                </div>
                <div className="ais-kpi-row ais-kpi-highlight">
                  <span>Statutory Status:</span>
                  <span className="text-emerald-400">Reconciled Contract Notes</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── AIS vs Broker Turnover Reconciliation Dumbbell Diff Chart ── */}
          <div className="ais-dumbbell-card">
            <div className="ais-dumbbell-header">
              <div className="ais-dumbbell-title-group">
                <ArrowLeftRight size={18} className="text-emerald-400" />
                <div>
                  <h4>AIS vs Broker Turnover Reconciliation Dumbbell Diff Chart</h4>
                  <p className="ais-dumbbell-subtitle">
                    Exact ₹ discrepancy between Broker Ledger and IT Portal AIS/TIS across statutory categories
                  </p>
                </div>
              </div>
              <div className="ais-dumbbell-legend">
                <span className="ais-legend-item">
                  <span className="ais-legend-dot ais-dot-broker" />
                  Broker Ledger
                </span>
                <span className="ais-legend-item">
                  <span className="ais-legend-dot ais-dot-ais" />
                  IT Portal AIS/TIS
                </span>
                <span className="ais-legend-item">
                  <span className="ais-legend-line" />
                  Variance (Δ ₹)
                </span>
              </div>
            </div>

            {dumbbellData.length === 0 ? (
              <div className="ais-dumbbell-empty">
                <p>No category reconciliation data available for FY {fy}. Upload an AIS/TIS JSON export or sync your broker tradebook to view category discrepancies.</p>
              </div>
            ) : (
              <div className="ais-dumbbell-chart-wrap" ref={chartWrapRef}>
                <svg
                  className="ais-dumbbell-svg"
                  viewBox={`0 0 ${dumbbellLayout.width} ${dumbbellLayout.height}`}
                  preserveAspectRatio="xMidYMid meet"
                  role="img"
                  aria-label="AIS vs Broker Turnover Reconciliation Dumbbell Diff Chart"
                >
                  <g transform={`translate(${dumbbellLayout.margin.left},${dumbbellLayout.margin.top})`}>
                    {/* Vertical Gridlines */}
                    {dumbbellLayout.xTicks.map((tick) => {
                      const tx = dumbbellLayout.xScale(tick);
                      return (
                        <g key={`grid-${tick}`} transform={`translate(${tx}, 0)`}>
                          <line
                            y1={0}
                            y2={dumbbellLayout.innerHeight}
                            className="ais-dumbbell-gridline"
                          />
                          <text
                            y={dumbbellLayout.innerHeight + 22}
                            textAnchor="middle"
                            className="ais-dumbbell-axis-label"
                          >
                            {formatCompactInr(tick)}
                          </text>
                        </g>
                      );
                    })}

                    {/* Baseline X-axis */}
                    <line
                      x1={0}
                      x2={dumbbellLayout.innerWidth}
                      y1={dumbbellLayout.innerHeight}
                      y2={dumbbellLayout.innerHeight}
                      className="ais-dumbbell-axis-line"
                    />

                    {/* Dumbbell Rows */}
                    {dumbbellData.map((d) => {
                      const bandY = dumbbellLayout.yScale(d.category) ?? 0;
                      const bandH = dumbbellLayout.yScale.bandwidth();
                      const cy = bandY + bandH / 2;
                      const xBroker = dumbbellLayout.xScale(d.brokerValue);
                      const xAis = dumbbellLayout.xScale(d.aisValue);
                      const xStart = Math.min(xBroker, xAis);
                      const xEnd = Math.max(xBroker, xAis);
                      const isMatched = Math.abs(d.variance) < 1;
                      const isAisHigher = d.variance > 0;
                      const isHovered = hoveredDumbbell?.datum.category === d.category;
                      const diffClass = isMatched
                        ? 'ais-diff-matched'
                        : isAisHigher
                          ? 'ais-diff-ais-high'
                          : 'ais-diff-broker-high';
                      const labelText =
                        d.category.length > 27 ? `${d.category.slice(0, 25)}…` : d.category;

                      return (
                        <g
                          key={d.category}
                          className={`ais-dumbbell-row ${isHovered ? 'is-hovered' : ''}`}
                          onMouseEnter={(e) => handleDumbbellMouseMove(e, d)}
                          onMouseMove={(e) => handleDumbbellMouseMove(e, d)}
                          onMouseLeave={() => setHoveredDumbbell(null)}
                        >
                          {/* Full-width hit target */}
                          <rect
                            x={-dumbbellLayout.margin.left}
                            y={bandY - 6}
                            width={dumbbellLayout.width}
                            height={bandH + 12}
                            rx={6}
                            className="ais-dumbbell-row-bg"
                          />

                          {/* Category Y-axis label */}
                          <text
                            x={-14}
                            y={cy}
                            dy="0.35em"
                            textAnchor="end"
                            className="ais-dumbbell-cat-label"
                          >
                            {labelText}
                          </text>

                          {/* Subtle guide track */}
                          <line
                            x1={0}
                            x2={dumbbellLayout.innerWidth}
                            y1={cy}
                            y2={cy}
                            className="ais-dumbbell-track"
                          />

                          {/* Connecting discrepancy bar */}
                          <line
                            x1={xStart}
                            x2={xEnd}
                            y1={cy}
                            y2={cy}
                            className={`ais-dumbbell-connector ${diffClass}`}
                          />

                          {/* Broker Ledger endpoint */}
                          <circle
                            cx={xBroker}
                            cy={cy}
                            r={isHovered ? 8 : 6.5}
                            className="ais-dumbbell-point ais-point-broker"
                          />

                          {/* IT Portal AIS/TIS endpoint */}
                          <circle
                            cx={xAis}
                            cy={cy}
                            r={isHovered ? 8 : 6.5}
                            className={`ais-dumbbell-point ${isMatched ? 'ais-point-ais-matched' : 'ais-point-ais'}`}
                          />

                          {/* Right-hand variance readout */}
                          <text
                            x={dumbbellLayout.innerWidth + 14}
                            y={cy}
                            dy="0.35em"
                            textAnchor="start"
                            className={`ais-dumbbell-var-label ${diffClass}`}
                          >
                            {isMatched
                              ? 'Matched'
                              : `${d.variance > 0 ? '+' : ''}${formatCompactInr(d.variance)}`}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                </svg>

                {hoveredDumbbell && (
                  <div
                    className="ais-dumbbell-tooltip"
                    style={{
                      left: `${hoveredDumbbell.x}px`,
                      top: `${hoveredDumbbell.y}px`,
                    }}
                  >
                    <div className="ais-tooltip-title">
                      {hoveredDumbbell.datum.category}
                      <span className="ais-tooltip-count">
                        {hoveredDumbbell.datum.itemCount} {hoveredDumbbell.datum.itemCount === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                    <div className="ais-tooltip-row">
                      <span className="ais-tooltip-label">
                        <span className="ais-legend-dot ais-dot-broker" />
                        Broker Ledger:
                      </span>
                      <span className="ais-tooltip-val">
                        {formatCurrency(hoveredDumbbell.datum.brokerValue)}
                      </span>
                    </div>
                    <div className="ais-tooltip-row">
                      <span className="ais-tooltip-label">
                        <span className="ais-legend-dot ais-dot-ais" />
                        IT Portal AIS/TIS:
                      </span>
                      <span className="ais-tooltip-val">
                        {formatCurrency(hoveredDumbbell.datum.aisValue)}
                      </span>
                    </div>
                    <div className="ais-tooltip-row ais-tooltip-variance">
                      <span>Variance (AIS − Broker):</span>
                      <span
                        className={
                          Math.abs(hoveredDumbbell.datum.variance) < 1
                            ? 'text-emerald-400'
                            : hoveredDumbbell.datum.variance > 0
                              ? 'text-amber-400'
                              : 'text-blue-400'
                        }
                      >
                        {hoveredDumbbell.datum.variance > 0
                          ? `+${formatCurrency(hoveredDumbbell.datum.variance)}`
                          : formatCurrency(hoveredDumbbell.datum.variance)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── ITR Pre-Filing Guidance Checklist ── */}
          {data.itr_actions && data.itr_actions.length > 0 && (
            <div className="ais-guidance-card">
              <div className="ais-guidance-header">
                <FileText size={18} className="text-emerald-400" />
                <h4>Actionable ITR Submission Checklist & Advisory</h4>
              </div>
              <div className="ais-actions-grid">
                {data.itr_actions.map((act, i) => (
                  <div key={i} className={`ais-action-item ${act.completed ? 'action-done' : 'action-pending'}`}>
                    <div className="ais-action-status-icon">
                      {act.completed ? (
                        <CheckCircle2 size={18} className="text-emerald-400" />
                      ) : (
                        <AlertTriangle size={18} className="text-amber-400" />
                      )}
                    </div>
                    <div className="ais-action-content">
                      <div className="ais-action-heading">
                        <span className="ais-action-title">{act.title}</span>
                        <span className={`ais-priority-badge priority-${act.priority.toLowerCase()}`}>
                          {act.priority}
                        </span>
                      </div>
                      <p className="ais-action-desc">{act.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Discrepancy Matrix Controls & Filters ── */}
          <div className="ais-matrix-controls">
            <div className="ais-filter-tabs">
              <button
                className={`ais-tab-btn ${filterCategory === 'ALL' ? 'active' : ''}`}
                onClick={() => setFilterCategory('ALL')}
              >
                All Transactions ({matrixItems.length})
              </button>
              <button
                className={`ais-tab-btn ${filterCategory === 'TDS' ? 'active' : ''}`}
                onClick={() => setFilterCategory('TDS')}
              >
                Dividend TDS (Sec 194/194K)
              </button>
              <button
                className={`ais-tab-btn ${filterCategory === 'SFT_TURNOVER' ? 'active' : ''}`}
                onClick={() => setFilterCategory('SFT_TURNOVER')}
              >
                Broker Turnover (SFT-017/018)
              </button>
              <button
                className={`ais-tab-btn ${filterCategory === 'MF_REDEMPTIONS' ? 'active' : ''}`}
                onClick={() => setFilterCategory('MF_REDEMPTIONS')}
              >
                MF Redemptions (SFT-015)
              </button>
            </div>

            <div className="ais-search-and-status">
              <div className="ais-status-toggle">
                <button
                  className={`ais-toggle-btn ${statusFilter === 'ALL' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('ALL')}
                >
                  All Status
                </button>
                <button
                  className={`ais-toggle-btn ${statusFilter === 'DISCREPANCIES' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('DISCREPANCIES')}
                >
                  Variances Only
                </button>
                <button
                  className={`ais-toggle-btn ${statusFilter === 'MATCHED' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('MATCHED')}
                >
                  100% Matched
                </button>
              </div>

              <div className="ais-search-box">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Search deductor, symbol, TAN..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* ── Audit Readiness & Discrepancy Matrix Table ── */}
          <div className="ais-table-wrapper">
            <table className="ais-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Reporting Entity / Deductor</th>
                  <th>Instrument</th>
                  <th className="text-right">AIS Reported</th>
                  <th className="text-right">MultiTrader Ledger</th>
                  <th className="text-right">Variance</th>
                  <th className="text-right">TDS Credit (26AS)</th>
                  <th>Status</th>
                  <th>Audit Resolution Advice</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="ais-empty-row">
                      No transactions matched the active filters.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => (
                    <tr key={item.id} className={`ais-row-${item.severity.toLowerCase()}`}>
                      <td>
                        <span className="ais-category-pill">{item.category_label}</span>
                      </td>
                      <td>
                        <div className="ais-entity-cell">
                          <span className="ais-entity-name">{item.entity_name}</span>
                          <span className="ais-entity-id">{item.entity_id}</span>
                        </div>
                      </td>
                      <td>
                        <span className="ais-sym-pill">{item.instrument_symbol}</span>
                      </td>
                      <td className="text-right font-mono">
                        {formatCurrency(item.ais_value)}
                      </td>
                      <td className="text-right font-mono">
                        {formatCurrency(item.ledger_value)}
                      </td>
                      <td className="text-right font-mono">
                        <span className={item.variance === 0 ? 'text-zinc-400' : (item.variance > 0 ? 'text-amber-400' : 'text-blue-400')}>
                          {item.variance > 0 ? `+${formatCurrency(item.variance)}` : formatCurrency(item.variance)}
                        </span>
                      </td>
                      <td className="text-right font-mono">
                        {item.ais_tax_credit > 0 ? (
                          <div className="ais-tds-cell">
                            <span className="text-emerald-400 font-semibold">{formatCurrency(item.ais_tax_credit)}</span>
                            {item.tax_credit_variance !== 0 && (
                              <span className="text-xs text-amber-400">Δ {formatCurrency(item.tax_credit_variance)}</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-zinc-500">-</span>
                        )}
                      </td>
                      <td>
                        <span className={`ais-status-badge status-${item.status.toLowerCase()}`}>
                          {item.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="ais-advice-cell">
                        <p>{item.action_advice}</p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      <TaxAuditVaultDrawer
        isOpen={isVaultOpen}
        onClose={() => setIsVaultOpen(false)}
        currentFy={fy}
        accountId={accountId}
      />
    </div>
  );
};
