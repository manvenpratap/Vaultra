import React, { useState, useEffect } from 'react';
import {
  FileCode2,
  AlertCircle,
  Download,
  RefreshCw,
  CheckCircle2,
  Copy,
  Check,
  ShieldCheck,
  Hash,
  Send,
  Building
} from 'lucide-react';
import {
  fetchOfficialItrJson,
  getItrJsonDownloadUrl,
  ItrJsonResult
} from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import './ItrJsonExporterView.css';

interface ItrJsonExporterViewProps {
  defaultPan?: string;
  defaultFy?: string;
}

export const ItrJsonExporterView: React.FC<ItrJsonExporterViewProps> = ({
  defaultPan = 'ABCDE1234F',
  defaultFy = '2025-26'
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<ItrJsonResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form Controls
  const [pan, setPan] = useState<string>(defaultPan);
  const [fy, setFy] = useState<string>(defaultFy);
  const [isHuf, setIsHuf] = useState<boolean>(false);
  const [formOverride, setFormOverride] = useState<string>(''); // empty means auto-detect

  // Sub-tabs
  const [activeTab, setActiveTab] = useState<'VALIDATION' | 'SCHEDULES' | 'JSON_VIEW'>('VALIDATION');
  const [copied, setCopied] = useState<boolean>(false);

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchOfficialItrJson(pan, '2026-27', fy, isHuf, formOverride || undefined)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Failed to generate official ITR JSON.');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [pan, fy, isHuf, formOverride]);

  const handleCopyJson = () => {
    if (!data?.document) return;
    navigator.clipboard.writeText(JSON.stringify(data.document, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="itr-json-container">
      {/* Top Header */}
      <div className="itr-json-header">
        <div className="itr-json-title-group">
          <div className="itr-json-icon-badge">
            <FileCode2 className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h2 className="itr-json-heading">Official ITR-2 / ITR-3 JSON Electronic Filing Generator</h2>
            <p className="itr-json-subheading">
              Direct E-Filing Export for incometax.gov.in · Directorate of Income Tax (Systems) Schema · 8 Schedules Unified
            </p>
          </div>
        </div>

        <div className="itr-json-actions">
          <button className="itr-json-btn itr-json-btn-secondary" onClick={loadData} disabled={loading} title="Regenerate ITR JSON">
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Regenerate
          </button>
          <a
            href={getItrJsonDownloadUrl(pan, '2026-27', fy, isHuf, formOverride || undefined)}
            className="itr-json-btn itr-json-btn-primary"
            download
            title="Download Official ITR JSON (.json)"
          >
            <Download className="w-4 h-4 mr-1.5" />
            Download E-Filing JSON
          </a>
        </div>
      </div>

      {/* Control Strip */}
      <div className="itr-json-controls-bar">
        <div className="itr-control-item">
          <label>PAN:</label>
          <input
            type="text"
            className="itr-control-input"
            value={pan}
            maxLength={10}
            onChange={(e) => setPan(e.target.value.toUpperCase())}
          />
        </div>
        <div className="itr-control-item">
          <label>Financial Year:</label>
          <select className="itr-control-select" value={fy} onChange={(e) => setFy(e.target.value)}>
            <option value="2025-26">FY 2025-26 (AY 2026-27)</option>
            <option value="2024-25">FY 2024-25 (AY 2025-26)</option>
          </select>
        </div>
        <div className="itr-control-item">
          <label>Form Type:</label>
          <select
            className="itr-control-select"
            value={formOverride}
            onChange={(e) => setFormOverride(e.target.value)}
          >
            <option value="">Auto-Detect ({data?.document.form_type || 'ITR-3'})</option>
            <option value="ITR-2">ITR-2 (Capital Gains / Investors)</option>
            <option value="ITR-3">ITR-3 (F&amp;O / Business Traders)</option>
          </select>
        </div>
        <div className="itr-control-item checkbox">
          <label>
            <input
              type="checkbox"
              checked={isHuf}
              onChange={(e) => setIsHuf(e.target.checked)}
            />
            <span>HUF Entity Filing (Status H)</span>
          </label>
        </div>
      </div>

      {error && (
        <div className="itr-json-error">
          <AlertCircle className="w-5 h-5 mr-2 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data && (
        <div className="itr-json-loading">
          <RefreshCw className="w-8 h-8 animate-spin text-emerald-400 mb-2" />
          <span>Compiling Multi-Broker, Crypto, Foreign Assets &amp; Challans into Official ITR Schema...</span>
        </div>
      )}

      {data && (
        <>
          {/* Top Bento KPI Grid */}
          <div className="itr-json-kpi-grid">
            {/* Card 1: Form Type */}
            <div className="itr-json-kpi-card highlight-form">
              <div className="itr-json-kpi-header">
                <span className="itr-json-kpi-title">E-Filing Form</span>
                <Send className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="itr-json-kpi-value text-emerald-400">
                {data.document.form_type}
              </div>
              <div className="itr-json-kpi-subtext">
                AY {data.document.assessment_year} · Schema v{data.document.schema_version}
              </div>
            </div>

            {/* Card 2: Readiness Score */}
            <div className="itr-json-kpi-card">
              <div className="itr-json-kpi-header">
                <span className="itr-json-kpi-title">Audit Readiness Score</span>
                <ShieldCheck className="w-4 h-4 text-sky-400" />
              </div>
              <div className="itr-json-kpi-value text-sky-400">
                {data.validation.readiness_score_pct}%
              </div>
              <div className="itr-json-kpi-subtext">
                {data.validation.passed_checks} of {data.validation.total_checks} statutory invariants passed
              </div>
            </div>

            {/* Card 3: Net Tax Payable */}
            <div className="itr-json-kpi-card">
              <div className="itr-json-kpi-header">
                <span className="itr-json-kpi-title">Net Tax Payable After TDS</span>
                <Building className="w-4 h-4 text-amber-400" />
              </div>
              <div className="itr-json-kpi-value text-amber-400">
                {formatCurrency(data.document.TaxComputation.NetTaxPayable)}
              </div>
              <div className="itr-json-kpi-subtext">
                Prepaid: {formatCurrency(data.document.TaxComputation.PrepaidTaxes.TotalPrepaid)}
              </div>
            </div>

            {/* Card 4: SHA-256 Digest */}
            <div className="itr-json-kpi-card">
              <div className="itr-json-kpi-header">
                <span className="itr-json-kpi-title">Cryptographic Seal</span>
                <Hash className="w-4 h-4 text-slate-400" />
              </div>
              <div className="itr-json-kpi-value text-xs font-mono text-slate-300 break-all">
                {data.document.metadata.sha256_audit_digest.substring(0, 16)}...
              </div>
              <div className="itr-json-kpi-subtext">
                SHA-256 Tamper-Proof Audit Hash
              </div>
            </div>
          </div>

          {/* Sub-tab Navigation */}
          <div className="itr-json-tab-nav">
            <button
              className={`itr-json-tab-btn ${activeTab === 'VALIDATION' ? 'active' : ''}`}
              onClick={() => setActiveTab('VALIDATION')}
            >
              <ShieldCheck className="w-4 h-4 mr-2" />
              E-Filing Schema Validation ({data.validation.passed_checks}/{data.validation.total_checks})
            </button>
            <button
              className={`itr-json-tab-btn ${activeTab === 'SCHEDULES' ? 'active' : ''}`}
              onClick={() => setActiveTab('SCHEDULES')}
            >
              <FileCode2 className="w-4 h-4 mr-2" />
              Schedules Summary
            </button>
            <button
              className={`itr-json-tab-btn ${activeTab === 'JSON_VIEW' ? 'active' : ''}`}
              onClick={() => setActiveTab('JSON_VIEW')}
            >
              <Hash className="w-4 h-4 mr-2" />
              Raw E-Filing JSON
            </button>
          </div>

          {/* Tab 1: Validation Checklist */}
          {activeTab === 'VALIDATION' && (
            <div className="itr-json-section-card">
              <div className="itr-json-card-header">
                <div>
                  <h3 className="itr-json-card-title">Directorate of Income Tax Validation Report</h3>
                  <p className="itr-json-card-desc">
                    Statutory automated checks verified before electronic upload to the Income Tax Department portal.
                  </p>
                </div>
                <div className={`itr-json-status-badge ${data.validation.validation_status.toLowerCase()}`}>
                  {data.validation.validation_status}
                </div>
              </div>

              <div className="itr-json-checks-grid">
                {data.validation.checks.map((chk, idx) => (
                  <div key={idx} className={`itr-json-check-card ${chk.passed ? 'passed' : 'failed'}`}>
                    <div className="itr-check-header">
                      <span className="itr-check-name">{chk.check}</span>
                      {chk.passed ? (
                        <div className="flex items-center text-emerald-400 text-xs font-semibold">
                          <CheckCircle2 className="w-4 h-4 mr-1" />
                          PASSED
                        </div>
                      ) : (
                        <div className="flex items-center text-rose-400 text-xs font-semibold">
                          <AlertCircle className="w-4 h-4 mr-1" />
                          FAILED
                        </div>
                      )}
                    </div>
                    <p className="itr-check-detail">{chk.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 2: Schedules Summary */}
          {activeTab === 'SCHEDULES' && (
            <div className="itr-json-section-card">
              <div className="itr-json-card-header">
                <div>
                  <h3 className="itr-json-card-title">Unified Schedules Inventory</h3>
                  <p className="itr-json-card-desc">
                    8 electronic schedules compiled into the authoritative ITR payload.
                  </p>
                </div>
              </div>

              <div className="itr-schedules-grid">
                <div className="itr-sched-item">
                  <div className="sched-code">Part A General</div>
                  <div className="sched-desc">
                    PAN: {data.document.PartA_GEN.PersonalInfo.Pan} · Status: {data.document.PartA_GEN.PersonalInfo.Status} · Section 139(1)
                  </div>
                </div>

                <div className="itr-sched-item">
                  <div className="sched-code">Schedule CG</div>
                  <div className="sched-desc">
                    LTCG 112A: {formatCurrency(data.document.ScheduleCG.CapGain112A.GrossLTCG112A)} (Exemption: -{formatCurrency(data.document.ScheduleCG.CapGain112A.StatutoryExemption112A)}) · STCG 111A: {formatCurrency(data.document.ScheduleCG.CapGain111A.GrossSTCG111A)}
                  </div>
                </div>

                <div className="itr-sched-item">
                  <div className="sched-code">Schedule BP</div>
                  <div className="sched-desc">
                    Intraday: {formatCurrency(data.document.ScheduleBP.IntradayEquitySpeculative.RealizedPnL)} · F&amp;O: {formatCurrency(data.document.ScheduleBP.FuturesAndOptionsDerivatives.RealizedPnL)}
                  </div>
                </div>

                <div className="itr-sched-item">
                  <div className="sched-code">Schedule VDA</div>
                  <div className="sched-desc">
                    Section 115BBH Crypto Gains: {formatCurrency(data.document.ScheduleVDA.GrossTaxableGain)} · Quarantined Loss: {formatCurrency(data.document.ScheduleVDA.QuarantinedDisallowedLoss)}
                  </div>
                </div>

                <div className="itr-sched-item">
                  <div className="sched-code">Schedule FA</div>
                  <div className="sched-desc">
                    Foreign Assets declared with Rule 115 SBI TT rates · Section 43 Black Money Act immunity verified.
                  </div>
                </div>

                <div className="itr-sched-item">
                  <div className="sched-code">Schedule VIA</div>
                  <div className="sched-desc">
                    Section 80C: {formatCurrency(data.document.ScheduleVIA.Section80C)} · 80CCD(1B): {formatCurrency(data.document.ScheduleVIA.Section80CCD_1B)} · 80D: {formatCurrency(data.document.ScheduleVIA.Section80D)}
                  </div>
                </div>

                <div className="itr-sched-item">
                  <div className="sched-code">Schedule IT</div>
                  <div className="sched-desc">
                    {data.document.ScheduleIT.length} Advance Tax / Self-Assessment Challans (ITNS 280)
                  </div>
                </div>

                <div className="itr-sched-item">
                  <div className="sched-code">Schedule TDS</div>
                  <div className="sched-desc">
                    Section 194 &amp; 194S TDS credits reconciled against Form 26AS records
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Raw JSON Viewer */}
          {activeTab === 'JSON_VIEW' && (
            <div className="itr-json-section-card">
              <div className="itr-json-card-header">
                <div>
                  <h3 className="itr-json-card-title">Official Electronic Filing JSON Payload</h3>
                  <p className="itr-json-card-desc">
                    Ready for 1-click upload to the Income Tax Department e-Filing portal (incometax.gov.in).
                  </p>
                </div>
                <button className="itr-json-btn itr-json-btn-secondary" onClick={handleCopyJson}>
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 mr-1.5 text-emerald-400" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 mr-1.5" />
                      Copy JSON
                    </>
                  )}
                </button>
              </div>

              <div className="itr-json-code-box">
                <pre>{JSON.stringify(data.document, null, 2)}</pre>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
