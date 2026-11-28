import { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Wallet, Percent, ShieldCheck,
  TrendingUp, TrendingDown, BarChart3, PieChart, Calendar, Activity,
  AlertTriangle, DollarSign, Clock, Layers,
  ChevronRight, Info
} from 'lucide-react';
import {
  fetchHoldings, fetchMFHoldings, fetchSips, fetchOpenOrders,
  fetchPositions, fetchPortfolioRiskScore, fetchDeepRiskProfile
} from '../../utils/api';
import { formatCurrency, formatPercent, getPnlClass, getMonthlySipEquivalent, getFrequencySuffix, resolveSipFundDisplay } from '../../utils/formatters';
import { PortfolioSummary, Holding, MFHolding, SIPItem, OpenOrder, Position, Account, MarginInfo } from '../../types';
import { BrokerLogo } from '../accounts/BrokerLogo';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';

export type DrawerType =
  | 'asset_value'
  | 'pnl'
  | 'return_pct'
  | 'active_vaults'
  | 'pnl_chart'
  | 'risk_gauge'
  | 'account_detail';

interface DashboardDetailDrawerProps {
  type: DrawerType | null;
  onClose: () => void;
  summary: PortfolioSummary | null;
  analyzerData: any;
  accounts?: Account[];
  margins?: Record<string, MarginInfo>;
  selectedAccount?: Account | null;
}

// ─── Mini bar component ────────────────────────────────────────────────────

function MiniBar({ pct, color = 'var(--accent-amber)' }: { pct: number; color?: string }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: 4, height: 6, overflow: 'hidden', flex: 1 }}>
      <div style={{ width: '100%', height: '100%', background: color, borderRadius: 4, transform: `scaleX(${Math.min(Math.abs(pct) / 100, 1)})`, transformOrigin: 'left', transition: 'transform 0.6s ease' }} />

    </div>
  );
}

// ─── Row item ─────────────────────────────────────────────────────────────

function StatRow({ label, value, sub, valueClass = '' }: { label: string; value: string; sub?: string; valueClass?: string }) {
  return (
    <div className="stat-row-animate" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
      <div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>{label}</div>
        {sub && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{sub}</div>}
      </div>
      <div className={`mono ${valueClass}`} style={{ fontSize: 14, fontWeight: 700 }}>{value}</div>
    </div>
  );
}

// ─── Section header ───────────────────────────────────────────────────────

function SectionHeader({ icon, title, color = 'var(--accent-amber)' }: { icon: React.ReactNode; title: string; color?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, marginTop: 20 }}>
      <div style={{ color, display: 'flex' }}>{icon}</div>
      <span style={{ fontSize: 11, fontWeight: 700, color, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{title}</span>
    </div>
  );
}

// ─── Drawer panels ────────────────────────────────────────────────────────

