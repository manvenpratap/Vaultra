import React, { useState, useMemo } from 'react';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { useAnimatedCounter } from '../../hooks/useAnimatedCounter';
import { playMicroTickSound, playOrderFillSound } from '../../utils/soundService';
import './TaxLossCascade.css';

interface TaxLossCascadeProps {
  summary?: any;
  opportunities?: any[];
}

export const TaxLossCascade: React.FC<TaxLossCascadeProps> = ({
  summary,
  opportunities = [],
}) => {
  // Candidate lot IDs (default: select all opportunities)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    return new Set(opportunities.map((o, i) => o.id || `${o.symbol}-${i}`));
  });

  // Statutory Tax Calculations under Indian Income Tax Act (Sections 70 & 74)
  const realizedStcg = summary?.total_realized_stcg || 145000;
  const realizedLtcg = summary?.total_realized_ltcg || 280000;

  // Baseline statutory taxes (STCG @ 20%, LTCG @ 12.5% above ₹1.25L exemption)
  const baselineStcgTax = Math.max(0, realizedStcg) * 0.20;
  const ltcgExemption = 125000;
  const baselineLtcgTax = Math.max(0, realizedLtcg - ltcgExemption) * 0.125;
  const grossTaxLiability = baselineStcgTax + baselineLtcgTax;

  // Calculate selected harvested losses
  const { harvestedStcl, harvestedLtcl, selectedLotsCount } = useMemo(() => {
    let stcl = 0;
    let ltcl = 0;
    let count = 0;

    opportunities.forEach((opp, idx) => {
      const id = opp.id || `${opp.symbol}-${idx}`;
      if (selectedIds.has(id)) {
        count++;
        const loss = Math.abs(opp.unrealized_loss || opp.loss || 0);
        if (opp.gain_type === 'STCL' || opp.holding_type === 'ST') {
          stcl += loss;
        } else {
          ltcl += loss;
        }
      }
    });

    return { harvestedStcl: stcl, harvestedLtcl: ltcl, selectedLotsCount: count };
  }, [opportunities, selectedIds]);

  // Section 70/74 Set-off Waterfall:
  // 1. STCL offsets STCG first, then remaining offsets LTCG
  const postStcg = Math.max(0, realizedStcg - harvestedStcl);
  const remainingStcl = Math.max(0, harvestedStcl - realizedStcg);

  // 2. LTCL offsets LTCG only, plus any remaining STCL
  const totalLtcgOffset = harvestedLtcl + remainingStcl;
  const taxableLtcgAfterOffset = Math.max(0, realizedLtcg - totalLtcgOffset);
  const postLtcg = Math.max(0, taxableLtcgAfterOffset - ltcgExemption);

  // Net Tax Post-Harvest
  const netStcgTax = postStcg * 0.20;
  const netLtcgTax = postLtcg * 0.125;
  const netTaxLiability = netStcgTax + netLtcgTax;
  const instantTaxSaved = Math.max(0, grossTaxLiability - netTaxLiability);

  const animTaxSaved = useAnimatedCounter(instantTaxSaved, 380);
  const animNetTax = useAnimatedCounter(netTaxLiability, 380);

  // Toggle single lot
  const handleToggleLot = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
    playMicroTickSound();
  };

  const handleSelectAll = () => {
    setSelectedIds(new Set(opportunities.map((o, i) => o.id || `${o.symbol}-${i}`)));
    playOrderFillSound();
  };

  const handleClearAll = () => {
    setSelectedIds(new Set());
    playMicroTickSound();
  };

  return (
    <div className="tax-cascade-card">
      {/* Header */}
      <div className="tax-cascade-header">
        <div className="tax-cascade-title-group">
          <ShieldCheck size={18} color="var(--profit-green)" />
          <div>
            <h4 className="tax-cascade-title">
              Section 70/74 Tax-Harvesting Loss Cascade Matrix
            </h4>
            <span className="tax-cascade-subtitle">
              Interactive statutory capital loss set-off · STCG (20%) &amp; LTCG (12.5% above ₹1.25L)
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            className="spectra-preset-chip"
            onClick={handleSelectAll}
            style={{ fontSize: '11px', padding: '4px 10px' }}
          >
            Select All ({opportunities.length})
          </button>
          <button
            type="button"
            className="spectra-preset-chip"
            onClick={handleClearAll}
            style={{ fontSize: '11px', padding: '4px 10px' }}
          >
            Clear All
          </button>
        </div>
      </div>

      {/* Waterfall Offset Grid */}
      <div className="tax-cascade-waterfall">
        {/* Bucket 1: Realized Gains */}
        <div className="tax-bucket-box">
          <div className="tax-bucket-title">1. Realized Gains (FY 2025-26)</div>
          <div className="tax-metric-row mono">
            <span className="tax-metric-lbl">Realized STCG (20%):</span>
            <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(realizedStcg)}</strong>
          </div>
          <div className="tax-metric-row mono">
            <span className="tax-metric-lbl">Realized LTCG (12.5%):</span>
            <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(realizedLtcg)}</strong>
          </div>
          <div className="tax-metric-row mono" style={{ borderTop: '1px dashed var(--border-subtle)', paddingTop: '6px' }}>
            <span className="tax-metric-lbl">Gross Tax Liability:</span>
            <strong style={{ color: 'var(--loss-red)' }}>{formatCurrency(grossTaxLiability)}</strong>
          </div>
        </div>

        {/* Center: Cascade Waterfall Bridge */}
        <div className="tax-bridge-column">
          <span className="mono" style={{ fontSize: '10px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
            SET-OFF
          </span>
          <ArrowRight size={22} color="var(--accent-cyan)" />
          <span className="mono" style={{ fontSize: '10px', color: 'var(--profit-green)', fontWeight: 700 }}>
            SEC 70/74
          </span>
        </div>

        {/* Bucket 2: Available Loss Shield Lots */}
        <div className="tax-bucket-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="tax-bucket-title">2. Loss Shield Lots ({selectedLotsCount} Active)</div>
            <span className="mono text-emerald" style={{ fontSize: '11px', fontWeight: 700 }}>
              Shield: {formatCurrency(harvestedStcl + harvestedLtcl)}
            </span>
          </div>

          <div className="tax-lot-chip-list">
            {opportunities.length === 0 ? (
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                No unrealized loss lots available for harvesting.
              </span>
            ) : (
              opportunities.map((opp, idx) => {
                const id = opp.id || `${opp.symbol}-${idx}`;
                const isSelected = selectedIds.has(id);
                const loss = Math.abs(opp.unrealized_loss || opp.loss || 0);

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleToggleLot(id)}
                    className={`tax-lot-pill ${isSelected ? 'selected' : ''}`}
                    title={`Click to ${isSelected ? 'exclude' : 'include'} ${opp.symbol} in tax harvesting`}
                  >
                    <span>{isSelected ? '✓' : '+'}</span>
                    <strong>{opp.symbol}</strong>
                    <span className="mono text-rose">-{formatCurrency(loss)}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Tax Savings Summary Banner */}
      <div className="tax-savings-banner">
        <div>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Instant Statutory Tax Saved
          </span>
          <div className="tax-savings-num mono">
            {formatCurrency(Math.round(animTaxSaved))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
          <div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Original Tax Due: </span>
            <strong className="mono" style={{ color: 'var(--loss-red)', marginLeft: '4px' }}>
              {formatCurrency(grossTaxLiability)}
            </strong>
          </div>

          <div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Post-Harvest Net Due: </span>
            <strong className="mono" style={{ color: 'var(--profit-green)', marginLeft: '4px' }}>
              {formatCurrency(Math.round(animNetTax))}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
};
