import React, { useState, useRef, useMemo, useEffect } from 'react';
import * as d3 from 'd3';
import {
  X,
  UploadCloud,
  FileText,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Check,
  ArrowRight,
  CalendarClock
} from 'lucide-react';
import { Account } from '../../types';
import { formatCurrency, formatPercent } from '../../utils/formatters';
import { parseCASFile, importCASFolios, CASParseResult } from '../../utils/api';
import './CASImporterModal.css';

interface CASLotRecord {
  date?: string;
  purchase_date?: string;
  allotment_date?: string;
  units?: number;
  amount?: number;
  current_value?: number;
  value?: number;
  type?: string;
}

type CASFolioWithLots = CASParseResult['folios'][number] & {
  purchase_date?: string;
  allotment_date?: string;
  date?: string;
  lots?: CASLotRecord[];
  transactions?: CASLotRecord[];
};

interface TimelineLotPoint {
  id: string;
  rowKey: string;
  schemeName: string;
  folioNumber: string;
  units: number;
  value: number;
  purchaseDate: Date;
  ltcgDate: Date;
  isLtcgEligible: boolean;
  daysToLtcg: number;
}

const parseValidDate = (raw?: string): Date | null => {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
};

const addTwelveMonths = (d: Date): Date => {
  const next = new Date(d.getTime());
  next.setFullYear(next.getFullYear() + 1);
  return next;
};

const formatShortDate = (d: Date): string =>
  d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

interface CASFolioTimelineChartProps {
  parsedResult: CASParseResult | null;
}

