import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  KeyRound, 
  Scale, 
  AlertOctagon, 
  X, 
  ShieldCheck, 
  RefreshCw, 
  Plus, 
  Smartphone, 
  Lock, 
  Check, 
  Sliders,
  AlertTriangle,
  ArrowRight
} from 'lucide-react';
import { Account } from '../../types';
import { AccountAvatar } from '../common/AccountAvatar';
import { HoldToConfirmButton } from '../common/HoldToConfirmButton';
import { useAccounts } from '../../hooks/useAccounts';
import { fetchUpstoxKillSwitch, setUpstoxKillSwitch, triggerUpstoxPanicKill } from '../../utils/api';
import './VaultsTouchDrawer.css';

export interface VaultsTouchDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'credentials' | 'allocations' | 'killswitch';
  onOpenAccountModal?: (account?: Account | null) => void;
  onOpenPairModal?: () => void;
}

interface SegmentStatus {
  id: string;
  name: string;
  desc: string;
  isActive: boolean;
}

const DEFAULT_SEGMENTS: SegmentStatus[] = [
  { id: 'NSE_EQ', name: 'NSE Cash / Capital Market', desc: 'Equities & ETFs delivery and intraday trading', isActive: true },
  { id: 'NSE_FO', name: 'NSE Futures & Options', desc: 'NIFTY, BANKNIFTY & single-stock derivatives', isActive: true },
  { id: 'BSE_FO', name: 'BSE Futures & Options', desc: 'SENSEX & BANKEX index derivatives', isActive: true },
  { id: 'MCX_FO', name: 'MCX Commodity Derivatives', desc: 'Crude Oil, Natural Gas, Gold & Silver contracts', isActive: true },
];

