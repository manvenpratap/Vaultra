import { useState, useEffect } from 'react';
import { 
  fetchAISignals, 
  analyzeSymbolAI, 
  scanAIMarket, 
  approveAISignal, 
  rejectAISignal 
} from '../utils/api';
import { 
  Sparkles, 
  CheckCircle2, 
  XCircle, 
  Search, 
  RefreshCw, 
  ShieldAlert
} from 'lucide-react';
import '../components/AISignalCard.css';

export function AICommand() {
  const [activeSignals, setActiveSignals] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanLoading, setScanLoading] = useState(false);
  const [searchSymbol, setSearchSymbol] = useState('');
  const [searchResult, setSearchResult] = useState<any>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  const [filterTab, setFilterTab] = useState<'active' | 'history'>('active');

  useEffect(() => {
    loadSignals();
  }, []);

  const loadSignals = async () => {
    setLoading(true);
    try {
      const data = await fetchAISignals();
      setActiveSignals(data.active_signals || []);
      setHistory(data.history || []);
    } catch (err) {
      console.error('Failed to load AI signals', err);
    } finally {
      setLoading(false);
    }
  };

  const handleScan = async () => {
    setScanLoading(true);
    setActionNotice(null);
    try {
      const res = await scanAIMarket();
      if (res && res.active_signals) {
        setActiveSignals(res.active_signals);
        setActionNotice({ type: 'success', text: res.message || 'Market scan complete! Fresh signals updated.' });
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message || 'Scan failed.' });
    } finally {
      setScanLoading(false);
    }
  };

  const handleAnalyzeSymbol = async () => {
    if (!searchSymbol.trim()) return;
    setSearchLoading(true);
    setSearchResult(null);
    setActionNotice(null);
    try {
      const res = await analyzeSymbolAI(searchSymbol.trim());
      if (res) {
        setSearchResult(res);
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message || `Failed to analyze ${searchSymbol}` });
    } finally {
      setSearchLoading(false);
    }
  };

  const handleApprove = async (ticketId: string) => {
    setActionNotice(null);
    try {
      const res = await approveAISignal(ticketId);
      if (res && res.status === 'success') {
        setActionNotice({ 
          type: 'success', 
          text: `Signal ${ticketId} approved! Multi-broker order basket dispatched across accounts.` 
        });
        loadSignals();
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message || 'Approval failed' });
    }
  };

  const handleReject = async (ticketId: string) => {
    setActionNotice(null);
    try {
      const res = await rejectAISignal(ticketId);
      if (res && res.status === 'success') {
        setActionNotice({ type: 'success', text: `Signal ${ticketId} rejected and logged.` });
        loadSignals();
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message || 'Rejection failed' });
    }
  };

  return (
    <div className="ai-container">
      {/* Header */}
      <header className="ai-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sparkles color="var(--accent-cyan)" size={26} /> AI Command & Signal Engine
          </h1>
          <span className="ai-header-sub">Gemini 1.5 & Quantitative Technical Model Engine</span>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <div className="ai-status-pill">
            <div className="ai-status-dot"></div> AI ENGINE ACTIVE
          </div>
          <button className="btn-secondary" onClick={handleScan} disabled={scanLoading} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <RefreshCw size={14} className={scanLoading ? 'spin' : ''} /> {scanLoading ? 'Scanning...' : 'Scan Market Now'}
          </button>
        </div>
      </header>

      {/* Action Notification Toast */}
      {actionNotice && (
        <div className="glass-card" style={{ 
          padding: '14px 20px', 
          marginBottom: '24px', 
          background: actionNotice.type === 'success' ? 'rgba(0, 230, 118, 0.1)' : 'rgba(255, 23, 68, 0.1)', 
          border: actionNotice.type === 'success' ? '1px solid rgba(0, 230, 118, 0.3)' : '1px solid rgba(255, 23, 68, 0.3)',
          color: actionNotice.type === 'success' ? '#00e676' : '#ff1744',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          {actionNotice.type === 'success' ? <CheckCircle2 size={18} /> : <ShieldAlert size={18} />}
          <span style={{ fontSize: '13px', fontWeight: 600 }}>{actionNotice.text}</span>
        </div>
      )}

      {/* On-Demand Symbol Analyzer Bar */}
      <div className="symbol-analyzer-bar">
        <Search size={18} color="var(--text-muted)" />
        <input 
          type="text" 
          placeholder="On-demand AI Stock Diagnostics (e.g. INFY, TCS, RELIANCE, TATAMOTORS)..." 
          value={searchSymbol}
          onChange={(e) => setSearchSymbol(e.target.value.toUpperCase())}
          onKeyDown={(e) => e.key === 'Enter' && handleAnalyzeSymbol()}
          className="analyzer-input"
        />
        <button className="btn-primary" onClick={handleAnalyzeSymbol} disabled={searchLoading} style={{ padding: '8px 20px', fontWeight: 700 }}>
          {searchLoading ? 'Analyzing...' : 'Analyze with AI'}
        </button>
      </div>

      {/* Single Symbol Analysis Result Card */}
      {searchResult && (
        <div className="glass-card" style={{ padding: '24px', marginBottom: '32px', border: '1px solid var(--accent-cyan)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
            <div>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1 }}>Instant AI Diagnostic Report</span>
              <h2 style={{ margin: '4px 0 0 0', fontSize: '22px' }}>{searchResult.symbol} ({searchResult.exchange})</h2>
            </div>
            <span className={searchResult.action.includes('BUY') ? 'action-badge-strong-buy' : 'action-badge-sell'}>
              {searchResult.action.replace('_', ' ')} ({searchResult.confidence}% CONFIDENCE)
            </span>
          </div>

          <div className="signal-prices">
            <div>
              <div className="price-block-label">Market Price</div>
              <div className="price-block-val mono">₹{searchResult.cmp?.toFixed(2)}</div>
            </div>
            <div>
              <div className="price-block-label">Target Target</div>
              <div className="price-block-val mono text-success">₹{searchResult.target?.toFixed(2)} (+{searchResult.potential_roi}%)</div>
            </div>
            <div>
              <div className="price-block-label">Stop Loss</div>
              <div className="price-block-val mono text-danger">₹{searchResult.stop_loss?.toFixed(2)}</div>
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', color: 'var(--text-secondary)' }}>AI Technical Analysis Setup</h4>
            <div className="reasoning-list">
              {searchResult.reasoning?.map((r: string, idx: number) => (
                <div key={idx} className="reasoning-item">
                  <span style={{ color: 'var(--accent-amber)' }}>❖</span> {r}
                </div>
              ))}
            </div>
          </div>

          {searchResult.status === 'PENDING' && (
            <div className="signal-actions">
              <button className="btn-approve" onClick={() => handleApprove(searchResult.ticket_id)}>
                <CheckCircle2 size={16} /> Approve & Dispatch Order Basket
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: '24px', gap: '8px' }}>
        <button
          onClick={() => setFilterTab('active')}
          style={{
            padding: '12px 20px',
            background: 'transparent',
            border: 'none',
            borderBottom: filterTab === 'active' ? '2px solid var(--accent-cyan)' : '2px solid transparent',
            color: filterTab === 'active' ? 'var(--accent-cyan)' : 'var(--text-secondary)',
            cursor: 'pointer',
            fontWeight: filterTab === 'active' ? 700 : 400,
            fontSize: '14px'
          }}
        >
          Active AI Trade Signals ({activeSignals.length})
        </button>
        <button
          onClick={() => setFilterTab('history')}
          style={{
            padding: '12px 20px',
            background: 'transparent',
            border: 'none',
            borderBottom: filterTab === 'history' ? '2px solid var(--accent-cyan)' : '2px solid transparent',
            color: filterTab === 'history' ? 'var(--accent-cyan)' : 'var(--text-secondary)',
            cursor: 'pointer',
            fontWeight: filterTab === 'history' ? 700 : 400,
            fontSize: '14px'
          }}
        >
          Decision Audit History ({history.length})
        </button>
      </div>

      {/* Active Signals Grid */}
      {filterTab === 'active' && (
        <div>
          {loading && <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>Scanning AI Signal Engine...</div>}

          {!loading && activeSignals.length > 0 ? (
            <div className="signal-cards-grid">
              {activeSignals.map((sig: any) => (
                <div key={sig.ticket_id} className="signal-card">
                  <div>
                    <div className="signal-header">
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>{sig.ticket_id}</div>
                        <h3 style={{ margin: '4px 0 0 0', fontSize: '20px' }}>{sig.symbol}</h3>
                      </div>
                      <span className={
                        sig.action === 'STRONG_BUY' ? 'action-badge-strong-buy' :
                        sig.action === 'BUY' ? 'action-badge-buy' : 'action-badge-sell'
                      }>
                        {sig.action.replace('_', ' ')}
                      </span>
                    </div>

                    <div style={{ marginBottom: '16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)' }}>
                        <span>Confidence Score</span>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{sig.confidence}%</span>
                      </div>
                      <div className="confidence-bar-bg">
                        <div className="confidence-bar-fill" style={{ width: `${sig.confidence}%` }}></div>
                      </div>
                    </div>

                    <div className="signal-prices">
                      <div>
                        <div className="price-block-label">Market Price</div>
                        <div className="price-block-val mono">₹{sig.cmp?.toFixed(2)}</div>
                      </div>
                      <div>
                        <div className="price-block-label">Target</div>
                        <div className="price-block-val mono text-success">₹{sig.target?.toFixed(2)}</div>
                      </div>
                      <div>
                        <div className="price-block-label">Stop Loss</div>
                        <div className="price-block-val mono text-danger">₹{sig.stop_loss?.toFixed(2)}</div>
                      </div>
                    </div>

                    <div className="reasoning-list">
                      {sig.reasoning?.map((r: string, idx: number) => (
                        <div key={idx} className="reasoning-item">
                          <span style={{ color: 'var(--accent-amber)' }}>❖</span> {r}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="signal-actions">
                    <button className="btn-approve" onClick={() => handleApprove(sig.ticket_id)}>
                      <CheckCircle2 size={16} /> Approve & Dispatch
                    </button>
                    <button className="btn-reject" onClick={() => handleReject(sig.ticket_id)}>
                      <XCircle size={16} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            !loading && (
              <div className="glass-card" style={{ padding: '60px', textAlign: 'center' }}>
                <Sparkles size={36} color="var(--accent-amber)" style={{ marginBottom: 12 }} />
                <h3 style={{ margin: 0, color: 'var(--text-primary)' }}>No Active AI Signals Triggered</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 6 }}>
                  Click <strong>Scan Market Now</strong> or search any symbol in the diagnostic bar above to run a fresh AI quantitative scan.
                </p>
              </div>
            )
          )}
        </div>
      )}

      {/* Decision History Audit Log Table */}
      {filterTab === 'history' && (
        <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  <th style={{ padding: '14px 16px' }}>Ticket ID</th>
                  <th style={{ padding: '14px 16px' }}>Symbol</th>
                  <th style={{ padding: '14px 16px' }}>Signal Action</th>
                  <th style={{ padding: '14px 16px' }}>Confidence</th>
                  <th style={{ padding: '14px 16px' }}>Price</th>
                  <th style={{ padding: '14px 16px' }}>Target / SL</th>
                  <th style={{ padding: '14px 16px' }}>User Decision</th>
                  <th style={{ padding: '14px 16px' }}>Decision Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {history.length > 0 ? (
                  history.map((h: any, i: number) => (
                    <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <td style={{ padding: '14px 16px', fontSize: '11px', color: 'var(--text-muted)' }} className="mono">{h.ticket_id}</td>
                      <td style={{ padding: '14px 16px' }}><strong>{h.symbol}</strong></td>
                      <td style={{ padding: '14px 16px' }}>
                        <span className={h.action.includes('BUY') ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                          {h.action}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px' }} className="mono">{h.confidence}%</td>
                      <td style={{ padding: '14px 16px' }} className="mono">₹{h.cmp?.toFixed(2)}</td>
                      <td style={{ padding: '14px 16px', fontSize: '12px' }} className="mono">₹{h.target} / ₹{h.stop_loss}</td>
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{ 
                          padding: '2px 10px', 
                          borderRadius: '4px', 
                          fontSize: '11px', 
                          fontWeight: 800,
                          background: h.status === 'APPROVED' ? 'rgba(0, 230, 118, 0.15)' : 'rgba(255, 23, 68, 0.15)',
                          color: h.status === 'APPROVED' ? '#00e676' : '#ff1744'
                        }}>
                          {h.status}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', fontSize: '12px' }}>{h.actioned_at || h.timestamp}</td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={8} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>No decision history logged yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
