import React, { useState, useEffect } from 'react';
import {
  Layers,
  AlertCircle,
  Plus,
  RefreshCw,
  Download,
  X,
  TrendingUp,
  Building,
  ShieldCheck,
  Percent,
  CheckCircle2,
  FileSpreadsheet,
  AlertTriangle
} from 'lucide-react';
import {
  fetchMultiBrokerConsolidation,
  importMultiBrokerStatement,
  getMultiBrokerCsvUrl,
  MultiBrokerConsolidationResult
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './MultiBrokerTaxSieveView.css';
import { notifyAppError } from '../../context/AppModalContext';

export const MultiBrokerTaxSieveView: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<MultiBrokerConsolidationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Sub-tabs
  const [activeTab, setActiveTab] = useState<'CONSOLIDATED_TRADES' | 'BROKER_MATRIX' | 'DISCREPANCIES'>('CONSOLIDATED_TRADES');

  // Filter
  const [brokerFilter, setBrokerFilter] = useState<string>('ALL');
  const [gainTypeFilter, setGainTypeFilter] = useState<string>('ALL');

  // Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [broker, setBroker] = useState<string>('ANGEL_ONE');
  const [accountId, setAccountId] = useState<string>('ANGEL-99214');
  const [filename, setFilename] = useState<string>('angel_one_tax_pnl_fy2526.csv');
  const [symbol, setSymbol] = useState<string>('BAJFINANCE');
  const [isin, setIsin] = useState<string>('INE296A01024');
  const [quantity, setQuantity] = useState<string>('20');
  const [buyDate, setBuyDate] = useState<string>('2024-04-10');
  const [sellDate, setSellDate] = useState<string>('2025-08-20');
  const [buyValue, setBuyValue] = useState<string>('120000');
  const [sellValue, setSellValue] = useState<string>('175000');
  const [gainType, setGainType] = useState<'LTCG' | 'STCG' | 'INTRADAY' | 'FNO'>('LTCG');
  const [charges, setCharges] = useState<string>('340');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchMultiBrokerConsolidation()
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Failed to fetch multi-broker consolidated tax report.');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleImportStatement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const bVal = parseFloat(buyValue) || 0;
      const sVal = parseFloat(sellValue) || 0;
      const pnl = sVal - bVal;

      await importMultiBrokerStatement({
        broker: broker.toUpperCase(),
        account_id: accountId,
        filename: filename || `${broker.toLowerCase()}_statement.csv`,
        trades: [
          {
            trade_id: `${broker.substring(0, 2).toUpperCase()}-TX-${Date.now().toString().slice(-4)}`,
            symbol: symbol.toUpperCase(),
            isin: isin.toUpperCase(),
            quantity: parseFloat(quantity) || 1,
            buy_date: buyDate,
            sell_date: sellDate,
            buy_value: bVal,
            sell_value: sVal,
            realized_pnl: pnl,
            gain_type: gainType,
            charges: parseFloat(charges) || 0
          }
        ]
      });
      setIsModalOpen(false);
      // Reset
      setSymbol('BAJFINANCE');
      setBuyValue('120000');
      setSellValue('175000');
      loadData();
    } catch (err: any) {
      notifyAppError(`Error importing broker statement: ${err.message || err}`);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredTrades = (data?.consolidated_trades || []).filter((t) => {
    const matchesBroker = brokerFilter === 'ALL' || t.broker === brokerFilter;
    const matchesGainType = gainTypeFilter === 'ALL' || t.gain_type === gainTypeFilter;
    return matchesBroker && matchesGainType;
  });

  return (
    <div className="mbs-container">
      {/* Top Header */}
      <div className="mbs-header">
        <div className="mbs-title-group">
          <div className="mbs-icon-badge">
            <Layers className="w-6 h-6 text-indigo-400" />
          </div>
          <div>
            <h2 className="mbs-heading">Multi-Broker Tax P&amp;L Statement Sieve &amp; Consolidated Capital Gains</h2>
            <p className="mbs-subheading">
              Zerodha · Upstox · Groww · Angel One · ICICI Direct Unification · Single Section 112A ₹1.25L Exemption Enforcer · AIS SFT-018 Sieve
            </p>
          </div>
        </div>

        <div className="mbs-actions">
          <button className="mbs-btn mbs-btn-secondary" onClick={loadData} disabled={loading} title="Refresh Consolidated P&L">
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href={getMultiBrokerCsvUrl()}
            className="mbs-btn mbs-btn-secondary"
            download="Multi_Broker_Consolidated_Tax_PnL.csv"
            title="Download CA-Ready Consolidated CSV"
          >
            <Download className="w-4 h-4 mr-1.5" />
            Export Consolidated CSV
          </a>
          <button className="mbs-btn mbs-btn-primary" onClick={() => setIsModalOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Import Broker Statement
          </button>
        </div>
      </div>

      {/* Statutory Invariant Callout */}
      <div className="mbs-statutory-banner">
        <div className="mbs-banner-icon">
          <ShieldCheck className="w-5 h-5 text-indigo-400" />
        </div>
        <div className="mbs-banner-content">
          <div className="mbs-banner-title">
            The Multi-Broker Capital Gains Trap &amp; Unified Exemption Shield
          </div>
          <p className="mbs-banner-text">
            <strong>The Problem:</strong> When you trade across multiple brokers (e.g. Zerodha, Upstox, Groww), each broker calculates your Tax P&amp;L assuming they are your <em>only</em> broker. If you earned ₹90,000 LTCG in Zerodha, ₹80,000 in Upstox, and ₹35,000 in Groww, every broker statement shows ₹0 tax because each gain is below ₹1.25 Lakh. If filed as reported, you claim ₹2,05,000 in total exemptions-triggering an automated Income Tax scrutiny notice under Section 143(1) with 18% penal interest under Section 234B/234C.
            <br />
            <strong>Vaultra's Solution:</strong> Consolidates all broker statements into a single unified capital gains pool, applies the statutory ₹1.25 Lakh Section 112A cap exactly once, and calculates the true combined tax liability at Finance Act 2024 rates (12.5% LTCG, 20% STCG).
          </p>
        </div>
      </div>

      {error && (
        <div className="mbs-error-banner">
          <AlertCircle className="w-5 h-5 mr-2 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data && (
        <div className="mbs-loading-state">
          <RefreshCw className="w-8 h-8 animate-spin text-indigo-400 mb-2" />
          <span>Consolidating Multi-Broker Statements &amp; Verifying Statutory Limits...</span>
        </div>
      )}

      {data && (
        <>
          {/* Top Bento KPI Grid */}
          <div className="mbs-kpi-grid">
            {/* Card 1: Consolidated Turnover */}
            <div className="mbs-kpi-card">
              <div className="mbs-kpi-header">
                <span className="mbs-kpi-title">Consolidated Turnover</span>
                <TrendingUp className="w-4 h-4 text-slate-400" />
              </div>
              <div className="mbs-kpi-value text-slate-100">
                {formatCurrency(data.summary.total_consolidated_turnover)}
              </div>
              <div className="mbs-kpi-subtext">
                Across {data.summary.total_brokers_count} brokers · {data.summary.total_trades_count} total trades · Charges: {formatCurrency(data.summary.total_brokerage_and_charges)}
              </div>
            </div>

            {/* Card 2: Combined LTCG */}
            <div className="mbs-kpi-card">
              <div className="mbs-kpi-header">
                <span className="mbs-kpi-title">Consolidated LTCG (112A)</span>
                <Percent className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="mbs-kpi-value text-emerald-400">
                {formatCurrency(data.summary.combined_gross_ltcg)}
              </div>
              <div className="mbs-kpi-subtext">
                Exempt: -{formatCurrency(data.summary.unified_section_112a_exemption)} (Capped) · Taxable: {formatCurrency(data.summary.consolidated_taxable_ltcg)} @ 13.0%
              </div>
            </div>

            {/* Card 3: Combined STCG */}
            <div className="mbs-kpi-card">
              <div className="mbs-kpi-header">
                <span className="mbs-kpi-title">Consolidated STCG (111A)</span>
                <Percent className="w-4 h-4 text-amber-400" />
              </div>
              <div className="mbs-kpi-value text-amber-400">
                {formatCurrency(data.summary.combined_gross_stcg)}
              </div>
              <div className="mbs-kpi-subtext">
                Taxable @ 20.8% (Budget 2024): {formatCurrency(data.summary.consolidated_stcg_tax)}
              </div>
            </div>

            {/* Card 4: Scrutiny Penalty Shield */}
            <div className="mbs-kpi-card highlight">
              <div className="mbs-kpi-header">
                <span className="mbs-kpi-title">Scrutiny Penalty Shielded</span>
                <ShieldCheck className="w-4 h-4 text-indigo-400" />
              </div>
              <div className="mbs-kpi-value text-indigo-300">
                +{formatCurrency(data.summary.tax_underpayment_scrutiny_shield_inr)}
              </div>
              <div className="mbs-kpi-subtext">
                Caught {formatCurrency(data.summary.excess_illegal_exemption_caught)} illegal multi-broker exemption duplication
              </div>
            </div>
          </div>

          {/* Sub-tab Navigation */}
          <div className="mbs-tab-nav">
            <button
              className={`mbs-tab-btn ${activeTab === 'CONSOLIDATED_TRADES' ? 'active' : ''}`}
              onClick={() => setActiveTab('CONSOLIDATED_TRADES')}
            >
              <FileSpreadsheet className="w-4 h-4 mr-2" />
              Consolidated Tradebook ({data.consolidated_trades.length})
            </button>
            <button
              className={`mbs-tab-btn ${activeTab === 'BROKER_MATRIX' ? 'active' : ''}`}
              onClick={() => setActiveTab('BROKER_MATRIX')}
            >
              <Building className="w-4 h-4 mr-2" />
              Broker-by-Broker Reconciliation ({data.broker_breakdown.length})
            </button>
            <button
              className={`mbs-tab-btn ${activeTab === 'DISCREPANCIES' ? 'active' : ''}`}
              onClick={() => setActiveTab('DISCREPANCIES')}
            >
              <AlertTriangle className="w-4 h-4 mr-2" />
              Statutory Discrepancy Sieve ({data.discrepancies.length})
            </button>
          </div>

          {/* Sub-tab 1: Consolidated Trades */}
          {activeTab === 'CONSOLIDATED_TRADES' && (
            <div className="mbs-section-card">
              <div className="mbs-card-header">
                <div>
                  <h3 className="mbs-card-title">Unified Multi-Broker Trade Ledger</h3>
                  <p className="mbs-card-desc">
                    Normalized trades merged across all imported broker statements with global FIFO lot matching.
                  </p>
                </div>
                {/* Filters */}
                <div className="mbs-filter-row">
                  <div className="mbs-filter-group">
                    <label>Broker:</label>
                    <select value={brokerFilter} onChange={(e) => setBrokerFilter(e.target.value)}>
                      <option value="ALL">All Brokers</option>
                      {data.broker_breakdown.map((b) => (
                        <option key={b.broker} value={b.broker}>{b.broker}</option>
                      ))}
                    </select>
                  </div>
                  <div className="mbs-filter-group">
                    <label>Gain Type:</label>
                    <select value={gainTypeFilter} onChange={(e) => setGainTypeFilter(e.target.value)}>
                      <option value="ALL">All Categories</option>
                      <option value="LTCG">LTCG (112A)</option>
                      <option value="STCG">STCG (111A)</option>
                      <option value="INTRADAY">Intraday (43(5))</option>
                      <option value="FNO">F&amp;O Derivatives</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="mbs-table-wrapper">
                <table className="mbs-table">
                  <thead>
                    <tr>
                      <th>Trade ID</th>
                      <th>Broker</th>
                      <th>Account</th>
                      <th>Symbol</th>
                      <th>Buy Date</th>
                      <th>Sell Date</th>
                      <th className="text-right">Qty</th>
                      <th className="text-right">Buy Value</th>
                      <th className="text-right">Sell Value</th>
                      <th className="text-right">Realized P&amp;L</th>
                      <th>Category</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTrades.map((t) => (
                      <tr key={t.trade_id}>
                        <td className="font-mono text-xs">{t.trade_id}</td>
                        <td>
                          <span className={`mbs-broker-tag ${t.broker.toLowerCase()}`}>
                            {t.broker}
                          </span>
                        </td>
                        <td className="font-mono text-xs text-slate-400">{t.account_id}</td>
                        <td>
                          <span className="font-semibold text-slate-200">{t.symbol}</span>
                          {t.isin && <div className="text-[10px] text-slate-500 font-mono">{t.isin}</div>}
                        </td>
                        <td>{t.buy_date}</td>
                        <td>{t.sell_date}</td>
                        <td className="text-right font-mono">{t.quantity}</td>
                        <td className="text-right font-mono">{formatCurrency(t.buy_value)}</td>
                        <td className="text-right font-mono">{formatCurrency(t.sell_value)}</td>
                        <td className={`text-right font-mono font-semibold ${t.realized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {formatCurrency(t.realized_pnl)}
                        </td>
                        <td>
                          <span className={`mbs-type-tag ${t.gain_type.toLowerCase()}`}>
                            {t.gain_type}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Sub-tab 2: Broker Matrix */}
          {activeTab === 'BROKER_MATRIX' && (
            <div className="mbs-section-card">
              <div className="mbs-card-header">
                <div>
                  <h3 className="mbs-card-title">Broker Statement Breakdown &amp; Comparison</h3>
                  <p className="mbs-card-desc">
                    Isolated metrics per broker demonstrating where capital gains and speculative turnover originated.
                  </p>
                </div>
              </div>

              <div className="mbs-table-wrapper">
                <table className="mbs-table">
                  <thead>
                    <tr>
                      <th>Broker Entity</th>
                      <th>Linked Accounts</th>
                      <th className="text-right">Trades Count</th>
                      <th className="text-right">Turnover (INR)</th>
                      <th className="text-right">Gross LTCG</th>
                      <th className="text-right">Gross STCG</th>
                      <th className="text-right">Intraday P&amp;L</th>
                      <th className="text-right">F&amp;O P&amp;L</th>
                      <th className="text-right">Charges</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.broker_breakdown.map((b) => (
                      <tr key={b.broker}>
                        <td>
                          <span className={`mbs-broker-tag ${b.broker.toLowerCase()}`}>
                            {b.broker}
                          </span>
                        </td>
                        <td className="font-mono text-xs">{b.account_ids.join(', ')}</td>
                        <td className="text-right font-mono">{b.trades_count}</td>
                        <td className="text-right font-mono">{formatCurrency(b.turnover)}</td>
                        <td className="text-right font-mono text-emerald-400">{formatCurrency(b.gross_ltcg)}</td>
                        <td className="text-right font-mono text-amber-400">{formatCurrency(b.gross_stcg)}</td>
                        <td className="text-right font-mono">{formatCurrency(b.intraday_pnl)}</td>
                        <td className="text-right font-mono">{formatCurrency(b.fno_pnl)}</td>
                        <td className="text-right font-mono text-slate-400">{formatCurrency(b.charges)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Sub-tab 3: Discrepancies */}
          {activeTab === 'DISCREPANCIES' && (
            <div className="mbs-section-card">
              <div className="mbs-card-header">
                <div>
                  <h3 className="mbs-card-title">Statutory Invariant &amp; Cross-Broker Discrepancies</h3>
                  <p className="mbs-card-desc">
                    Automated detector checking for duplicate exemptions, inter-broker transfers, and holding period misclassifications.
                  </p>
                </div>
              </div>

              {data.discrepancies.length === 0 ? (
                <div className="mbs-empty-state">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mb-2" />
                  <span>No cross-broker discrepancies or duplicate executions detected.</span>
                </div>
              ) : (
                <div className="mbs-discrepancy-list">
                  {data.discrepancies.map((d, idx) => (
                    <div key={idx} className={`mbs-discrepancy-card ${d.severity.toLowerCase()}`}>
                      <div className="mbs-disc-header">
                        <span className="mbs-disc-title">{d.title}</span>
                        <span className={`mbs-disc-badge ${d.severity.toLowerCase()}`}>
                          {d.severity}
                        </span>
                      </div>
                      <p className="mbs-disc-desc">{d.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Modal: Import Statement */}
      {isModalOpen && (
        <div role="presentation" className="mbs-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div role="presentation" className="mbs-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="mbs-modal-header">
              <h3 className="mbs-modal-title">Import Broker Tax P&amp;L Statement</h3>
              <button className="mbs-modal-close" onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleImportStatement} className="mbs-modal-form">
              <div className="mbs-form-row">
                <div className="mbs-form-field">
                  <label>Broker Entity</label>
                  <select value={broker} onChange={(e) => setBroker(e.target.value)}>
                    <option value="ANGEL_ONE">Angel One</option>
                    <option value="ICICI_DIRECT">ICICI Direct</option>
                    <option value="KOTAK_SECURITIES">Kotak Securities</option>
                    <option value="HDFC_SKY">HDFC Sky</option>
                    <option value="ZERODHA">Zerodha Console</option>
                    <option value="UPSTOX">Upstox</option>
                    <option value="GROWW">Groww</option>
                  </select>
                </div>
                <div className="mbs-form-field">
                  <label>Broker Account ID</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ANGEL-99214"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                  />
                </div>
              </div>

              <div className="mbs-form-field">
                <label>Source Statement Filename</label>
                <input
                  type="text"
                  placeholder="e.g. angel_tax_pnl_fy2526.csv"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                />
              </div>

              <div className="mbs-form-row">
                <div className="mbs-form-field">
                  <label>Symbol / Scrip</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. BAJFINANCE"
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                  />
                </div>
                <div className="mbs-form-field">
                  <label>ISIN</label>
                  <input
                    type="text"
                    placeholder="e.g. INE296A01024"
                    value={isin}
                    onChange={(e) => setIsin(e.target.value)}
                  />
                </div>
              </div>

              <div className="mbs-form-row">
                <div className="mbs-form-field">
                  <label>Quantity</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </div>
                <div className="mbs-form-field">
                  <label>Gain Category</label>
                  <select value={gainType} onChange={(e) => setGainType(e.target.value as any)}>
                    <option value="LTCG">Equity LTCG (Section 112A)</option>
                    <option value="STCG">Equity STCG (Section 111A)</option>
                    <option value="INTRADAY">Intraday Speculative (Section 43(5))</option>
                    <option value="FNO">F&amp;O Non-Speculative Business</option>
                  </select>
                </div>
              </div>

              <div className="mbs-form-row">
                <div className="mbs-form-field">
                  <label>Buy Date</label>
                  <input
                    type="date"
                    required
                    value={buyDate}
                    onChange={(e) => setBuyDate(e.target.value)}
                  />
                </div>
                <div className="mbs-form-field">
                  <label>Sell Date</label>
                  <input
                    type="date"
                    required
                    value={sellDate}
                    onChange={(e) => setSellDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="mbs-form-row">
                <div className="mbs-form-field">
                  <label>Buy Consideration (INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    required
                    value={buyValue}
                    onChange={(e) => setBuyValue(e.target.value)}
                  />
                </div>
                <div className="mbs-form-field">
                  <label>Sell Consideration (INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    required
                    value={sellValue}
                    onChange={(e) => setSellValue(e.target.value)}
                  />
                </div>
              </div>

              <div className="mbs-form-field">
                <label>Brokerage &amp; Statutory Charges (INR)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={charges}
                  onChange={(e) => setCharges(e.target.value)}
                />
              </div>

              <div className="mbs-modal-footer">
                <button type="button" className="mbs-btn-cancel" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="mbs-btn-submit" disabled={submitting}>
                  {submitting ? 'Importing Statement...' : 'Import & Sieve Statement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
