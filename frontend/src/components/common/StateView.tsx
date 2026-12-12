import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle, RefreshCw, WifiOff, Clock, Search, ShieldAlert,
  Lock, ArrowRight, CheckCircle2, Copy, Check, ChevronDown, ChevronUp,
  Zap, Compass, TrendingUp, AlertTriangle, X
} from 'lucide-react';
import './StateView.css';

// ═══════════════════════════════════════════════════════════════════════════════
// STATE 1: EMPTY STATE - "What does the screen say before there is any data?"
// ═══════════════════════════════════════════════════════════════════════════════
export interface EmptyStateProps {
  icon?: React.ReactNode;
  badge?: string;
  title: string;
  description: string;
  primaryAction?: {
    label: string;
    onClick: () => void;
    icon?: React.ReactNode;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  suggestions?: Array<{
    label: string;
    onClick: () => void;
  }>;
  compact?: boolean;
}

export function EmptyState({
  icon,
  badge = 'VAULT QUEUE CLEAR',
  title,
  description,
  primaryAction,
  secondaryAction,
  suggestions,
  compact = false
}: EmptyStateProps) {
  return (
    <div className={`vault-state-card empty-state-card ${compact ? 'is-compact' : ''}`}>
      <div className="state-radar-backdrop" aria-hidden="true" />

      <div className="state-header-badge mono">
        <span className="state-badge-dot" />
        {badge}
      </div>

      <div className="state-icon-container">
        {icon || <Compass size={32} className="state-primary-icon" />}
      </div>

      <h3 className="state-title">{title}</h3>
      <p className="state-description">{description}</p>

      {(primaryAction || secondaryAction) && (
        <div className="state-actions-row">
          {primaryAction && (
            <button
              type="button"
              className="btn-primary state-primary-btn"
              onClick={primaryAction.onClick}
            >
              {primaryAction.icon || <ArrowRight size={14} />}
              <span>{primaryAction.label}</span>
            </button>
          )}
          {secondaryAction && (
            <button
              type="button"
              className="btn-secondary state-secondary-btn"
              onClick={secondaryAction.onClick}
            >
              <span>{secondaryAction.label}</span>
            </button>
          )}
        </div>
      )}

      {suggestions && suggestions.length > 0 && (
        <div className="state-suggestions-panel">
          <span className="suggestions-label mono">RECOMMENDED ACTIONS:</span>
          <div className="suggestions-chips">
            {suggestions.map((sug, idx) => (
              <button
                key={idx}
                type="button"
                className="suggestion-chip mono"
                onClick={sug.onClick}
              >
                <span>+</span> {sug.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// STATE 2: LOADING STATE - "Make the wait feel short."
// ═══════════════════════════════════════════════════════════════════════════════
export interface LoadingStateProps {
  title?: string;
  telemetrySteps?: string[];
  estimatedDurationMs?: number;
  compact?: boolean;
  /** Delay before revealing spinner/card to avoid flashing on fast (<300ms) loads. */
  delayMs?: number;
}

const DEFAULT_STEPS = [
  'Verifying broker telemetry link…',
  'Querying multi-account ledger balances…',
  'Synchronizing real-time market Greeks…',
  'Reconciling consolidated portfolio state…'
];

export function LoadingState({
  title = 'Synchronizing Broker Telemetry',
  telemetrySteps = DEFAULT_STEPS,
  estimatedDurationMs = 2400,
  compact = false,
  delayMs = 280
}: LoadingStateProps) {
  const [visible, setVisible] = useState(delayMs <= 0);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [progress, setProgress] = useState(12);

  useEffect(() => {
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    const delayTimer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(delayTimer);
  }, [delayMs]);

  useEffect(() => {
    const stepInterval = Math.max(300, Math.floor(estimatedDurationMs / telemetrySteps.length));
    const timer = setInterval(() => {
      setCurrentStepIdx(prev => {
        if (prev < telemetrySteps.length - 1) {
          return prev + 1;
        }
        return prev;
      });
    }, stepInterval);

    const progressTimer = setInterval(() => {
      setProgress(p => {
        if (p < 92) {
          const delta = Math.max(1, Math.floor((95 - p) * 0.15));
          return p + delta;
        }
        return p;
      });
    }, 120);

    return () => {
      clearInterval(timer);
      clearInterval(progressTimer);
    };
  }, [telemetrySteps, estimatedDurationMs]);

  if (!visible) {
    return null;
  }

  return (
    <div className={`vault-state-card loading-state-card ${compact ? 'is-compact' : ''}`}>
      <div className="state-scanline-beam" aria-hidden="true" />

      <div className="loading-meter-header">
        <span className="loading-badge mono">
          <span className="pulse-dot active" />
          BROKER_STREAM // ACTIVE
        </span>
        <span className="loading-pct mono">{progress}%</span>
      </div>

      <div className="loading-progress-track">
        <div
          className="loading-progress-fill"
          style={{ transform: `scaleX(${Math.min(1, Math.max(0, progress / 100))})` }}
        />
      </div>

      <h4 className="loading-title">{title}</h4>

      <div className="loading-telemetry-step mono">
        <span className="step-arrow">›</span>
        <span className="step-text">{telemetrySteps[currentStepIdx] || telemetrySteps[0]}</span>
      </div>

      <div className="loading-skeleton-grid" aria-hidden="true">
        <div className="skeleton-bar" style={{ width: '85%' }} />
        <div className="skeleton-bar" style={{ width: '60%' }} />
        <div className="skeleton-bar" style={{ width: '72%' }} />
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// STATE 3: ERROR STATE - "Say what went wrong and how to fix it."
// ═══════════════════════════════════════════════════════════════════════════════
export interface ErrorStateProps {
  title?: string;
  message: string;
  errorCode?: string;
  remediation?: string;
  onRetry?: () => void;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  technicalDetails?: string;
  compact?: boolean;
}

export function ErrorState({
  title = 'Operation Encountered an Error',
  message,
  errorCode = 'ERR_VAULT_RESPONSE',
  remediation = 'Verify broker vault connection, confirm market hours, or retry request.',
  onRetry,
  secondaryAction,
  technicalDetails,
  compact = false
}: ErrorStateProps) {
  const [showDetails, setShowDetails] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyDetails = () => {
    if (!technicalDetails) return;
    navigator.clipboard.writeText(technicalDetails);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`vault-state-card error-state-card ${compact ? 'is-compact' : ''}`}>
      <div className="error-badge-row">
        <span className="error-code-badge mono">{errorCode}</span>
        <span className="error-status-pill mono">ACTION REQUIRED</span>
      </div>

      <div className="state-icon-container error-icon-bg">
        <AlertCircle size={28} className="state-error-icon" />
      </div>

      <h3 className="state-title error-title">{title}</h3>
      <p className="state-description error-message">{message}</p>

      <div className="remediation-box">
        <span className="remediation-header mono">HOW TO RESOLVE:</span>
        <p className="remediation-text">{remediation}</p>
      </div>

      <div className="state-actions-row">
        {onRetry && (
          <button type="button" className="btn-primary error-retry-btn" onClick={onRetry}>
            <RefreshCw size={14} />
            <span>Retry Operation</span>
          </button>
        )}
        {secondaryAction && (
          <button type="button" className="btn-secondary" onClick={secondaryAction.onClick}>
            <span>{secondaryAction.label}</span>
          </button>
        )}
        {technicalDetails && (
          <button
            type="button"
            className="btn-ghost mono text-btn"
            onClick={() => setShowDetails(!showDetails)}
          >
            {showDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            <span>Diagnostics</span>
          </button>
        )}
      </div>

      {showDetails && technicalDetails && (
        <div className="technical-details-panel">
          <div className="tech-details-header">
            <span className="mono">SYSTEM TRACE</span>
            <button type="button" className="copy-btn" onClick={handleCopyDetails}>
              {copied ? <Check size={12} color="var(--profit-green)" /> : <Copy size={12} />}
              <span className="mono">{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="tech-details-code mono">{technicalDetails}</pre>
        </div>
      )}
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// STATE 4: NO INTERNET - "Never leave them staring at a blank screen."
// ═══════════════════════════════════════════════════════════════════════════════
export function NoInternetBanner() {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  });
  const [reconnecting, setReconnecting] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setDismissed(false);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setDismissed(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleTestConnection = async () => {
    setReconnecting(true);
    try {
      await fetch('/api/health', { method: 'HEAD', cache: 'no-store' });
      setIsOnline(true);
    } catch {
      setIsOnline(false);
    } finally {
      setReconnecting(false);
    }
  };

  if (isOnline || dismissed) return null;

  return (
    <div className="no-internet-banner" role="status" aria-live="polite">
      <div className="banner-left">
        <span className="offline-pulse-badge mono">
          <WifiOff size={14} className="banner-icon" />
          OFFLINE SNAPSHOT
        </span>
        <span className="banner-message">
          Network link interrupted. Real-time market WebSocket paused. All portfolio holdings, risk models, and cached calculations remain fully interactive.
        </span>
      </div>

      <div className="banner-right">
        <button
          type="button"
          className="banner-reconnect-btn mono"
          onClick={handleTestConnection}
          disabled={reconnecting}
        >
          <RefreshCw size={12} className={reconnecting ? 'spin' : ''} />
          <span>{reconnecting ? 'Pinging Link…' : 'Check Link'}</span>
        </button>
        <button
          type="button"
          className="banner-dismiss-btn"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss offline banner"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// STATE 5: SLOW NETWORK - "Show progress, not a frozen spinner."
// ═══════════════════════════════════════════════════════════════════════════════
export interface SlowNetworkIndicatorProps {
  latencyMs?: number;
  onPrioritizeQuotes?: () => void;
  onRetry?: () => void;
}

export function SlowNetworkIndicator({
  latencyMs = 2850,
  onPrioritizeQuotes,
  onRetry
}: SlowNetworkIndicatorProps) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="slow-network-indicator" role="status">
      <div className="sni-pulse-dot" />
      <div className="sni-content">
        <div className="sni-header mono">
          <span>HIGH LATENCY DETECTED ({latencyMs}ms)</span>
          <span className="sni-tag">COMPRESSING DATASTREAM</span>
        </div>
        <p className="sni-subtext">
          Market feed rate-limited to preserve terminal responsiveness. Real-time orderbook ticks compressed to essential changes.
        </p>
      </div>
      <div className="sni-actions">
        {onPrioritizeQuotes && (
          <button type="button" className="sni-btn mono" onClick={onPrioritizeQuotes}>
            Prioritize Quotes
          </button>
        )}
        {onRetry && (
          <button type="button" className="sni-btn mono" onClick={onRetry}>
            Refresh Link
          </button>
        )}
        <button type="button" className="sni-close" onClick={() => setDismissed(true)} aria-label="Dismiss banner">
          <X size={12} />
        </button>
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// STATE 6: NO SEARCH RESULTS - "Suggest something instead of a dead end."
// ═══════════════════════════════════════════════════════════════════════════════
export interface NoSearchResultsProps {
  query: string;
  onSelectSuggestion: (symbol: string) => void;
  onClear: () => void;
  popularCandidates?: string[];
}

const DEFAULT_POPULAR = ['RELIANCE', 'HDFCBANK', 'INFY', 'TCS', 'TATAMOTORS', 'ICICIBANK', 'NIFTY 50'];

export function NoSearchResults({
  query,
  onSelectSuggestion,
  onClear,
  popularCandidates = DEFAULT_POPULAR
}: NoSearchResultsProps) {
  return (
    <div className="no-search-results-card">
      <div className="nsr-icon-box">
        <Search size={22} className="nsr-icon" />
      </div>

      <h4 className="nsr-title">
        No instruments matching <span className="mono highlight">"{query}"</span>
      </h4>
      <p className="nsr-subtitle">
        Ticker symbol not recognized in active NSE cash/derivatives master catalog. Select a high-liquidity instrument or clear your filter.
      </p>

      <div className="nsr-suggestions">
        <span className="nsr-label mono">HIGH-LIQUIDITY BENCHMARKS:</span>
        <div className="nsr-chips-row">
          {popularCandidates.map(sym => (
            <button
              key={sym}
              type="button"
              className="nsr-chip mono"
              onClick={() => onSelectSuggestion(sym)}
            >
              <TrendingUp size={11} className="chip-icon" />
              <span>{sym}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="nsr-footer-row">
        <button type="button" className="btn-secondary mono nsr-clear-btn" onClick={onClear}>
          <X size={12} /> Clear Search Query
        </button>
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// STATE 7: PERMISSION DENIED - "Explain why and give a way back."
// ═══════════════════════════════════════════════════════════════════════════════
export interface PermissionDeniedCardProps {
  accountId: string;
  accountLabel?: string;
  restrictedAction?: string;
  reason?: string;
  allowedVaults?: Array<{ id: string; label: string }>;
  onSwitchAccount: (targetAccountId: string) => void;
  onBack: () => void;
}

export function PermissionDeniedCard({
  accountId,
  accountLabel = 'Audit Vault',
  restrictedAction = 'Direct Order Routing',
  reason = 'This broker account is currently configured in Read-Only / Portfolio Audit Mode. Order execution permissions are restricted to prevent accidental execution.',
  allowedVaults = [],
  onSwitchAccount,
  onBack
}: PermissionDeniedCardProps) {
  return (
    <div className="vault-state-card permission-denied-card">
      <div className="permission-badge-row mono">
        <span className="perm-badge-tag"><Lock size={12} /> PERMISSION_RESTRICTED</span>
        <span className="perm-acc-tag">{accountLabel} ({accountId})</span>
      </div>

      <div className="state-icon-container perm-icon-bg">
        <ShieldAlert size={30} className="state-perm-icon" />
      </div>

      <h3 className="state-title">{restrictedAction} Blocked</h3>
      <p className="state-description">{reason}</p>

      {allowedVaults.length > 0 && (
        <div className="perm-switch-box">
          <span className="perm-switch-header mono">SWITCH TO AUTHORIZED EXECUTION VAULT:</span>
          <div className="perm-vault-list">
            {allowedVaults.map(v => (
              <button
                key={v.id}
                type="button"
                className="perm-vault-btn mono"
                onClick={() => onSwitchAccount(v.id)}
              >
                <span>{v.label}</span>
                <ArrowRight size={12} />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="state-actions-row">
        <button type="button" className="btn-secondary" onClick={onBack}>
          Return to Safe Overview
        </button>
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// STATE 8: SESSION EXPIRED - "Save their work before you log them out."
// ═══════════════════════════════════════════════════════════════════════════════
export interface SessionExpiredModalProps {
  isOpen: boolean;
  accountId: string;
  brokerName?: string;
  savedDraftSummary?: {
    symbol?: string;
    qty?: number;
    price?: number;
    orderType?: string;
    product?: string;
    timestamp?: string;
  } | null;
  onReauthenticate: (accountId: string) => void;
  onDismiss: () => void;
}

export function SessionExpiredModal({
  isOpen,
  accountId,
  brokerName = 'Zerodha Kite',
  savedDraftSummary,
  onReauthenticate,
  onDismiss
}: SessionExpiredModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onDismiss]);

  if (!isOpen) return null;

  const modalContent = (
    <div className="state-modal-overlay" role="dialog" aria-modal="true" onClick={onDismiss}>
      <div role="presentation" className="state-modal-container session-expired-modal" onClick={e => e.stopPropagation()}>
        <div className="sem-header">
          <div className="sem-badge mono">
            <Clock size={12} /> SESSION_TIMEOUT // 24H_CYCLE
          </div>
          <button type="button" className="sem-close-btn" onClick={onDismiss} aria-label="Close session expired dialog">
            <X size={16} />
          </button>
        </div>

        <div className="state-icon-container sem-icon-bg">
          <Lock size={32} className="state-lock-icon" />
        </div>

        <h3 className="state-title">Broker Session Expired for {accountId}</h3>
        <p className="state-description">
          Daily authorization token for {brokerName} has expired. Your active work and pending order parameters have been automatically preserved in your local vault storage.
        </p>

        {savedDraftSummary && (
          <div className="draft-preservation-box">
            <div className="dpb-header mono">
              <CheckCircle2 size={13} color="var(--profit-green)" />
              <span>SAVED ORDER DRAFT PRESERVED IN LOCAL VAULT</span>
            </div>
            <div className="dpb-grid mono">
              <div className="dpb-item">
                <span className="dpb-k">SYMBOL:</span>
                <span className="dpb-v">{savedDraftSummary.symbol || 'N/A'}</span>
              </div>
              <div className="dpb-item">
                <span className="dpb-k">QTY:</span>
                <span className="dpb-v">{savedDraftSummary.qty || 'N/A'}</span>
              </div>
              <div className="dpb-item">
                <span className="dpb-k">PRICE:</span>
                <span className="dpb-v">₹{savedDraftSummary.price || 'Market'}</span>
              </div>
              <div className="dpb-item">
                <span className="dpb-k">PRODUCT:</span>
                <span className="dpb-v">{savedDraftSummary.product || 'CNC'}</span>
              </div>
            </div>
          </div>
        )}

        <div className="state-actions-row modal-actions">
          <button
            type="button"
            className="btn-primary sem-reauth-btn"
            onClick={() => onReauthenticate(accountId)}
          >
            <Zap size={14} />
            <span>Re-authenticate via TOTP / Kite API</span>
          </button>
          <button type="button" className="btn-secondary" onClick={onDismiss}>
            Continue in Audit View
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}


// ═══════════════════════════════════════════════════════════════════════════════
// STATE 9: FORM VALIDATION - "Flag the mistake right where it happens."
// ═══════════════════════════════════════════════════════════════════════════════
export interface FormValidationBadgeProps {
  message: string;
  level?: 'error' | 'warning' | 'info';
  quickFix?: {
    label: string;
    onApply: () => void;
  };
}

export function FormValidationBadge({
  message,
  level = 'error',
  quickFix
}: FormValidationBadgeProps) {
  const isErr = level === 'error';
  const isWarn = level === 'warning';

  return (
    <div className={`form-validation-badge level-${level}`} role="alert">
      <div className="fvb-icon-box">
        {isErr ? (
          <AlertCircle size={12} className="fvb-icon error" />
        ) : isWarn ? (
          <AlertTriangle size={12} className="fvb-icon warn" />
        ) : (
          <CheckCircle2 size={12} className="fvb-icon info" />
        )}
      </div>

      <span className="fvb-message">{message}</span>

      {quickFix && (
        <button
          type="button"
          className="fvb-quickfix-btn mono"
          onClick={quickFix.onApply}
        >
          {quickFix.label}
        </button>
      )}
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// STATE 10: SUCCESS STATE - "Confirm it, celebrate it, then show what is next."
// ═══════════════════════════════════════════════════════════════════════════════
export interface SuccessStateModalProps {
  isOpen: boolean;
  orderId: string;
  symbol: string;
  quantity: number;
  price?: number;
  transactionType: 'BUY' | 'SELL';
  product: string;
  accountsExecutedCount: number;
  totalDeployedValue?: number;
  onViewOrders: () => void;
  onSetGTT?: () => void;
  onViewTrajectory?: () => void;
  onNewTrade: () => void;
  onClose: () => void;
}

export function SuccessStateModal({
  isOpen,
  orderId,
  symbol,
  quantity,
  price,
  transactionType,
  product,
  accountsExecutedCount,
  totalDeployedValue,
  onViewOrders,
  onSetGTT,
  onViewTrajectory,
  onNewTrade,
  onClose
}: SuccessStateModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div className="state-modal-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div role="presentation" className="state-modal-container success-state-modal" onClick={e => e.stopPropagation()}>
        <div className="ssm-header">
          <span className="ssm-badge mono">
            <span className="ssm-dot" /> MULTI_BROKER_EXECUTION // VERIFIED
          </span>
          <button type="button" className="ssm-close-btn" onClick={onClose} aria-label="Close success dialog">
            <X size={16} />
          </button>
        </div>

        <div className="ssm-celebration-flare" aria-hidden="true" />

        <div className="state-icon-container ssm-icon-bg">
          <CheckCircle2 size={36} className="state-success-icon" />
        </div>

        <h3 className="state-title success-title">Order Dispatched Successfully!</h3>
        <p className="state-description success-desc">
          Multi-broker order <strong className="mono">{orderId}</strong> executed across {accountsExecutedCount} accounts.
        </p>

        {/* ── Monospaced Terminal Receipt ── */}
        <div className="ssm-receipt-card mono">
          <div className="receipt-row">
            <span className="receipt-k">TICKER / EXCH:</span>
            <span className="receipt-v bold">{symbol} · NSE EQ</span>
          </div>
          <div className="receipt-row">
            <span className="receipt-k">TRANSACTION:</span>
            <span className={`receipt-v tag-${transactionType.toLowerCase()}`}>
              {transactionType} · {product}
            </span>
          </div>
          <div className="receipt-row">
            <span className="receipt-k">TOTAL SHARES:</span>
            <span className="receipt-v bold">{quantity.toLocaleString('en-IN')} Units</span>
          </div>
          {price && price > 0 && (
            <div className="receipt-row">
              <span className="receipt-k">EXECUTION PRICE:</span>
              <span className="receipt-v">₹{price.toFixed(2)}</span>
            </div>
          )}
          {totalDeployedValue && totalDeployedValue > 0 && (
            <div className="receipt-row total-row">
              <span className="receipt-k">TOTAL CAPITAL:</span>
              <span className="receipt-v highlight">
                ₹{totalDeployedValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </span>
            </div>
          )}
        </div>

        {/* ── Concrete Next Actions ── */}
        <div className="ssm-next-steps">
          <span className="ssm-next-header mono">STRATEGIC NEXT STEPS:</span>
          <div className="ssm-actions-grid">
            <button type="button" className="btn-secondary next-step-btn" onClick={onViewOrders}>
              <ArrowRight size={13} />
              <span>Track in Order Book</span>
            </button>
            {onSetGTT && (
              <button type="button" className="btn-secondary next-step-btn" onClick={onSetGTT}>
                <Zap size={13} />
                <span>Attach GTT Stop / Target</span>
              </button>
            )}
            {onViewTrajectory && (
              <button type="button" className="btn-secondary next-step-btn" onClick={onViewTrajectory}>
                <TrendingUp size={13} />
                <span>View Risk Trajectory</span>
              </button>
            )}
            <button type="button" className="btn-primary next-step-btn primary-step" onClick={onNewTrade}>
              <ArrowRight size={13} />
              <span>Execute Another Order</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
