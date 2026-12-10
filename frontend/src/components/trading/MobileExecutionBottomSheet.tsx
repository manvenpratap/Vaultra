import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  Zap, BookOpen, Layers, X, RefreshCw, 
  Shield, AlertOctagon
} from 'lucide-react';
import { OrderForm } from './OrderForm';
import { EmptyState } from '../common/StateView';
import { formatCurrency, formatPercent } from '../../utils/formatters';
import './MobileExecutionBottomSheet.css';

export type MobileExecSheetTab = 'order' | 'book' | 'positions';

export interface MobileExecutionBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: MobileExecSheetTab;
  onTabChange: (tab: MobileExecSheetTab) => void;
  tradeSymbol: string;
  currentLtp: number;
  availableSymbols?: string[];
  onOrderExecuted?: (order: any) => void;
  positions: any[];
  holdings?: any[];
  executionLogs: any[];
  tradeExecutionFilter: 'REAL' | 'PAPER';
  setTradeExecutionFilter: (filter: 'REAL' | 'PAPER') => void;
  onSquareOffPosition?: (symbol: string, side: 'BUY' | 'SELL', price: number) => void;
  onCancelOrder?: (orderId: string) => void;
  onRefreshOrders?: () => void;
  isRefreshingOrders?: boolean;
}

