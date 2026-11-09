/**
 * frontend/src/utils/indicators.ts
 * 
 * High-performance, mathematically rigorous technical indicators calculation engine
 * tailored for TradingView Lightweight Charts format ({ time: string, value: number }).
 */

export interface OHLCPoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LinePoint {
  time: string;
  value: number;
}

export interface HistogramPoint {
  time: string;
  value: number;
  color?: string;
}

export interface BollingerBandsResult {
  upper: LinePoint[];
  middle: LinePoint[];
  lower: LinePoint[];
}

export interface SupertrendResult {
  supertrend: LinePoint[];
  direction: Array<{ time: string; dir: 'bull' | 'bear' }>;
}

export interface DonchianResult {
  upper: LinePoint[];
  middle: LinePoint[];
  lower: LinePoint[];
}

export interface PivotPointsResult {
  pivot: LinePoint[];
  r1: LinePoint[];
  r2: LinePoint[];
  s1: LinePoint[];
  s2: LinePoint[];
}

export interface MACDResult {
  macd: LinePoint[];
  signal: LinePoint[];
  histogram: HistogramPoint[];
}

export interface StochasticResult {
  k: LinePoint[];
  d: LinePoint[];
}

// ─── 1. Simple Moving Average (SMA) ──────────────────────────────────────────
export function calculateSMA(data: OHLCPoint[], period: number): LinePoint[] {
  if (!data || data.length < period || period <= 0) return [];
  const result: LinePoint[] = [];

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += data[i].close;
  }
  result.push({ time: data[period - 1].date, value: Number((sum / period).toFixed(2)) });

  for (let i = period; i < data.length; i++) {
    sum += data[i].close - data[i - period].close;
    result.push({ time: data[i].date, value: Number((sum / period).toFixed(2)) });
  }

  return result;
}

// ─── 2. Exponential Moving Average (EMA) ──────────────────────────────────────
export function calculateEMA(data: OHLCPoint[], period: number): LinePoint[] {
  if (!data || data.length < period || period <= 0) return [];
  const result: LinePoint[] = [];
  const multiplier = 2 / (period + 1);

  // Initial SMA as first EMA seed
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += data[i].close;
  }
  let prevEMA = sum / period;
  result.push({ time: data[period - 1].date, value: Number(prevEMA.toFixed(2)) });

  for (let i = period; i < data.length; i++) {
    const currentEMA = (data[i].close - prevEMA) * multiplier + prevEMA;
    result.push({ time: data[i].date, value: Number(currentEMA.toFixed(2)) });
    prevEMA = currentEMA;
  }

  return result;
}

// ─── 3. Bollinger Bands (BB) ──────────────────────────────────────────────────
export function calculateBollingerBands(
  data: OHLCPoint[],
  period = 20,
  multiplier = 2
): BollingerBandsResult {
  if (!data || data.length < period) {
    return { upper: [], middle: [], lower: [] };
  }

  const upper: LinePoint[] = [];
  const middle: LinePoint[] = [];
  const lower: LinePoint[] = [];

  for (let i = period - 1; i < data.length; i++) {
    const slice = data.slice(i - period + 1, i + 1);
    const mean = slice.reduce((acc, p) => acc + p.close, 0) / period;
    const variance = slice.reduce((acc, p) => acc + Math.pow(p.close - mean, 2), 0) / period;
    const stdDev = Math.sqrt(variance);

    const time = data[i].date;
    const u = mean + multiplier * stdDev;
    const l = mean - multiplier * stdDev;

    middle.push({ time, value: Number(mean.toFixed(2)) });
    upper.push({ time, value: Number(u.toFixed(2)) });
    lower.push({ time, value: Number(l.toFixed(2)) });
  }

  return { upper, middle, lower };
}

