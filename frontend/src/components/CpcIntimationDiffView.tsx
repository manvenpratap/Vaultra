import React, { useState, useEffect } from 'react';
import {
  FileDiff,
  AlertCircle,
  Download,
  RefreshCw,
  CheckCircle2,
  Copy,
  Check,
  ShieldCheck,
  Scale,
  Building,
  AlertTriangle
} from 'lucide-react';
import {
  fetchCpcIntimations,
  fetchCpcAnalysis,
  fetchSection154Draft,
  getCpcIntimationCsvUrl,
  CpcAnalysisResult,
  CpcIntimationItem
} from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import './CpcIntimationDiffView.css';

interface CpcIntimationDiffViewProps {
  pan?: string;
  ay?: string;
}

export const CpcIntimationDiffView: React.FC<CpcIntimationDiffViewProps> = ({
  pan = 'ABCDE1234F',
  ay = '2026-27'
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [intimations, setIntimations] = useState<CpcIntimationItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [analysis, setAnalysis] = useState<CpcAnalysisResult | null>(null);
  const [legalDraft, setLegalDraft] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Sub-tabs
  const [activeTab, setActiveTab] = useState<'VARIANCE' | 'DISCREPANCIES' | 'LEGAL_DRAFT'>('VARIANCE');
  const [copiedDraft, setCopiedDraft] = useState<boolean>(false);

  const loadIntimations = () => {
    setLoading(true);
    setError(null);
    fetchCpcIntimations(pan, ay)
      .then((res) => {
        const list = res.intimations || [];
        setIntimations(list);
        if (list.length > 0) {
          const currentId = selectedId && list.some(i => i.intimation_id === selectedId) ? selectedId : list[0].intimation_id;
          setSelectedId(currentId);
          loadAnalysis(currentId);
        } else {
          setLoading(false);
        }
      })
      .catch((err) => {
        setError(err.message || 'Failed to load CPC Section 143(1) intimations.');
        setLoading(false);
      });
  };

  const loadAnalysis = (id: string) => {
    setLoading(true);
    Promise.all([fetchCpcAnalysis(id), fetchSection154Draft(id)])
      .then(([anRes, draftRes]) => {
        setAnalysis(anRes);
        setLegalDraft(draftRes.legal_draft || '');
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Failed to analyze intimation differences.');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadIntimations();
  }, [pan, ay]);

  const handleSelectIntimation = (id: string) => {
    setSelectedId(id);
    loadAnalysis(id);
  };

  const handleCopyDraft = () => {
    if (!legalDraft) return;
    navigator.clipboard.writeText(legalDraft);
    setCopiedDraft(true);
    setTimeout(() => setCopiedDraft(false), 2000);
  };

  return (
    <div className="cpc-diff-container">
      {/* Top Header */}
      <div className="cpc-diff-header">
        <div className="cpc-diff-title-group">
          <div className="cpc-diff-icon-badge">
            <FileDiff className="w-6 h-6 text-rose-400" />
          </div>
          <div>
            <h2 className="cpc-diff-heading">CPC Section 143(1) Intimation Diff &amp; Section 154 Rectification Engine</h2>
            <p className="cpc-diff-subheading">
              Automated Prima Facie Adjustment Reconciliation · Unjustified Tax Demand Sieve · Section 154 Online Rectification Draft
            </p>
          </div>
        </div>

        <div className="cpc-diff-actions">
          <button className="cpc-diff-btn cpc-diff-btn-secondary" onClick={() => loadAnalysis(selectedId)} disabled={loading || !selectedId}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {selectedId && (
            <a
              href={getCpcIntimationCsvUrl(selectedId)}
              className="cpc-diff-btn cpc-diff-btn-secondary"
              download
              title="Download CA-Ready Variance CSV"
            >
              <Download className="w-4 h-4 mr-1.5" />
              Export Variance CSV
            </a>
          )}
          <button className="cpc-diff-btn cpc-diff-btn-primary" onClick={handleCopyDraft} disabled={!legalDraft}>
            {copiedDraft ? (
              <>
                <Check className="w-4 h-4 mr-1.5 text-white" />
                Copied Application!
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 mr-1.5" />
                Copy Section 154 Draft
              </>
            )}
          </button>
        </div>
      </div>

      {/* Intimation Selector Bar */}
      {intimations.length > 0 && (
        <div className="cpc-selector-bar">
          <div className="cpc-selector-label">
            <span>Logged Intimation:</span>
          </div>
          <select
            className="cpc-selector-select"
            value={selectedId}
            onChange={(e) => handleSelectIntimation(e.target.value)}
          >
            {intimations.map((i) => (
              <option key={i.intimation_id} value={i.intimation_id}>
                {i.intimation_id} · {i.din} · Date: {i.intimation_date} · Demand: ₹{i.total_demand_amount.toLocaleString('en-IN')}
              </option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <div className="cpc-error-banner">
          <AlertCircle className="w-5 h-5 mr-2 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !analysis && (
        <div className="cpc-loading-state">
          <RefreshCw className="w-8 h-8 animate-spin text-rose-400 mb-2" />
          <span>Analyzing CPC Section 143(1) Order vs Filed Return...</span>
        </div>
      )}

      {analysis && (
        <>
          {/* Top Bento KPI Grid */}
          <div className="cpc-kpi-grid">
            {/* Card 1: Communication Status */}
            <div className="cpc-kpi-card highlight-demand">
              <div className="cpc-kpi-header">
                <span className="cpc-kpi-title">CPC Communication Status</span>
                <AlertTriangle className="w-4 h-4 text-rose-400" />
              </div>
              <div className="cpc-kpi-value text-rose-400">
                {formatCurrency(analysis.cpc_total_demand)}
              </div>
              <div className="cpc-kpi-subtext">
                DIN: {analysis.din.substring(0, 18)}... · Dated: {analysis.intimation_date}
              </div>
            </div>

            {/* Card 2: Unjustified Demand */}
            <div className="cpc-kpi-card highlight-disputed">
              <div className="cpc-kpi-header">
                <span className="cpc-kpi-title">Unjustified Disputed Demand</span>
                <Scale className="w-4 h-4 text-amber-400" />
              </div>
              <div className="cpc-kpi-value text-amber-400">
                {formatCurrency(analysis.unjustified_demand_amount)}
              </div>
              <div className="cpc-kpi-subtext">
                From omitted Section 194S TDS &amp; consequential Section 234B/C interest
              </div>
            </div>

            {/* Card 3: Rectification Readiness */}
            <div className="cpc-kpi-card">
              <div className="cpc-kpi-header">
                <span className="cpc-kpi-title">Rectification Readiness</span>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="cpc-kpi-value text-emerald-400">
                {analysis.rectification_readiness_score}%
              </div>
              <div className="cpc-kpi-subtext">
                Full 26AS/AIS credit trail &amp; binding High Court precedents attached
              </div>
            </div>

            {/* Card 4: Recommended Remedy */}
            <div className="cpc-kpi-card">
              <div className="cpc-kpi-header">
                <span className="cpc-kpi-title">Statutory Remedy</span>
                <Building className="w-4 h-4 text-indigo-400" />
              </div>
              <div className="cpc-kpi-value text-xs font-mono text-indigo-300">
                SECTION 154 ONLINE
              </div>
              <div className="cpc-kpi-subtext">
                Statutory response window: {analysis.statutory_remedy_window_days} days from receipt
              </div>
            </div>
          </div>

          {/* Sub-tab Navigation */}
          <div className="cpc-tab-nav">
            <button
              className={`cpc-tab-btn ${activeTab === 'VARIANCE' ? 'active' : ''}`}
              onClick={() => setActiveTab('VARIANCE')}
            >
              <FileDiff className="w-4 h-4 mr-2" />
              Side-by-Side Variance Diff ({analysis.variance_rows.length} lines)
            </button>
            <button
              className={`cpc-tab-btn ${activeTab === 'DISCREPANCIES' ? 'active' : ''}`}
              onClick={() => setActiveTab('DISCREPANCIES')}
            >
              <AlertCircle className="w-4 h-4 mr-2" />
              Discrepancy Root Causes ({analysis.discrepancies.length})
            </button>
            <button
              className={`cpc-tab-btn ${activeTab === 'LEGAL_DRAFT' ? 'active' : ''}`}
              onClick={() => setActiveTab('LEGAL_DRAFT')}
            >
              <Scale className="w-4 h-4 mr-2" />
              Official Section 154 Legal Application
            </button>
          </div>

          {/* Sub-tab 1: Variance Diff Table */}
          {activeTab === 'VARIANCE' && (
            <div className="cpc-section-card">
              <div className="cpc-card-header">
                <div>
                  <h3 className="cpc-card-title">Line-by-Line Statutory Variance Matrix</h3>
                  <p className="cpc-card-desc">
                    Direct comparison between values reported in your filed return and values computed by the CPC processing engine.
                  </p>
                </div>
              </div>

              <div className="cpc-table-wrapper">
                <table className="cpc-table">
                  <thead>
                    <tr>
                      <th>Schedule / Income Head</th>
                      <th className="text-right">As Filed by Assessee (INR)</th>
                      <th className="text-right">As Computed by CPC (INR)</th>
                      <th className="text-right">Variance / Difference</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.variance_rows.map((row) => (
                      <tr key={row.item_key} className={row.status === 'MISMATCH' ? 'row-mismatch' : ''}>
                        <td className="font-medium text-slate-200">{row.label}</td>
                        <td className="text-right font-mono">{formatCurrency(row.filed_value)}</td>
                        <td className="text-right font-mono">{formatCurrency(row.cpc_value)}</td>
                        <td className={`text-right font-mono font-semibold ${row.difference > 0 ? 'text-rose-400' : row.difference < 0 ? 'text-amber-400' : 'text-slate-400'}`}>
                          {row.difference === 0 ? '₹0.00' : (row.difference > 0 ? `+${formatCurrency(row.difference)}` : formatCurrency(row.difference))}
                        </td>
                        <td>
                          {row.status === 'MATCHED' ? (
                            <span className="cpc-tag-matched">
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                              MATCHED
                            </span>
                          ) : (
                            <span className="cpc-tag-mismatch">
                              <AlertCircle className="w-3.5 h-3.5 mr-1" />
                              MISMATCH
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Sub-tab 2: Discrepancy Causes */}
          {activeTab === 'DISCREPANCIES' && (
            <div className="cpc-section-card">
              <div className="cpc-card-header">
                <div>
                  <h3 className="cpc-card-title">Prima Facie Discrepancy Root Causes &amp; Statutory Grounds</h3>
                  <p className="cpc-card-desc">
                    Isolates exact technical reasons behind CPC prima facie adjustments and prescribes lawful grounds for rectification.
                  </p>
                </div>
              </div>

              <div className="cpc-discrepancy-list">
                {analysis.discrepancies.map((disc, idx) => (
                  <div key={idx} className="cpc-discrepancy-item">
                    <div className="cpc-disc-head">
                      <div>
                        <span className="cpc-disc-title">{disc.title}</span>
                        <div className="cpc-disc-code font-mono text-xs text-rose-400">{disc.issue_code}</div>
                      </div>
                      <div className="cpc-disc-amt font-mono text-rose-400 font-bold text-lg">
                        +{formatCurrency(disc.amount)}
                      </div>
                    </div>
                    <div className="cpc-disc-body">
                      <div className="cpc-disc-field">
                        <strong>Observed Fact:</strong> {disc.description}
                      </div>
                      <div className="cpc-disc-field">
                        <strong>Statutory Ground:</strong> {disc.statutory_ground}
                      </div>
                      <div className="cpc-disc-field highlight">
                        <strong>Actionable Remedy:</strong> {disc.remedy}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sub-tab 3: Legal Draft 154 */}
          {activeTab === 'LEGAL_DRAFT' && (
            <div className="cpc-section-card">
              <div className="cpc-card-header">
                <div>
                  <h3 className="cpc-card-title">Formal Application for Rectification under Section 154</h3>
                  <p className="cpc-card-desc">
                    Ready to copy and submit on the Income Tax Portal (e-File &gt; Rectification Request &gt; Section 154).
                  </p>
                </div>
                <button className="cpc-diff-btn cpc-diff-btn-secondary" onClick={handleCopyDraft}>
                  {copiedDraft ? (
                    <>
                      <Check className="w-4 h-4 mr-1.5 text-emerald-400" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 mr-1.5" />
                      Copy Text
                    </>
                  )}
                </button>
              </div>

              <div className="cpc-legal-box">
                <pre>{legalDraft}</pre>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
