import { useEffect, useState } from 'react';
import { Wallet, Percent, ShieldCheck, Plus, ArrowUpRight, ArrowDownRight, ChevronDown, ChevronUp } from 'lucide-react';
import { MarketTicker } from '../components/MarketTicker';
import { PnLChart } from '../components/PnLChart';
import { RiskGauge } from '../components/RiskGauge';
import { AccountCard } from '../components/AccountCard';
import { useAccounts } from '../hooks/useAccounts';
import { useMarketData } from '../hooks/useMarketData';
import { fetchPortfolioSummary } from '../utils/api';
import { PortfolioSummary } from '../types';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';

const TICKER_SYMBOLS = ['NIFTY 50', 'BANKNIFTY', 'RELIANCE', 'TCS', 'HDFCBANK', 'INFY'];

export function Dashboard() {
  const { accounts, margins } = useAccounts();
  const { quotes } = useMarketData(TICKER_SYMBOLS);
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);

  // Minimizable Section States
  const [section1Open, setSection1Open] = useState(true);
  const [section2Open, setSection2Open] = useState(true);
  const [section3Open, setSection3Open] = useState(true);

  useEffect(() => {
    fetchPortfolioSummary().then(setSummary).catch(console.error);
  }, []);

  const hasValue = (summary?.totalValue || 0) > 0;
  const chartData = hasValue ? [summary?.totalInvested || 0, summary?.totalValue || 0] : [0, 0];
  const chartLabels = hasValue ? ['Capital Invested', 'Current Assets'] : ['Start', 'Now'];
  const totalPnl = summary?.totalPnl || 0;
  const isPnlPositive = totalPnl >= 0;

  return (
    <div className="page-container">
      <MarketTicker quotes={quotes} />

      {/* Section 1 Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span className="section-tag">[01 // EXECUTIVE_PORTFOLIO_SUMMARY]</span>
          <h2 style={{ fontSize: '20px', fontWeight: '800' }}>Consolidated Capital Overview</h2>
        </div>
        <button 
          className="btn-secondary" 
          style={{ padding: '6px 12px', fontSize: '12px' }}
          onClick={() => setSection1Open(!section1Open)}
        >
          {section1Open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          <span>{section1Open ? 'Minimize' : 'Expand'}</span>
        </button>
      </div>

      {/* Top 4 Stat Cards Grid (Collapsible) */}
      {section1Open && (
        <div className="grid grid-cols-4" style={{ transition: 'all 0.3s ease' }}>
          {/* Card 1: Total Portfolio Value */}
          <div className="glass-card stat-card-amber">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>TOTAL ASSET VALUE</span>
              <div style={{ background: 'rgba(255, 159, 28, 0.15)', padding: '8px', borderRadius: '8px', color: 'var(--accent-amber)' }}>
                <Wallet size={18} />
              </div>
            </div>
            <div className="mono" style={{ fontSize: '24px', fontWeight: '800', color: '#ffffff' }}>
              {formatCurrency(summary?.totalValue)}
            </div>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>
              CONSOLIDATED NET ASSETS
            </div>
          </div>

          {/* Card 2: Today's P&L */}
          <div className="glass-card stat-card-emerald">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>NET REALIZED & UNREALIZED P&L</span>
              <div style={{ background: isPnlPositive ? 'rgba(0, 245, 212, 0.15)' : 'rgba(255, 42, 109, 0.15)', padding: '8px', borderRadius: '8px', color: isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                {isPnlPositive ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}
              </div>
            </div>
            <div className={`mono ${getPnlClass(summary?.totalPnl)}`} style={{ fontSize: '24px', fontWeight: '800' }}>
              {formatCurrency(summary?.totalPnl)}
            </div>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>
              PROFIT / LOSS SUMMARY
            </div>
          </div>

          {/* Card 3: Total P&L % */}
          <div className="glass-card stat-card-purple">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>AGGREGATED RETURN %</span>
              <div style={{ background: 'rgba(157, 78, 221, 0.15)', padding: '8px', borderRadius: '8px', color: 'var(--accent-violet)' }}>
                <Percent size={18} />
              </div>
            </div>
            <div className={`mono ${getPnlClass(summary?.totalPnlPct)}`} style={{ fontSize: '24px', fontWeight: '800' }}>
              {formatPercent(summary?.totalPnlPct)}
            </div>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>
              CUMULATIVE RETURN RATE
            </div>
          </div>

          {/* Card 4: Active Accounts */}
          <div className="glass-card stat-card-cyan">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>ACTIVE FAMILY VAULTS</span>
              <div style={{ background: 'rgba(1, 244, 255, 0.15)', padding: '8px', borderRadius: '8px', color: 'var(--accent-cyan)' }}>
                <ShieldCheck size={18} />
              </div>
            </div>
            <div className="mono" style={{ fontSize: '24px', fontWeight: '800', color: 'var(--accent-cyan)' }}>
              {accounts.filter(a => a.status === 'connected').length} <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>/ {accounts.length}</span>
            </div>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>
              AUTHENTICATED ACCOUNTS
            </div>
          </div>
        </div>
      )}

      {/* Section 2 Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span className="section-tag">[02 // PERFORMANCE_ANALYTICS]</span>
          <h2 style={{ fontSize: '20px', fontWeight: '800' }}>Portfolio Trajectory & Risk Engine</h2>
        </div>
        <button 
          className="btn-secondary" 
          style={{ padding: '6px 12px', fontSize: '12px' }}
          onClick={() => setSection2Open(!section2Open)}
        >
          {section2Open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          <span>{section2Open ? 'Minimize' : 'Expand'}</span>
        </button>
      </div>

      {/* Middle Row: PnL Chart & Risk Gauge (Collapsible) */}
      {section2Open && (
        <div className="grid grid-cols-3" style={{ gridTemplateColumns: '2.2fr 1fr' }}>
          <PnLChart data={chartData} labels={chartLabels} />
          <RiskGauge score={accounts.length > 0 ? 25 : 0} />
        </div>
      )}

      {/* Section 3 Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span className="section-tag">[03 // ACCOUNTS_MONITORING]</span>
          <h2 style={{ fontSize: '20px', fontWeight: '800' }}>Connected Family Accounts</h2>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <a href="/accounts" className="btn-secondary" style={{ textDecoration: 'none', padding: '6px 12px', fontSize: '12px' }}>
            Open Vault →
          </a>
          <button 
            className="btn-secondary" 
            style={{ padding: '6px 12px', fontSize: '12px' }}
            onClick={() => setSection3Open(!section3Open)}
          >
            {section3Open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            <span>{section3Open ? 'Minimize' : 'Expand'}</span>
          </button>
        </div>
      </div>

      {/* Bottom Section: Accounts Overview (Collapsible) */}
      {section3Open && (
        accounts.length === 0 ? (
          <div className="glass-card" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-secondary)' }}>
            <p style={{ fontSize: '15px', fontWeight: '600', marginBottom: '8px', color: 'var(--text-primary)' }}>No family accounts linked yet.</p>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>Link Zerodha or Upstox account credentials to aggregate live holdings and margins.</p>
            <a href="/accounts" className="btn-primary" style={{ textDecoration: 'none' }}>
              <Plus size={16} /> Link First Family Account
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-3">
            {accounts.slice(0, 3).map(acc => (
              <AccountCard key={acc.id} account={acc} margin={margins[acc.id]} />
            ))}
          </div>
        )
      )}
    </div>
  );
}
