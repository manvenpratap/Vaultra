import { useState, useEffect } from 'react';
import { Gavel, RefreshCw, Clock } from 'lucide-react';
import { fetchAuctionOpportunities } from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import './AuctionYieldScanner.css';

interface AuctionYieldScannerProps {
  accountId?: string;
}

export function AuctionYieldScanner({ accountId = 'ALL' }: AuctionYieldScannerProps) {
  const [auctionData, setAuctionData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchAuctionOpportunities(accountId);
      setAuctionData(res);
    } catch (err) {
      console.error('Error fetching auction opportunities:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [accountId]);

  const heldCount = auctionData?.summary?.held_eligible_scrips ?? 0;
  const totalYield = auctionData?.summary?.total_potential_auction_premium_inr ?? 0;

  return (
    <div className="auction-scanner-card">
      <div className="asc-header">
        <div className="asc-title-group">
          <div className="asc-icon-box">
            <Gavel size={18} color="var(--accent-amber, #f59e0b)" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 className="asc-title">Exchange Auction & Corporate Buyback Tender Yield Scanner</h3>
              <span className="mono asc-session-pill">Multi-Broker Live</span>
            </div>
            <span className="asc-subtitle">
              Short-Delivery Exchange Auctions & SEBI Corporate Buyback Tenders · Multi-Vault Demat Matching (Zerodha & Upstox)
            </span>
          </div>
        </div>

        <div className="asc-header-actions">
          {heldCount > 0 && (
            <div className="asc-eligible-badge mono">
              <div className="asc-green-dot" />
              <span>{heldCount} Demat Holdings Eligible</span>
              <span className="asc-yield-val">+{formatCurrency(totalYield)} Potential Yield</span>
            </div>
          )}
          <button 
            type="button" 
            className="asc-refresh-btn" 
            onClick={loadData}
            title="Refresh auction listings"
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? 'spin-icon' : ''} />
          </button>
        </div>
      </div>

      {/* Auction Scrips Grid / Table */}
      <div className="asc-table-wrapper table-responsive">
        <table className="asc-table">
          <thead>
            <tr>
              <th>Security</th>
              <th>Tender / Session Window</th>
              <th style={{ textAlign: 'right' }}>Market LTP</th>
              <th style={{ textAlign: 'right' }}>Est. Tender / Auction Price</th>
              <th style={{ textAlign: 'center' }}>Arbitrage Premium</th>
              <th style={{ textAlign: 'right' }}>Multi-Vault Demat Status</th>
              <th style={{ textAlign: 'right' }}>Potential Tender Yield</th>
            </tr>
          </thead>
          <tbody>
            {(auctionData?.opportunities || []).map((item: any, idx: number) => {
              const isHeld = item.is_held_in_demat;
              const vaultEntries = Object.entries(item.vault_distribution || {});

              return (
                <tr key={idx} className={isHeld ? 'held-row' : ''}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <strong className="mono asc-symbol">{item.symbol}</strong>
                      <span className="asc-exch-badge">{item.exchange}</span>
                      {item.type === 'BUYBACK_TENDER' ? (
                        <span className="asc-buyback-pill mono">BUYBACK</span>
                      ) : (
                        <span className="asc-auction-pill mono">AUCTION</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="asc-session-text">
                      <Clock size={12} color="var(--text-muted)" />
                      <span>{item.settlement_window}</span>
                    </div>
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {formatCurrency(item.market_ltp)}
                  </td>
                  <td className="mono bold" style={{ textAlign: 'right', color: 'var(--accent-amber)' }}>
                    {formatCurrency(item.est_auction_price)}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <span className="mono asc-premium-badge">
                      +{item.penalty_rate_pct}%
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {isHeld ? (
                      <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                        <span className="asc-held-pill mono">
                          ✓ {item.eligible_qty} shares in Demat
                        </span>
                        {vaultEntries.length > 1 && (
                          <span className="asc-vault-breakdown mono">
                            {vaultEntries.map(([_, v]: any) => `${(v.broker || 'VAULT').toUpperCase()}: ${v.qty}`).join(' · ')}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="mono text-muted" style={{ fontSize: '11px' }}>
                        Not held
                      </span>
                    )}
                  </td>
                  <td className="mono bold" style={{ textAlign: 'right', color: isHeld ? 'var(--profit-green)' : 'var(--text-muted)' }}>
                    {isHeld ? `+${formatCurrency(item.potential_yield_inr)}` : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
