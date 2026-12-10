import { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { 
  X, 
  Bell, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Scale, 
  ArrowRight, 
  CheckCheck, 
  Trash2, 
  Radio,
  RefreshCw
} from 'lucide-react';
import { fetchSessionHealth, fetchDriftAnalysis, fetchPortfolioSummary, fetchPollingStatus } from '../../utils/api';
import './NotificationDrawer.css';

export interface NotificationItem {
  id: string;
  category: 'SECURITY' | 'PORTFOLIO' | 'RISK' | 'SYSTEM';
  severity: 'info' | 'warning' | 'success' | 'danger';
  title: string;
  description: string;
  timestamp: string;
  actionText?: string;
  actionRoute?: string;
  isRead: boolean;
}

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onUnreadCountChange?: (count: number) => void;
}

export function NotificationDrawer({ isOpen, onClose, onUnreadCountChange }: NotificationDrawerProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'ALL' | 'SECURITY' | 'PORTFOLIO' | 'RISK' | 'SYSTEM'>('ALL');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('vaultra_read_notifs');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  const [loading, setLoading] = useState(true);

  const loadLiveNotifications = async () => {
    setLoading(true);
    const notifs: NotificationItem[] = [];

    try {
      const [health, drift, summary, poll] = await Promise.allSettled([
        fetchSessionHealth(),
        fetchDriftAnalysis(),
        fetchPortfolioSummary(),
        fetchPollingStatus()
      ]);

      // 1. Session Health Notification
      if (health.status === 'fulfilled' && health.value) {
        const h = health.value;
        if (h.has_lost_session || (h.lost_sessions_count && h.lost_sessions_count > 0)) {
          notifs.push({
            id: 'notif_lost_session',
            category: 'SECURITY',
            severity: 'warning',
            title: 'Broker Session Requires Reconnect',
            description: `${h.lost_sessions_count || 1} family broker account session has expired or requires 2FA token refresh.`,
            timestamp: 'Live Alert',
            actionText: 'Reconnect Accounts',
            actionRoute: '/vaults/vaults',
            isRead: readIds.has('notif_lost_session')
          });
        } else {
          notifs.push({
            id: 'notif_sessions_active',
            category: 'SECURITY',
            severity: 'success',
            title: 'All Vault Sessions Encrypted & Active',
            description: `${h.active_sessions ?? h.total_accounts ?? 0} multi-broker family accounts authenticated via local TOTP encryption.`,
            timestamp: 'Live Status',
            actionText: 'Manage Vaults',
            actionRoute: '/vaults/vaults',
            isRead: readIds.has('notif_sessions_active')
          });
        }
      }

      // 2. Portfolio Rebalance Drift Notification
      if (drift.status === 'fulfilled' && drift.value) {
        const d = drift.value;
        if (d.needs_rebalance || d.status === 'DRIFTING' || (d.max_drift && d.max_drift >= 5)) {
          notifs.push({
            id: 'notif_drift_alert',
            category: 'PORTFOLIO',
            severity: 'warning',
            title: 'Portfolio Allocation Drift Alert',
            description: `Asset allocation has drifted by ${Number(d.max_drift ?? 0).toFixed(1)}% from targets. Rebalance recommended to lock gains and realign weights.`,
            timestamp: 'Drift Monitor',
            actionText: 'Rebalance Planner',
            actionRoute: '/portfolio/rebalance',
            isRead: readIds.has('notif_drift_alert')
          });
        } else {
          notifs.push({
            id: 'notif_drift_aligned',
            category: 'PORTFOLIO',
            severity: 'success',
            title: 'Asset Allocations Aligned',
            description: 'Equity, Mutual Fund, and Cash allocations are currently within target risk tolerances.',
            timestamp: 'Drift Monitor',
            actionText: 'View Planner',
            actionRoute: '/portfolio/rebalance',
            isRead: readIds.has('notif_drift_aligned')
          });
        }
      }

      // 3. Risk Engine Notification
      if (summary.status === 'fulfilled' && summary.value) {
        const s = summary.value;
        const pnl = s.totalPnl || s.total_pnl || 0;
        const pnlPct = s.totalPnlPct || s.total_pnl_pct || 0;
        notifs.push({
          id: 'notif_risk_status',
          category: 'RISK',
          severity: pnl >= 0 ? 'info' : 'warning',
          title: 'Risk Center & Trailing Stop Guard Armed',
          description: `Consolidated P&L is ${pnl >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%. Peak P&L and daily circuit breaker limits actively enforced.`,
          timestamp: 'Real-time',
          actionText: 'Open Risk Center',
          actionRoute: '/vaults/risk',
          isRead: readIds.has('notif_risk_status')
        });
      }

      // 4. Polling & WebSocket System Notification
      if (poll.status === 'fulfilled' && poll.value) {
        const p = poll.value;
        notifs.push({
          id: 'notif_system_feed',
          category: 'SYSTEM',
          severity: 'info',
          title: `Market Stream: ${p.mode || 'AUTO'} Mode Active`,
          description: `Zero-cost pooled live ticker connection active at 1.0s resolution (${p.is_active ? 'Streaming' : 'Standby'}).`,
          timestamp: 'System Engine',
          actionText: 'View Live Feeds',
          actionRoute: '/trading',
          isRead: readIds.has('notif_system_feed')
        });
      }

      setNotifications(notifs);
    } catch (err) {
      console.error('Failed to load system notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLiveNotifications();
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadLiveNotifications();
    }
  }, [isOpen]);

  useEffect(() => {
    setNotifications(prev => prev.map(n => ({ ...n, isRead: readIds.has(n.id) })));
  }, [readIds]);

  // Sync unread count to parent
  const unreadCount = useMemo(() => {
    return notifications.filter(n => !n.isRead).length;
  }, [notifications]);

  useEffect(() => {
    if (onUnreadCountChange) {
      onUnreadCountChange(unreadCount);
    }
  }, [unreadCount, onUnreadCountChange]);

  const handleMarkAllAsRead = () => {
    const allIds = new Set(notifications.map(n => n.id));
    setReadIds(allIds);
    try {
      localStorage.setItem('vaultra_read_notifs', JSON.stringify(Array.from(allIds)));
    } catch {}
  };

  const handleClearAll = () => {
    setNotifications([]);
  };

  const handleNotificationClick = (n: NotificationItem) => {
    if (!readIds.has(n.id)) {
      const next = new Set(readIds);
      next.add(n.id);
      setReadIds(next);
      try {
        localStorage.setItem('vaultra_read_notifs', JSON.stringify(Array.from(next)));
      } catch {}
    }
    if (n.actionRoute) {
      navigate(n.actionRoute);
      onClose();
    }
  };

  const filteredNotifications = useMemo(() => {
    if (activeTab === 'ALL') return notifications;
    return notifications.filter(n => n.category === activeTab);
  }, [notifications, activeTab]);

  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
    } else if (shouldRender) {
      setIsClosing(true);
      const timer = setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [isOpen, shouldRender]);

  const handleSmoothClose = useCallback(() => {
    if (isClosing) return;
    onClose();
  }, [isClosing, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSmoothClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleSmoothClose]);

  if (!shouldRender || typeof document === 'undefined') return null;

  return createPortal(
    <div role="presentation" className={`notif-drawer-overlay ${isClosing ? 'is-closing' : ''}`} onClick={handleSmoothClose}>
      <aside 
        className="notif-drawer" 
        onClick={e => e.stopPropagation()} 
        role="dialog" 
        aria-modal="true" 
        aria-label="System Notifications"
      >
        <div className="notif-mobile-grabber" aria-hidden="true" />
        {/* Drawer Header */}
        <div className="notif-header">
          <div className="notif-header-title">
            <Bell size={18} color="var(--accent-cyan)" />
            <h3>Notifications</h3>
            {unreadCount > 0 && (
              <span className="notif-count-badge mono">{unreadCount} new</span>
            )}
          </div>

          <div className="notif-header-actions">
            <button
              type="button"
              className="notif-btn-ghost notif-btn-icon-only"
              onClick={loadLiveNotifications}
              title="Refresh alerts"
              aria-label="Refresh notifications"
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
            </button>
            {notifications.length > 0 && (
              <>
                <button 
                  type="button" 
                  className="notif-btn-ghost notif-mark-read-btn" 
                  onClick={handleMarkAllAsRead}
                  title="Mark all notifications as read"
                >
                  <CheckCheck size={14} />
                  <span className="notif-btn-label-full">Mark all read</span>
                  <span className="notif-btn-label-short">Read all</span>
                </button>
                <button 
                  type="button" 
                  className="notif-btn-ghost notif-btn-icon-only" 
                  onClick={handleClearAll}
                  title="Clear notifications"
                  aria-label="Clear notifications"
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
            <button 
              type="button" 
              className="notif-close-btn" 
              onClick={handleSmoothClose}
              aria-label="Close notifications"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Filter Category Tabs */}
        <div className="notif-tabs">
          {(['ALL', 'SECURITY', 'PORTFOLIO', 'RISK', 'SYSTEM'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              className={`notif-tab ${activeTab === tab ? 'active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab === 'ALL' ? 'All Alerts' : tab.charAt(0) + tab.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        {/* Notification Cards List */}
        <div className="notif-list">
          {loading && notifications.length === 0 ? (
            <div className="notif-empty">
              <div className="notif-empty-icon">
                <RefreshCw size={22} className="spin" />
              </div>
              <h4>Syncing Live Alerts</h4>
              <p>Checking broker sessions, portfolio drift, and system telemetry…</p>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="notif-empty">
              <div className="notif-empty-icon">
                <CheckCircle2 size={24} />
              </div>
              <h4>All Systems Clear</h4>
              <p>No active alerts or critical notifications in this category.</p>
            </div>
          ) : (
            filteredNotifications.map((n, idx) => (
              <article 
                key={n.id} 
                className={`notif-card ${!n.isRead ? 'unread' : ''}`}
                onClick={() => handleNotificationClick(n)}
                style={{ 
                  cursor: n.actionRoute ? 'pointer' : 'default',
                  ['--card-index' as any]: idx
                }}
              >
                <div className="notif-icon-col">
                  <div className={`notif-icon-wrap ${n.severity}`}>
                    {n.category === 'SECURITY' && <ShieldCheck size={16} />}
                    {n.category === 'PORTFOLIO' && <Scale size={16} />}
                    {n.category === 'RISK' && <AlertTriangle size={16} />}
                    {n.category === 'SYSTEM' && <Radio size={16} />}
                  </div>
                </div>

                <div className="notif-content">
                  <div className="notif-content-top">
                    <span className="notif-badge-category">{n.category}</span>
                    <span className="notif-time-wrap">
                      <span className="notif-time mono">{n.timestamp}</span>
                      {!n.isRead && <span className="notif-unread-dot" aria-label="Unread" />}
                    </span>
                  </div>

                  <h4 className="notif-title">{n.title}</h4>
                  <p className="notif-desc">{n.description}</p>

                  {n.actionText && n.actionRoute && (
                    <button 
                      type="button" 
                      className="notif-action-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNotificationClick(n);
                      }}
                    >
                      <span>{n.actionText}</span>
                      <ArrowRight size={12} />
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
}
