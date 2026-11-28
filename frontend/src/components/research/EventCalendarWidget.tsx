import { useState, useEffect } from 'react';
import { 
  Calendar, AlertTriangle, Clock, AlertCircle, RefreshCw
} from 'lucide-react';
import { fetchEventCalendar, EventCalendarReport } from '../../utils/api';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import './EventCalendarWidget.css';

export function EventCalendarWidget() {
  const [data, setData] = useState<EventCalendarReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const eventsPagination = useTablePagination(data?.upcoming_events || [], 10);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchEventCalendar(30);
      setData(res);
    } catch (err) {
      console.error('Failed to load event calendar:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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

        <div className={`event-risk-status-pill risk-${report.risk_level.toLowerCase()}`}>
          {report.risk_level === 'HIGH_VOLATILITY' && <AlertTriangle size={15} />}
          {report.risk_level === 'CAUTION' && <AlertCircle size={15} />}
          {report.risk_level === 'NORMAL' && <Clock size={15} />}
          <span>{report.risk_level}: {report.posture_directive}</span>
        </div>
      </div>

      {/* ── Active Expiry Shifts Alert Banner ──────────────────────── */}
      {report.active_expiry_shifts && report.active_expiry_shifts.length > 0 && (
        <div className="event-shifted-banner">
          <div className="event-shifted-header">
            <AlertTriangle size={16} />
            <span>ATTENTION: {report.active_expiry_shifts.length} Holiday Expiry Shift(s) Active</span>
          </div>
          {report.active_expiry_shifts.map((shift, idx) => (
            <div key={idx} className="event-shifted-item">
              ⚠️ <strong>{shift.affected_index}</strong> weekly expiry shifted from{' '}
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

      {/* ── Upcoming Macro Events Table ────────────────────────────── */}
      <div className="event-feed-card">
        <div className="event-feed-title">
          <Clock size={16} className="text-cyan" />
          <span>Upcoming Scheduled Macro Risk Events (Next 30 Days)</span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="event-table">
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
                    <td style={{ fontWeight: 600 }}>{ev.title}</td>
                    <td>
                      <span className="alpha-sector-pill">{ev.category}</span>
                    </td>
                    <td>
                      <span className={`impact-badge impact-${ev.impact.toLowerCase()}`}>
                        {ev.impact}
                      </span>
                    </td>
                    <td className="font-mono" style={{ color: 'var(--accent-cyan)' }}>
                      {ev.days_remaining === 0 ? 'Today' : `${ev.days_remaining}d`}
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{ev.directive}</td>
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
