import React, { useState, useEffect, useRef, useMemo } from 'react';
import * as d3 from 'd3';
import {
  Calendar,
  AlertCircle,
  Plus,
  Trash2,
  Download,
  RefreshCw,
  Clock,
  ArrowRight,
  X
} from 'lucide-react';
import {
  fetchAdvanceTaxCompliance,
  logAdvanceTaxChallan,
  deleteAdvanceTaxChallan,
  getAdvanceTaxCsvUrl,
  AdvanceTaxComplianceResult,
  AdvanceTaxInstallmentDetail
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './AdvanceTaxComplianceView.css';
import { notifyAppError } from '../../context/AppModalContext';

type StackKey = 'paidWithinDue' | 'shortfall' | 'excessPaid';

interface QuarterStackRow {
  quarter: string;
  statutory_pct: number;
  deadline_label: string;
  required_cumulative_amount: number;
  cumulative_paid_amount: number;
  paidWithinDue: number;
  shortfall: number;
  excessPaid: number;
  inst: AdvanceTaxInstallmentDetail;
}

const formatCompactInr = (val: number): string => {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(1)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(0)}K`;
  return `${sign}₹${Math.round(abs)}`;
};

interface AdvanceTaxComplianceViewProps {
  fy: string;
  accountId?: string;
}

export const AdvanceTaxComplianceView: React.FC<AdvanceTaxComplianceViewProps> = ({
  fy,
  accountId = 'ALL'
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<AdvanceTaxComplianceResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Modal for logging challan
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formQuarter, setFormQuarter] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>('Q4');
  const [formDate, setFormDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [formAmount, setFormAmount] = useState<string>('');
  const [formBsr, setFormBsr] = useState<string>('0510012');
  const [formChallanNo, setFormChallanNo] = useState<string>('08192');
  const [formBank, setFormBank] = useState<string>('HDFC Bank Ltd');
  const [formNotes, setFormNotes] = useState<string>('');

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchAdvanceTaxCompliance(fy, accountId)
      .then(res => {
        setData(res);
      })
      .catch(err => {
        setError(err?.message || 'Failed to compute advance tax compliance.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [fy, accountId]);

  const handleCreateChallan = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(formAmount);
    if (isNaN(amt) || amt <= 0) return;

    setSubmitting(true);
    try {
      await logAdvanceTaxChallan({
        financial_year: fy,
        quarter: formQuarter,
        tender_date: formDate,
        amount_paid: amt,
        bsr_code: formBsr.trim(),
        challan_no: formChallanNo.trim(),
        bank_name: formBank.trim(),
        notes: formNotes.trim(),
        taxpayer_pan: '',
        taxpayer_name: 'Manvendra Pratap Singh',
      });
      setIsModalOpen(false);
      setFormAmount('');
      setFormNotes('');
      loadData();
    } catch (err: any) {
      notifyAppError(err?.message || 'Failed to record challan');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteChallan = async (challanId: string) => {
    if (!confirm('Are you sure you want to delete this challan receipt?')) return;
    try {
      await deleteAdvanceTaxChallan(challanId);
      loadData();
    } catch (err: any) {
      notifyAppError(err?.message || 'Failed to delete challan');
    }
  };

  const summary = data?.summary;
  const upcoming = data?.upcoming_installment;
  const compliancePct = summary?.compliance_pct || 0;
  const isCompliant = compliancePct >= 90;

  // ── D3 Quarterly Installment Tracker State & Data ──
  const trackerWrapRef = useRef<HTMLDivElement | null>(null);
  const trackerSvgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredInstallment, setHoveredInstallment] = useState<{
    inst: AdvanceTaxInstallmentDetail;
    x: number;
    y: number;
  } | null>(null);

  const stackRows = useMemo<QuarterStackRow[]>(() => {
    const installments = data?.installments ?? [];
    if (installments.length === 0) return [];
    const hasRealActivity = installments.some(
      (inst) =>
        inst.required_cumulative_amount > 0 ||
        inst.cumulative_paid_amount > 0 ||
        inst.quarter_paid_amount > 0
    );
    if (!hasRealActivity) return [];

    return installments.map((inst) => {
      const due = Math.max(0, inst.required_cumulative_amount);
      const paid = Math.max(0, inst.cumulative_paid_amount);
      const paidWithinDue = Math.min(paid, due);
      const shortfall = Math.max(0, due - paidWithinDue);
      const excessPaid = Math.max(0, paid - due);
      return {
        quarter: inst.quarter,
        statutory_pct: inst.statutory_pct,
        deadline_label: inst.deadline_label,
        required_cumulative_amount: due,
        cumulative_paid_amount: paid,
        paidWithinDue,
        shortfall,
        excessPaid,
        inst,
      };
    });
  }, [data]);

  useEffect(() => {
    const svgEl = trackerSvgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (stackRows.length === 0) return;

    const width = 760;
    const height = 280;
    const margin = { top: 30, right: 24, bottom: 48, left: 74 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3
      .scaleBand<string>()
      .domain(stackRows.map((d) => d.quarter))
      .range([0, innerWidth])
      .padding(0.38);

    const maxAmount =
      d3.max(stackRows, (d) =>
        Math.max(d.required_cumulative_amount, d.cumulative_paid_amount)
      ) ?? 0;

    const yScale = d3
      .scaleLinear()
      .domain([0, maxAmount > 0 ? maxAmount * 1.18 : 1])
      .nice()
      .range([innerHeight, 0]);

    // Gridlines
    const yTicks = yScale.ticks(4);
    g.append('g')
      .attr('class', 'adv-d3-grid')
      .selectAll('line')
      .data(yTicks)
      .join('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', 'var(--border-subtle, rgba(255, 255, 255, 0.08))')
      .attr('stroke-dasharray', '3,3');

    // Y Axis
    const yAxis = d3
      .axisLeft(yScale)
      .ticks(4)
      .tickFormat((d) => formatCompactInr(Number(d)));

    const yAxisG = g.append('g').attr('class', 'adv-d3-axis').call(yAxis);
    yAxisG.selectAll('path, line').attr('stroke', 'var(--border-subtle, rgba(255, 255, 255, 0.12))');
    yAxisG
      .selectAll('text')
      .attr('fill', 'var(--text-secondary, #a1a1aa)')
      .attr('font-size', '11px')
      .attr('font-family', 'var(--font-mono, monospace)');

    // X Axis
    const xAxis = d3.axisBottom(xScale).tickSizeOuter(0);
    const xAxisG = g
      .append('g')
      .attr('class', 'adv-d3-axis')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis);
    xAxisG.selectAll('path, line').attr('stroke', 'var(--border-subtle, rgba(255, 255, 255, 0.12))');
    xAxisG.selectAll('text').remove();

    // Custom X labels (Quarter + Due Date)
    stackRows.forEach((row) => {
      const bandX = (xScale(row.quarter) ?? 0) + xScale.bandwidth() / 2;
      const labelG = xAxisG.append('g').attr('transform', `translate(${bandX}, 16)`);
      labelG
        .append('text')
        .attr('text-anchor', 'middle')
        .attr('fill', 'var(--text-primary, #f4f4f5)')
        .attr('font-size', '12px')
        .attr('font-weight', '700')
        .text(`${row.quarter} (${row.statutory_pct}%)`);
      labelG
        .append('text')
        .attr('y', 15)
        .attr('text-anchor', 'middle')
        .attr('fill', 'var(--text-muted, #71717a)')
        .attr('font-size', '10.5px')
        .text(row.deadline_label);
    });

    // Stack generator
    const stackGen = d3
      .stack<QuarterStackRow, StackKey>()
      .keys(['paidWithinDue', 'shortfall', 'excessPaid']);

    const series = stackGen(stackRows);

    const seriesColors: Record<StackKey, string> = {
      paidWithinDue: 'var(--profit-green, #10b981)',
      shortfall: 'var(--accent-amber, #f59e0b)',
      excessPaid: 'var(--accent-cyan, #38bdf8)',
    };

    const seriesOpacity: Record<StackKey, number> = {
      paidWithinDue: 0.9,
      shortfall: 0.35,
      excessPaid: 0.85,
    };

    // Stacked bars
    const layers = g
      .selectAll<SVGGElement, d3.Series<QuarterStackRow, StackKey>>('g.adv-stack-layer')
      .data(series)
      .join('g')
      .attr('class', 'adv-stack-layer')
      .attr('fill', (d) => seriesColors[d.key])
      .attr('fill-opacity', (d) => seriesOpacity[d.key]);

    layers
      .selectAll<SVGRectElement, d3.SeriesPoint<QuarterStackRow>>('rect')
      .data((d) => d)
      .join('rect')
      .attr('x', (d) => xScale(d.data.quarter) ?? 0)
      .attr('width', xScale.bandwidth())
      .attr('y', (d) => yScale(d[1]))
      .attr('height', (d) => Math.max(0, yScale(d[0]) - yScale(d[1])))
      .attr('rx', 3);

    // Statutory milestone cap lines & percentage labels
    const milestoneG = g.append('g').attr('class', 'adv-d3-milestones');
    stackRows.forEach((row) => {
      const bx = xScale(row.quarter) ?? 0;
      const bw = xScale.bandwidth();
      const targetY = yScale(row.required_cumulative_amount);

      milestoneG
        .append('line')
        .attr('x1', bx - 5)
        .attr('x2', bx + bw + 5)
        .attr('y1', targetY)
        .attr('y2', targetY)
        .attr('stroke', 'var(--text-primary, #f4f4f5)')
        .attr('stroke-width', 1.75)
        .attr('stroke-dasharray', '4,2');

      const labelY = Math.min(
        targetY,
        yScale(Math.max(row.required_cumulative_amount, row.cumulative_paid_amount))
      ) - 8;

      milestoneG
        .append('text')
        .attr('x', bx + bw / 2)
        .attr('y', Math.max(-10, labelY))
        .attr('text-anchor', 'middle')
        .attr('fill', 'var(--text-secondary, #a1a1aa)')
        .attr('font-size', '10.5px')
        .attr('font-family', 'var(--font-mono, monospace)')
        .text(`${row.statutory_pct}% · ${formatCompactInr(row.required_cumulative_amount)}`);
    });

    // Hover highlight & hit targets
    const highlightRect = g
      .append('rect')
      .attr('y', 0)
      .attr('height', innerHeight)
      .attr('rx', 6)
      .attr('fill', 'var(--text-primary, #f4f4f5)')
      .attr('fill-opacity', 0.05)
      .style('pointer-events', 'none')
      .style('opacity', 0);

    g.selectAll<SVGRectElement, QuarterStackRow>('rect.adv-d3-hit')
      .data(stackRows)
      .join('rect')
      .attr('class', 'adv-d3-hit')
      .attr('x', (d) => (xScale(d.quarter) ?? 0) - 8)
      .attr('y', 0)
      .attr('width', xScale.bandwidth() + 16)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .style('cursor', 'pointer')
      .on('mouseenter', function (_event, d) {
        highlightRect
          .attr('x', (xScale(d.quarter) ?? 0) - 6)
          .attr('width', xScale.bandwidth() + 12)
          .style('opacity', 1);
      })
      .on('mousemove', function (event, d) {
        const wrap = trackerWrapRef.current;
        if (!wrap) return;
        const [px, py] = d3.pointer(event, wrap);
        setHoveredInstallment({ inst: d.inst, x: px, y: py });
      })
      .on('mouseleave', function () {
        highlightRect.style('opacity', 0);
        setHoveredInstallment(null);
      });
  }, [stackRows]);

  return (
    <div className="adv-tax-container">
      {/* ── Top Header & Actions ── */}
      <div className="adv-header">
        <div className="adv-header-left">
          <div className="adv-title-badge">
            <Clock size={16} className="text-amber-400" />
            <span>Section 234C &amp; 234B Statutory Calendar</span>
          </div>
          <h3>Quarterly Advance Tax Compliance &amp; Challan Tracker</h3>
          <p className="adv-subtitle">
            Log ITNS 280 / TIN 2.0 payment challans, verify 4-quarter statutory installments (15%, 45%, 75%, 100%),
            and eliminate Section 234C and Section 234B deferment interest liabilities.
          </p>
        </div>

        <div className="adv-header-actions">
          <button
            className="adv-btn adv-btn-primary"
            onClick={() => setIsModalOpen(true)}
            title="Log official ITNS 280 payment receipt"
          >
            <Plus size={15} />
            <span>Log ITNS 280 Challan</span>
          </button>

          <a
            href={getAdvanceTaxCsvUrl(fy, accountId)}
            download
            className="adv-btn adv-btn-secondary"
            title="Download Section 234C advance tax schedule in CSV"
          >
            <Download size={15} />
            <span>Export 234C CSV</span>
          </a>
        </div>
      </div>

      {error && (
        <div className="adv-alert adv-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="adv-loading-box">
          <RefreshCw size={28} className="adv-spin text-amber-400" />
          <span>Computing statutory advance tax installments &amp; interest obligations...</span>
        </div>
      ) : data ? (
        <>
          {/* ── Compliance Meter & Overview Scorecard ── */}
          <div className="adv-meter-banner">
            <div className="adv-meter-col">
              <div className="adv-meter-circle">
                <span className="adv-meter-pct">{compliancePct}%</span>
                <span className="adv-meter-sub">{isCompliant ? 'COMPLIANT' : 'DEFICIT'}</span>
              </div>
              <div className="adv-meter-info">
                <span className="adv-label">Advance Tax Coverage</span>
                <div className="adv-progress-bar">
                  <div
                    className={`adv-progress-fill ${isCompliant ? 'fill-green' : 'fill-amber'}`}
                    style={{ width: `${Math.min(100, compliancePct)}%` }}
                  />
                </div>
                <span className="adv-subtext">
                  {summary?.is_section_208_applicable
                    ? 'Section 208 applies (Tax liability >= ₹10,000)'
                    : 'Section 208 exempt (Tax liability < ₹10,000)'}
                </span>
              </div>
            </div>

            <div className="adv-kpis-col">
              <div className="adv-kpi">
                <span className="adv-kpi-lbl">Total Tax Liability</span>
                <span className="adv-kpi-val">{formatCurrency(summary?.total_tax_payable || 0)}</span>
              </div>
              <div className="adv-kpi">
                <span className="adv-kpi-lbl">Advance Tax Paid</span>
                <span className="adv-kpi-val text-emerald-400">{formatCurrency(summary?.total_advance_tax_paid || 0)}</span>
              </div>
              <div className="adv-kpi">
                <span className="adv-kpi-lbl">Outstanding Dues</span>
                <span className={`adv-kpi-val ${(summary?.net_outstanding_tax || 0) > 0 ? 'text-amber-400' : 'text-zinc-400'}`}>
                  {formatCurrency(summary?.net_outstanding_tax || 0)}
                </span>
              </div>
              <div className="adv-kpi">
                <span className="adv-kpi-lbl">Sec 234C Interest</span>
                <span className={`adv-kpi-val ${(summary?.interest_234c_total || 0) > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {formatCurrency(summary?.interest_234c_total || 0)}
                </span>
              </div>
            </div>
          </div>

          {/* ── Upcoming Deadline Alert ── */}
          {upcoming && (
            <div className="adv-upcoming-card">
              <div className="adv-upcoming-left">
                <div className="adv-upcoming-icon">
                  <Calendar size={20} className="text-amber-400" />
                </div>
                <div>
                  <div className="adv-upcoming-badge">
                    <span>UPCOMING STATUTORY DEADLINE</span>
                    <span className="adv-days-pill">{upcoming.days_remaining} Days Remaining</span>
                  </div>
                  <h4 className="adv-upcoming-title">
                    {upcoming.quarter} Installment Due: {upcoming.deadline_label} ({upcoming.deadline_date})
                  </h4>
                  <p className="adv-upcoming-desc">
                    Statutory required target: {formatCurrency(upcoming.target_amount)} &middot; Already paid to date: {formatCurrency(upcoming.already_paid)}
                  </p>
                </div>
              </div>

              <div className="adv-upcoming-right">
                <span className="adv-due-label">Net Due by {upcoming.deadline_label}:</span>
                <span className="adv-due-amount">{formatCurrency(upcoming.amount_due)}</span>
                {upcoming.amount_due > 0 && (
                  <button className="adv-pay-prompt-btn" onClick={() => setIsModalOpen(true)}>
                    Pay via TIN 2.0 &amp; Log Challan <ArrowRight size={13} />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ── Advance Tax Quarterly Installment Tracker (D3) ── */}
          <div className="adv-table-card">
            <div className="adv-card-header">
              <div>
                <h4>Advance Tax Quarterly Installment Tracker</h4>
                <span className="adv-card-sub">
                  Cumulative challans paid vs. statutory 15% / 45% / 75% / 100% milestones
                </span>
              </div>
              {stackRows.length > 0 && (
                <div className="adv-tracker-legend">
                  <span className="adv-legend-item">
                    <span className="adv-legend-swatch swatch-paid" />
                    Paid
                  </span>
                  <span className="adv-legend-item">
                    <span className="adv-legend-swatch swatch-shortfall" />
                    Shortfall
                  </span>
                  <span className="adv-legend-item">
                    <span className="adv-legend-swatch swatch-excess" />
                    Excess Paid
                  </span>
                  <span className="adv-legend-item">
                    <span className="adv-legend-line" />
                    Statutory Due
                  </span>
                </div>
              )}
            </div>

            {stackRows.length === 0 ? (
              <div className="adv-tracker-empty">
                <Calendar size={22} className="text-zinc-500" />
                <p>No advance tax installments or challan payments recorded for FY {fy}.</p>
                <span>Log an ITNS 280 challan or compute tax liability to view quarterly milestones.</span>
              </div>
            ) : (
              <div className="adv-tracker-chart-wrap" ref={trackerWrapRef}>
                <svg
                  ref={trackerSvgRef}
                  viewBox="0 0 760 280"
                  className="adv-tracker-svg"
                  role="img"
                  aria-label="Advance Tax Quarterly Installment Tracker"
                />

                {hoveredInstallment && (
                  <div
                    className="adv-tracker-tooltip"
                    style={{
                      left: Math.min(
                        Math.max(12, hoveredInstallment.x + 14),
                        (trackerWrapRef.current?.clientWidth ?? 600) - 230
                      ),
                      top: Math.max(8, hoveredInstallment.y - 12),
                    }}
                  >
                    <div className="adv-tooltip-header">
                      <span className="adv-tooltip-quarter">
                        {hoveredInstallment.inst.quarter} &middot; {hoveredInstallment.inst.deadline_label}
                      </span>
                      <span className="adv-tooltip-pct">
                        {hoveredInstallment.inst.statutory_pct}% Due
                      </span>
                    </div>
                    <div className="adv-tooltip-row">
                      <span>Statutory Due</span>
                      <span className="font-mono">
                        {formatCurrency(hoveredInstallment.inst.required_cumulative_amount)}
                      </span>
                    </div>
                    <div className="adv-tooltip-row">
                      <span>Paid (Cumulative)</span>
                      <span className="font-mono text-emerald-400">
                        {formatCurrency(hoveredInstallment.inst.cumulative_paid_amount)}
                      </span>
                    </div>
                    <div className="adv-tooltip-row">
                      <span>Shortfall</span>
                      <span
                        className={`font-mono ${
                          hoveredInstallment.inst.shortfall > 0 ? 'text-amber-400' : 'text-zinc-400'
                        }`}
                      >
                        {formatCurrency(hoveredInstallment.inst.shortfall)}
                      </span>
                    </div>
                    <div className="adv-tooltip-row">
                      <span>Sec 234C Interest</span>
                      <span
                        className={`font-mono ${
                          hoveredInstallment.inst.interest_234c > 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {formatCurrency(hoveredInstallment.inst.interest_234c)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── 4-Quarter Statutory Installment Breakdown ── */}
          <div className="adv-table-card">
            <div className="adv-card-header">
              <h4>Section 234C 4-Quarter Installment Schedule</h4>
              <span className="adv-card-sub">Statutory safe-harbor thresholds: Q1 &ge; 12%, Q2 &ge; 36%, Q3 &ge; 75%, Q4 = 100%</span>
            </div>

            <div className="adv-table-wrap">
              <table className="adv-table">
                <thead>
                  <tr>
                    <th>Quarter</th>
                    <th>Due Date</th>
                    <th className="text-center">Statutory Target</th>
                    <th className="text-right">Cumulative Target</th>
                    <th className="text-right">Cumulative Paid</th>
                    <th className="text-right">Shortfall</th>
                    <th className="text-right">234C Interest (1%/mo)</th>
                    <th>Compliance Status</th>
                    <th>Challans</th>
                  </tr>
                </thead>
                <tbody>
                  {data.installments.map((inst) => (
                    <tr key={inst.quarter} className={`adv-row-${inst.status_severity.toLowerCase()}`}>
                      <td className="font-semibold text-white">{inst.quarter}</td>
                      <td>
                        <span className="adv-date-pill">{inst.deadline_label}</span>
                      </td>
                      <td className="text-center font-mono">
                        {inst.statutory_pct}% (Safe: {inst.safe_harbor_pct}%)
                      </td>
                      <td className="text-right font-mono">
                        {formatCurrency(inst.required_cumulative_amount)}
                      </td>
                      <td className="text-right font-mono text-emerald-400 font-semibold">
                        {formatCurrency(inst.cumulative_paid_amount)}
                      </td>
                      <td className="text-right font-mono">
                        <span className={inst.shortfall > 0 ? 'text-amber-400' : 'text-zinc-500'}>
                          {inst.shortfall > 0 ? formatCurrency(inst.shortfall) : '-'}
                        </span>
                      </td>
                      <td className="text-right font-mono">
                        <span className={inst.interest_234c > 0 ? 'text-rose-400 font-semibold' : 'text-zinc-500'}>
                          {inst.interest_234c > 0 ? formatCurrency(inst.interest_234c) : '₹0.00'}
                        </span>
                      </td>
                      <td>
                        <span className={`adv-status-badge status-${inst.status.toLowerCase()}`}>
                          {inst.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td>
                        {inst.challans.length > 0 ? (
                          <div className="adv-challan-tags">
                            {inst.challans.map(ch => (
                              <span key={ch.challan_id} className="adv-challan-tag" title={`${ch.bank_name} - ${ch.tender_date}`}>
                                BSR {ch.bsr_code} ({formatCurrency(ch.amount_paid)})
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-zinc-600 text-xs">No payment</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── Logged ITNS 280 Challan Receipts Table ── */}
          <div className="adv-table-card">
            <div className="adv-card-header">
              <div>
                <h4>Logged ITNS 280 / TIN 2.0 Advance Tax Challans ({data.challans.length})</h4>
                <span className="adv-card-sub">Recorded tax payment receipts verified against Form 26AS Part C</span>
              </div>
              <button className="adv-btn-mini" onClick={() => setIsModalOpen(true)}>
                <Plus size={13} /> Add Challan
              </button>
            </div>

            <div className="adv-table-wrap">
              <table className="adv-table">
                <thead>
                  <tr>
                    <th>Quarter</th>
                    <th>Tender Date</th>
                    <th>Bank &amp; Branch (BSR)</th>
                    <th>Challan No.</th>
                    <th>Taxpayer PAN</th>
                    <th className="text-right">Amount Paid</th>
                    <th>Notes</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.challans.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="adv-empty-cell">
                        No advance tax challans recorded yet for FY {fy}.
                      </td>
                    </tr>
                  ) : (
                    data.challans.map((ch) => (
                      <tr key={ch.challan_id}>
                        <td>
                          <span className="adv-quarter-badge">{ch.quarter}</span>
                        </td>
                        <td className="font-mono">{ch.tender_date}</td>
                        <td>
                          <div className="adv-bank-cell">
                            <span className="adv-bank-name">{ch.bank_name}</span>
                            <span className="adv-bsr-code">BSR: {ch.bsr_code}</span>
                          </div>
                        </td>
                        <td className="font-mono">{ch.challan_no}</td>
                        <td className="font-mono">{ch.taxpayer_pan}</td>
                        <td className="text-right font-mono font-semibold text-emerald-400">
                          {formatCurrency(ch.amount_paid)}
                        </td>
                        <td className="adv-notes-cell">
                          <span className="text-zinc-400 text-xs">{ch.notes || '-'}</span>
                        </td>
                        <td className="text-right">
                          <button
                            className="adv-delete-btn"
                            onClick={() => handleDeleteChallan(ch.challan_id)}
                            title="Delete challan record"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {/* ── Log ITNS 280 Challan Modal ── */}
      {isModalOpen && (
        <div className="adv-modal-overlay">
          <div role="presentation" className="adv-modal-backdrop" onClick={() => setIsModalOpen(false)} />
          <div className="adv-modal-box">
            <div className="adv-modal-header">
              <div>
                <h4>Log ITNS 280 Advance Tax Challan</h4>
                <p>Record verified tax payment details from your bank or e-Filing payment confirmation receipt.</p>
              </div>
              <button className="adv-modal-close" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateChallan} className="adv-modal-form">
              <div className="adv-form-row">
                <div className="adv-form-field">
                  <label>Installment Quarter</label>
                  <select value={formQuarter} onChange={(e) => setFormQuarter(e.target.value as any)}>
                    <option value="Q1">Q1 (Due 15-Jun - 15%)</option>
                    <option value="Q2">Q2 (Due 15-Sep - 45%)</option>
                    <option value="Q3">Q3 (Due 15-Dec - 75%)</option>
                    <option value="Q4">Q4 (Due 15-Mar - 100%)</option>
                  </select>
                </div>

                <div className="adv-form-field">
                  <label>Payment Tender Date</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="adv-form-row">
                <div className="adv-form-field">
                  <label>Amount Paid (₹ INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    placeholder="e.g. 25000"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                  />
                </div>

                <div className="adv-form-field">
                  <label>Paying Bank Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. HDFC Bank, ICICI Bank, SBI"
                    value={formBank}
                    onChange={(e) => setFormBank(e.target.value)}
                  />
                </div>
              </div>

              <div className="adv-form-row">
                <div className="adv-form-field">
                  <label>BSR Code (7 Digits)</label>
                  <input
                    type="text"
                    maxLength={7}
                    required
                    placeholder="e.g. 0510012"
                    value={formBsr}
                    onChange={(e) => setFormBsr(e.target.value)}
                  />
                </div>

                <div className="adv-form-field">
                  <label>Challan Sequence No. (5 Digits)</label>
                  <input
                    type="text"
                    maxLength={5}
                    required
                    placeholder="e.g. 08192"
                    value={formChallanNo}
                    onChange={(e) => setFormChallanNo(e.target.value)}
                  />
                </div>
              </div>

              <div className="adv-form-field">
                <label>Notes / TIN 2.0 Transaction Ref (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Paid online via Kotak Netbanking for Q3 capital gains"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                />
              </div>

              <div className="adv-modal-footer">
                <button type="button" className="adv-btn-cancel" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="adv-btn-submit" disabled={submitting}>
                  {submitting ? 'Recording...' : 'Record Payment Challan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
