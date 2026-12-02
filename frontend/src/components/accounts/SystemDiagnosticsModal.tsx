import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import * as d3 from 'd3';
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
import { SectionHelpButton } from '../common/SectionHelpModal';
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

interface LatencySample {
  index: number;
  latencyMs: number;
  checkedAt: string;
  status: SystemDiagnosticsReport['status'];
}

const SPARK_W = 640;
const SPARK_H = 136;
const SPARK_PAD = { top: 14, right: 56, bottom: 22, left: 42 };
const MAX_LATENCY_SAMPLES = 40;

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
  const [latencySamples, setLatencySamples] = useState<LatencySample[]>([]);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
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
      if (typeof res.total_probe_ms === 'number' && Number.isFinite(res.total_probe_ms)) {
        setLatencySamples(prev => {
          const nextIndex = (prev[prev.length - 1]?.index ?? 0) + 1;
          const next = [
            ...prev,
            {
              index: nextIndex,
              latencyMs: res.total_probe_ms,
              checkedAt: res.checked_at,
              status: res.status,
            },
          ];
          return next.length > MAX_LATENCY_SAMPLES ? next.slice(next.length - MAX_LATENCY_SAMPLES) : next;
        });
      }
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

  const sparkline = useMemo(() => {
    if (latencySamples.length < 2) return null;

    const sorted = [...latencySamples.map(s => s.latencyMs)].sort(d3.ascending);
    const p50 = d3.quantile(sorted, 0.5) ?? 0;
    const p95 = d3.quantile(sorted, 0.95) ?? p50;
    const maxVal = Math.max(p95, ...(sorted.length ? sorted : [0]), 10);

    const xScale = d3
      .scaleLinear()
      .domain([0, latencySamples.length - 1])
      .range([SPARK_PAD.left, SPARK_W - SPARK_PAD.right]);

    const yScale = d3
      .scaleLinear()
      .domain([0, maxVal * 1.15])
      .nice()
      .range([SPARK_H - SPARK_PAD.bottom, SPARK_PAD.top]);

    const lineGen = d3
      .line<LatencySample>()
      .x((_, i) => xScale(i))
      .y(d => yScale(d.latencyMs))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<LatencySample>()
      .x((_, i) => xScale(i))
      .y0(yScale(0))
      .y1(d => yScale(d.latencyMs))
      .curve(d3.curveMonotoneX);

    const bandGen = d3
      .area<number>()
      .x(x => x)
      .y0(() => yScale(p95))
      .y1(() => yScale(p50));

    const yTicks = yScale.ticks(3);

    return {
      p50,
      p95,
      xScale,
      yScale,
      yTicks,
      linePath: lineGen(latencySamples) || '',
      areaPath: areaGen(latencySamples) || '',
      bandPath: bandGen([SPARK_PAD.left, SPARK_W - SPARK_PAD.right]) || '',
    };
  }, [latencySamples]);

  const handleSparkMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!sparkline || latencySamples.length < 2) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((e.clientX - rect.left) / rect.width) * SPARK_W;
      const clampedX = Math.max(SPARK_PAD.left, Math.min(SPARK_W - SPARK_PAD.right, svgX));
      const idx = Math.round(sparkline.xScale.invert(clampedX));
      const safeIdx = Math.max(0, Math.min(latencySamples.length - 1, idx));
      setHoverIdx(safeIdx);
    },
    [sparkline, latencySamples.length]
  );

  const hoveredSample = hoverIdx !== null ? latencySamples[hoverIdx] ?? null : null;

  return (
    <div role="presentation" className={`sysdiag-container ${embedded ? 'sysdiag-embedded' : ''}`} onClick={e => e.stopPropagation()}>
      {/* SOC/NOC Command Header */}
      <div className="sysdiag-header">
        <div className="sysdiag-title-group">
          <h2 id="sysdiag-title" className="sysdiag-title">
            Vaultra SOC &amp; NOC System Health &amp; Connectivity Diagnostics
          </h2>
          <div className="sysdiag-badges">
            <span className={`sysdiag-status-pill ${overallState}`}>
              <Activity size={11} />
              {overallState === 'healthy'
                ? 'All Systems Nominal'
                : overallState === 'degraded'
                  ? 'Partial Degradation'
                  : overallState === 'checking'
                    ? 'Running Probes…'
                    : 'Critical / Offline'}
            </span>
            <span className={`sysdiag-ws-pill ${isWsConnected ? 'online' : 'offline'}`}>
              {isWsConnected ? <Wifi size={11} /> : <WifiOff size={11} />}
              WS {isWsConnected ? 'Connected' : 'Disconnected'}
            </span>
            {report && (
              <span className="sysdiag-latency-pill mono">
                <span>Probe {report.total_probe_ms} ms</span>
                <span className="sysdiag-pill-divider" aria-hidden="true" />
                <span>{report.api_routes_count} API routes</span>
              </span>
            )}
            {report && (
              <span className={`sysdiag-incident-pill ${incidents.length === 0 ? 'clear' : 'alert'}`}>
                {incidents.length === 0 ? '0 Active Incidents' : `${incidents.length} Active Alert${incidents.length > 1 ? 's' : ''}`}
              </span>
            )}
          </div>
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
          <SectionHelpButton guideKey="settingsDiagnostics" title="System Health Diagnostics Guide" />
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
                    <span className="kpi-label">PID &amp; Runtime</span>
                    <span className="kpi-val mono">
                      <span>#{report.process.pid}</span>
                      <span className="kpi-meta-tag">Py {report.process.python_version}</span>
                    </span>
                    <span className="kpi-sub">{report.process.platform || 'Host OS'}</span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Process Uptime</span>
                    <span className="kpi-val mono">{formatUptime(report.process.uptime_sec)}</span>
                    <span className="kpi-sub">{report.process.market_open ? 'Market Open (IST)' : 'Market Closed (IST)'}</span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Memory &amp; CPU Time</span>
                    <span className="kpi-val mono">{report.process.memory_rss_mb} MB</span>
                    <span className="kpi-sub mono">
                      CPU {report.process.cpu_user_sec ?? 0}s usr / {report.process.cpu_sys_sec ?? 0}s sys
                    </span>
                  </div>
                  <div className="sysdiag-kpi">
                    <span className="kpi-label">Concurrency &amp; FDs</span>
                    <span className="kpi-val mono">
                      <span>{report.process.thread_count ?? 1} thr</span>
                      <span className="kpi-meta-tag">{report.process.asyncio_tasks ?? 1} tasks</span>
                    </span>
                    <span className="kpi-sub mono">
                      <span>{report.process.open_fds ?? 0} open FDs</span>
                      <span className="kpi-meta-tag">Load {report.process.load_avg_1m ?? 0}</span>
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
                      <span>{report.process.active_ws_clients} WS</span>
                      <span className="kpi-meta-tag">{report.process.polling_mode}</span>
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
                          <div className="row-sub">
                            <span className="row-kind-tag">{svc.kind}</span>
                            <span>{svc.detail}</span>
                          </div>
                        </div>
                      </div>
                      <span className={`row-badge mono ${svc.status}`}>
                        {svc.status.charAt(0).toUpperCase() + svc.status.slice(1)}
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
                        {sec.status.charAt(0).toUpperCase() + sec.status.slice(1)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 3b. WebSocket Tick Latency & Health Sparkline */}
            {(activeTab === 'all' || activeTab === 'feeds') && (
              <section className="sysdiag-section">
                <div className="sysdiag-sparkline-header">
                  <h3 className="sysdiag-section-title" style={{ marginBottom: 0 }}>
                    <Activity size={14} /> WebSocket Tick Latency &amp; Health Sparkline ({latencySamples.length} sample{latencySamples.length === 1 ? '' : 's'})
                  </h3>
                  {sparkline && (
                    <div className="sysdiag-sparkline-stats mono">
                      <span className="spark-stat p50">P50 {Math.round(sparkline.p50)} ms</span>
                      <span className="spark-stat p95">P95 {Math.round(sparkline.p95)} ms</span>
                    </div>
                  )}
                </div>

                {!sparkline ? (
                  <div className="sysdiag-sparkline-empty">
                    <Activity size={16} className="icon-muted" />
                    <div>
                      <strong>Collecting Live Diagnostic Latency Samples ({latencySamples.length}/2)</strong>
                      <p>
                        {latencySamples.length === 1
                          ? `Latest probe: ${latencySamples[0].latencyMs} ms. Run one more probe or enable auto-poll to render P50/P95 bands.`
                          : 'Run at least 2 live diagnostic probes to render the latency sparkline and P50/P95 reference bands.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="sysdiag-sparkline-wrap">
                    <svg
                      className="sysdiag-sparkline-svg"
                      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
                      role="img"
                      aria-label="WebSocket Tick Latency and Health Sparkline"
                      onMouseMove={handleSparkMouseMove}
                      onMouseLeave={() => setHoverIdx(null)}
                    >
                      <defs>
                        <linearGradient id="sysdiagSparkGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--color-accent, #6366f1)" stopOpacity="0.28" />
                          <stop offset="100%" stopColor="var(--color-accent, #6366f1)" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>

                      {/* Horizontal grid & Y-axis labels */}
                      {sparkline.yTicks.map(t => {
                        const y = sparkline.yScale(t);
                        return (
                          <g key={t}>
                            <line
                              x1={SPARK_PAD.left}
                              x2={SPARK_W - SPARK_PAD.right}
                              y1={y}
                              y2={y}
                              className="sysdiag-spark-grid"
                            />
                            <text
                              x={SPARK_PAD.left - 6}
                              y={y + 3}
                              textAnchor="end"
                              className="sysdiag-spark-axis mono"
                            >
                              {Math.round(t)}
                            </text>
                          </g>
                        );
                      })}

                      {/* P50–P95 Reference Band (d3.area) */}
                      {sparkline.bandPath && (
                        <path d={sparkline.bandPath} className="sysdiag-spark-band" />
                      )}

                      {/* Sparkline Area & Line */}
                      {sparkline.areaPath && (
                        <path d={sparkline.areaPath} fill="url(#sysdiagSparkGrad)" />
                      )}
                      {sparkline.linePath && (
                        <path d={sparkline.linePath} className="sysdiag-spark-line" />
                      )}

                      {/* P50 & P95 Reference Lines */}
                      <line
                        x1={SPARK_PAD.left}
                        x2={SPARK_W - SPARK_PAD.right}
                        y1={sparkline.yScale(sparkline.p50)}
                        y2={sparkline.yScale(sparkline.p50)}
                        className="sysdiag-spark-ref p50"
                      />
                      <text
                        x={SPARK_W - SPARK_PAD.right + 6}
                        y={sparkline.yScale(sparkline.p50) + 3}
                        className="sysdiag-spark-ref-label p50 mono"
                      >
                        P50 {Math.round(sparkline.p50)}
                      </text>

                      <line
                        x1={SPARK_PAD.left}
                        x2={SPARK_W - SPARK_PAD.right}
                        y1={sparkline.yScale(sparkline.p95)}
                        y2={sparkline.yScale(sparkline.p95)}
                        className="sysdiag-spark-ref p95"
                      />
                      <text
                        x={SPARK_W - SPARK_PAD.right + 6}
                        y={sparkline.yScale(sparkline.p95) + 3}
                        className="sysdiag-spark-ref-label p95 mono"
                      >
                        P95 {Math.round(sparkline.p95)}
                      </text>

                      {/* Sample Points */}
                      {latencySamples.map((s, i) => (
                        <circle
                          key={s.index}
                          cx={sparkline.xScale(i)}
                          cy={sparkline.yScale(s.latencyMs)}
                          r={hoverIdx === i ? 4.5 : 2.2}
                          className={`sysdiag-spark-dot ${hoverIdx === i ? 'active' : ''}`}
                        />
                      ))}

                      {/* Hover Crosshair */}
                      {hoverIdx !== null && hoveredSample && (
                        <g className="sysdiag-spark-crosshair">
                          <line
                            x1={sparkline.xScale(hoverIdx)}
                            x2={sparkline.xScale(hoverIdx)}
                            y1={SPARK_PAD.top}
                            y2={SPARK_H - SPARK_PAD.bottom}
                          />
                          <line
                            x1={SPARK_PAD.left}
                            x2={SPARK_W - SPARK_PAD.right}
                            y1={sparkline.yScale(hoveredSample.latencyMs)}
                            y2={sparkline.yScale(hoveredSample.latencyMs)}
                          />
                        </g>
                      )}
                    </svg>

                    {hoverIdx !== null && hoveredSample && (
                      <div
                        className="sysdiag-spark-tooltip mono"
                        style={{
                          left: `${(sparkline.xScale(hoverIdx) / SPARK_W) * 100}%`,
                          transform:
                            sparkline.xScale(hoverIdx) > SPARK_W * 0.7
                              ? 'translate(-100%, -4px)'
                              : 'translate(8px, -4px)',
                        }}
                      >
                        <div className="tt-idx">Sample #{hoveredSample.index}</div>
                        <div className="tt-val">{hoveredSample.latencyMs} ms</div>
                        <div className="tt-time">
                          <span>{new Date(hoveredSample.checkedAt).toLocaleTimeString('en-IN')}</span>
                          <span>{isWsConnected ? 'WS Online' : 'WS Offline'}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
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
                            <div className="row-sub mono">
                              <span>{b.broker}</span>
                              {b.user_id && <span className="kpi-meta-tag">{b.user_id}</span>}
                            </div>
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
