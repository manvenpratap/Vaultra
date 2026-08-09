import { useState, useEffect } from 'react';
import { PortfolioTable } from '../components/PortfolioTable';
import { AssetAllocationDonutChart } from '../components/AssetAllocationDonutChart';
import { SectorDistributionChart } from '../components/SectorDistributionChart';
import { AccountComparisonChart } from '../components/AccountComparisonChart';
import { SmallcaseManager } from '../components/SmallcaseManager';
import { fetchHoldings, fetchMFHoldings, fetchPositions, fetchPortfolioSummary, fetchPortfolioAnalyzer, fetchAccounts } from '../utils/api';
import { Holding, MFHolding, Position, PortfolioSummary, Account } from '../types';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { Layers, Activity, PieChart, BarChart3, UserCheck, Layers3 } from 'lucide-react';

export function Portfolio() {
  const [selectedAccountId, setSelectedAccountId] = useState<string>('ALL');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activeTab, setActiveTab] = useState<'holdings' | 'mf' | 'positions' | 'analyzer' | 'smallcase'>('holdings');
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [mfHoldings, setMfHoldings] = useState<MFHolding[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [analyzerData, setAnalyzerData] = useState<any>(null);

  useEffect(() => {
    fetchAccounts().then(accs => {
      setAccounts(accs);
    }).catch(console.error);
    fetchPortfolioAnalyzer().then(setAnalyzerData).catch(console.error);
  }, []);

  useEffect(() => {
    fetchHoldings(selectedAccountId).then(setHoldings).catch(console.error);
    fetchMFHoldings(selectedAccountId).then(setMfHoldings).catch(console.error);
    fetchPositions(selectedAccountId).then(setPositions).catch(console.error);
    fetchPortfolioSummary(selectedAccountId).then(setSummary).catch(console.error);
  }, [selectedAccountId]);

  const totalMfInvested = mfHoldings.reduce((sum, m) => sum + (m.invested_amount || m.investedAmount || 0), 0);
  const totalMfValue = mfHoldings.reduce((sum, m) => sum + (m.current_value || m.currentValue || 0), 0);
  const totalMfPnl = mfHoldings.reduce((sum, m) => sum + (m.pnl || 0), 0);
  const mfPnlPct = totalMfInvested > 0 ? (totalMfPnl / totalMfInvested) * 100 : 0;

  const currentAccount = accounts.find(a => a.id === selectedAccountId || a.userId === selectedAccountId || (a as any).account_id === selectedAccountId);
  const selectedAccountLabel = selectedAccountId === 'ALL' 
    ? 'CONSOLIDATED (ALL FAMILY ACCOUNTS)' 
    : currentAccount ? `${currentAccount.label} (${currentAccount.broker.toUpperCase()} - ${currentAccount.userId})` : selectedAccountId;

  return (
    <div className="page-container">
      {/* Scope Selector Filter Header Bar */}
      <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderLeft: '4px solid var(--accent-amber)' }}>
        <div>
          <span className="section-tag">[ PORTFOLIO_SCOPE ]</span>
          <h2 className="section-title">
            {selectedAccountLabel}
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>FILTER ACCOUNT:</label>
          <select
            value={selectedAccountId}
            onChange={e => setSelectedAccountId(e.target.value)}
            className="mono"
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--accent-amber)',
              color: 'var(--accent-amber)',
              padding: '8px 14px',
              borderRadius: '8px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            <option value="ALL">🌐 CONSOLIDATED (ALL FAMILY VAULTS)</option>
            {accounts.map(acc => {
              const accId = acc.id || (acc as any).account_id || acc.userId;
              return (
                <option key={accId} value={accId}>
                  👤 {acc.label} ({acc.broker.toUpperCase()} - {acc.userId})
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Portfolio Summary Header Bar */}
      <div className="glass-card stat-card-cyan" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px', padding: '24px', textAlign: 'center' }}>
        <div>
          <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '8px' }}>CONSOLIDATED VALUE</div>
          <div className="mono" style={{ fontSize: '22px', fontWeight: '800', color: 'var(--text-primary)' }}>
            {formatCurrency(summary?.totalValue)}
          </div>
        </div>
        <div>
          <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '8px' }}>AGGREGATED P&L</div>
          <div className={`mono ${getPnlClass(summary?.totalPnl)}`} style={{ fontSize: '22px', fontWeight: '800' }}>
            {formatCurrency(summary?.totalPnl)}
          </div>
        </div>
        <div>
          <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '8px' }}>EQUITY STOCKS ({holdings.length})</div>
          <div className="mono" style={{ fontSize: '22px', fontWeight: '800', color: 'var(--accent-amber)' }}>
            {formatCurrency(holdings.reduce((s, h) => s + (h.qty * h.currentPrice), 0))}
          </div>
        </div>
        <div>
          <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '8px' }}>MUTUAL FUNDS ({mfHoldings.length})</div>
          <div className="mono" style={{ fontSize: '22px', fontWeight: '800', color: 'var(--accent-lime)' }}>
            {formatCurrency(totalMfValue)}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '-8px', flexWrap: 'wrap' }}>
        <button 
          className={activeTab === 'holdings' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('holdings')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
        >
          <Layers size={16} /> Equity Holdings ({holdings.length})
        </button>
        <button 
          className={activeTab === 'mf' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('mf')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
        >
          <PieChart size={16} /> Mutual Funds ({mfHoldings.length})
        </button>
        <button 
          className={activeTab === 'positions' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('positions')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
        >
          <Activity size={16} /> Open Positions ({positions.length})
        </button>
        <button 
          className={activeTab === 'smallcase' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('smallcase')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
        >
          <Layers3 size={16} color="var(--accent-amber)" /> Smallcase Baskets
        </button>
        <button 
          className={activeTab === 'analyzer' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('analyzer')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}
        >
          <BarChart3 size={16} color="var(--accent-amber)" /> Visual Charts & Family Analyzer
        </button>
      </div>

      {/* Tab 1: Equity Holdings */}
      {activeTab === 'holdings' && (
        <PortfolioTable data={holdings} type="holdings" />
      )}

      {/* Tab 2: Mutual Funds */}
      {activeTab === 'mf' && (
        <div className="glass-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <span className="section-tag">[ MUTUAL_FUNDS_PORTFOLIO ]</span>
              <h3 className="section-title">Consolidated Mutual Fund Folios</h3>
            </div>
            <div className="mono" style={{ fontSize: '13px', display: 'flex', gap: '16px' }}>
              <span>Invested: <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(totalMfInvested)}</strong></span>
              <span>Value: <strong style={{ color: 'var(--accent-lime)' }}>{formatCurrency(totalMfValue)}</strong></span>
              <span>P&L: <strong className={getPnlClass(totalMfPnl)}>{formatCurrency(totalMfPnl)} ({formatPercent(mfPnlPct)})</strong></span>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Mutual Fund Scheme</th>
                <th>Folio No.</th>
                <th>Units</th>
                <th>Avg NAV</th>
                <th>Current NAV</th>
                <th>Invested</th>
                <th>Current Value</th>
                <th>P&L</th>
                <th>Account</th>
              </tr>
            </thead>
            <tbody>
              {mfHoldings.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                    No Mutual Fund positions found for {selectedAccountLabel}.
                  </td>
                </tr>
              ) : (
                mfHoldings.map((mf, i) => {
                  const inv = mf.invested_amount || mf.investedAmount || (mf.quantity * mf.average_nav);
                  const curVal = mf.current_value || mf.currentValue || (mf.quantity * mf.last_nav);
                  const pnl = mf.pnl;
                  const pnlPct = mf.pnl_pct || mf.pnlPct || (inv > 0 ? (pnl / inv) * 100 : 0);

                  return (
                    <tr key={i}>
                      <td>
                        <strong style={{ color: 'var(--text-primary)' }}>{mf.fund_name || mf.fundName}</strong>
                      </td>
                      <td className="mono" style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>
                        {mf.folio}
                      </td>
                      <td className="mono">{mf.quantity.toFixed(3)}</td>
                      <td className="mono">{formatCurrency(mf.average_nav || mf.averageNav)}</td>
                      <td className="mono">{formatCurrency(mf.last_nav || mf.lastNav)}</td>
                      <td className="mono">{formatCurrency(inv)}</td>
                      <td className="mono" style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{formatCurrency(curVal)}</td>
                      <td className={`mono ${getPnlClass(pnl)}`} style={{ fontWeight: '700' }}>
                        {formatCurrency(pnl)} ({formatPercent(pnlPct)})
                      </td>
                      <td>
                        <span className="badge badge-success" style={{ fontSize: '10px' }}>
                          {(mf.broker || 'ZERODHA').toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Open Positions */}
      {activeTab === 'positions' && (
        <PortfolioTable data={positions} type="positions" />
      )}

      {/* Tab 4: Smallcase Thematic Baskets & Gateway */}
      {activeTab === 'smallcase' && (
        <SmallcaseManager />
      )}

      {/* Tab 5: Family & Individual Portfolio Analyzer with Visual Graphs */}
      {activeTab === 'analyzer' && analyzerData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Top Visual Row: Donut Chart & Sector Breakdown */}
          <div className="grid grid-cols-2">
            {/* Chart 1: Donut Asset Allocation Chart */}
            <div className="glass-card stat-card-amber">
              <span className="section-tag">[ ASSET_CLASS_ALLOCATION ]</span>
              <h3 className="section-title" style={{ marginBottom: '12px' }}>Asset Allocation Donut Matrix</h3>
              <AssetAllocationDonutChart
                stocks={analyzerData.asset_allocation.stocks}
                mutualFunds={analyzerData.asset_allocation.mutual_funds}
                cash={analyzerData.asset_allocation.cash}
                totalValue={analyzerData.family_total_value}
              />
            </div>

            {/* Chart 2: Sector Exposure Graph */}
            <div className="glass-card stat-card-cyan">
              <span className="section-tag">[ SECTOR_EXPOSURE_ANALYSIS ]</span>
              <h3 className="section-title" style={{ marginBottom: '12px' }}>Industry Sector Diversification</h3>
              <SectorDistributionChart sectors={analyzerData.sector_breakdown} />
            </div>
          </div>

          {/* Chart 3: Account Comparison Bar Graphs */}
          <div className="glass-card stat-card-purple">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">[ FAMILY_VAULT_COMPARISON ]</span>
                <h3 className="section-title">Family Account Capital Comparison</h3>
              </div>
              <span className="badge badge-success">
                {analyzerData.accounts_breakdown.length} ACTIVE VAULTS
              </span>
            </div>

            <AccountComparisonChart accounts={analyzerData.accounts_breakdown} />
          </div>

          {/* Per-Account Detailed Analytics Cards */}
          <div>
            <span className="section-tag">[ INDIVIDUAL_ACCOUNT_BREAKDOWN ]</span>
            <h3 className="section-title" style={{ marginBottom: '16px' }}>Family Member Account Analytics</h3>
            <div className="grid grid-cols-2">
              {analyzerData.accounts_breakdown.map((acc: any) => (
                <div key={acc.account_id} className="glass-card stat-card-purple" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <UserCheck size={20} color="var(--accent-violet)" />
                      <div>
                        <h4 style={{ fontSize: '16px', fontWeight: '800', margin: 0 }}>{acc.label}</h4>
                        <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {acc.broker} - {acc.user_id}
                        </span>
                      </div>
                    </div>
                    <span className="badge badge-success" style={{ fontSize: '11px' }}>
                      SHARE: {acc.share_of_family_wealth_pct}%
                    </span>
                  </div>

                  <div className="mono" style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-primary)' }}>
                    {formatCurrency(acc.total_account_value)}
                    <span className={`mono ${getPnlClass(acc.total_account_pnl)}`} style={{ fontSize: '13px', marginLeft: '10px' }}>
                      ({formatCurrency(acc.total_account_pnl)} P&L)
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', fontSize: '12px' }}>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px' }}>
                      <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>STOCKS ({acc.stock_holdings_count})</div>
                      <div className="mono" style={{ fontWeight: '700', color: 'var(--accent-amber)' }}>{formatCurrency(acc.stock_value)}</div>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px' }}>
                      <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>MUTUAL FUNDS ({acc.mf_holdings_count})</div>
                      <div className="mono" style={{ fontWeight: '700', color: 'var(--accent-lime)' }}>{formatCurrency(acc.mf_value)}</div>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px' }}>
                      <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>CASH BAL</div>
                      <div className="mono" style={{ fontWeight: '700', color: 'var(--accent-cyan)' }}>{formatCurrency(acc.cash_balance)}</div>
                    </div>
                  </div>

                  <button
                    className="btn-secondary"
                    style={{ width: '100%', padding: '8px', fontSize: '12px', marginTop: '6px' }}
                    onClick={() => {
                      setSelectedAccountId(acc.account_id);
                      setActiveTab('holdings');
                    }}
                  >
                    Analyze {acc.label}'s Individual Portfolio →
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
