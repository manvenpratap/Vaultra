import React, { useState, useMemo } from 'react';
import { 
  PieChart, 
  RotateCcw, 
  Equal, 
  Save, 
  CheckCircle2, 
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Scale
} from 'lucide-react';
import { Account } from '../types';
import { BrokerLogo } from './BrokerLogo';
import { formatCurrency } from '../utils/formatters';
import './FamilyRebalancingSection.css';

export const ACCOUNT_PALETTE = [
  '#38bdf8', // Sky / Cyan
  '#a855f7', // Purple / Lavender
  '#34d399', // Emerald / Mint
  '#fbbf24', // Amber / Gold
  '#f43f5e', // Rose / Coral
  '#818cf8', // Indigo / Periwinkle
  '#2dd4bf', // Teal
  '#ec4899', // Fuchsia
];

export interface FamilyRebalancingSectionProps {
  accounts: Account[];
  totalHoldingsValue: number;
  targetWeights: Record<string, number>;
  totalTargetSum: number;
  isTargetSumValid: boolean;
  isSavingTargets: boolean;
  onResetToHoldings: () => void;
  onEqualize: () => void;
  onTargetWeightChange: (accId: string, value: number) => void;
  onSaveTargets: () => void;
}

export const FamilyRebalancingSection: React.FC<FamilyRebalancingSectionProps> = ({
  accounts,
  totalHoldingsValue,
  targetWeights,
  totalTargetSum,
  isTargetSumValid,
  isSavingTargets,
  onResetToHoldings,
  onEqualize,
  onTargetWeightChange,
  onSaveTargets
}) => {
  const [hoveredAccountId, setHoveredAccountId] = useState<string | null>(null);

  // Compute total capital turnover/inflow needed to achieve rebalance target
  const { totalInflowCapital, totalTrimCapital } = useMemo(() => {
    let inflow = 0;
    let trim = 0;
    accounts.forEach(acc => {
      const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
      const targetPct = targetWeights[acc.id] ?? currentPct;
      const currentVal = acc.holdingsValue || 0;
      const targetVal = (targetPct / 100) * totalHoldingsValue;
      const delta = targetVal - currentVal;
      if (delta > 0) inflow += delta;
      else trim += Math.abs(delta);
    });
    return { totalInflowCapital: inflow, totalTrimCapital: trim };
  }, [accounts, targetWeights, totalHoldingsValue]);

  if (accounts.length === 0) return null;

  return (
    <section className="family-rebalance-section" aria-label="Family Holdings Allocation & Consolidated Rebalancing">
      {/* ── Section Header ── */}
      <div className="rebalance-header-row">
        <div className="rebalance-title-group">
          <h3 className="rebalance-section-title">
            <PieChart size={18} className="title-icon" /> Family Holdings Allocation & Rebalancing Matrix
          </h3>
          <p className="rebalance-subtitle-desc">
            Live weights reflect real holdings across connected vaults. Calibrate target weights to rebalance pro-rata capital distribution across accounts.
          </p>
        </div>

        {/* Status Pill & Action Buttons */}
        <div className="rebalance-header-actions">
          <div 
            className={`rebalance-status-pill ${isTargetSumValid ? 'valid' : 'invalid'}`}
            title={isTargetSumValid ? "Target allocations sum to 100.0%" : "Allocations must sum to exactly 100%"}
          >
            {isTargetSumValid ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
            <span>Target Sum: {totalTargetSum.toFixed(1)}% {isTargetSumValid ? '✓' : '(Must sum to 100%)'}</span>
          </div>

          <div className="rebalance-actions-group">
            <button 
              type="button" 
              className="rebalance-btn rebalance-btn-secondary" 
              onClick={onResetToHoldings}
              title="Reset target weights to match exact current holdings breakdown"
            >
              <RotateCcw size={13} /> Match Holdings
            </button>
            <button 
              type="button" 
              className="rebalance-btn rebalance-btn-secondary" 
              onClick={onEqualize}
              title="Distribute 100% target equally across all family vaults"
            >
              <Equal size={13} /> Equalize (1/N)
            </button>
            <button 
              type="button" 
              className="rebalance-btn rebalance-btn-primary" 
              onClick={onSaveTargets}
              disabled={!isTargetSumValid || isSavingTargets}
              title="Persist target rebalancing allocation to secure store"
            >
              <Save size={13} /> {isSavingTargets ? 'Saving...' : 'Save Rebalance Targets'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Synchronized Dual-Spectrum Allocation Ribbon ── */}
      <div className="rebalance-spectra-card">
        <div className="spectra-card-top">
          <span className="spectra-card-title">
            <Scale size={14} /> Allocation Spectra Comparison
          </span>
          <span className="spectra-total-val">
            Total Assets: {formatCurrency(totalHoldingsValue)}
          </span>
        </div>

        <div className="spectra-bars-container">
          {/* Current Breakdown Track */}
          <div className="spectrum-row">
            <div className="spectrum-label-row">
              <span className="spectrum-label">Current Live Holdings Breakdown</span>
              <span className="spectrum-meta">Live Stock + MF Assets</span>
            </div>
            <div className="spectrum-track" role="img" aria-label="Current holdings breakdown spectrum">
              {accounts.map((acc, i) => {
                const color = ACCOUNT_PALETTE[i % ACCOUNT_PALETTE.length];
                const pct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
                if (pct <= 0) return null;
                return (
                  <div
                    key={`curr-${acc.id}`}
                    className="spectrum-segment"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: color,
                      opacity: hoveredAccountId === null || hoveredAccountId === acc.id ? 1 : 0.4
                    }}
                    onMouseEnter={() => setHoveredAccountId(acc.id)}
                    onMouseLeave={() => setHoveredAccountId(null)}
                    title={`${acc.label}: ${pct.toFixed(1)}% (${formatCurrency(acc.holdingsValue || 0)})`}
                  >
                    {pct >= 7 ? `${acc.label} (${pct.toFixed(0)}%)` : ''}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Target Breakdown Track */}
          <div className="spectrum-row">
            <div className="spectrum-label-row">
              <span className="spectrum-label">Target Rebalancing Weights</span>
              <span className="spectrum-meta">
                {isTargetSumValid ? 'Target 100.0% Aligned' : `Current Sum: ${totalTargetSum.toFixed(1)}%`}
              </span>
            </div>
            <div className="spectrum-track" role="img" aria-label="Target rebalancing weights spectrum">
              {accounts.map((acc, i) => {
                const color = ACCOUNT_PALETTE[i % ACCOUNT_PALETTE.length];
                const targetPct = targetWeights[acc.id] ?? (acc.holdingsAllocationPct || 0);
                if (targetPct <= 0) return null;
                const targetVal = (targetPct / 100) * totalHoldingsValue;
                return (
                  <div
                    key={`target-${acc.id}`}
                    className="spectrum-segment"
                    style={{
                      width: `${targetPct}%`,
                      backgroundColor: color,
                      opacity: hoveredAccountId === null || hoveredAccountId === acc.id ? 1 : 0.4
                    }}
                    onMouseEnter={() => setHoveredAccountId(acc.id)}
                    onMouseLeave={() => setHoveredAccountId(null)}
                    title={`${acc.label} Target: ${targetPct.toFixed(1)}% (Projected ${formatCurrency(targetVal)})`}
                  >
                    {targetPct >= 7 ? `${acc.label} (${targetPct.toFixed(0)}%)` : ''}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Interactive Legend Row */}
        <div className="spectrum-legend-row">
          {accounts.map((acc, i) => {
            const color = ACCOUNT_PALETTE[i % ACCOUNT_PALETTE.length];
            const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
            const targetPct = targetWeights[acc.id] ?? currentPct;
            return (
              <div 
                key={`legend-${acc.id}`}
                className="legend-item"
                onMouseEnter={() => setHoveredAccountId(acc.id)}
                onMouseLeave={() => setHoveredAccountId(null)}
                style={{ cursor: 'pointer' }}
              >
                <span className="legend-dot" style={{ backgroundColor: color }} />
                <span>{acc.label}:</span>
                <strong className="mono">{currentPct.toFixed(1)}%</strong>
                <span style={{ opacity: 0.6 }}>→</span>
                <strong className="mono" style={{ color: color }}>{targetPct.toFixed(1)}%</strong>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Institutional Allocation Matrix Table ── */}
      <div className="rebalance-matrix-wrapper">
        <table className="rebalance-matrix-table" role="table" aria-label="Family Account Allocation Ledger">
          <thead>
            <tr>
              <th scope="col" style={{ width: '22%' }}>Vault Account</th>
              <th scope="col" style={{ width: '16%' }}>Current Holdings</th>
              <th scope="col" style={{ width: '32%' }}>Target Rebalance Weight</th>
              <th scope="col" style={{ width: '16%' }}>Projected Capital</th>
              <th scope="col" style={{ width: '14%' }}>Rebalance Drift</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((acc, i) => {
              const color = ACCOUNT_PALETTE[i % ACCOUNT_PALETTE.length];
              const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
              const targetPct = targetWeights[acc.id] ?? currentPct;
              const drift = Number((targetPct - currentPct).toFixed(1));
              const isOver = drift < -0.5;
              const isUnder = drift > 0.5;
              const currentVal = acc.holdingsValue || 0;
              const targetVal = (targetPct / 100) * totalHoldingsValue;
              const capitalDelta = targetVal - currentVal;
              const isHighlighted = hoveredAccountId === acc.id;

              return (
                <tr 
                  key={acc.id} 
                  className={`rebalance-matrix-row ${isHighlighted ? 'highlighted' : ''}`}
                  onMouseEnter={() => setHoveredAccountId(acc.id)}
                  onMouseLeave={() => setHoveredAccountId(null)}
                >
                  {/* Vault Account Cell */}
                  <td>
                    <div className="matrix-vault-cell">
                      <div className="vault-color-accent-bar" style={{ backgroundColor: color }} />
                      <div className="vault-details">
                        <div className="vault-name-row">
                          <span className="vault-name">{acc.label}</span>
                          <BrokerLogo broker={acc.broker} size="xs" />
                        </div>
                        <span className="vault-broker-sub">
                          {acc.broker?.toUpperCase()} · {acc.userId || acc.id}
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Current Holdings & Weight */}
                  <td>
                    <div className="matrix-metric-primary">
                      {currentPct.toFixed(1)}%
                    </div>
                    <div className="matrix-metric-sub">
                      {formatCurrency(currentVal)}
                    </div>
                  </td>

                  {/* Interactive Target Modifier & Slider */}
                  <td>
                    <div className="matrix-target-controls">
                      <input
                        type="range"
                        min="0.0"
                        max="100.0"
                        step="0.5"
                        value={targetPct}
                        onChange={e => onTargetWeightChange(acc.id, parseFloat(e.target.value))}
                        className="matrix-slider-track"
                        style={{ accentColor: color }}
                        aria-label={`Target allocation slider for ${acc.label}`}
                      />
                      <div className="matrix-input-group">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          value={targetPct}
                          onChange={e => onTargetWeightChange(acc.id, parseFloat(e.target.value))}
                          className="matrix-number-input"
                          style={{ borderColor: isHighlighted ? color : undefined }}
                          aria-label={`Target percentage for ${acc.label}`}
                        />
                        <span className="matrix-percent-unit">%</span>
                      </div>
                    </div>
                  </td>

                  {/* Projected Target Capital */}
                  <td>
                    <div className="matrix-metric-primary">
                      {formatCurrency(targetVal)}
                    </div>
                    <div className="matrix-metric-sub" style={{ 
                      color: capitalDelta > 500 ? 'var(--profit-green)' : (capitalDelta < -500 ? 'var(--accent-amber)' : 'var(--text-muted)')
                    }}>
                      {capitalDelta > 0 ? `+${formatCurrency(capitalDelta)}` : formatCurrency(capitalDelta)}
                    </div>
                  </td>

                  {/* Rebalance Drift Directive */}
                  <td>
                    {isUnder && (
                      <span className="drift-badge inflow" title="Capital inflow target required to achieve target weight">
                        <TrendingUp size={12} /> +{drift.toFixed(1)}% Inflow
                      </span>
                    )}
                    {isOver && (
                      <span className="drift-badge trim" title="Capital trim/harvest target to align with portfolio weight">
                        <TrendingDown size={12} /> {drift.toFixed(1)}% Trim
                      </span>
                    )}
                    {!isUnder && !isOver && (
                      <span className="drift-badge aligned" title="Vault weight is balanced within 0.5% threshold">
                        <CheckCircle2 size={12} /> Balanced
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* ── Summary Footer Strip ── */}
        <div className="matrix-summary-footer">
          <div className="summary-stat-item">
            <span className="summary-stat-label">Connected Vaults:</span>
            <span className="summary-stat-value">{accounts.length} Accounts</span>
          </div>
          <div className="summary-stat-item">
            <span className="summary-stat-label">Total Portfolio Assets:</span>
            <span className="summary-stat-value highlight">{formatCurrency(totalHoldingsValue)}</span>
          </div>
          <div className="summary-stat-item">
            <span className="summary-stat-label">Target Weight Sum:</span>
            <span className={`summary-stat-value ${isTargetSumValid ? 'green' : 'amber'}`}>
              {totalTargetSum.toFixed(1)}% / 100.0%
            </span>
          </div>
          <div className="summary-stat-item">
            <span className="summary-stat-label">Inflow Needed:</span>
            <span className="summary-stat-value green">
              {formatCurrency(totalInflowCapital)}
            </span>
          </div>
          <div className="summary-stat-item">
            <span className="summary-stat-label">Harvest / Trim:</span>
            <span className="summary-stat-value amber">
              {formatCurrency(totalTrimCapital)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
