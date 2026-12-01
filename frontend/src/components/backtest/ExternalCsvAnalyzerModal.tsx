import { useEffect, useMemo, useState } from 'react';
import * as d3 from 'd3';
import { FileSpreadsheet, Upload, X, AlertCircle, CheckCircle2, Shuffle } from 'lucide-react';

interface ExternalCsvAnalyzerModalProps {
  open: boolean;
  onClose: () => void;
  defaultCapital?: number;
}

interface ParsedCsvTrade {
  idx: number;
  date: string;
  symbol: string;
  pnl: number;
  cumulativeEquity: number;
  drawdownPct: number;
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function parseNumericCell(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹$€£,\s%]/g, '').replace(/^\((.+)\)$/, '-$1');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function ExternalCsvAnalyzerModal({
  open,
  onClose,
  defaultCapital = 100000,
}: ExternalCsvAnalyzerModalProps) {
  const [fileName, setFileName] = useState<string>('');
  const [baseCapital, setBaseCapital] = useState<number>(defaultCapital);
  const [trades, setTrades] = useState<ParsedCsvTrade[]>([]);
  const [parseError, setParseError] = useState<string>('');
  const [detectedCols, setDetectedCols] = useState<{ pnl: string; date?: string; symbol?: string } | null>(null);

  useEffect(() => {
    setBaseCapital(defaultCapital);
  }, [defaultCapital]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const parseCsvText = (text: string, name: string) => {
    setParseError('');
    setFileName(name);
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setTrades([]);
      setParseError('CSV requires a header row and at least 1 trade row.');
      return;
    }

    const headers = splitCsvLine(lines[0]).map((h) => h.replace(/^["']|["']$/g, '').trim());
    const lowerHeaders = headers.map((h) => h.toLowerCase());

    const findCol = (patterns: RegExp[]) => {
      for (const pat of patterns) {
        const idx = lowerHeaders.findIndex((h) => pat.test(h));
        if (idx >= 0) return idx;
      }
      return -1;
    };

    // Match Profit/P&L column across TradingView, Zerodha, MT5, and generic trade CSVs
    const pnlIdx = findCol([
      /^net\s*p\s*&\s*l$/,
      /^profit\s*(inr|usd|rs)?$/,
      /^p\s*&\s*l$/,
      /^realized\s*p/,
      /pnl/,
      /profit/,
    ]);

    if (pnlIdx < 0) {
      setTrades([]);
      setParseError(
        `Could not locate a P&L column in headers: [${headers.join(', ')}]. Expected a column like "Profit", "Net P&L", "Realized P&L", or "pnl".`
      );
      return;
    }

    const dateIdx = findCol([/exit\s*date/, /date\/time/, /trade\s*date/, /date/, /time/]);
    const symIdx = findCol([/tradingsymbol/, /symbol/, /ticker/, /instrument/]);

    setDetectedCols({
      pnl: headers[pnlIdx],
      date: dateIdx >= 0 ? headers[dateIdx] : undefined,
      symbol: symIdx >= 0 ? headers[symIdx] : undefined,
    });

    let cumEq = Math.max(1000, baseCapital);
    let peakEq = cumEq;
    const parsed: ParsedCsvTrade[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cells = splitCsvLine(lines[i]);
      if (cells.length <= pnlIdx) continue;
      const val = parseNumericCell(cells[pnlIdx]);
      if (val === null) continue;
      cumEq += val;
      if (cumEq > peakEq) peakEq = cumEq;
      const ddPct = peakEq > 0 ? ((cumEq - peakEq) / peakEq) * 100 : 0;
      parsed.push({
        idx: parsed.length + 1,
        date: dateIdx >= 0 && cells[dateIdx] ? cells[dateIdx] : `Trade #${parsed.length + 1}`,
        symbol: symIdx >= 0 && cells[symIdx] ? cells[symIdx] : 'EXTERNAL',
        pnl: val,
        cumulativeEquity: cumEq,
        drawdownPct: ddPct,
      });
    }

    if (parsed.length === 0) {
      setTrades([]);
      setParseError(`Found P&L column "${headers[pnlIdx]}", but 0 numeric trade rows parsed.`);
      return;
    }

    setTrades(parsed);
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = typeof ev.target?.result === 'string' ? ev.target.result : '';
      parseCsvText(text, file.name);
    };
    reader.readAsText(file);
  };

  const analytics = useMemo(() => {
    if (trades.length === 0) return null;
    const cap = Math.max(1000, baseCapital);
    let cum = cap;
    let peak = cap;
    let maxDd = 0;

    const eqSeries = trades.map((t) => {
      cum += t.pnl;
      if (cum > peak) peak = cum;
      const dd = peak > 0 ? ((cum - peak) / peak) * 100 : 0;
      if (dd < maxDd) maxDd = dd;
      return { ...t, cumulativeEquity: cum, drawdownPct: dd };
    });

    const pnls = eqSeries.map((t) => t.pnl);
    const totalPnl = pnls.reduce((a, b) => a + b, 0);
    const wins = pnls.filter((p) => p > 0);
    const losses = pnls.filter((p) => p < 0);
    const winRate = (wins.length / pnls.length) * 100;
    const grossWin = wins.reduce((a, b) => a + b, 0);
    const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99.9 : 0;
    const expectancy = totalPnl / pnls.length;
    const mean = expectancy;
    const variance = pnls.reduce((acc, p) => acc + (p - mean) ** 2, 0) / Math.max(1, pnls.length - 1);
    const std = Math.sqrt(variance);
    const sqn = std > 0 ? (Math.sqrt(pnls.length) * mean) / std : 0;

    // Client-side 1,000-iteration bootstrap Monte Carlo on parsed CSV trades
    const iterCount = 1000;
    const n = pnls.length;
    const finalEquities: number[] = [];
    const maxDds: number[] = [];

    for (let it = 0; it < iterCount; it++) {
      let simEq = cap;
      let simPeak = cap;
      let simWorstDd = 0;
      for (let j = 0; j < n; j++) {
        const pick = pnls[Math.floor(Math.random() * n)];
        simEq += pick;
        if (simEq > simPeak) simPeak = simEq;
        const dd = simPeak > 0 ? ((simPeak - simEq) / simPeak) * 100 : 0;
        if (dd > simWorstDd) simWorstDd = dd;
      }
      finalEquities.push(simEq);
      maxDds.push(simWorstDd);
    }

    finalEquities.sort((a, b) => a - b);
    maxDds.sort((a, b) => a - b);

    const p = (arr: number[], q: number) => arr[Math.min(arr.length - 1, Math.floor(arr.length * q))];

    // SVG Equity Path
    const W = 720;
    const H = 190;
    const PAD = { l: 64, r: 16, t: 14, b: 22 };
    const vals = eqSeries.map((e) => e.cumulativeEquity);
    const minV = Math.min(cap, ...vals) * 0.97;
    const maxV = Math.max(cap, ...vals) * 1.03;
    const xScale = d3.scaleLinear().domain([0, Math.max(1, eqSeries.length - 1)]).range([PAD.l, W - PAD.r]);
    const yScale = d3.scaleLinear().domain([minV, maxV]).nice().range([H - PAD.b, PAD.t]);
    const lineGen = d3.line<typeof eqSeries[number]>()
      .x((_, i) => xScale(i))
      .y((d) => yScale(d.cumulativeEquity));

    return {
      eqSeries,
      totalPnl,
      totalRetPct: (totalPnl / cap) * 100,
      winRate,
      profitFactor,
      expectancy,
      sqn,
      maxDdPct: Math.abs(maxDd),
      mc: {
        eqP5: p(finalEquities, 0.05),
        eqP50: p(finalEquities, 0.5),
        eqP95: p(finalEquities, 0.95),
        ddP50: p(maxDds, 0.5),
        ddP95: p(maxDds, 0.95),
        probProfit: (finalEquities.filter((v) => v > cap).length / iterCount) * 100,
      },
      chart: {
        W,
        H,
        PAD,
        yTicks: yScale.ticks(4),
        yScale,
        path: lineGen(eqSeries) || '',
      },
    };
  }, [trades, baseCapital]);

  if (!open) return null;

  return (
    <div className="csv-analyzer-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="External Trade CSV Analyzer">
      <div className="csv-analyzer-modal glass-card" onClick={(e) => e.stopPropagation()}>
        <div className="csv-analyzer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FileSpreadsheet size={18} color="var(--accent-cyan)" />
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
                External Trade-List Analyzer (CSV &amp; Monte Carlo Stress)
              </h3>
              <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                Audit TradingView Strategy Tester, Zerodha P&amp;L, or MT5 trade exports locally with zero upload latency
              </span>
            </div>
          </div>
          <button type="button" className="btn-secondary" style={{ padding: '6px 10px' }} onClick={onClose} aria-label="Close CSV Analyzer">
            <X size={15} />
          </button>
        </div>

        <div className="csv-analyzer-controls">
          <label className="csv-dropzone">
            <Upload size={16} color="var(--accent-cyan)" />
            <span>{fileName ? `Loaded: ${fileName} (${trades.length} trades)` : 'Choose Trade List CSV (.csv)'}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              style={{ display: 'none' }}
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>BASE CAPITAL (₹)</label>
            <input
              type="number"
              value={baseCapital}
              onChange={(e) => setBaseCapital(Number(e.target.value) || 100000)}
              className="config-input mono"
              style={{ width: '130px' }}
            />
          </div>
        </div>

        {parseError && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '8px', background: 'rgba(255, 77, 79, 0.12)', color: 'var(--loss-red)', fontSize: '12px', marginTop: '12px' }}>
            <AlertCircle size={15} />
            <span>{parseError}</span>
          </div>
        )}

        {detectedCols && trades.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '11px', color: 'var(--text-secondary)', marginTop: '10px' }}>
            <CheckCircle2 size={14} color="var(--profit-green)" />
            <span>Mapped P&amp;L: <strong className="mono">{detectedCols.pnl}</strong></span>
            {detectedCols.date && <span>· Date: <strong className="mono">{detectedCols.date}</strong></span>}
            {detectedCols.symbol && <span>· Symbol: <strong className="mono">{detectedCols.symbol}</strong></span>}
          </div>
        )}

        {analytics && (
          <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="replay-hud-strip">
              <div className="replay-hud-tile">
                <span className="replay-hud-lbl">Total Net P&amp;L</span>
                <strong className="mono" style={{ color: analytics.totalPnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                  {analytics.totalPnl >= 0 ? '+' : ''}₹{analytics.totalPnl.toLocaleString('en-IN', { maximumFractionDigits: 0 })} ({analytics.totalRetPct.toFixed(1)}%)
                </strong>
              </div>
              <div className="replay-hud-tile">
                <span className="replay-hud-lbl">Win Rate / PF</span>
                <strong className="mono">{analytics.winRate.toFixed(1)}% · PF {analytics.profitFactor.toFixed(2)}</strong>
              </div>
              <div className="replay-hud-tile">
                <span className="replay-hud-lbl">Van Tharp SQN</span>
                <strong className="mono" style={{ color: analytics.sqn >= 1.6 ? 'var(--profit-green)' : 'var(--accent-amber)' }}>
                  {analytics.sqn.toFixed(2)}
                </strong>
              </div>
              <div className="replay-hud-tile">
                <span className="replay-hud-lbl">Realized Max DD</span>
                <strong className="mono" style={{ color: 'var(--loss-red)' }}>-{analytics.maxDdPct.toFixed(2)}%</strong>
              </div>
              <div className="replay-hud-tile">
                <span className="replay-hud-lbl">MC P95 Tail DD</span>
                <strong className="mono" style={{ color: 'var(--loss-red)' }}>-{analytics.mc.ddP95.toFixed(2)}%</strong>
              </div>
              <div className="replay-hud-tile">
                <span className="replay-hud-lbl">MC Prob Profit</span>
                <strong className="mono" style={{ color: 'var(--profit-green)' }}>{analytics.mc.probProfit.toFixed(1)}%</strong>
              </div>
            </div>

            <div className="d3-subchart-card">
              <div className="d3-subchart-header">
                <strong style={{ fontSize: '12.5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Shuffle size={14} color="var(--accent-cyan)" />
                  Cumulative Equity Curve ({analytics.eqSeries.length} Closed Trades)
                </strong>
                <div className="d3-legend-row mono">
                  <span>MC P5 Equity: ₹{analytics.mc.eqP5.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                  <span>MC P50: ₹{analytics.mc.eqP50.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                  <span style={{ color: 'var(--profit-green)' }}>MC P95: ₹{analytics.mc.eqP95.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                </div>
              </div>
              <svg viewBox={`0 0 ${analytics.chart.W} ${analytics.chart.H}`} className="d3-responsive-svg" role="img" aria-label="CSV trade equity curve">
                {analytics.chart.yTicks.map((t, i) => (
                  <g key={i}>
                    <line
                      x1={analytics.chart.PAD.l}
                      y1={analytics.chart.yScale(t)}
                      x2={analytics.chart.W - analytics.chart.PAD.r}
                      y2={analytics.chart.yScale(t)}
                      stroke="var(--border-subtle, rgba(255,255,255,0.08))"
                      strokeDasharray="3 3"
                    />
                    <text x={analytics.chart.PAD.l - 6} y={analytics.chart.yScale(t) + 3} textAnchor="end" className="chart-axis-label">
                      ₹{(t / 1000).toFixed(0)}k
                    </text>
                  </g>
                ))}
                <path d={analytics.chart.path} fill="none" stroke="var(--accent-cyan)" strokeWidth="2.2" />
              </svg>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
