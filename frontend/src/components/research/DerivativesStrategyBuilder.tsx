import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import * as d3 from 'd3';
import anime from 'animejs';
import {
  Layers,
  Plus,
  Trash2,
  Copy,
  RefreshCw,
  TrendingUp,
  AlertTriangle,
  Play,
  RotateCcw,
  Bookmark,
  Download,
  CheckCircle2,
} from 'lucide-react';
import {
  fetchStrategyBuilderChain,
  analyzeStrategyPayoff,
  fetchBasketMargins,
  fetchPositions,
  placeOrder,
} from '../../utils/api';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import './DerivativesStrategyBuilder.css';
import { SectionHelpButton } from '../common/SectionHelpModal';

type BiasType = 'all' | 'bullish' | 'bearish' | 'neutral' | 'volatile';
type AnalyticsTab = 'payoff' | 'table' | 'greeks' | 'chain';

export interface StrategyLeg {
  id: string;
  active: boolean;
  side: 'BUY' | 'SELL';
  option_type: 'CE' | 'PE' | 'FUT';
  strike: number;
  lots: number;
  entry_price: number;
  iv: number;
  symbol?: string;
}

interface StrategyTemplate {
  id: string;
  name: string;
  bias: Exclude<BiasType, 'all'>;
  legs: Array<{
    side: 'BUY' | 'SELL';
    option_type: 'CE' | 'PE' | 'FUT';
    offset_steps: number;
    lots: number;
  }>;
}

const STRATEGY_TEMPLATES: StrategyTemplate[] = [
  { id: 'long_call', name: 'Long Call', bias: 'bullish', legs: [{ side: 'BUY', option_type: 'CE', offset_steps: 0, lots: 1 }] },
  { id: 'bull_call_spread', name: 'Bull Call Spread', bias: 'bullish', legs: [{ side: 'BUY', option_type: 'CE', offset_steps: 0, lots: 1 }, { side: 'SELL', option_type: 'CE', offset_steps: 2, lots: 1 }] },
  { id: 'bull_put_spread', name: 'Bull Put Spread', bias: 'bullish', legs: [{ side: 'SELL', option_type: 'PE', offset_steps: 0, lots: 1 }, { side: 'BUY', option_type: 'PE', offset_steps: -2, lots: 1 }] },
  { id: 'call_ratio_back', name: 'Call Ratio Backspread', bias: 'bullish', legs: [{ side: 'SELL', option_type: 'CE', offset_steps: 0, lots: 1 }, { side: 'BUY', option_type: 'CE', offset_steps: 2, lots: 2 }] },
  { id: 'synthetic_long', name: 'Synthetic Long', bias: 'bullish', legs: [{ side: 'BUY', option_type: 'CE', offset_steps: 0, lots: 1 }, { side: 'SELL', option_type: 'PE', offset_steps: 0, lots: 1 }] },

  { id: 'long_put', name: 'Long Put', bias: 'bearish', legs: [{ side: 'BUY', option_type: 'PE', offset_steps: 0, lots: 1 }] },
  { id: 'bear_put_spread', name: 'Bear Put Spread', bias: 'bearish', legs: [{ side: 'BUY', option_type: 'PE', offset_steps: 0, lots: 1 }, { side: 'SELL', option_type: 'PE', offset_steps: -2, lots: 1 }] },
  { id: 'bear_call_spread', name: 'Bear Call Spread', bias: 'bearish', legs: [{ side: 'SELL', option_type: 'CE', offset_steps: 0, lots: 1 }, { side: 'BUY', option_type: 'CE', offset_steps: 2, lots: 1 }] },
  { id: 'put_ratio_back', name: 'Put Ratio Backspread', bias: 'bearish', legs: [{ side: 'SELL', option_type: 'PE', offset_steps: 0, lots: 1 }, { side: 'BUY', option_type: 'PE', offset_steps: -2, lots: 2 }] },
  { id: 'synthetic_short', name: 'Synthetic Short', bias: 'bearish', legs: [{ side: 'SELL', option_type: 'CE', offset_steps: 0, lots: 1 }, { side: 'BUY', option_type: 'PE', offset_steps: 0, lots: 1 }] },

  { id: 'short_straddle', name: 'Short Straddle', bias: 'neutral', legs: [{ side: 'SELL', option_type: 'CE', offset_steps: 0, lots: 1 }, { side: 'SELL', option_type: 'PE', offset_steps: 0, lots: 1 }] },
  { id: 'short_strangle', name: 'Short Strangle', bias: 'neutral', legs: [{ side: 'SELL', option_type: 'CE', offset_steps: 2, lots: 1 }, { side: 'SELL', option_type: 'PE', offset_steps: -2, lots: 1 }] },
  { id: 'iron_condor', name: 'Iron Condor', bias: 'neutral', legs: [{ side: 'SELL', option_type: 'PE', offset_steps: -2, lots: 1 }, { side: 'BUY', option_type: 'PE', offset_steps: -4, lots: 1 }, { side: 'SELL', option_type: 'CE', offset_steps: 2, lots: 1 }, { side: 'BUY', option_type: 'CE', offset_steps: 4, lots: 1 }] },
  { id: 'iron_butterfly', name: 'Iron Butterfly', bias: 'neutral', legs: [{ side: 'SELL', option_type: 'CE', offset_steps: 0, lots: 1 }, { side: 'SELL', option_type: 'PE', offset_steps: 0, lots: 1 }, { side: 'BUY', option_type: 'CE', offset_steps: 3, lots: 1 }, { side: 'BUY', option_type: 'PE', offset_steps: -3, lots: 1 }] },

  { id: 'long_straddle', name: 'Long Straddle', bias: 'volatile', legs: [{ side: 'BUY', option_type: 'CE', offset_steps: 0, lots: 1 }, { side: 'BUY', option_type: 'PE', offset_steps: 0, lots: 1 }] },
  { id: 'long_strangle', name: 'Long Strangle', bias: 'volatile', legs: [{ side: 'BUY', option_type: 'CE', offset_steps: 2, lots: 1 }, { side: 'BUY', option_type: 'PE', offset_steps: -2, lots: 1 }] },
];

const SAVED_STRATEGIES_KEY = 'vaultra_saved_derivatives_strategies';