export function MobileExecutionBottomSheet({
  isOpen,
  onClose,
  activeTab,
  onTabChange,
  tradeSymbol,
  currentLtp,
  availableSymbols = [],
  onOrderExecuted,
  positions = [],
  holdings = [],
  executionLogs = [],
  tradeExecutionFilter,
  setTradeExecutionFilter,
  onSquareOffPosition,
  onCancelOrder,
  onRefreshOrders,
  isRefreshingOrders = false
}: MobileExecutionBottomSheetProps) {
  const [orderBookFilter, setOrderBookFilter] = useState<'ALL' | 'OPEN' | 'COMPLETED' | 'CANCELLED'>('ALL');
  const touchStartY = useRef<number | null>(null);
  const touchStartTime = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Close on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Touch swipe-down to dismiss with multi-touch protection, upward damping & velocity flick
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length > 1 || isDraggingRef.current) return;
    isDraggingRef.current = true;
    touchStartY.current = e.touches[0].clientY;
    touchStartTime.current = performance.now();
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none';
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDraggingRef.current || touchStartY.current === null || !sheetRef.current) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - touchStartY.current;
    // Boundary damping when dragging past top (friction instead of hard stop)
    const offset = diff < 0 ? Math.max(-28, diff * 0.22) : diff;
    sheetRef.current.style.transform = `translateY(${offset}px)`;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!isDraggingRef.current || touchStartY.current === null) return;
    const currentY = e.changedTouches[0].clientY;
    const diff = currentY - touchStartY.current;
    const elapsed = Math.max(1, performance.now() - touchStartTime.current);
    const velocity = diff / elapsed;
    touchStartY.current = null;
    isDraggingRef.current = false;

    if (sheetRef.current) {
      sheetRef.current.style.transition = '';
      sheetRef.current.style.transform = '';
    }
    if (diff > 75 || velocity > 0.11) {
      onClose();
    }
  };

  // Filter positions and orders by REAL vs PAPER
  const activePositions = positions.filter(p => tradeExecutionFilter === 'PAPER' ? p.is_paper : !p.is_paper);
  const activeLogs = executionLogs.filter(log => tradeExecutionFilter === 'PAPER' ? log.is_paper : !log.is_paper);
  const todayLogs = activeLogs.filter(log => log.isToday !== false);

  const filteredLogs = todayLogs.filter(log => {
    const st = (log.status || '').toUpperCase();
    if (orderBookFilter === 'OPEN') return st === 'OPEN' || st === 'TRIGGER_PENDING' || st === 'PENDING';
    if (orderBookFilter === 'COMPLETED') return st === 'COMPLETE' || st === 'FILLED' || st === 'EXECUTED';
    if (orderBookFilter === 'CANCELLED') return st === 'CANCELLED' || st === 'REJECTED';
    return true;
  });

  const totalPositionsPnl = activePositions.reduce((acc, p) => acc + (p.pnl || p.total_pnl || 0), 0);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div 
      className={`mobile-exec-sheet-overlay ${isOpen ? 'open' : ''}`}
      onClick={onClose}
      aria-hidden={!isOpen}
    >
      <div 
        ref={sheetRef}
        className="mobile-exec-sheet"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile Execution Dock"
      >
        {/* Drag Handle Bar for Touch Dismiss */}
        <div 
          className="mobile-sheet-drag-handle"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          title="Drag down to close"
        >
          <div className="mobile-sheet-drag-pill" />
        </div>

        {/* Header */}
        <div className="mobile-sheet-header">
          <div className="mobile-sheet-title-group">
            <div className="mobile-sheet-symbol-pill">
              <Zap size={13} />
              <span>{tradeSymbol}</span>
            </div>
            <div className="mobile-sheet-ltp">
              ₹{currentLtp > 0 ? currentLtp.toLocaleString('en-IN', { minimumFractionDigits: 1 }) : '-'}
            </div>
          </div>

          <button 
            type="button" 
            className="mobile-sheet-close-btn" 
            onClick={onClose}
            aria-label="Close Mobile Dock"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tab Switcher Navigation */}
        <div className="mobile-sheet-nav-bar" role="tablist">
          <button
            type="button"
            className={`mobile-sheet-nav-tab ${activeTab === 'order' ? 'active' : ''}`}
            onClick={() => onTabChange('order')}
            role="tab"
            aria-selected={activeTab === 'order'}
          >
            <Zap size={13} />
            <span>Order Router</span>
          </button>

          <button
            type="button"
            className={`mobile-sheet-nav-tab ${activeTab === 'book' ? 'active' : ''}`}
            onClick={() => onTabChange('book')}
            role="tab"
            aria-selected={activeTab === 'book'}
          >
            <BookOpen size={13} />
            <span>Order Book</span>
            <span className="mobile-sheet-badge">
              {todayLogs.length}
            </span>
          </button>

          <button
            type="button"
            className={`mobile-sheet-nav-tab ${activeTab === 'positions' ? 'active' : ''}`}
            onClick={() => onTabChange('positions')}
            role="tab"
            aria-selected={activeTab === 'positions'}
          >
            <Layers size={13} />
            <span>Positions</span>
            <span className={`mobile-sheet-badge ${totalPositionsPnl >= 0 ? 'profit' : 'loss'}`}>
              {totalPositionsPnl >= 0 ? '+' : ''}{formatCurrency(totalPositionsPnl)}
            </span>
          </button>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="mobile-sheet-body">
          {/* TAB 1: ORDER ROUTER */}
          {activeTab === 'order' && (
            <div className="mobile-sheet-order-pane">
              <OrderForm
                initialSymbol={tradeSymbol}
                initialPrice={currentLtp}
                availableSymbols={availableSymbols}
                onOrderExecuted={(order) => {
                  if (onOrderExecuted) onOrderExecuted(order);
                  // Switch to order book to view executed confirmation
                  onTabChange('book');
                }}
              />
            </div>
          )}

          {/* TAB 2: ORDER BOOK */}
          {activeTab === 'book' && (
            <div className="mobile-sheet-book-pane">
              <div className="mobile-sheet-filter-strip">
                <div className="mobile-mode-toggle-group">
                  <button
                    type="button"
                    className={`mobile-mode-btn ${tradeExecutionFilter === 'REAL' ? 'active real' : ''}`}
                    onClick={() => setTradeExecutionFilter('REAL')}
                  >
                    <Shield size={11} /> Real
                  </button>
                  <button
                    type="button"
                    className={`mobile-mode-btn ${tradeExecutionFilter === 'PAPER' ? 'active paper' : ''}`}
                    onClick={() => setTradeExecutionFilter('PAPER')}
                  >
                    <Zap size={11} /> Paper
                  </button>
                </div>

                {onRefreshOrders && (
                  <button
                    type="button"
                    className="mobile-book-filter-btn"
                    onClick={onRefreshOrders}
                    title="Refresh orders"
                    style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <RefreshCw size={11} className={isRefreshingOrders ? 'spin-icon' : ''} />
                    <span>Refresh</span>
                  </button>
                )}
              </div>

              {/* Status Filter Pills */}
              <div className="mobile-book-filter-pills">
                {(['ALL', 'OPEN', 'COMPLETED', 'CANCELLED'] as const).map(f => (
                  <button
                    key={f}
                    type="button"
                    className={`mobile-book-filter-btn ${orderBookFilter === f ? 'active' : ''}`}
                    onClick={() => setOrderBookFilter(f)}
                  >
                    {f === 'ALL' ? 'All Orders' : f === 'OPEN' ? 'Open / Pending' : f === 'COMPLETED' ? 'Executed' : 'Cancelled'}
                  </button>
                ))}
              </div>

              {/* List of Orders */}
              {filteredLogs.length > 0 ? (
                filteredLogs.map((log, idx) => {
                  const side = (log.side || log.transaction_type || 'BUY').toUpperCase();
                  const status = (log.status || 'COMPLETE').toUpperCase();
                  const isBuy = side === 'BUY';
                  const isOpenOrder = status === 'OPEN' || status === 'TRIGGER_PENDING' || status === 'PENDING';

                  return (
                    <div key={log.order_id || idx} className="mobile-sheet-order-card">
                      <div className="mobile-sheet-order-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span className={`mobile-sheet-order-side ${isBuy ? 'buy' : 'sell'}`}>
                            {side}
                          </span>
                          <span className="mono bold" style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
                            {log.symbol || log.tradingsymbol || tradeSymbol}
                          </span>
                          <span className="mono text-muted" style={{ fontSize: '11px' }}>
                            {log.product || 'CNC'}
                          </span>
                        </div>
                        <span className={`mobile-sheet-order-status ${status.toLowerCase()}`}>
                          {status}
                        </span>
                      </div>

                      <div className="mobile-sheet-order-row mono" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                        <span>
                          Qty: <strong>{log.filled_quantity || log.quantity || log.qty}</strong> / {log.quantity || log.qty}
                        </span>
                        <span>
                          Price: ₹{(log.average_price || log.price || currentLtp).toLocaleString('en-IN', { minimumFractionDigits: 1 })}
                        </span>
                        <span>
                          {log.order_timestamp ? new Date(log.order_timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Today'}
                        </span>
                      </div>

                      {isOpenOrder && onCancelOrder && (
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
                          <button
                            type="button"
                            className="mobile-book-filter-btn"
                            style={{ color: 'var(--loss-red, #f87171)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                            onClick={() => onCancelOrder(log.order_id)}
                          >
                            <AlertOctagon size={11} /> Cancel Order
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <EmptyState
                  compact
                  badge="ZERO BLOTTER RECORDS"
                  title="No Orders Found"
                  description={
                    orderBookFilter === 'ALL'
                      ? `No ${tradeExecutionFilter === 'PAPER' ? 'simulated paper' : 'real'} orders executed yet today.`
                      : `No orders matching filter "${orderBookFilter}".`
                  }
                  primaryAction={{
                    label: 'Create Order',
                    icon: <Zap size={12} />,
                    onClick: () => onTabChange('order')
                  }}
                />
              )}
            </div>
          )}

          {/* TAB 3: POSITIONS */}
          {activeTab === 'positions' && (
            <div className="mobile-sheet-positions-pane">
              <div className="mobile-sheet-filter-strip">
                <div className="mobile-mode-toggle-group">
                  <button
                    type="button"
                    className={`mobile-mode-btn ${tradeExecutionFilter === 'REAL' ? 'active real' : ''}`}
                    onClick={() => setTradeExecutionFilter('REAL')}
                  >
                    <Shield size={11} /> Real
                  </button>
                  <button
                    type="button"
                    className={`mobile-mode-btn ${tradeExecutionFilter === 'PAPER' ? 'active paper' : ''}`}
                    onClick={() => setTradeExecutionFilter('PAPER')}
                  >
                    <Zap size={11} /> Paper
                  </button>
                </div>

                <div className="mono bold" style={{ fontSize: '12px' }}>
                  Net P&amp;L:{' '}
                  <span className={totalPositionsPnl >= 0 ? 'text-profit' : 'text-loss'}>
                    {totalPositionsPnl >= 0 ? '+' : ''}{formatCurrency(totalPositionsPnl)}
                  </span>
                </div>
              </div>

              {activePositions.length > 0 ? (
                activePositions.map((pos, pIdx) => {
                  const pnl = pos.pnl || pos.total_pnl || 0;
                  const avg = pos.avgPrice || pos.avg_price || 0;
                  const ltp = pos.currentPrice || pos.current_price || currentLtp;
                  const pnlPct = avg > 0 ? ((ltp - avg) / avg) * 100 : 0;
                  const isDerivative = pos.symbol.includes('CE') || pos.symbol.includes('PE') || pos.symbol.includes('FUT');

                  return (
                    <div key={pos.symbol + pIdx} className="terminal-pos-card">
                      <div className="terminal-pos-card-row">
                        <div className="terminal-pos-symbol-group">
                          <span className="mono bold" style={{ color: 'var(--text-primary)' }}>{pos.symbol}</span>
                          <span className={`terminal-pos-tag ${pos.is_paper ? 'paper' : (isDerivative ? 'nrml' : 'cnc')}`}>
                            {pos.is_paper ? 'PAPER' : (isDerivative ? 'F&O' : 'EQ')}
                          </span>
                        </div>
                        <div className={`mono bold ${pnl >= 0 ? 'text-profit' : 'text-loss'}`}>
                          {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)} ({formatPercent(pnlPct)})
                        </div>
                      </div>
                      <div className="terminal-pos-card-meta">
                        <span className="mono">Qty: <strong>{pos.qty || pos.total_qty}</strong> ({pos.product || 'NRML'})</span>
                        <span className="mono">Avg: ₹{avg.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                        <span className="mono">LTP: ₹{ltp.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                        {onSquareOffPosition && (
                          <button
                            type="button"
                            className="terminal-btn-exit"
                            onClick={() => onSquareOffPosition(pos.symbol, 'SELL', ltp)}
                            title={`Square off ${pos.symbol}`}
                          >
                            Exit
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : tradeExecutionFilter === 'REAL' && holdings.length > 0 ? (
                holdings.slice(0, 10).map((h, hIdx) => {
                  const pnl = h.pnl || h.total_pnl || 0;
                  const avg = h.avgPrice || h.avg_price || 0;
                  const ltp = h.currentPrice || h.current_price || 0;
                  const pnlPct = h.pnlPct || h.pnl_pct || 0;

                  return (
                    <div key={h.symbol + hIdx} className="terminal-pos-card">
                      <div className="terminal-pos-card-row">
                        <div className="terminal-pos-symbol-group">
                          <span className="mono bold" style={{ color: 'var(--text-primary)' }}>{h.symbol}</span>
                          <span className="terminal-pos-tag cnc">HELD</span>
                        </div>
                        <div className={`mono bold ${pnl >= 0 ? 'text-profit' : 'text-loss'}`}>
                          {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)} ({formatPercent(pnlPct)})
                        </div>
                      </div>
                      <div className="terminal-pos-card-meta">
                        <span className="mono">Qty: <strong>{h.qty || h.total_qty}</strong></span>
                        <span className="mono">Avg: ₹{avg.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                        <span className="mono">LTP: ₹{ltp.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <EmptyState
                  compact
                  badge={tradeExecutionFilter === 'PAPER' ? 'PAPER SIMULATION' : 'NO POSITIONS'}
                  title={tradeExecutionFilter === 'PAPER' ? 'No Active Paper Positions' : 'No Open Real Positions'}
                  description={
                    tradeExecutionFilter === 'PAPER'
                      ? 'No simulated positions active.'
                      : 'No open real positions or holdings found.'
                  }
                  primaryAction={{
                    label: 'Route New Trade',
                    icon: <Zap size={12} />,
                    onClick: () => onTabChange('order')
                  }}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
