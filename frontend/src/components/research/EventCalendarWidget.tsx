import { useState, useEffect, useMemo, useRef } from 'react';
import * as d3 from 'd3';
import { 
  Calendar, AlertTriangle, Clock, AlertCircle, RefreshCw, Layers
} from 'lucide-react';
import { fetchEventCalendar, fetchEventWatcher, applyAlgoDriftAction, EventCalendarReport } from '../../utils/api';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import './EventCalendarWidget.css';
import { SectionHelpButton } from '../common/SectionHelpModal';

type SwimlaneName = 'F&O Expiries' | 'RBI MPC & Macro' | 'Earnings' | 'Dividends & Corp';

const SWIMLANES: SwimlaneName[] = [
  'F&O Expiries',
  'RBI MPC & Macro',
  'Earnings',
  'Dividends & Corp',
];

interface TimelineItem {
  id: string;
  dateStr: string;
  dateObj: Date;
  title: string;
  category: string;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  lane: SwimlaneName;
  isShifted?: boolean;
}

function classifySwimlane(category: string, title: string): SwimlaneName {
  const hay = `${category} ${title}`.toLowerCase();
  if (hay.includes('expir') || hay.includes('f&o') || hay.includes('settlement')) {
    return 'F&O Expiries';
  }
  if (hay.includes('earning') || hay.includes('result') || /\bq[1-4]\b/.test(hay)) {
    return 'Earnings';
  }
  if (
    hay.includes('dividend') ||
    hay.includes('ex-date') ||
    hay.includes('split') ||
    hay.includes('bonus') ||
    hay.includes('buyback') ||
    hay.includes('agm') ||
    hay.includes('corp')
  ) {
    return 'Dividends & Corp';
  }
  return 'RBI MPC & Macro';
}

const CHART_WIDTH = 860;
const CHART_HEIGHT = 230;
const MARGIN = { top: 20, right: 24, bottom: 32, left: 136 };