function AssetValuePanel({ summary }: { summary: PortfolioSummary | null }) {
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [mf, setMf] = useState<MFHolding[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchHoldings(), fetchMFHoldings()])
      .then(([h, m]) => { setHoldings(h); setMf(m); })
      .finally(() => setLoading(false));
  }, []);

  const stockValue = summary?.totalStockValue || summary?.total_stock_value || 0;
  const mfValue    = summary?.totalMfValue    || summary?.total_mf_value    || 0;
  const cash       = summary?.totalCash       || summary?.total_cash        || 0;
  const total      = summary?.totalValue      || 0;
  const stockPct   = total > 0 ? (stockValue / total) * 100 : 0;
  const mfPct      = total > 0 ? (mfValue    / total) * 100 : 0;
  const cashPct    = total > 0 ? (cash       / total) * 100 : 0;

  const topHoldings = [...holdings].sort((a, b) => {
    const av = (a.qty || 0) * (a.currentPrice || a.current_price || 0);
    const bv = (b.qty || 0) * (b.currentPrice || b.current_price || 0);
    return bv - av;
  }).slice(0, 8);

  return (
    <div>
      <div style={{ background: 'linear-gradient(135deg, rgba(255,159,28,0.12), rgba(255,159,28,0.04))', border: '1px solid rgba(255,159,28,0.2)', borderRadius: 16, padding: '20px 24px', marginBottom: 20 }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, fontWeight: 600 }}>TOTAL CONSOLIDATED ASSET VALUE</div>
        <div className="mono" style={{ fontSize: 36, fontWeight: 800, color: 'var(--accent-amber)' }}>{formatCurrency(total)}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>Across all linked family accounts</div>
      </div>

      <SectionHeader icon={<PieChart size={14} />} title="Asset Class Breakdown" color="var(--accent-amber)" />
      {[
        { label: 'Direct Equities', value: stockValue, pct: stockPct, color: 'var(--accent-amber)' },
        { label: 'Mutual Funds', value: mfValue, pct: mfPct, color: 'var(--accent-violet)' },
        { label: 'Cash & Liquid', value: cash, pct: cashPct, color: 'var(--accent-cyan)' },
      ].map(row => (
        <div key={row.label} style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
            <span style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
            <span className="mono" style={{ color: row.color, fontWeight: 700 }}>
              {formatCurrency(row.value)} <span style={{ color: 'var(--text-muted)' }}>({row.pct.toFixed(1)}%)</span>
            </span>
          </div>
          <MiniBar pct={row.pct} color={row.color} />
        </div>
      ))}

      <SectionHeader icon={<BarChart3 size={14} />} title="Top Holdings by Value" color="var(--accent-amber)" />
      {loading ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center', padding: 20 }}>Loading holdings…</div>
      ) : topHoldings.length === 0 ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center', padding: 20 }}>No equity holdings found.</div>
      ) : (
        topHoldings.map(h => {
          const val = (h.qty || 0) * (h.currentPrice || h.current_price || 0);
          const pct = total > 0 ? (val / total) * 100 : 0;
          const pnl = h.pnl || 0;
          return (
            <div key={`${h.symbol}-${h.accountId}`} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{h.symbol}</span>
                <div style={{ display: 'flex', gap: 12 }}>
                  <span className={`mono ${getPnlClass(pnl)}`} style={{ fontSize: 11 }}>{pnl >= 0 ? '+' : ''}{formatCurrency(pnl)}</span>
                  <span className="mono" style={{ color: 'var(--text-secondary)' }}>{formatCurrency(val)}</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <MiniBar pct={pct} color="var(--accent-amber)" />
                <span style={{ fontSize: 10, color: 'var(--text-muted)', minWidth: 32 }}>{pct.toFixed(1)}%</span>
              </div>
            </div>
          );
        })
      )}

      <SectionHeader icon={<Layers size={14} />} title="Mutual Fund Holdings" color="var(--accent-violet)" />
      {mf.length === 0 ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center', padding: 12 }}>No MF holdings found.</div>
      ) : (
        mf.slice(0, 6).map(m => {
          const val = m.current_value || m.currentValue || 0;
          const pct = total > 0 ? (val / total) * 100 : 0;
          const pnl = m.pnl || 0;
          return (
            <div key={`${m.fund_name}-${m.account_id}`} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span style={{ color: 'var(--text-primary)', fontWeight: 600, maxWidth: '55%', lineHeight: 1.3 }}>{m.fund_name || m.fundName}</span>
                <div style={{ display: 'flex', gap: 12 }}>
                  <span className={`mono ${getPnlClass(pnl)}`} style={{ fontSize: 11 }}>{pnl >= 0 ? '+' : ''}{formatCurrency(pnl)}</span>
                  <span className="mono" style={{ color: 'var(--text-secondary)' }}>{formatCurrency(val)}</span>
                </div>
              </div>
              <MiniBar pct={pct} color="var(--accent-violet)" />
            </div>
          );
        })
      )}
    </div>
  );
}

function PnLPanel({ summary }: { summary: PortfolioSummary | null }) {
  const totalPnl     = summary?.totalPnl     || summary?.total_pnl     || 0;
  const stockPnl     = summary?.totalStockPnl || summary?.total_stock_pnl || 0;
  const mfPnl        = summary?.totalMfPnl   || summary?.total_mf_pnl   || 0;
  const stockInvested = summary?.totalStockInvested || summary?.total_stock_invested || 0;
  const mfInvested   = summary?.totalMfInvested || summary?.total_mf_invested || 0;
  const totalInvested = (summary?.totalInvested || summary?.total_invested || 0) || (stockInvested + mfInvested) || 1;

  const stockPnlPct  = stockInvested > 0 ? (stockPnl / stockInvested) * 100 : 0;
  const mfPnlPct     = mfInvested   > 0 ? (mfPnl   / mfInvested)   * 100 : 0;

  return (
    <div>
      <div style={{ background: `linear-gradient(135deg, rgba(${totalPnl >= 0 ? '0,245,212' : '255,42,109'},0.12), rgba(${totalPnl >= 0 ? '0,245,212' : '255,42,109'},0.04))`, border: `1px solid rgba(${totalPnl >= 0 ? '0,245,212' : '255,42,109'},0.2)`, borderRadius: 16, padding: '20px 24px', marginBottom: 20 }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, fontWeight: 600 }}>NET UNREALIZED P&L</div>
        <div className={`mono ${getPnlClass(totalPnl)}`} style={{ fontSize: 36, fontWeight: 800 }}>{totalPnl >= 0 ? '+' : ''}{formatCurrency(totalPnl)}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>On invested capital of {formatCurrency(totalInvested)}</div>
      </div>

      <SectionHeader icon={<BarChart3 size={14} />} title="P&L by Asset Class" color={totalPnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)'} />
      <StatRow label="Direct Equities P&L" value={`${stockPnl >= 0 ? '+' : ''}${formatCurrency(stockPnl)}`} sub={`Return: ${formatPercent(stockPnlPct)}`} valueClass={getPnlClass(stockPnl)} />
      <StatRow label="Mutual Funds P&L" value={`${mfPnl >= 0 ? '+' : ''}${formatCurrency(mfPnl)}`} sub={`Return: ${formatPercent(mfPnlPct)}`} valueClass={getPnlClass(mfPnl)} />

      <SectionHeader icon={<TrendingUp size={14} />} title="Capital Summary" color="var(--accent-amber)" />
      <StatRow label="Total Invested" value={formatCurrency(totalInvested)} />
      <StatRow label="Current Market Value" value={formatCurrency(summary?.totalValue || 0)} />
      <StatRow label="Equities Invested" value={formatCurrency(stockInvested)} />
      <StatRow label="MF Invested" value={formatCurrency(mfInvested)} />

      <div style={{ marginTop: 20, padding: '12px 16px', background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Info size={13} color="var(--text-muted)" />
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>WHAT THIS SHOWS</span>
        </div>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6, margin: 0 }}>
          This reflects <strong style={{ color: 'var(--text-secondary)' }}>unrealized P&L</strong>: the paper gain/loss on your current open positions and holdings. Realized P&L from booked trades is available in Reports → Tradebook.
        </p>
      </div>
    </div>
  );
}