// ─── 4. Volume Weighted Average Price (VWAP) ──────────────────────────────────
export function calculateVWAP(data: OHLCPoint[]): LinePoint[] {
  if (!data || data.length === 0) return [];
  const result: LinePoint[] = [];

  let cumulativeTPV = 0;
  let cumulativeVol = 0;

  for (let i = 0; i < data.length; i++) {
    const tp = (data[i].high + data[i].low + data[i].close) / 3;
    const vol = data[i].volume || 1;
    cumulativeTPV += tp * vol;
    cumulativeVol += vol;

    const vwap = cumulativeVol > 0 ? cumulativeTPV / cumulativeVol : tp;
    result.push({ time: data[i].date, value: Number(vwap.toFixed(2)) });
  }

  return result;
}

// ─── 5. Supertrend Indicator ──────────────────────────────────────────────────
export function calculateSupertrend(
  data: OHLCPoint[],
  period = 10,
  multiplier = 3
): SupertrendResult {
  if (!data || data.length < period) {
    return { supertrend: [], direction: [] };
  }

  // Calculate True Range (TR)
  const tr: number[] = [data[0].high - data[0].low];
  for (let i = 1; i < data.length; i++) {
    const hl = data[i].high - data[i].low;
    const hpc = Math.abs(data[i].high - data[i - 1].close);
    const lpc = Math.abs(data[i].low - data[i - 1].close);
    tr.push(Math.max(hl, hpc, lpc));
  }

  // Calculate Wilder's ATR
  const atr: number[] = new Array(data.length).fill(0);
  let trSum = 0;
  for (let i = 0; i < period; i++) {
    trSum += tr[i];
  }
  atr[period - 1] = trSum / period;

  for (let i = period; i < data.length; i++) {
    atr[i] = (atr[i - 1] * (period - 1) + tr[i]) / period;
  }

  const supertrend: LinePoint[] = [];
  const direction: Array<{ time: string; dir: 'bull' | 'bear' }> = [];

  let prevUpper = 0;
  let prevLower = 0;
  let inUptrend = true;

  for (let i = period - 1; i < data.length; i++) {
    const hl2 = (data[i].high + data[i].low) / 2;
    const currentAtr = atr[i];
    let basicUpper = hl2 + multiplier * currentAtr;
    let basicLower = hl2 - multiplier * currentAtr;

    let finalUpper = basicUpper;
    let finalLower = basicLower;

    if (i > period - 1) {
      finalUpper = basicUpper < prevUpper || data[i - 1].close > prevUpper ? basicUpper : prevUpper;
      finalLower = basicLower > prevLower || data[i - 1].close < prevLower ? basicLower : prevLower;
    }

    if (i === period - 1) {
      inUptrend = data[i].close >= finalLower;
    } else {
      if (inUptrend && data[i].close < finalLower) {
        inUptrend = false;
      } else if (!inUptrend && data[i].close > finalUpper) {
        inUptrend = true;
      }
    }

    prevUpper = finalUpper;
    prevLower = finalLower;

    const stVal = inUptrend ? finalLower : finalUpper;
    supertrend.push({ time: data[i].date, value: Number(stVal.toFixed(2)) });
    direction.push({ time: data[i].date, dir: inUptrend ? 'bull' : 'bear' });
  }

  return { supertrend, direction };
}

// ─── 6. Donchian Channels ─────────────────────────────────────────────────────
export function calculateDonchian(data: OHLCPoint[], period = 20): DonchianResult {
  if (!data || data.length < period) {
    return { upper: [], middle: [], lower: [] };
  }

  const upper: LinePoint[] = [];
  const middle: LinePoint[] = [];
  const lower: LinePoint[] = [];

  for (let i = period - 1; i < data.length; i++) {
    const slice = data.slice(i - period + 1, i + 1);
    const maxHigh = Math.max(...slice.map(p => p.high));
    const minLow = Math.min(...slice.map(p => p.low));
    const mid = (maxHigh + minLow) / 2;

    const time = data[i].date;
    upper.push({ time, value: Number(maxHigh.toFixed(2)) });
    middle.push({ time, value: Number(mid.toFixed(2)) });
    lower.push({ time, value: Number(minLow.toFixed(2)) });
  }

  return { upper, middle, lower };
}