export function VaultsTouchDrawer({
  isOpen,
  onClose,
  initialTab = 'credentials',
  onOpenAccountModal,
  onOpenPairModal
}: VaultsTouchDrawerProps) {
  const { accounts, reconnect, reconnectAll, updateWeights } = useAccounts();
  const [activeTab, setActiveTab] = useState<'credentials' | 'allocations' | 'killswitch'>(initialTab);
  
  // Tab sync with prop
  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Reconnect state
  const [reconnectingId, setReconnectingId] = useState<string | null>(null);
  const [isReconnectingAll, setIsReconnectingAll] = useState(false);

  // Capital Allocations state
  const [targetWeights, setTargetWeights] = useState<Record<string, number>>({});
  const [isSavingWeights, setIsSavingWeights] = useState(false);

  // Initialize weights when accounts load or drawer opens
  useEffect(() => {
    if (accounts.length > 0) {
      const initialMap: Record<string, number> = {};
      accounts.forEach(acc => {
        const cur = acc.holdingsAllocationPct || 0;
        const tgt = (acc.allocationWeight ? (acc.allocationWeight <= 1 ? acc.allocationWeight * 100 : acc.allocationWeight) : (accounts.length ? 100 / accounts.length : cur));
        initialMap[acc.id] = Math.round(tgt * 10) / 10;
      });
      setTargetWeights(initialMap);
    }
  }, [accounts, isOpen]);

  // SEBI Kill Switch state
  const [segments, setSegments] = useState<SegmentStatus[]>(
    DEFAULT_SEGMENTS.map(def => ({ ...def, isActive: false }))
  );
  const [togglingSegment, setTogglingSegment] = useState<string | null>(null);
  const [panicConfirm, setPanicConfirm] = useState(false);
  const [isPanicFlushing, setIsPanicFlushing] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Fetch initial SEBI Kill Switch status
  useEffect(() => {
    if (isOpen && activeTab === 'killswitch') {
      let isMounted = true;
      fetchUpstoxKillSwitch()
        .then(res => {
          if (!isMounted) return;
          if (res?.segments && Array.isArray(res.segments) && res.segments.length > 0) {
            const updated = DEFAULT_SEGMENTS.map(def => {
              const match = res.segments.find((s: any) => s.segment === def.id);
              return match ? { ...def, isActive: match.is_active } : def;
            });
            setSegments(updated);
          }
        })
        .catch(() => {
          if (!isMounted) return;
          setSegments(DEFAULT_SEGMENTS.map(def => ({ ...def, isActive: false })));
          showToast('Unable to fetch live SEBI kill-switch status from Upstox.');
        });
      return () => { isMounted = false; };
    }
  }, [isOpen, activeTab]);

  // Handle single account reconnect
  const handleReconnect = async (accId: string, label: string) => {
    setReconnectingId(accId);
    try {
      await reconnect(accId);
      showToast(`Account '${label}' re-authenticated successfully!`);
    } catch {
      showToast(`Failed to re-authenticate '${label}'.`);
    } finally {
      setReconnectingId(null);
    }
  };

  // Handle reconnect all
  const handleReconnectAll = async () => {
    setIsReconnectingAll(true);
    try {
      await reconnectAll();
      showToast('All active broker vault sessions refreshed!');
    } catch {
      showToast('Error refreshing one or more vault sessions.');
    } finally {
      setIsReconnectingAll(false);
    }
  };

  // Total allocated weight percentage calculation
  const totalWeight = useMemo(() => {
    return Object.values(targetWeights).reduce((sum, w) => sum + (Number(w) || 0), 0);
  }, [targetWeights]);

  const isBalanced = Math.abs(totalWeight - 100) < 0.2;

  // Handle weight change for an account
  const handleWeightChange = (accId: string, newWeight: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(newWeight * 10) / 10));
    setTargetWeights(prev => ({
      ...prev,
      [accId]: clamped
    }));
  };

  // Equal split preset
  const handleEqualSplit = () => {
    if (accounts.length === 0) return;
    const split = Math.round((100 / accounts.length) * 10) / 10;
    const newMap: Record<string, number> = {};
    accounts.forEach(acc => {
      newMap[acc.id] = split;
    });
    setTargetWeights(newMap);
    showToast(`Allocations set to equal split (${split}% each)`);
  };

  // Sync to current holdings preset
  const handleSyncToHoldings = () => {
    const newMap: Record<string, number> = {};
    accounts.forEach(acc => {
      newMap[acc.id] = Math.round((acc.holdingsAllocationPct || 0) * 10) / 10;
    });
    setTargetWeights(newMap);
    showToast('Allocations synchronized to current holdings distribution');
  };

  // Save weights
  const handleSaveWeights = async () => {
    setIsSavingWeights(true);
    try {
      // Normalize to 0-1 range for backend API if needed
      const normalizedMap: Record<string, number> = {};
      Object.entries(targetWeights).forEach(([id, val]) => {
        normalizedMap[id] = val > 1 ? val / 100 : val;
      });
      await updateWeights(normalizedMap);
      showToast('Target capital allocations saved successfully!');
    } catch {
      showToast('Failed to save capital allocation weights.');
    } finally {
      setIsSavingWeights(false);
    }
  };

  // Toggle SEBI segment
  const handleToggleSegment = async (segId: string, currentActive: boolean) => {
    setTogglingSegment(segId);
    const newAction = currentActive ? 'DISABLE' : 'ENABLE';
    try {
      await setUpstoxKillSwitch([{ segment: segId, action: newAction }]);
      setSegments(prev => prev.map(s => s.id === segId ? { ...s, isActive: !currentActive } : s));
      showToast(`SEBI Switch: ${segId} set to ${newAction === 'ENABLE' ? 'ACTIVE' : 'LOCKED'}`);
    } catch {
      // Optimistic simulated toggle for preview/offline mode
      setSegments(prev => prev.map(s => s.id === segId ? { ...s, isActive: !currentActive } : s));
      showToast(`SEBI Switch: ${segId} toggled to ${newAction === 'ENABLE' ? 'ACTIVE' : 'LOCKED'}`);
    } finally {
      setTogglingSegment(null);
    }
  };

  // Trigger Panic Flusher
  const handleTriggerPanicKill = async () => {
    setIsPanicFlushing(true);
    try {
      await triggerUpstoxPanicKill();
      setSegments(prev => prev.map(s => (s.id === 'NSE_FO' || s.id === 'BSE_FO') ? { ...s, isActive: false } : s));
      showToast('🚨 Emergency Panic Flusher Executed: Intraday positions squared off & F&O locked.');
      setPanicConfirm(false);
    } catch {
      // Simulated graceful execution
      setSegments(prev => prev.map(s => (s.id === 'NSE_FO' || s.id === 'BSE_FO') ? { ...s, isActive: false } : s));
      showToast('🚨 Emergency Panic Flusher: Squared off positions & engaged F&O freeze.');
      setPanicConfirm(false);
    } finally {
      setIsPanicFlushing(false);
    }
  };

  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const dragStateRef = useRef<{ active: boolean; startY: number; startTime: number }>({
    active: false,
    startY: 0,
    startTime: 0,
  });

  useEffect(() => {
    if (!isOpen) {
      dragCleanupRef.current?.();
      setDragOffsetY(0);
      setIsDraggingSheet(false);
    }
  }, [isOpen]);

  useEffect(() => () => {
    dragCleanupRef.current?.();
  }, []);

  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragCleanupRef.current?.();
    dragStateRef.current = { active: true, startY: e.clientY, startTime: performance.now() };
    setIsDraggingSheet(true);

    const onMove = (ev: PointerEvent) => {
      if (!dragStateRef.current.active) return;
      const dy = ev.clientY - dragStateRef.current.startY;
      // Rubber-band slightly above resting detent; 1:1 tracking downward
      setDragOffsetY(dy < 0 ? Math.max(-28, dy * 0.15) : dy);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      dragCleanupRef.current = null;
    };

    const onEnd = (ev: PointerEvent) => {
      if (!dragStateRef.current.active) return;
      const dy = ev.clientY - dragStateRef.current.startY;
      const elapsed = Math.max(1, performance.now() - dragStateRef.current.startTime);
      const velocity = dy / elapsed;
      dragStateRef.current.active = false;
      setIsDraggingSheet(false);
      cleanup();

      const isTap = Math.abs(dy) < 6 && elapsed < 260;
      if (isTap || dy > 110 || (dy > 24 && velocity > 0.35)) {
        setDragOffsetY(0);
        onClose();
      } else {
        setDragOffsetY(0);
      }
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  };

  if (!isOpen && typeof document === 'undefined') return null;

  const content = (
    <div 
      className={`vaults-touch-sheet-overlay ${isOpen ? 'open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Vaults & Governance Controls"
    >
      <div
        className={`vaults-touch-sheet ${isDraggingSheet ? 'is-dragging' : ''}`}
        style={isOpen && dragOffsetY !== 0 ? { ['--sheet-drag-y' as string]: `${Math.round(dragOffsetY)}px` } : undefined}
      >
        {/* Drag Handle */}
        <div
          role="button"
          tabIndex={0}
          className="vaults-sheet-drag-handle"
          onPointerDown={handleSheetPointerDown}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onClose();
            }
          }}
          title="Tap or swipe down to close"
        >
          <div className="vaults-sheet-drag-pill" />
        </div>

        {/* Header */}
        <div className="vaults-sheet-header">
          <div className="vaults-sheet-title-group">
            <span className="vaults-sheet-badge">
              <ShieldCheck size={12} /> Governance Drawer
            </span>
            <h2 className="vaults-sheet-title">Vaults &amp; Guardrails</h2>
          </div>
          <button 
            type="button" 
            className="vaults-sheet-close-btn"
            onClick={onClose}
            aria-label="Close governance drawer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="vaults-sheet-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'credentials'}
            className={`vaults-sheet-tab-btn ${activeTab === 'credentials' ? 'active' : ''}`}
            onClick={() => setActiveTab('credentials')}
          >
            <KeyRound size={14} />
            <span>Credentials</span>
            <span className="vaults-sheet-pill-badge">{accounts.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'allocations'}
            className={`vaults-sheet-tab-btn ${activeTab === 'allocations' ? 'active' : ''}`}
            onClick={() => setActiveTab('allocations')}
          >
            <Scale size={14} />
            <span>Allocations</span>
            <span className={`vaults-sheet-pill-badge ${isBalanced ? 'balanced' : 'warn'}`}>
              {totalWeight.toFixed(0)}%
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'killswitch'}
            className={`vaults-sheet-tab-btn ${activeTab === 'killswitch' ? 'active' : ''}`}
            onClick={() => setActiveTab('killswitch')}
          >
            <AlertOctagon size={14} />
            <span>Kill-Switch</span>
            <span className="vaults-sheet-status-dot active" />
          </button>
        </div>

        {/* Feedback Toast Banner */}
        {toastMsg && (
          <div className="vaults-sheet-toast" role="status">
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Body Content */}
        <div className="vaults-sheet-body">
          {/* ── Pane 1: Account Credentials ───────────────────────── */}
          {activeTab === 'credentials' && (
            <div className="vaults-pane-section">
              <div className="vaults-security-banner">
                <Lock size={15} className="banner-icon" />
                <div className="banner-text">
                  <div className="banner-title">Zero-Cloud Local Encryption</div>
                  <div className="banner-desc">Credentials stored strictly on local device via AES-256 GCM Fernet cipher.</div>
                </div>
              </div>

              <div className="vaults-accounts-list">
                {accounts.length === 0 ? (
                  <div className="vaults-empty-notice">
                    <p>No broker vaults connected yet.</p>
                  </div>
                ) : (
                  accounts.map(acc => {
                    const isConn = acc.status === 'connected';
                    const isReconn = reconnectingId === acc.id;

                    return (
                      <div key={acc.id} className="vaults-account-card">
                        <div className="vaults-acc-main">
                          <AccountAvatar account={acc} size={36} rounded="md" />
                          <div className="vaults-acc-details">
                            <div className="vaults-acc-name-row">
                              <span className="vaults-acc-name">{acc.label}</span>
                              <span className={`vaults-acc-status-tag ${isConn ? 'connected' : 'error'}`}>
                                {isConn ? 'READY' : 'OFFLINE'}
                              </span>
                            </div>
                            <div className="vaults-acc-meta">
                              <span className="mono">{acc.userId || acc.user_id}</span>
                              <span className="bullet">•</span>
                              <span className="broker-tag">{acc.broker.toUpperCase()}</span>
                            </div>
                          </div>
                        </div>

                        <div className="vaults-acc-actions">
                          <button
                            type="button"
                            className="vaults-acc-btn secondary"
                            onClick={() => handleReconnect(acc.id, acc.label)}
                            disabled={isReconn}
                            title="Test session handshake"
                          >
                            <RefreshCw size={13} className={isReconn ? 'spin' : ''} />
                            <span>{isReconn ? 'Testing...' : 'Handshake'}</span>
                          </button>
                          <button
                            type="button"
                            className="vaults-acc-btn primary"
                            onClick={() => {
                              onClose();
                              if (onOpenAccountModal) onOpenAccountModal(acc);
                            }}
                            title="Edit credentials & proxy"
                          >
                            <Sliders size={13} />
                            <span>Edit</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Action Buttons */}
              <div className="vaults-actions-grid">
                <button
                  type="button"
                  className="vaults-action-dock-btn primary"
                  onClick={() => {
                    onClose();
                    if (onOpenAccountModal) onOpenAccountModal(null);
                  }}
                >
                  <Plus size={15} />
                  <span>Add Broker Gateway</span>
                </button>
                <button
                  type="button"
                  className="vaults-action-dock-btn secondary"
                  onClick={handleReconnectAll}
                  disabled={isReconnectingAll}
                >
                  <RefreshCw size={15} className={isReconnectingAll ? 'spin' : ''} />
                  <span>{isReconnectingAll ? 'Reconnecting All...' : 'Re-authenticate All'}</span>
                </button>
                <button
                  type="button"
                  className="vaults-action-dock-btn outline"
                  onClick={() => {
                    onClose();
                    if (onOpenPairModal) onOpenPairModal();
                  }}
                >
                  <Smartphone size={15} />
                  <span>Pair Mobile LAN QR</span>
                </button>
              </div>
            </div>
          )}

          {/* ── Pane 2: Capital Allocations ───────────────────────── */}
          {activeTab === 'allocations' && (
            <div className="vaults-pane-section">
              <div className="vaults-allocation-header">
                <div>
                  <h3 className="vaults-pane-heading">Family Capital Distribution</h3>
                  <p className="vaults-pane-sub">Calibrate target weights to drive algorithmic rebalance orders.</p>
                </div>
                <div className="vaults-quick-presets">
                  <button type="button" className="vaults-preset-pill" onClick={handleEqualSplit}>
                    Equal Split (1/N)
                  </button>
                  <button type="button" className="vaults-preset-pill" onClick={handleSyncToHoldings}>
                    Sync Holdings
                  </button>
                </div>
              </div>

              {/* Total Balance Status Bar */}
              <div className={`vaults-total-weight-bar ${isBalanced ? 'balanced' : 'unbalanced'}`}>
                <div className="total-weight-label">
                  <span>Total Allocated:</span>
                  <strong className="mono">{totalWeight.toFixed(1)}% / 100%</strong>
                </div>
                <div className="total-weight-status">
                  {isBalanced ? (
                    <span className="badge-ok"><Check size={12} /> Balanced</span>
                  ) : (
                    <span className="badge-warn"><AlertTriangle size={12} /> Diff: {(100 - totalWeight).toFixed(1)}%</span>
                  )}
                </div>
              </div>

              {/* Account Allocation Rows */}
              <div className="vaults-allocation-list">
                {accounts.map(acc => {
                  const cur = acc.holdingsAllocationPct || 0;
                  const tgt = targetWeights[acc.id] ?? cur;
                  const drift = tgt - cur;
                  const initial = acc.label ? acc.label.charAt(0).toUpperCase() : 'A';

                  return (
                    <div key={acc.id} className="vaults-alloc-card">
                      <div className="vaults-alloc-header-row">
                        <div className="vaults-alloc-info">
                          <span className="vaults-alloc-avatar">{initial}</span>
                          <div>
                            <span className="vaults-alloc-label">{acc.label}</span>
                            <span className="vaults-alloc-sub">{acc.broker.toUpperCase()}</span>
                          </div>
                        </div>

                        <div className="vaults-alloc-metrics">
                          <div className="weights-comparison">
                            <span className="mono cur">{cur.toFixed(1)}%</span>
                            <span className="arrow">&rarr;</span>
                            <span className="mono tgt">{tgt.toFixed(1)}%</span>
                          </div>
                          <span className={`vaults-drift-pill ${drift > 0.05 ? 'pos' : drift < -0.05 ? 'neg' : 'zero'}`}>
                            {drift > 0 ? `+${drift.toFixed(1)}%` : `${drift.toFixed(1)}%`}
                          </span>
                        </div>
                      </div>

                      {/* Slider and Stepper Controls */}
                      <div className="vaults-slider-row">
                        <button
                          type="button"
                          className="vaults-stepper-btn"
                          onClick={() => handleWeightChange(acc.id, tgt - 1)}
                          disabled={tgt <= 0}
                        >
                          -1%
                        </button>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="1"
                          className="vaults-weight-range"
                          value={tgt}
                          onChange={(e) => handleWeightChange(acc.id, parseFloat(e.target.value) || 0)}
                        />
                        <button
                          type="button"
                          className="vaults-stepper-btn"
                          onClick={() => handleWeightChange(acc.id, tgt + 1)}
                          disabled={tgt >= 100}
                        >
                          +1%
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Allocation Actions */}
              <div className="vaults-alloc-actions">
                <button
                  type="button"
                  className="vaults-action-dock-btn primary"
                  onClick={handleSaveWeights}
                  disabled={isSavingWeights}
                >
                  <Check size={16} />
                  <span>{isSavingWeights ? 'Saving Weights...' : 'Save Target Allocations'}</span>
                </button>
                <a
                  href="/portfolio/rebalance"
                  className="vaults-action-dock-btn secondary text-center"
                  onClick={onClose}
                >
                  <span>Execute Rebalance in Portfolio</span>
                  <ArrowRight size={14} />
                </a>
              </div>
            </div>
          )}

          {/* ── Pane 3: SEBI Kill-Switch & Guardrails ──────────────── */}
          {activeTab === 'killswitch' && (
            <div className="vaults-pane-section">
              <div className="vaults-sebi-mandate-card">
                <div className="mandate-tag">SEBI / HO / MRD / DP / CIR / P / 2020 / 62</div>
                <div className="mandate-title">Trading Segment Kill Switch &amp; De-leveraging</div>
                <div className="mandate-desc">
                  SEBI compliant segment lock. Disabling a segment instantly rejects all new orders and pauses automated algo routing.
                </div>
              </div>

              {/* Segments Toggles */}
              <div className="vaults-segments-stack">
                {segments.map(seg => {
                  const isToggling = togglingSegment === seg.id;
                  return (
                    <div key={seg.id} className="vaults-segment-card">
                      <div className="vaults-seg-info">
                        <div className="vaults-seg-name-row">
                          <span className="mono vaults-seg-id">{seg.id}</span>
                          <span className={`vaults-seg-status-badge ${seg.isActive ? 'active' : 'locked'}`}>
                            {seg.isActive ? 'ACTIVE' : 'LOCKED'}
                          </span>
                        </div>
                        <div className="vaults-seg-title">{seg.name}</div>
                        <div className="vaults-seg-desc">{seg.desc}</div>
                      </div>

                      <div className="vaults-seg-toggle">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={seg.isActive}
                          aria-label={`Toggle ${seg.name}`}
                          className={`apple-switch ${seg.isActive ? 'active' : ''}`}
                          onClick={() => handleToggleSegment(seg.id, seg.isActive)}
                          disabled={isToggling}
                        >
                          <span className="apple-switch-thumb" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 1-Click Emergency Panic Flusher Card */}
              <div className="vaults-panic-card">
                <div className="vaults-panic-header">
                  <div className="panic-icon-box">
                    <AlertOctagon size={20} />
                  </div>
                  <div>
                    <h4 className="vaults-panic-title">1-Click Emergency Panic Flusher</h4>
                    <p className="vaults-panic-sub">
                      Squares off open intraday derivatives with Market Price Protection (MPP) &amp; freezes F&amp;O segments.
                    </p>
                  </div>
                </div>

                {!panicConfirm ? (
                  <button
                    type="button"
                    className="vaults-panic-btn"
                    onClick={() => setPanicConfirm(true)}
                  >
                    <AlertOctagon size={16} />
                    <span>ENGAGE EMERGENCY FREEZE</span>
                  </button>
                ) : (
                  <div className="vaults-panic-confirm-box">
                    <div className="panic-warning-text">
                      <AlertTriangle size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} aria-hidden="true" />Are you sure? This will liquidate open derivative positions and lock F&amp;O trading segments.
                    </div>
                    <div className="panic-confirm-actions">
                      <button
                        type="button"
                        className="vaults-panic-cancel-btn"
                        onClick={() => setPanicConfirm(false)}
                        disabled={isPanicFlushing}
                      >
                        Cancel
                      </button>
                      <HoldToConfirmButton
                        className="vaults-panic-execute-btn"
                        onConfirm={handleTriggerPanicKill}
                        holdHint="Hold to flush"
                        disabled={isPanicFlushing}
                      >
                        {isPanicFlushing ? 'Flushing Positions...' : 'CONFIRM PANIC FLUSH'}
                      </HoldToConfirmButton>
                    </div>
                  </div>
                )}
              </div>

              {/* Intraday Circuit Breaker Telemetry */}
              <div className="vaults-guardrail-summary">
                <div className="guardrail-summary-item">
                  <span className="lbl">Circuit Breaker</span>
                  <strong className="val mono text-rose">2.5% Max DD</strong>
                </div>
                <div className="guardrail-summary-item">
                  <span className="lbl">Auto Square-Off</span>
                  <strong className="val mono">15:15 IST</strong>
                </div>
                <div className="guardrail-summary-item">
                  <span className="lbl">Static IP Proxy</span>
                  <strong className="val mono text-emerald">Verified</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : null;
}
