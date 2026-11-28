import React, { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  X,
  Server,
  Database,
  Globe,
  Shield,
  ShieldCheck,
  Wifi,
  WifiOff,
  Cpu,
  Layers,
  Clock,
  Lock,
} from 'lucide-react';
import { fetchSystemDiagnostics, SystemDiagnosticsReport } from '../../utils/api';
import './SystemDiagnosticsModal.css';

interface SystemDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isWsConnected: boolean;
}

export interface SystemDiagnosticsPanelProps {
  isWsConnected: boolean;
  onClose?: () => void;
  embedded?: boolean;
}

type DiagTab = 'all' | 'processes' | 'security' | 'feeds' | 'storage';

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export const SystemDiagnosticsPanel: React.FC<SystemDiagnosticsPanelProps> = ({
  isWsConnected,
  onClose,
  embedded = true,
}) => {
  const [report, setReport] = useState<SystemDiagnosticsReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DiagTab>('all');
  const [autoRefreshSec, setAutoRefreshSec] = useState<number>(embedded ? 30 : 0);

  const runDiagnostics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSystemDiagnostics();
      setReport(res);
    } catch (err: any) {
      setReport(null);
      setError(err?.message || 'Backend unreachable (port 8001)');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    runDiagnostics();
  }, [runDiagnostics]);

  useEffect(() => {
    if (!autoRefreshSec) return;
    const id = window.setInterval(() => {
      runDiagnostics();
    }, autoRefreshSec * 1000);
    return () => window.clearInterval(id);
  }, [autoRefreshSec, runDiagnostics]);

  const overallState = error
    ? 'down'
    : report?.status || (loading ? 'checking' : 'down');

  const services = report?.services || [];
  const security = report?.security || [];
  const incidents = report?.incidents || [];
  const runningSvcs = services.filter(s => s.status === 'running').length;
  const authBrokers = report ? report.brokers.filter(b => b.status === 'connected').length : 0;
  const okFeeds = report ? report.channels.filter(c => c.status === 'ok').length : 0;
  const maxFeedMs = Math.max(100, ...(report?.channels.map(c => c.latency_ms) || [100]));

  return (
    <div role="presentation" className={`sysdiag-container ${embedded ? 'sysdiag-embedded' : ''}`} onClick={e => e.stopPropagation()}>
      {/* SOC/NOC Command Header */}
      <div className="sysdiag-header">
        <div className="sysdiag-title-group">
          <div className="sysdiag-badges">
            <span className={`sysdiag-status-pill ${overallState}`}>
              <Activity size={11} />
              {overallState === 'healthy'
                ? 'ALL SYSTEMS NOMINAL'
                : overallState === 'degraded'
                  ? 'PARTIAL DEGRADATION'
                  : overallState === 'checking'
                    ? 'RUNNING PROBES…'
                    : 'CRITICAL / OFFLINE'}
            </span>
            <span className={`sysdiag-ws-pill ${isWsConnected ? 'online' : 'offline'}`}>
              {isWsConnected ? <Wifi size={11} /> : <WifiOff size={11} />}
              WS {isWsConnected ? 'Connected' : 'Disconnected'}
            </span>
            {report && (
              <span className="sysdiag-latency-pill mono">
                Probe {report.total_probe_ms} ms &bull; {report.api_routes_count} API routes
              </span>
            )}
            {report && (
              <span className={`sysdiag-incident-pill ${incidents.length === 0 ? 'clear' : 'alert'}`}>
                {incidents.length === 0 ? '0 Active Incidents' : `${incidents.length} Active Alert${incidents.length > 1 ? 's' : ''}`}
              </span>
            )}
          </div>
          <h2 id="sysdiag-title" className="sysdiag-title">
            Vaultra SOC &amp; NOC System Health &amp; Connectivity Diagnostics
          </h2>
        </div>

        <div className="sysdiag-header-actions">
          <label className="sysdiag-poll-control" title="Automatic NOC telemetry refresh">
            <Clock size={12} />
            <select
              value={autoRefreshSec}
              onChange={(e) => setAutoRefreshSec(Number(e.target.value))}
              aria-label="Auto-refresh interval"
            >
              <option value={0}>Manual</option>
              <option value={15}>15s Poll</option>
              <option value={30}>30s Poll</option>
              <option value={60}>60s Poll</option>
            </select>
          </label>
          <button
            type="button"
            className="sysdiag-refresh-btn"
            onClick={runDiagnostics}
            disabled={loading}
            title="Re-run all live diagnostic probes"
          >
            <RefreshCw size={13} className={loading ? 'spin-fast' : ''} />
            <span>{loading ? 'Probing…' : 'Run Probes'}</span>
          </button>
          {onClose && (
            <button
              type="button"
              className="sysdiag-close-btn"
              onClick={onClose}
              aria-label="Close diagnostics modal"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Subsystem Filter Bar */}
      {report && (
        <div className="sysdiag-filter-bar" role="tablist" aria-label="Diagnostic Subsystems">
          {[
            { id: 'all', label: 'All Subsystems' },
            { id: 'processes', label: `Processes & Daemons (${runningSvcs}/${services.length})` },
            { id: 'security', label: `SOC Security (${security.filter(s => s.status === 'pass').length}/${security.length})` },
            { id: 'feeds', label: `Feeds & Brokers (${okFeeds}/${report.channels.length} • ${authBrokers}/${report.brokers.length})` },
            { id: 'storage', label: `Storage & Caches (${report.databases.length})` },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`sysdiag-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id as DiagTab)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Body */}
      <div className="sysdiag-body">
        {error && (
          <div className="sysdiag-error-banner">
            <XCircle size={18} />
            <div>
              <strong>Backend API Server Unreachable</strong>
              <p>{error} — Start FastAPI on port 8001 to restore live market, broker, and portfolio telemetry.</p>
            </div>
          </div>
        )}

        {loading && !report && !error && (
          <div className="sysdiag-loading-box">
            <RefreshCw size={22} className="spin-fast" />
            <span>Probing all backend daemons, OS resources, SQLite WAL stores, SOC security posture, and exchange feeds…</span>
          </div>
        )}

        {report && (
          <>
            {/* Active Incidents / Alerts Feed */}
            {activeTab === 'all' && incidents.length > 0 && (
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <AlertTriangle size={14} /> Active NOC / SOC Incidents ({incidents.length})
                </h3>
                <div className="sysdiag-incident-list">
                  {incidents.map((inc, idx) => (
                    <div key={`${inc.subsystem}-${idx}`} className={`sysdiag-incident-card ${inc.severity}`}>
                      <div className="inc-left">
                        {inc.severity === 'critical' ? <XCircle size={15} className="icon-err" /> : <AlertTriangle size={15} className="icon-warn" />}
                        <div>
                          <div className="inc-title">
                            <span className="inc-sub-tag">{inc.subsystem}</span>
                            {inc.title}
                          </div>
                          <div className="inc-detail">{inc.detail}</div>
                        </div>
                      </div>
                      <span className={`inc-sev-badge ${inc.severity}`}>{inc.severity.toUpperCase()}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 1. Host, OS & Process Resource Telemetry */}
            {(activeTab === 'all' || activeTab === 'processes') && (
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <Cpu size={14} /> Compute, Runtime &amp; OS Resources
                </h3>
                <div className="sysdiag-kpi-grid">
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">PID / Runtime</span>
                    <span className="kpi-val mono">#{report.process.pid} &bull; Py {report.process.python_version}</span>
                    <span className="kpi-sub">{report.process.platform || 'Host OS'}</span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Process Uptime</span>
                    <span className="kpi-val mono">{formatUptime(report.process.uptime_sec)}</span>
                    <span className="kpi-sub">{report.process.market_open ? 'Market OPEN (IST)' : 'Market CLOSED (IST)'}</span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Memory / CPU Time</span>
                    <span className="kpi-val mono">{report.process.memory_rss_mb} MB</span>
                    <span className="kpi-sub mono">
                      CPU {report.process.cpu_user_sec ?? 0}s usr / {report.process.cpu_sys_sec ?? 0}s sys
                    </span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Concurrency &amp; FDs</span>
                    <span className="kpi-val mono">
                      {report.process.thread_count ?? 1} thr &bull; {report.process.asyncio_tasks ?? 1} tasks
                    </span>
                    <span className="kpi-sub mono">
                      {report.process.open_fds ?? 0} open FDs &bull; Load {report.process.load_avg_1m ?? 0}
                    </span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Disk Headroom</span>
                    <span className="kpi-val mono">{report.process.disk_free_gb ?? 0} GB Free</span>
                    <span className="kpi-sub mono">{report.process.disk_used_pct ?? 0}% volume used</span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Endpoint &amp; WS Stream</span>
                    <span className="kpi-val mono">{report.process.lan_ip}:{report.process.port}</span>
                    <span className="kpi-sub mono">
                      {report.process.active_ws_clients} WS &bull; {report.process.polling_mode}
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* 2. All Managed Services & Background Daemons */}
            {(activeTab === 'all' || activeTab === 'processes') && services.length > 0 && (
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <Layers size={14} /> Managed Processes &amp; Background Daemons ({runningSvcs}/{services.length} Active)
                </h3>
                <div className="sysdiag-list-grid">
                  {services.map(svc => (
                    <div key={svc.name} className={`sysdiag-row-card ${svc.status === 'running' ? 'ok' : svc.status === 'standby' ? 'standby' : 'error'}`}>
                      <div className="row-left">
                        {svc.status === 'running'
                          ? <CheckCircle2 size={15} className="icon-ok" />
                          : svc.status === 'standby'
                            ? <Clock size={15} className="icon-muted" />
                            : <AlertTriangle size={15} className="icon-warn" />}
                        <div className="row-text">
                          <div className="row-name">{svc.name}</div>
                          <div className="row-sub">{svc.kind} &bull; {svc.detail}</div>
                        </div>
                      </div>
                      <span className={`row-badge mono ${svc.status}`}>
                        {svc.status.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 3. SOC Security & Crypto Compliance */}
            {(activeTab === 'all' || activeTab === 'security') && security.length > 0 && (
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <Lock size={14} /> SOC Security &amp; Keystore Posture
                </h3>
                <div className="sysdiag-list-grid">
                  {security.map(sec => (
                    <div key={sec.name} className={`sysdiag-row-card ${sec.status === 'pass' ? 'ok' : sec.status === 'warn' ? 'degraded' : 'standby'}`}>
                      <div className="row-left">
                        {sec.status === 'pass'
                          ? <ShieldCheck size={15} className="icon-ok" />
                          : <AlertTriangle size={15} className="icon-warn" />}
                        <div className="row-text">
                          <div className="row-name">{sec.name}</div>
                          <div className="row-sub">{sec.detail}</div>
                        </div>
                      </div>
                      <span className={`row-badge mono ${sec.status === 'pass' ? 'connected' : sec.status === 'warn' ? 'warn' : 'standby'}`}>
                        {sec.status.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 4. Broker Vault Channels */}
            {(activeTab === 'all' || activeTab === 'feeds') && (
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <Shield size={14} /> Broker Vault Channels ({authBrokers}/{report.brokers.length} Authenticated)
                </h3>
                {report.brokers.length === 0 ? (
                  <div className="sysdiag-empty-note">No broker accounts configured in vault.</div>
                ) : (
                  <div className="sysdiag-list-grid">
                    {report.brokers.map(b => (
                      <div key={b.account_id} className={`sysdiag-row-card ${b.status === 'connected' ? 'ok' : 'error'}`}>
                        <div className="row-left">
                          {b.status === 'connected'
                            ? <CheckCircle2 size={15} className="icon-ok" />
                            : <XCircle size={15} className="icon-err" />}
                          <div className="row-text">
                            <div className="row-name">{b.account_id}</div>
                            <div className="row-sub mono">{b.broker}{b.user_id ? ` • ${b.user_id}` : ''}</div>
                          </div>
                        </div>
                        <span className={`row-badge mono ${b.status}`}>
                          {b.status.toUpperCase()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 5. Third-Party & Exchange Data Channels */}
            {(activeTab === 'all' || activeTab === 'feeds') && (
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <Globe size={14} /> Third-Party &amp; Exchange Live Feeds ({okFeeds}/{report.channels.length} Healthy)
                </h3>
                <div className="sysdiag-list-grid">
                  {report.channels.map(ch => {
                    const pct = Math.min(100, Math.max(6, Math.round((ch.latency_ms / maxFeedMs) * 100)));
                    return (
                      <div key={ch.name} className={`sysdiag-row-card with-bar ${ch.status}`}>
                        <div className="row-top">
                          <div className="row-left">
                            {ch.status === 'ok'
                              ? <CheckCircle2 size={15} className="icon-ok" />
                              : ch.status === 'degraded'
                                ? <AlertTriangle size={15} className="icon-warn" />
                                : <XCircle size={15} className="icon-err" />}
                            <div className="row-text">
                              <div className="row-name">{ch.name}</div>
                              <div className="row-sub">{ch.provider} &bull; {ch.detail}</div>
                            </div>
                          </div>
                          <span className="row-latency mono">{ch.latency_ms} ms</span>
                        </div>
                        <div className="sysdiag-lat-track">
                          <div className={`sysdiag-lat-fill ${ch.status}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 6. Local Databases & Disk Caches */}
            {(activeTab === 'all' || activeTab === 'storage') && (
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <Database size={14} /> Local Persistence, Instrument Masters &amp; Disk Caches
                </h3>
                <div className="sysdiag-list-grid">
                  {report.databases.map(db => (
                    <div key={db.name} className={`sysdiag-row-card ${db.status}`}>
                      <div className="row-left">
                        {db.status === 'ok'
                          ? <CheckCircle2 size={15} className="icon-ok" />
                          : <AlertTriangle size={15} className="icon-warn" />}
                        <div className="row-text">
                          <div className="row-name mono">{db.name}</div>
                          <div className="row-sub">
                            {db.status === 'ok'
                              ? db.detail || (db.rows !== undefined
                                ? `${db.rows.toLocaleString('en-IN')} rows • ${db.size_mb} MB`
                                : `${db.size_kb} KB`)
                              : db.error || 'Unavailable'}
                          </div>
                        </div>
                      </div>
                      <span className="row-latency mono">{db.latency_ms} ms</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Footer */}
      <div className="sysdiag-footer">
        <span className="mono">
          <Server size={12} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          {report ? `Last probed: ${new Date(report.checked_at).toLocaleTimeString('en-IN')}` : 'Live diagnostic probe'}
          {autoRefreshSec > 0 ? ` • Auto-poll every ${autoRefreshSec}s` : ''}
        </span>
        {onClose && (
          <button type="button" className="sysdiag-done-btn" onClick={onClose}>
            Close
          </button>
        )}
      </div>
    </div>
  );
};

export const SystemDiagnosticsModal: React.FC<SystemDiagnosticsModalProps> = ({
  isOpen,
  onClose,
  isWsConnected,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div className="sysdiag-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="sysdiag-title">
      <SystemDiagnosticsPanel isWsConnected={isWsConnected} onClose={onClose} embedded={false} />
    </div>,
    document.body
  );
};