// ─── 7. Pivot Points ──────────────────────────────────────────────────────────
export function calculatePivotPoints(data: OHLCPoint[]): PivotPointsResult {
  if (!data || data.length === 0) {
    return { pivot: [], r1: [], r2: [], s1: [], s2: [] };
  }

  const pivot: LinePoint[] = [];
  const r1: LinePoint[] = [];
  const r2: LinePoint[] = [];
  const s1: LinePoint[] = [];
  const s2: LinePoint[] = [];

  for (let i = 0; i < data.length; i++) {
    const ref = i > 0 ? data[i - 1] : data[i];
    const p = (ref.high + ref.low + ref.close) / 3;
    const res1 = 2 * p - ref.low;
    const sup1 = 2 * p - ref.high;
    const res2 = p + (ref.high - ref.low);
    const sup2 = p - (ref.high - ref.low);

    const time = data[i].date;
    pivot.push({ time, value: Number(p.toFixed(2)) });
    r1.push({ time, value: Number(res1.toFixed(2)) });
    r2.push({ time, value: Number(res2.toFixed(2)) });
    s1.push({ time, value: Number(sup1.toFixed(2)) });
    s2.push({ time, value: Number(sup2.toFixed(2)) });
  }

  return { pivot, r1, r2, s1, s2 };
}

// ─── 8. Relative Strength Index (RSI) ─────────────────────────────────────────
export function calculateRSI(data: OHLCPoint[], period = 14): LinePoint[] {
  if (!data || data.length < period + 1) return [];
  const result: LinePoint[] = [];

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const change = data[i].close - data[i - 1].close;
    if (change >= 0) gains += change;
    else losses -= change;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  let rsi = 100 - 100 / (1 + rs);
  result.push({ time: data[period].date, value: Number(rsi.toFixed(2)) });

  for (let i = period + 1; i < data.length; i++) {
    const change = data[i].close - data[i - 1].close;
    const gain = change >= 0 ? change : 0;
    const loss = change < 0 ? -change : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    rsi = 100 - 100 / (1 + rs);
    result.push({ time: data[i].date, value: Number(rsi.toFixed(2)) });
  }

  return result;
}