function ReturnPctPanel({ summary, analyzerData }: { summary: PortfolioSummary | null; analyzerData: any }) {
  const totalPnl      = summary?.totalPnl     || 0;
  const totalInvested = summary?.totalInvested || (summary?.totalValue ? summary.totalValue - totalPnl : 1) || 1;
  const returnPct     = summary?.totalPnlPct   || (totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0);
  const stockPnlPct   = summary?.totalStockPnlPct || summary?.total_stock_pnl_pct || 0;
  const mfPnlPct      = summary?.totalMfPnlPct    || (summary as any)?.total_mf_pnl_pct || 0;

  const analyzer = analyzerData;

  return (
    <div>
      <div style={{ background: 'linear-gradient(135deg, rgba(157,78,221,0.12), rgba(157,78,221,0.04))', border: '1px solid rgba(157,78,221,0.2)', borderRadius: 16, padding: '20px 24px', marginBottom: 20 }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, fontWeight: 600 }}>AGGREGATED PORTFOLIO RETURN</div>
        <div className={`mono ${getPnlClass(returnPct)}`} style={{ fontSize: 36, fontWeight: 800 }}>{formatPercent(returnPct)}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>Absolute return on total invested capital</div>
      </div>

      <SectionHeader icon={<Percent size={14} />} title="Return by Asset Class" color="var(--accent-violet)" />
      {[
        { label: 'Equities Return',  value: stockPnlPct, color: stockPnlPct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' },
        { label: 'MF Return',        value: mfPnlPct,    color: mfPnlPct    >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' },
        { label: 'Blended Return',   value: returnPct,   color: returnPct   >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' },
      ].map(r => (
        <div key={r.label} style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
            <span style={{ color: 'var(--text-secondary)' }}>{r.label}</span>
            <span className="mono" style={{ color: r.color, fontWeight: 700 }}>{formatPercent(r.value)}</span>
          </div>
          <MiniBar pct={Math.abs(r.value)} color={r.color} />
        </div>
      ))}

      {analyzer && (
        <>
          <SectionHeader icon={<Activity size={14} />} title="Analyzer Metrics" color="var(--accent-violet)" />
          {analyzer.yield_by_asset_class && Object.entries(analyzer.yield_by_asset_class).map(([k, v]: [string, any]) => (
            <StatRow key={k} label={k} value={formatPercent(v)} valueClass={getPnlClass(v)} />
          ))}
          {analyzer.top_holdings && (
            <>
              <SectionHeader icon={<BarChart3 size={14} />} title="Top Contributors" color="var(--accent-amber)" />
              {analyzer.top_holdings.slice(0, 5).map((h: any) => (
                <StatRow key={h.symbol} label={h.symbol} value={formatPercent(h.return_pct)} sub={formatCurrency(h.value)} valueClass={getPnlClass(h.return_pct)} />
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}

function ActiveVaultsPanel({ accounts, margins }: { accounts: Account[]; margins: Record<string, MarginInfo> }) {
  const connected = accounts.filter(a => a.status === 'connected');
  const totalCash = Object.values(margins).reduce((s, m) => s + (m?.availableCash || 0), 0);
  const totalUsed = Object.values(margins).reduce((s, m) => s + (m?.usedMargin    || 0), 0);

  return (
    <div>
      <div style={{ background: 'linear-gradient(135deg, rgba(1,244,255,0.12), rgba(1,244,255,0.04))', border: '1px solid rgba(1,244,255,0.2)', borderRadius: 16, padding: '20px 24px', marginBottom: 20 }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, fontWeight: 600 }}>ACTIVE FAMILY VAULTS</div>
        <div className="mono" style={{ fontSize: 36, fontWeight: 800, color: 'var(--accent-cyan)' }}>
          {connected.length} <span style={{ fontSize: 18, color: 'var(--text-muted)' }}>/ {accounts.length}</span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>Authenticated broker sessions</div>
      </div>

      <SectionHeader icon={<DollarSign size={14} />} title="Consolidated Margins" color="var(--accent-cyan)" />
      <StatRow label="Total Available Cash" value={formatCurrency(totalCash)} />
      <StatRow label="Total Used Margin"    value={formatCurrency(totalUsed)} />

      <SectionHeader icon={<ShieldCheck size={14} />} title="Account Status" color="var(--accent-cyan)" />
      {accounts.map(acc => {
        const m = margins[acc.id] || margins[acc.userId];
        const isConnected = acc.status === 'connected';
        return (
          <div key={acc.id} style={{ background: 'rgba(255,255,255,0.03)', border: `1px solid ${isConnected ? 'rgba(0,245,212,0.15)' : 'rgba(255,42,109,0.15)'}`, borderRadius: 12, padding: '14px 16px', marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{acc.label}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                  <BrokerLogo broker={acc.broker} size="xs" />
                  <span className="mono">{acc.userId}</span>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: isConnected ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: isConnected ? 'var(--profit-green)' : 'var(--loss-red)' }} />
                {acc.status}
              </div>
            </div>
            {m && (
              <div style={{ display: 'flex', gap: 16, fontSize: 11 }}>
                <div><span style={{ color: 'var(--text-muted)' }}>Cash: </span><span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>{formatCurrency(m.availableCash)}</span></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Used: </span><span className="mono" style={{ fontWeight: 700 }}>{formatCurrency(m.usedMargin)}</span></div>
                {m.totalCollateral > 0 && <div><span style={{ color: 'var(--text-muted)' }}>Collateral: </span><span className="mono" style={{ fontWeight: 700 }}>{formatCurrency(m.totalCollateral)}</span></div>}
              </div>
            )}
            <div style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                <span>Weight:</span>
                <MiniBar pct={acc.allocationWeight * 100} color="var(--accent-cyan)" />
                <span className="mono">{(acc.allocationWeight * 100).toFixed(0)}%</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PnLChartPanel({ summary }: { summary: PortfolioSummary | null }) {
  const { tradeExecutionFilter } = usePortfolioScope();
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchHoldings(), fetchPositions(undefined, tradeExecutionFilter)])
      .then(([h, p]) => { setHoldings(h); setPositions(p); })
      .finally(() => setLoading(false));
  }, [tradeExecutionFilter]);

  const totalPnl     = summary?.totalPnl     || 0;
  const totalInvested = summary?.totalInvested || 1;
  const totalValue   = summary?.totalValue    || 0;
  const returnPct    = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;

  const topGainers = [...holdings].filter(h => h.pnl > 0).sort((a, b) => b.pnl - a.pnl).slice(0, 5);
  const topLosers  = [...holdings].filter(h => h.pnl < 0).sort((a, b) => a.pnl - b.pnl).slice(0, 5);
  const openPositions = positions.slice(0, 5);

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Invested', value: formatCurrency(totalInvested), color: 'var(--text-secondary)' },
          { label: 'Current Value', value: formatCurrency(totalValue), color: 'var(--accent-amber)' },
          { label: 'Net P&L', value: (totalPnl >= 0 ? '+' : '') + formatCurrency(totalPnl), color: getPnlClass(totalPnl) === 'profit' ? 'var(--profit-green)' : 'var(--loss-red)' },
          { label: 'Return %', value: formatPercent(returnPct), color: getPnlClass(returnPct) === 'profit' ? 'var(--profit-green)' : 'var(--loss-red)' },
        ].map(card => (
          <div key={card.label} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 12, padding: '14px 16px', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 6 }}>{card.label}</div>
            <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: card.color }}>{card.value}</div>
          </div>
        ))}
      </div>

      <SectionHeader icon={<TrendingUp size={14} />} title="Top Gainers" color="var(--profit-green)" />
      {loading ? <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: 12 }}>Loading…</div>
        : topGainers.length === 0 ? <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: 12 }}>No gainers today.</div>
        : topGainers.map(h => (
          <div key={h.symbol} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: 12 }}>
            <div>
              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{h.symbol}</span>
              <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>×{h.qty}</span>
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <span className="mono" style={{ color: 'var(--profit-green)', fontWeight: 700 }}>+{formatCurrency(h.pnl)}</span>
              <span className="mono" style={{ color: 'var(--profit-green)' }}>{formatPercent(h.pnlPct || h.pnl_pct || 0)}</span>
            </div>
          </div>
        ))
      }

      <SectionHeader icon={<TrendingDown size={14} />} title="Top Losers" color="var(--loss-red)" />
      {topLosers.length === 0 ? <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: 12 }}>No losers today.</div>
        : topLosers.map(h => (
          <div key={h.symbol} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: 12 }}>
            <div>
              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{h.symbol}</span>
              <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>×{h.qty}</span>
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <span className="mono" style={{ color: 'var(--loss-red)', fontWeight: 700 }}>{formatCurrency(h.pnl)}</span>
              <span className="mono" style={{ color: 'var(--loss-red)' }}>{formatPercent(h.pnlPct || h.pnl_pct || 0)}</span>
            </div>
          </div>
        ))
      }

      {openPositions.length > 0 && (
        <>
          <SectionHeader icon={<Activity size={14} />} title="Open Intraday Positions" color="var(--accent-amber)" />
          {openPositions.map(p => (
            <div key={p.symbol} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: 12 }}>
              <div>
                <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{p.symbol}</span>
                <span style={{ marginLeft: 8, fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'rgba(255,255,255,0.07)', color: 'var(--text-muted)' }}>{p.product}</span>
              </div>
              <span className={`mono ${getPnlClass(p.pnl)}`} style={{ fontWeight: 700 }}>{p.pnl >= 0 ? '+' : ''}{formatCurrency(p.pnl)}</span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function RiskGaugePanel({ analyzerData: _analyzerData }: { analyzerData: any }) {
  const [riskData, setRiskData] = useState<any>(null);
  const [deepRisk, setDeepRisk] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([
      fetchPortfolioRiskScore(),
      fetchDeepRiskProfile(),
    ]).then(([rRes, dRes]) => {
      if (rRes.status === 'fulfilled') setRiskData(rRes.value);
      if (dRes.status === 'fulfilled') setDeepRisk(dRes.value);
    }).finally(() => setLoading(false));
  }, []);

  const riskScore = Number(riskData?.risk_score ?? riskData?.score ?? 0);
  const riskLabel = riskData?.risk_level
    ? `${String(riskData.risk_level).toUpperCase()} (${riskScore <= 30 ? 'LOW RISK' : riskScore <= 60 ? 'MODERATE' : riskScore <= 80 ? 'HIGH RISK' : 'CRITICAL'})`
    : (riskScore <= 30 ? 'LOW RISK' : riskScore <= 60 ? 'MODERATE' : riskScore <= 80 ? 'HIGH RISK' : 'CRITICAL');
  const riskColor = riskScore <= 30 ? 'var(--profit-green)' : riskScore <= 60 ? 'var(--accent-amber)' : riskScore <= 80 ? '#ff9d1c' : 'var(--loss-red)';

  const subScoresObj: Record<string, number> = riskData?.sub_scores || riskData?.factors || {};
  const deepSubScores: any[] = Array.isArray(deepRisk?.sub_scores) ? deepRisk.sub_scores : [];
  const deepAlerts: any[] = Array.isArray(deepRisk?.alerts) ? deepRisk.alerts : [];

  return (
    <div>
      <div style={{ background: `linear-gradient(135deg, rgba(${riskScore > 60 ? '255,42,109' : '0,245,212'},0.12), transparent)`, border: `1px solid rgba(${riskScore > 60 ? '255,42,109' : '0,245,212'},0.2)`, borderRadius: 16, padding: '20px 24px', marginBottom: 20 }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, fontWeight: 600 }}>PORTFOLIO RISK SCORE (0 – 100)</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <div className="mono" style={{ fontSize: 40, fontWeight: 800, color: riskColor }}>{riskScore.toFixed(0)}</div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>/ 100</span>
        </div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: riskColor, marginTop: 4 }}>{riskLabel}</div>
        <div style={{ marginTop: 10, background: 'rgba(255,255,255,0.07)', borderRadius: 6, height: 8, overflow: 'hidden' }}>
          <div style={{ width: '100%', height: '100%', background: `linear-gradient(90deg, var(--profit-green), ${riskColor})`, borderRadius: 6, transform: `scaleX(${Math.min(riskScore / 100, 1)})`, transformOrigin: 'left', transition: 'transform 1s ease' }} />
        </div>
      </div>

      {loading ? (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>Computing live risk breakdown…</div>
      ) : (
        <>
          <SectionHeader icon={<BarChart3 size={14} />} title="Score Breakdown (4 × 25 pts)" color={riskColor} />
          {Object.keys(subScoresObj).length > 0 ? (
            Object.entries(subScoresObj).map(([k, rawVal]) => {
              const v = Number(rawVal || 0);
              const pctOfCap = Math.min(100, (v / 25) * 100);
              const barColor = pctOfCap > 65 ? 'var(--loss-red)' : pctOfCap > 35 ? 'var(--accent-amber)' : 'var(--profit-green)';
              return (
                <div key={k} style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                    <span style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>{k.replace(/_/g, ' ')}</span>
                    <span className="mono" style={{ color: barColor, fontWeight: 700 }}>
                      {v.toFixed(1)} / 25
                    </span>
                  </div>
                  <MiniBar pct={pctOfCap} color={barColor} />
                </div>
              );
            })
          ) : (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 0 12px' }}>Sub-score breakdown unavailable.</div>
          )}

          <SectionHeader icon={<ShieldCheck size={14} />} title="Concentration & Exposure" color="var(--accent-cyan)" />
          <StatRow label="Top Sector Weight" value={`${Number(riskData?.top_sector_pct ?? 0).toFixed(1)}%`} />
          <StatRow label="Max Single-Stock Weight" value={`${Number(riskData?.max_stock_pct ?? 0).toFixed(1)}%`} />
          <StatRow label="Direct Equity Share" value={`${Number(riskData?.equity_ratio_pct ?? 0).toFixed(1)}%`} />
          <StatRow
            label="Diversification Breadth"
            value={`${riskData?.stock_count ?? 0} Stocks · ${riskData?.mf_count ?? 0} MFs`}
            sub={`${riskData?.positions_count ?? 0} open F&O`}
          />
          {deepRisk?.hhi_score !== undefined && (
            <StatRow label="Herfindahl Index (HHI)" value={String(deepRisk.hhi_score)} sub={deepRisk.hhi_label || ''} />
          )}

          {deepSubScores.length > 0 && (
            <>
              <SectionHeader icon={<Layers size={14} />} title="8-Factor Institutional Sub-scores" color="var(--accent-violet)" />
              {deepSubScores.slice(0, 6).map((s: any) => (
                <div key={s.id || s.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: 12 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{s.name}</span>
                  <span className="mono" style={{ fontWeight: 700, color: s.color || 'var(--accent-cyan)' }}>
                    {s.score}/{s.max}
                  </span>
                </div>
              ))}
            </>
          )}

          <SectionHeader icon={<AlertTriangle size={14} />} title="Active Risk Alerts" color="var(--accent-amber)" />
          {deepAlerts.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--profit-green)', padding: '8px 12px', background: 'rgba(16,185,129,0.08)', borderRadius: 8 }}>
              No active concentration, drawdown, or leverage breaches detected.
            </div>
          ) : (
            deepAlerts.slice(0, 4).map((a: any, idx: number) => (
              <div key={a.id || idx} style={{ padding: '8px 12px', background: 'rgba(255,159,28,0.06)', borderRadius: 8, marginBottom: 6, fontSize: 12 }}>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{a.title}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{a.message}</div>
              </div>
            ))
          )}
        </>
      )}
    </div>
  );
}

