import React, { useState, useRef } from 'react';
import {
  X,
  UploadCloud,
  FileText,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Sparkles,
  Check,
  ArrowRight
} from 'lucide-react';
import { Account } from '../types';
import { formatCurrency, formatPercent } from '../utils/formatters';
import { parseCASFile, importCASFolios, CASParseResult } from '../utils/api';
import './CASImporterModal.css';

interface CASImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportSuccess?: () => void;
  accounts?: Account[];
}

const DEMO_CAS_STATEMENT: CASParseResult = {
  success: true,
  metadata: {
    investor_name: 'Manven Pratap Singh',
    investor_pan: 'LV5439PANX',
    rta: 'CAMS eCAS Consolidated',
    total_schemes_found: 5,
    regular_schemes_count: 2,
    direct_schemes_count: 3
  },
  summary: {
    total_valuation: 845200.0,
    total_invested: 672000.0,
    total_pnl: 173200.0,
    total_pnl_pct: 25.77,
    annual_regular_ter_drag_rupee: 2890.0,
    ten_year_compounded_drag_rupee: 41250.0,
    has_regular_plan_drag: true
  },
  folios: [
    {
      folio_number: '12498701/92',
      scheme_name: 'Parag Parikh Flexi Cap Fund - Direct Plan - Growth',
      raw_scheme_name: 'PPFAS Flexi Cap Fund Direct Growth',
      amc: 'Parag Parikh Mutual Fund',
      isin: 'INF846K01EW2',
      symbol: 'INF846K01EW2',
      tradingsymbol: 'INF846K01EW2',
      units: 2450.125,
      quantity: 2450.125,
      nav: 84.12,
      last_nav: 84.12,
      invested_amount: 150000.0,
      current_value: 206104.51,
      pnl: 56104.51,
      pnl_pct: 37.4,
      plan_type: 'DIRECT',
      is_regular_plan: false,
      option: 'GROWTH',
      asset_class: 'Equity',
      annual_ter_drag_rupee: 0.0,
      ten_year_compounded_drag_rupee: 0.0,
      rta: 'CAMS',
      source: 'EXTERNAL_CAS'
    },
    {
      folio_number: '98432104/11',
      scheme_name: 'Mirae Asset Large & Midcap Fund - Regular Plan - Growth',
      raw_scheme_name: 'Mirae Asset Large & Midcap Regular Growth',
      amc: 'Mirae Asset Mutual Fund',
      isin: 'INF769K01EY8',
      symbol: 'INF769K01EY8',
      tradingsymbol: 'INF769K01EY8',
      units: 1420.5,
      quantity: 1420.5,
      nav: 125.4,
      last_nav: 125.4,
      invested_amount: 140000.0,
      current_value: 178130.7,
      pnl: 38130.7,
      pnl_pct: 27.24,
      plan_type: 'REGULAR',
      is_regular_plan: true,
      option: 'GROWTH',
      asset_class: 'Equity',
      annual_ter_drag_rupee: 1514.11,
      ten_year_compounded_drag_rupee: 21500.0,
      rta: 'KFintech',
      source: 'EXTERNAL_CAS'
    },
    {
      folio_number: '55612344/08',
      scheme_name: 'HDFC Mid-Cap Opportunities Fund - Regular Plan - Growth',
      raw_scheme_name: 'HDFC Mid-Cap Opportunities Regular Growth',
      amc: 'HDFC Mutual Fund',
      isin: 'INF179K01965',
      symbol: 'INF179K01965',
      tradingsymbol: 'INF179K01965',
      units: 890.25,
      quantity: 890.25,
      nav: 182.3,
      last_nav: 182.3,
      invested_amount: 132000.0,
      current_value: 162292.58,
      pnl: 30292.58,
      pnl_pct: 22.95,
      plan_type: 'REGULAR',
      is_regular_plan: true,
      option: 'GROWTH',
      asset_class: 'Equity',
      annual_ter_drag_rupee: 1379.49,
      ten_year_compounded_drag_rupee: 19750.0,
      rta: 'CAMS',
      source: 'EXTERNAL_CAS'
    },
    {
      folio_number: '77210984/33',
      scheme_name: 'UTI Nifty 50 Index Fund - Direct Plan - Growth',
      raw_scheme_name: 'UTI Nifty 50 Index Fund Direct Growth',
      amc: 'UTI Mutual Fund',
      isin: 'INF209K01164',
      symbol: 'INF209K01164',
      tradingsymbol: 'INF209K01164',
      units: 1080.0,
      quantity: 1080.0,
      nav: 184.2,
      last_nav: 184.2,
      invested_amount: 150000.0,
      current_value: 198936.0,
      pnl: 48936.0,
      pnl_pct: 32.62,
      plan_type: 'DIRECT',
      is_regular_plan: false,
      option: 'GROWTH',
      asset_class: 'Equity',
      annual_ter_drag_rupee: 0.0,
      ten_year_compounded_drag_rupee: 0.0,
      rta: 'CAMS',
      source: 'EXTERNAL_CAS'
    },
    {
      folio_number: '44109822/15',
      scheme_name: 'Quant Small Cap Fund - Direct Plan - Growth',
      raw_scheme_name: 'Quant Small Cap Fund Direct Growth',
      amc: 'Quant Mutual Fund',
      isin: 'INF966L01AA3',
      symbol: 'INF966L01AA3',
      tradingsymbol: 'INF966L01AA3',
      units: 420.0,
      quantity: 420.0,
      nav: 237.47,
      last_nav: 237.47,
      invested_amount: 100000.0,
      current_value: 99736.21,
      pnl: -263.79,
      pnl_pct: -0.26,
      plan_type: 'DIRECT',
      is_regular_plan: false,
      option: 'GROWTH',
      asset_class: 'Equity',
      annual_ter_drag_rupee: 0.0,
      ten_year_compounded_drag_rupee: 0.0,
      rta: 'KFintech',
      source: 'EXTERNAL_CAS'
    }
  ]
};

export const CASImporterModal: React.FC<CASImporterModalProps> = ({
  isOpen,
  onClose,
  onImportSuccess,
  accounts = []
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'demo'>('upload');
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

  const handleLoadDemo = () => {
    setParsedResult(DEMO_CAS_STATEMENT);
    const allKeys = new Set(DEMO_CAS_STATEMENT.folios.map(f => `${f.folio_number}_${f.symbol}`));
    setSelectedFolios(allKeys);
    setParseError(null);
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
    <div className="cas-importer-overlay" onClick={onClose}>
      <div className="cas-importer-container" onClick={e => e.stopPropagation()}>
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

        {/* Tab Switcher */}
        {!parsedResult && (
          <div className="cas-tab-switcher">
            <button
              type="button"
              className={`cas-tab-btn ${activeTab === 'upload' ? 'active' : ''}`}
              onClick={() => { setActiveTab('upload'); setParseError(null); }}
            >
              <FileText size={13} /> Upload Statement
            </button>
            <button
              type="button"
              className={`cas-tab-btn ${activeTab === 'demo' ? 'active' : ''}`}
              onClick={() => { setActiveTab('demo'); handleLoadDemo(); }}
            >
              <Sparkles size={13} color="var(--accent-amber)" /> Load CAMS Demo Statement
            </button>
          </div>
        )}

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
