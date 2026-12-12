import React, { useState, useEffect } from 'react';
import {
  Users,
  AlertCircle,
  Plus,
  RefreshCw,
  Download,
  X,
  TrendingUp,
  Trash2,
  Building,
  Scale
} from 'lucide-react';
import {
  fetchHufEvaluation,
  addHufCapitalInfusion,
  deleteHufCapitalInfusion,
  getHufCsvUrl,
  HufArbitrageResult
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './HufTaxOptimizerView.css';
import { notifyAppError } from '../../context/AppModalContext';

export const HufTaxOptimizerView: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<HufArbitrageResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Simulation inputs
  const [familyLtcg, setFamilyLtcg] = useState<string>('650000');
  const [familyStcg, setFamilyStcg] = useState<string>('400000');
  const [familyDiv, setFamilyDiv] = useState<string>('250000');
  const [kartaSlab, setKartaSlab] = useState<number>(0.30);

  // Sub-tabs
  const [activeTab, setActiveTab] = useState<'ARBITRAGE' | 'CAPITAL_LEDGER' | 'PROFILE'>('ARBITRAGE');

  // Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [sourceType, setSourceType] = useState<string>('ANCESTRAL_PARTITION');
  const [amount, setAmount] = useState<string>('500000');
  const [txDate, setTxDate] = useState<string>(new Date().toISOString().substring(0, 10));
  const [donorName, setDonorName] = useState<string>('');
  const [donorRelation, setDonorRelation] = useState<string>('PATERNAL_ANCESTOR');
  const [mode, setMode] = useState<string>('BANK_NEFT');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const loadData = () => {
    setLoading(true);
    setError(null);
    const ltcgVal = parseFloat(familyLtcg) || 0;
    const stcgVal = parseFloat(familyStcg) || 0;
    const divVal = parseFloat(familyDiv) || 0;

    fetchHufEvaluation(ltcgVal, stcgVal, divVal, kartaSlab)
      .then(res => {
        setData(res);
      })
      .catch(err => {
        setError(err?.message || 'Failed to evaluate HUF tax arbitrage.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [kartaSlab]);

  const handleSimulate = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const handleCreateInfusion = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) return;

    setSubmitting(true);
    try {
      await addHufCapitalInfusion({
        source_type: sourceType,
        amount: amt,
        transaction_date: txDate,
        donor_name: donorName.trim() || 'Ancestral Estate',
        donor_relation: donorRelation,
        mode,
        section_64_2_rationale: notes.trim()
      });
      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      notifyAppError(err?.message || 'Failed to record HUF capital infusion.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteInfusion = async (infusionId: string) => {
    if (!confirm('Are you sure you want to delete this HUF capital infusion entry?')) return;
    try {
      await deleteHufCapitalInfusion(infusionId);
      loadData();
    } catch (err: any) {
      notifyAppError(err?.message || 'Failed to delete infusion entry.');
    }
  };

  const profile = data?.huf_profile;
  const capSummary = data?.capital_summary;
  const arb = data?.tax_arbitrage_comparison;
  const infusions = data?.capital_infusions || [];

  return (
    <div className="huf-container">
      {/* ── Top Header & Actions ── */}
      <div className="huf-header">
        <div className="huf-header-left">
          <div className="huf-title-badge">
            <Users size={16} />
            <span>Family HUF Tax Split &amp; Multi-PAN Engine</span>
          </div>
          <h3>Hindu Undivided Family (HUF) Capital &amp; Income Redistribution</h3>
          <p className="huf-subtitle">
            Leverage Section 2(31) separate taxable person status for your family HUF.
            Double your Section 112A ₹1,25,000 LTCG exemption, utilize an independent ₹3,00,000 basic exemption limit,
            and maintain 100% immunity against Section 64(2) income clubbing.
          </p>
        </div>

        <div className="huf-header-actions">
          <a
            href={getHufCsvUrl()}
            download
            className="huf-btn huf-btn-secondary"
            title="Download CA-ready HUF Capital Ledger and Tax Split in CSV"
          >
            <Download size={15} />
            <span>Export HUF CSV</span>
          </a>

          <button
            className="huf-btn huf-btn-primary"
            onClick={() => setIsModalOpen(true)}
            title="Record an ancestral capital partition, bequest or gift into the HUF"
          >
            <Plus size={15} />
            <span>Add Capital Infusion</span>
          </button>
        </div>
      </div>

      {/* ── Simulation & Input Bar ── */}
      <form onSubmit={handleSimulate} className="huf-sim-bar">
        <div className="huf-sim-field">
          <label>Family Annual LTCG (INR):</label>
          <input
            type="number"
            step="25000"
            value={familyLtcg}
            onChange={(e) => setFamilyLtcg(e.target.value)}
            placeholder="e.g. 650000"
          />
        </div>

        <div className="huf-sim-field">
          <label>Family Annual STCG (INR):</label>
          <input
            type="number"
            step="25000"
            value={familyStcg}
            onChange={(e) => setFamilyStcg(e.target.value)}
            placeholder="e.g. 400000"
          />
        </div>

        <div className="huf-sim-field">
          <label>Family Annual Dividends (INR):</label>
          <input
            type="number"
            step="10000"
            value={familyDiv}
            onChange={(e) => setFamilyDiv(e.target.value)}
            placeholder="e.g. 250000"
          />
        </div>

        <div className="huf-sim-field">
          <label>Karta Personal Tax Slab:</label>
          <select value={kartaSlab} onChange={(e) => setKartaSlab(parseFloat(e.target.value))}>
            <option value="0.30">30% (+4% Cess = 31.2%)</option>
            <option value="0.20">20% (+4% Cess = 20.8%)</option>
            <option value="0.15">15% (+4% Cess = 15.6%)</option>
            <option value="0.39">39% (Highest Surcharge)</option>
          </select>
        </div>

        <button type="submit" className="huf-btn huf-btn-sim">
          <RefreshCw size={14} className={loading ? 'huf-spin' : ''} />
          <span>Recalculate Arbitrage</span>
        </button>
      </form>

      {error && (
        <div className="huf-alert huf-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="huf-loading-box">
          <RefreshCw size={28} className="huf-spin text-amber-400" />
          <span>Evaluating HUF capital ledgers, Section 64(2) clubbing status &amp; dual-exemption arbitrage...</span>
        </div>
      ) : data && profile && capSummary && arb ? (
        <>
          {/* ── Top Summary Scorecards (4 Cards) ── */}
          <div className="huf-kpis-grid">
            <div className="huf-kpi-card">
              <span className="huf-kpi-lbl">HUF Entity &amp; Capital</span>
              <span className="huf-kpi-val text-white font-mono">
                {formatCurrency(capSummary.total_huf_capital)}
              </span>
              <span className="huf-kpi-sub">
                <strong className="text-zinc-200">{profile.huf_name}</strong> (PAN: {profile.huf_pan})
              </span>
            </div>

            <div className="huf-kpi-card highlight-green">
              <span className="huf-kpi-lbl" style={{ color: '#34d399' }}>
                Annual Family Tax Saved
              </span>
              <span className="huf-kpi-val text-emerald-400 font-mono">
                {formatCurrency(arb.savings.total_annual_tax_saved)}
              </span>
              <span className="huf-kpi-sub">
                {arb.savings.percentage_tax_reduction}% reduction in family capital gains &amp; dividend tax
              </span>
            </div>

            <div className="huf-kpi-card highlight-cyan">
              <span className="huf-kpi-lbl" style={{ color: '#38bdf8' }}>
                Combined 112A LTCG Exemption
              </span>
              <span className="huf-kpi-val text-cyan-400 font-mono">
                {formatCurrency(data.statutory_benefits.total_family_112a_exemption)}
              </span>
              <span className="huf-kpi-sub">
                ₹1,25,000 (Individual) + ₹1,25,000 (HUF) dual exemptions utilized
              </span>
            </div>

            <div className="huf-kpi-card highlight-amber">
              <span className="huf-kpi-lbl" style={{ color: '#fbbf24' }}>
                Section 64(2) Clubbing Immunity
              </span>
              <span className="huf-kpi-val text-amber-400 font-mono">
                {capSummary.clubbing_compliance_score_pct}% Compliant
              </span>
              <span className="huf-kpi-sub">
                Ancestral / Will bequests: {formatCurrency(capSummary.non_clubbed_ancestral_capital)}
              </span>
            </div>
          </div>

          {/* ── Sub-Tabs Navigation ── */}
          <div className="huf-tabs-nav">
            <button
              type="button"
              className={`huf-tab-btn ${activeTab === 'ARBITRAGE' ? 'active' : ''}`}
              onClick={() => setActiveTab('ARBITRAGE')}
            >
              <TrendingUp size={14} />
              <span>Multi-PAN Tax Arbitrage Simulator</span>
            </button>

            <button
              type="button"
              className={`huf-tab-btn ${activeTab === 'CAPITAL_LEDGER' ? 'active' : ''}`}
              onClick={() => setActiveTab('CAPITAL_LEDGER')}
            >
              <Scale size={14} />
              <span>Capital Infusions &amp; Section 64(2) Audit ({infusions.length})</span>
            </button>

            <button
              type="button"
              className={`huf-tab-btn ${activeTab === 'PROFILE' ? 'active' : ''}`}
              onClick={() => setActiveTab('PROFILE')}
            >
              <Building size={14} />
              <span>HUF Profile, Coparceners &amp; Members</span>
            </button>
          </div>

          {/* ── TAB 1: Multi-PAN Tax Arbitrage Simulator ── */}
          {activeTab === 'ARBITRAGE' && (
            <div className="huf-tab-content">
              <div className="huf-arbitrage-grid">
                {/* Baseline Card */}
                <div className="huf-compare-card baseline">
                  <div className="huf-card-top">
                    <span className="badge">Scenario 1: Status Quo</span>
                    <h4>Without HUF (100% in Individual Hands)</h4>
                    <p>Only 1 single Section 112A ₹1,25,000 LTCG exemption; all dividends taxed at Karta's 30% slab.</p>
                  </div>

                  <div className="huf-metric-list">
                    <div className="huf-metric-row">
                      <span>Family Gross LTCG:</span>
                      <span className="font-mono">{formatCurrency(arb.baseline_no_huf.family_ltcg)}</span>
                    </div>
                    <div className="huf-metric-row">
                      <span>Exempt LTCG (1 PAN):</span>
                      <span className="font-mono text-emerald-400">-{formatCurrency(arb.baseline_no_huf.exempt_ltcg)}</span>
                    </div>
                    <div className="huf-metric-row">
                      <span>LTCG Tax @ 13%:</span>
                      <span className="font-mono text-rose-400">{formatCurrency(arb.baseline_no_huf.tax_ltcg)}</span>
                    </div>
                    <div className="huf-metric-row">
                      <span>STCG Tax @ 20.8%:</span>
                      <span className="font-mono text-rose-400">{formatCurrency(arb.baseline_no_huf.tax_stcg)}</span>
                    </div>
                    <div className="huf-metric-row">
                      <span>Dividend Tax @ 31.2%:</span>
                      <span className="font-mono text-rose-400">{formatCurrency(arb.baseline_no_huf.tax_dividends)}</span>
                    </div>
                  </div>

                  <div className="huf-card-footer">
                    <span>Total Family Tax Liability:</span>
                    <strong className="font-mono text-rose-400 text-lg">{formatCurrency(arb.baseline_no_huf.total_family_tax)}</strong>
                  </div>
                </div>

                {/* Optimized Card */}
                <div className="huf-compare-card optimized">
                  <div className="huf-card-top">
                    <span className="badge highlight">Scenario 2: HUF Split Active</span>
                    <h4>With Family HUF Entity (Optimal Split)</h4>
                    <p>Dual Section 112A exemptions (₹2,50,000); HUF dividends sheltered under ₹3,00,000 basic exemption limit.</p>
                  </div>

                  <div className="huf-metric-list">
                    <div className="huf-metric-row">
                      <span>Family Gross LTCG:</span>
                      <span className="font-mono">{formatCurrency(arb.optimized_with_huf.family_ltcg)}</span>
                    </div>
                    <div className="huf-metric-row">
                      <span>Exempt LTCG (2 PANs: Ind + HUF):</span>
                      <span className="font-mono text-emerald-400 font-bold">-{formatCurrency(arb.optimized_with_huf.exempt_ltcg)}</span>
                    </div>
                    <div className="huf-metric-row">
                      <span>LTCG Tax @ 13%:</span>
                      <span className="font-mono text-emerald-400">{formatCurrency(arb.optimized_with_huf.tax_ltcg)}</span>
                    </div>
                    <div className="huf-metric-row">
                      <span>STCG Tax @ 20.8%:</span>
                      <span className="font-mono text-emerald-400">{formatCurrency(arb.optimized_with_huf.tax_stcg)}</span>
                    </div>
                    <div className="huf-metric-row">
                      <span>Dividend Tax (HUF Sheltered):</span>
                      <span className="font-mono text-emerald-400">{formatCurrency(arb.optimized_with_huf.tax_dividends)}</span>
                    </div>
                  </div>

                  <div className="huf-card-footer highlight">
                    <div>
                      <span className="block text-xs text-emerald-300 font-semibold uppercase">Total Family Tax:</span>
                      <strong className="font-mono text-white text-lg">{formatCurrency(arb.optimized_with_huf.total_family_tax)}</strong>
                    </div>
                    <div className="text-right">
                      <span className="block text-xs text-emerald-300 font-semibold uppercase">Annual Tax Saved:</span>
                      <strong className="font-mono text-emerald-400 text-xl font-bold">+{formatCurrency(arb.savings.total_annual_tax_saved)}</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 2: Capital Infusions & Section 64(2) Audit ── */}
          {activeTab === 'CAPITAL_LEDGER' && (
            <div className="huf-tab-content">
              <div className="huf-section-card">
                <div className="huf-card-header">
                  <div className="huf-header-flex">
                    <div>
                      <h4>Capital Infusion &amp; Gift Ledger (Section 64(2) Clubbing Audit Trail)</h4>
                      <p className="huf-card-sub">
                        Ancestral partitions, testamentary bequests under registered Wills, and second-generation reinvested income
                        are 100% exempt from Section 64(2) clubbing into Karta's individual return.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="huf-table-wrap">
                  <table className="huf-table">
                    <thead>
                      <tr>
                        <th>Infusion ID</th>
                        <th className="text-center">Date</th>
                        <th>Source Category</th>
                        <th>Donor / Benefactor</th>
                        <th>Relationship</th>
                        <th className="text-right">Amount (INR)</th>
                        <th className="text-center">Section 64(2) Clubbing?</th>
                        <th>Statutory Audit Rationale</th>
                        <th className="text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {infusions.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="huf-empty-cell">
                            No capital infusions recorded yet. Click "Add Capital Infusion" to log ancestral property or gifts.
                          </td>
                        </tr>
                      ) : (
                        infusions.map((inf) => (
                          <tr key={inf.infusion_id} className={inf.clubbing_applicable ? 'huf-row-warning' : ''}>
                            <td className="font-mono text-xs text-zinc-400">{inf.infusion_id}</td>
                            <td className="text-center font-mono text-xs">{inf.transaction_date}</td>
                            <td className="font-semibold text-white">{inf.source_type?.replace(/_/g, ' ')}</td>
                            <td>{inf.donor_name}</td>
                            <td className="text-xs text-zinc-400">{inf.donor_relation?.replace(/_/g, ' ') || '-'}</td>
                            <td className="text-right font-mono font-bold text-white">
                              {formatCurrency(inf.amount)}
                            </td>
                            <td className="text-center">
                              {inf.clubbing_applicable ? (
                                <span className="huf-badge huf-badge-warning">Clubbed in Karta</span>
                              ) : (
                                <span className="huf-badge huf-badge-compliant">Exempt / Non-Clubbed</span>
                              )}
                            </td>
                            <td className="text-xs text-zinc-300">{inf.section_64_2_rationale}</td>
                            <td className="text-center">
                              <button
                                className="huf-action-icon"
                                onClick={() => handleDeleteInfusion(inf.infusion_id)}
                                title="Delete infusion record"
                              >
                                <Trash2 size={14} className="text-rose-400" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 3: HUF Profile & Coparceners Directory ── */}
          {activeTab === 'PROFILE' && (
            <div className="huf-tab-content">
              <div className="huf-section-card">
                <div className="huf-card-header">
                  <h4>HUF Entity Profile &amp; Banking Setup</h4>
                </div>
                <div className="huf-profile-grid">
                  <div className="huf-prof-item">
                    <span className="lbl">Entity Name:</span>
                    <span className="val font-bold text-white">{profile.huf_name}</span>
                  </div>
                  <div className="huf-prof-item">
                    <span className="lbl">HUF PAN:</span>
                    <span className="val font-mono text-cyan-400 font-bold">{profile.huf_pan}</span>
                  </div>
                  <div className="huf-prof-item">
                    <span className="lbl">Karta Name &amp; PAN:</span>
                    <span className="val">{profile.karta_name} ({profile.karta_pan})</span>
                  </div>
                  <div className="huf-prof-item">
                    <span className="lbl">Formation Date:</span>
                    <span className="val font-mono">{profile.formation_date}</span>
                  </div>
                  <div className="huf-prof-item">
                    <span className="lbl">Bank Account:</span>
                    <span className="val">{profile.bank_name} - {profile.bank_account_no}</span>
                  </div>
                  <div className="huf-prof-item">
                    <span className="lbl">Broker &amp; Demat:</span>
                    <span className="val">{profile.broker} (Demat: {profile.demat_account_no})</span>
                  </div>
                </div>
              </div>

              {/* Coparceners Table */}
              <div className="huf-section-card mt-4">
                <div className="huf-card-header">
                  <h4>Coparceners &amp; Family Members (Hindu Succession Act, 1956 amended 2005)</h4>
                  <p className="huf-card-sub">
                    Both sons and daughters are equal coparceners by birth with equal partition rights under the 2005 amendment.
                  </p>
                </div>

                <div className="huf-table-wrap">
                  <table className="huf-table">
                    <thead>
                      <tr>
                        <th>Family Member</th>
                        <th>Legal Capacity</th>
                        <th className="text-center">Birthright Coparcener?</th>
                        <th className="text-right">Partition Share %</th>
                        <th>Statutory Rights</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.coparceners.map((cop) => (
                        <tr key={cop.name}>
                          <td className="font-semibold text-white">{cop.name}</td>
                          <td className="text-xs text-amber-400 font-bold">{cop.relation?.replace(/_/g, ' ')}</td>
                          <td className="text-center font-bold text-emerald-400">Yes (Equal Coparcener)</td>
                          <td className="text-right font-mono font-bold text-cyan-400">{cop.share_pct}%</td>
                          <td className="text-xs text-zinc-300">Right to demand partition, right to manage (as Karta), equal ownership of ancestral assets</td>
                        </tr>
                      ))}
                      {profile.members.map((mem) => (
                        <tr key={mem.name}>
                          <td className="font-semibold text-white">{mem.name}</td>
                          <td className="text-xs text-purple-400 font-bold">{mem.relation?.replace(/_/g, ' ')}</td>
                          <td className="text-center text-zinc-400">No (Member by Marriage)</td>
                          <td className="text-right font-mono text-zinc-500">-</td>
                          <td className="text-xs text-zinc-300">{mem.notes || 'Entitled to maintenance from HUF funds and equal share on partition'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* ── Add Capital Infusion Modal ── */}
      {isModalOpen && (
        <div className="huf-modal-overlay">
          <div role="presentation" className="huf-modal-backdrop" onClick={() => setIsModalOpen(false)} />
          <div className="huf-modal-box">
            <div className="huf-modal-header">
              <div>
                <h4>Record HUF Capital Infusion / Gift</h4>
                <p>Ensure valid ancestral or gift documentation to maintain Section 64(2) clubbing immunity</p>
              </div>
              <button className="huf-modal-close" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateInfusion} className="huf-modal-form">
              <div className="huf-form-field">
                <label>Capital Source Category</label>
                <select value={sourceType} onChange={(e) => setSourceType(e.target.value)}>
                  <option value="ANCESTRAL_PARTITION">Ancestral Property / Family Partition (100% Exempt)</option>
                  <option value="WILL_BEQUEST">Testamentary Bequest under Will (100% Exempt)</option>
                  <option value="REINVESTED_ACCUMULATED_INCOME">Accumulated Income Reinvestment (Exempt - Premanand Ruling)</option>
                  <option value="GIFT_FROM_NON_MEMBER">Gift from Non-Member / Relative (Section 56(2)(x) Exempt)</option>
                  <option value="TRANSFER_FROM_KARTA_PERSONAL">Direct Transfer from Karta (Clubbed under Section 64(2))</option>
                </select>
              </div>

              <div className="huf-form-row">
                <div className="huf-form-field">
                  <label>Amount (INR)</label>
                  <input
                    type="number"
                    min="1000"
                    step="10000"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
                <div className="huf-form-field">
                  <label>Transaction Date</label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="huf-form-row">
                <div className="huf-form-field">
                  <label>Donor / Benefactor Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Grandfather Estate / Maternal Uncle"
                    required
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                  />
                </div>
                <div className="huf-form-field">
                  <label>Relationship with Karta/HUF</label>
                  <select value={donorRelation} onChange={(e) => setDonorRelation(e.target.value)}>
                    <option value="PATERNAL_ANCESTOR">Paternal Ancestor</option>
                    <option value="MATERNAL_RELATIVE">Maternal Relative</option>
                    <option value="NON_MEMBER_WELL_WISHER">Non-Member Relative</option>
                    <option value="SELF_GENERATED">Self-Generated HUF P&amp;L</option>
                    <option value="KARTA_PERSONAL">Karta Personal</option>
                  </select>
                </div>
              </div>

              <div className="huf-form-field">
                <label>Transfer Mode / Reference</label>
                <input
                  type="text"
                  placeholder="e.g. Bank NEFT / Registered Will Probate / Partition Deed #482"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                />
              </div>

              <div className="huf-form-field">
                <label>Notes / CA Audit Rationale</label>
                <input
                  type="text"
                  placeholder="e.g. Received under family settlement deed; deed registered in sub-registrar office"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="huf-modal-footer">
                <button type="button" className="huf-btn-cancel" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="huf-btn-submit" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Capital Infusion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