const CASFolioTimelineChart: React.FC<CASFolioTimelineChartProps> = ({ parsedResult }) => {
  const xAxisRef = useRef<SVGGElement>(null);
  const [hoveredLot, setHoveredLot] = useState<{
    lot: TimelineLotPoint;
    x: number;
    y: number;
  } | null>(null);

  const today = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return now;
  }, []);

  const lots = useMemo<TimelineLotPoint[]>(() => {
    if (!parsedResult) return [];
    const items: TimelineLotPoint[] = [];

    (parsedResult.folios as CASFolioWithLots[]).forEach((folio, fIdx) => {
      const lotList =
        (Array.isArray(folio.lots) && folio.lots.length > 0 ? folio.lots : null) ??
        (Array.isArray(folio.transactions) && folio.transactions.length > 0 ? folio.transactions : null);

      if (lotList) {
        lotList.forEach((tx, tIdx) => {
          const pDate = parseValidDate(tx.purchase_date || tx.allotment_date || tx.date);
          if (!pDate) return;
          const ltcgDate = addTwelveMonths(pDate);
          const units = typeof tx.units === 'number' ? tx.units : folio.units;
          const value =
            typeof tx.current_value === 'number'
              ? tx.current_value
              : typeof tx.value === 'number'
                ? tx.value
                : typeof tx.amount === 'number'
                  ? tx.amount
                  : units * folio.nav;
          const diffDays = Math.ceil((ltcgDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
          const rowKey = `${folio.scheme_name} (${folio.folio_number})`;
          items.push({
            id: `${folio.folio_number}_${folio.symbol}_${fIdx}_${tIdx}`,
            rowKey,
            schemeName: folio.scheme_name,
            folioNumber: folio.folio_number,
            units,
            value,
            purchaseDate: pDate,
            ltcgDate,
            isLtcgEligible: today.getTime() >= ltcgDate.getTime(),
            daysToLtcg: Math.max(0, diffDays),
          });
        });
        return;
      }

      const folioDate = parseValidDate(folio.purchase_date || folio.allotment_date || folio.date);
      if (folioDate) {
        const ltcgDate = addTwelveMonths(folioDate);
        const diffDays = Math.ceil((ltcgDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        const rowKey = `${folio.scheme_name} (${folio.folio_number})`;
        items.push({
          id: `${folio.folio_number}_${folio.symbol}_${fIdx}`,
          rowKey,
          schemeName: folio.scheme_name,
          folioNumber: folio.folio_number,
          units: folio.units,
          value: folio.current_value,
          purchaseDate: folioDate,
          ltcgDate,
          isLtcgEligible: today.getTime() >= ltcgDate.getTime(),
          daysToLtcg: Math.max(0, diffDays),
        });
      }
    });

    return items.sort((a, b) => a.purchaseDate.getTime() - b.purchaseDate.getTime());
  }, [parsedResult, today]);

  const layout = useMemo(() => {
    if (lots.length === 0) return null;

    const rowKeys = Array.from(new Set(lots.map(l => l.rowKey)));
    const margin = { top: 14, right: 24, bottom: 28, left: 190 };
    const rowHeight = 28;
    const innerHeight = Math.max(84, rowKeys.length * rowHeight);
    const width = 780;
    const height = innerHeight + margin.top + margin.bottom;
    const innerWidth = width - margin.left - margin.right;

    const allDates = lots.flatMap(l => [l.purchaseDate, l.ltcgDate]).concat([today]);
    const [minDate, maxDate] = d3.extent(allDates) as [Date, Date];

    const xScale = d3
      .scaleTime()
      .domain([minDate, maxDate])
      .range([0, innerWidth])
      .nice();

    const yScale = d3
      .scaleBand<string>()
      .domain(rowKeys)
      .range([0, innerHeight])
      .padding(0.32);

    return { width, height, margin, innerWidth, innerHeight, rowKeys, xScale, yScale };
  }, [lots, today]);

  useEffect(() => {
    if (!layout || !xAxisRef.current) return;
    const axis = d3
      .axisBottom(layout.xScale)
      .ticks(6)
      .tickSizeOuter(0)
      .tickFormat(d => d3.timeFormat('%b %y')(d as Date));

    const sel = d3.select(xAxisRef.current);
    sel.call(axis);
    sel.selectAll('path, line').attr('stroke', 'var(--border-subtle, rgba(255,255,255,0.12))');
    sel
      .selectAll('text')
      .attr('fill', 'var(--text-muted, #6e7681)')
      .style('font-size', '10px')
      .style('font-family', 'var(--font-mono, monospace)');
  }, [layout]);

  if (!parsedResult) {
    return (
      <div className="cas-timeline-card">
        <div className="cas-timeline-header">
          <span className="cas-timeline-title">
            <CalendarClock size={14} color="var(--accent-cyan)" />
            CAS Folio Timeline &amp; STCG &rarr; LTCG Eligibility
          </span>
        </div>
        <div className="cas-timeline-empty">
          Parse a CAMS / KFintech CAS statement above to visualize folio purchase lots and 12-month STCG &rarr; LTCG tax eligibility.
        </div>
      </div>
    );
  }

  if (!layout) {
    return (
      <div className="cas-timeline-card">
        <div className="cas-timeline-header">
          <span className="cas-timeline-title">
            <CalendarClock size={14} color="var(--accent-cyan)" />
            CAS Folio Timeline &amp; STCG &rarr; LTCG Eligibility
          </span>
        </div>
        <div className="cas-timeline-empty">
          No lot-level purchase dates were found in this CAS summary. Upload a detailed CAS with transaction/allotment dates to plot 12-month STCG &rarr; LTCG eligibility.
        </div>
      </div>
    );
  }

  const todayX = layout.xScale(today);

  return (
    <div className="cas-timeline-card">
      <div className="cas-timeline-header">
        <span className="cas-timeline-title">
          <CalendarClock size={14} color="var(--accent-cyan)" />
          CAS Folio Timeline &amp; STCG &rarr; LTCG (12M) Eligibility
        </span>
        <div className="cas-timeline-legend">
          <span className="cas-legend-item">
            <span className="cas-legend-dot" style={{ background: 'var(--profit-green, #10b981)' }} />
            LTCG Eligible (&ge;12M)
          </span>
          <span className="cas-legend-item">
            <span className="cas-legend-dot" style={{ background: 'var(--accent-amber, #f59e0b)' }} />
            STCG (&lt;12M)
          </span>
          <span className="cas-legend-item">
            <span className="cas-legend-dot" style={{ background: 'var(--accent-cyan, #06b6d4)' }} />
            Today
          </span>
        </div>
      </div>

      <div className="cas-timeline-svg-wrap" onMouseLeave={() => setHoveredLot(null)}>
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="cas-timeline-svg"
          role="img"
          aria-label="CAS Folio Timeline and STCG to LTCG 12-month eligibility chart"
        >
          <g transform={`translate(${layout.margin.left}, ${layout.margin.top})`}>
            {/* Row gridlines & Y labels */}
            {layout.rowKeys.map(rowKey => {
              const y = layout.yScale(rowKey) ?? 0;
              const bandMid = y + layout.yScale.bandwidth() / 2;
              const label = rowKey.length > 26 ? `${rowKey.slice(0, 24)}…` : rowKey;
              return (
                <g key={rowKey}>
                  <line
                    x1={0}
                    x2={layout.innerWidth}
                    y1={bandMid}
                    y2={bandMid}
                    stroke="var(--border-subtle, rgba(255,255,255,0.06))"
                    strokeDasharray="2,3"
                  />
                  <text
                    x={-10}
                    y={bandMid}
                    dy="0.32em"
                    textAnchor="end"
                    fill="var(--text-secondary, #8b949e)"
                    style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono, monospace)' }}
                  >
                    {label}
                  </text>
                </g>
              );
            })}

            {/* Today reference line */}
            <line
              x1={todayX}
              x2={todayX}
              y1={-4}
              y2={layout.innerHeight}
              stroke="var(--accent-cyan, #06b6d4)"
              strokeWidth={1.25}
              strokeDasharray="3,3"
              opacity={0.85}
            />

            {/* Gantt bars & dots for each lot */}
            {lots.map(lot => {
              const y = layout.yScale(lot.rowKey);
              if (y === undefined) return null;
              const xStart = layout.xScale(lot.purchaseDate);
              const xEnd = layout.xScale(lot.ltcgDate);
              const barH = Math.max(6, Math.min(10, layout.yScale.bandwidth() * 0.55));
              const barY = y + (layout.yScale.bandwidth() - barH) / 2;
              const bandMid = y + layout.yScale.bandwidth() / 2;
              const color = lot.isLtcgEligible
                ? 'var(--profit-green, #10b981)'
                : 'var(--accent-amber, #f59e0b)';

              const handleEnter = (e: React.MouseEvent<SVGGElement>) => {
                setHoveredLot({ lot, x: e.clientX, y: e.clientY });
              };

              return (
                <g
                  key={lot.id}
                  className="cas-timeline-lot"
                  onMouseEnter={handleEnter}
                  onMouseMove={handleEnter}
                  onMouseLeave={() => setHoveredLot(null)}
                >
                  <rect
                    x={Math.min(xStart, xEnd)}
                    y={barY}
                    width={Math.max(4, Math.abs(xEnd - xStart))}
                    height={barH}
                    rx={barH / 2}
                    fill={color}
                    fillOpacity={lot.isLtcgEligible ? 0.35 : 0.22}
                    stroke={color}
                    strokeWidth={1}
                  />
                  <circle
                    cx={xStart}
                    cy={bandMid}
                    r={3.5}
                    fill="var(--text-primary, #f0f6fc)"
                    stroke={color}
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={xEnd}
                    cy={bandMid}
                    r={4}
                    fill={color}
                    stroke="var(--bg-card, #0d1117)"
                    strokeWidth={1.25}
                  />
                </g>
              );
            })}

            {/* Bottom time axis */}
            <g
              ref={xAxisRef}
              transform={`translate(0, ${layout.innerHeight})`}
            />
          </g>
        </svg>

        {hoveredLot && (
          <div
            className="cas-timeline-tooltip"
            style={{
              left: `${hoveredLot.x + 12}px`,
              top: `${hoveredLot.y - 12}px`,
            }}
          >
            <div className="cas-tooltip-scheme">{hoveredLot.lot.schemeName}</div>
            <div className="cas-tooltip-meta mono">Folio: {hoveredLot.lot.folioNumber}</div>
            <div className="cas-tooltip-grid mono">
              <span>Units / Value</span>
              <span>
                {hoveredLot.lot.units.toFixed(2)} &middot; {formatCurrency(hoveredLot.lot.value)}
              </span>
              <span>Purchase Date</span>
              <span>{formatShortDate(hoveredLot.lot.purchaseDate)}</span>
              <span>LTCG Eligible</span>
              <span
                style={{
                  color: hoveredLot.lot.isLtcgEligible
                    ? 'var(--profit-green, #10b981)'
                    : 'var(--accent-amber, #f59e0b)',
                }}
              >
                {formatShortDate(hoveredLot.lot.ltcgDate)} (
                {hoveredLot.lot.isLtcgEligible ? 'Eligible' : `${hoveredLot.lot.daysToLtcg}d left`})
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface CASImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportSuccess?: () => void;
  accounts?: Account[];
}

export const CASImporterModal: React.FC<CASImporterModalProps> = ({
  isOpen,
  onClose,
  onImportSuccess,
  accounts = []
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [panPassword, setPanPassword] = useState('');
  const [isDragActive, setIsDragActive] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<CASParseResult | null>(null);
  const [selectedFolios, setSelectedFolios] = useState<Set<string>>(new Set());
  const [targetAccountId, setTargetAccountId] = useState('external_cas');
  const [isImporting, setIsImporting] = useState(false);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setParseError(null);
      setParsedResult(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
      setParseError(null);
      setParsedResult(null);
    }
  };

  const handleParse = async () => {
    if (!selectedFile) {
      setParseError('Please select a CAMS/KFintech CAS file first.');
      return;
    }

    setIsParsing(true);
    setParseError(null);
    try {
      const res = await parseCASFile(selectedFile, panPassword);
      setParsedResult(res);
      // Select all folios by default
      const allKeys = new Set(res.folios.map(f => `${f.folio_number}_${f.symbol}`));
      setSelectedFolios(allKeys);
    } catch (err: any) {
      setParseError(err.message || 'Failed to parse CAS statement.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleToggleFolio = (key: string) => {
    setSelectedFolios(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleToggleAll = () => {
    if (!parsedResult) return;
    if (selectedFolios.size === parsedResult.folios.length) {
      setSelectedFolios(new Set());
    } else {
      const allKeys = new Set(parsedResult.folios.map(f => `${f.folio_number}_${f.symbol}`));
      setSelectedFolios(allKeys);
    }
  };

  const handleExecuteImport = async () => {
    if (!parsedResult) return;
    const toImport = parsedResult.folios.filter(f => selectedFolios.has(`${f.folio_number}_${f.symbol}`));
    if (toImport.length === 0) {
      setParseError('Please select at least one folio to import.');
      return;
    }

    setIsImporting(true);
    setParseError(null);
    try {
      const res = await importCASFolios(toImport, targetAccountId);
      setImportSuccessMsg(res.message || `Successfully imported ${toImport.length} folios.`);
      setTimeout(() => {
        if (onImportSuccess) onImportSuccess();
        onClose();
      }, 1400);
    } catch (err: any) {
      setParseError(err.message || 'Failed to import folios into portfolio.');
    } finally {
      setIsImporting(false);
    }
  };

  const resetAll = () => {
    setSelectedFile(null);
    setPanPassword('');
    setParsedResult(null);
    setParseError(null);
    setImportSuccessMsg(null);
  };

  return (
    <div role="presentation" className="cas-importer-overlay" onClick={onClose}>
      <div role="presentation" className="cas-importer-container" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="cas-importer-header">
          <div className="cas-title-stack">
            <div className="cas-badge-row">
              <span className="cas-category-badge">Institutional CAS Ingestion</span>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                CAMS &middot; KFintech &middot; MF Central
              </span>
            </div>
            <h3 className="cas-title">
              <UploadCloud size={20} color="var(--accent-cyan)" />
              Import Consolidated Mutual Fund Folios
            </h3>
            <p className="cas-subtitle">
              Seamlessly import external SOA / physical folios into Vaultra with regular-to-direct commission leak detection.
            </p>
          </div>
          <button className="cas-close-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="cas-importer-body">
          {importSuccessMsg && (
            <div className="cas-alert-success">
              <CheckCircle2 size={16} />
              <span>{importSuccessMsg}</span>
            </div>
          )}

          {parseError && (
            <div className="cas-alert-error">
              <AlertTriangle size={16} />
              <span>{parseError}</span>
            </div>
          )}

          {!parsedResult ? (
            /* Upload & Configure Mode */
            <>
              <div
                className={`cas-dropzone ${isDragActive ? 'drag-active' : ''}`}
                onDragOver={e => { e.preventDefault(); setIsDragActive(true); }}
                onDragLeave={() => setIsDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.csv,.json,.txt"
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />
                <div className="cas-dropzone-icon">
                  <UploadCloud size={24} />
                </div>
                {selectedFile ? (
                  <div className="cas-file-active-badge">
                    <FileText size={14} />
                    <span>{selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                  </div>
                ) : (
                  <>
                    <span className="cas-dropzone-title">Click to browse or drop your CAS file here</span>
                    <span className="cas-dropzone-formats">Supports CAMS/KFintech PDF, CSV, JSON & TXT statements</span>
                  </>
                )}
              </div>

              {/* Password Box */}
              <div className="cas-password-box">
                <label className="cas-password-label">
                  <Lock size={13} color="var(--accent-cyan)" />
                  Statement Password / Investor PAN
                </label>
                <div className="cas-password-input-wrap">
                  <input
                    type="text"
                    className="cas-password-input"
                    placeholder="Enter PAN in UPPERCASE (e.g. ABCDE1234F)"
                    value={panPassword}
                    maxLength={10}
                    onChange={e => setPanPassword(e.target.value.toUpperCase())}
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isParsing || !selectedFile}
                    onClick={handleParse}
                    style={{ minWidth: '120px', padding: '8px 16px' }}
                  >
                    {isParsing ? (
                      <>
                        <Loader2 size={13} className="spin" /> Parsing...
                      </>
                    ) : (
                      <>
                        Parse Statement <ArrowRight size={13} />
                      </>
                    )}
                  </button>
                </div>
                <span className="cas-password-hint">
                  Most CAMS & KFintech PDF statements are encrypted using the first holder's PAN number in uppercase.
                </span>
              </div>

              <CASFolioTimelineChart parsedResult={null} />
            </>
          ) : (
            /* Review & Import Mode */
            <>
              {/* Header Info Banner */}
              <div className="cas-review-header">
                <div className="cas-investor-info">
                  <div className="cas-investor-avatar">
                    {parsedResult.metadata.investor_name.charAt(0)}
                  </div>
                  <div>
                    <div className="mono bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                      {parsedResult.metadata.investor_name}
                    </div>
                    <div className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                      PAN: {parsedResult.metadata.investor_pan} &middot; Source: {parsedResult.metadata.rta}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span className="group-items-badge">
                    {parsedResult.metadata.total_schemes_found} Schemes ({parsedResult.metadata.direct_schemes_count} Direct, {parsedResult.metadata.regular_schemes_count} Regular)
                  </span>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: '11px', padding: '3px 10px' }}
                    onClick={resetAll}
                  >
                    Upload Another
                  </button>
                </div>
              </div>

              {/* KPI Stat Cards */}
              <div className="cas-stats-grid">
                <div className="cas-stat-card">
                  <span className="cas-stat-label">Total Valuation</span>
                  <span className="cas-stat-val mono">{formatCurrency(parsedResult.summary.total_valuation)}</span>
                  <span className="cas-stat-sub mono">Cost: {formatCurrency(parsedResult.summary.total_invested)}</span>
                </div>

                <div className="cas-stat-card">
                  <span className="cas-stat-label">Unrealized Gain</span>
                  <span className={`cas-stat-val mono ${parsedResult.summary.total_pnl >= 0 ? 'profit' : 'loss'}`}>
                    {parsedResult.summary.total_pnl >= 0 ? '+' : ''}{formatCurrency(parsedResult.summary.total_pnl)}
                  </span>
                  <span className="cas-stat-sub mono bold">
                    ({formatPercent(parsedResult.summary.total_pnl_pct)})
                  </span>
                </div>

                {parsedResult.summary.has_regular_plan_drag ? (
                  <div className="cas-stat-card commission-warning">
                    <span className="cas-stat-label" style={{ color: 'var(--accent-amber)' }}>
                      Distributor TER Commission Leak
                    </span>
                    <span className="cas-stat-val mono" style={{ color: 'var(--accent-amber)' }}>
                      {formatCurrency(parsedResult.summary.annual_regular_ter_drag_rupee)} / yr
                    </span>
                    <span className="cas-stat-sub" style={{ color: 'var(--accent-amber)', opacity: 0.9 }}>
                      ~{formatCurrency(parsedResult.summary.ten_year_compounded_drag_rupee)} lost over 10 yrs
                    </span>
                  </div>
                ) : (
                  <div className="cas-stat-card" style={{ borderColor: 'rgba(16, 185, 129, 0.3)' }}>
                    <span className="cas-stat-label" style={{ color: 'var(--profit-green)' }}>
                      100% Direct Plan Efficiency
                    </span>
                    <span className="cas-stat-val mono" style={{ color: 'var(--profit-green)', fontSize: '14px' }}>
                      ₹0 Commission Drag
                    </span>
                    <span className="cas-stat-sub" style={{ color: 'var(--profit-green)' }}>
                      Zero distributor commissions paid
                    </span>
                  </div>
                )}
              </div>

              <CASFolioTimelineChart parsedResult={parsedResult} />

              {/* Folios Table */}
              <div className="cas-table-wrap">
                <table className="cas-table">
                  <thead>
                    <tr>
                      <th style={{ width: '36px' }}>
                        <input
                          type="checkbox"
                          checked={selectedFolios.size === parsedResult.folios.length}
                          onChange={handleToggleAll}
                        />
                      </th>
                      <th>Scheme & Folio</th>
                      <th>Plan Type</th>
                      <th style={{ textAlign: 'right' }}>Units</th>
                      <th style={{ textAlign: 'right' }}>NAV</th>
                      <th style={{ textAlign: 'right' }}>Valuation</th>
                      <th style={{ textAlign: 'right' }}>Annual Leak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedResult.folios.map((f, i) => {
                      const key = `${f.folio_number}_${f.symbol}`;
                      const isSelected = selectedFolios.has(key);
                      return (
                        <tr key={key || i} onClick={() => handleToggleFolio(key)} style={{ cursor: 'pointer' }}>
                          <td onClick={e => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleFolio(key)}
                            />
                          </td>
                          <td>
                            <div className="bold" style={{ fontSize: '12px' }}>{f.scheme_name}</div>
                            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              Folio: {f.folio_number} &middot; {f.amc}
                            </div>
                          </td>
                          <td>
                            <span className={`cas-plan-badge ${f.is_regular_plan ? 'regular' : 'direct'}`}>
                              {f.plan_type}
                            </span>
                          </td>
                          <td className="mono" style={{ textAlign: 'right' }}>{f.units.toFixed(2)}</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatCurrency(f.nav)}</td>
                          <td className="mono bold" style={{ textAlign: 'right' }}>{formatCurrency(f.current_value)}</td>
                          <td className="mono" style={{ textAlign: 'right', color: f.is_regular_plan ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                            {f.is_regular_plan ? formatCurrency(f.annual_ter_drag_rupee) : '₹0'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="cas-importer-footer">
          <div className="cas-footer-left">
            {parsedResult && (
              <>
                <span className="mono bold" style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                  {selectedFolios.size} / {parsedResult.folios.length} Selected
                </span>
                <select
                  className="cas-target-select"
                  value={targetAccountId}
                  onChange={e => setTargetAccountId(e.target.value)}
                  title="Select Target Account Vault for Imported Folios"
                >
                  <option value="external_cas">Vault: External CAS (CAMS/KFintech)</option>
                  {accounts.map(acc => (
                    <option key={acc.id} value={acc.id}>
                      Vault: {acc.label || acc.id} ({acc.broker})
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="cas-footer-right">
            <button type="button" className="btn-secondary" onClick={onClose} style={{ padding: '6px 14px' }}>
              Cancel
            </button>
            {parsedResult && (
              <button
                type="button"
                className="btn-primary"
                disabled={isImporting || selectedFolios.size === 0}
                onClick={handleExecuteImport}
                style={{ padding: '6px 18px', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                {isImporting ? (
                  <>
                    <Loader2 size={13} className="spin" /> Importing...
                  </>
                ) : (
                  <>
                    <Check size={14} /> Import {selectedFolios.size} Folios
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