function AccountDetailPanel({ account, margin }: { account: Account; margin?: MarginInfo }) {
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [mf, setMf] = useState<MFHolding[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const { tradeExecutionFilter } = usePortfolioScope();
  const [sips, setSips] = useState<SIPItem[]>([]);
  const [orders, setOrders] = useState<OpenOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!account) return;
    const id = account.id;
    Promise.all([
      fetchHoldings(id),
      fetchMFHoldings(id),
      fetchPositions(id, tradeExecutionFilter),
      fetchSips(id),
      fetchOpenOrders(id, tradeExecutionFilter),
    ]).then(([h, m, p, s, o]) => {
      setHoldings(h); setMf(m); setPositions(p); setSips(s); setOrders(o);
    }).finally(() => setLoading(false));
  }, [account, tradeExecutionFilter]);

  if (!account) return null;

  const stockPnl = holdings.reduce((s, h) => s + (h.pnl || 0), 0);
  const mfPnl    = mf.reduce((s, m) => s + (m.pnl || 0), 0);
  const totalPnl = stockPnl + mfPnl;
  const stockValue = holdings.reduce((s, h) => s + (h.qty || 0) * (h.currentPrice || h.current_price || 0), 0);
  const mfValue    = mf.reduce((s, m) => s + (m.current_value || m.currentValue || 0), 0);
  const totalValue = stockValue + mfValue;

  const activeSips = sips.filter(s => s.status === 'ACTIVE');
  const openOrd    = orders.filter(o => ['OPEN', 'PENDING'].includes(o.status?.toUpperCase()));

  const isZerodha  = account.broker.toUpperCase() === 'ZERODHA';
  const accentColor = isZerodha ? 'var(--accent-cyan)' : 'var(--accent-violet)';

  return (
    <div>
      {/* Account hero */}
      <div style={{ background: `linear-gradient(135deg, rgba(${isZerodha ? '1,244,255' : '157,78,221'},0.12), rgba(${isZerodha ? '1,244,255' : '157,78,221'},0.04))`, border: `1px solid rgba(${isZerodha ? '1,244,255' : '157,78,221'},0.2)`, borderRadius: 16, padding: '20px 24px', marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>{account.label}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', marginTop: 4 }}>
              <BrokerLogo broker={account.broker} size="xs" />
              <span className="mono">{account.userId}</span>
            </div>
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, color: account.status === 'connected' ? 'var(--profit-green)' : 'var(--loss-red)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: account.status === 'connected' ? 'var(--profit-green)' : 'var(--loss-red)' }} />
            {account.status.toUpperCase()}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 24, marginTop: 16, fontSize: 12 }}>
          <div><span style={{ color: 'var(--text-muted)' }}>Portfolio Value </span><span className="mono" style={{ color: accentColor, fontWeight: 700 }}>{formatCurrency(totalValue)}</span></div>
          <div><span style={{ color: 'var(--text-muted)' }}>Net P&L </span><span className={`mono ${getPnlClass(totalPnl)}`} style={{ fontWeight: 700 }}>{totalPnl >= 0 ? '+' : ''}{formatCurrency(totalPnl)}</span></div>
        </div>
      </div>

      <SectionHeader icon={<DollarSign size={14} />} title="Margin & Cash" color={accentColor} />
      <StatRow label="Available Cash"   value={formatCurrency(margin?.availableCash)}  />
      <StatRow label="Used Margin"      value={formatCurrency(margin?.usedMargin)}      />
      <StatRow label="Total Collateral" value={formatCurrency(margin?.totalCollateral)} />

      <SectionHeader icon={<BarChart3 size={14} />} title="Holdings Summary" color={accentColor} />
      <StatRow label="Equity Holdings"       value={`${holdings.length} stocks`}         sub={formatCurrency(stockValue)} />
      <StatRow label="Mutual Fund Holdings"  value={`${mf.length} funds`}                sub={formatCurrency(mfValue)} />
      <StatRow label="Equities P&L"         value={(stockPnl >= 0 ? '+' : '') + formatCurrency(stockPnl)} valueClass={getPnlClass(stockPnl)} />
      <StatRow label="MF P&L"              value={(mfPnl   >= 0 ? '+' : '') + formatCurrency(mfPnl)}   valueClass={getPnlClass(mfPnl)} />

      {loading ? (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>Loading account data…</div>
      ) : (
        <>
          {holdings.length > 0 && (
            <>
              <SectionHeader icon={<Layers size={14} />} title="Top Holdings" color={accentColor} />
              {holdings.sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl)).slice(0, 6).map(h => (
                <div key={h.symbol} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: 12 }}>
                  <div><span style={{ fontWeight: 700 }}>{h.symbol}</span><span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>×{h.qty}</span></div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <span className={`mono ${getPnlClass(h.pnl)}`}>{h.pnl >= 0 ? '+' : ''}{formatCurrency(h.pnl)}</span>
                    <span className="mono" style={{ color: 'var(--text-muted)' }}>{formatPercent(h.pnlPct || h.pnl_pct || 0)}</span>
                  </div>
                </div>
              ))}
            </>
          )}

          {activeSips.length > 0 && (
            <>
              <SectionHeader icon={<Calendar size={14} />} title="Active SIPs" color="var(--accent-violet)" />
              {activeSips.map(s => {
                const fundDisplay = resolveSipFundDisplay(s, mf);
                return (
                  <div key={s.sip_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: 12 }}>
                    <div style={{ flex: 1, paddingRight: 12 }}>
                      <span style={{ fontWeight: 600 }}>{fundDisplay.displayName}</span>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>
                        {fundDisplay.showSymbolTag && (
                          <span className="mono" style={{ color: 'var(--accent-amber)', marginRight: 6 }}>{fundDisplay.displaySymbol}</span>
                        )}
                        {s.frequency}
                        {(s.frequency || '').toUpperCase() === 'WEEKLY' && (
                          <span style={{ marginLeft: 4, color: 'var(--accent-amber)' }}>
                            (~{formatCurrency(getMonthlySipEquivalent(s.installment_amount || s.installmentAmount, s.frequency))}/mo)
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="mono" style={{ color: 'var(--accent-violet)', fontWeight: 700 }}>
                      {formatCurrency(s.installment_amount || s.installmentAmount)}{getFrequencySuffix(s.frequency)}
                    </span>
                  </div>
                );
              })}
            </>
          )}

          {openOrd.length > 0 && (
            <>
              <SectionHeader icon={<Clock size={14} />} title="Pending Orders" color="var(--accent-amber)" />
              {openOrd.map(o => (
                <div key={o.order_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: 12 }}>
                  <div>
                    <span style={{ fontWeight: 700 }}>{o.symbol}</span>
                    <span style={{ marginLeft: 8, fontSize: 10, color: o.transaction_type === 'BUY' ? 'var(--profit-green)' : 'var(--loss-red)', fontWeight: 700 }}>{o.transaction_type || o.transactionType}</span>
                  </div>
                  <span className="mono" style={{ color: 'var(--text-secondary)' }}>{o.quantity || o.qty} @ {formatCurrency(o.price)}</span>
                </div>
              ))}
            </>
          )}

          {positions.length > 0 && (
            <>
              <SectionHeader icon={<Activity size={14} />} title="Intraday Positions" color="var(--accent-amber)" />
              {positions.map(p => (
                <div key={p.symbol} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: 12 }}>
                  <span style={{ fontWeight: 700 }}>{p.symbol}</span>
                  <span className={`mono ${getPnlClass(p.pnl)}`}>{p.pnl >= 0 ? '+' : ''}{formatCurrency(p.pnl)}</span>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}

// ─── Drawer meta ──────────────────────────────────────────────────────────────

const DRAWER_META: Record<DrawerType, { title: string; icon: React.ReactNode; color: string; fullViewHref: string }> = {
  asset_value:    { title: 'Total Asset Value',       icon: <Wallet size={18} />,        color: 'var(--accent-amber)',  fullViewHref: '/portfolio' },
  pnl:            { title: 'P&L Breakdown',           icon: <BarChart3 size={18} />,     color: 'var(--profit-green)',  fullViewHref: '/portfolio' },
  return_pct:     { title: 'Return Analysis',         icon: <Percent size={18} />,       color: 'var(--accent-violet)', fullViewHref: '/portfolio/analyzer' },
  active_vaults:  { title: 'Family Vaults',           icon: <ShieldCheck size={18} />,   color: 'var(--accent-cyan)',   fullViewHref: '/vaults/vaults' },
  pnl_chart:      { title: 'Portfolio Trajectory',    icon: <TrendingUp size={18} />,    color: 'var(--profit-green)',  fullViewHref: '/portfolio/analyzer' },
  risk_gauge:     { title: 'Portfolio Risk Breakdown',icon: <AlertTriangle size={18} />, color: 'var(--loss-red)',      fullViewHref: '/vaults/risk' },
  account_detail: { title: 'Account Detail',          icon: <ShieldCheck size={18} />,   color: 'var(--accent-cyan)',   fullViewHref: '/vaults/vaults' },
};

// ─── Main Drawer ──────────────────────────────────────────────────────────────

export function DashboardDetailDrawer({
  type, onClose, summary, analyzerData, accounts = [], margins = {}, selectedAccount
}: DashboardDetailDrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);

  // Close on backdrop click
  const [activeType, setActiveType] = useState<DrawerType | null>(type);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (type) {
      setActiveType(type);
      setIsClosing(false);
    } else if (activeType) {
      setIsClosing(true);
      const timer = setTimeout(() => {
        setActiveType(null);
        setIsClosing(false);
      }, 260);
      return () => clearTimeout(timer);
    }
  }, [type, activeType]);

  const handleSmoothClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    setTimeout(() => {
      onClose();
    }, 240);
  }, [isClosing, onClose]);

  const handleBackdrop = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) handleSmoothClose();
  };

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') handleSmoothClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleSmoothClose]);

  if (!activeType) return null;

  const meta = DRAWER_META[activeType];

  const drawerContent = (
    <div
      onClick={handleBackdrop}
      style={{
        position: 'fixed', inset: 0, zIndex: 1200,
        background: 'rgba(0,0,0,0.55)',
        backdropFilter: 'blur(6px)',
        display: 'flex', justifyContent: 'flex-end',
        animation: isClosing ? 'fadeOut 0.24s cubic-bezier(0.16,1,0.3,1) forwards' : 'fadeIn 0.22s ease forwards',
        pointerEvents: isClosing ? 'none' : 'auto',
      }}
    >
      <div
        ref={drawerRef}
        style={{
          width: 480,
          maxWidth: '100vw',
          height: '100dvh',
          background: 'var(--bg-card, #0f1117)',
          borderLeft: `1px solid ${meta.color}40`,
          display: 'flex',
          flexDirection: 'column',
          animation: isClosing ? 'slideOutRight 0.24s cubic-bezier(0.7,0,0.84,0) forwards' : 'slideInRight 0.28s cubic-bezier(0.16,1,0.3,1) forwards',
          boxShadow: `-20px 0 60px rgba(0,0,0,0.5)`,
          willChange: 'transform, opacity',
        }}
      >
        {/* Header */}
        <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(255,255,255,0.07)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: `linear-gradient(135deg, ${meta.color}10, transparent)` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ color: meta.color, padding: 8, background: `${meta.color}18`, borderRadius: 10 }}>{meta.icon}</div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{activeType === 'account_detail' && selectedAccount ? selectedAccount.label : meta.title}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>LIVE DATA · VAULTRA ANALYTICS</div>
            </div>
          </div>
          <button
            onClick={handleSmoothClose}
            aria-label="Close drawer"
            style={{ background: 'rgba(255,255,255,0.07)', border: 'none', borderRadius: 8, padding: '8px', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 24px 32px', scrollbarWidth: 'thin' }}>
          <style>{`
            @keyframes slideInRight  { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
            @keyframes slideOutRight { from { transform: translateX(0); opacity: 1; } to { transform: translateX(100%); opacity: 0; } }
            @keyframes fadeIn        { from { opacity: 0; } to { opacity: 1; } }
            @keyframes fadeOut       { from { opacity: 1; } to { opacity: 0; } }
            .stat-row-animate        { animation: statRowSlide 0.26s cubic-bezier(0.16,1,0.3,1) backwards; }
            @keyframes statRowSlide  { from { transform: translateY(8px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
          `}</style>

          {activeType === 'asset_value'    && <AssetValuePanel summary={summary} />}
          {activeType === 'pnl'            && <PnLPanel summary={summary} />}
          {activeType === 'return_pct'     && <ReturnPctPanel summary={summary} analyzerData={analyzerData} />}
          {activeType === 'active_vaults'  && <ActiveVaultsPanel accounts={accounts} margins={margins} />}
          {activeType === 'pnl_chart'      && <PnLChartPanel summary={summary} />}
          {activeType === 'risk_gauge'     && <RiskGaugePanel analyzerData={analyzerData} />}
          {activeType === 'account_detail' && selectedAccount && <AccountDetailPanel account={selectedAccount} margin={margins[selectedAccount.id] || margins[selectedAccount.userId]} />}
        </div>

        {/* Footer */}
        <div style={{ padding: '14px 24px', borderTop: '1px solid rgba(255,255,255,0.07)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.2)' }}>
          <span className="desktop-kbd-hint" style={{ fontSize: 10, color: 'var(--text-muted)' }}>Press <kbd style={{ padding: '2px 6px', background: 'rgba(255,255,255,0.08)', borderRadius: 4, fontSize: 10 }}>ESC</kbd> to close</span>
          <a href={meta.fullViewHref} style={{ fontSize: 11, color: meta.color, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 700 }}>
            Open Full View <ChevronRight size={13} />
          </a>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawerContent, document.body) : drawerContent;
}