// ─── 9. Moving Average Convergence Divergence (MACD) ─────────────────────────
export function calculateMACD(
  data: OHLCPoint[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): MACDResult {
  if (!data || data.length < slowPeriod + signalPeriod) {
    return { macd: [], signal: [], histogram: [] };
  }

  const fastEMA = calculateEMA(data, fastPeriod);
  const slowEMA = calculateEMA(data, slowPeriod);

  const slowMap = new Map<string, number>(slowEMA.map(p => [p.time, p.value]));
  const macdRaw: LinePoint[] = [];

  for (const fast of fastEMA) {
    if (slowMap.has(fast.time)) {
      const slowVal = slowMap.get(fast.time)!;
      macdRaw.push({ time: fast.time, value: Number((fast.value - slowVal).toFixed(2)) });
    }
  }

  if (macdRaw.length < signalPeriod) {
    return { macd: macdRaw, signal: [], histogram: [] };
  }

  const mult = 2 / (signalPeriod + 1);
  let sum = 0;
  for (let i = 0; i < signalPeriod; i++) {
    sum += macdRaw[i].value;
  }
  let prevSignal = sum / signalPeriod;

  const signal: LinePoint[] = [{ time: macdRaw[signalPeriod - 1].time, value: Number(prevSignal.toFixed(2)) }];
  const histogram: HistogramPoint[] = [{
    time: macdRaw[signalPeriod - 1].time,
    value: Number((macdRaw[signalPeriod - 1].value - prevSignal).toFixed(2)),
    color: (macdRaw[signalPeriod - 1].value - prevSignal) >= 0 ? 'rgba(0, 245, 212, 0.7)' : 'rgba(255, 42, 109, 0.7)'
  }];

  for (let i = signalPeriod; i < macdRaw.length; i++) {
    const curSignal = (macdRaw[i].value - prevSignal) * mult + prevSignal;
    const histVal = macdRaw[i].value - curSignal;
    signal.push({ time: macdRaw[i].time, value: Number(curSignal.toFixed(2)) });
    histogram.push({
      time: macdRaw[i].time,
      value: Number(histVal.toFixed(2)),
      color: histVal >= 0 ? 'rgba(0, 245, 212, 0.7)' : 'rgba(255, 42, 109, 0.7)'
    });
    prevSignal = curSignal;
  }

  return { macd: macdRaw.slice(signalPeriod - 1), signal, histogram };
}

// ─── 10. Stochastic Oscillator (%K, %D) ───────────────────────────────────────
export function calculateStochastic(
  data: OHLCPoint[],
  kPeriod = 14,
  dPeriod = 3,
  smooth = 3
): StochasticResult {
  if (!data || data.length < kPeriod + smooth + dPeriod) {
    return { k: [], d: [] };
  }

  const rawK: LinePoint[] = [];
  for (let i = kPeriod - 1; i < data.length; i++) {
    const slice = data.slice(i - kPeriod + 1, i + 1);
    const highestHigh = Math.max(...slice.map(p => p.high));
    const lowestLow = Math.min(...slice.map(p => p.low));
    const range = highestHigh - lowestLow;
    const k = range === 0 ? 50 : ((data[i].close - lowestLow) / range) * 100;
    rawK.push({ time: data[i].date, value: k });
  }

  const smoothK: LinePoint[] = [];
  for (let i = smooth - 1; i < rawK.length; i++) {
    const slice = rawK.slice(i - smooth + 1, i + 1);
    const avg = slice.reduce((sum, p) => sum + p.value, 0) / smooth;
    smoothK.push({ time: rawK[i].time, value: Number(avg.toFixed(2)) });
  }

  const d: LinePoint[] = [];
  for (let i = dPeriod - 1; i < smoothK.length; i++) {
    const slice = smoothK.slice(i - dPeriod + 1, i + 1);
    const avg = slice.reduce((sum, p) => sum + p.value, 0) / dPeriod;
    d.push({ time: smoothK[i].time, value: Number(avg.toFixed(2)) });
  }

  const kFinal = smoothK.slice(dPeriod - 1);
  return { k: kFinal, d };
}

// ─── 11. Average True Range (ATR) ────────────────────────────────────────────
export function calculateATR(data: OHLCPoint[], period = 14): LinePoint[] {
  if (!data || data.length < period + 1) return [];

  const tr: number[] = [data[0].high - data[0].low];
  for (let i = 1; i < data.length; i++) {
    const hl = data[i].high - data[i].low;
    const hpc = Math.abs(data[i].high - data[i - 1].close);
    const lpc = Math.abs(data[i].low - data[i - 1].close);
    tr.push(Math.max(hl, hpc, lpc));
  }

  const result: LinePoint[] = [];
  let trSum = 0;
  for (let i = 0; i < period; i++) {
    trSum += tr[i];
  }
  let prevATR = trSum / period;
  result.push({ time: data[period - 1].date, value: Number(prevATR.toFixed(2)) });

  for (let i = period; i < data.length; i++) {
    const curATR = (prevATR * (period - 1) + tr[i]) / period;
    result.push({ time: data[i].date, value: Number(curATR.toFixed(2)) });
    prevATR = curATR;
  }

  return result;
}

// ─── 12. Smart Money Concepts (SMC) & Order Blocks ───────────────────────────

export interface OrderBlockZone {
  id: string;
  direction: 'BULLISH' | 'BEARISH';
  high: number;
  low: number;
  time: string;
  mitigated: boolean;
  score: number;
}

export interface FairValueGapZone {
  id: string;
  direction: 'BULLISH' | 'BEARISH';
  top: number;
  bottom: number;
  time: string;
  mitigated: boolean;
  fillPct: number;
  score: number;
}

export interface SMCAnalysis {
  orderBlocks: OrderBlockZone[];
  fairValueGaps: FairValueGapZone[];
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
}

export function calculateFVGScore(
  gapSize: number,
  atrVal: number,
  displacementVol: number,
  avgVol: number,
  fillPct: number,
  mitigated: boolean,
  barsAgo: number
): number {
  const baseScore = !mitigated ? 75.0 : 35.0;
  let adj = 0.0;

  // 1. Gap Magnitude vs ATR
  const gapAtrRatio = gapSize / Math.max(atrVal, 0.01);
  if (gapAtrRatio >= 1.5) adj += 10.0;
  else if (gapAtrRatio >= 1.0) adj += 7.0;
  else if (gapAtrRatio >= 0.5) adj += 4.0;
  else adj -= 3.0;

  // 2. Impulse Candle Volume Multiplier
  const volMult = displacementVol / Math.max(avgVol, 1.0);
  if (volMult >= 2.0) adj += 10.0;
  else if (volMult >= 1.4) adj += 6.0;
  else if (volMult >= 1.0) adj += 2.0;
  else adj -= 4.0;

  // 3. Freshness / Retest Penetration
  if (!mitigated) {
    if (fillPct <= 0.0) adj += 5.0;
    else if (fillPct <= 25.0) adj += 2.0;
    else if (fillPct <= 50.0) adj += 0.0;
    else adj -= 8.0;
  } else {
    adj -= 5.0;
  }

  // 4. Recency Decay (Bar Age)
  if (barsAgo <= 5) adj += 5.0;
  else if (barsAgo <= 15) adj += 2.0;
  else if (barsAgo <= 35) adj -= 2.0;
  else adj -= 6.0;

  const score = !mitigated
    ? Math.min(Math.max(baseScore + adj, 55.0), 98.0)
    : Math.min(Math.max(baseScore + adj, 15.0), 49.0);

  return Number(score.toFixed(1));
}

export function calculateSMC(data: OHLCPoint[]): SMCAnalysis {
  if (!data || data.length < 10) {
    return { orderBlocks: [], fairValueGaps: [], bias: 'NEUTRAL' };
  }

  const orderBlocks: OrderBlockZone[] = [];
  const fairValueGaps: FairValueGapZone[] = [];

  // Calculate quick ATR for displacement threshold
  const atrPoints = calculateATR(data, 14);
  const atrMap = new Map<string, number>();
  atrPoints.forEach(p => atrMap.set(p.time, p.value));

  const n = data.length;

  // 20-period rolling volume average
  const volSma: number[] = new Array(n).fill(1);
  let volSum = 0;
  for (let idx = 0; idx < n; idx++) {
    const v = data[idx].volume || 1;
    volSum += v;
    if (idx >= 20) {
      volSum -= data[idx - 20].volume || 1;
      volSma[idx] = volSum / 20;
    } else {
      volSma[idx] = volSum / (idx + 1);
    }
  }

  // 1. Detect Fair Value Gaps (3-bar sequence)
  for (let i = 2; i < n; i++) {
    const atr = atrMap.get(data[i].date) || (data[i].high - data[i].low);
    const minGap = 0.2 * Math.max(atr, 0.1);

    // Bullish FVG
    if (data[i].low > data[i - 2].high + minGap) {
      let mitigated = false;
      let fillPct = 0;
      const top = data[i].low;
      const bottom = data[i - 2].high;

      for (let j = i + 1; j < n; j++) {
        if (data[j].low <= bottom) {
          mitigated = true;
          fillPct = 100;
          break;
        } else if (data[j].low < top) {
          fillPct = Math.round(((top - data[j].low) / (top - bottom)) * 100);
          if (fillPct >= 80) mitigated = true;
        }
      }

      const score = calculateFVGScore(
        top - bottom,
        atr,
        data[i - 1].volume || 1,
        volSma[i - 1] || 1,
        fillPct,
        mitigated,
        (n - 1) - (i - 1)
      );

      fairValueGaps.push({
        id: `fvg_bull_${i - 1}`,
        direction: 'BULLISH',
        top: Number(top.toFixed(2)),
        bottom: Number(bottom.toFixed(2)),
        time: data[i - 1].date,
        mitigated,
        fillPct,
        score,
      });
    }

    // Bearish FVG
    else if (data[i].high < data[i - 2].low - minGap) {
      let mitigated = false;
      let fillPct = 0;
      const top = data[i - 2].low;
      const bottom = data[i].high;

      for (let j = i + 1; j < n; j++) {
        if (data[j].high >= top) {
          mitigated = true;
          fillPct = 100;
          break;
        } else if (data[j].high > bottom) {
          fillPct = Math.round(((data[j].high - bottom) / (top - bottom)) * 100);
          if (fillPct >= 80) mitigated = true;
        }
      }

      const score = calculateFVGScore(
        top - bottom,
        atr,
        data[i - 1].volume || 1,
        volSma[i - 1] || 1,
        fillPct,
        mitigated,
        (n - 1) - (i - 1)
      );

      fairValueGaps.push({
        id: `fvg_bear_${i - 1}`,
        direction: 'BEARISH',
        top: Number(top.toFixed(2)),
        bottom: Number(bottom.toFixed(2)),
        time: data[i - 1].date,
        mitigated,
        fillPct,
        score,
      });
    }
  }

  // 2. Detect Order Blocks (originating opposite candle before displacement move)
  for (let i = 1; i < n; i++) {
    const atr = atrMap.get(data[i].date) || (data[i].high - data[i].low);
    const body = Math.abs(data[i].close - data[i].open);
    const isDisplacement = body >= 1.25 * atr;

    if (isDisplacement) {
      if (data[i].close > data[i].open) {
        // Bullish impulse -> look back for last down candle
        for (let k = i - 1; k >= Math.max(0, i - 6); k--) {
          if (data[k].close < data[k].open) {
            let mitigated = false;
            for (let m = i + 1; m < n; m++) {
              if (data[m].low < data[k].low) {
                mitigated = true;
                break;
              }
            }
            orderBlocks.push({
              id: `ob_bull_${k}`,
              direction: 'BULLISH',
              high: Number(data[k].high.toFixed(2)),
              low: Number(data[k].low.toFixed(2)),
              time: data[k].date,
              mitigated,
              score: mitigated ? 50 : 85,
            });
            break;
          }
        }
      } else if (data[i].close < data[i].open) {
        // Bearish impulse -> look back for last up candle
        for (let k = i - 1; k >= Math.max(0, i - 6); k--) {
          if (data[k].close > data[k].open) {
            let mitigated = false;
            for (let m = i + 1; m < n; m++) {
              if (data[m].high > data[k].high) {
                mitigated = true;
                break;
              }
            }
            orderBlocks.push({
              id: `ob_bear_${k}`,
              direction: 'BEARISH',
              high: Number(data[k].high.toFixed(2)),
              low: Number(data[k].low.toFixed(2)),
              time: data[k].date,
              mitigated,
              score: mitigated ? 50 : 85,
            });
            break;
          }
        }
      }
    }
  }

  // Deduplicate closest zones
  const activeOBs = orderBlocks.filter(ob => !ob.mitigated);
  const bullCount = activeOBs.filter(o => o.direction === 'BULLISH').length;
  const bearCount = activeOBs.filter(o => o.direction === 'BEARISH').length;
  const bias = bullCount > bearCount ? 'BULLISH' : (bearCount > bullCount ? 'BEARISH' : 'NEUTRAL');

  return { orderBlocks, fairValueGaps, bias };
}
