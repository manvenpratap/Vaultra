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
  Wifi,
  WifiOff,
  Cpu,
} from 'lucide-react';
import { fetchSystemDiagnostics, SystemDiagnosticsReport } from '../../utils/api';
import './SystemDiagnosticsModal.css';

interface SystemDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isWsConnected: boolean;
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export interface SystemDiagnosticsPanelProps {
  isWsConnected: boolean;
  onClose?: () => void;
  embedded?: boolean;
}

export const SystemDiagnosticsPanel: React.FC<SystemDiagnosticsPanelProps> = ({
  isWsConnected,
  onClose,
  embedded = true,
}) => {
  const [report, setReport] = useState<SystemDiagnosticsReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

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

  const overallState = error
    ? 'down'
    : report?.status || (loading ? 'checking' : 'down');

  return (
    <div className={`sysdiag-container ${embedded ? 'sysdiag-embedded' : ''}`} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="sysdiag-header">
          <div className="sysdiag-title-group">
            <div className="sysdiag-badges">
              <span className={`sysdiag-status-pill ${overallState}`}>
                <Activity size={11} />
                {overallState === 'healthy'
                  ? 'ALL SYSTEMS HEALTHY'
                  : overallState === 'degraded'
                    ? 'PARTIAL DEGRADATION'
                    : overallState === 'checking'
                      ? 'RUNNING PROBES…'
                      : 'BACKEND OFFLINE'}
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
            </div>
            <h2 id="sysdiag-title" className="sysdiag-title">
              Vaultra System Health &amp; Connectivity Diagnostics
            </h2>
          </div>

          <div className="sysdiag-header-actions">
            <button
              type="button"
              className="sysdiag-refresh-btn"
              onClick={runDiagnostics}
              disabled={loading}
              title="Re-run live diagnostic probes"
            >
              <RefreshCw size={13} className={loading ? 'spin-fast' : ''} />
              <span>{loading ? 'Probing…' : 'Re-check'}</span>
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
              <span>Probing backend process, SQLite WAL stores, broker vaults, and exchange/MF feeds…</span>
            </div>
          )}

          {report && (
            <>
              {/* 1. Backend Process & Runtime */}
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <Cpu size={14} /> Backend Process &amp; Runtime
                </h3>
                <div className="sysdiag-kpi-grid">
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">PID / Python</span>
                    <span className="kpi-val mono">#{report.process.pid} &bull; v{report.process.python_version}</span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Uptime</span>
                    <span className="kpi-val mono">{formatUptime(report.process.uptime_sec)}</span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Memory (RSS)</span>
                    <span className="kpi-val mono">{report.process.memory_rss_mb} MB</span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">LAN Endpoint</span>
                    <span className="kpi-val mono">{report.process.lan_ip}:{report.process.port}</span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">WS Clients / Poll</span>
                    <span className="kpi-val mono">
                      {report.process.active_ws_clients} active &bull; {report.process.polling_mode}
                    </span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Market Hours</span>
                    <span className="kpi-val mono">
                      {report.process.market_open ? 'OPEN (IST)' : 'CLOSED (IST)'}
                    </span>
                  </div>
                </div>
              </section>

              {/* 2. Local Databases */}
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <Database size={14} /> Local Persistence &amp; Instrument Masters
                </h3>
                <div className="sysdiag-list-grid">
                  {report.databases.map(db => (
                    <div key={db.name} className={`sysdiag-row-card ${db.status}`}>
                      <div className="row-left">
                        {db.status === 'ok'
                          ? <CheckCircle2 size={15} className="icon-ok" />
                          : <AlertTriangle size={15} className="icon-warn" />}
                        <div>
                          <div className="row-name mono">{db.name}</div>
                          <div className="row-sub">
                            {db.status === 'ok'
                              ? db.rows !== undefined
                                ? `${db.rows.toLocaleString('en-IN')} rows • ${db.size_mb} MB`
                                : `${db.size_kb} KB • SQLite WAL OK`
                              : db.error || 'Unavailable'}
                          </div>
                        </div>
                      </div>
                      <span className="row-latency mono">{db.latency_ms} ms</span>
                    </div>
                  ))}
                </div>
              </section>

              {/* 3. Broker Vault Channels */}
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <Shield size={14} /> Broker Vault Channels ({report.brokers.filter(b => b.status === 'connected').length}/{report.brokers.length} Authenticated)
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
                          <div>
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

              {/* 4. Third-Party & Exchange Data Channels */}
              <section className="sysdiag-section">
                <h3 className="sysdiag-section-title">
                  <Globe size={14} /> Third-Party &amp; Exchange Live Feeds
                </h3>
                <div className="sysdiag-list-grid">
                  {report.channels.map(ch => (
                    <div key={ch.name} className={`sysdiag-row-card ${ch.status}`}>
                      <div className="row-left">
                        {ch.status === 'ok'
                          ? <CheckCircle2 size={15} className="icon-ok" />
                          : ch.status === 'degraded'
                            ? <AlertTriangle size={15} className="icon-warn" />
                            : <XCircle size={15} className="icon-err" />}
                        <div>
                          <div className="row-name">{ch.name}</div>
                          <div className="row-sub">{ch.provider} &bull; {ch.detail}</div>
                        </div>
                      </div>
                      <span className="row-latency mono">{ch.latency_ms} ms</span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="sysdiag-footer">
          <span className="mono">
            <Server size={12} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {report ? `Last probed: ${new Date(report.checked_at).toLocaleTimeString('en-IN')}` : 'Live diagnostic probe'}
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