export function EventCalendarWidget() {
  const [data, setData] = useState<EventCalendarReport | null>(null);
  const [watcher, setWatcher] = useState<any>(null);
  const [countdownSec, setCountdownSec] = useState<number>(0);
  const [blackoutStatus, setBlackoutStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [hoveredItem, setHoveredItem] = useState<{
    item: TimelineItem;
    x: number;
    y: number;
  } | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const eventsPagination = useTablePagination(data?.upcoming_events || [], 10);

  const loadData = async () => {
    setLoading(true);
    try {
      const [res, wRes] = await Promise.all([
        fetchEventCalendar(30),
        fetchEventWatcher('NIFTY 50'),
      ]);
      setData(res);
      if (wRes) {
        setWatcher(wRes);
        setCountdownSec(Number(wRes.countdown_seconds || 0));
      }
    } catch (err) {
      console.error('Failed to load event calendar:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (countdownSec <= 0) return;
    const t = window.setInterval(() => {
      setCountdownSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [countdownSec > 0]);

  const formatTMinus = (sec: number) => {
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const hms = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return d > 0 ? `T-${d}d ${hms}` : `T-${hms}`;
  };

  const handleToggleEventBlackout = async (pause: boolean) => {
    try {
      const res = await applyAlgoDriftAction(pause ? 'PAUSE_ENTRIES' : 'RESUME_ENTRIES');
      if (res?.status === 'success') {
        setBlackoutStatus(pause ? 'BLACKOUT ACTIVE' : 'WINDOW APPROVED');
      }
    } catch {
      setBlackoutStatus('Action failed');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const timelineLayout = useMemo(() => {
    const parseDate = d3.timeParse('%Y-%m-%d');
    const items: TimelineItem[] = [];

    (data?.weekly_expiries || []).forEach((exp, idx) => {
      const parsed = parseDate(exp.effective_date);
      if (!parsed) return;
      items.push({
        id: `exp-${exp.index}-${exp.effective_date}-${idx}`,
        dateStr: exp.effective_date,
        dateObj: parsed,
        title: `${exp.index} Weekly Expiry${exp.is_shifted ? ` (Shifted${exp.shift_reason ? `: ${exp.shift_reason}` : ''})` : ''}`,
        category: 'F&O EXPIRY',
        impact: exp.is_shifted ? 'HIGH' : 'MEDIUM',
        lane: 'F&O Expiries',
        isShifted: exp.is_shifted,
      });
    });

    (data?.upcoming_events || []).forEach((ev, idx) => {
      const parsed = parseDate(ev.date);
      if (!parsed) return;
      items.push({
        id: `ev-${ev.date}-${idx}`,
        dateStr: ev.date,
        dateObj: parsed,
        title: ev.title,
        category: ev.category,
        impact: ev.impact,
        lane: classifySwimlane(ev.category, ev.title),
      });
    });

    if (items.length === 0) {
      return null;
    }

    const extent = d3.extent(items, (d) => d.dateObj);
    const minDate = extent[0] ?? new Date();
    const maxDate = extent[1] ?? minDate;

    const xScale = d3
      .scaleTime()
      .domain([d3.timeDay.offset(minDate, -1), d3.timeDay.offset(maxDate, 2)])
      .range([MARGIN.left, CHART_WIDTH - MARGIN.right]);

    const yScale = d3
      .scaleBand<SwimlaneName>()
      .domain(SWIMLANES)
      .range([MARGIN.top, CHART_HEIGHT - MARGIN.bottom])
      .padding(0.24);

    // Cluster overlapping events sharing the same lane and date
    const groups = new Map<string, TimelineItem[]>();
    items.forEach((item) => {
      const key = `${item.lane}::${item.dateStr}`;
      const list = groups.get(key) || [];
      list.push(item);
      groups.set(key, list);
    });

    const positioned = items.map((item) => {
      const group = groups.get(`${item.lane}::${item.dateStr}`) || [item];
      const idxInGroup = group.indexOf(item);
      const count = group.length;
      const bandTop = yScale(item.lane) ?? MARGIN.top;
      const bandCenter = bandTop + yScale.bandwidth() / 2;
      const dx = count > 1 ? (idxInGroup - (count - 1) / 2) * 10 : 0;
      const dy =
        count > 1
          ? (idxInGroup % 2 === 0 ? -1 : 1) * Math.min(7, yScale.bandwidth() * 0.22)
          : 0;

      return {
        item,
        cx: xScale(item.dateObj) + dx,
        cy: bandCenter + dy,
      };
    });

    const xTicks = xScale.ticks(6);
    const formatTick = d3.timeFormat('%d %b');
    const todayDate = parseDate(data?.as_of_date || '') || new Date();
    const todayX = xScale(todayDate);
    const showTodayLine =
      todayX >= MARGIN.left && todayX <= CHART_WIDTH - MARGIN.right;

    return {
      xScale,
      yScale,
      positioned,
      xTicks,
      formatTick,
      todayX,
      showTodayLine,
      totalCount: items.length,
    };
  }, [data]);

  if (loading && !data) {
    return (
      <div className="event-calendar-container" style={{ padding: '24px', textAlign: 'center' }}>
        <RefreshCw size={24} className="spin text-cyan" />
        <p style={{ marginTop: '8px', color: 'var(--text-muted)' }}>Loading Dalal Street event calendar...</p>
      </div>
    );
  }

  const report = data || {
    as_of_date: new Date().toISOString().split('T')[0],
    risk_level: 'NORMAL',
    posture_directive: 'Normal strategy execution permitted.',
    imminent_high_impact_count: 0,
    active_expiry_shifts_count: 0,
    active_expiry_shifts: [],
    upcoming_events: [],
    weekly_expiries: []
  };

  return (
    <div className="event-calendar-container">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="event-calendar-header">
        <div className="event-calendar-title-group">
          <div className="event-badge-pill">
            <Calendar size={14} />
            <span>DALAL STREET EVENT RISK &amp; EXPIRY CALENDAR</span>
          </div>
          <h2 className="event-title">Macro Hazard &amp; Holiday Expiry Sentinel</h2>
          <p className="event-subtitle">
            Statutory NSE Trading Holidays · Tuesday FinNifty Expiry Shifts · RBI MPC &amp; US FOMC Rate Shocks
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div className={`event-risk-status-pill risk-${report.risk_level.toLowerCase()}`}>
            {report.risk_level === 'HIGH_VOLATILITY' && <AlertTriangle size={15} />}
            {report.risk_level === 'CAUTION' && <AlertCircle size={15} />}
            {report.risk_level === 'NORMAL' && <Clock size={15} />}
            <span>{report.risk_level}: {report.posture_directive}</span>
          </div>
          <SectionHelpButton guideKey="labCalendar" title="Event & Expiry Sentinel Guide" />
        </div>
      </div>

      {/* ── Active News-Candle Event Watcher ───────────────────────── */}
      {watcher && (
        <div className="event-watcher-card">
          <div className="event-watcher-top">
            <div>
              <div className="event-watcher-kicker mono">NEWS-CANDLE WATCHER · CODE CHECKS · YOU APPROVE</div>
              <div className="event-watcher-title">
                {watcher.next_event ? `${watcher.next_event.title} (${watcher.next_event.date})` : 'No High-Impact Macro Shock Imminent'}
              </div>
            </div>
            <div className="event-watcher-countdown-wrap">
              <span className="event-watcher-tminus mono" data-tooltip="Countdown to next high-impact event open (09:15 IST)">
                {formatTMinus(countdownSec)}
              </span>
              <button
                type="button"
                className="event-watcher-btn warn"
                onClick={() => handleToggleEventBlackout(true)}
                data-tooltip="Pause new algo entries during event volatility window"
              >
                Enable Blackout
              </button>
              <button
                type="button"
                className="event-watcher-btn ok"
                onClick={() => handleToggleEventBlackout(false)}
                data-tooltip="Approve execution window and resume entries"
              >
                Approve Window
              </button>
              {blackoutStatus && <span className="mono event-watcher-status">{blackoutStatus}</span>}
            </div>
          </div>
          <div className="event-watcher-checklist">
            {(watcher.checklist || []).map((item: any) => (
              <div key={item.id} className={`event-chk-pill ${item.passed ? 'pass' : 'warn'}`} data-tooltip={item.detail}>
                <span>{item.label}</span>
                <strong className="mono">{item.passed ? 'OK' : 'CHECK'}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Active Expiry Shifts Alert Banner ──────────────────────── */}
      {report.active_expiry_shifts && report.active_expiry_shifts.length > 0 && (
        <div className="event-shifted-banner">
          <div className="event-shifted-header">
            <AlertTriangle size={16} />
            <span>ATTENTION: {report.active_expiry_shifts.length} Holiday Expiry Shift(s) Active</span>
          </div>
          {report.active_expiry_shifts.map((shift, idx) => (
            <div key={idx} className="event-shifted-item">
              <AlertTriangle size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} aria-hidden="true" /><strong>{shift.affected_index}</strong> weekly expiry shifted from{' '}
              <span className="font-mono text-amber">{shift.nominal_date}</span> to{' '}
              <span className="font-mono text-emerald" style={{ fontWeight: 700 }}>
                {shift.shifted_to_date}
              </span>{' '}
              due to {shift.holiday_name}.
            </div>
          ))}
        </div>
      )}

      {/* ── Weekly F&O Expiry Schedule Strip ───────────────────────── */}
      <div className="weekly-expiry-grid">
        {report.weekly_expiries && report.weekly_expiries.map((exp, idx) => (
          <div key={idx} className={`weekly-expiry-card ${exp.is_shifted ? 'is-shifted' : ''}`}>
            <span className="weekly-index-name">{exp.index}</span>
            <span className="weekly-expiry-date">{exp.effective_date}</span>
            <span className="weekly-countdown-sub">
              {exp.is_shifted ? `Shifted (${exp.days_to_expiry}d)` : `Regular (${exp.days_to_expiry}d)`}
            </span>
          </div>
        ))}
      </div>

      {/* ── Corporate Event & Expiry Timeline Swimlane Strip ───────── */}
      <div className="event-swimlane-card">
        <div className="event-swimlane-header">
          <div className="event-feed-title">
            <Layers size={16} className="text-cyan" />
            <span>Corporate Event &amp; Expiry Timeline Swimlane Strip</span>
          </div>
          <div className="event-swimlane-legend">
            <span className="swimlane-legend-item">
              <span className="swimlane-dot dot-high" /> High Impact
            </span>
            <span className="swimlane-legend-item">
              <span className="swimlane-dot dot-medium" /> Medium Impact
            </span>
            <span className="swimlane-legend-item">
              <span className="swimlane-dot dot-low" /> Low Impact
            </span>
          </div>
        </div>

        {!timelineLayout ? (
          <div className="event-swimlane-empty">
            No upcoming corporate events or NSE F&amp;O expiries in the current horizon.
          </div>
        ) : (
          <div
            className="swimlane-chart-wrapper"
            ref={wrapperRef}
            onMouseLeave={() => setHoveredItem(null)}
          >
            <svg
              className="swimlane-svg"
              viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="Corporate Event and Expiry Timeline Swimlane Strip"
            >
              {/* Swimlane alternating bands and labels */}
              {SWIMLANES.map((lane, idx) => {
                const y = timelineLayout.yScale(lane) ?? 0;
                const bandH = timelineLayout.yScale.bandwidth();
                return (
                  <g key={lane}>
                    <rect
                      x={MARGIN.left}
                      y={y}
                      width={CHART_WIDTH - MARGIN.left - MARGIN.right}
                      height={bandH}
                      rx={6}
                      className={idx % 2 === 0 ? 'swimlane-band-even' : 'swimlane-band-odd'}
                    />
                    <text
                      x={MARGIN.left - 12}
                      y={y + bandH / 2}
                      dy="0.35em"
                      textAnchor="end"
                      className="swimlane-label"
                    >
                      {lane}
                    </text>
                  </g>
                );
              })}

              {/* X-Axis vertical gridlines & tick labels */}
              {timelineLayout.xTicks.map((tick, idx) => {
                const x = timelineLayout.xScale(tick);
                return (
                  <g key={idx}>
                    <line
                      x1={x}
                      y1={MARGIN.top}
                      x2={x}
                      y2={CHART_HEIGHT - MARGIN.bottom}
                      className="swimlane-gridline"
                    />
                    <text
                      x={x}
                      y={CHART_HEIGHT - MARGIN.bottom + 18}
                      textAnchor="middle"
                      className="swimlane-axis-tick"
                    >
                      {timelineLayout.formatTick(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Today reference marker */}
              {timelineLayout.showTodayLine && (
                <g>
                  <line
                    x1={timelineLayout.todayX}
                    y1={MARGIN.top - 4}
                    x2={timelineLayout.todayX}
                    y2={CHART_HEIGHT - MARGIN.bottom}
                    className="swimlane-today-line"
                  />
                  <text
                    x={timelineLayout.todayX + 4}
                    y={MARGIN.top + 8}
                    className="swimlane-today-label"
                  >
                    Today
                  </text>
                </g>
              )}

              {/* Event markers */}
              {timelineLayout.positioned.map(({ item, cx, cy }) => {
                const isHovered = hoveredItem?.item.id === item.id;
                const impactClass = `swimlane-node-${item.impact.toLowerCase()}`;
                const handleMove = (e: React.MouseEvent<SVGCircleElement>) => {
                  const rect = wrapperRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  setHoveredItem({
                    item,
                    x: e.clientX - rect.left,
                    y: e.clientY - rect.top,
                  });
                };

                return (
                  <circle
                    key={item.id}
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 8 : item.impact === 'HIGH' ? 6.5 : 5.5}
                    className={`swimlane-node ${impactClass}${isHovered ? ' is-hovered' : ''}`}
                    onMouseEnter={handleMove}
                    onMouseMove={handleMove}
                    onMouseLeave={() => setHoveredItem(null)}
                  />
                );
              })}
            </svg>

            {hoveredItem && (
              <div
                className="swimlane-tooltip"
                style={{
                  left: Math.min(
                    hoveredItem.x + 12,
                    (wrapperRef.current?.clientWidth || 600) - 230
                  ),
                  top: Math.max(hoveredItem.y - 12, 8),
                }}
              >
                <div className="swimlane-tooltip-title">{hoveredItem.item.title}</div>
                <div className="swimlane-tooltip-meta">
                  <span className="font-mono">{hoveredItem.item.dateStr}</span>
                  <span className="swimlane-tooltip-cat">{hoveredItem.item.category}</span>
                  <span className={`impact-badge impact-${hoveredItem.item.impact.toLowerCase()}`}>
                    {hoveredItem.item.impact}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Upcoming Macro Events Table ────────────────────────────── */}
      <div className="event-feed-card">
        <div className="event-feed-title">
          <Clock size={16} className="text-cyan" />
          <span>Upcoming Scheduled Macro Risk Events (Next 30 Days)</span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="event-table mobile-card-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Event / Release</th>
                <th>Category</th>
                <th>Impact</th>
                <th>Days Remaining</th>
                <th>Actionable Guidance</th>
              </tr>
            </thead>
            <tbody>
              {report.upcoming_events && report.upcoming_events.length > 0 ? (
                eventsPagination.paginatedItems.map((ev, idx) => (
                  <tr key={idx}>
                    <td className="font-mono" style={{ whiteSpace: 'nowrap' }}>{ev.date}</td>
                    <td className="mobile-span-full" data-label="Event / Release" style={{ fontWeight: 600 }}>{ev.title}</td>
                    <td data-label="Category">
                      <span className="alpha-sector-pill">{ev.category}</span>
                    </td>
                    <td data-label="Impact">
                      <span className={`impact-badge impact-${ev.impact.toLowerCase()}`}>
                        {ev.impact}
                      </span>
                    </td>
                    <td className="font-mono" data-label="Days Remaining" style={{ color: 'var(--accent-cyan)' }}>
                      {ev.days_remaining === 0 ? 'Today' : `${ev.days_remaining}d`}
                    </td>
                    <td className="mobile-span-full" data-label="Guidance" style={{ color: 'var(--text-muted)' }}>{ev.directive}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                    No high-impact macro events in the next 30 days.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {(data?.upcoming_events?.length || 0) > 0 && (
            <TablePagination
              currentPage={eventsPagination.currentPage}
              totalItems={eventsPagination.totalItems}
              pageSize={eventsPagination.pageSize}
              onPageChange={eventsPagination.setCurrentPage}
              onPageSizeChange={eventsPagination.setPageSize}
              pageSizeOptions={[10, 25, 50, 100]}
              compact
            />
          )}
        </div>
      </div>
    </div>
  );
}
