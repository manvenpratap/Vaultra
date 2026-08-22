import { formatCurrency, getPnlClass } from '../utils/formatters';

interface AccountItem {
  account_id: string;
  label: string;
  broker: string;
  user_id: string;
  stock_value: number;
  mf_value: number;
  cash_balance: number;
  total_account_value: number;
  total_account_pnl: number;
  share_of_family_wealth_pct: number;
}

interface AccountComparisonProps {
  accounts: AccountItem[];
}

export function AccountComparisonChart({ accounts }: AccountComparisonProps) {
  const maxValue = Math.max(...accounts.map(a => a.total_account_value), 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {accounts.map(acc => {
        const valPct = Math.round((acc.total_account_value / maxValue) * 100);
        const isZerodha = acc.broker.toLowerCase() === 'zerodha';

        return (
          <div key={acc.account_id} style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'var(--bg-card-hover, rgba(128, 128, 128, 0.05))', padding: '14px 18px', borderRadius: '10px', border: '1px solid var(--glass-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className={`badge ${isZerodha ? 'badge-zerodha' : 'badge-upstox'}`}>
                  {acc.broker.toUpperCase()}
                </span>
                <span style={{ fontWeight: '800', fontSize: '15px', color: 'var(--text-primary)' }}>
                  {acc.label} <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>({acc.user_id})</span>
                </span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="mono" style={{ fontSize: '16px', fontWeight: '800', color: 'var(--text-primary)' }}>
                  {formatCurrency(acc.total_account_value)}
                </div>
                <div className={`mono ${getPnlClass(acc.total_account_pnl)}`} style={{ fontSize: '12px', fontWeight: '700' }}>
                  {acc.total_account_pnl >= 0 ? '+' : ''}{formatCurrency(acc.total_account_pnl)} P&L
                </div>
              </div>
            </div>

            {/* Account Weight Comparison Bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '4px' }}>
              <div style={{ flex: 1, height: '12px', background: 'var(--glass-border-bright, rgba(128, 128, 128, 0.15))', borderRadius: '6px', overflow: 'hidden', display: 'flex' }}>
                <div 
                  title="Stocks" 
                  style={{ 
                    width: `${acc.total_account_value > 0 ? (acc.stock_value / acc.total_account_value) * valPct : 0}%`, 
                    background: 'var(--accent-amber)' 
                  }} 
                />
                <div 
                  title="Mutual Funds" 
                  style={{ 
                    width: `${acc.total_account_value > 0 ? (acc.mf_value / acc.total_account_value) * valPct : 0}%`, 
                    background: 'var(--accent-lime)' 
                  }} 
                />
                <div 
                  title="Cash" 
                  style={{ 
                    width: `${acc.total_account_value > 0 ? (acc.cash_balance / acc.total_account_value) * valPct : 0}%`, 
                    background: 'var(--accent-cyan)' 
                  }} 
                />
              </div>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: '700', width: '50px', textAlign: 'right' }}>
                {acc.share_of_family_wealth_pct}%
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
