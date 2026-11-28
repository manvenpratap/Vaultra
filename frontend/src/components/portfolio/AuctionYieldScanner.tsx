import { useState, useEffect } from 'react';
import { Gavel, RefreshCw, Clock, Zap } from 'lucide-react';
import { fetchAuctionOpportunities, AuctionOpportunity } from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import { AuctionComboModal } from './AuctionComboModal';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import './AuctionYieldScanner.css';

interface AuctionYieldScannerProps {
  accountId?: string;
}

export function AuctionYieldScanner({ accountId = 'ALL' }: AuctionYieldScannerProps) {
  const [auctionData, setAuctionData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedOpp, setSelectedOpp] = useState<AuctionOpportunity | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const auctionPagination = useTablePagination<AuctionOpportunity>(auctionData?.opportunities || [], 10);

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
  const totalGrossYield = auctionData?.summary?.total_potential_auction_premium_inr ?? 0;
  const totalNetYield = auctionData?.summary?.total_potential_net_yield_inr ?? 0;
  const totalStatutory = auctionData?.summary?.total_statutory_charges_inr ?? 0;

  const handleOpenCombo = (opp: AuctionOpportunity) => {
    setSelectedOpp(opp);
    setIsModalOpen(true);
  };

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
              <span className="asc-yield-val">
                +{formatCurrency(totalNetYield)} Net Yield
              </span>
              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                (Gross +{formatCurrency(totalGrossYield)} · -{formatCurrency(totalStatutory)} costs)
              </span>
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
              <th style={{ textAlign: 'right' }}>Net Potential Yield</th>
              <th style={{ textAlign: 'center' }}>Combination Order</th>
            </tr>
          </thead>
          <tbody>
            {loading && (!auctionData?.opportunities || auctionData.opportunities.length === 0) ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--text-muted)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                    <RefreshCw size={22} className="spin" style={{ color: 'var(--accent-cyan)' }} />
                    <span style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      Scanning NSE/BSE Auction &amp; Buyback Windows…
                    </span>
                  </div>
                </td>
              </tr>
            ) : (!auctionData?.opportunities || auctionData.opportunities.length === 0) ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--text-muted)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                    <Gavel size={24} style={{ opacity: 0.35 }} />
                    <span style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      No Active Exchange Auctions or Corporate Buybacks
                    </span>
                    <span style={{ fontSize: '11px', maxWidth: '520px', lineHeight: '1.5', color: 'var(--text-muted)' }}>
                      Exchange settlement auctions for short delivery are conducted by NSE/BSE strictly on T+1 trading days between <strong>14:00 and 14:45 IST</strong>. Your connected broker accounts report no active auction instruments at this time.
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              auctionPagination.paginatedItems.map((item: AuctionOpportunity, idx: number) => {
              const isHeld = item.is_held_in_demat;
              const vaultEntries = Object.entries(item.vault_distribution || {});
              const netYieldPct = item.net_yield_pct ?? 0;
              const grossYieldPct = item.gross_yield_pct ?? item.penalty_rate_pct ?? 0;
              const netYieldInr = item.potential_net_yield_inr ?? 0;
              const grossYieldInr = item.potential_yield_inr ?? 0;
              const costsInr = item.statutory_costs_inr ?? 0;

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
                    <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '1px' }}>
                      <span className="mono asc-premium-badge">
                        +{netYieldPct.toFixed(2)}% net
                      </span>
                      <span className="mono" style={{ fontSize: '9.5px', color: 'var(--text-muted)' }}>
                        +{grossYieldPct.toFixed(2)}% gross
                      </span>
                    </div>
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
                  <td className="mono bold" style={{ textAlign: 'right' }}>
                    {isHeld ? (
                      <div>
                        <span style={{ color: 'var(--profit-green)' }}>
                          +{formatCurrency(netYieldInr)}
                        </span>
                        <span className="asc-net-yield-sub mono">
                          Gross +{formatCurrency(grossYieldInr)} · -{formatCurrency(costsInr)}
                        </span>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>-</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className={`asc-combo-btn ${isHeld ? 'held-action' : ''}`}
                      onClick={() => handleOpenCombo(item)}
                      title="Open Combination Order modal to capture arbitrage and re-instate position"
                    >
                      <Zap size={12} />
                      <span>{isHeld ? 'Re-instate Combo' : 'Simulate Combo'}</span>
                    </button>
                  </td>
                </tr>
              );
            }))}
          </tbody>
        </table>
        {(auctionData?.opportunities?.length || 0) > 0 && (
          <TablePagination
            currentPage={auctionPagination.currentPage}
            totalItems={auctionPagination.totalItems}
            pageSize={auctionPagination.pageSize}
            onPageChange={auctionPagination.setCurrentPage}
            onPageSizeChange={auctionPagination.setPageSize}
            pageSizeOptions={[10, 25, 50, 100]}
          />
        )}
      </div>

      {/* Combination Order Modal */}
      <AuctionComboModal
        opportunity={selectedOpp}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onExecuted={() => loadData()}
      />
    </div>
  );
}