export function DerivativesStrategyBuilder() {
  const { accounts, activeAccount } = usePortfolioScope();
  const [underlying, setUnderlying] = useState<string>('NIFTY');
  const [customUnderlying, setCustomUnderlying] = useState<string>('');
  const [selectedExpiry, setSelectedExpiry] = useState<string>('');
  const [chainResp, setChainResp] = useState<any>(null);
  const [loadingChain, setLoadingChain] = useState<boolean>(true);

  const [biasFilter, setBiasFilter] = useState<BiasType>('all');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('iron_condor');
  const [analyticsTab, setAnalyticsTab] = useState<AnalyticsTab>('payoff');
  const [legs, setLegs] = useState<StrategyLeg[]>([]);

  const [targetSpot, setTargetSpot] = useState<number>(0);
  const [targetDte, setTargetDte] = useState<number>(7);
  const [ivShift, setIvShift] = useState<number>(0);
  const [analysis, setAnalysis] = useState<any>(null);
  const [marginData, setMarginData] = useState<any>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [spotRangeZoom, setSpotRangeZoom] = useState<'full' | '5pct' | '3pct'>('full');
  const [showPopBell, setShowPopBell] = useState<boolean>(false);
  const [greeksHoverIdx, setGreeksHoverIdx] = useState<number | null>(null);
  const [fillMode, setFillMode] = useState<'cross_spread' | 'patient_limit' | 'mid'>('cross_spread');
  const [oiHoverStrike, setOiHoverStrike] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const expiryPathRef = useRef<SVGPathElement | null>(null);

  const [savedStrategies, setSavedStrategies] = useState<Array<{ name: string; underlying: string; legs: StrategyLeg[] }>>(() => {
    try {
      return JSON.parse(localStorage.getItem(SAVED_STRATEGIES_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [executing, setExecuting] = useState<boolean>(false);
  const [execFeedback, setExecFeedback] = useState<string | null>(null);
  const chainWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (analyticsTab === 'chain' && chainWrapRef.current) {
      const atmRow = chainWrapRef.current.querySelector('.atm-row') as HTMLElement | null;
      if (atmRow) {
        chainWrapRef.current.scrollTop = Math.max(0, atmRow.offsetTop - chainWrapRef.current.clientHeight / 2 + atmRow.clientHeight / 2);
      }
    }
  }, [analyticsTab, chainResp]);

  const buildLegsFromTemplate = useCallback((tmpl: StrategyTemplate, chainData: any): StrategyLeg[] => {
    const rows = chainData?.chain || [];
    const atm = Number(chainData?.atm_strike || chainData?.spot_price || 0);
    const step = Number(chainData?.strike_step || 50);
    return tmpl.legs.map((l, idx) => {
      const targetStrike = atm + l.offset_steps * step;
      const row = rows.reduce((best: any, cur: any) => {
        if (!best) return cur;
        return Math.abs(cur.strike - targetStrike) < Math.abs(best.strike - targetStrike) ? cur : best;
      }, null);
      const strike = row ? Number(row.strike) : targetStrike;
      const sideData = l.option_type === 'PE' ? row?.pe : row?.ce;
      return {
        id: `${tmpl.id}-${idx}-${Date.now()}`,
        active: true,
        side: l.side,
        option_type: l.option_type,
        strike,
        lots: l.lots,
        entry_price: Number(sideData?.ltp || 0),
        iv: Number(sideData?.iv || chainData?.atm_iv || 15),
        symbol: sideData?.symbol,
      };
    });
  }, []);

  const loadChain = useCallback(async (sym: string, exp?: string, applyTemplateId?: string) => {
    setLoadingChain(true);
    setExecFeedback(null);
    try {
      const res = await fetchStrategyBuilderChain(sym, exp);
      setChainResp(res);
      if (res?.selected_expiry) setSelectedExpiry(res.selected_expiry);
      if (res?.spot_price > 0) setTargetSpot(res.spot_price);
      if (res?.dte_days > 0) setTargetDte(res.dte_days);
      if (applyTemplateId && res?.chain?.length) {
        const tmpl = STRATEGY_TEMPLATES.find(t => t.id === applyTemplateId) || STRATEGY_TEMPLATES[0];
        setLegs(buildLegsFromTemplate(tmpl, res));
      }
    } finally {
      setLoadingChain(false);
    }
  }, [buildLegsFromTemplate]);

  useEffect(() => {
    loadChain(underlying, undefined, selectedTemplateId);
  }, [underlying]);

  const spotPrice = Number(chainResp?.spot_price || 0);
  const lotSize = Number(chainResp?.lot_size || 1);
  const dteDays = Number(chainResp?.dte_days || 7);

  // Recompute Payoff & Greeks on legs or slider updates
  useEffect(() => {
    if (!spotPrice || legs.length === 0) {
      setAnalysis(null);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await analyzeStrategyPayoff({
        underlying,
        spot_price: spotPrice,
        lot_size: lotSize,
        dte_days: dteDays,
        target_dte_days: targetDte,
        iv_shift_pct: ivShift,
        target_spot: targetSpot || spotPrice,
        fill_mode: fillMode,
        legs,
      });
      setAnalysis(res);
    }, 90);
    return () => clearTimeout(timer);
  }, [legs, spotPrice, lotSize, dteDays, targetDte, ivShift, targetSpot, fillMode, underlying]);

  // Recompute Basket Margin on leg changes
  useEffect(() => {
    const active = legs.filter(l => l.active && l.lots > 0);
    if (!active.length) {
      setMarginData(null);
      return;
    }
    const timer = setTimeout(async () => {
      const orders = active.map(l => ({
        exchange: 'NFO',
        tradingsymbol: l.symbol || `${underlying}${selectedExpiry}${l.strike}${l.option_type}`,
        transaction_type: l.side,
        variety: 'regular',
        product: 'NRML',
        order_type: 'MARKET',
        quantity: l.lots * lotSize,
        price: l.entry_price,
      }));
      const mRes = await fetchBasketMargins(orders);
      setMarginData(mRes?.data || null);
    }, 180);
    return () => clearTimeout(timer);
  }, [legs, underlying, selectedExpiry, lotSize]);

  const handleApplyTemplate = (tmpl: StrategyTemplate) => {
    setSelectedTemplateId(tmpl.id);
    if (chainResp?.chain?.length) {
      setLegs(buildLegsFromTemplate(tmpl, chainResp));
    }
  };

  const handleAddLegFromChain = (strike: number, optType: 'CE' | 'PE', side: 'BUY' | 'SELL', ltp: number, iv: number, sym?: string) => {
    setLegs(prev => [
      ...prev,
      {
        id: `leg-${Date.now()}-${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Date.now().toString(36)}`,
        active: true,
        side,
        option_type: optType,
        strike,
        lots: 1,
        entry_price: Number(ltp || 0),
        iv: Number(iv || chainResp?.atm_iv || 15),
        symbol: sym,
      },
    ]);
  };

  const handleAddBlankLeg = () => {
    const atm = Number(chainResp?.atm_strike || spotPrice || 0);
    const row = (chainResp?.chain || []).find((r: any) => Number(r.strike) === atm) || (chainResp?.chain || [])[0];
    handleAddLegFromChain(
      row ? Number(row.strike) : atm,
      'CE',
      'BUY',
      Number(row?.ce?.ltp || 0),
      Number(row?.ce?.iv || chainResp?.atm_iv || 15),
      row?.ce?.symbol
    );
  };

  const updateLeg = (id: string, patch: Partial<StrategyLeg>) => {
    setLegs(prev => prev.map(l => {
      if (l.id !== id) return l;
      const next = { ...l, ...patch };
      if ((patch.strike !== undefined || patch.option_type !== undefined) && chainResp?.chain?.length && next.option_type !== 'FUT') {
        const row = chainResp.chain.find((r: any) => Number(r.strike) === Number(next.strike));
        if (row) {
          const sd = next.option_type === 'PE' ? row.pe : row.ce;
          if (sd) {
            next.entry_price = Number(sd.ltp || 0);
            next.iv = Number(sd.iv || next.iv);
            next.symbol = sd.symbol;
          }
        }
      }
      return next;
    }));
  };

  const handleImportLivePositions = async () => {
    const res = await fetchPositions();
    const list = Array.isArray(res) ? res : [];
    const fno = list.filter((p: any) =>
      String(p.exchange || '').toUpperCase() === 'NFO' && Number(p.quantity || 0) !== 0
    );
    if (!fno.length) {
      setExecFeedback('No open NFO positions found in connected vaults.');
      return;
    }
    const imported: StrategyLeg[] = fno.map((p: any, idx: number) => {
      const ts = String(p.tradingsymbol || '');
      const isPe = ts.endsWith('PE');
      const isCe = ts.endsWith('CE');
      const m = ts.match(/(\d+)(CE|PE)$/);
      return {
        id: `pos-${idx}-${Date.now()}`,
        active: true,
        side: Number(p.quantity) > 0 ? 'BUY' : 'SELL',
        option_type: isPe ? 'PE' : isCe ? 'CE' : 'FUT',
        strike: m ? Number(m[1]) : Number(chainResp?.atm_strike || spotPrice),
        lots: Math.max(1, Math.round(Math.abs(Number(p.quantity)) / Math.max(1, lotSize))),
        entry_price: Number(p.average_price || p.last_price || 0),
        iv: Number(chainResp?.atm_iv || 15),
        symbol: ts,
      };
    });
    setLegs(imported);
    setExecFeedback(`Imported ${imported.length} live F&O position(s).`);
  };

  const handleSaveStrategy = () => {
    if (!legs.length) return;
    const name = `${underlying} · ${STRATEGY_TEMPLATES.find(t => t.id === selectedTemplateId)?.name || 'Custom'} (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
    const next = [{ name, underlying, legs }, ...savedStrategies].slice(0, 12);
    setSavedStrategies(next);
    localStorage.setItem(SAVED_STRATEGIES_KEY, JSON.stringify(next));
    setExecFeedback(`Saved "${name}" locally.`);
  };

  const handleExecuteStrategy = async () => {
    const active = legs.filter(l => l.active && l.lots > 0);
    if (!active.length) return;
    const targetAcc = activeAccount || accounts.find(a => a.status === 'connected') || accounts[0];
    if (!targetAcc) {
      setExecFeedback('Connect a broker vault first to route strategy legs.');
      return;
    }
    setExecuting(true);
    setExecFeedback(null);
    let okCount = 0;
    try {
      for (const leg of active) {
        const res = await placeOrder({
          accounts: [targetAcc.id],
          symbol: leg.symbol || `${underlying}${leg.strike}${leg.option_type}`,
          transactionType: leg.side,
          orderType: 'MARKET',
          product: 'NRML',
          quantity: leg.lots * lotSize,
          price: leg.entry_price,
        });
        if (res?.status === 'success') okCount += 1;
      }
      setExecFeedback(`Routed ${okCount}/${active.length} strategy legs to ${targetAcc.label}.`);
    } catch (err: any) {
      setExecFeedback(err?.message || 'Strategy basket dispatch failed.');
    } finally {
      setExecuting(false);
    }
  };

  const visibleTemplates = useMemo(
    () => (biasFilter === 'all' ? STRATEGY_TEMPLATES : STRATEGY_TEMPLATES.filter(t => t.bias === biasFilter)),
    [biasFilter]
  );

  // D3.js Chart Geometry (Scales, Generators, Ticks, Bisector)
  const chartGeom = useMemo(() => {
    const rawCurve: any[] = analysis?.payoff_curve || [];
    if (rawCurve.length < 2) return null;

    const spotRef = chainResp?.spot_price || rawCurve[Math.floor(rawCurve.length / 2)]?.spot || 0;
    const curve =
      spotRangeZoom === 'full' || spotRef <= 0
        ? rawCurve
        : rawCurve.filter(p => {
            const pct = Math.abs(p.spot - spotRef) / spotRef;
            return pct <= (spotRangeZoom === '3pct' ? 0.032 : 0.052);
          });
    if (curve.length < 2) return null;

    const W = 680;
    const H = 260;
    const PAD = { l: 58, r: 18, t: 18, b: 30 };
    const iw = W - PAD.l - PAD.r;
    const ih = H - PAD.t - PAD.b;

    const minX = curve[0].spot;
    const maxX = curve[curve.length - 1].spot;
    const allY = curve.flatMap(p => [p.expiry_pnl, p.target_pnl, 0]);
    let minY = Math.min(...allY);
    let maxY = Math.max(...allY);
    if (maxY - minY < 100) {
      maxY += 500;
      minY -= 500;
    }
    const padY = (maxY - minY) * 0.1;

    const xScale = d3.scaleLinear().domain([minX, maxX]).range([PAD.l, W - PAD.r]);
    const yScale = d3.scaleLinear().domain([minY - padY, maxY + padY]).nice().range([H - PAD.b, PAD.t]);

    const xOf = (s: number) => xScale(s);
    const yOf = (v: number) => yScale(v);
    const zeroY = yScale(0);

    const expLine = d3.line<any>().x(d => xScale(d.spot)).y(d => yScale(d.expiry_pnl)).curve(d3.curveLinear);
    const tgtLine = d3.line<any>().x(d => xScale(d.spot)).y(d => yScale(d.target_pnl)).curve(d3.curveMonotoneX);
    const areaGen = d3.area<any>().x(d => xScale(d.spot)).y0(zeroY).y1(d => yScale(d.expiry_pnl)).curve(d3.curveLinear);

    const expPath = expLine(curve) || '';
    const tgtPath = tgtLine(curve) || '';
    const areaPath = areaGen(curve) || '';
    const yTicks = yScale.ticks(5);
    const xTicks = xScale.ticks(5);
    const bisectSpot = d3.bisector<any, number>(d => d.spot).left;

    // #22: Log-normal probability density & POP shaded area (strictly from spotPrice, atm_iv, dteDays)
    const atmIv = Number(chainResp?.atm_iv || 0);
    let popBell: { bellPath: string; profitBellPath: string } | null = null;
    if (spotPrice > 0 && atmIv > 0 && dteDays > 0) {
      const sigmaAnn = atmIv / 100;
      const tYears = dteDays / 365;
      const sigmaT = sigmaAnn * Math.sqrt(tYears);
      const mu = (0.065 - 0.5 * sigmaAnn * sigmaAnn) * tYears;
      const dense: Array<{ spot: number; expiry_pnl: number; pdf: number }> = [];
      for (let i = 0; i < curve.length; i++) {
        const p = curve[i];
        if (p.spot > 0) {
          const z = (Math.log(p.spot / spotPrice) - mu) / sigmaT;
          const pdf = Math.exp(-0.5 * z * z) / (p.spot * sigmaT * Math.sqrt(2 * Math.PI));
          dense.push({ spot: p.spot, expiry_pnl: p.expiry_pnl, pdf });
        }
        if (i < curve.length - 1) {
          const n = curve[i + 1];
          if ((p.expiry_pnl > 0 && n.expiry_pnl < 0) || (p.expiry_pnl < 0 && n.expiry_pnl > 0)) {
            const frac = Math.abs(p.expiry_pnl) / (Math.abs(p.expiry_pnl) + Math.abs(n.expiry_pnl));
            const sCross = p.spot + frac * (n.spot - p.spot);
            if (sCross > 0) {
              const zc = (Math.log(sCross / spotPrice) - mu) / sigmaT;
              const pdfC = Math.exp(-0.5 * zc * zc) / (sCross * sigmaT * Math.sqrt(2 * Math.PI));
              dense.push({ spot: sCross, expiry_pnl: 0, pdf: pdfC });
            }
          }
        }
      }
      const maxPdf = Math.max(0, ...dense.map(d => d.pdf));
      if (maxPdf > 0 && dense.length >= 2) {
        const baseY = H - PAD.b;
        const maxBellH = ih * 0.42;
        const bellArea = d3
          .area<{ spot: number; expiry_pnl: number; pdf: number }>()
          .x(d => xScale(d.spot))
          .y0(baseY)
          .y1(d => baseY - (d.pdf / maxPdf) * maxBellH)
          .curve(d3.curveMonotoneX);
        const profitBellArea = d3
          .area<{ spot: number; expiry_pnl: number; pdf: number }>()
          .defined(d => d.expiry_pnl >= 0)
          .x(d => xScale(d.spot))
          .y0(baseY)
          .y1(d => baseY - (d.pdf / maxPdf) * maxBellH)
          .curve(d3.curveMonotoneX);
        popBell = {
          bellPath: bellArea(dense) || '',
          profitBellPath: profitBellArea(dense) || '',
        };
      }
    }

    return {
      W, H, PAD, iw, ih, minX, maxX,
      minY: yScale.domain()[0],
      maxY: yScale.domain()[1],
      zeroY, xOf, yOf, expPath, tgtPath, areaPath, yTicks, xTicks, bisectSpot, curve, popBell,
    };
  }, [analysis, spotRangeZoom, chainResp, spotPrice, dteDays]);

  // #20: Greeks Sensitivity Surface across payoff_curve Spot range
  const greeksGeom = useMemo(() => {
    const rawCurve: any[] = analysis?.payoff_curve || [];
    const activeLegs = legs.filter(l => l.active);
    if (rawCurve.length < 2 || activeLegs.length === 0) return null;

    const tYears = Math.max(0, targetDte) / 365;
    const sqrtT = Math.sqrt(tYears);
    const fallbackIv = Number(chainResp?.atm_iv || 0);
    const r = 0.065;

    const points = rawCurve.map(p => {
      const s = Number(p.spot);
      let gamma = 0;
      let theta = 0;
      let vega = 0;

      if (s > 0 && tYears > 1e-6) {
        for (const leg of activeLegs) {
          if (leg.option_type === 'FUT') continue;
          const baseIv = leg.iv > 0 ? leg.iv : fallbackIv;
          if (baseIv <= 0) continue;
          const sigma = Math.max(0.01, (baseIv + ivShift) / 100);
          const strike = Number(leg.strike || s);
          if (strike <= 0) continue;
          const sign = leg.side === 'BUY' ? 1 : -1;
          const qty = Math.max(1, leg.lots) * lotSize;

          const d1 = (Math.log(s / strike) + (r + 0.5 * sigma * sigma) * tYears) / (sigma * sqrtT);
          const d2 = d1 - sigma * sqrtT;
          const pdfD1 = Math.exp(-0.5 * d1 * d1) / Math.sqrt(2 * Math.PI);
          const disc = Math.exp(-r * tYears);

          // Standard normal CDF approximation
          const cdf = (x: number) => {
            const t = 1 / (1 + 0.2316419 * Math.abs(x));
            const poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
            const res = 1 - (Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI)) * poly;
            return x >= 0 ? res : 1 - res;
          };

          const legGamma = pdfD1 / (s * sigma * sqrtT);
          const legVega1Pct = (s * pdfD1 * sqrtT) / 100;
          const thetaAnnual =
            leg.option_type === 'CE'
              ? -(s * pdfD1 * sigma) / (2 * sqrtT) - r * strike * disc * cdf(d2)
              : -(s * pdfD1 * sigma) / (2 * sqrtT) + r * strike * disc * cdf(-d2);
          const legThetaDaily = thetaAnnual / 365;

          gamma += sign * legGamma * qty;
          theta += sign * legThetaDaily * qty;
          vega += sign * legVega1Pct * qty;
        }
      }

      return {
        spot: s,
        delta: Number(p.net_delta ?? 0),
        gamma: Number(gamma.toFixed(4)),
        theta: Number(theta.toFixed(2)),
        vega: Number(vega.toFixed(2)),
      };
    });

    const W = 680;
    const H = 220;
    const PAD = { l: 48, r: 18, t: 18, b: 28 };
    const iw = W - PAD.l - PAD.r;
    const ih = H - PAD.t - PAD.b;

    const minX = points[0].spot;
    const maxX = points[points.length - 1].spot;
    const xScale = d3.scaleLinear().domain([minX, maxX]).range([PAD.l, W - PAD.r]);
    const yScale = d3.scaleLinear().domain([-1.08, 1.08]).range([H - PAD.b, PAD.t]);

    const maxDelta = Math.max(1e-6, ...points.map(p => Math.abs(p.delta)));
    const maxGamma = Math.max(1e-6, ...points.map(p => Math.abs(p.gamma)));
    const maxTheta = Math.max(1e-6, ...points.map(p => Math.abs(p.theta)));
    const maxVega = Math.max(1e-6, ...points.map(p => Math.abs(p.vega)));

    const mkLine = (pick: (d: (typeof points)[number]) => number, norm: number) =>
      d3
        .line<(typeof points)[number]>()
        .x(d => xScale(d.spot))
        .y(d => yScale(pick(d) / norm))
        .curve(d3.curveMonotoneX)(points) || '';

    return {
      W, H, PAD, iw, ih, minX, maxX,
      zeroY: yScale(0),
      xOf: (s: number) => xScale(s),
      yOfNorm: (v: number) => yScale(v),
      xTicks: xScale.ticks(6),
      bisectSpot: d3.bisector<(typeof points)[number], number>(d => d.spot).left,
      deltaPath: mkLine(d => d.delta, maxDelta),
      gammaPath: mkLine(d => d.gamma, maxGamma),
      thetaPath: mkLine(d => d.theta, maxTheta),
      vegaPath: mkLine(d => d.vega, maxVega),
      points,
    };
  }, [analysis, legs, targetDte, ivShift, lotSize, chainResp]);

  // #21: OI & OI-Change Butterfly Histogram centered around ATM strike
  const chainButterflyGeom = useMemo(() => {
    const rows: any[] = chainResp?.chain || [];
    if (rows.length === 0) return null;

    let atmIdx = rows.findIndex(r => Boolean(r.is_atm));
    if (atmIdx < 0 && spotPrice > 0) {
      let bestDist = Infinity;
      rows.forEach((r, i) => {
        const d = Math.abs(Number(r.strike) - spotPrice);
        if (d < bestDist) {
          bestDist = d;
          atmIdx = i;
        }
      });
    }
    if (atmIdx < 0) atmIdx = Math.floor(rows.length / 2);

    const start = Math.max(0, atmIdx - 7);
    const end = Math.min(rows.length, atmIdx + 8);
    const slice = rows.slice(start, end);
    const maxOi = Math.max(0, ...slice.flatMap(r => [Number(r.ce?.oi || 0), Number(r.pe?.oi || 0)]));
    if (slice.length === 0 || maxOi <= 0) return null;

    const W = 680;
    const H = Math.max(190, slice.length * 17 + 34);
    const PAD = { l: 44, r: 44, t: 18, b: 18 };
    const centerX = W / 2;
    const strikeColHalf = 36;
    const halfBarW = centerX - strikeColHalf - PAD.l;

    const yScale = d3
      .scaleBand<number>()
      .domain(slice.map(r => Number(r.strike)))
      .range([PAD.t, H - PAD.b])
      .padding(0.24);
    const xLen = d3.scaleLinear().domain([0, maxOi]).range([0, halfBarW]);

    return {
      W, H, PAD, centerX, strikeColHalf, maxOi, yScale, xLen, slice,
    };
  }, [chainResp, spotPrice]);

  // Anime.js Entrance & Payoff Path Draw Choreography
  useEffect(() => {
    if (!rootRef.current || !analysis?.payoff_curve?.length) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const root = rootRef.current;
    const kpiTargets = root.querySelectorAll('.dsb-kpi-card');
    const legTargets = root.querySelectorAll('.dsb-leg-row');
    const pathEl = expiryPathRef.current;

    const tl = anime.timeline({
      easing: 'spring(1, 80, 12, 0)',
    });

    if (pathEl && analyticsTab === 'payoff') {
      const len = pathEl.getTotalLength ? pathEl.getTotalLength() : 0;
      if (len > 0) {
        tl.add({
          targets: pathEl,
          strokeDashoffset: [len, 0],
          strokeDasharray: [len, len],
          easing: 'easeOutQuart',
          duration: 620,
          complete: () => {
            pathEl.style.strokeDasharray = 'none';
            pathEl.style.strokeDashoffset = '0';
          },
        });
      }
    }

    if (kpiTargets.length) {
      tl.add(
        {
          targets: kpiTargets,
          translateY: [8, 0],
          opacity: [0.45, 1],
          delay: anime.stagger(40),
          duration: 420,
        },
        0
      );
    }

    if (legTargets.length) {
      tl.add(
        {
          targets: legTargets,
          translateX: [-6, 0],
          opacity: [0.55, 1],
          delay: anime.stagger(35),
          duration: 380,
        },
        40
      );
    }

    return () => {
      anime.remove([kpiTargets, legTargets, pathEl]);
    };
  }, [selectedTemplateId, analyticsTab]);

  const hoveredPoint = hoverIdx !== null && chartGeom?.curve[hoverIdx] ? chartGeom.curve[hoverIdx] : null;
  const summary = analysis?.summary;
  const greeks = analysis?.greeks;
  const universe = chainResp?.fno_universe || [
    { symbol: 'NIFTY', lot_size: 75 },
    { symbol: 'BANKNIFTY', lot_size: 30 },
    { symbol: 'FINNIFTY', lot_size: 65 },
    { symbol: 'MIDCPNIFTY', lot_size: 120 },
  ];

  return (
    <div className="dsb-page" ref={rootRef}>
      {/* ── Top Command Bar ── */}
      <div className="dsb-header-bar">
        <div className="dsb-title-block">
          <div className="dsb-title-icon">
            <Layers size={18} />
          </div>
          <div>
            <h1 className="dsb-title">Derivatives Strategy Builder</h1>
            <p className="dsb-subtitle">
              Multi-leg payoff simulator, T+N Black-Scholes Greeks, POP, 1SD/2SD bands &amp; live basket margin
            </p>
          </div>
        </div>

        <div className="dsb-controls-row">
          <select
            aria-label="Select Underlying"
            className="dsb-select"
            value={underlying}
            onChange={e => setUnderlying(e.target.value)}
          >
            {universe.map((u: any) => (
              <option key={u.symbol} value={u.symbol}>{u.symbol} (Lot {u.lot_size})</option>
            ))}
          </select>

          <form
            onSubmit={e => {
              e.preventDefault();
              if (customUnderlying.trim()) setUnderlying(customUnderlying.trim().toUpperCase());
            }}
            style={{ display: 'inline-flex', gap: '4px' }}
          >
            <input
              aria-label="Custom F&O Symbol"
              className="dsb-input"
              style={{ width: '110px' }}
              placeholder="Custom sym..."
              value={customUnderlying}
              onChange={e => setCustomUnderlying(e.target.value)}
            />
          </form>

          <select
            aria-label="Select Expiry"
            className="dsb-select"
            value={selectedExpiry}
            onChange={e => {
              setSelectedExpiry(e.target.value);
              loadChain(underlying, e.target.value, selectedTemplateId);
            }}
          >
            {(chainResp?.expiries || []).map((exp: string) => (
              <option key={exp} value={exp}>{exp}</option>
            ))}
          </select>

          <button type="button" className="dsb-pill-btn" onClick={() => loadChain(underlying, selectedExpiry)}>
            <RefreshCw size={13} className={loadingChain ? 'spin' : ''} />
            <span>Refresh</span>
          </button>

          <button type="button" className="dsb-pill-btn" onClick={handleImportLivePositions}>
            <Download size={13} />
            <span>Import Positions</span>
          </button>

          <button type="button" className="dsb-pill-btn" onClick={handleSaveStrategy}>
            <Bookmark size={13} />
            <span>Save</span>
          </button>
          <SectionHelpButton guideKey="labStrategyBuilder" title="Derivatives Strategy Builder Guide" />
        </div>
      </div>

      {/* ── Live Spot / ATM / IV Telemetry Strip ── */}
      <div className="dsb-spot-strip">
        <div className="dsb-spot-pill">
          <span>Spot:</span>
          <strong className="mono">{spotPrice > 0 ? formatCurrency(spotPrice) : 'Unavailable'}</strong>
        </div>
        <div className="dsb-spot-pill">
          <span>ATM Strike:</span>
          <strong className="mono">{chainResp?.atm_strike || '—'}</strong>
        </div>
        <div className="dsb-spot-pill">
          <span>ATM IV:</span>
          <strong className="mono">{chainResp?.atm_iv ? `${chainResp.atm_iv}%` : '—'}</strong>
        </div>
        <div className="dsb-spot-pill">
          <span>Lot Size:</span>
          <strong className="mono">{lotSize}</strong>
        </div>
        <div className="dsb-spot-pill">
          <span>DTE:</span>
          <strong className="mono">{dteDays}d</strong>
        </div>
        {savedStrategies.length > 0 && (
          <select
            aria-label="Load Saved Strategy"
            className="dsb-select"
            style={{ marginLeft: 'auto', minHeight: '28px', padding: '3px 8px', fontSize: '11.5px' }}
            defaultValue=""
            onChange={e => {
              const found = savedStrategies[Number(e.target.value)];
              if (found) {
                setUnderlying(found.underlying);
                setLegs(found.legs);
              }
            }}
          >
            <option value="" disabled>Load Saved ({savedStrategies.length})</option>
            {savedStrategies.map((s, i) => (
              <option key={`${s.name}-${i}`} value={i}>{s.name}</option>
            ))}
          </select>
        )}
      </div>

      {chainResp?.status === 'unavailable' && (
        <div className="dsb-unavailable-banner" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={15} />
            <span>{chainResp.message || `Live NSE option chain is currently unavailable for ${underlying}.`}</span>
          </div>
          <button type="button" className="dsb-pill-btn" onClick={() => loadChain(underlying, selectedExpiry)}>
            Retry Live Feed
          </button>
        </div>
      )}

      {execFeedback && (
        <div className="dsb-unavailable-banner" style={{ color: 'var(--accent-cyan)', borderColor: 'color-mix(in srgb, var(--accent-cyan) 35%, transparent)', background: 'color-mix(in srgb, var(--accent-cyan) 10%, transparent)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={15} />
            <span>{execFeedback}</span>
          </div>
        </div>
      )}

      {/* ── Ready-Made Strategy Templates Strip ── */}
      <div className="dsb-templates-card">
        <div className="dsb-templates-top">
          <h2 className="dsb-panel-title">
            <TrendingUp size={14} />
            <span>Ready-Made Strategies</span>
          </h2>
          <div className="dsb-outlook-pills">
            {(['all', 'bullish', 'bearish', 'neutral', 'volatile'] as BiasType[]).map(b => (
              <button
                key={b}
                type="button"
                className={`dsb-pill-btn ${biasFilter === b ? 'active' : ''}`}
                onClick={() => setBiasFilter(b)}
              >
                {b === 'all' ? 'All Views' : b.charAt(0).toUpperCase() + b.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="dsb-template-grid">
          {visibleTemplates.map(tmpl => (
            <button
              key={tmpl.id}
              type="button"
              className={`dsb-template-chip ${selectedTemplateId === tmpl.id ? 'selected' : ''}`}
              onClick={() => handleApplyTemplate(tmpl)}
            >
              <span className={`dsb-bias-dot ${tmpl.bias}`} />
              <span>{tmpl.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Main 2-Column Workspace ── */}
      <div className="dsb-workspace">
        {/* Left: Strategy Legs + Margin + Basket Execute */}
        <div className="dsb-panel">
          <div className="dsb-panel-header">
            <h2 className="dsb-panel-title">Strategy Legs ({legs.length})</h2>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button type="button" className="dsb-pill-btn" onClick={handleAddBlankLeg}>
                <Plus size={13} />
                <span>Add Leg</span>
              </button>
              <button type="button" className="dsb-pill-btn" onClick={() => setLegs([])}>
                <Trash2 size={13} />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="dsb-legs-list">
            {legs.length > 0 && (
              <div className="dsb-legs-head" aria-hidden="true">
                <span>On</span>
                <span>Side</span>
                <span>Type</span>
                <span>Strike</span>
                <span>Lots</span>
                <span>Entry ₹</span>
                <span style={{ textAlign: 'right' }}>Act</span>
              </div>
            )}
            {legs.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                Select a ready-made strategy above or click &ldquo;Add Leg&rdquo; / pick strikes from the Option Chain.
              </div>
            ) : (
              legs.map(leg => (
                <div key={leg.id} className={`dsb-leg-row ${leg.active ? '' : 'muted'}`}>
                  <input
                    type="checkbox"
                    aria-label="Toggle leg active"
                    checked={leg.active}
                    onChange={e => updateLeg(leg.id, { active: e.target.checked })}
                  />
                  <button
                    type="button"
                    className={`dsb-side-btn ${leg.side.toLowerCase()}`}
                    onClick={() => updateLeg(leg.id, { side: leg.side === 'BUY' ? 'SELL' : 'BUY' })}
                  >
                    {leg.side}
                  </button>
                  <select
                    aria-label="Leg Option Type"
                    className="dsb-mini-select"
                    value={leg.option_type}
                    onChange={e => updateLeg(leg.id, { option_type: e.target.value as 'CE' | 'PE' | 'FUT' })}
                  >
                    <option value="CE">CE</option>
                    <option value="PE">PE</option>
                    <option value="FUT">FUT</option>
                  </select>
                  <label className="dsb-leg-field">
                    <span className="dsb-leg-field-label">Strike</span>
                    <select
                      aria-label="Leg Strike"
                      className="dsb-mini-select mono"
                      disabled={leg.option_type === 'FUT'}
                      value={leg.strike}
                      onChange={e => updateLeg(leg.id, { strike: Number(e.target.value) })}
                    >
                      {(chainResp?.chain || []).length > 0 ? (
                        chainResp.chain.map((r: any) => (
                          <option key={r.strike} value={r.strike}>{r.strike}</option>
                        ))
                      ) : (
                        <option value={leg.strike}>{leg.strike}</option>
                      )}
                    </select>
                  </label>
                  <label className="dsb-leg-field">
                    <span className="dsb-leg-field-label">Lots</span>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      aria-label="Lots"
                      className="dsb-mini-input mono"
                      title={`${leg.lots * lotSize} units`}
                      value={leg.lots}
                      onChange={e => updateLeg(leg.id, { lots: Math.max(1, Number(e.target.value)) })}
                    />
                  </label>
                  <label className="dsb-leg-field">
                    <span className="dsb-leg-field-label">Entry ₹</span>
                    <input
                      type="number"
                      step="0.05"
                      aria-label="Entry Price"
                      className="dsb-mini-input mono"
                      value={leg.entry_price}
                      onChange={e => updateLeg(leg.id, { entry_price: Math.max(0, Number(e.target.value)) })}
                    />
                  </label>
                  <div className="dsb-icon-actions">
                    <button
                      type="button"
                      className="dsb-icon-btn"
                      title="Clone leg"
                      aria-label="Clone leg"
                      onClick={() => setLegs(prev => [...prev, { ...leg, id: `clone-${Date.now()}-${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : prev.length}` }])}
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      type="button"
                      className="dsb-icon-btn"
                      title="Remove leg"
                      aria-label="Remove leg"
                      onClick={() => setLegs(prev => prev.filter(x => x.id !== leg.id))}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Basket Margin & Execution */}
          <div className="dsb-margin-box">
            <div className="dsb-margin-stats">
              <div>
                <span style={{ color: 'var(--text-muted)' }}>
                  {marginData?.final?.total ? 'Est. Margin: ' : 'Capital at Risk: '}
                </span>
                <strong className="mono">
                  {marginData?.final?.total
                    ? formatCurrency(marginData.final.total)
                    : (summary && typeof summary.max_loss === 'number' && summary.max_loss < 0
                        ? formatCurrency(Math.abs(summary.max_loss))
                        : '—')}
                </strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Net Premium: </span>
                <strong className={`mono ${(summary?.net_credit_debit || 0) >= 0 ? 'profit' : 'loss'}`}>
                  {summary ? `${summary.net_credit_debit >= 0 ? '+' : ''}${formatCurrency(summary.net_credit_debit)}` : '—'}
                </strong>
              </div>
              {marginData?.initial?.total > marginData?.final?.total && (
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Hedge Benefit: </span>
                  <strong className="mono" style={{ color: 'var(--profit-green)' }}>
                    {formatCurrency(marginData.initial.total - marginData.final.total)}
                  </strong>
                </div>
              )}
            </div>

            <button
              type="button"
              className="dsb-execute-btn"
              disabled={executing || legs.filter(l => l.active).length === 0}
              onClick={handleExecuteStrategy}
            >
              <Play size={14} />
              <span>
                {executing ? 'Routing Strategy Basket…' : `Trade ${legs.filter(l => l.active).length} Active Legs (NRML)`}
              </span>
            </button>
          </div>
        </div>

        {/* Right: Payoff Summary, Interactive Chart, Sliders, P&L Matrix & Option Chain */}
        <div className="dsb-panel">
          <div className="dsb-metrics-grid" aria-live="polite">
            <div className="dsb-metric-box">
              <span className="dsb-metric-label">Max Profit</span>
              <span className="dsb-metric-value profit mono">
                {summary?.max_profit === 'Unlimited' ? 'Unlimited' : summary ? formatCurrency(summary.max_profit) : '—'}
              </span>
            </div>
            <div className="dsb-metric-box">
              <span className="dsb-metric-label">Max Loss</span>
              <span className="dsb-metric-value loss mono">
                {summary?.max_loss === 'Unlimited' ? 'Unlimited' : summary ? formatCurrency(summary.max_loss) : '—'}
              </span>
            </div>
            <div className="dsb-metric-box">
              <span className="dsb-metric-label">Prob. of Profit (POP)</span>
              <span className="dsb-metric-value cyan mono">
                {summary ? `${summary.pop_pct}%` : '—'}
              </span>
            </div>
            <div className="dsb-metric-box">
              <span className="dsb-metric-label">Risk : Reward</span>
              <span className="dsb-metric-value mono">{summary?.risk_reward || '—'}</span>
            </div>
            <div className="dsb-metric-box">
              <span className="dsb-metric-label">Breakeven(s)</span>
              <span className="dsb-metric-value mono" style={{ fontSize: '12px' }}>
                {summary?.breakevens?.length
                  ? summary.breakevens.map((b: any) => `${formatNumber(Math.round(b.spot))} (${b.pct_from_spot > 0 ? '+' : ''}${b.pct_from_spot}%)`).join(' · ')
                  : '—'}
              </span>
            </div>
            <div className="dsb-metric-box">
              <span className="dsb-metric-label">Projected P&amp;L @ Target</span>
              <span className={`dsb-metric-value mono ${(analysis?.target_summary?.target_pnl || 0) >= 0 ? 'profit' : 'loss'}`}>
                {analysis?.target_summary ? formatCurrency(analysis.target_summary.target_pnl) : '—'}
              </span>
              {summary?.statutory_fees !== undefined && (
                <span className="dsb-metric-sub mono">
                  Fees: {formatCurrency(summary.statutory_fees)} &middot; Fwd: {summary?.forward_price ? formatNumber(summary.forward_price) : '—'}
                </span>
              )}
            </div>
          </div>

          {/* Analytics View Switcher */}
          <div className="dsb-panel-header">
            <div className="dsb-tab-rail" role="tablist" aria-label="Strategy Analytics Views">
              {([
                { id: 'payoff', label: 'Payoff Graph' },
                { id: 'table', label: 'P&L Table' },
                { id: 'greeks', label: 'Greeks' },
                { id: 'chain', label: 'Option Chain' },
              ] as Array<{ id: AnalyticsTab; label: string }>).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={analyticsTab === tab.id}
                  className={`dsb-tab-btn ${analyticsTab === tab.id ? 'active' : ''}`}
                  onClick={() => setAnalyticsTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {analyticsTab === 'payoff' && (
              <div className="dsb-controls-cluster">
                <select
                  aria-label="Fill Realism Mode"
                  className="dsb-mini-select"
                  value={fillMode}
                  onChange={(e) => setFillMode(e.target.value as 'cross_spread' | 'patient_limit' | 'mid')}
                  title="Order book fill assumption for spread EV & statutory charge estimate"
                >
                  <option value="cross_spread">Fill: Cross Bid/Ask</option>
                  <option value="patient_limit">Fill: Patient Limit</option>
                  <option value="mid">Fill: Theoretical Mid</option>
                </select>
                <button
                  type="button"
                  className="dsb-pill-btn"
                  onClick={() => {
                    setTargetSpot(spotPrice);
                    setTargetDte(dteDays);
                    setIvShift(0);
                  }}
                >
                  <RotateCcw size={12} />
                  <span>Reset Sliders</span>
                </button>
              </div>
            )}
          </div>

          {analyticsTab === 'payoff' && (
            <>
              {analysis?.summary && (
                <div className="dsb-param-ribbon">
                  <span className="dsb-param-chip">
                    <span className="dsb-param-lbl">SPOT / FWD</span>
                    <strong className="mono">{formatNumber(Math.round(spotPrice))} / {formatNumber(Math.round(analysis.summary.forward_price || spotPrice))}</strong>
                  </span>
                  <span className="dsb-param-chip">
                    <span className="dsb-param-lbl">HORIZON · IV SHIFT</span>
                    <strong className="mono">{dteDays}d → T+{Math.max(0, dteDays - targetDte)}d ({ivShift >= 0 ? `+${ivShift}` : ivShift}%)</strong>
                  </span>
                  <span className="dsb-param-chip">
                    <span className="dsb-param-lbl">NET PREMIUM</span>
                    <strong className={`mono ${(analysis.summary.net_credit_debit || 0) >= 0 ? 'profit' : 'loss'}`}>
                      {(analysis.summary.net_credit_debit || 0) >= 0 ? '+' : ''}{formatCurrency(analysis.summary.net_credit_debit || 0)}
                    </strong>
                  </span>
                  {analysis?.desk_diagnostics?.daily_gamma_theta_breakeven && (
                    <span className="dsb-param-chip">
                      <span className="dsb-param-lbl">DAILY Γ/Θ BREAKEVEN</span>
                      <strong className="mono text-cyan">
                        ±{analysis.desk_diagnostics.daily_gamma_theta_breakeven.breakeven_points} pt (±{analysis.desk_diagnostics.daily_gamma_theta_breakeven.breakeven_pct}%)
                      </strong>
                    </span>
                  )}
                </div>
              )}

              {Array.isArray(analysis?.desk_diagnostics?.model_break_flags) && analysis.desk_diagnostics.model_break_flags.length > 0 && (
                <div className="dsb-break-strip" role="list" aria-label="Model assumption breakdown alerts">
                  {analysis.desk_diagnostics.model_break_flags.map((flg: any) => (
                    <span key={flg.code} className="dsb-break-pill" title={flg.detail}>
                      <AlertTriangle size={11} aria-hidden="true" />
                      <span>{flg.label}</span>
                    </span>
                  ))}
                </div>
              )}

              <div className="dsb-chart-wrap dsb-graph-paper">
                {chartGeom ? (
                  <>
                    <div className="dsb-chart-legend">
                      <span className="dsb-legend-chip"><span className="dsb-legend-line profit" />Expiry P&amp;L</span>
                      <span className="dsb-legend-chip"><span className="dsb-legend-line target" />T+{Math.max(0, dteDays - targetDte)}d Target</span>
                      <span className="dsb-legend-chip"><span className="dsb-legend-dot be" />Breakeven</span>
                      <span className="dsb-legend-chip"><span className="dsb-legend-swatch sd" />1σ Move</span>
                      {chartGeom.popBell && (
                        <button
                          type="button"
                          className={`dsb-legend-chip dsb-legend-toggle${showPopBell ? ' active' : ''}`}
                          aria-pressed={showPopBell}
                          onClick={() => setShowPopBell(v => !v)}
                        >
                          <span className="dsb-legend-swatch pop" />
                          POP Bell{summary?.pop_pct !== undefined ? ` (${summary.pop_pct}%)` : ''}
                        </button>
                      )}
                      <div className="dsb-zoom-group" role="group" aria-label="Payoff Spot Range">
                        {(
                          [
                            { id: '3pct', label: '±3%' },
                            { id: '5pct', label: '±5%' },
                            { id: 'full', label: 'Full' },
                          ] as const
                        ).map(z => (
                          <button
                            key={z.id}
                            type="button"
                            className={`dsb-zoom-btn${spotRangeZoom === z.id ? ' active' : ''}`}
                            onClick={() => setSpotRangeZoom(z.id)}
                          >
                            {z.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <svg
                      viewBox={`0 0 ${chartGeom.W} ${chartGeom.H}`}
                      className="dsb-chart-svg"
                      onMouseLeave={() => setHoverIdx(null)}
                      onMouseMove={e => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const relX = ((e.clientX - rect.left) / rect.width) * chartGeom.W;
                        const spotGuess = chartGeom.minX + ((relX - chartGeom.PAD.l) / chartGeom.iw) * (chartGeom.maxX - chartGeom.minX);
                        const idx = chartGeom.bisectSpot(chartGeom.curve, spotGuess, 1);
                        const d0 = chartGeom.curve[idx - 1];
                        const d1 = chartGeom.curve[idx];
                        const best = !d1 ? idx - 1 : !d0 ? idx : spotGuess - d0.spot > d1.spot - spotGuess ? idx : idx - 1;
                        setHoverIdx(Math.max(0, Math.min(chartGeom.curve.length - 1, best)));
                      }}
                    >
                      <defs>
                        <clipPath id="dsb-above-zero">
                          <rect x={chartGeom.PAD.l} y={chartGeom.PAD.t} width={chartGeom.iw} height={Math.max(0, chartGeom.zeroY - chartGeom.PAD.t)} />
                        </clipPath>
                        <clipPath id="dsb-below-zero">
                          <rect x={chartGeom.PAD.l} y={chartGeom.zeroY} width={chartGeom.iw} height={Math.max(0, chartGeom.H - chartGeom.PAD.b - chartGeom.zeroY)} />
                        </clipPath>
                        <linearGradient id="dsb-profit-grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--profit-green)" stopOpacity="0.34" />
                          <stop offset="100%" stopColor="var(--profit-green)" stopOpacity="0.03" />
                        </linearGradient>
                        <linearGradient id="dsb-loss-grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--loss-red)" stopOpacity="0.04" />
                          <stop offset="100%" stopColor="var(--loss-red)" stopOpacity="0.34" />
                        </linearGradient>
                        <linearGradient id="dsb-sd-grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.14" />
                          <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.02" />
                        </linearGradient>
                        <filter id="dsb-curve-glow" x="-10%" y="-10%" width="120%" height="120%">
                          <feGaussianBlur stdDeviation="2.2" result="blur" />
                          <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                          </feMerge>
                        </filter>
                      </defs>

                      {/* D3 Horizontal P&L Gridlines & Y-Axis Ticks */}
                      {chartGeom.yTicks.map((val) => {
                        const y = chartGeom.yOf(val);
                        const shortLabel = Math.abs(val) >= 1000
                          ? `${val > 0 ? '+' : val < 0 ? '-' : ''}₹${(Math.abs(val) / 1000).toFixed(1)}k`
                          : `${val < 0 ? '-' : ''}₹${Math.abs(Math.round(val))}`;
                        return (
                          <g key={val}>
                            <line
                              x1={chartGeom.PAD.l}
                              y1={y}
                              x2={chartGeom.W - chartGeom.PAD.r}
                              y2={y}
                              stroke="var(--border-subtle)"
                              strokeDasharray="2 3"
                              strokeWidth="0.9"
                            />
                            <text x={chartGeom.PAD.l - 6} y={y + 3} textAnchor="end" fill="var(--text-muted)" fontSize="9.5">
                              {shortLabel}
                            </text>
                          </g>
                        );
                      })}

                      {/* 1SD Expected Move Band */}
                      {summary?.sd1_range?.[0] > 0 && (
                        <rect
                          x={Math.max(chartGeom.PAD.l, chartGeom.xOf(summary.sd1_range[0]))}
                          y={chartGeom.PAD.t}
                          width={Math.max(0, Math.min(chartGeom.PAD.l + chartGeom.iw, chartGeom.xOf(summary.sd1_range[1])) - Math.max(chartGeom.PAD.l, chartGeom.xOf(summary.sd1_range[0])))}
                          height={chartGeom.ih}
                          fill="url(#dsb-sd-grad)"
                          rx="3"
                        />
                      )}

                      {/* #22: Log-normal Probability Density & POP Shaded Region */}
                      {showPopBell && chartGeom.popBell && (
                        <g className="dsb-area-anim">
                          <path
                            d={chartGeom.popBell.bellPath}
                            fill="var(--color-accent)"
                            fillOpacity="0.08"
                            stroke="var(--color-accent)"
                            strokeOpacity="0.38"
                            strokeWidth="1"
                            strokeDasharray="3 2"
                          />
                          {chartGeom.popBell.profitBellPath && (
                            <path
                              d={chartGeom.popBell.profitBellPath}
                              fill="var(--profit-green)"
                              fillOpacity="0.18"
                            />
                          )}
                        </g>
                      )}

                      {/* Zero P&L Baseline */}
                      <line x1={chartGeom.PAD.l} y1={chartGeom.zeroY} x2={chartGeom.W - chartGeom.PAD.r} y2={chartGeom.zeroY} stroke="var(--border-strong)" strokeWidth="1.2" />

                      {/* Current Spot Line & Pulse Dot */}
                      <line x1={chartGeom.xOf(spotPrice)} y1={chartGeom.PAD.t} x2={chartGeom.xOf(spotPrice)} y2={chartGeom.H - chartGeom.PAD.b} stroke="var(--accent-cyan)" strokeDasharray="4 4" strokeWidth="1.2" />
                      <circle className="dsb-spot-pulse" cx={chartGeom.xOf(spotPrice)} cy={chartGeom.zeroY} r="7" fill="var(--accent-cyan)" opacity="0.25" />
                      <circle cx={chartGeom.xOf(spotPrice)} cy={chartGeom.zeroY} r="3.5" fill="var(--accent-cyan)" />
                      <g>
                        <rect
                          x={chartGeom.xOf(spotPrice) - 38}
                          y={chartGeom.PAD.t - 18}
                          width="76"
                          height="16"
                          rx="4"
                          fill="var(--bg-card)"
                          stroke="var(--accent-cyan)"
                          strokeOpacity="0.45"
                          strokeWidth="1"
                        />
                        <text x={chartGeom.xOf(spotPrice)} y={chartGeom.PAD.t - 6.5} textAnchor="middle" fill="var(--accent-cyan)" fontSize="9.5" fontWeight="700">
                          Spot {formatNumber(Math.round(spotPrice))}
                        </text>
                      </g>

                      {/* Target Spot Marker (when moved from live Spot) */}
                      {targetSpot > 0 && Math.abs(targetSpot - spotPrice) > 1 && targetSpot >= chartGeom.minX && targetSpot <= chartGeom.maxX && (
                        <g className="dsb-target-marker">
                          <line x1={chartGeom.xOf(targetSpot)} y1={chartGeom.PAD.t} x2={chartGeom.xOf(targetSpot)} y2={chartGeom.H - chartGeom.PAD.b} stroke="var(--accent-amber)" strokeDasharray="3 3" strokeWidth="1.3" />
                          <circle cx={chartGeom.xOf(targetSpot)} cy={chartGeom.yOf(analysis?.target_summary?.target_pnl || 0)} r="4.5" fill="var(--accent-amber)" stroke="var(--bg-card)" strokeWidth="1.5" />
                        </g>
                      )}

                      {/* Expiry Profit / Loss Gradient Fills */}
                      <path className="dsb-area-anim" d={chartGeom.areaPath} fill="url(#dsb-profit-grad)" clipPath="url(#dsb-above-zero)" />
                      <path className="dsb-area-anim" d={chartGeom.areaPath} fill="url(#dsb-loss-grad)" clipPath="url(#dsb-below-zero)" />

                      {/* Curves */}
                      <path ref={expiryPathRef} className="dsb-curve-anim" d={chartGeom.expPath} fill="none" stroke="var(--profit-green)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" filter="url(#dsb-curve-glow)" />
                      <path className="dsb-target-anim" d={chartGeom.tgtPath} fill="none" stroke="var(--accent-cyan)" strokeWidth="1.9" strokeDasharray="5 4" strokeLinejoin="round" />

                      {/* Breakeven Dots & Callout Pills (staggered if close) */}
                      {(summary?.breakevens || []).map((b: any, i: number, arr: any[]) => {
                        const bx = chartGeom.xOf(b.spot);
                        const prevX = i > 0 ? chartGeom.xOf(arr[i - 1].spot) : -999;
                        const staggerDown = Math.abs(bx - prevX) < 58;
                        const pillY = staggerDown ? chartGeom.zeroY + 8 : chartGeom.zeroY - 23;
                        const textY = pillY + 11;
                        return (
                          <g key={i}>
                            <circle cx={bx} cy={chartGeom.zeroY} r="4.5" fill="var(--accent-amber)" stroke="var(--bg-card)" strokeWidth="1.5" />
                            <rect
                              x={bx - 24}
                              y={pillY}
                              width="48"
                              height="15"
                              rx="4"
                              fill="var(--bg-card)"
                              fillOpacity="0.94"
                              stroke="var(--accent-amber)"
                              strokeOpacity="0.65"
                              strokeWidth="1"
                            />
                            <text x={bx} y={textY} textAnchor="middle" fill="var(--accent-amber)" fontSize="9.5" fontWeight="700">
                              {formatNumber(Math.round(b.spot))}
                            </text>
                          </g>
                        );
                      })}

                      {/* Hover Crosshair */}
                      {hoveredPoint && (
                        <g>
                          <line x1={chartGeom.xOf(hoveredPoint.spot)} y1={chartGeom.PAD.t} x2={chartGeom.xOf(hoveredPoint.spot)} y2={chartGeom.H - chartGeom.PAD.b} stroke="var(--text-muted)" strokeDasharray="2 2" />
                          <circle cx={chartGeom.xOf(hoveredPoint.spot)} cy={chartGeom.yOf(hoveredPoint.expiry_pnl)} r="5" fill="var(--profit-green)" stroke="var(--bg-card)" strokeWidth="1.5" />
                          <circle cx={chartGeom.xOf(hoveredPoint.spot)} cy={chartGeom.yOf(hoveredPoint.target_pnl)} r="4.5" fill="var(--accent-cyan)" stroke="var(--bg-card)" strokeWidth="1.5" />
                        </g>
                      )}

                      {/* D3 X-Axis Spot Tick Labels */}
                      {chartGeom.xTicks.map((sVal) => (
                        <text
                          key={`x-${sVal}`}
                          x={chartGeom.xOf(sVal)}
                          y={chartGeom.H - 8}
                          textAnchor="middle"
                          fill="var(--text-muted)"
                          fontSize="9.5"
                        >
                          {formatNumber(Math.round(sVal))}
                        </text>
                      ))}
                    </svg>

                    {hoveredPoint && (
                      <>
                        <div
                          className="dsb-floating-tooltip"
                          style={{
                            left: `clamp(8px, calc(${(chartGeom.xOf(hoveredPoint.spot) / chartGeom.W) * 100}% - 84px), calc(100% - 178px))`,
                          }}
                        >
                          <div className="dsb-ft-head">
                            <span className="mono">{formatNumber(Number(hoveredPoint.spot.toFixed(1)))}</span>
                            <span className={`mono ${hoveredPoint.pct_move >= 0 ? 'profit' : 'loss'}`}>
                              {hoveredPoint.pct_move > 0 ? '+' : ''}{hoveredPoint.pct_move}%
                            </span>
                          </div>
                          <div className="dsb-ft-row">
                            <span>Expiry</span>
                            <strong className={`mono ${hoveredPoint.expiry_pnl >= 0 ? 'profit' : 'loss'}`}>{formatCurrency(hoveredPoint.expiry_pnl)}</strong>
                          </div>
                          <div className="dsb-ft-row">
                            <span>Target</span>
                            <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>{formatCurrency(hoveredPoint.target_pnl)}</strong>
                          </div>
                        </div>
                        <div className="dsb-hover-strip">
                          <span>Spot: <strong className="mono">{formatNumber(Number(hoveredPoint.spot.toFixed(1)))} ({hoveredPoint.pct_move > 0 ? '+' : ''}{hoveredPoint.pct_move}%)</strong></span>
                          <span>Expiry P&amp;L: <strong className={`mono ${hoveredPoint.expiry_pnl >= 0 ? 'profit' : 'loss'}`}>{formatCurrency(hoveredPoint.expiry_pnl)}</strong></span>
                          <span>Target P&amp;L: <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>{formatCurrency(hoveredPoint.target_pnl)}</strong></span>
                          <span>Delta: <strong className="mono">{hoveredPoint.net_delta}</strong></span>
                        </div>
                      </>
                    )}
                  </>
                ) : (
                  <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                    Add at least one active leg with live spot to render the payoff curve.
                  </div>
                )}
              </div>

              {/* Target Simulator Sliders */}
              <div className="dsb-sliders-grid">
                <div className="dsb-slider-item">
                  <div className="dsb-slider-head">
                    <span>Target Spot</span>
                    <strong className="mono">{formatNumber(Math.round(targetSpot || spotPrice))}</strong>
                  </div>
                  <input
                    type="range"
                    aria-label="Target Spot Slider"
                    className="dsb-range"
                    min={Math.round(spotPrice * 0.85) || 1}
                    max={Math.round(spotPrice * 1.15) || 100}
                    step={Math.max(1, Math.round(chainResp?.strike_step || 50) / 5)}
                    value={targetSpot || spotPrice}
                    onChange={e => setTargetSpot(Number(e.target.value))}
                  />
                </div>
                <div className="dsb-slider-item">
                  <div className="dsb-slider-head">
                    <span>Days to Expiry (DTE)</span>
                    <strong className="mono">{targetDte}d / {dteDays}d</strong>
                  </div>
                  <input
                    type="range"
                    aria-label="Target DTE Slider"
                    className="dsb-range"
                    min={0}
                    max={Math.max(1, dteDays)}
                    step={1}
                    value={targetDte}
                    onChange={e => setTargetDte(Number(e.target.value))}
                  />
                </div>
                <div className="dsb-slider-item">
                  <div className="dsb-slider-head">
                    <span>IV Adjustment</span>
                    <strong className="mono">{ivShift > 0 ? '+' : ''}{ivShift}%</strong>
                  </div>
                  <input
                    type="range"
                    aria-label="IV Shift Slider"
                    className="dsb-range"
                    min={-15}
                    max={15}
                    step={0.5}
                    value={ivShift}
                    onChange={e => setIvShift(Number(e.target.value))}
                  />
                </div>
              </div>
            </>
          )}

          {analyticsTab === 'table' && (
            <div className="dsb-table-wrap">
              <table className="dsb-table">
                <thead>
                  <tr>
                    <th>Spot Move</th>
                    <th>Spot Price</th>
                    <th>Expiry P&amp;L</th>
                    <th>Target Date P&amp;L</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const rows = analysis?.pnl_matrix || [];
                    const maxAbs = Math.max(1, ...rows.map((r: any) => Math.abs(r.expiry_pnl || 0)));
                    return rows.map((row: any) => {
                      const pctWidth = Math.min(100, Math.round((Math.abs(row.expiry_pnl || 0) / maxAbs) * 100));
                      return (
                        <tr key={row.pct} className={row.pct === 0 ? 'atm-row' : ''}>
                          <td className="mono">{row.pct > 0 ? `+${row.pct}%` : `${row.pct}%`}</td>
                          <td className="mono">{formatCurrency(row.spot)}</td>
                          <td className={`mono dsb-pnl-cell ${row.expiry_pnl >= 0 ? 'profit' : 'loss'}`}>
                            <div className="dsb-pnl-cell-inner">
                              <span className="dsb-pnl-bar" aria-hidden="true">
                                <span
                                  className={`dsb-pnl-bar-fill ${row.expiry_pnl >= 0 ? 'profit' : 'loss'}`}
                                  style={{ width: `${pctWidth}%` }}
                                />
                              </span>
                              <span>{formatCurrency(row.expiry_pnl)}</span>
                            </div>
                          </td>
                          <td className={`mono ${row.target_pnl >= 0 ? 'profit' : 'loss'}`}>{formatCurrency(row.target_pnl)}</td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          )}

          {analyticsTab === 'greeks' && (
            <>
              <div className="dsb-greeks-row">
                <div className="dsb-metric-box">
                  <span className="dsb-metric-label">Net Delta</span>
                  <span className="dsb-metric-value mono">{greeks?.delta ?? '—'}</span>
                </div>
                <div className="dsb-metric-box">
                  <span className="dsb-metric-label">Net Gamma</span>
                  <span className="dsb-metric-value mono">{greeks?.gamma ?? '—'}</span>
                </div>
                <div className="dsb-metric-box">
                  <span className="dsb-metric-label">Theta (₹ / Day)</span>
                  <span className={`dsb-metric-value mono ${(greeks?.theta || 0) >= 0 ? 'profit' : 'loss'}`}>
                    {greeks ? formatCurrency(greeks.theta) : '—'}
                  </span>
                </div>
                <div className="dsb-metric-box">
                  <span className="dsb-metric-label">Vega (₹ / 1% IV)</span>
                  <span className="dsb-metric-value mono">{greeks ? formatCurrency(greeks.vega) : '—'}</span>
                </div>
              </div>

              <div className="dsb-greeks-row" style={{ marginTop: '8px' }}>
                <div className="dsb-metric-box">
                  <span className="dsb-metric-label">Vanna (Δ / 1% IV)</span>
                  <span className="dsb-metric-value mono">{greeks?.vanna ?? '—'}</span>
                </div>
                <div className="dsb-metric-box">
                  <span className="dsb-metric-label">Volga (Vomma)</span>
                  <span className="dsb-metric-value mono">{greeks?.volga ?? '—'}</span>
                </div>
                <div className="dsb-metric-box">
                  <span className="dsb-metric-label">Charm (Δ Decay / d)</span>
                  <span className="dsb-metric-value mono">{greeks?.charm ?? '—'}</span>
                </div>
                <div className="dsb-metric-box">
                  <span className="dsb-metric-label">Taylor Attrib. @ Tgt</span>
                  <span className={`dsb-metric-value mono ${(analysis?.greeks_attribution?.total_attributed_pnl || 0) >= 0 ? 'profit' : 'loss'}`}>
                    {analysis?.greeks_attribution ? formatCurrency(analysis.greeks_attribution.total_attributed_pnl) : '—'}
                  </span>
                </div>
              </div>

              {analysis?.greeks_attribution && (() => {
                const attr = analysis.greeks_attribution;
                const steps = [
                  { key: 'Δ', label: 'Delta', val: Number(attr.delta_pnl || 0) },
                  { key: 'Γ', label: 'Gamma', val: Number(attr.gamma_pnl || 0) },
                  { key: 'Θ', label: 'Theta', val: Number(attr.theta_pnl || 0) },
                  { key: 'ν', label: 'Vega', val: Number(attr.vega_pnl || 0) },
                  { key: 'V+V', label: 'Vanna/Volga', val: Number(attr.vanna_pnl || 0) + Number(attr.volga_pnl || 0) },
                  { key: 'Res', label: 'Unexplained', val: Number(attr.unexplained_residual || 0) },
                ];
                let cum = 0;
                const bars = steps.map((st) => {
                  const start = cum;
                  cum += st.val;
                  return { ...st, start, end: cum, min: Math.min(start, cum), max: Math.max(start, cum) };
                });
                const actualChange = Number(attr.actual_repriced_change ?? cum);
                const allBounds = [0, actualChange, ...bars.flatMap(b => [b.min, b.max])];
                const minV = Math.min(...allBounds);
                const maxV = Math.max(...allBounds);
                const spanV = Math.max(10, maxV - minV);
                const wfW = 680;
                const wfH = 165;
                const pad = { t: 24, r: 16, b: 28, l: 16 };
                const iw = wfW - pad.l - pad.r;
                const ih = wfH - pad.t - pad.b;
                const yOf = (v: number) => pad.t + ((maxV - v) / spanV) * ih;
                const zeroY = yOf(0);
                const cols = bars.length + 1;
                const slotW = iw / cols;
                const barW = Math.min(48, slotW * 0.56);

                return (
                  <div className="dsb-waterfall-card">
                    <div className="dsb-waterfall-head">
                      <div>
                        <span className="dsb-wf-eyebrow">STEPPED GREEK P&amp;L EXPLAIN BRIDGE</span>
                        <div className="dsb-wf-sub">
                          Taylor Attribution vs Exact Black-76 Repricing ({attr.explained_pct ?? 100}% Explained)
                        </div>
                      </div>
                      <div className="dsb-wf-totals mono">
                        <span>Explained: <strong>{formatCurrency(attr.total_attributed_pnl || 0)}</strong></span>
                        <span>Residual: <strong className={Math.abs(attr.unexplained_residual || 0) > 50 ? 'text-amber' : ''}>{formatCurrency(attr.unexplained_residual || 0)}</strong></span>
                        <span className={actualChange >= 0 ? 'profit' : 'loss'}>
                          Repriced Δ: <strong>{actualChange >= 0 ? '+' : ''}{formatCurrency(actualChange)}</strong>
                        </span>
                      </div>
                    </div>

                    <svg viewBox={`0 0 ${wfW} ${wfH}`} className="dsb-wf-svg" role="img" aria-label="Stepped Greek P&L Explain Waterfall">
                      <line x1={pad.l} y1={zeroY} x2={wfW - pad.r} y2={zeroY} stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="3 3" />
                      {bars.map((b, idx) => {
                        const cx = pad.l + idx * slotW + slotW / 2;
                        const x = cx - barW / 2;
                        const yTop = yOf(b.max);
                        const yBot = yOf(b.min);
                        const h = Math.max(3, yBot - yTop);
                        const fill = b.key === 'Res'
                          ? 'var(--accent-amber)'
                          : (b.val >= 0 ? 'var(--profit-green)' : 'var(--loss-red)');
                        const nextCx = pad.l + (idx + 1) * slotW + slotW / 2;
                        const linkY = yOf(b.end);
                        const valText = Math.abs(b.val) >= 1000
                          ? `${b.val >= 0 ? '+' : '-'}₹${(Math.abs(b.val) / 1000).toFixed(1)}k`
                          : `${b.val >= 0 ? '+' : '-'}₹${Math.abs(Math.round(b.val))}`;
                        return (
                          <g key={b.label}>
                            {idx < bars.length && (
                              <line x1={cx + barW / 2} y1={linkY} x2={nextCx - barW / 2} y2={linkY} stroke="var(--border-color)" strokeDasharray="2 2" strokeWidth="1" />
                            )}
                            <rect x={x} y={yTop} width={barW} height={h} rx="4" fill={fill} fillOpacity="0.86" />
                            <text x={cx} y={Math.max(12, yTop - 5)} textAnchor="middle" fill={fill} fontSize="9.5" fontWeight="700" className="mono">
                              {valText}
                            </text>
                            <text x={cx} y={wfH - 8} textAnchor="middle" fill="var(--text-muted)" fontSize="9.5" fontWeight="600">
                              {b.label}
                            </text>
                          </g>
                        );
                      })}
                      {(() => {
                        const cx = pad.l + bars.length * slotW + slotW / 2;
                        const x = cx - barW / 2;
                        const yTop = yOf(Math.max(0, actualChange));
                        const yBot = yOf(Math.min(0, actualChange));
                        const h = Math.max(3, yBot - yTop);
                        const fill = actualChange >= 0 ? 'var(--accent-cyan)' : 'var(--loss-red)';
                        const totText = Math.abs(actualChange) >= 1000
                          ? `${actualChange >= 0 ? '+' : '-'}₹${(Math.abs(actualChange) / 1000).toFixed(1)}k`
                          : `${actualChange >= 0 ? '+' : '-'}₹${Math.abs(Math.round(actualChange))}`;
                        return (
                          <g>
                            <rect x={x} y={yTop} width={barW} height={h} rx="4" fill={fill} fillOpacity="0.92" />
                            <text x={cx} y={Math.max(12, yTop - 5)} textAnchor="middle" fill={fill} fontSize="9.5" fontWeight="800" className="mono">
                              {totText}
                            </text>
                            <text x={cx} y={wfH - 8} textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontWeight="700">
                              Total MTM
                            </text>
                          </g>
                        );
                      })()}
                    </svg>
                  </div>
                );
              })()}

              {(analysis?.desk_diagnostics?.daily_gamma_theta_breakeven || (analysis?.desk_diagnostics?.discrete_hedging_curve?.length ?? 0) > 0) && (
                <div className="dsb-hedge-diag-grid">
                  {analysis.desk_diagnostics.daily_gamma_theta_breakeven && (
                    <div className="dsb-diag-box">
                      <div className="dsb-diag-title">Daily Gamma–Theta Breakeven (√(2|Θ|/|Γ|))</div>
                      <div className="dsb-diag-main mono">
                        ±{analysis.desk_diagnostics.daily_gamma_theta_breakeven.breakeven_points} pts{' '}
                        <span className="dsb-diag-subpct">
                          (±{analysis.desk_diagnostics.daily_gamma_theta_breakeven.breakeven_pct}% / day)
                        </span>
                      </div>
                      <div className="dsb-diag-meta">
                        Implied 1σ Daily Move: ±{analysis.desk_diagnostics.daily_gamma_theta_breakeven.implied_daily_1sd_pct}% · Ratio:{' '}
                        <strong className="mono">{analysis.desk_diagnostics.daily_gamma_theta_breakeven.ratio_vs_1sd ?? '—'}×</strong> ·{' '}
                        <span>{analysis.desk_diagnostics.daily_gamma_theta_breakeven.posture.replace(/_/g, ' ')}</span>
                      </div>
                    </div>
                  )}

                  {analysis.desk_diagnostics.discrete_hedging_curve?.length > 0 && (
                    <div className="dsb-diag-box">
                      <div className="dsb-diag-title">
                        Discrete Hedge Error (1/√N) vs Indian Statutory Drag · Optimal N*={analysis.desk_diagnostics.optimal_rebalances}
                      </div>
                      <div className="dsb-rehedge-bars">
                        {analysis.desk_diagnostics.discrete_hedging_curve.map((pt: any) => {
                          const maxRms = Math.max(1, ...analysis.desk_diagnostics.discrete_hedging_curve.map((p: any) => p.combined_rms_inr || 1));
                          const errPct = Math.min(100, Math.round((pt.hedge_error_inr / maxRms) * 100));
                          const feePct = Math.min(100, Math.round((pt.statutory_drag_inr / maxRms) * 100));
                          return (
                            <div key={pt.rebalances} className={`dsb-rehedge-col${pt.is_optimal ? ' optimal' : ''}`} title={`N=${pt.rebalances}: Error ${formatCurrency(pt.hedge_error_inr)} + Fees ${formatCurrency(pt.statutory_drag_inr)}`}>
                              <div className="dsb-rh-track">
                                <div className="dsb-rh-err" style={{ height: `${errPct}%` }} />
                                <div className="dsb-rh-fee" style={{ height: `${feePct}%` }} />
                              </div>
                              <span className="dsb-rh-lbl mono">{pt.rebalances}{pt.is_optimal ? '*' : ''}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="dsb-chart-wrap" style={{ marginTop: '10px' }}>
                {greeksGeom ? (() => {
                  const activePt =
                    greeksHoverIdx !== null && greeksGeom.points[greeksHoverIdx]
                      ? greeksGeom.points[greeksHoverIdx]
                      : null;
                  return (
                    <>
                      <div className="dsb-chart-legend">
                        <span className="dsb-legend-chip"><span className="dsb-legend-line delta" />Delta</span>
                        <span className="dsb-legend-chip"><span className="dsb-legend-line gamma" />Gamma</span>
                        <span className="dsb-legend-chip"><span className="dsb-legend-line theta" />Theta</span>
                        <span className="dsb-legend-chip"><span className="dsb-legend-line vega" />Vega</span>
                        <span className="dsb-legend-note">Normalized ±100% peak across Spot (T+{Math.max(0, dteDays - targetDte)}d)</span>
                      </div>
                      <svg
                        viewBox={`0 0 ${greeksGeom.W} ${greeksGeom.H}`}
                        className="dsb-chart-svg"
                        onMouseLeave={() => setGreeksHoverIdx(null)}
                        onMouseMove={e => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const relX = ((e.clientX - rect.left) / rect.width) * greeksGeom.W;
                          const spotGuess = greeksGeom.minX + ((relX - greeksGeom.PAD.l) / greeksGeom.iw) * (greeksGeom.maxX - greeksGeom.minX);
                          const idx = greeksGeom.bisectSpot(greeksGeom.points, spotGuess, 1);
                          const d0 = greeksGeom.points[idx - 1];
                          const d1 = greeksGeom.points[idx];
                          const best = !d1 ? idx - 1 : !d0 ? idx : spotGuess - d0.spot > d1.spot - spotGuess ? idx : idx - 1;
                          setGreeksHoverIdx(Math.max(0, Math.min(greeksGeom.points.length - 1, best)));
                        }}
                      >
                        {[-1, -0.5, 0, 0.5, 1].map(v => {
                          const y = greeksGeom.yOfNorm(v);
                          return (
                            <g key={v}>
                              <line
                                x1={greeksGeom.PAD.l}
                                y1={y}
                                x2={greeksGeom.W - greeksGeom.PAD.r}
                                y2={y}
                                stroke={v === 0 ? 'var(--border-strong)' : 'var(--border-subtle)'}
                                strokeDasharray={v === 0 ? undefined : '2 3'}
                                strokeWidth={v === 0 ? '1.1' : '0.85'}
                              />
                              <text x={greeksGeom.PAD.l - 6} y={y + 3} textAnchor="end" fill="var(--text-muted)" fontSize="9">
                                {v === 0 ? '0' : `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`}
                              </text>
                            </g>
                          );
                        })}

                        {spotPrice >= greeksGeom.minX && spotPrice <= greeksGeom.maxX && (
                          <line
                            x1={greeksGeom.xOf(spotPrice)}
                            y1={greeksGeom.PAD.t}
                            x2={greeksGeom.xOf(spotPrice)}
                            y2={greeksGeom.H - greeksGeom.PAD.b}
                            stroke="var(--accent-cyan)"
                            strokeDasharray="4 4"
                            strokeWidth="1.1"
                          />
                        )}

                        <path d={greeksGeom.gammaPath} fill="none" stroke="var(--accent-amber)" strokeWidth="1.8" strokeLinejoin="round" />
                        <path d={greeksGeom.thetaPath} fill="none" stroke="var(--profit-green)" strokeWidth="1.8" strokeLinejoin="round" />
                        <path d={greeksGeom.vegaPath} fill="none" stroke="var(--color-accent)" strokeWidth="1.8" strokeLinejoin="round" />
                        <path d={greeksGeom.deltaPath} fill="none" stroke="var(--accent-cyan)" strokeWidth="2.2" strokeLinejoin="round" />

                        {greeksGeom.xTicks.map(t => (
                          <text key={t} x={greeksGeom.xOf(t)} y={greeksGeom.H - 8} textAnchor="middle" fill="var(--text-muted)" fontSize="9.5">
                            {formatNumber(Math.round(t))}
                          </text>
                        ))}

                        {activePt && (
                          <g>
                            <line
                              x1={greeksGeom.xOf(activePt.spot)}
                              y1={greeksGeom.PAD.t}
                              x2={greeksGeom.xOf(activePt.spot)}
                              y2={greeksGeom.H - greeksGeom.PAD.b}
                              stroke="var(--text-muted)"
                              strokeDasharray="2 2"
                              strokeWidth="1"
                            />
                          </g>
                        )}
                      </svg>
                      <div className="dsb-hover-strip">
                        <span>
                          Spot: <strong className="mono">{formatNumber(Math.round(activePt ? activePt.spot : spotPrice))}</strong>
                        </span>
                        <span>
                          Delta: <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>{activePt ? activePt.delta : (greeks?.delta ?? '—')}</strong>
                        </span>
                        <span>
                          Gamma: <strong className="mono" style={{ color: 'var(--accent-amber)' }}>{activePt ? activePt.gamma : (greeks?.gamma ?? '—')}</strong>
                        </span>
                        <span>
                          Theta: <strong className="mono" style={{ color: 'var(--profit-green)' }}>{activePt ? formatCurrency(activePt.theta) : (greeks ? formatCurrency(greeks.theta) : '—')}</strong>
                        </span>
                        <span>
                          Vega: <strong className="mono" style={{ color: 'var(--color-accent)' }}>{activePt ? formatCurrency(activePt.vega) : (greeks ? formatCurrency(greeks.vega) : '—')}</strong>
                        </span>
                      </div>
                    </>
                  );
                })() : (
                  <div className="dsb-empty-chart">
                    Add active strategy legs to inspect Greeks sensitivity across Spot.
                  </div>
                )}
              </div>
            </>
          )}

          {analyticsTab === 'chain' && (() => {
            const rows = chainResp?.chain || [];
            const maxOi = Math.max(1, ...rows.flatMap((r: any) => [Number(r.ce?.oi || 0), Number(r.pe?.oi || 0)]));
            const hoveredChainRow =
              oiHoverStrike !== null
                ? chainButterflyGeom?.slice.find((r: any) => Number(r.strike) === oiHoverStrike)
                : chainButterflyGeom?.slice.find((r: any) => Boolean(r.is_atm)) || chainButterflyGeom?.slice[0];
            return (
              <>
                <div className="dsb-chart-wrap" style={{ marginBottom: '10px' }}>
                  {chainButterflyGeom ? (
                    <>
                      <div className="dsb-chart-legend">
                        <span className="dsb-legend-chip"><span className="dsb-legend-swatch ce-oi" />Call OI (Resistance)</span>
                        <span className="dsb-legend-chip"><span className="dsb-legend-swatch pe-oi" />Put OI (Support)</span>
                        {hoveredChainRow && (
                          <span className="dsb-legend-note">
                            Strike <strong className="mono">{hoveredChainRow.strike}</strong>: CE {(Number(hoveredChainRow.ce?.oi || 0) / 1000).toFixed(1)}k
                            {hoveredChainRow.ce?.oi_change_pct !== undefined ? ` (${hoveredChainRow.ce.oi_change_pct >= 0 ? '+' : ''}${hoveredChainRow.ce.oi_change_pct}%)` : ''}
                            {' · '}PE {(Number(hoveredChainRow.pe?.oi || 0) / 1000).toFixed(1)}k
                            {hoveredChainRow.pe?.oi_change_pct !== undefined ? ` (${hoveredChainRow.pe.oi_change_pct >= 0 ? '+' : ''}${hoveredChainRow.pe.oi_change_pct}%)` : ''}
                            {Number(hoveredChainRow.ce?.oi || 0) > 0
                              ? ` · PCR ${(Number(hoveredChainRow.pe?.oi || 0) / Number(hoveredChainRow.ce.oi)).toFixed(2)}`
                              : ''}
                          </span>
                        )}
                      </div>
                      <svg
                        viewBox={`0 0 ${chainButterflyGeom.W} ${chainButterflyGeom.H}`}
                        className="dsb-chart-svg"
                        onMouseLeave={() => setOiHoverStrike(null)}
                      >
                        <line
                          x1={chainButterflyGeom.centerX}
                          y1={chainButterflyGeom.PAD.t}
                          x2={chainButterflyGeom.centerX}
                          y2={chainButterflyGeom.H - chainButterflyGeom.PAD.b}
                          stroke="var(--border-subtle)"
                          strokeWidth="1"
                        />
                        {chainButterflyGeom.slice.map((r: any) => {
                          const strike = Number(r.strike);
                          const y = chainButterflyGeom.yScale(strike);
                          if (y === undefined) return null;
                          const bh = chainButterflyGeom.yScale.bandwidth();
                          const ceOi = Number(r.ce?.oi || 0);
                          const peOi = Number(r.pe?.oi || 0);
                          const ceW = chainButterflyGeom.xLen(ceOi);
                          const peW = chainButterflyGeom.xLen(peOi);
                          const leftEdge = chainButterflyGeom.centerX - chainButterflyGeom.strikeColHalf;
                          const rightEdge = chainButterflyGeom.centerX + chainButterflyGeom.strikeColHalf;
                          const isHovered = oiHoverStrike === strike;

                          return (
                            <g
                              key={strike}
                              onMouseEnter={() => setOiHoverStrike(strike)}
                              style={{ cursor: 'pointer' }}
                            >
                              {(r.is_atm || isHovered) && (
                                <rect
                                  x={chainButterflyGeom.PAD.l}
                                  y={y - 1.5}
                                  width={chainButterflyGeom.W - chainButterflyGeom.PAD.l - chainButterflyGeom.PAD.r}
                                  height={bh + 3}
                                  rx="3"
                                  fill={r.is_atm ? 'var(--color-accent)' : 'var(--text-primary)'}
                                  fillOpacity={r.is_atm ? '0.1' : '0.05'}
                                />
                              )}
                              <rect
                                x={leftEdge - ceW}
                                y={y}
                                width={ceW}
                                height={bh}
                                rx="2"
                                fill="var(--loss-red)"
                                fillOpacity={isHovered ? 0.92 : 0.72}
                              />
                              <rect
                                x={rightEdge}
                                y={y}
                                width={peW}
                                height={bh}
                                rx="2"
                                fill="var(--profit-green)"
                                fillOpacity={isHovered ? 0.92 : 0.72}
                              />
                              <text
                                x={chainButterflyGeom.centerX}
                                y={y + bh / 2 + 3.2}
                                textAnchor="middle"
                                fill={r.is_atm ? 'var(--color-accent)' : 'var(--text-primary)'}
                                fontSize="9.5"
                                fontWeight={r.is_atm ? '800' : '600'}
                              >
                                {strike}
                              </text>
                              {ceOi > 0 && (
                                <text
                                  x={leftEdge - ceW - 4}
                                  y={y + bh / 2 + 3}
                                  textAnchor="end"
                                  fill="var(--text-muted)"
                                  fontSize="8.5"
                                >
                                  {(ceOi / 1000).toFixed(0)}k
                                </text>
                              )}
                              {peOi > 0 && (
                                <text
                                  x={rightEdge + peW + 4}
                                  y={y + bh / 2 + 3}
                                  textAnchor="start"
                                  fill="var(--text-muted)"
                                  fontSize="8.5"
                                >
                                  {(peOi / 1000).toFixed(0)}k
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>
                    </>
                  ) : (
                    <div className="dsb-empty-chart">
                      Option chain Open Interest data is unavailable for this expiry.
                    </div>
                  )}
                </div>

                <div ref={chainWrapRef} className="dsb-table-wrap" style={{ maxHeight: '390px' }}>
                <table className="dsb-table">
                  <thead>
                    <tr>
                      <th>CE Add</th>
                      <th>CE OI</th>
                      <th>CE IV</th>
                      <th>CE Δ</th>
                      <th>CE LTP</th>
                      <th>Strike</th>
                      <th>PE LTP</th>
                      <th>PE Δ</th>
                      <th>PE IV</th>
                      <th>PE OI</th>
                      <th>PE Add</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r: any) => {
                      const ceLeg = legs.find(l => l.active && l.option_type === 'CE' && Number(l.strike) === Number(r.strike));
                      const peLeg = legs.find(l => l.active && l.option_type === 'PE' && Number(l.strike) === Number(r.strike));
                      const ceOiPct = Math.min(100, (Number(r.ce?.oi || 0) / maxOi) * 100);
                      const peOiPct = Math.min(100, (Number(r.pe?.oi || 0) / maxOi) * 100);
                      return (
                        <tr key={r.strike} className={r.is_atm ? 'atm-row' : ''}>
                          <td>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <button type="button" className="dsb-chain-btn buy" onClick={() => handleAddLegFromChain(r.strike, 'CE', 'BUY', r.ce.ltp, r.ce.iv, r.ce.symbol)}>B</button>
                              <button type="button" className="dsb-chain-btn sell" onClick={() => handleAddLegFromChain(r.strike, 'CE', 'SELL', r.ce.ltp, r.ce.iv, r.ce.symbol)}>S</button>
                              {ceLeg && <span className={`dsb-leg-tag ${ceLeg.side.toLowerCase()}`}>{ceLeg.lots}{ceLeg.side[0]}</span>}
                            </div>
                          </td>
                          <td className="mono dsb-oi-cell">
                            <span className="dsb-oi-bar ce" style={{ width: `${ceOiPct}%` }} />
                            <span>{r.ce.oi ? `${(r.ce.oi / 1000).toFixed(0)}k` : '—'}</span>
                          </td>
                          <td className="mono">{r.ce.iv}%</td>
                          <td className="mono">{r.ce.delta}</td>
                          <td className="mono">{formatCurrency(r.ce.ltp)}</td>
                          <td className="mono" style={{ fontWeight: 800 }}>
                            {r.strike} {r.is_atm && <span className="dsb-atm-tag">ATM</span>}
                          </td>
                          <td className="mono">{formatCurrency(r.pe.ltp)}</td>
                          <td className="mono">{r.pe.delta}</td>
                          <td className="mono">{r.pe.iv}%</td>
                          <td className="mono dsb-oi-cell">
                            <span className="dsb-oi-bar pe" style={{ width: `${peOiPct}%` }} />
                            <span>{r.pe.oi ? `${(r.pe.oi / 1000).toFixed(0)}k` : '—'}</span>
                          </td>
                          <td>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              {peLeg && <span className={`dsb-leg-tag ${peLeg.side.toLowerCase()}`}>{peLeg.lots}{peLeg.side[0]}</span>}
                              <button type="button" className="dsb-chain-btn buy" onClick={() => handleAddLegFromChain(r.strike, 'PE', 'BUY', r.pe.ltp, r.pe.iv, r.pe.symbol)}>B</button>
                              <button type="button" className="dsb-chain-btn sell" onClick={() => handleAddLegFromChain(r.strike, 'PE', 'SELL', r.pe.ltp, r.pe.iv, r.pe.symbol)}>S</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            );
          })()}

          {/* Always-visible compact Net Greeks footer when on Payoff tab */}
          {analyticsTab === 'payoff' && (
            <div className="dsb-greeks-row">
              <div className="dsb-metric-box">
                <span className="dsb-metric-label">Delta</span>
                <span className="dsb-metric-value mono">{greeks?.delta ?? '—'}</span>
              </div>
              <div className="dsb-metric-box">
                <span className="dsb-metric-label">Gamma</span>
                <span className="dsb-metric-value mono">{greeks?.gamma ?? '—'}</span>
              </div>
              <div className="dsb-metric-box">
                <span className="dsb-metric-label">Theta / Day</span>
                <span className={`dsb-metric-value mono ${(greeks?.theta || 0) >= 0 ? 'profit' : 'loss'}`}>
                  {greeks ? formatCurrency(greeks.theta) : '—'}
                </span>
              </div>
              <div className="dsb-metric-box">
                <span className="dsb-metric-label">Vega / 1% IV</span>
                <span className="dsb-metric-value mono">{greeks ? formatCurrency(greeks.vega) : '—'}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
