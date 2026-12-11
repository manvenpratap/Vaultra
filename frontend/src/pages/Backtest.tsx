import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as d3 from 'd3';
import {
  runBacktest,
  compareStrategies,
  optimizeBacktestParams,
  compareDirections,
  inferStrategy,
  runBacktestRobustness,
  runMetaLabeling,
  runCausalAudit,
  generateBacktestTearsheetHtml,
  fetchStrategyBrainNotes,
  createStrategyBrainNote,
  parseBacktestPrompt,
  BacktestRunRequest,
  InferredStrategyResponse,
  InferredStrategyLeaderboardItem,
  fetchHoldings,
  startUniverseBacktest,
  getUniverseBacktestStatus,
  getUniverseBacktestResults,
  cancelUniverseBacktest,
  fetchMarketLabSwingRadar,
  fetchAdaptiveRotationReport,
  UniverseResultsResponse,
  UniverseStatusResponse
} from '../utils/api';
import {
  Play, ArrowRight,
  Shuffle, Layers, Activity, AlertTriangle, CheckCircle2, SplitSquareVertical,
  TrendingUp, ShieldCheck, Cpu, Globe, Target, Flame, Compass, RefreshCw, XCircle, Search,
  ChevronDown, ChevronUp, ArrowUpDown, Download, Upload, FileSpreadsheet, Send
} from 'lucide-react';
import { TickerAutocomplete } from '../components/trading/TickerAutocomplete';
import { ErrorState, LoadingState, EmptyState } from '../components/common/StateView';
import { useMorphPolyline } from '../hooks/useMorphPolyline';
import { MonteCarloFiberRibbon } from '../components/common/MonteCarloFiberRibbon';
import { useTablePagination } from '../hooks/useTablePagination';
import { TablePagination } from '../components/common/TablePagination';
import { BacktestReplayPanel } from '../components/backtest/BacktestReplayPanel';
import { ExternalCsvAnalyzerModal } from '../components/backtest/ExternalCsvAnalyzerModal';
import { ExcursionAndDrawdownPanel } from '../components/backtest/ExcursionAndDrawdownPanel';
import './Backtest.css';

import { SectionHelpButton } from '../components/common/SectionHelpModal';
import { useRegisterSectionGuide } from '../context/guideStore';

const BACKTEST_TAB_ROUTES: Record<string, string> = {
  overview: '/lab/backtest',
  replay: '/lab/backtest/replay',
  monte_carlo: '/lab/backtest/monte-carlo',
  walk_forward: '/lab/backtest/walk-forward',
  robustness: '/lab/backtest/robustness',
  optimize: '/lab/backtest/optimize',
  compare: '/lab/backtest/compare',
  trades: '/lab/backtest/trades',
  monthly: '/lab/backtest/monthly',
};

const CORE_STRATEGY_OPTIONS = [
  { id: 'sma_cross', label: 'SMA Golden/Death Crossover (20/50)' },
  { id: 'ema_cross', label: 'EMA Fast Momentum Crossover (9/21)' },
  { id: 'rsi', label: 'RSI Oversold / Overbought Reversion (14)' },
  { id: 'macd', label: 'MACD Signal Line Crossover (12/26/9)' },
  { id: 'bollinger', label: 'Bollinger Bands Reversion (20, 2.0)' },
  { id: 'supertrend', label: 'Supertrend ATR Breakout (10, 3.0)' },
  { id: 'donchian', label: 'Donchian Channel Breakout (Turtle 20/10)' },
  { id: 'dual_momentum', label: 'Dual Momentum (Relative Strength vs Nifty)' },
  { id: 'connors_rsi2', label: 'Larry Connors RSI(2) Mean Reversion (Trend/RSI<10)' },
  { id: 'keltner_squeeze', label: 'John Carter TTM Squeeze Breakout (BB/Keltner)' },
  { id: 'weinstein_stage', label: 'Stan Weinstein Stage 2 Markup Trend (Triple EMA)' },
  { id: 'darvas_box', label: 'Nicolas Darvas Volume Box Breakout (55-High/1.5x Vol)' },
  { id: 'chandelier_trend', label: 'Chuck LeBeau Chandelier Volatility Trend (3x ATR)' },
  { id: 'sda2', label: 'SDA2 Channel Trend (WMA/ATR Breakout)' },
  { id: 'double_momentum', label: 'Double Momentum Breakout (MOM + Accel)' },
  { id: 'kama_trend', label: 'Kaufman Adaptive MA (KAMA) Trend' },
] as const;

const MARKET_LAB_STRATEGY_OPTIONS = [
  { id: 'pocket_pivot', label: "Pocket Pivot (O'Neil Volume Breakout)" },
  { id: 'vcp_break', label: 'VCP Volatility Contraction Breakout' },
  { id: 'rs_leader', label: 'RS(63) Benchmark Leader Breakout' },
  { id: 'pullback_20ema', label: '20 EMA Uptrend Pullback' },
  { id: 'rsi2_dip', label: 'RSI(2) Uptrend Snapback (<10)' },
  { id: 'three_down_uptrend', label: '3-Down Days Reversal in Uptrend' },
  { id: 'nr7_break', label: 'NR7 Narrow Range Volatility Expansion' },
  { id: 'inside_day_break', label: 'Inside Bar Volatility Breakout' },
  { id: 'orb15', label: 'Opening Range Expansion (ORB)' },
  { id: 'cpr_break', label: 'CPR Pivot Range Breakout' },
  { id: 'vwap_reclaim', label: 'Session / Rolling VWAP Reclaim' },
] as const;

const STRATEGY_LABEL_BY_ID: Record<string, string> = Object.fromEntries(
  [...CORE_STRATEGY_OPTIONS, ...MARKET_LAB_STRATEGY_OPTIONS].map((opt) => [opt.id, opt.label]),
);

const formatStrategyLabel = (id?: string | null): string => {
  if (!id) return '—';
  return STRATEGY_LABEL_BY_ID[id] || id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

export interface BacktestProps {
  embedded?: boolean;
  initialTab?: 'overview' | 'replay' | 'monte_carlo' | 'walk_forward' | 'robustness' | 'optimize' | 'compare' | 'trades' | 'monthly';
}

export function Backtest({ embedded = false, initialTab }: BacktestProps = {}) {
  const navigate = useNavigate();
  const [showBentoOverview, setShowBentoOverview] = useState<boolean>(!embedded);
  const [showConfigPanel, setShowConfigPanel] = useState<boolean>(() => !initialTab || initialTab === 'overview' || initialTab === 'replay');
  const [showAdvancedConfig, setShowAdvancedConfig] = useState<boolean>(false);
  const [showToolsMenu, setShowToolsMenu] = useState<boolean>(false);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const btGuideMap: Record<string, string> = {
    overview: 'backtestOverview',
    replay: 'backtestReplay',
    monte_carlo: 'backtestMonteCarlo',
    walk_forward: 'backtestWalkForward',
    robustness: 'backtestRobustness',
    optimize: 'backtestOptimize',
    compare: 'backtestCompare',
    trades: 'backtestTrades',
    monthly: 'backtestMonthly',
  };
  // Config state
  const [symbol, setSymbol] = useState("NIFTY 50");
  const [quickSymbols, setQuickSymbols] = useState<string[]>([
    "NIFTY 50", "BANKNIFTY"
  ]);
  const [strategyType, setStrategyType] = useState("sma_cross");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [activePeriodPreset, setActivePeriodPreset] = useState<'1M' | '3M' | '6M' | '1Y' | '3Y' | 'MAX' | 'CUSTOM'>('3Y');
  const [capital, setCapital] = useState(100000);
  const [stopLossPct, setStopLossPct] = useState<number | "">(5);
  const [targetPct, setTargetPct] = useState<number | "">(10);
  const [trailingStopPct, setTrailingStopPct] = useState<number | "">("");
  const [breakevenTriggerPct, setBreakevenTriggerPct] = useState<number | "">("");
  const [exitRule, setExitRule] = useState<string>("native");
  const [fillModel, setFillModel] = useState<'conservative_stop_first' | 'optimistic_target_first'>('conservative_stop_first');
  const [isSplitPct, setIsSplitPct] = useState<number>(70);
  const [csvAnalyzerOpen, setCsvAnalyzerOpen] = useState(false);
  const presetInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!showToolsMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setShowToolsMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowToolsMenu(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showToolsMenu]);
  const [slippagePct, setSlippagePct] = useState(0.05);
  const [brokerage] = useState(20);
  const [segment, setSegment] = useState<'delivery' | 'intraday' | 'futures' | 'options'>('delivery');
  const [direction, setDirection] = useState<'longonly' | 'shortonly' | 'both'>('longonly');
  const [directionCompareData, setDirectionCompareData] = useState<any>(null);
  const [dirCompareLoading, setDirCompareLoading] = useState(false);

  // Dynamic Strategy Parameters
  const [paramFast, setParamFast] = useState(20);
  const [paramSlow, setParamSlow] = useState(50);
  const [paramRsiOverbought, setParamRsiOverbought] = useState(70);
  const [paramRsiOversold, setParamRsiOversold] = useState(30);

  // Data & Results state
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [activeTab, setActiveTab] = useState<'overview' | 'replay' | 'monte_carlo' | 'walk_forward' | 'robustness' | 'optimize' | 'compare' | 'trades' | 'monthly'>(initialTab || 'overview');
  const currentBtGuideKey = btGuideMap[activeTab] || 'backtestOverview';
  useRegisterSectionGuide(currentBtGuideKey);
  const [tradeSearch, setTradeSearch] = useState('');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      setShowConfigPanel(initialTab === 'overview' || initialTab === 'replay');
    }
  }, [initialTab]);

  // Multi-Strategy Comparison State
  const [comparisonData, setComparisonData] = useState<any>(null);
  const [comparingLoading, setComparingLoading] = useState(false);
  const [compareDiffOnly, setCompareDiffOnly] = useState(false);

  // 2D Parameter Optimization State
  const [optimizeData, setOptimizeData] = useState<any>(null);
  const [optimizingLoading, setOptimizingLoading] = useState(false);
  const [heatmapMetric, setHeatmapMetric] = useState<'sharpe_ratio' | 'total_return_pct'>('sharpe_ratio');

  // 8-Test Institutional Robustness, Meta-Labeling & Offline Tearsheet State
  const [robustnessData, setRobustnessData] = useState<any>(null);
  const [robustnessLoading, setRobustnessLoading] = useState(false);
  const [metaLabelData, setMetaLabelData] = useState<any>(null);
  const [causalAuditData, setCausalAuditData] = useState<any>(null);
  const [metaAuditLoading, setMetaAuditLoading] = useState(false);
  const [tearsheetLoading, setTearsheetLoading] = useState(false);
  const [swingRadarData, setSwingRadarData] = useState<any>(null);
  const [adaptiveRotData, setAdaptiveRotData] = useState<any>(null);
  const [marketLabLoading, setMarketLabLoading] = useState(false);
  const [searchParams] = useSearchParams();
  const [linkedBrainNotes, setLinkedBrainNotes] = useState<any[]>([]);
  const [acceptanceGates, setAcceptanceGates] = useState({
    max_dd_pct: 25,
    min_profit_factor: 1.2,
    min_trades: 10,
    require_oos_pass: true,
  });
  const [journalStatusMsg, setJournalStatusMsg] = useState<string | null>(null);
  const [promptRule, setPromptRule] = useState<string>('');
  const [promptCompiling, setPromptCompiling] = useState<boolean>(false);

  useEffect(() => {
    const qStrat = searchParams.get('strategy');
    const qSl = searchParams.get('sl');
    const qTarget = searchParams.get('target');
    const qTrail = searchParams.get('trail');
    const qNoise = searchParams.get('noise');
    if (qStrat) {
      setStrategyType(qStrat);
      handleStrategyChange(qStrat);
    }
    if (qSl && !Number.isNaN(Number(qSl))) setStopLossPct(Number(qSl));
    if (qTarget && !Number.isNaN(Number(qTarget))) setTargetPct(Number(qTarget));
    if (qTrail && !Number.isNaN(Number(qTrail))) setTrailingStopPct(Number(qTrail));
    if (qNoise === '1') setNoiseFilterEnabled(true);
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    fetchStrategyBrainNotes('', strategyType)
      .then((res) => {
        if (cancelled) return;
        const all = Array.isArray(res?.notes) ? res.notes : [];
        if (all.length > 0) {
          setLinkedBrainNotes(all.slice(0, 3));
        } else {
          fetchStrategyBrainNotes(symbol, 'all')
            .then((r2) => {
              if (!cancelled) setLinkedBrainNotes(Array.isArray(r2?.notes) ? r2.notes.slice(0, 3) : []);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [strategyType, symbol]);

  // Cross-Universe Automated Leaderboard & Pattern Mining State
  const [compareSubTab, setCompareSubTab] = useState<'universe' | 'single'>('universe');
  const [universeResults, setUniverseResults] = useState<UniverseResultsResponse | null>(null);
  const [universeStatus, setUniverseStatus] = useState<UniverseStatusResponse | null>(null);
  const [universeLoading, setUniverseLoading] = useState(false);
  const [selectedRegimeFilter, setSelectedRegimeFilter] = useState<string>('ALL');
  const [matrixFilterSymbol, setMatrixFilterSymbol] = useState<string>('');

  // Automated Strategy Inference & Noise Sieve State
  const [inferring, setInferring] = useState(false);
  const [inferredData, setInferredData] = useState<InferredStrategyResponse | null>(null);
  const [noiseFilterEnabled, setNoiseFilterEnabled] = useState(true);
  const [showInferredLeaderboard, setShowInferredLeaderboard] = useState(false);

  // Inferred Leaderboard Sorting
  const [leadSortCol, setLeadSortCol] = useState<'rank' | 'strategy' | 'category' | 'score' | 'prob' | 'calmar' | 'sharpe' | 'winRate' | 'trades' | 'wfe'>('rank');
  const [leadSortAsc, setLeadSortAsc] = useState<boolean>(true);

  const handleLeadSort = (col: typeof leadSortCol) => {
    if (leadSortCol === col) setLeadSortAsc(prev => !prev);
    else {
      setLeadSortCol(col);
      setLeadSortAsc(col === 'rank' || col === 'strategy' || col === 'category');
    }
  };

  const sortedLeaderboard = useMemo(() => {
    if (!inferredData?.leaderboard) return [];
    return [...inferredData.leaderboard].sort((a, b) => {
      let valA: any = 0;
      let valB: any = 0;
      switch (leadSortCol) {
        case 'rank':
          valA = a.rank;
          valB = b.rank;
          break;
        case 'strategy':
          valA = a.strategy_name.toLowerCase();
          valB = b.strategy_name.toLowerCase();
          return leadSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'category':
          valA = a.category.toLowerCase();
          valB = b.category.toLowerCase();
          return leadSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'score':
          valA = a.inference_score;
          valB = b.inference_score;
          break;
        case 'prob':
          valA = a.probability_of_profit;
          valB = b.probability_of_profit;
          break;
        case 'calmar':
          valA = a.calmar_ratio;
          valB = b.calmar_ratio;
          break;
        case 'sharpe':
          valA = a.sharpe_ratio;
          valB = b.sharpe_ratio;
          break;
        case 'winRate':
          valA = a.win_rate;
          valB = b.win_rate;
          break;
        case 'trades':
          valA = a.total_trades;
          valB = b.total_trades;
          break;
        case 'wfe':
        default:
          valA = a.wfe_ratio;
          valB = b.wfe_ratio;
          break;
      }
      return leadSortAsc ? valA - valB : valB - valA;
    });
  }, [inferredData?.leaderboard, leadSortCol, leadSortAsc]);

  const leaderboardPagination = useTablePagination(sortedLeaderboard, 10);
  const comparisonPagination = useTablePagination<any>(comparisonData?.leaderboard || [], 10);
  const filteredUniverseStrategies = useMemo(
    () => (universeResults?.ranked_strategies || []).filter((s: any) => selectedRegimeFilter === 'ALL' || s.category === selectedRegimeFilter),
    [universeResults?.ranked_strategies, selectedRegimeFilter]
  );
  const universeRankedPagination = useTablePagination<any>(filteredUniverseStrategies, 10);

  // Fetch universe backtest results & background status
  const fetchUniverseData = async () => {
    try {
      const [res, stat] = await Promise.all([
        getUniverseBacktestResults(),
        getUniverseBacktestStatus()
      ]);
      if (res && res.status === 'success') {
        setUniverseResults(res);
      }
      if (stat) {
        setUniverseStatus(stat);
      }
    } catch (e) {
      console.error("Error fetching universe backtest data:", e);
    }
  };

  useEffect(() => {
    fetchUniverseData();
  }, []);

  // Poll status when background job is running
  useEffect(() => {
    if (universeStatus?.status === 'running') {
      const interval = setInterval(async () => {
        try {
          const stat = await getUniverseBacktestStatus();
          setUniverseStatus(stat);
          if (stat.status === 'completed') {
            const res = await getUniverseBacktestResults();
            if (res && res.status === 'success') {
              setUniverseResults(res);
            }
          }
        } catch (e) {
          console.error("Error polling universe status:", e);
        }
      }, 1500);
      return () => clearInterval(interval);
    }
  }, [universeStatus?.status]);

  const handleStartUniverseScan = async () => {
    setUniverseLoading(true);
    try {
      await startUniverseBacktest({
        initial_capital: capital
      });
      const stat = await getUniverseBacktestStatus();
      setUniverseStatus(stat);
    } catch (e) {
      console.error("Failed to start universe scan:", e);
    } finally {
      setUniverseLoading(false);
    }
  };

  const handleCancelUniverseScan = async () => {
    try {
      await cancelUniverseBacktest();
      const stat = await getUniverseBacktestStatus();
      setUniverseStatus(stat);
    } catch (e) {
      console.error("Failed to cancel universe scan:", e);
    }
  };

  const handleLoadStrategyAndSymbol = (targetSymbol: string, targetStrategy: string) => {
    setSymbol(targetSymbol);
    handleStrategyChange(targetStrategy);
    setActiveTab('overview');
    executeBacktest();
  };

  const handleRunOptimization = async () => {
    setOptimizingLoading(true);
    try {
      const res = await optimizeBacktestParams({
        symbol,
        strategy_type: strategyType,
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        initial_capital: capital,
        stop_loss_pct: stopLossPct === "" ? undefined : Number(stopLossPct),
        target_pct: targetPct === "" ? undefined : Number(targetPct),
        trailing_stop_pct: trailingStopPct === "" ? undefined : Number(trailingStopPct),
        is_split_pct: isSplitPct,
        slippage_pct: slippagePct,
        brokerage_per_trade: brokerage,
        segment,
        direction,
        acceptance_gates: acceptanceGates,
      });
      setOptimizeData(res);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Parameter optimization failed');
    } finally {
      setOptimizingLoading(false);
    }
  };

  const applyPeriodPreset = (preset: '1M' | '3M' | '6M' | '1Y' | '3Y' | 'MAX') => {
    const end = new Date();
    const start = new Date();
    if (preset === '1M') start.setMonth(end.getMonth() - 1);
    else if (preset === '3M') start.setMonth(end.getMonth() - 3);
    else if (preset === '6M') start.setMonth(end.getMonth() - 6);
    else if (preset === '1Y') start.setFullYear(end.getFullYear() - 1);
    else if (preset === '3Y') start.setFullYear(end.getFullYear() - 3);
    else start.setFullYear(end.getFullYear() - 10);
    setActivePeriodPreset(preset);
    setToDate(end.toISOString().split('T')[0]);
    setFromDate(start.toISOString().split('T')[0]);
  };

  const handleExportSetPreset = () => {
    const payload = {
      format: 'multitrader_set_v1',
      symbol,
      strategyType,
      fromDate,
      toDate,
      capital,
      segment,
      direction,
      stopLossPct,
      targetPct,
      trailingStopPct,
      breakevenTriggerPct,
      fillModel,
      slippagePct,
      noiseFilterEnabled,
      params: {
        paramFast,
        paramSlow,
        paramRsiOverbought,
        paramRsiOversold,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${symbol.replace(/\s+/g, '_')}_${strategyType}.set.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSetPreset = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'));
        if (parsed.symbol) setSymbol(String(parsed.symbol));
        if (parsed.strategyType) setStrategyType(String(parsed.strategyType));
        if (parsed.fromDate) { setFromDate(String(parsed.fromDate)); setActivePeriodPreset('CUSTOM'); }
        if (parsed.toDate) setToDate(String(parsed.toDate));
        if (typeof parsed.capital === 'number') setCapital(parsed.capital);
        if (parsed.segment) setSegment(parsed.segment);
        if (parsed.direction) setDirection(parsed.direction);
        if (parsed.stopLossPct !== undefined) setStopLossPct(parsed.stopLossPct);
        if (parsed.targetPct !== undefined) setTargetPct(parsed.targetPct);
        if (parsed.trailingStopPct !== undefined) setTrailingStopPct(parsed.trailingStopPct);
        if (parsed.breakevenTriggerPct !== undefined) setBreakevenTriggerPct(parsed.breakevenTriggerPct);
        if (parsed.fillModel) setFillModel(parsed.fillModel);
        if (typeof parsed.slippagePct === 'number') setSlippagePct(parsed.slippagePct);
        if (typeof parsed.noiseFilterEnabled === 'boolean') setNoiseFilterEnabled(parsed.noiseFilterEnabled);
        if (parsed.params) {
          if (typeof parsed.params.paramFast === 'number') setParamFast(parsed.params.paramFast);
          if (typeof parsed.params.paramSlow === 'number') setParamSlow(parsed.params.paramSlow);
          if (typeof parsed.params.paramRsiOverbought === 'number') setParamRsiOverbought(parsed.params.paramRsiOverbought);
          if (typeof parsed.params.paramRsiOversold === 'number') setParamRsiOversold(parsed.params.paramRsiOversold);
        }
      } catch {
        setErrorMsg('Invalid .set preset file format.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSendToLiveAlgo = (customParams?: Record<string, any>) => {
    const mergedParams = {
      fast_period: paramFast,
      slow_period: paramSlow,
      rsi_period: strategyType === 'connors_rsi2' ? 2 : paramFast,
      oversold: paramRsiOversold,
      overbought: paramRsiOverbought,
      ...(customParams || {}),
    };
    localStorage.setItem(
      'multitrader_algo_prefill',
      JSON.stringify({
        symbol,
        strategy_type: strategyType,
        segment,
        direction,
        capital,
        stop_loss_pct: stopLossPct === '' ? undefined : Number(stopLossPct),
        target_pct: targetPct === '' ? undefined : Number(targetPct),
        trailing_stop_pct: trailingStopPct === '' ? undefined : Number(trailingStopPct),
        breakeven_trigger_pct: breakevenTriggerPct === '' ? undefined : Number(breakevenTriggerPct),
        params: mergedParams,
        source: 'backtest',
        ts: Date.now(),
      })
    );
    navigate('/lab/algos');
  };

  const handleApplyOptimalParams = (p: Record<string, any>) => {
    if (!p) return;
    if (p.fast_period !== undefined) setParamFast(Number(p.fast_period));
    if (p.slow_period !== undefined) setParamSlow(Number(p.slow_period));
    if (p.rsi_period !== undefined) setParamFast(Number(p.rsi_period));
    if (p.oversold !== undefined) setParamRsiOversold(Number(p.oversold));
    if (p._sl !== undefined) setStopLossPct(Number(p._sl));
    if (p._tp !== undefined) setTargetPct(Number(p._tp));
    if (p._tsl !== undefined) setTrailingStopPct(Number(p._tsl));
    setActiveTab('overview');
    setTimeout(() => executeBacktest(), 50);
  };

  // Fetch real holdings for quick symbols chip selection
  useEffect(() => {
    fetchHoldings()
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          const syms = data.map((h: any) => h.symbol || h.tradingsymbol).filter(Boolean);
          if (syms.length > 0) {
            setSymbol(syms[0]);
            setQuickSymbols(Array.from(new Set([...syms.slice(0, 8), "NIFTY 50", "BANKNIFTY"])));
          }
        }
      })
      .catch(() => { });
  }, []);

  // Default dates: 3 years back to today + optional draft from Algo AI Draft Assistant
  useEffect(() => {
    const today = new Date();
    const threeYearsAgo = new Date();
    threeYearsAgo.setFullYear(today.getFullYear() - 3);

    setToDate(today.toISOString().split('T')[0]);
    setFromDate(threeYearsAgo.toISOString().split('T')[0]);

    try {
      const rawDraft = localStorage.getItem('multitrader_backtest_draft');
      if (rawDraft) {
        localStorage.removeItem('multitrader_backtest_draft');
        const d = JSON.parse(rawDraft);
        if (d.symbol) setSymbol(String(d.symbol));
        if (d.strategy_type) handleStrategyChange(String(d.strategy_type));
        if (typeof d.capital === 'number') setCapital(d.capital);
        if (d.stop_loss_pct !== undefined) setStopLossPct(d.stop_loss_pct);
        if (d.target_pct !== undefined) setTargetPct(d.target_pct);
        if (d.trailing_stop_pct !== undefined) setTrailingStopPct(d.trailing_stop_pct);
      }
    } catch {
      // ignore invalid draft
    }
  }, []);

  const handleStrategyChange = (stId: string) => {
    setStrategyType(stId);
    if (stId === 'sma_cross') { setParamFast(20); setParamSlow(50); }
    else if (stId === 'ema_cross') { setParamFast(9); setParamSlow(21); }
    else if (stId === 'rsi') { setParamFast(14); setParamRsiOversold(30); setParamRsiOverbought(70); }
    else if (stId === 'macd') { setParamFast(12); setParamSlow(26); }
    else if (stId === 'bollinger') { setParamFast(20); setParamSlow(2); }
    else if (stId === 'supertrend') { setParamFast(10); setParamSlow(3); }
    else if (stId === 'donchian') { setParamFast(20); setParamSlow(10); }
    else if (stId === 'dual_momentum') { setParamFast(63); setParamSlow(0); }
    else if (stId === 'connors_rsi2') { setParamFast(200); setParamSlow(5); setParamRsiOversold(10); }
    else if (stId === 'keltner_squeeze') { setParamFast(20); setParamSlow(2); }
    else if (stId === 'weinstein_stage') { setParamFast(10); setParamSlow(30); }
    else if (stId === 'darvas_box') { setParamFast(55); setParamSlow(20); }
    else if (stId === 'chandelier_trend') { setParamFast(22); setParamSlow(3); }
    else if (stId === 'sda2') { setParamFast(20); setParamSlow(7); }
    else if (stId === 'double_momentum') { setParamFast(20); setParamSlow(5); }
    else if (stId === 'kama_trend') { setParamFast(10); setParamSlow(21); }
    else if (stId === 'pocket_pivot') { setParamFast(10); setParamSlow(50); }
    else if (stId === 'vcp_break') { setParamFast(20); setParamSlow(50); }
    else if (stId === 'rs_leader') { setParamFast(63); setParamSlow(20); }
    else if (stId === 'pullback_20ema') { setParamFast(20); setParamSlow(50); }
    else if (stId === 'rsi2_dip') { setParamFast(200); setParamSlow(5); setParamRsiOversold(10); }
    else if (stId === 'three_down_uptrend') { setParamFast(200); setParamSlow(10); }
    else if (stId === 'nr7_break') { setParamFast(7); setParamSlow(50); }
    else if (stId === 'inside_day_break') { setParamFast(50); setParamSlow(21); }
    else if (stId === 'orb15') { setParamFast(5); setParamSlow(20); }
    else if (stId === 'cpr_break') { setParamFast(1); setParamSlow(20); }
    else if (stId === 'vwap_reclaim') { setParamFast(20); setParamSlow(20); }
  };

  const buildCurrentRequest = (): BacktestRunRequest => ({
    symbol,
    strategy_type: strategyType,
    from_date: fromDate,
    to_date: toDate,
    initial_capital: capital,
    stop_loss_pct: stopLossPct !== "" ? Number(stopLossPct) : undefined,
    target_pct: targetPct !== "" ? Number(targetPct) : undefined,
    trailing_stop_pct: trailingStopPct !== "" ? Number(trailingStopPct) : undefined,
    breakeven_trigger_pct: breakevenTriggerPct !== "" ? Number(breakevenTriggerPct) : undefined,
    fill_model: fillModel,
    slippage_pct: slippagePct,
    brokerage_per_trade: brokerage,
    noise_filter: noiseFilterEnabled,
    segment,
    direction,
    params: {
      fast_period: paramFast,
      slow_period: paramSlow,
      period: paramFast,
      rsi_period: strategyType === 'connors_rsi2' ? 2 : paramFast,
      trend_period: 200,
      exit_ma_period: 5,
      oversold: paramRsiOversold,
      overbought: paramRsiOverbought,
      signal_period: 9,
      multiplier: paramSlow,
      std_dev: paramSlow,
      entry_period: paramFast,
      exit_period: paramSlow,
      lookback: paramFast,
      bb_mult: 2.0,
      kc_mult: 1.5,
      mom_period: 12,
      medium_period: 30,
      box_high_period: paramFast,
      box_low_period: paramSlow,
      volume_multiplier: 1.5,
      atr_multiplier: 3.0,
      ema_period: 21,
      noise_filter: noiseFilterEnabled,
      exit_rule: exitRule !== 'native' ? exitRule : undefined
    }
  });

  const executeBacktest = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const data = await runBacktest(buildCurrentRequest());
      if (data?.error) {
        setErrorMsg(data.error);
      } else if (data) {
        setResult(data);
        setRobustnessData(null);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to execute backtest simulation");
    } finally {
      setLoading(false);
    }
  };

  const handleRunRobustness = async () => {
    setRobustnessLoading(true);
    setJournalStatusMsg(null);
    try {
      const rob = await runBacktestRobustness({
        ...buildCurrentRequest(),
        acceptance_gates: acceptanceGates,
      });
      if (rob && rob.status === 'success') {
        setRobustnessData(rob);
      }
    } catch (err) {
      console.error("Robustness battery failed:", err);
    } finally {
      setRobustnessLoading(false);
    }
  };

  const handleCompilePrompt = async () => {
    if (!promptRule.trim()) return;
    setPromptCompiling(true);
    try {
      const parsed = await parseBacktestPrompt(promptRule, symbol);
      if (parsed?.status === 'success') {
        handleStrategyChange(parsed.strategy_type);
        if (parsed.stop_loss_pct != null) setStopLossPct(parsed.stop_loss_pct);
        if (parsed.target_pct != null) setTargetPct(parsed.target_pct);
        if (parsed.trailing_stop_pct != null) setTrailingStopPct(parsed.trailing_stop_pct);
        setNoiseFilterEnabled(Boolean(parsed.noise_filter));
      }
    } finally {
      setPromptCompiling(false);
    }
  };

  const handleLogToExperimentJournal = async () => {
    const dfTel = robustnessData?.data_factory || result?.data_factory;
    const sc = robustnessData?.scorecard;
    const triage = (robustnessData?.failure_triage || []) as Array<{ code: string; title: string; detail: string; suggested_action: string }>;
    const passed = sc ? sc.passed_count >= 6 && (robustnessData?.acceptance_gates?.all_passed ?? true) : (result?.metrics?.total_return_pct ?? 0) > 0;
    const verdict: 'KEPT' | 'WORSE' | 'TESTING' | 'DROPPED' = sc
      ? (passed ? 'KEPT' : sc.passed_count >= 4 ? 'WORSE' : 'DROPPED')
      : 'TESTING';
    const triageLines = triage.length
      ? triage.map((t) => `- [${t.code}] ${t.title}: ${t.detail} -> Fix: ${t.suggested_action}`).join('\n')
      : '- All robustness and acceptance gates cleared.';
    try {
      await createStrategyBrainNote({
        title: `${symbol} · ${formatStrategyLabel(strategyType)} (${verdict})`,
        strategy_id: strategyType,
        symbol,
        tags: ['robustness', 'gauntlet', verdict.toLowerCase()],
        robustness_score: sc ? `${sc.passed_count}/${sc.total_tests}` : undefined,
        wfe_ratio: result?.walk_forward?.wfe_ratio,
        verdict,
        snapshot_id: dfTel?.snapshot_id,
        failure_reasons: triage.map((t) => t.code),
        thesis_markdown: `Snapshot: ${dfTel?.snapshot_id || 'N/A'} | Return: ${result?.metrics?.total_return_pct ?? 'N/A'}% | MaxDD: ${result?.metrics?.max_drawdown_pct ?? 'N/A'}%\n\nTriage:\n${triageLines}`,
      });
      setJournalStatusMsg(`Logged as ${verdict}`);
      fetchStrategyBrainNotes('', strategyType).then((r) => {
        if (Array.isArray(r?.notes)) setLinkedBrainNotes(r.notes.slice(0, 4));
      }).catch(() => {});
    } catch {
      setJournalStatusMsg('Failed to log');
    }
  };

  const handleRunMetaAndAudit = async () => {
    setMetaAuditLoading(true);
    try {
      const req = buildCurrentRequest();
      const [metaRes, auditRes] = await Promise.allSettled([
        runMetaLabeling(req),
        runCausalAudit(req),
      ]);
      if (metaRes.status === 'fulfilled' && metaRes.value) setMetaLabelData(metaRes.value);
      if (auditRes.status === 'fulfilled' && auditRes.value) setCausalAuditData(auditRes.value);
    } catch (err) {
      console.error("Meta-label & causal audit failed:", err);
    } finally {
      setMetaAuditLoading(false);
    }
  };

  const handleDownloadTearsheet = async () => {
    setTearsheetLoading(true);
    try {
      const res = await generateBacktestTearsheetHtml(buildCurrentRequest());
      if (res?.html) {
        const blob = new Blob([res.html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = res.filename || `${symbol}_${strategyType}_tearsheet.html`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error("Tearsheet download failed:", err);
    } finally {
      setTearsheetLoading(false);
    }
  };

  const handleAutoInferStrategy = async () => {
    setInferring(true);
    setErrorMsg("");
    try {
      const data = await inferStrategy({
        symbol,
        from_date: fromDate,
        to_date: toDate,
        initial_capital: capital,
        noise_filter: noiseFilterEnabled
      });
      if (data?.status === 'success') {
        setInferredData(data);
        if (data.full_backtest_result) {
          setResult(data.full_backtest_result);
        }
        if (data.champion) {
          handleStrategyChange(data.champion.strategy_id);
          setNoiseFilterEnabled(data.champion.noise_filter_applied);
        }
        scrollToWorkspace();
      } else if ((data as any)?.error) {
        setErrorMsg((data as any).error);
      }
    } catch (err: any) {
      console.error("Strategy inference failed:", err);
      setErrorMsg(err.message || "Failed to execute automated strategy inference");
    } finally {
      setInferring(false);
    }
  };

  const handleApplyChampion = (champ: InferredStrategyLeaderboardItem) => {
    setStrategyType(champ.strategy_id);
    handleStrategyChange(champ.strategy_id);
    setNoiseFilterEnabled(champ.noise_filter_applied);
    if (inferredData?.full_backtest_result && inferredData.champion.strategy_id === champ.strategy_id) {
      setResult(inferredData.full_backtest_result);
    } else {
      executeBacktest();
    }
  };

  const handleRunComparison = async () => {
    setComparingLoading(true);
    try {
      const compRes = await compareStrategies({
        symbol,
        from_date: fromDate,
        to_date: toDate,
        initial_capital: capital
      });
      if (compRes?.status === 'success') {
        setComparisonData(compRes);
      }
    } catch (err) {
      console.error("Strategy comparison failed:", err);
    } finally {
      setComparingLoading(false);
    }
  };

  // Auto-load comparison / optimizer / robustness data when jumping directly to those routes
  useEffect(() => {
    if (activeTab === 'compare' && !comparisonData && !comparingLoading) {
      handleRunComparison();
    }
    if (activeTab === 'optimize' && !optimizeData && !optimizingLoading) {
      handleRunOptimization();
    }
    if (activeTab === 'robustness' && !robustnessData && !robustnessLoading && result) {
      handleRunRobustness();
    }
    if (activeTab === 'walk_forward' && !swingRadarData && !marketLabLoading) {
      setMarketLabLoading(true);
      Promise.all([fetchMarketLabSwingRadar(), fetchAdaptiveRotationReport()])
        .then(([radar, rot]) => {
          if (radar) setSwingRadarData(radar);
          if (rot) setAdaptiveRotData(rot);
        })
        .catch(() => {})
        .finally(() => setMarketLabLoading(false));
    }
  }, [activeTab, result]);

  // Run initial backtest on load
  useEffect(() => {
    if (fromDate && toDate) {
      executeBacktest();
    }
  }, [fromDate, toDate]);

  const metrics = result?.metrics || {};
  const tradeLog = result?.trade_log || [];
  const filteredTradeLog = useMemo(
    () => tradeLog.filter((t: any) => !tradeSearch || t.entry_date.includes(tradeSearch) || t.exit_date.includes(tradeSearch) || t.reason.toLowerCase().includes(tradeSearch.toLowerCase())),
    [tradeLog, tradeSearch]
  );
  const tradeLogPagination = useTablePagination<any>(filteredTradeLog, 15);
  const monthlyMatrix = result?.monthly_matrix || [];
  const equityCurve = result?.equity_curve || [];
  const benchmarkCurve = result?.benchmark_curve || [];
  const monteCarlo = result?.monte_carlo || {};
  const walkForward = result?.walk_forward || {};

  // Downsample to max 200 points and memoize SVG points string to maintain 60fps GPU rasterization
  const { benchmarkSvgPoints, strategySvgPoints } = useMemo(() => {
    if (equityCurve.length < 2) return { benchmarkSvgPoints: '', strategySvgPoints: '' };
    const allVals = [
      ...equityCurve.map((d: any) => d.portfolio_value),
      ...benchmarkCurve.map((d: any) => d.benchmark_value)
    ];
    const minV = Math.min(...allVals) * 0.95;
    const maxV = Math.max(...allVals) * 1.05;
    const range = maxV - minV || 1;

    const downsample = (arr: any[], maxPts = 200) => {
      if (arr.length <= maxPts) return arr;
      const step = (arr.length - 1) / (maxPts - 1);
      return Array.from({ length: maxPts }, (_, i) => arr[Math.round(i * step)]);
    };

    const toSvg = (arr: any[], key: string) => {
      const sampled = downsample(arr, 200);
      return sampled.map((pt, idx) => {
        const x = (idx / (sampled.length - 1)) * 1000;
        const y = 300 - (((pt[key] - minV) / range) * 300);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');
    };

    return {
      benchmarkSvgPoints: benchmarkCurve.length > 0 ? toSvg(benchmarkCurve, 'benchmark_value') : '',
      strategySvgPoints: toSvg(equityCurve, 'portfolio_value')
    };
  }, [equityCurve, benchmarkCurve]);

  // ── Enhanced Growth vs Benchmark Chart State & Unified Math ──
  const [chartScaleMode, setChartScaleMode] = useState<'value' | 'percent'>('value');
  const [showUnderwater, setShowUnderwater] = useState<boolean>(true);
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);
  const [brushWindow, setBrushWindow] = useState<[number, number] | null>(null);
  const underwaterBrushRef = useRef<SVGGElement | null>(null);

  // D3 #33 & #34 interactive states
  const [wfaMetricMode, setWfaMetricMode] = useState<'cagr' | 'sharpe'>('cagr');
  const [hoveredWfaFold, setHoveredWfaFold] = useState<number | null>(null);
  const [hoveredDistBin, setHoveredDistBin] = useState<number | null>(null);

  useEffect(() => {
    setBrushWindow(null);
    setHoveredPointIdx(null);
    setHoveredWfaFold(null);
    setHoveredDistBin(null);
  }, [result]);

  const formatLakhs = (val: number) => {
    const sign = val < 0 ? '-' : '';
    const abs = Math.abs(val);
    if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
    if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)} L`;
    return `${sign}₹${abs.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  };

  interface ChartPointItem {
    date: string;
    portfolioValue: number;
    benchmarkValue: number;
    portfolioReturn: number;
    benchmarkReturn: number;
    alphaValue: number;
    alphaPercent: number;
    inPosition: boolean;
    cash: number;
    drawdownPct: number;
  }

  const allChartPoints = useMemo<ChartPointItem[]>(() => {
    if (!equityCurve || equityCurve.length < 2) return [];
    const initialCap = result?.initial_capital || equityCurve[0]?.portfolio_value || 1000000;

    const bmMap = new Map<string, number>();
    benchmarkCurve.forEach((b: any) => {
      bmMap.set(b.date, b.benchmark_value);
    });

    let peak = initialCap;
    return equityCurve.map((pt: any, idx: number): ChartPointItem => {
      const portVal = Number(pt.portfolio_value || initialCap);
      const bmVal = Number(bmMap.get(pt.date) ?? (benchmarkCurve[idx]?.benchmark_value ?? initialCap));
      const portRet = ((portVal - initialCap) / initialCap) * 100;
      const bmRet = ((bmVal - initialCap) / initialCap) * 100;
      const alphaVal = portVal - bmVal;
      const alphaPct = portRet - bmRet;

      peak = Math.max(peak, portVal);
      const ddPct = peak > 0 ? ((portVal - peak) / peak) * 100 : 0;

      return {
        date: pt.date,
        portfolioValue: portVal,
        benchmarkValue: bmVal,
        portfolioReturn: portRet,
        benchmarkReturn: bmRet,
        alphaValue: alphaVal,
        alphaPercent: alphaPct,
        inPosition: Boolean(pt.in_position),
        cash: Number(pt.cash ?? portVal),
        drawdownPct: ddPct
      };
    });
  }, [equityCurve, benchmarkCurve, result?.initial_capital]);

  const brushStartIdx = brushWindow ? Math.max(0, Math.min(allChartPoints.length - 2, brushWindow[0])) : 0;
  const brushEndIdx = brushWindow ? Math.min(allChartPoints.length - 1, Math.max(brushStartIdx + 1, brushWindow[1])) : Math.max(0, allChartPoints.length - 1);

  const mainChartData = useMemo(() => {
    if (allChartPoints.length < 2) return null;
    const points = brushWindow
      ? allChartPoints.slice(brushStartIdx, brushEndIdx + 1)
      : allChartPoints;
    if (points.length < 2) return null;
    const initialCap = result?.initial_capital || equityCurve[0]?.portfolio_value || 1000000;

    // Calculate Y scale range
    const vals = points.flatMap((p: ChartPointItem) =>
      chartScaleMode === 'value'
        ? [p.portfolioValue, p.benchmarkValue]
        : [p.portfolioReturn, p.benchmarkReturn]
    );
    let minV = Math.min(...vals);
    let maxV = Math.max(...vals);
    const pad = (maxV - minV) * 0.08 || 1;
    minV -= pad;
    maxV += pad;
    const range = maxV - minV || 1;

    const W = 1000;
    const H = 270;
    const len = points.length;

    const getX = (i: number) => (i / (len - 1)) * W;
    const getY = (val: number) => H - ((val - minV) / range) * H;

    const stratPts = points.map((p: ChartPointItem, i: number) => {
      const v = chartScaleMode === 'value' ? p.portfolioValue : p.portfolioReturn;
      return `${getX(i).toFixed(1)},${getY(v).toFixed(1)}`;
    }).join(' ');

    const bmPts = points.map((p: ChartPointItem, i: number) => {
      const v = chartScaleMode === 'value' ? p.benchmarkValue : p.benchmarkReturn;
      return `${getX(i).toFixed(1)},${getY(v).toFixed(1)}`;
    }).join(' ');

    const stratArea = `0,${H} ${stratPts} ${W},${H}`;
    const bmArea = `0,${H} ${bmPts} ${W},${H}`;

    // 4 Y-axis ticks
    const yTicks = [0.08, 0.36, 0.64, 0.92].map(frac => {
      const val = minV + frac * range;
      const y = H - frac * H;
      return { val, y };
    });

    // 5 X-axis date ticks
    const xTicks = [0, 0.25, 0.5, 0.75, 1].map(frac => {
      const idx = Math.min(len - 1, Math.round(frac * (len - 1)));
      const x = frac * W;
      return { date: points[idx].date, x };
    });

    // Underwater curve for active slice
    const maxDrawdownObserved = Math.min(-5, Math.min(...points.map((p: ChartPointItem) => p.drawdownPct)));
    const ddH = 80;
    const getDdY = (dd: number) => {
      const norm = Math.min(0, dd) / (maxDrawdownObserved || -1);
      return 10 + norm * (ddH - 22);
    };
    const ddPts = points.map((p: ChartPointItem, i: number) => `${getX(i).toFixed(1)},${getDdY(p.drawdownPct).toFixed(1)}`).join(' ');
    const ddArea = `0,10 ${ddPts} ${W},10`;

    return {
      points,
      minV,
      maxV,
      range,
      stratPts,
      bmPts,
      stratArea,
      bmArea,
      yTicks,
      xTicks,
      ddPts,
      ddArea,
      maxDrawdownObserved,
      W,
      H,
      getX,
      getY,
      getDdY,
      initialCap
    };
  }, [allChartPoints, brushWindow, brushStartIdx, brushEndIdx, result?.initial_capital, equityCurve, chartScaleMode]);

  // #32 D3 Underwater Drawdown & Brushable Window (full timeline)
  const underwaterD3Data = useMemo(() => {
    if (allChartPoints.length < 2) return null;
    const W = 1000;
    const H = 96;
    const padTop = 10;
    const padBottom = 14;
    const minDd = Math.min(-5, d3.min(allChartPoints, d => d.drawdownPct) ?? -5);

    const xScale = d3.scaleLinear().domain([0, allChartPoints.length - 1]).range([0, W]);
    const yScale = d3.scaleLinear().domain([0, minDd]).range([padTop, H - padBottom]);

    const areaGen = d3.area<ChartPointItem>()
      .x((_, i) => xScale(i))
      .y0(yScale(0))
      .y1(d => yScale(d.drawdownPct))
      .curve(d3.curveMonotoneX);

    const lineGen = d3.line<ChartPointItem>()
      .x((_, i) => xScale(i))
      .y(d => yScale(d.drawdownPct))
      .curve(d3.curveMonotoneX);

    const areaPath = areaGen(allChartPoints) || '';
    const linePath = lineGen(allChartPoints) || '';
    const midTick = minDd / 2;

    return {
      W,
      H,
      xScale,
      yScale,
      areaPath,
      linePath,
      minDd,
      midTick,
      zeroY: yScale(0),
      midY: yScale(midTick)
    };
  }, [allChartPoints]);

  useEffect(() => {
    const node = underwaterBrushRef.current;
    if (!node || !underwaterD3Data || allChartPoints.length < 2) return;

    const { W, H, xScale } = underwaterD3Data;
    const brush = d3.brushX<unknown>()
      .extent([[0, 0], [W, H]])
      .on('end', (event) => {
        if (!event.sourceEvent) return;
        if (!event.selection) {
          setBrushWindow(null);
          setHoveredPointIdx(null);
          return;
        }
        const [x0, x1] = event.selection as [number, number];
        if (x1 - x0 < 6) {
          d3.select(node).call(brush.move, null);
          setBrushWindow(null);
          setHoveredPointIdx(null);
          return;
        }
        const i0 = Math.max(0, Math.min(allChartPoints.length - 2, Math.round(xScale.invert(x0))));
        const i1 = Math.min(allChartPoints.length - 1, Math.max(i0 + 1, Math.round(xScale.invert(x1))));
        setBrushWindow([i0, i1]);
        setHoveredPointIdx(null);
      });

    const g = d3.select(node);
    g.call(brush);
    if (!brushWindow) {
      g.call(brush.move, null);
    }

    return () => {
      g.on('.brush', null);
    };
  }, [underwaterD3Data, allChartPoints.length, brushWindow === null]);

  // #33 D3 Walk-Forward IS vs OOS Grouped Bar Chart data
  const wfaChartData = useMemo(() => {
    const rawFolds: any[] = Array.isArray(walkForward?.rolling_folds) && walkForward.rolling_folds.length > 0
      ? walkForward.rolling_folds
      : (walkForward && (walkForward.train_cagr != null || walkForward.test_cagr != null)
        ? [{
          fold: '70/30 Split',
          train_window: walkForward.train_period || 'In-Sample (70%)',
          test_window: walkForward.test_period || 'Out-of-Sample (30%)',
          train_cagr: Number(walkForward.train_cagr ?? 0),
          test_cagr: Number(walkForward.test_cagr ?? 0),
          wfe_ratio: Number(walkForward.wfe_ratio ?? 0),
          test_trades: Number(walkForward.test_trades ?? 0),
          train_sharpe: walkForward.train_sharpe,
          test_sharpe: walkForward.test_sharpe
        }]
        : []);

    if (rawFolds.length === 0) return null;

    const hasSharpe = rawFolds.some(f => f.train_sharpe != null && f.test_sharpe != null);
    const activeMode = hasSharpe ? wfaMetricMode : 'cagr';

    const items = rawFolds.map((f, idx) => ({
      idx,
      label: String(f.fold || `Fold ${idx + 1}`),
      trainWindow: String(f.train_window || ''),
      testWindow: String(f.test_window || ''),
      isVal: activeMode === 'sharpe' ? Number(f.train_sharpe ?? 0) : Number(f.train_cagr ?? 0),
      oosVal: activeMode === 'sharpe' ? Number(f.test_sharpe ?? 0) : Number(f.test_cagr ?? 0),
      wfe: Number(f.wfe_ratio ?? 0),
      oosTrades: Number(f.test_trades ?? 0)
    }));

    const W = 760;
    const H = 260;
    const PAD = { l: 54, r: 22, t: 24, b: 38 };

    const x0 = d3.scaleBand<string>()
      .domain(items.map(d => d.label))
      .range([PAD.l, W - PAD.r])
      .paddingInner(0.28)
      .paddingOuter(0.18);

    const x1 = d3.scaleBand<'is' | 'oos'>()
      .domain(['is', 'oos'])
      .range([0, x0.bandwidth()])
      .padding(0.14);

    const allVals = items.flatMap(d => [d.isVal, d.oosVal, 0]);
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    const padRange = (maxVal - minVal) * 0.14 || 5;

    const yScale = d3.scaleLinear()
      .domain([minVal < 0 ? minVal - padRange * 0.5 : 0, maxVal + padRange])
      .nice()
      .range([H - PAD.b, PAD.t]);

    return {
      items,
      hasSharpe,
      activeMode,
      W,
      H,
      PAD,
      x0,
      x1,
      yScale,
      zeroY: yScale(0),
      yTicks: yScale.ticks(5)
    };
  }, [walkForward, wfaMetricMode]);

  // #34 D3 Trade Return Distribution Histogram data
  const tradeDistData = useMemo(() => {
    const rawTrades: any[] = Array.isArray(result?.trade_log)
      ? result.trade_log
      : (Array.isArray(result?.trades) ? result.trades : []);

    const returns = rawTrades
      .map((t: any) => Number(t.pnl_pct))
      .filter((v: number) => Number.isFinite(v));

    if (returns.length === 0) return null;

    const W = 780;
    const H = 230;
    const PAD = { l: 48, r: 24, t: 26, b: 36 };

    const rawMin = d3.min(returns) ?? -5;
    const rawMax = d3.max(returns) ?? 5;
    const domainMin = rawMin === rawMax ? rawMin - 1 : rawMin;
    const domainMax = rawMin === rawMax ? rawMax + 1 : rawMax;

    const xScale = d3.scaleLinear()
      .domain([domainMin, domainMax])
      .nice()
      .range([PAD.l, W - PAD.r]);

    const thresholdCount = Math.min(18, Math.max(6, Math.ceil(Math.sqrt(returns.length))));
    const binGen = d3.bin<number, number>()
      .domain(xScale.domain() as [number, number])
      .thresholds(thresholdCount);

    const bins = binGen(returns);
    const maxCount = Math.max(1, d3.max(bins, b => b.length) ?? 1);
    const yScale = d3.scaleLinear()
      .domain([0, maxCount])
      .nice()
      .range([H - PAD.b, PAD.t]);

    const meanRet = d3.mean(returns) ?? 0;
    const medianRet = d3.median(returns) ?? 0;
    const winRate = (returns.filter(r => r > 0).length / returns.length) * 100;

    return {
      W,
      H,
      PAD,
      bins,
      xScale,
      yScale,
      xTicks: xScale.ticks(7),
      yTicks: yScale.ticks(4).filter(Number.isInteger),
      meanRet,
      medianRet,
      winRate,
      totalTrades: returns.length,
      meanX: xScale(meanRet),
      zeroX: (xScale.domain()[0] <= 0 && xScale.domain()[1] >= 0) ? xScale(0) : null
    };
  }, [result?.trade_log, result?.trades]);

  // Continuous Curve FLIP Elastic Morphing
  const morphedStratPts = useMorphPolyline(mainChartData?.stratPts || '');
  const morphedBmPts = useMorphPolyline(mainChartData?.bmPts || '');
  const morphedStratArea = morphedStratPts ? `0,270 ${morphedStratPts} 1000,270` : '';
  const morphedBmArea = morphedBmPts ? `0,270 ${morphedBmPts} 1000,270` : '';

  const scrollToWorkspace = () => {
    const el = document.getElementById('backtest-workspace');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <main className={`backtest-page-shell overflow-x-hidden w-full max-w-full ${embedded ? 'embedded-mode' : ''}`}>
      {/* Interest: Optional Overview Matrix (Collapsed by default when embedded so workspace opens above the fold) */}
      {showBentoOverview && (
      <section className="backtest-bento-section">
        <div className="backtest-section-header">
          <div>
            <div className="backtest-section-badge">QUANTITATIVE COCKPIT</div>
            <h2 className="backtest-section-title">Institutional Simulation Matrix</h2>
            <div className="backtest-section-desc">
              Point-in-time VectorBT simulation, Indian statutory tax schedules (STT, GST, Stamp Duty), and Monte Carlo distributions.
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Active Instrument: <strong style={{ color: 'var(--accent-cyan)' }}>{symbol}</strong> · Strategy: <strong style={{ color: 'var(--text-primary)' }}>{formatStrategyLabel(strategyType)}</strong>
            </span>
            <button
              type="button"
              className="btn-infer-strategy-mini"
              onClick={() => {
                scrollToWorkspace();
                handleAutoInferStrategy();
              }}
              disabled={inferring}
              title="Auto-infer the most suitable strategy by removing noise and ensuring best profitability"
              style={{ fontSize: '12px', padding: '6px 12px' }}
            >
              {inferring ? <RefreshCw size={14} color="#f59e0b" className="spin" /> : <Cpu size={14} color="#f59e0b" />}
              <span>{inferring ? 'Inferring...' : 'Auto-Infer Strategy'}</span>
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                scrollToWorkspace();
                executeBacktest();
              }}
              disabled={loading}
              style={{ fontSize: '12px', padding: '6px 12px' }}
            >
              <Play size={14} fill="currentColor" />
              <span>{loading ? 'Simulating...' : 'Run Simulation'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setActiveTab('compare');
                handleRunComparison();
                scrollToWorkspace();
              }}
              disabled={comparingLoading}
              style={{ fontSize: '12px', padding: '6px 12px' }}
            >
              <Layers size={14} />
              <span>{comparingLoading ? 'Ranking...' : 'Compare 8'}</span>
            </button>
          </div>
        </div>

        <div className="backtest-bento-grid">
          {/* Cell 1: Quant Performance Radar (Cols 1-8, Rows 1-2 = 16 units) */}
          <div
            className={`backtest-bento-card backtest-card-radar ${activeTab === 'overview' ? 'active-selection' : ''}`}
            onClick={() => { setActiveTab('overview'); scrollToWorkspace(); }}
            style={{ cursor: 'pointer' }}
          >
            <div>
              <div className="backtest-bento-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <TrendingUp size={14} color="var(--accent-cyan)" />
                  QUANT PERFORMANCE RADAR & EQUITY TRAJECTORY
                </span>
                <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  {equityCurve.length} Daily Observations
                </span>
              </div>

              <div className="backtest-radar-metrics-grid">
                <div style={{ padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Strategy PnL</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: (metrics.total_pnl || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {(metrics.total_pnl || 0) >= 0 ? '+' : ''}₹{(metrics.total_pnl || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                </div>

                <div style={{ padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Total Return</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: (metrics.total_return_pct || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {(metrics.total_return_pct || 0) >= 0 ? '+' : ''}{metrics.total_return_pct || '0.0'}%
                  </div>
                </div>

                <div style={{ padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>CAGR vs Nifty</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    {metrics.cagr || '0.0'}% <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>({metrics.benchmark_cagr || '0.0'}%)</span>
                  </div>
                </div>

                <div style={{ padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Alpha Spread</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: (metrics.alpha || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {(metrics.alpha || 0) >= 0 ? '+' : ''}{metrics.alpha || '0.0'}%
                  </div>
                </div>
              </div>

              {/* Miniature Vectorized Equity Preview */}
              {strategySvgPoints ? (
                <div className="backtest-mini-chart-container">
                  <svg viewBox="0 0 1000 300" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
                    <defs>
                      <linearGradient id="bentoEquityGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity="0.3" />
                        <stop offset="100%" stopColor="var(--accent-cyan)" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    {benchmarkSvgPoints && (
                      <polyline
                        fill="none"
                        className="backtest-benchmark-line"
                        strokeWidth="2"
                        strokeDasharray="4 4"
                        points={benchmarkSvgPoints}
                      />
                    )}
                    <polyline
                      fill="none"
                      stroke="var(--accent-cyan)"
                      strokeWidth="3"
                      points={strategySvgPoints}
                    />
                  </svg>
                  <div className="backtest-chart-legend">
                    <span style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>- Strategy</span>
                    <span style={{ color: 'var(--text-muted)' }}>··· Benchmark</span>
                  </div>
                </div>
              ) : (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px', background: 'rgba(255,255,255,0.01)', borderRadius: '8px' }}>
                  Simulation data armed. Run backtest to populate live vectorized equity curve.
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Trades: <strong style={{ color: 'var(--text-primary)' }}>{metrics.total_trades || 0}</strong> ({metrics.win_count || 0}W / {metrics.loss_count || 0}L) · Win Rate: <strong style={{ color: 'var(--accent-amber)' }}>{metrics.win_rate || 0}%</strong>
              </span>
              <button
                type="button"
                onClick={() => { setActiveTab('overview'); scrollToWorkspace(); }}
                style={{ background: 'none', border: 'none', color: 'var(--accent-cyan)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                Inspect Equity Breakdown <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Cell 2: Institutional Risk & Robustness Scorecard (Cols 9-12, Rows 1-2 = 8 units) */}
          <div className="backtest-bento-card backtest-card-scorecard">
            <div>
              <div className="backtest-bento-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldCheck size={14} color="var(--accent-amber)" />
                  INSTITUTIONAL RISK SCORECARD
                </span>
                <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  SEBI Mandate
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Calmar Ratio</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: (metrics.calmar_ratio || 0) >= 1 ? 'var(--profit-green)' : 'var(--accent-amber)' }}>
                    {metrics.calmar_ratio || '0.00'}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Sharpe / Sortino</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    {metrics.sharpe_ratio || '0.00'} / {metrics.sortino_ratio || '0.00'}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Max Drawdown</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--loss-red)' }}>
                    -{metrics.max_drawdown_pct || '0.0'}% <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>({metrics.max_dd_duration_days || 0}d)</span>
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Value at Risk (95%)</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--loss-red)' }}>
                    -{metrics.var_95_pct || '0.0'}%
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Kelly Bet Size (0.5x)</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    {metrics.half_kelly_pct ?? metrics.kelly_pct ?? '0.0'}%
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Overfit Guard (PSR / Tail)</span>
                  <span className="mono" style={{ fontSize: '12px', fontWeight: 800, color: metrics.overfit_grade === 'VERIFIED' ? 'var(--profit-green)' : metrics.overfit_grade === 'CAUTION' ? 'var(--accent-amber)' : 'var(--text-secondary)' }}>
                    {metrics.psr_pct !== undefined ? `${metrics.psr_pct}%` : '-'} · {metrics.tail_ratio ?? '-'}x ({metrics.overfit_grade || 'N/A'})
                  </span>
                </div>
              </div>
            </div>

            <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                Taxes: ₹{(metrics.total_statutory_fees || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </span>
              <button
                type="button"
                onClick={() => { setActiveTab('walk_forward'); scrollToWorkspace(); }}
                style={{ background: 'none', border: 'none', color: 'var(--accent-amber)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                Validate WFA <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Cell 3: Multi-Strategy Leaderboard Quick Trigger (Cols 1-3, Row 3 = 3 units) */}
          <div
            className={`backtest-bento-card backtest-card-leaderboard ${activeTab === 'compare' ? 'active-selection' : ''}`}
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setActiveTab('compare');
              if (!comparisonData) handleRunComparison();
              scrollToWorkspace();
            }}
          >
            <div className="backtest-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Layers size={14} color="var(--accent-cyan)" />
                MULTI-STRATEGY LEADERBOARD
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {activeTab === 'compare' && <span className="backtest-card-active-pill">Active View ✓</span>}
                <ArrowRight size={12} color="var(--text-muted)" />
              </div>
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              8 Quant Models
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Compare RSI, EMA, Supertrend & Donchian side-by-side with Calmar rankings.
            </div>
          </div>

          {/* Cell 4: Monte Carlo Robustness Quick Trigger (Cols 4-6, Row 3 = 3 units) */}
          <div
            className={`backtest-bento-card backtest-card-monte-carlo ${activeTab === 'monte_carlo' ? 'active-selection' : ''}`}
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setActiveTab('monte_carlo');
              scrollToWorkspace();
            }}
          >
            <div className="backtest-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Shuffle size={14} color="#a855f7" />
                MONTE CARLO MATRIX
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {activeTab === 'monte_carlo' && <span className="backtest-card-active-pill">Active View ✓</span>}
                <ArrowRight size={12} color="var(--text-muted)" />
              </div>
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              1,000 Iterations
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Bootstrap resampling reveals 5th, 50th, and 95th percentile drawdowns.
            </div>
          </div>

          {/* Cell 5: Walk-Forward Validation (WFA 70/30) Quick Trigger (Cols 7-9, Row 3 = 3 units) */}
          <div
            className={`backtest-bento-card backtest-card-walk-forward ${activeTab === 'walk_forward' ? 'active-selection' : ''}`}
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setActiveTab('walk_forward');
              scrollToWorkspace();
            }}
          >
            <div className="backtest-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <SplitSquareVertical size={14} color="var(--profit-green)" />
                WALK-FORWARD ANALYSIS
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {activeTab === 'walk_forward' && <span className="backtest-card-active-pill">Active View ✓</span>}
                <ArrowRight size={12} color="var(--text-muted)" />
              </div>
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              70/30 OOS Split
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Out-of-sample efficiency tests protect against curve-fitting overfitting.
            </div>
          </div>

          {/* Cell 6: Indian Statutory Costs Quick Trigger (Cols 10-12, Row 3 = 3 units) */}
          <div
            className={`backtest-bento-card backtest-card-costs ${activeTab === 'trades' ? 'active-selection' : ''}`}
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setActiveTab('trades');
              scrollToWorkspace();
            }}
          >
            <div className="backtest-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Activity size={14} color="var(--accent-amber)" />
                EXECUTED TRADE LEDGER
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {activeTab === 'trades' && <span className="backtest-card-active-pill">Active View ✓</span>}
                <ArrowRight size={12} color="var(--text-muted)" />
              </div>
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              {tradeLog.length} Recorded Trades
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Inspect exact entry/exit fills, slippage impacts, and STT taxation receipts.
            </div>
          </div>
        </div>
      </section>
      )}

      {/* Desire: Interactive Quant Workspace */}
      <section id="backtest-workspace" className="backtest-workspace-section">
        <div className="backtest-container">
          <header className="backtest-header">
            <div className="backtest-header-meta">
              <h2 className="backtest-main-heading">Strategy Backtest Engine</h2>
              <span className="backtest-header-sub mono">
                {symbol} · {formatStrategyLabel(strategyType)} · {activePeriodPreset !== 'CUSTOM' ? activePeriodPreset : `${fromDate} → ${toDate}`}
              </span>
            </div>
            <div className="backtest-header-actions">
              <button
                type="button"
                className={`bt-btn-quiet ${showConfigPanel ? 'is-active' : ''}`}
                onClick={() => setShowConfigPanel(p => !p)}
              >
                <Compass size={14} />
                <span>{showConfigPanel ? 'Hide Inputs' : 'Configure'}</span>
              </button>

              <button
                type="button"
                className="bt-btn-quiet"
                onClick={handleAutoInferStrategy}
                disabled={inferring}
                title="Auto-infer optimal strategy with Walk-Forward & noise sieve"
              >
                {inferring ? <RefreshCw size={14} className="spin" /> : <Cpu size={14} />}
                <span>{inferring ? 'Inferring...' : 'Auto-Infer'}</span>
              </button>

              <div className="bt-tools-dropdown" ref={toolsMenuRef}>
                <button
                  type="button"
                  className={`bt-btn-quiet ${showToolsMenu ? 'is-active' : ''}`}
                  aria-expanded={showToolsMenu}
                  onClick={() => setShowToolsMenu(p => !p)}
                >
                  <span>Tools</span>
                  <ChevronDown size={13} />
                </button>

                {showToolsMenu && (
                  <div className="bt-tools-menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setShowToolsMenu(false); setActiveTab('compare'); handleRunComparison(); }}
                      disabled={comparingLoading}
                    >
                      <Layers size={13} />
                      <span>{comparingLoading ? 'Ranking Strategies...' : 'Compare All Strategies'}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setShowToolsMenu(false); setShowBentoOverview(p => !p); }}
                    >
                      <Activity size={13} />
                      <span>{showBentoOverview ? 'Hide Summary Matrix' : 'Show Summary Matrix'}</span>
                    </button>
                    <div className="bt-tools-sep" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setShowToolsMenu(false); handleExportSetPreset(); }}
                    >
                      <Download size={13} />
                      <span>Export .SET Preset</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setShowToolsMenu(false); presetInputRef.current?.click(); }}
                    >
                      <Upload size={13} />
                      <span>Import .SET Preset</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setShowToolsMenu(false); setCsvAnalyzerOpen(true); }}
                    >
                      <FileSpreadsheet size={13} />
                      <span>Analyze External CSV</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setShowToolsMenu(false); handleDownloadTearsheet(); }}
                      disabled={tearsheetLoading}
                    >
                      <Download size={13} />
                      <span>{tearsheetLoading ? 'Rendering Tearsheet...' : 'Export Tearsheet .HTML'}</span>
                    </button>
                    <div className="bt-tools-sep" />
                    <button
                      type="button"
                      role="menuitem"
                      className="is-accent"
                      onClick={() => { setShowToolsMenu(false); handleSendToLiveAlgo(); }}
                    >
                      <Send size={13} />
                      <span>Deploy to Live Algo Engine</span>
                    </button>
                  </div>
                )}
                <input
                  ref={presetInputRef}
                  type="file"
                  accept=".json,.set,.set.json"
                  style={{ display: 'none' }}
                  onChange={handleImportSetPreset}
                />
              </div>

              <button
                type="button"
                className="btn-primary bt-run-btn"
                onClick={executeBacktest}
                disabled={loading}
              >
                <Play size={14} fill="currentColor" />
                <span>{loading ? 'Simulating...' : 'Run Backtest'}</span>
              </button>
            </div>
          </header>

          {/* Compact Minimalist Configuration Deck */}
          {showConfigPanel && (
          <div className="backtest-config-card bt-clean-config">
            {/* Primary Row: Symbol, Strategy, Period, Capital, Segment, Direction */}
            <div className="bt-config-primary-row">
              <div className="config-group symbol-config-group">
                <label>Symbol</label>
                <TickerAutocomplete
                  id="backtest-symbol-input"
                  value={symbol}
                  onChange={(val) => setSymbol(val)}
                  onSelect={(sym) => setSymbol(sym)}
                  placeholder="Ticker / Index / F&O..."
                  size="normal"
                />
              </div>

              <div className="config-group">
                <label>Strategy</label>
                <select
                  value={strategyType}
                  onChange={(e) => handleStrategyChange(e.target.value)}
                  className="config-select"
                >
                  <optgroup label="Core Systematic Strategies">
                    {CORE_STRATEGY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Market-Lab Swing &amp; Intraday">
                    {MARKET_LAB_STRATEGY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="config-group">
                <label>Lookback Window</label>
                <div className="bt-period-seg" role="group" aria-label="Backtest period presets">
                  {(['1M', '3M', '6M', '1Y', '3Y', 'MAX'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`bt-period-btn mono ${activePeriodPreset === p ? 'active' : ''}`}
                      onClick={() => applyPeriodPreset(p)}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="config-group">
                <label>Capital (₹)</label>
                <input
                  type="number"
                  value={capital}
                  onChange={(e) => setCapital(Number(e.target.value))}
                  className="config-input mono"
                />
              </div>

              <div className="config-group">
                <label>Segment</label>
                <select
                  value={segment}
                  onChange={(e) => setSegment(e.target.value as any)}
                  className="config-select"
                >
                  <option value="delivery">Delivery (CNC)</option>
                  <option value="intraday">Intraday (MIS)</option>
                  <option value="futures">Futures (NRML)</option>
                  <option value="options">Options (NRML)</option>
                </select>
              </div>

              <div className="config-group">
                <label>Direction</label>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as any)}
                  className="config-select"
                >
                  <option value="longonly">Long Only</option>
                  <option value="shortonly">Short Only</option>
                  <option value="both">Long + Short</option>
                </select>
              </div>
            </div>

            {/* Secondary Inline Strip: Quick Tickers + Key Params + Advanced Toggle */}
            <div className="bt-config-substrip">
              {quickSymbols.length > 0 && (
                <div className="bt-quick-tickers">
                  <span className="bt-substrip-lbl">Quick</span>
                  {quickSymbols.slice(0, 4).map(sym => (
                    <button
                      key={sym}
                      type="button"
                      className={`bt-ticker-pill ${symbol === sym ? 'active' : ''}`}
                      onClick={() => setSymbol(sym)}
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              )}

              <div className="bt-substrip-right">
                <span className="bt-assumptions-summary mono">
                  {stopLossPct !== '' ? `SL ${stopLossPct}%` : 'SL Off'} · {targetPct !== '' ? `TP ${targetPct}%` : 'TP Off'} · {slippagePct}% Slip · STT/GST Incl.
                </span>
                <label className="bt-inline-noise-pill" title="Suppresses false breakout churn when Kaufman ER < 0.20 & ADX < 18">
                  <input
                    type="checkbox"
                    checked={noiseFilterEnabled}
                    onChange={(e) => setNoiseFilterEnabled(e.target.checked)}
                  />
                  <span>Noise Sieve</span>
                </label>
                <button
                  type="button"
                  className={`bt-adv-toggle mono ${showAdvancedConfig ? 'is-open' : ''}`}
                  onClick={() => setShowAdvancedConfig(p => !p)}
                >
                  <span>Stops &amp; Params</span>
                  {showAdvancedConfig ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
              </div>
            </div>

            {/* Plain-English-to-Backtest Rule Compiler */}
            <div className="bt-prompt-bar">
              <input
                type="text"
                value={promptRule}
                onChange={(e) => setPromptRule(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleCompilePrompt(); } }}
                placeholder='Plain-English Rule: e.g. "Buy 20-day breakout on volume, 3% stop, 8% target"'
                aria-label="Plain-English strategy rule"
              />
              <button type="button" className="btn-secondary utility-pill-btn" onClick={handleCompilePrompt} disabled={promptCompiling || !promptRule.trim()}>
                {promptCompiling ? 'Compiling...' : 'Compile Rule'}
              </button>
            </div>

            {/* Expandable Fine-Tuning Drawer (Sliders, Stops, Slippage, Custom Dates) */}
            {showAdvancedConfig && (
              <div className="config-grid-secondary bt-adv-drawer">
                {(strategyType === 'sma_cross' || strategyType === 'ema_cross' || strategyType === 'macd') && (
                  <>
                    <div className="config-group">
                      <label>Fast Period ({paramFast})</label>
                      <input
                        type="range"
                        min="3"
                        max="50"
                        value={paramFast}
                        onChange={(e) => setParamFast(Number(e.target.value))}
                      />
                    </div>
                    <div className="config-group">
                      <label>Slow Period ({paramSlow})</label>
                      <input
                        type="range"
                        min="10"
                        max="200"
                        value={paramSlow}
                        onChange={(e) => setParamSlow(Number(e.target.value))}
                      />
                    </div>
                  </>
                )}

                {strategyType === 'rsi' && (
                  <>
                    <div className="config-group">
                      <label>RSI Oversold ({paramRsiOversold})</label>
                      <input
                        type="range"
                        min="10"
                        max="45"
                        value={paramRsiOversold}
                        onChange={(e) => setParamRsiOversold(Number(e.target.value))}
                      />
                    </div>
                    <div className="config-group">
                      <label>RSI Overbought ({paramRsiOverbought})</label>
                      <input
                        type="range"
                        min="55"
                        max="90"
                        value={paramRsiOverbought}
                        onChange={(e) => setParamRsiOverbought(Number(e.target.value))}
                      />
                    </div>
                  </>
                )}

                {strategyType === 'donchian' && (
                  <>
                    <div className="config-group">
                      <label>Entry Channel High ({paramFast})</label>
                      <input
                        type="range"
                        min="10"
                        max="55"
                        value={paramFast}
                        onChange={(e) => setParamFast(Number(e.target.value))}
                      />
                    </div>
                    <div className="config-group">
                      <label>Exit Channel Low ({paramSlow})</label>
                      <input
                        type="range"
                        min="5"
                        max="30"
                        value={paramSlow}
                        onChange={(e) => setParamSlow(Number(e.target.value))}
                      />
                    </div>
                  </>
                )}

                <div className="config-group">
                  <label>Stop Loss (%)</label>
                  <input
                    type="number"
                    value={stopLossPct}
                    placeholder="Off"
                    onChange={(e) => setStopLossPct(e.target.value === '' ? '' : Number(e.target.value))}
                    className="config-input mono"
                  />
                </div>

                <div className="config-group">
                  <label>Target Profit (%)</label>
                  <input
                    type="number"
                    value={targetPct}
                    placeholder="Off"
                    onChange={(e) => setTargetPct(e.target.value === '' ? '' : Number(e.target.value))}
                    className="config-input mono"
                  />
                </div>

                <div className="config-group">
                  <label>Trailing Stop (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={trailingStopPct}
                    placeholder="Off"
                    onChange={(e) => setTrailingStopPct(e.target.value === '' ? '' : Number(e.target.value))}
                    className="config-input mono"
                  />
                </div>

                <div className="config-group">
                  <label>Break-Even (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={breakevenTriggerPct}
                    placeholder="Off"
                    onChange={(e) => setBreakevenTriggerPct(e.target.value === '' ? '' : Number(e.target.value))}
                    className="config-input mono"
                  />
                </div>

                <div className="config-group">
                  <label>Slippage (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={slippagePct}
                    onChange={(e) => setSlippagePct(Number(e.target.value))}
                    className="config-input mono"
                  />
                </div>

                <div className="config-group">
                  <label>Fill Model</label>
                  <select
                    value={fillModel}
                    onChange={(e) => setFillModel(e.target.value as any)}
                    className="config-select"
                  >
                    <option value="conservative_stop_first">Conservative (Stop-First)</option>
                    <option value="optimistic_target_first">Optimistic (Target-First)</option>
                  </select>
                </div>

                <div className="config-group">
                  <label>Market-Lab Exit Rule</label>
                  <select
                    value={exitRule}
                    onChange={(e) => setExitRule(e.target.value)}
                    className="config-select"
                  >
                    <option value="native">Strategy Default / % Stops</option>
                    <option value="trail3">trail3 · 3-ATR Trailing Stop</option>
                    <option value="ema20">ema20 · Close Below EMA20</option>
                    <option value="rr2_20">rr2_20 · 2R Target / 20 Bars</option>
                    <option value="rr3_40">rr3_40 · 3R Target / 40 Bars</option>
                    <option value="time5">time5 · 5-Bar Time Exit</option>
                    <option value="time10">time10 · 10-Bar Time Exit</option>
                    <option value="mr5">mr5 · Close &gt; SMA5 / 10 Bars</option>
                  </select>
                </div>

                <div className="config-group">
                  <label>From Date</label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => { setFromDate(e.target.value); setActivePeriodPreset('CUSTOM'); }}
                    className="config-input"
                  />
                </div>

                <div className="config-group">
                  <label>To Date</label>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => { setToDate(e.target.value); setActivePeriodPreset('CUSTOM'); }}
                    className="config-input"
                  />
                </div>
              </div>
            )}
          </div>
          )}

          {/* ── Inferring Loading State ── */}
          {inferring && (
            <div className="inferred-loading-card">
              <LoadingState
                title={`Inferring Optimal Strategy for ${symbol}`}
                telemetrySteps={[
                  'Diagnosing market regime, Kaufman Efficiency Ratio (ER) & ADX trend persistence…',
                  'Simulating 13 institutional quantitative models with whipsaw noise suppression…',
                  'Executing 70/30 In-Sample vs Out-of-Sample Walk-Forward validation (WFE)…',
                  'Running Monte Carlo bootstrap resamplings to calculate probability of profit…'
                ]}
                estimatedDurationMs={1800}
              />
            </div>
          )}

          {/* ── Inferred Strategy Champion & Noise Sieve Intelligence Card ── */}
          {inferredData && !inferring && (
            <div className="inferred-strategy-card">
              <div className="inferred-header">
                <div className="inferred-header-left">
                  <span className="inferred-badge">
                    <Cpu size={12} color="#fbbf24" /> AUTOMATED STRATEGY INFERENCE &amp; NOISE SIEVE
                  </span>
                  <div className="inferred-champion-title">
                    <h3>{inferredData.champion.strategy_name}</h3>
                    <span className="inferred-category-tag">{inferredData.champion.category}</span>
                    <span className="inferred-score-pill">
                      Inference Score: <strong>{inferredData.champion.inference_score}</strong> / 100
                    </span>
                  </div>
                </div>
                <div className="inferred-header-right">
                  <button
                    type="button"
                    className="btn-apply-inferred"
                    onClick={() => handleApplyChampion(inferredData.champion)}
                    title="Apply this optimal strategy to the interactive workspace"
                  >
                    <CheckCircle2 size={15} />
                    <span>Apply Inferred Strategy</span>
                  </button>
                </div>
              </div>

              {/* Diagnostic 3-Tile Matrix */}
              <div className="inferred-tiles-grid">
                {/* Tile 1: Regime & Noise Profile */}
                <div className="inferred-tile">
                  <div className="inferred-tile-title">
                    <Compass size={13} color="var(--accent-cyan)" />
                    <span>MARKET REGIME &amp; NOISE PROFILE</span>
                  </div>
                  <div className="inferred-regime-name">
                    {inferredData.regime_diagnosis.regime_label}
                  </div>
                  <div className="inferred-regime-stats">
                    <span>ER: <strong className="mono">{inferredData.regime_diagnosis.efficiency_ratio}</strong></span>
                    <span>ADX: <strong className="mono">{inferredData.regime_diagnosis.adx}</strong></span>
                    <span>Noise: <strong className={`noise-pill ${inferredData.regime_diagnosis.noise_level.toLowerCase()}`}>{inferredData.regime_diagnosis.noise_level}</strong></span>
                    <span>Beta: <strong className="mono">{inferredData.regime_diagnosis.beta_nifty}</strong></span>
                  </div>
                  <p className="inferred-tile-desc">
                    {inferredData.regime_diagnosis.trend_description}
                  </p>
                </div>

                {/* Tile 2: Probabilistic Profitability */}
                <div className="inferred-tile">
                  <div className="inferred-tile-title">
                    <ShieldCheck size={13} color="var(--profit-green)" />
                    <span>PROBABILISTIC PROFITABILITY &amp; SAFETY</span>
                  </div>
                  <div className="inferred-prob-profit">
                    <span className="prob-big mono text-emerald">{inferredData.champion.probability_of_profit}%</span>
                    <span className="prob-sub">1-Year Profit Probability (Monte Carlo)</span>
                  </div>
                  <div className="inferred-regime-stats">
                    <span>Calmar: <strong className="mono text-emerald">{inferredData.champion.calmar_ratio}</strong></span>
                    <span>Sharpe: <strong className="mono">{inferredData.champion.sharpe_ratio}</strong></span>
                    <span>Win Rate: <strong className="mono text-amber">{inferredData.champion.win_rate}%</strong></span>
                  </div>
                  <div className="inferred-wfe-badge">
                    WFE Generalization: <strong className="mono">{inferredData.champion.wfe_ratio}%</strong> ({inferredData.champion.robustness})
                  </div>
                </div>

                {/* Tile 3: Noise Sieve Impact */}
                <div className="inferred-tile">
                  <div className="inferred-tile-title">
                    <Target size={13} color="var(--accent-amber)" />
                    <span>NOISE REDUCTION GAINS</span>
                  </div>
                  <div className="inferred-noise-metrics">
                    <div className="noise-metric-item">
                      <div className="noise-metric-val mono text-cyan">
                        {inferredData.noise_reduction_impact.whipsaws_eliminated}
                      </div>
                      <div className="noise-metric-label">Whipsaws Blocked</div>
                    </div>
                    <div className="noise-metric-item">
                      <div className="noise-metric-val mono text-emerald">
                        {inferredData.noise_reduction_impact.win_rate_boost_pct > 0 ? '+' : ''}{inferredData.noise_reduction_impact.win_rate_boost_pct}%
                      </div>
                      <div className="noise-metric-label">Win Rate Boost</div>
                    </div>
                    <div className="noise-metric-item">
                      <div className="noise-metric-val mono text-amber">
                        -{inferredData.noise_reduction_impact.drawdown_reduction_pct}%
                      </div>
                      <div className="noise-metric-label">DD Reduction</div>
                    </div>
                  </div>
                  <p className="inferred-tile-desc">
                    {inferredData.noise_reduction_impact.summary}
                  </p>
                </div>
              </div>

              {/* Institutional Rationale Note */}
              <div className="inferred-rationale-box">
                <div className="inferred-rationale-title">
                  <Cpu size={14} color="var(--accent-cyan)" />
                  <strong>Institutional Quant Rationale</strong>
                </div>
                <p>{inferredData.institutional_rationale}</p>
              </div>

              {/* Collapsible Ranked Models Leaderboard */}
              <div className="inferred-toggle-leaderboard">
                <button
                  type="button"
                  className="btn-toggle-ranked"
                  onClick={() => setShowInferredLeaderboard(!showInferredLeaderboard)}
                >
                  <span>{showInferredLeaderboard ? 'Hide All 13 Ranked Models' : 'Inspect All 13 Candidate Models & Sieve Scores'}</span>
                  {showInferredLeaderboard ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
              </div>

              {showInferredLeaderboard && (
                <div className="inferred-leaderboard-wrap">
                  <table className="inferred-leaderboard-table mobile-card-table">
                    <thead>
                      <tr>
                        <th onClick={() => handleLeadSort('rank')} className="sortable">
                          <div className="th-content">
                            <span>Rank</span>
                            {leadSortCol === 'rank' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleLeadSort('strategy')} className="sortable">
                          <div className="th-content">
                            <span>Strategy</span>
                            {leadSortCol === 'strategy' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleLeadSort('category')} className="sortable">
                          <div className="th-content">
                            <span>Category</span>
                            {leadSortCol === 'category' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleLeadSort('score')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Inference Score</span>
                            {leadSortCol === 'score' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleLeadSort('prob')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Prob. of Profit</span>
                            {leadSortCol === 'prob' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleLeadSort('calmar')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Calmar</span>
                            {leadSortCol === 'calmar' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleLeadSort('sharpe')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Sharpe</span>
                            {leadSortCol === 'sharpe' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleLeadSort('winRate')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Win Rate</span>
                            {leadSortCol === 'winRate' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleLeadSort('trades')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Trades</span>
                            {leadSortCol === 'trades' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleLeadSort('wfe')} className="sortable">
                          <div className="th-content">
                            <span>WFE Robustness</span>
                            {leadSortCol === 'wfe' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaderboardPagination.paginatedItems.map((item) => (
                        <tr key={item.strategy_id} className={item.rank === 1 ? 'champion-row' : ''}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span className={`rank-pill ${item.rank === 1 ? 'rank-gold' : ''}`}>
                                #{item.rank}
                              </span>
                              <strong>{item.strategy_name}</strong>
                              {item.rank === 1 && <span className="champion-badge">CHAMPION</span>}
                            </div>
                          </td>
                          <td data-label="Strategy"><strong>{item.strategy_name}</strong></td>
                          <td data-label="Category"><span className="category-pill">{item.category}</span></td>
                          <td className="mono font-bold text-cyan" data-label="Inference Score">{item.inference_score}</td>
                          <td className="mono text-emerald" data-label="Prob. of Profit">{item.probability_of_profit}%</td>
                          <td className="mono" data-label="Calmar">{item.calmar_ratio}</td>
                          <td className="mono" data-label="Sharpe">{item.sharpe_ratio}</td>
                          <td className="mono" data-label="Win Rate">{item.win_rate}%</td>
                          <td className="mono" data-label="Trades">{item.total_trades}</td>
                          <td data-label="WFE Robustness">
                            <span className={`wfe-pill ${item.robustness.toLowerCase()}`}>
                              {item.wfe_ratio}% ({item.robustness})
                            </span>
                          </td>
                          <td className="mobile-span-full">
                            <button
                              type="button"
                              className="btn-select-model"
                              onClick={() => handleApplyChampion(item)}
                            >
                              Select
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {sortedLeaderboard.length > 0 && (
                    <TablePagination
                      currentPage={leaderboardPagination.currentPage}
                      totalItems={leaderboardPagination.totalItems}
                      pageSize={leaderboardPagination.pageSize}
                      onPageChange={leaderboardPagination.setCurrentPage}
                      onPageSizeChange={leaderboardPagination.setPageSize}
                      pageSizeOptions={[10, 25, 50]}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <ErrorState
              title="Backtest Simulation Failed"
              message={errorMsg}
              errorCode="ERR_BACKTEST_ENGINE"
              remediation="Verify that the instrument symbol is actively traded and has sufficient OHLC historical candles for your selected date range."
              onRetry={executeBacktest}
              secondaryAction={{
                label: "Reset to Benchmark",
                onClick: () => { setSymbol('NIFTY 50'); setStrategyType('sma_cross'); setErrorMsg(''); }
              }}
            />
          )}

          {loading && (
            <LoadingState
              title="Executing Quantitative Simulation Suite"
              telemetrySteps={[
                'Loading historical daily & intraday candle matrices…',
                'Applying point-in-time signal shifting (next bar Open execution)…',
                'Computing Indian statutory STT, exchange charges, and SEBI fees…',
                'Running 1,000 Monte Carlo bootstrap iterations & Walk-Forward split…'
              ]}
              estimatedDurationMs={2600}
            />
          )}

          {!result && !loading && !errorMsg && (
            <EmptyState
              badge="QUANT_ENGINE_ARMED"
              title="Run Historical Backtest Simulation"
              description="Evaluate algorithmic trading strategies across years of real NSE OHLC market data with exact transaction slippage, Indian statutory taxes, and Monte Carlo robustness testing."
              primaryAction={{
                label: `Simulate ${formatStrategyLabel(strategyType)} on ${symbol}`,
                onClick: executeBacktest,
                icon: <Play size={14} />
              }}
              suggestions={[
                { label: 'SMA Cross on NIFTY 50', onClick: () => { setSymbol('NIFTY 50'); setStrategyType('sma_cross'); } },
                { label: 'Donchian Turtle on RELIANCE', onClick: () => { setSymbol('RELIANCE'); setStrategyType('donchian'); } },
                { label: 'Supertrend on BANKNIFTY', onClick: () => { setSymbol('BANKNIFTY'); setStrategyType('supertrend'); } }
              ]}
            />
          )}

          {result && (
            <>
              {/* Unified 5-Tile Institutional Summary Strip */}
              <div className="kpi-grid bt-clean-kpi-grid">
                <div className="glass-card kpi-card">
                  <span className="kpi-title">Net Profit</span>
                  <div className="kpi-value mono" style={{ color: (metrics.total_pnl || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {(metrics.total_pnl || 0) >= 0 ? '+' : ''}₹{(metrics.total_pnl || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="kpi-sub mono">
                    {(metrics.total_return_pct || 0) >= 0 ? '+' : ''}{metrics.total_return_pct}% · {metrics.cagr}% CAGR
                  </div>
                </div>

                <div className="glass-card kpi-card">
                  <span className="kpi-title">Benchmark &amp; Alpha</span>
                  <div className="kpi-value mono" style={{ color: (metrics.alpha || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {(metrics.alpha || 0) >= 0 ? '+' : ''}{metrics.alpha}%
                  </div>
                  <div className="kpi-sub mono">
                    NIFTY {(metrics.benchmark_return_pct || 0) >= 0 ? '+' : ''}{metrics.benchmark_return_pct}% ({metrics.benchmark_cagr}% CAGR)
                  </div>
                </div>

                <div className="glass-card kpi-card">
                  <span className="kpi-title">Max Drawdown</span>
                  <div className="kpi-value mono" style={{ color: 'var(--loss-red)' }}>
                    -{metrics.max_drawdown_pct}%
                  </div>
                  <div className="kpi-sub mono">
                    {metrics.max_dd_duration_days}d recovery · 95% VaR -{metrics.var_95_pct}%
                  </div>
                </div>

                <div className="glass-card kpi-card">
                  <span className="kpi-title">Risk Efficiency</span>
                  <div className="kpi-value mono" style={{ color: (metrics.calmar_ratio || 0) >= 1 ? 'var(--profit-green)' : 'var(--accent-amber)' }}>
                    {metrics.calmar_ratio} <span className="bt-kpi-unit">Calmar</span>
                  </div>
                  <div className="kpi-sub mono">
                    SR {metrics.sharpe_ratio} · Sortino {metrics.sortino_ratio}
                  </div>
                </div>

                <div className="glass-card kpi-card">
                  <span className="kpi-title">Execution Edge</span>
                  <div className="kpi-value mono" style={{ color: 'var(--text-primary)' }}>
                    {metrics.win_rate}% <span className="bt-kpi-unit">Win</span>
                  </div>
                  <div className="kpi-sub mono">
                    {metrics.win_count}W/{metrics.loss_count}L · PF {metrics.profit_factor} · Fees ₹{Math.round(metrics.total_statutory_fees || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Data Factory 4-Gate Telemetry & Frozen Snapshot Bar */}
              {(robustnessData?.data_factory || result?.data_factory) && (() => {
                const dfTel = robustnessData?.data_factory || result?.data_factory;
                const g = dfTel.gates || {};
                return (
                  <div className="bt-data-factory-bar" aria-label="Data Factory quality telemetry">
                    <span className="bt-df-label mono">DATA FACTORY</span>
                    <span className={`bt-df-pill ${g.gap_check?.status === 'PASS' ? 'pass' : 'warn'}`} data-tooltip={g.gap_check?.detail}>
                      Gap Check: {g.gap_check?.status || 'OK'}
                    </span>
                    <span className={`bt-df-pill ${g.spike_filter?.status === 'PASS' ? 'pass' : 'warn'}`} data-tooltip={g.spike_filter?.detail}>
                      Spike Filter: {g.spike_filter?.status || 'OK'}
                    </span>
                    <span className={`bt-df-pill ${g.session_hygiene?.status === 'PASS' ? 'pass' : 'warn'}`} data-tooltip={g.session_hygiene?.detail}>
                      Session/OHLC: {g.session_hygiene?.status || 'OK'}
                    </span>
                    <span className={`bt-df-pill ${dfTel.quarantine_rows === 0 ? 'pass' : 'warn'}`} data-tooltip="Flagged anomalies quarantined or warned during data hygiene scan">
                      Quarantine: {dfTel.quarantine_rows ?? 0}
                    </span>
                    <span className="bt-df-snapshot mono" data-tooltip={`Reproducible dataset snapshot (${dfTel.rows_total} bars: ${dfTel.date_range?.start || ''} to ${dfTel.date_range?.end || ''})`}>
                      Snapshot {dfTel.snapshot_id} · {dfTel.rows_total} bars
                    </span>
                  </div>
                );
              })()}

              {/* Clean Single-Line Navigation Tabs */}
              <div className="backtest-workspace-tabs bt-clean-tabs">
                {[
                  { id: 'overview', label: 'Equity' },
                  { id: 'replay', label: 'Replay' },
                  { id: 'monte_carlo', label: 'Monte Carlo' },
                  { id: 'walk_forward', label: 'Walk-Forward' },
                  { id: 'robustness', label: 'Robustness' },
                  { id: 'optimize', label: 'Optimize' },
                  { id: 'compare', label: 'Compare' },
                  { id: 'trades', label: `Trades (${tradeLog.length})` },
                  { id: 'monthly', label: 'Monthly' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    className={`backtest-workspace-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                    onClick={() => {
                      setActiveTab(tab.id as any);
                      const route = BACKTEST_TAB_ROUTES[tab.id];
                      if (route) navigate(route, { replace: true });
                      if (tab.id === 'compare' && !comparisonData) {
                        handleRunComparison();
                      }
                      if (tab.id === 'optimize' && !optimizeData) {
                        handleRunOptimization();
                      }
                      if (tab.id === 'robustness' && !robustnessData && result) {
                        handleRunRobustness();
                      }
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
                <div className="bt-tabs-guide-slot">
                  <SectionHelpButton guideKey={currentBtGuideKey} label="Guide" />
                </div>
              </div>

              {/* TAB 1: Equity Curve & Drawdown Chart */}
              {activeTab === 'overview' && !mainChartData && (
                <div className="enhanced-growth-card">
                  <EmptyState
                    compact
                    badge="NO EQUITY DATA"
                    title="No Backtest Equity Curve Yet"
                    description="Run a backtest to inspect portfolio valuation growth, benchmark alpha, and synchronized underwater drawdown."
                  />
                </div>
              )}
              {activeTab === 'overview' && mainChartData && (
                <div className="enhanced-growth-card bt-clean-growth-card">
                  {/* Chart Title & Series Controls */}
                  <div className="growth-header-wrap">
                    <div className="growth-title-group">
                      <h3>
                        Equity vs Benchmark
                      </h3>
                      <span className="growth-subtitle mono">
                        Next-bar open execution · Indian STT/GST &amp; {slippagePct}% slippage deducted
                      </span>
                    </div>

                    <div className="growth-ctrl-group">
                      <div className="growth-scale-btn-group">
                        <button
                          type="button"
                          className={`growth-scale-btn ${chartScaleMode === 'value' ? 'active' : ''}`}
                          onClick={() => setChartScaleMode('value')}
                        >
                          ₹ Value
                        </button>
                        <button
                          type="button"
                          className={`growth-scale-btn ${chartScaleMode === 'percent' ? 'active' : ''}`}
                          onClick={() => setChartScaleMode('percent')}
                        >
                          % Return
                        </button>
                      </div>

                      <button
                        type="button"
                        className={`growth-toggle-btn ${showUnderwater ? 'active' : ''}`}
                        onClick={() => setShowUnderwater(!showUnderwater)}
                        title="Toggle Drawdown from Peak (Underwater Analysis)"
                      >
                        <Activity size={12} />
                        <span>Drawdown</span>
                      </button>

                      <div className="bt-chart-series-legend">
                        <span style={{ color: 'var(--accent-amber)' }}>● Strategy</span>
                        <span style={{ color: 'var(--accent-cyan)' }}>● NIFTY 50</span>
                      </div>
                    </div>
                  </div>

                  {/* Docked Non-Overlapping Crosshair Readout Bar + Main SVG */}
                  {(() => {
                    const activePt = hoveredPointIdx !== null
                      ? mainChartData.points[hoveredPointIdx]
                      : mainChartData.points[mainChartData.points.length - 1];

                    const curIdx = hoveredPointIdx !== null
                      ? hoveredPointIdx
                      : mainChartData.points.length - 1;

                    const curX = mainChartData.getX(curIdx);
                    const curStratY = mainChartData.getY(chartScaleMode === 'value' ? activePt.portfolioValue : activePt.portfolioReturn);
                    const curBmY = mainChartData.getY(chartScaleMode === 'value' ? activePt.benchmarkValue : activePt.benchmarkReturn);
                    const isAlphaPos = activePt.alphaPercent >= 0;

                    return (
                      <>
                        <div className="growth-readout-strip mono">
                          <span className="gr-date">{activePt.date}</span>
                          <span>Strategy <strong style={{ color: 'var(--accent-amber)' }}>{formatLakhs(activePt.portfolioValue)} ({activePt.portfolioReturn >= 0 ? '+' : ''}{activePt.portfolioReturn.toFixed(1)}%)</strong></span>
                          <span>NIFTY <strong style={{ color: 'var(--accent-cyan)' }}>{formatLakhs(activePt.benchmarkValue)} ({activePt.benchmarkReturn >= 0 ? '+' : ''}{activePt.benchmarkReturn.toFixed(1)}%)</strong></span>
                          <span>Alpha <strong className={isAlphaPos ? 'text-emerald' : 'text-rose'}>{isAlphaPos ? '+' : ''}{activePt.alphaPercent.toFixed(1)}% ({isAlphaPos ? '+' : ''}{formatLakhs(activePt.alphaValue)})</strong></span>
                          <span className="gr-pos" style={{ color: activePt.inPosition ? 'var(--accent-cyan)' : 'var(--text-muted)' }}>
                            {activePt.inPosition ? '● In Position' : '○ Cash'}
                          </span>
                        </div>

                        <div
                          className="growth-chart-viewport"
                          onMouseMove={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                            const ratio = x / rect.width;
                            const idx = Math.min(mainChartData.points.length - 1, Math.max(0, Math.round(ratio * (mainChartData.points.length - 1))));
                            setHoveredPointIdx(idx);
                          }}
                          onMouseLeave={() => setHoveredPointIdx(null)}
                        >
                          <svg width="100%" height="100%" viewBox="0 0 1000 270" preserveAspectRatio="none">
                          <defs>
                            <linearGradient id="stratAreaGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.32" />
                              <stop offset="70%" stopColor="#f59e0b" stopOpacity="0.08" />
                              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
                            </linearGradient>
                            <linearGradient id="bmAreaGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#00f2fe" stopOpacity="0.18" />
                              <stop offset="85%" stopColor="#00f2fe" stopOpacity="0.03" />
                              <stop offset="100%" stopColor="#00f2fe" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>

                          {/* Horizontal Gridlines & Y-Axis Labels */}
                          {mainChartData.yTicks.map((t, idx) => (
                            <g key={idx}>
                              <line
                                x1="0"
                                y1={t.y}
                                x2="1000"
                                y2={t.y}
                                stroke="var(--chart-grid-h, rgba(255,255,255,0.07))"
                              />
                              <text
                                x="992"
                                y={t.y - 4}
                                textAnchor="end"
                                className="chart-axis-label"
                              >
                                {chartScaleMode === 'value' ? formatLakhs(t.val) : `${t.val >= 0 ? '+' : ''}${t.val.toFixed(1)}%`}
                              </text>
                            </g>
                          ))}

                          {/* Benchmark Area & Polyline */}
                          <polygon
                            fill="url(#bmAreaGrad)"
                            points={morphedBmArea || mainChartData.bmArea}
                          />
                          <polyline
                            fill="none"
                            stroke="var(--accent-cyan)"
                            strokeWidth="2"
                            strokeDasharray="3 2"
                            opacity="0.85"
                            points={morphedBmPts || mainChartData.bmPts}
                          />

                          {/* Strategy Area & Polyline */}
                          <polygon
                            fill="url(#stratAreaGrad)"
                            points={morphedStratArea || mainChartData.stratArea}
                          />
                          <polyline
                            fill="none"
                            stroke="var(--accent-amber)"
                            strokeWidth="3"
                            points={morphedStratPts || mainChartData.stratPts}
                          />

                          {/* Direct End-of-Line Labels */}
                          {mainChartData.points.length > 0 && (() => {
                            const lastPt = mainChartData.points[mainChartData.points.length - 1];
                            const endX = mainChartData.getX(mainChartData.points.length - 1);
                            const yStrat = mainChartData.getY(chartScaleMode === 'value' ? lastPt.portfolioValue : lastPt.portfolioReturn);
                            const yBm = mainChartData.getY(chartScaleMode === 'value' ? lastPt.benchmarkValue : lastPt.benchmarkReturn);
                            const tooClose = Math.abs(yStrat - yBm) < 14;
                            const sY = tooClose ? (yStrat <= yBm ? yStrat - 7 : yStrat + 12) : yStrat - 6;
                            const bY = tooClose ? (yBm > yStrat ? yBm + 12 : yBm - 7) : yBm + 12;
                            return (
                              <g pointerEvents="none" className="mono">
                                <text x={endX - 6} y={sY} textAnchor="end" fontSize="11" fontWeight="700" fill="var(--accent-amber)">
                                  Strategy
                                </text>
                                <text x={endX - 6} y={bY} textAnchor="end" fontSize="10.5" fontWeight="700" fill="var(--accent-cyan)">
                                  Benchmark
                                </text>
                              </g>
                            );
                          })()}

                          {/* Hover Tracking Crosshair & Dots */}
                          {hoveredPointIdx !== null && (
                            <g>
                              <line
                                x1={curX}
                                y1="0"
                                x2={curX}
                                y2="270"
                                stroke="rgba(255,255,255,0.4)"
                                strokeDasharray="3 3"
                                strokeWidth="1.5"
                              />
                              {/* Benchmark Dot */}
                              <circle
                                cx={curX}
                                cy={curBmY}
                                r="4.5"
                                fill="var(--accent-cyan)"
                                stroke="#ffffff"
                                strokeWidth="2"
                              />
                              {/* Strategy Dot */}
                              <circle
                                cx={curX}
                                cy={curStratY}
                                r="5.5"
                                fill="var(--accent-amber)"
                                stroke="#ffffff"
                                strokeWidth="2"
                              />
                            </g>
                          )}
                        </svg>
                      </div>
                      </>
                    );
                  })()}

                  {/* X-Axis Timeline Checkpoints */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 4px 0', fontSize: '10.5px', color: 'var(--text-muted)' }}>
                    {mainChartData.xTicks.map((t, idx) => (
                      <span key={idx} className="mono">
                        {t.date}
                      </span>
                    ))}
                  </div>

                  {/* #32 Synchronized D3 Underwater Drawdown & Brushable Window */}
                  {showUnderwater && underwaterD3Data && (
                    <div className="underwater-chart-section">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <Activity size={13} color="var(--loss-red, #ff4d4f)" />
                          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                            Underwater Drawdown % &amp; Brushable Time Window
                          </span>
                          <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                            {brushWindow
                              ? `Window: ${allChartPoints[brushStartIdx]?.date} → ${allChartPoints[brushEndIdx]?.date}`
                              : 'Drag across chart to zoom equity window'}
                          </span>
                          {brushWindow && (
                            <button
                              type="button"
                              className="d3-reset-brush-btn mono"
                              onClick={() => {
                                setBrushWindow(null);
                                setHoveredPointIdx(null);
                              }}
                            >
                              Reset Window
                            </button>
                          )}
                        </div>
                        <span className="mono text-rose text-xs" style={{ fontWeight: 700 }}>
                          Max Historical Trough: {underwaterD3Data.minDd.toFixed(1)}%
                        </span>
                      </div>

                      <div className="underwater-chart-viewport underwater-brush-viewport">
                        <svg width="100%" height="100%" viewBox={`0 0 ${underwaterD3Data.W} ${underwaterD3Data.H}`} preserveAspectRatio="none">
                          <defs>
                            <linearGradient id="underwaterGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="var(--loss-red, #ff4d4f)" stopOpacity="0.12" />
                              <stop offset="100%" stopColor="var(--loss-red, #ff4d4f)" stopOpacity="0.48" />
                            </linearGradient>
                          </defs>

                          {/* 0% Peak Baseline & Mid Reference Line */}
                          <line x1="0" y1={underwaterD3Data.zeroY} x2={underwaterD3Data.W} y2={underwaterD3Data.zeroY} stroke="var(--border-subtle, rgba(255,255,255,0.15))" strokeWidth="1" />
                          <text x={underwaterD3Data.W - 8} y={underwaterD3Data.zeroY + 11} textAnchor="end" className="chart-axis-label">
                            0% Peak
                          </text>

                          <line x1="0" y1={underwaterD3Data.midY} x2={underwaterD3Data.W} y2={underwaterD3Data.midY} stroke="var(--border-subtle, rgba(255,255,255,0.08))" strokeDasharray="3 3" />
                          <text x={underwaterD3Data.W - 8} y={underwaterD3Data.midY - 3} textAnchor="end" className="chart-axis-label">
                            {underwaterD3Data.midTick.toFixed(1)}%
                          </text>

                          {/* D3 Area & Line */}
                          <path fill="url(#underwaterGrad)" d={underwaterD3Data.areaPath} />
                          <path
                            fill="none"
                            stroke="var(--loss-red, #ff4d4f)"
                            strokeWidth="1.8"
                            d={underwaterD3Data.linePath}
                          />

                          {/* Synchronized Hover Crosshair */}
                          {hoveredPointIdx !== null && (() => {
                            const fullIdx = Math.min(allChartPoints.length - 1, brushStartIdx + hoveredPointIdx);
                            const cx = underwaterD3Data.xScale(fullIdx);
                            const cy = underwaterD3Data.yScale(allChartPoints[fullIdx].drawdownPct);
                            return (
                              <g pointerEvents="none">
                                <line
                                  x1={cx}
                                  y1="0"
                                  x2={cx}
                                  y2={underwaterD3Data.H}
                                  stroke="var(--text-muted, rgba(255,255,255,0.4))"
                                  strokeDasharray="2 2"
                                />
                                <circle
                                  cx={cx}
                                  cy={cy}
                                  r="4"
                                  fill="var(--loss-red, #ff4d4f)"
                                  stroke="var(--bg-surface, #ffffff)"
                                  strokeWidth="1.5"
                                />
                              </g>
                            );
                          })()}

                          {/* D3 BrushX Layer */}
                          <g ref={underwaterBrushRef} className="underwater-d3-brush" />
                        </svg>
                      </div>
                    </div>
                  )}

                  {/* Post-Chart Compact Diagnostics & Quant Verdict */}
                  <ExcursionAndDrawdownPanel
                    trades={tradeLog}
                    drawdownEpisodes={metrics.drawdown_episodes || []}
                    metrics={metrics}
                  />

                  {(metrics.plain_language_summary || metrics.adjusted_sortino != null || linkedBrainNotes.length > 0) && (
                    <div className="bt-diagnostics-footer">
                      {metrics.plain_language_summary && (
                        <p className="bt-verdict-line">
                          <strong>Quant Verdict:</strong> {metrics.plain_language_summary}
                        </p>
                      )}
                      {(metrics.adjusted_sortino != null || metrics.gain_to_pain_ratio != null || metrics.information_ratio != null) && (
                        <div className="bt-ratios-inline mono" aria-label="Extended Quantitative Ratios">
                          <span data-tooltip="System Quality Number">SQN <strong>{metrics.sqn ?? 0}</strong></span>
                          <span data-tooltip="Downside-deviation Sortino adjusted by square root of 2">Adj. Sortino <strong>{Number(metrics.adjusted_sortino ?? 0).toFixed(2)}</strong></span>
                          <span data-tooltip="Positive period returns divided by negative losses">Gain/Pain <strong>{Number(metrics.gain_to_pain_ratio ?? 0).toFixed(2)}</strong></span>
                          <span data-tooltip="Active annualized return over benchmark tracking error">Info Ratio <strong>{Number(metrics.information_ratio ?? 0).toFixed(2)}</strong></span>
                          <span data-tooltip="Estimated probability of 25% equity drawdown">Risk of Ruin <strong>{Number(metrics.risk_of_ruin_pct ?? 0).toFixed(1)}%</strong></span>
                          <span data-tooltip="Longest winning vs losing trade streaks">Streaks <strong>{metrics.max_consecutive_wins ?? 0}W / {metrics.max_consecutive_losses ?? 0}L</strong></span>
                          <span data-tooltip="Maximum Adverse vs Favorable Excursion">MAE/MFE <strong>{metrics.avg_mae_pct ?? 0}% / +{metrics.avg_mfe_pct ?? 0}%</strong></span>
                          <span>Half-Kelly <strong>{metrics.kelly_pct}%</strong></span>
                        </div>
                      )}
                      {linkedBrainNotes.length > 0 && (
                        <div className="bt-brain-links-inline">
                          <span className="bt-substrip-lbl">Second Brain:</span>
                          {linkedBrainNotes.map((bn: any) => (
                            <span key={bn.id} className="odg-pill action" title={bn.thesis_markdown}>
                              {bn.title}
                            </span>
                          ))}
                          <button type="button" className="bt-btn-quiet" onClick={() => navigate('/lab/brain')}>
                            Open Brain
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 1B: Interactive Bar-by-Bar Strategy Replay Studio */}
              {activeTab === 'replay' && (
                <BacktestReplayPanel
                  symbol={symbol}
                  strategyType={strategyType}
                  equityCurve={equityCurve}
                  benchmarkCurve={benchmarkCurve}
                  trades={tradeLog}
                />
              )}

              {/* TAB 2: Monte Carlo Simulation (1,000 Iterations) */}
              {activeTab === 'monte_carlo' && (
                <div className="glass-card" style={{ padding: '24px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Shuffle size={18} color="var(--accent-cyan)" />
                        Monte Carlo Robustness Engine (1,000 Bootstrap Resamplings)
                      </h3>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        Randomizes trade execution order 1,000 times to uncover tail drawdowns and horizon loss probabilities
                      </span>
                    </div>
                    <span className="badge badge-info mono" style={{ fontSize: '11px' }}>
                      N = {monteCarlo.simulations_count || 1000} SIMULATIONS
                    </span>
                  </div>

                  {/* Monte Carlo Stats Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '24px' }}>
                    <div className="mc-stat-tile">
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Expected Max Drawdown</span>
                      <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-amber)', marginTop: '4px' }}>
                        {monteCarlo.expected_max_dd}%
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Median: {monteCarlo.median_max_dd}%</span>
                    </div>

                    <div className="mc-stat-tile">
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Worst 95% Confidence DD</span>
                      <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--loss-red)', marginTop: '4px' }}>
                        -{monteCarlo.worst_95pct_dd}%
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>5% tail risk scenario</span>
                    </div>

                    <div className="mc-stat-tile">
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>1-Year Loss Probability</span>
                      <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: (monteCarlo.prob_loss_1y || 0) < 20 ? 'var(--profit-green)' : 'var(--accent-amber)', marginTop: '4px' }}>
                        {monteCarlo.prob_loss_1y}%
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Risk of net negative year</span>
                    </div>

                    <div className="mc-stat-tile">
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>90% Confidence Return Range</span>
                      <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '6px' }}>
                        {monteCarlo.confidence_intervals?.p5_return}% to +{monteCarlo.confidence_intervals?.p95_return}%
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Median: +{monteCarlo.confidence_intervals?.median_return}%</span>
                    </div>
                  </div>

                  {/* Loss Probability across Holding Horizons Table */}
                  <div style={{ marginBottom: '24px' }}>
                    <h4 style={{ margin: '0 0 10px 0', fontSize: '14px', color: 'var(--text-primary)' }}>
                      Probability of Loss across Investment Horizons
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
                      {[
                        { label: '1 Month (4 Trades)', prob: monteCarlo.prob_loss_1m },
                        { label: '3 Months (12 Trades)', prob: monteCarlo.prob_loss_3m },
                        { label: '6 Months (24 Trades)', prob: monteCarlo.prob_loss_6m },
                        { label: '1 Full Year (Annual)', prob: monteCarlo.prob_loss_1y }
                      ].map((h, i) => (
                        <div key={i} className="mc-horizon-cell">
                          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '4px' }}>{h.label}</div>
                          <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: (h.prob || 0) < 25 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                            {h.prob}%
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 1,000-Path Monte Carlo Volumetric Fiber Ribbon */}
                  <div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '14px', color: 'var(--text-primary)' }}>
                      1,000-Path Volumetric Monte Carlo Fiber Plume &amp; Dispersion Horizon
                    </h4>
                    <MonteCarloFiberRibbon
                      data={monteCarlo}
                      initialCapital={result?.initial_capital || 1000000}
                    />
                  </div>
                </div>
              )}

              {/* TAB 3: Walk-Forward Validation (70/30 Split) */}
              {activeTab === 'walk_forward' && (
                <div className="glass-card" style={{ padding: '24px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <SplitSquareVertical size={18} color="var(--accent-amber)" />
                        Walk-Forward Out-of-Sample Validation (70/30 Split)
                      </h3>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        Trains parameters on first 70% of history and rigorously evaluates robustness on untouched 30% out-of-sample data
                      </span>
                    </div>

                    <span className={`badge ${walkForward.verdict === 'ROBUST' ? 'badge-success' : walkForward.verdict === 'MODERATE' ? 'badge-warning' : 'badge-danger'} mono`} style={{ fontSize: '12px', padding: '6px 12px' }}>
                      {walkForward.verdict}
                    </span>
                  </div>

                  {/* WFO Metric Cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                    <div className="wfo-metric-tile">
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Walk-Forward Efficiency (WFE)</span>
                      <div className="mono" style={{ fontSize: '24px', fontWeight: 800, color: (walkForward.wfe_ratio || 0) >= 60 ? 'var(--profit-green)' : 'var(--accent-amber)', marginTop: '6px' }}>
                        {walkForward.wfe_ratio}%
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Target threshold: &gt;55% for robust systems</span>
                    </div>

                    <div className="wfo-metric-tile">
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>In-Sample CAGR (Training 70%)</span>
                      <div className="mono" style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-cyan)', marginTop: '6px' }}>
                        {walkForward.train_cagr}%
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Period: {walkForward.train_period}</span>
                    </div>

                    <div className="wfo-metric-tile">
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Out-of-Sample CAGR (Test 30%)</span>
                      <div className="mono" style={{ fontSize: '24px', fontWeight: 800, color: (walkForward.test_cagr || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)', marginTop: '6px' }}>
                        {walkForward.test_cagr}%
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Period: {walkForward.test_period}</span>
                    </div>
                  </div>

                  {/* Verdict Explanation Box */}
                  <div style={{ padding: '16px 18px', background: `color-mix(in srgb, ${walkForward.verdict === 'ROBUST' ? 'var(--profit-green)' : walkForward.verdict === 'MODERATE' ? 'var(--accent-amber)' : 'var(--loss-red)'} 6%, transparent)`, border: `1px solid color-mix(in srgb, ${walkForward.verdict === 'ROBUST' ? 'var(--profit-green)' : walkForward.verdict === 'MODERATE' ? 'var(--accent-amber)' : 'var(--loss-red)'} 28%, transparent)`, borderRadius: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      {walkForward.verdict === 'ROBUST' ? (
                        <CheckCircle2 size={16} color="var(--profit-green)" />
                      ) : (
                        <AlertTriangle size={16} color="var(--accent-amber)" />
                      )}
                      <strong style={{ fontSize: '14px', color: 'var(--text-primary)' }}>
                        Robustness Diagnostic: {walkForward.verdict}
                      </strong>
                    </div>
                    <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {walkForward.description}
                    </p>
                  </div>

                  {/* Rolling Walk-Forward Folds & Deployment Gate */}
                  {walkForward.deployment_gate && (
                    <div style={{ padding: '12px 0', marginTop: '16px', borderTop: `1px solid ${walkForward.deployment_gate.approved ? 'rgba(0, 245, 160, 0.35)' : 'rgba(255, 171, 0, 0.35)'}`, borderBottom: '1px solid var(--border-subtle)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                        <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                          Institutional Deployment Gate ({walkForward.deployment_gate.look_ahead_guard})
                        </strong>
                        <span className={`badge ${walkForward.deployment_gate.approved ? 'badge-success' : 'badge-warning'} mono`} style={{ fontSize: '11px' }}>
                          {walkForward.deployment_gate.approved ? 'APPROVED FOR DEPLOYMENT' : 'HOLD / REVIEW'}
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {walkForward.deployment_gate.reason}
                      </div>
                    </div>
                  )}

                  {/* #33 D3 Walk-Forward IS vs OOS Grouped Bar Chart */}
                  <div className="d3-subchart-card" style={{ marginTop: '20px' }}>
                    <div className="d3-subchart-header">
                      <div>
                        <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                          In-Sample vs Out-of-Sample Fold Comparison
                        </strong>
                        <span style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                          Grouped bar comparison across walk-forward folds ({wfaChartData?.activeMode === 'sharpe' ? 'Sharpe Ratio' : 'CAGR %'})
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        {wfaChartData?.hasSharpe && (
                          <div className="growth-scale-btn-group">
                            <button
                              type="button"
                              className={`growth-scale-btn ${wfaMetricMode === 'cagr' ? 'active' : ''}`}
                              onClick={() => setWfaMetricMode('cagr')}
                            >
                              CAGR %
                            </button>
                            <button
                              type="button"
                              className={`growth-scale-btn ${wfaMetricMode === 'sharpe' ? 'active' : ''}`}
                              onClick={() => setWfaMetricMode('sharpe')}
                            >
                              Sharpe
                            </button>
                          </div>
                        )}
                        <div className="d3-legend-row mono">
                          <span className="d3-legend-item">
                            <i className="d3-legend-swatch" style={{ background: 'var(--accent-cyan)' }} />
                            In-Sample (Train)
                          </span>
                          <span className="d3-legend-item">
                            <i className="d3-legend-swatch" style={{ background: 'var(--profit-green)' }} />
                            Out-of-Sample (Test)
                          </span>
                        </div>
                      </div>
                    </div>

                    {!wfaChartData ? (
                      <EmptyState
                        compact
                        badge="NO WFA FOLDS"
                        title="No Walk-Forward Fold Data Yet"
                        description="Run a backtest with sufficient history to compare In-Sample vs Out-of-Sample fold performance."
                      />
                    ) : (
                      <div className="d3-chart-frame">
                        {hoveredWfaFold !== null && wfaChartData.items[hoveredWfaFold] && (() => {
                          const d = wfaChartData.items[hoveredWfaFold];
                          const unit = wfaChartData.activeMode === 'sharpe' ? '' : '%';
                          return (
                            <div className="d3-hover-hud mono">
                              <strong>{d.label}</strong>
                              <span style={{ color: 'var(--accent-cyan)' }}>
                                IS: {d.isVal >= 0 ? '+' : ''}{d.isVal.toFixed(2)}{unit}
                              </span>
                              <span style={{ color: d.oosVal >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                                OOS: {d.oosVal >= 0 ? '+' : ''}{d.oosVal.toFixed(2)}{unit}
                              </span>
                              <span style={{ color: 'var(--text-secondary)' }}>WFE: {d.wfe.toFixed(1)}%</span>
                              <span style={{ color: 'var(--text-muted)' }}>OOS Trades: {d.oosTrades}</span>
                            </div>
                          );
                        })()}

                        <svg
                          viewBox={`0 0 ${wfaChartData.W} ${wfaChartData.H}`}
                          className="d3-responsive-svg"
                          role="img"
                          aria-label="Walk-Forward In-Sample vs Out-of-Sample Grouped Bar Chart"
                        >
                          {/* Horizontal Gridlines & Y-Axis Ticks */}
                          {wfaChartData.yTicks.map((t, i) => (
                            <g key={i}>
                              <line
                                x1={wfaChartData.PAD.l}
                                y1={wfaChartData.yScale(t)}
                                x2={wfaChartData.W - wfaChartData.PAD.r}
                                y2={wfaChartData.yScale(t)}
                                stroke="var(--border-subtle, rgba(255,255,255,0.08))"
                                strokeDasharray={t === 0 ? undefined : '3 3'}
                                strokeWidth={t === 0 ? 1.2 : 1}
                              />
                              <text
                                x={wfaChartData.PAD.l - 8}
                                y={wfaChartData.yScale(t) + 3}
                                textAnchor="end"
                                className="chart-axis-label"
                              >
                                {wfaChartData.activeMode === 'sharpe' ? t.toFixed(1) : `${t.toFixed(0)}%`}
                              </text>
                            </g>
                          ))}

                          {/* Grouped Bars */}
                          {wfaChartData.items.map((d) => {
                            const gx = wfaChartData.x0(d.label) ?? 0;
                            const isX = gx + (wfaChartData.x1('is') ?? 0);
                            const oosX = gx + (wfaChartData.x1('oos') ?? 0);
                            const barW = wfaChartData.x1.bandwidth();

                            const isYTop = d.isVal >= 0 ? wfaChartData.yScale(d.isVal) : wfaChartData.zeroY;
                            const isH = Math.max(2, Math.abs(wfaChartData.yScale(d.isVal) - wfaChartData.zeroY));

                            const oosYTop = d.oosVal >= 0 ? wfaChartData.yScale(d.oosVal) : wfaChartData.zeroY;
                            const oosH = Math.max(2, Math.abs(wfaChartData.yScale(d.oosVal) - wfaChartData.zeroY));
                            const unit = wfaChartData.activeMode === 'sharpe' ? '' : '%';

                            return (
                              <g
                                key={d.label}
                                onMouseEnter={() => setHoveredWfaFold(d.idx)}
                                onMouseLeave={() => setHoveredWfaFold(null)}
                                style={{ cursor: 'pointer' }}
                              >
                                <rect
                                  x={gx - 4}
                                  y={wfaChartData.PAD.t}
                                  width={wfaChartData.x0.bandwidth() + 8}
                                  height={wfaChartData.H - wfaChartData.PAD.t - wfaChartData.PAD.b}
                                  fill={hoveredWfaFold === d.idx ? 'var(--border-subtle, rgba(255,255,255,0.04))' : 'transparent'}
                                  rx={4}
                                />
                                {/* In-Sample Bar */}
                                <rect
                                  x={isX}
                                  y={isYTop}
                                  width={barW}
                                  height={isH}
                                  rx={3}
                                  fill="var(--accent-cyan)"
                                  opacity={hoveredWfaFold === null || hoveredWfaFold === d.idx ? 0.9 : 0.45}
                                />
                                <text
                                  x={isX + barW / 2}
                                  y={d.isVal >= 0 ? isYTop - 5 : isYTop + isH + 11}
                                  textAnchor="middle"
                                  className="chart-axis-label"
                                  style={{ fill: 'var(--accent-cyan)', fontSize: '9.5px' }}
                                >
                                  {d.isVal.toFixed(1)}{unit}
                                </text>

                                {/* Out-of-Sample Bar */}
                                <rect
                                  x={oosX}
                                  y={oosYTop}
                                  width={barW}
                                  height={oosH}
                                  rx={3}
                                  fill={d.oosVal >= 0 ? 'var(--profit-green)' : 'var(--loss-red)'}
                                  opacity={hoveredWfaFold === null || hoveredWfaFold === d.idx ? 0.92 : 0.45}
                                />
                                <text
                                  x={oosX + barW / 2}
                                  y={d.oosVal >= 0 ? oosYTop - 5 : oosYTop + oosH + 11}
                                  textAnchor="middle"
                                  className="chart-axis-label"
                                  style={{ fill: d.oosVal >= 0 ? 'var(--profit-green)' : 'var(--loss-red)', fontSize: '9.5px' }}
                                >
                                  {d.oosVal.toFixed(1)}{unit}
                                </text>

                                {/* Fold X-Axis Label */}
                                <text
                                  x={gx + wfaChartData.x0.bandwidth() / 2}
                                  y={wfaChartData.H - 12}
                                  textAnchor="middle"
                                  className="chart-axis-label"
                                  style={{ fill: 'var(--text-secondary)', fontWeight: 600 }}
                                >
                                  {d.label}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      </div>
                    )}
                  </div>

                  {Array.isArray(walkForward.rolling_folds) && walkForward.rolling_folds.length > 0 && (
                    <div style={{ overflowX: 'auto', marginTop: '16px' }}>
                      <table className="standard-table" style={{ fontSize: '12px' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                            <th style={{ padding: '8px' }}>Fold</th>
                            <th style={{ padding: '8px' }}>Train Window</th>
                            <th style={{ padding: '8px' }}>Test Window</th>
                            <th style={{ padding: '8px', textAlign: 'right' }}>Train CAGR</th>
                            <th style={{ padding: '8px', textAlign: 'right' }}>Test CAGR</th>
                            <th style={{ padding: '8px', textAlign: 'right' }}>WFE %</th>
                            <th style={{ padding: '8px', textAlign: 'right' }}>OOS Trades</th>
                          </tr>
                        </thead>
                        <tbody>
                          {walkForward.rolling_folds.map((f: any) => (
                            <tr key={f.fold} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                              <td className="mono" style={{ padding: '8px', fontWeight: 700, color: 'var(--accent-cyan)' }}>{f.fold}</td>
                              <td className="mono" style={{ padding: '8px', color: 'var(--text-secondary)' }}>{f.train_window}</td>
                              <td className="mono" style={{ padding: '8px', color: 'var(--text-secondary)' }}>{f.test_window}</td>
                              <td className="mono" style={{ padding: '8px', textAlign: 'right' }}>{f.train_cagr}%</td>
                              <td className="mono" style={{ padding: '8px', textAlign: 'right', color: f.test_cagr >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>{f.test_cagr}%</td>
                              <td className="mono" style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>{f.wfe_ratio}%</td>
                              <td className="mono" style={{ padding: '8px', textAlign: 'right' }}>{f.test_trades}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Market-Lab Pre-Session Regime, Adaptive Monthly Rotation & Live Swing Radar */}
                  <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '14.5px', color: 'var(--text-primary)' }}>
                          Market-Lab Adaptive Rotation &amp; Live Swing Radar (5Y Backfill)
                        </h4>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          Lagged pre-session NSE regime, monthly rolling walk-forward rotation, and VCP / Pullback live setups
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {swingRadarData?.backfill && (
                          <span
                            className="mono"
                            style={{
                              fontSize: '11px',
                              padding: '4px 9px',
                              borderRadius: '999px',
                              background: 'var(--bg-surface)',
                              border: `1px solid ${swingRadarData.backfill.sync_in_progress ? 'var(--accent-amber)' : 'var(--border-color)'}`,
                              color: swingRadarData.backfill.sync_in_progress ? 'var(--accent-amber)' : 'var(--text-secondary)',
                            }}
                            title="Local 5Y Market-Lab OHLCV store progress"
                          >
                            {swingRadarData.backfill.sync_in_progress ? 'backfill ↓ ' : 'daily store '}
                            <strong>{swingRadarData.backfill.daily_symbols} / {swingRadarData.backfill.target_symbols || 515}</strong>
                          </span>
                        )}
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={marketLabLoading}
                          onClick={() => {
                            setMarketLabLoading(true);
                            Promise.all([fetchMarketLabSwingRadar(), fetchAdaptiveRotationReport()])
                              .then(([radar, rot]) => {
                                if (radar) setSwingRadarData(radar);
                                if (rot) setAdaptiveRotData(rot);
                              })
                              .catch(() => {})
                              .finally(() => setMarketLabLoading(false));
                          }}
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                        >
                          {marketLabLoading ? 'Refreshing...' : 'Refresh Radar'}
                        </button>
                      </div>
                    </div>

                    {swingRadarData?.regime?.status === 'success' && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                        <div className="wfo-metric-tile">
                          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Pre-Session Posture</span>
                          <div className="mono" style={{ fontSize: '14px', fontWeight: 700, color: 'var(--accent-cyan)', marginTop: '4px' }}>
                            {String(swingRadarData.regime.posture || '').replace(/_/g, ' ')}
                          </div>
                          <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{swingRadarData.regime.trend} · As of {swingRadarData.regime.as_of}</span>
                        </div>
                        <div className="wfo-metric-tile">
                          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Efficiency Ratio (10D) &amp; VIX</span>
                          <div className="mono" style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
                            ER {swingRadarData.regime.efficiency_ratio_10d} {swingRadarData.regime.india_vix != null ? `· VIX ${swingRadarData.regime.india_vix}` : ''}
                          </div>
                          <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{swingRadarData.regime.guidance}</span>
                        </div>
                        {adaptiveRotData?.status === 'success' && (
                          <div className="wfo-metric-tile">
                            <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Monthly Adaptive Leader</span>
                            <div style={{ fontSize: '14.5px', fontWeight: 700, color: 'var(--profit-green)', marginTop: '4px', lineHeight: 1.25 }}>
                              {adaptiveRotData.current_recommended_strategy_name || formatStrategyLabel(adaptiveRotData.current_recommended_strategy)}
                            </div>
                            <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                              OOS {adaptiveRotData.adaptive_total_return_pct}% vs Nifty {adaptiveRotData.benchmark_total_return_pct}%
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {Array.isArray(swingRadarData?.setups) && swingRadarData.setups.length > 0 ? (
                      <div style={{ overflowX: 'auto' }}>
                        <table className="standard-table" style={{ fontSize: '12px' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                              <th style={{ padding: '8px' }}>Symbol</th>
                              <th style={{ padding: '8px' }}>Stage</th>
                              <th style={{ padding: '8px' }}>Pattern</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>LTP</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>Trigger / Vol</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>RS 63D</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>Stop / Target (R)</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>Score</th>
                              <th style={{ padding: '8px', textAlign: 'center' }}>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {swingRadarData.setups.slice(0, 12).map((row: any) => (
                              <tr key={row.symbol} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                                <td className="mono" style={{ padding: '8px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                  {row.symbol} <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 400 }}>{row.sector}</span>
                                </td>
                                <td style={{ padding: '8px' }}>
                                  <span className={`badge ${row.state === 'SIGNAL' ? 'badge-success' : row.state === 'OPEN' ? 'badge-warning' : 'badge-info'} mono`} style={{ fontSize: '10px' }}>
                                    {row.waiting_for_trigger ? 'WAITING TRIGGER' : row.state}
                                  </span>
                                </td>
                                <td style={{ padding: '8px', color: 'var(--text-secondary)' }}>{row.pattern}</td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right' }}>₹{row.ltp}</td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right' }}>
                                  ₹{row.trigger_price ?? row.pivot_level} ({row.away_from_trigger_pct != null ? `${row.away_from_trigger_pct > 0 ? '+' : ''}${row.away_from_trigger_pct}%` : `${row.dist_to_pivot_pct > 0 ? '+' : ''}${row.dist_to_pivot_pct}%`}) · {row.vol_ratio ?? '—'}x
                                </td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right', color: row.rs63_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>{row.rs63_pct > 0 ? '+' : ''}{row.rs63_pct}%</td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right', color: 'var(--text-muted)' }}>
                                  ₹{row.stop_loss} / ₹{row.target}{row.rr_ratio ? ` (${row.rr_ratio}R)` : ''}
                                </td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right', fontWeight: 700, color: 'var(--profit-green)' }}>{row.score}</td>
                                <td style={{ padding: '8px', textAlign: 'center' }}>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ padding: '3px 8px', fontSize: '11px' }}
                                    onClick={() => {
                                      setSymbol(row.symbol);
                                      handleStrategyChange(row.pattern?.includes('Pullback') ? 'pullback_20ema' : 'vcp_break');
                                      setActiveTab('overview');
                                    }}
                                  >
                                    Load
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '10px 0' }}>
                        {swingRadarData?.message || adaptiveRotData?.message || 'Market-Lab backfill data not populated yet or loading live daily bars.'}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3B: 2D Parameter Optimizer & Heatmap */}
              {activeTab === 'optimize' && (
                <div className="glass-card" style={{ padding: '24px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <h3 style={{ margin: '0 0 4px 0', fontSize: '15px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Target size={16} color="var(--accent-cyan)" /> 2D Parameter Grid Optimizer ({symbol} · {formatStrategyLabel(strategyType)})
                      </h3>
                      <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
                        Evaluates parameter combinations with Deflated Sharpe Ratio (DSR) overfitting penalty against NIFTY 50.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <select
                        value={isSplitPct}
                        onChange={(e) => setIsSplitPct(Number(e.target.value))}
                        className="config-select mono"
                        style={{ fontSize: '11.5px', padding: '5px 10px', width: 'auto' }}
                        title="In-Sample / Out-of-Sample validation split"
                      >
                        <option value={60}>IS/OOS Split: 60 / 40</option>
                        <option value={70}>IS/OOS Split: 70 / 30</option>
                        <option value={80}>IS/OOS Split: 80 / 20</option>
                        <option value={100}>100% Full Sample</option>
                      </select>
                      <button
                        type="button"
                        className={`btn-secondary ${heatmapMetric === 'sharpe_ratio' ? 'active' : ''}`}
                        style={{ fontSize: '11.5px', padding: '6px 10px', borderColor: heatmapMetric === 'sharpe_ratio' ? 'var(--accent-cyan)' : undefined }}
                        onClick={() => setHeatmapMetric('sharpe_ratio')}
                      >
                        Sharpe Heatmap
                      </button>
                      <button
                        type="button"
                        className={`btn-secondary ${heatmapMetric === 'total_return_pct' ? 'active' : ''}`}
                        style={{ fontSize: '11.5px', padding: '6px 10px', borderColor: heatmapMetric === 'total_return_pct' ? 'var(--accent-cyan)' : undefined }}
                        onClick={() => setHeatmapMetric('total_return_pct')}
                      >
                        Return % Heatmap
                      </button>
                      <button type="button" className="btn-primary" onClick={handleRunOptimization} disabled={optimizingLoading} style={{ fontSize: '12px', padding: '7px 14px' }}>
                        {optimizingLoading ? 'Optimizing Grid...' : 'Re-run Grid Sweep'}
                      </button>
                    </div>
                  </div>

                  {optimizingLoading && <LoadingState title="Sweeping parameter grid & validating Out-of-Sample stability..." />}

                  {/* Acceptance Criteria Gate Locks */}
                  <div className="bt-acceptance-gates-bar">
                    <span className="mono bt-gates-title">ACCEPTANCE GATES</span>
                    <label className="bt-gate-input">
                      <span>Max DD %</span>
                      <input type="number" min={1} max={100} value={acceptanceGates.max_dd_pct} onChange={(e) => setAcceptanceGates((p) => ({ ...p, max_dd_pct: Number(e.target.value) || 25 }))} />
                    </label>
                    <label className="bt-gate-input">
                      <span>Min PF</span>
                      <input type="number" min={0.5} max={10} step={0.1} value={acceptanceGates.min_profit_factor} onChange={(e) => setAcceptanceGates((p) => ({ ...p, min_profit_factor: Number(e.target.value) || 1.2 }))} />
                    </label>
                    <label className="bt-gate-input">
                      <span>Min Trades</span>
                      <input type="number" min={1} max={500} value={acceptanceGates.min_trades} onChange={(e) => setAcceptanceGates((p) => ({ ...p, min_trades: Number(e.target.value) || 10 }))} />
                    </label>
                    <label className="bt-gate-check">
                      <input type="checkbox" checked={acceptanceGates.require_oos_pass} onChange={(e) => setAcceptanceGates((p) => ({ ...p, require_oos_pass: e.target.checked }))} />
                      <span>Require OOS Pass</span>
                    </label>
                  </div>

                  {!optimizingLoading && optimizeData && (
                    <>
                      {/* Worker Farm Variant Pass/Fail Matrix */}
                      {Array.isArray(optimizeData.grid) && optimizeData.grid.length > 0 && (
                        <div className="bt-worker-farm-strip">
                          <div className="bt-wf-head">
                            <span className="mono">
                              WORKER FARM MATRIX · {optimizeData.grid.filter((c: any) => c.gate_pass).length}/{optimizeData.grid.length} SURVIVED GATES
                            </span>
                            <span className="mono" style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                              Click any passing tile to load into Backtest &amp; Gauntlet
                            </span>
                          </div>
                          <div className="bt-wf-grid">
                            {optimizeData.grid.map((cell: any, idx: number) => (
                              <button
                                key={idx}
                                type="button"
                                className={`bt-wf-tile ${cell.gate_pass ? 'pass' : 'fail'}`}
                                onClick={() => handleApplyOptimalParams(cell.params)}
                                data-tooltip={`${optimizeData.param_x_name}=${cell.x}, ${optimizeData.param_y_name}=${cell.y} | SR ${cell.sharpe_ratio} | DD ${cell.max_drawdown_pct}% | ${cell.gate_pass ? '-> GAUNTLET' : (cell.gate_fail_reasons || []).join(', ')}`}
                              >
                                <span className="mono">{cell.x}/{cell.y}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '18px' }}>
                        <div style={{ padding: '10px 4px', borderBottom: '1px solid var(--border-subtle)' }}>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Trials &amp; Split</div>
                          <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                            {optimizeData.total_trials} · {optimizeData.oos_enabled ? `OOS ${optimizeData.oos_start_date || ''}` : 'Full'}
                          </div>
                        </div>
                        <div style={{ padding: '10px 4px', borderBottom: '1px solid var(--border-subtle)' }}>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Top IS Sharpe / OOS Sharpe</div>
                          <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: 'var(--profit-green)' }}>
                            {optimizeData.top_by_sharpe?.[0]?.sharpe_ratio ?? '-'} / {optimizeData.top_by_sharpe?.[0]?.oos_sharpe ?? '-'}
                          </div>
                        </div>
                        <div style={{ padding: '10px 4px', borderBottom: '1px solid var(--border-subtle)' }}>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Overfit Guard Verdict</div>
                          <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: optimizeData.top_by_sharpe?.[0]?.overfit_verdict === 'ROBUST' ? 'var(--profit-green)' : optimizeData.top_by_sharpe?.[0]?.overfit_verdict === 'MODERATE_DECAY' ? 'var(--accent-amber)' : 'var(--loss-red)' }}>
                            {optimizeData.top_by_sharpe?.[0]?.overfit_verdict ?? 'FULL_SAMPLE'}
                          </div>
                        </div>
                        <div style={{ padding: '10px 4px', borderBottom: '1px solid var(--border-subtle)' }}>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>NIFTY 50 Benchmark</div>
                          <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-amber)' }}>
                            {optimizeData.benchmark?.total_return_pct >= 0 ? '+' : ''}{optimizeData.benchmark?.total_return_pct ?? 0}% (SR {optimizeData.benchmark?.sharpe_ratio ?? 0})
                          </div>
                        </div>
                      </div>

                      {/* 2D Matrix Heatmap */}
                      <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
                        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '4px', fontSize: '12px' }}>
                          <thead>
                            <tr>
                              <th className="mono" style={{ textAlign: 'left', padding: '6px 8px', color: 'var(--text-muted)', fontSize: '11px' }}>
                                {optimizeData.param_x_name} \ {optimizeData.param_y_name}
                              </th>
                              {(optimizeData.y_values || []).map((yv: any) => (
                                <th key={yv} className="mono" style={{ textAlign: 'center', padding: '6px 8px', color: 'var(--text-secondary)' }}>{yv}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {(optimizeData.x_values || []).map((xv: any) => (
                              <tr key={xv}>
                                <td className="mono" style={{ fontWeight: 700, padding: '8px', color: 'var(--text-secondary)' }}>{xv}</td>
                                {(optimizeData.y_values || []).map((yv: any) => {
                                  const cell = (optimizeData.grid || []).find((c: any) => c.x === xv && c.y === yv);
                                  if (!cell) {
                                    return <td key={yv} style={{ textAlign: 'center', padding: '10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px', color: 'var(--text-muted)' }}>-</td>;
                                  }
                                  const val = Number(cell[heatmapMetric] || 0);
                                  const isGood = heatmapMetric === 'sharpe_ratio' ? val >= 1.0 : val >= (optimizeData.benchmark?.total_return_pct || 0);
                                  const bg = val <= 0
                                    ? 'rgba(255, 42, 109, 0.16)'
                                    : isGood
                                      ? 'rgba(0, 245, 160, 0.20)'
                                      : 'rgba(255, 171, 0, 0.14)';
                                  return (
                                    <td
                                      key={yv}
                                      title={`Return: ${cell.total_return_pct}% | Sharpe: ${cell.sharpe_ratio} | DSR: ${cell.dsr} | MaxDD: -${cell.max_drawdown_pct}% | Trades: ${cell.total_trades}`}
                                      onClick={() => handleApplyOptimalParams(cell.params)}
                                      style={{
                                        textAlign: 'center',
                                        padding: '10px 8px',
                                        background: bg,
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        fontFamily: 'var(--font-mono)',
                                        fontWeight: 700,
                                        color: val <= 0 ? 'var(--loss-red)' : isGood ? 'var(--profit-green)' : 'var(--accent-amber)',
                                      }}
                                    >
                                      {heatmapMetric === 'total_return_pct' ? `${val >= 0 ? '+' : ''}${val}%` : val.toFixed(2)}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Top 10 Parameter Combinations */}
                      <div style={{ overflowX: 'auto' }}>
                        <table className="standard-table" style={{ fontSize: '12px' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                              <th style={{ padding: '8px' }}>#</th>
                              <th style={{ padding: '8px' }}>Parameters</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>IS Ret %</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>IS Sharpe</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>OOS Ret %</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>OOS Sharpe</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>Plateau SR</th>
                              <th style={{ padding: '8px', textAlign: 'center' }}>Verdict</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>Max DD</th>
                              <th style={{ padding: '8px', textAlign: 'right' }}>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(optimizeData.top_by_sharpe || []).map((row: any, idx: number) => (
                              <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                                <td className="mono" style={{ padding: '8px' }}>{idx + 1}</td>
                                <td className="mono" style={{ padding: '8px', color: 'var(--accent-cyan)' }}>{JSON.stringify(row.params)}</td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right', color: row.total_return_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                                  {row.total_return_pct >= 0 ? '+' : ''}{row.total_return_pct}%
                                </td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>{row.sharpe_ratio}</td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right', color: (row.oos_return_pct ?? 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                                  {row.oos_return_pct != null ? `${row.oos_return_pct >= 0 ? '+' : ''}${row.oos_return_pct}%` : '—'}
                                </td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>
                                  {row.oos_sharpe != null ? row.oos_sharpe : '—'}
                                </td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right', color: 'var(--text-secondary)' }}>
                                  {row.stability_sharpe ?? '-'}
                                </td>
                                <td style={{ padding: '8px', textAlign: 'center' }}>
                                  <span className={`verdict-pill ${row.overfit_verdict === 'ROBUST' ? 'verdict-robust' : row.overfit_verdict === 'MODERATE_DECAY' ? 'verdict-warn' : 'verdict-risk'}`}>
                                    {row.overfit_verdict || 'FULL'}
                                  </span>
                                </td>
                                <td className="mono" style={{ padding: '8px', textAlign: 'right', color: 'var(--loss-red)' }}>-{row.max_drawdown_pct}%</td>
                                <td style={{ padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                  <div style={{ display: 'inline-flex', gap: '6px' }}>
                                    <button type="button" className="btn-secondary" style={{ fontSize: '11px', padding: '4px 9px' }} onClick={() => handleApplyOptimalParams(row.params)}>
                                      Apply &amp; Run
                                    </button>
                                    <button type="button" className="btn-primary" style={{ fontSize: '11px', padding: '4px 9px' }} onClick={() => handleSendToLiveAlgo(row.params)} title="Send optimized parameters directly to Live Algo Engine">
                                      Send to Algo
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 4: Multi-Strategy Compare Leaderboard & Universe Pattern Engine */}
              {activeTab === 'compare' && (
                <div className="glass-card" style={{ padding: '24px' }}>
                  {/* Header & Sub-Navigation */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '18px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Layers size={20} color="var(--accent-cyan)" />
                        Multi-Strategy Comparative Leaderboard &amp; Pattern Engine
                      </h3>
                      <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                        Evaluates all 13 institutional strategies across the broad market to discover where and which strategy works best.
                      </span>
                    </div>

                    <div className="universe-subnav">
                      <button
                        type="button"
                        className={`universe-subnav-btn ${compareSubTab === 'universe' ? 'active' : ''}`}
                        onClick={() => setCompareSubTab('universe')}
                      >
                        <Globe size={14} color="var(--accent-cyan)" /> Cross-Universe Pattern Engine
                      </button>
                      <button
                        type="button"
                        className={`universe-subnav-btn ${compareSubTab === 'single' ? 'active' : ''}`}
                        onClick={() => {
                          setCompareSubTab('single');
                          if (!directionCompareData) {
                            setDirCompareLoading(true);
                            compareDirections({ symbol, strategy_type: strategyType, from_date: fromDate || undefined, to_date: toDate || undefined, initial_capital: capital, segment })
                              .then(setDirectionCompareData)
                              .catch(() => {})
                              .finally(() => setDirCompareLoading(false));
                          }
                        }}
                      >
                        <Target size={14} color="var(--accent-amber)" /> Single-Asset ({symbol})
                      </button>
                    </div>
                  </div>

                  {/* Long-Only vs Short-Only vs Long+Short Matrix */}
                  {compareSubTab === 'single' && (
                    <div style={{ padding: '14px 0', marginBottom: '18px', borderTop: '1px solid var(--border-subtle)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                        <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                          Direction Matrix: Long Only vs Short Only vs Both ({symbol} · {formatStrategyLabel(strategyType)})
                        </strong>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ fontSize: '11px', padding: '5px 10px' }}
                          disabled={dirCompareLoading}
                          onClick={() => {
                            setDirCompareLoading(true);
                            compareDirections({ symbol, strategy_type: strategyType, from_date: fromDate || undefined, to_date: toDate || undefined, initial_capital: capital, segment })
                              .then(setDirectionCompareData)
                              .catch(() => {})
                              .finally(() => setDirCompareLoading(false));
                          }}
                        >
                          {dirCompareLoading ? 'Comparing...' : 'Refresh Long/Short Matrix'}
                        </button>
                      </div>
                      {directionCompareData?.directions && (
                        <div style={{ overflowX: 'auto' }}>
                          <table className="standard-table" style={{ fontSize: '12px' }}>
                            <thead>
                              <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                                <th style={{ padding: '7px' }}>Direction</th>
                                <th style={{ padding: '7px', textAlign: 'right' }}>Return %</th>
                                <th style={{ padding: '7px', textAlign: 'right' }}>CAGR</th>
                                <th style={{ padding: '7px', textAlign: 'right' }}>Sharpe</th>
                                <th style={{ padding: '7px', textAlign: 'right' }}>Sortino</th>
                                <th style={{ padding: '7px', textAlign: 'right' }}>Max DD</th>
                                <th style={{ padding: '7px', textAlign: 'right' }}>Win Rate</th>
                                <th style={{ padding: '7px', textAlign: 'right' }}>Trades</th>
                              </tr>
                            </thead>
                            <tbody>
                              {directionCompareData.directions.map((d: any) => (
                                <tr key={d.direction} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                                  <td style={{ padding: '7px', fontWeight: 700, color: 'var(--accent-cyan)' }}>{d.label}</td>
                                  <td className="mono" style={{ padding: '7px', textAlign: 'right', color: d.total_return_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                                    {d.total_return_pct >= 0 ? '+' : ''}{d.total_return_pct}%
                                  </td>
                                  <td className="mono" style={{ padding: '7px', textAlign: 'right' }}>{d.cagr}%</td>
                                  <td className="mono" style={{ padding: '7px', textAlign: 'right' }}>{d.sharpe_ratio}</td>
                                  <td className="mono" style={{ padding: '7px', textAlign: 'right' }}>{d.sortino_ratio}</td>
                                  <td className="mono" style={{ padding: '7px', textAlign: 'right', color: 'var(--loss-red)' }}>-{d.max_drawdown_pct}%</td>
                                  <td className="mono" style={{ padding: '7px', textAlign: 'right' }}>{d.win_rate}%</td>
                                  <td className="mono" style={{ padding: '7px', textAlign: 'right' }}>{d.total_trades}</td>
                                </tr>
                              ))}
                              {directionCompareData.benchmark && (
                                <tr style={{ background: 'rgba(255, 171, 0, 0.06)' }}>
                                  <td style={{ padding: '7px', fontWeight: 700, color: 'var(--accent-amber)' }}>NIFTY 50 Benchmark</td>
                                  <td className="mono" style={{ padding: '7px', textAlign: 'right', color: 'var(--accent-amber)' }}>
                                    {directionCompareData.benchmark.total_return_pct >= 0 ? '+' : ''}{directionCompareData.benchmark.total_return_pct}%
                                  </td>
                                  <td className="mono" colSpan={6} style={{ padding: '7px', textAlign: 'right', color: 'var(--text-muted)' }}>Buy &amp; Hold Benchmark</td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* MODE 1: CROSS-UNIVERSE AUTOMATED PATTERN ENGINE */}
                  {compareSubTab === 'universe' && (
                    <div>
                      {/* Background Job Telemetry HUD */}
                      <div className="universe-hud-bar">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span
                              style={{
                                width: '8px',
                                height: '8px',
                                borderRadius: '50%',
                                background: universeStatus?.status === 'running' ? 'var(--accent-cyan)' : 'var(--profit-green)',
                                boxShadow: `0 0 10px ${universeStatus?.status === 'running' ? 'var(--accent-cyan)' : 'var(--profit-green)'}`,
                                animation: universeStatus?.status === 'running' ? 'pulse 1s infinite' : 'none'
                              }}
                            />
                            <span className="mono bold" style={{ fontSize: '12px', textTransform: 'uppercase', color: 'var(--text-primary)' }}>
                              {universeStatus?.status === 'running' ? 'Background Universe Scan Running...' : 'Universe Alpha Engine Active'}
                            </span>
                          </div>

                          {universeResults && (
                            <span className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                              {universeResults.total_instruments} Assets · {universeResults.total_strategies} Expert Strategies · {universeResults.total_simulations} Simulations
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {universeStatus?.status === 'running' ? (
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={handleCancelUniverseScan}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 12px', borderColor: 'var(--loss-red)' }}
                            >
                              <XCircle size={14} color="var(--loss-red)" /> Cancel Job
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={handleStartUniverseScan}
                              disabled={universeLoading}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 14px' }}
                            >
                              <RefreshCw size={13} className={universeLoading ? 'spin' : ''} />
                              {universeLoading ? 'Launching...' : 'Run Automated Universe Scan'}
                            </button>
                          )}
                        </div>

                        {universeStatus?.status === 'running' && (
                          <div className="universe-progress-container">
                            <div className="universe-progress-track">
                              <div className="universe-progress-fill" style={{ width: `${universeStatus.progress_pct}%` }} />
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', fontSize: '11px', color: 'var(--text-muted)' }} className="mono">
                              <span>Testing: <strong style={{ color: 'var(--accent-cyan)' }}>{universeStatus.current_symbol}</strong> // {universeStatus.current_strategy}</span>
                              <span>{universeStatus.progress_pct}% ({universeStatus.completed_tests}/{universeStatus.total_tests})</span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 4 Mined Pattern Bento Cards */}
                      {universeResults && (
                        <>
                          <div className="universe-pattern-grid">
                            {/* Pattern Card 1: Overall Consensus Champion */}
                            <div className="universe-pattern-card">
                              <div>
                                <div className="universe-pattern-header">
                                  <Flame size={14} color="var(--accent-cyan)" />
                                  <span>MARKET CONSENSUS CHAMPION</span>
                                </div>
                                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                                  {universeResults.overall_top_strategy?.strategy_name}
                                </div>
                                <span className="badge badge-success mono" style={{ fontSize: '10px' }}>
                                  {universeResults.overall_top_strategy?.category}
                                </span>
                              </div>
                              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }} className="mono">
                                <div>
                                  <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>MEDIAN CALMAR</div>
                                  <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--profit-green)' }}>
                                    {universeResults.overall_top_strategy?.median_calmar}
                                  </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>ROBUSTNESS</div>
                                  <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                                    {universeResults.overall_top_strategy?.robustness_score}%
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Pattern Card 2: Regime Edge */}
                            <div className="universe-pattern-card">
                              <div>
                                <div className="universe-pattern-header">
                                  <Compass size={14} color="var(--accent-amber)" />
                                  <span>REGIME DIVERGENCE EDGE</span>
                                </div>
                                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.4, marginBottom: '8px' }}>
                                  Mean Reversion delivers higher win rates on defensive bluechips; Trend Following captures multi-year compounding.
                                </div>
                              </div>
                              <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '4px' }} className="mono">
                                {universeResults.regime_aggregates?.map((reg: any, rIdx: number) => (
                                  <div key={rIdx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px' }}>
                                    <span style={{ color: 'var(--text-muted)' }}>{reg.category}</span>
                                    <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{reg.mean_win_rate}% WR · {reg.mean_cagr}% CAGR</span>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Pattern Card 3: Mean Reversion Sweet Spot */}
                            {(() => {
                              const mrChamp = universeResults.instrument_champions?.find((c: any) => c.category === 'Mean Reversion');
                              return (
                                <div className="universe-pattern-card">
                                  <div>
                                    <div className="universe-pattern-header">
                                      <Target size={14} color="var(--profit-green)" />
                                      <span>MEAN REVERSION SWEET SPOT</span>
                                    </div>
                                    <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--profit-green)', marginBottom: '4px' }}>
                                      {mrChamp ? mrChamp.symbol : 'ICICIBANK'}
                                    </div>
                                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                      {mrChamp ? mrChamp.best_strategy_name : 'Larry Connors RSI(2)'}
                                    </div>
                                  </div>
                                  <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }} className="mono">
                                    <div>
                                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>WIN RATE</div>
                                      <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--profit-green)' }}>
                                        {mrChamp?.win_rate || 78.5}%
                                      </div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>CALMAR RATIO</div>
                                      <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                                        {mrChamp?.calmar_ratio || 1.29}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Pattern Card 4: Momentum Trend Sweet Spot */}
                            {(() => {
                              const tfChamp = universeResults.instrument_champions?.find((c: any) => c.category === 'Trend Following');
                              return (
                                <div className="universe-pattern-card">
                                  <div>
                                    <div className="universe-pattern-header">
                                      <TrendingUp size={14} color="var(--accent-cyan)" />
                                      <span>MOMENTUM TREND SWEET SPOT</span>
                                    </div>
                                    <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-cyan)', marginBottom: '4px' }}>
                                      {tfChamp ? tfChamp.symbol : 'SBIN'}
                                    </div>
                                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                      {tfChamp ? tfChamp.best_strategy_name : 'Stan Weinstein Stage 2'}
                                    </div>
                                  </div>
                                  <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }} className="mono">
                                    <div>
                                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>CAGR</div>
                                      <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                                        {tfChamp?.cagr || 16.35}%
                                      </div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>MAX DRAWDOWN</div>
                                      <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--accent-amber)' }}>
                                        {tfChamp?.max_drawdown_pct || 14.8}%
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>

                          {/* Mined Institutional Insights */}
                          {universeResults.insights?.length > 0 && (
                            <div style={{ marginBottom: '24px', background: 'rgba(255,255,255,0.015)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '16px 20px' }}>
                              <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Cpu size={16} color="var(--accent-cyan)" />
                                Mined Institutional Regime Patterns &amp; Structural Alpha
                              </h4>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {universeResults.insights.map((ins: any, iIdx: number) => (
                                  <div key={iIdx} className="universe-insight-item">
                                    <CheckCircle2 size={16} color="var(--accent-cyan)" style={{ flexShrink: 0, marginTop: '2px' }} />
                                    <div>
                                      <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{ins.title}: </strong>
                                      <span style={{ color: 'var(--text-secondary)', fontSize: '12.5px', lineHeight: 1.5 }}>{ins.detail}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Cross-Universe Consensus Strategy Leaderboard Table */}
                          <div style={{ marginBottom: '32px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                              <div>
                                <h4 style={{ margin: 0, fontSize: '15px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <Activity size={16} color="var(--accent-cyan)" />
                                  Cross-Universe Strategy Consensus Leaderboard (All 13 Models)
                                </h4>
                                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                  Ranked by cross-instrument median risk-adjusted Calmar ratio
                                </span>
                              </div>

                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                {['ALL', 'Mean Reversion', 'Trend Following', 'Momentum / Volatility Breakout'].map((cat) => (
                                  <button
                                    key={cat}
                                    type="button"
                                    onClick={() => setSelectedRegimeFilter(cat)}
                                    style={{
                                      padding: '4px 10px',
                                      fontSize: '11px',
                                      borderRadius: '6px',
                                      border: selectedRegimeFilter === cat ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
                                      background: selectedRegimeFilter === cat ? 'rgba(0, 245, 212, 0.1)' : 'transparent',
                                      color: selectedRegimeFilter === cat ? 'var(--accent-cyan)' : 'var(--text-muted)',
                                      cursor: 'pointer',
                                      fontWeight: selectedRegimeFilter === cat ? 700 : 500
                                    }}
                                  >
                                    {cat === 'ALL' ? 'All Regimes' : cat}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Desktop Table View */}
                            <div className="desktop-table-view" style={{ overflowX: 'auto', background: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                              <table className="standard-table" style={{ textAlign: 'left' }}>
                                <thead>
                                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                                    <th style={{ padding: '12px 14px' }}>Rank</th>
                                    <th style={{ padding: '12px 14px' }}>Strategy</th>
                                    <th style={{ padding: '12px 14px' }}>Regime</th>
                                    <th style={{ padding: '12px 14px', textAlign: 'right' }}>Median Calmar</th>
                                    <th style={{ padding: '12px 14px', textAlign: 'right' }}>Mean CAGR</th>
                                    <th style={{ padding: '12px 14px', textAlign: 'right' }}>Mean Win Rate</th>
                                    <th style={{ padding: '12px 14px', textAlign: 'right' }}>Mean Max DD</th>
                                    <th style={{ padding: '12px 14px', textAlign: 'right' }}>Robustness</th>
                                    <th style={{ padding: '12px 14px' }}>Best Asset</th>
                                    <th style={{ padding: '12px 14px', textAlign: 'center' }}>Action</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {universeRankedPagination.paginatedItems.map((row: any, rIdx: number) => (
                                      <tr key={rIdx} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                                        <td style={{ padding: '12px 14px' }} className="mono bold">#{row.rank}</td>
                                        <td style={{ padding: '12px 14px' }}>
                                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{row.strategy_name}</div>
                                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.total_simulated_trades} total trades</div>
                                        </td>
                                        <td style={{ padding: '12px 14px' }}>
                                          <span className="badge badge-secondary mono" style={{ fontSize: '10px' }}>{row.category}</span>
                                        </td>
                                        <td style={{ padding: '12px 14px', textAlign: 'right', color: row.median_calmar >= 0.5 ? 'var(--profit-green)' : 'var(--accent-amber)' }} className="mono bold">
                                          {row.median_calmar}
                                        </td>
                                        <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono bold">
                                          {row.mean_cagr}%
                                        </td>
                                        <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono">
                                          {row.mean_win_rate}%
                                        </td>
                                        <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono text-danger">
                                          -{row.mean_max_drawdown}%
                                        </td>
                                        <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                                          <span className={`badge ${row.robustness_score >= 50 ? 'badge-success' : 'badge-warning'} mono`} style={{ fontSize: '10px' }}>
                                            {row.robustness_score}%
                                          </span>
                                        </td>
                                        <td style={{ padding: '12px 14px' }}>
                                          <strong style={{ color: 'var(--accent-cyan)' }}>{row.best_instrument}</strong>
                                          <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginLeft: '6px' }}>
                                            ({row.best_instrument_cagr}% CAGR)
                                          </span>
                                        </td>
                                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                          <button
                                            type="button"
                                            className="btn-secondary"
                                            onClick={() => handleLoadStrategyAndSymbol(row.best_instrument, row.strategy_id)}
                                            style={{ padding: '4px 10px', fontSize: '11px' }}
                                          >
                                            Load on {row.best_instrument}
                                          </button>
                                        </td>
                                      </tr>
                                    ))}
                                </tbody>
                              </table>
                            </div>

                            {/* Mobile Cards View */}
                            <div className="mobile-cards-view">
                              {universeRankedPagination.paginatedItems.map((row: any, rIdx: number) => (
                                  <div key={rIdx} className="mobile-strategy-card">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span className="mono bold" style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>#{row.rank}</span>
                                        <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>{row.strategy_name}</strong>
                                      </div>
                                      <span className="badge badge-secondary mono" style={{ fontSize: '9px', padding: '1px 5px' }}>
                                        {row.category}
                                      </span>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--text-muted)' }}>
                                      <span>{row.total_simulated_trades} Trades · Win {row.mean_win_rate}%</span>
                                      <span>Best: <strong style={{ color: 'var(--accent-cyan)' }}>{row.best_instrument}</strong></span>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10.5px', background: 'rgba(255,255,255,0.03)', padding: '5px 8px', borderRadius: '4px' }}>
                                      <span>CAGR: <strong className="mono">{row.mean_cagr}%</strong></span>
                                      <span>Calmar: <strong className="mono" style={{ color: 'var(--profit-green)' }}>{row.median_calmar}</strong></span>
                                      <span>Score: <strong className="mono">{row.robustness_score}%</strong></span>
                                      <button
                                        type="button"
                                        className="btn-secondary"
                                        onClick={() => handleLoadStrategyAndSymbol(row.best_instrument, row.strategy_id)}
                                        style={{ padding: '3px 8px', fontSize: '10.5px' }}
                                      >
                                        Load
                                      </button>
                                    </div>
                                  </div>
                                ))}
                            </div>
                          </div>

                          {/* Asset Archetype Champions ("Which Strategy Works Best Where") */}
                          <div style={{ marginBottom: '32px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                              <h4 style={{ margin: 0, fontSize: '15px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Target size={16} color="var(--profit-green)" />
                                Asset Champions: Optimal Strategy per Instrument
                              </h4>
                              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                Mathematical best match for each ticker in your portfolio and core universe
                              </span>
                            </div>

                            <div className="universe-champion-grid">
                              {universeResults.instrument_champions?.map((champ: any, cIdx: number) => (
                                <div key={cIdx} className="universe-champion-card">
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                    <div>
                                      <span className="mono bold" style={{ fontSize: '16px', color: 'var(--text-primary)' }}>{champ.symbol}</span>
                                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent-cyan)', marginTop: '2px' }}>
                                        {champ.best_strategy_name}
                                      </div>
                                    </div>
                                    <span className="badge badge-secondary mono" style={{ fontSize: '10px' }}>{champ.category}</span>
                                  </div>

                                  <div style={{ display: 'flex', justifyContent: 'space-between', background: 'rgba(255,255,255,0.02)', padding: '8px 10px', borderRadius: '6px' }} className="mono">
                                    <div>
                                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>CAGR</div>
                                      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>{champ.cagr}%</div>
                                    </div>
                                    <div>
                                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>CALMAR</div>
                                      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--profit-green)' }}>{champ.calmar_ratio}</div>
                                    </div>
                                    <div>
                                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>WIN RATE</div>
                                      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-amber)' }}>{champ.win_rate}%</div>
                                    </div>
                                  </div>

                                  <p style={{ margin: 0, fontSize: '11.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                                    {champ.rationale}
                                  </p>

                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={() => handleLoadStrategyAndSymbol(champ.symbol, champ.best_strategy_id)}
                                    style={{ marginTop: 'auto', padding: '6px', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                                  >
                                    Backtest {champ.symbol} with {champ.best_strategy_name.split(' ')[0]} <ArrowRight size={11} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Interactive Cross-Instrument Performance Matrix (Heatmap) */}
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                              <h4 style={{ margin: 0, fontSize: '15px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <SplitSquareVertical size={16} color="var(--accent-amber)" />
                                Cross-Instrument Strategy Matrix (Heatmap)
                              </h4>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div style={{ position: 'relative' }}>
                                  <Search size={12} color="var(--text-muted)" style={{ position: 'absolute', left: '8px', top: '9px' }} />
                                  <input
                                    type="text"
                                    placeholder="Filter symbol..."
                                    value={matrixFilterSymbol}
                                    onChange={(e) => setMatrixFilterSymbol(e.target.value.toUpperCase())}
                                    style={{ padding: '5px 8px 5px 26px', fontSize: '11.5px', borderRadius: '6px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', width: '130px' }}
                                  />
                                </div>
                              </div>
                            </div>

                            <div style={{ overflowX: 'auto', background: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                              <table className="standard-table" style={{ fontSize: '11px' }}>
                                <thead>
                                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                    <th style={{ padding: '10px 12px', textAlign: 'left', minWidth: '110px' }}>Instrument</th>
                                    {universeResults.ranked_strategies?.map((st: any, sIdx: number) => (
                                      <th key={sIdx} style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                        {st.strategy_id.replace('_', ' ')}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {Object.entries(universeResults.matrix || {})
                                    .filter(([sym]) => !matrixFilterSymbol || sym.includes(matrixFilterSymbol))
                                    .map(([sym, strats]: [string, any], mIdx: number) => (
                                      <tr key={mIdx} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                                        <td style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--text-primary)' }} className="mono">
                                          {sym}
                                        </td>
                                        {universeResults.ranked_strategies?.map((st: any, sIdx: number) => {
                                          const cell = strats[st.strategy_id] || {};
                                          const calmar = cell.calmar_ratio || 0;
                                          const cagr = cell.cagr || 0;
                                          const isTop = calmar >= 1.0;
                                          const isGood = calmar > 0.3;
                                          const isPoor = cagr < 0;

                                          return (
                                            <td
                                              key={sIdx}
                                              className={`matrix-cell ${isTop ? 'top-cell' : isGood ? 'good-cell' : isPoor ? 'poor-cell' : ''}`}
                                              title={`${sym} - ${st.strategy_name}: CAGR ${cagr}%, Calmar ${calmar}, WR ${cell.win_rate}%`}
                                            >
                                              {cagr > 0 ? `+${cagr}%` : `${cagr}%`}
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* MODE 2: SINGLE-ASSET LEADERBOARD (FOCUSED ON CURRENT SYMBOL) */}
                  {compareSubTab === 'single' && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                        <div>
                          <h4 style={{ margin: 0, fontSize: '15px', color: 'var(--text-primary)' }}>
                            All 13 Strategies Benchmark on {symbol}
                          </h4>
                          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                            Direct comparison with identical initial capital (₹{capital.toLocaleString()}) and SEBI statutory costs
                          </span>
                        </div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
                            <input
                              type="checkbox"
                              checked={compareDiffOnly}
                              onChange={(e) => setCompareDiffOnly(e.target.checked)}
                            />
                            <span>Differences only</span>
                          </label>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={handleRunComparison}
                            disabled={comparingLoading}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 14px' }}
                          >
                            <Activity size={13} /> {comparingLoading ? 'Re-evaluating...' : 'Refresh Leaderboard'}
                          </button>
                        </div>
                      </div>

                      {comparingLoading ? (
                        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          Running side-by-side backtest across 13 quantitative models on {symbol}…
                        </div>
                      ) : comparisonData?.leaderboard?.length > 0 ? (() => {
                        const lbRows = comparisonData.leaderboard as any[];
                        const hasVariance = (key: string) =>
                          !compareDiffOnly || new Set(lbRows.map(r => String(r?.[key] ?? ''))).size > 1;
                        const showRet = hasVariance('total_return_pct');
                        const showCagr = hasVariance('cagr');
                        const showCalmar = hasVariance('calmar_ratio');
                        const showSharpe = hasVariance('sharpe_ratio');
                        const showMaxDd = hasVariance('max_drawdown_pct');
                        const showWin = hasVariance('win_rate');
                        const showRw = hasVariance('romano_wolf_pvalue');
                        const showRob = hasVariance('robustness');
                        return (
                        <>
                          {/* Desktop Table View */}
                          <div className="desktop-table-view" style={{ overflowX: 'auto', background: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                            <table className="standard-table" style={{ textAlign: 'left' }}>
                              <thead>
                                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                                  <th style={{ padding: '12px 14px' }}>Rank</th>
                                  <th style={{ padding: '12px 14px' }}>Strategy</th>
                                  {showRet && <th style={{ padding: '12px 14px', textAlign: 'right' }}>Total Return</th>}
                                  {showCagr && <th style={{ padding: '12px 14px', textAlign: 'right' }}>CAGR</th>}
                                  {showCalmar && <th style={{ padding: '12px 14px', textAlign: 'right' }}>Calmar</th>}
                                  {showSharpe && <th style={{ padding: '12px 14px', textAlign: 'right' }}>Sharpe</th>}
                                  {showMaxDd && <th style={{ padding: '12px 14px', textAlign: 'right' }}>Max DD</th>}
                                  {showWin && <th style={{ padding: '12px 14px', textAlign: 'right' }}>Win Rate</th>}
                                  {showRw && <th style={{ padding: '12px 14px', textAlign: 'right' }} title="Romano-Wolf Multiple-Testing Stepdown p-value">RW p-val</th>}
                                  {showRob && <th style={{ padding: '12px 14px', textAlign: 'center' }}>Robustness</th>}
                                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {comparisonPagination.paginatedItems.map((row: any, rIdx: number) => (
                                  <tr key={rIdx} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                                    <td style={{ padding: '12px 14px' }} className="mono bold">#{rIdx + 1}</td>
                                    <td style={{ padding: '12px 14px' }}>
                                      <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{row.strategy_name}</div>
                                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.total_trades} trades</div>
                                    </td>
                                    {showRet && (
                                    <td style={{ padding: '12px 14px', textAlign: 'right' }} className={`mono ${row.total_return_pct >= 0 ? 'text-success' : 'text-danger'}`}>
                                      {row.total_return_pct >= 0 ? '+' : ''}{row.total_return_pct}%
                                    </td>
                                    )}
                                    {showCagr && (
                                    <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono bold">
                                      {row.cagr}%
                                    </td>
                                    )}
                                    {showCalmar && (
                                    <td style={{ padding: '12px 14px', textAlign: 'right', color: row.calmar_ratio >= 1 ? 'var(--profit-green)' : 'var(--accent-amber)' }} className="mono bold">
                                      {row.calmar_ratio}
                                    </td>
                                    )}
                                    {showSharpe && (
                                    <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono">
                                      {row.sharpe_ratio}
                                    </td>
                                    )}
                                    {showMaxDd && (
                                    <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono text-danger">
                                      -{row.max_drawdown_pct}%
                                    </td>
                                    )}
                                    {showWin && (
                                    <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono">
                                      {row.win_rate}%
                                    </td>
                                    )}
                                    {showRw && (
                                    <td style={{ padding: '12px 14px', textAlign: 'right' }} className={`mono ${(row.romano_wolf_pvalue ?? 1) < 0.1 ? 'text-success' : ''}`}>
                                      {row.romano_wolf_pvalue !== undefined ? Number(row.romano_wolf_pvalue).toFixed(3) : '—'}
                                    </td>
                                    )}
                                    {showRob && (
                                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                      <span className={`badge ${row.robustness === 'ROBUST' ? 'badge-success' : row.robustness === 'MODERATE' ? 'badge-warning' : 'badge-danger'} mono`} style={{ fontSize: '10px' }}>
                                        {row.robustness}
                                      </span>
                                    </td>
                                    )}
                                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                                      <button
                                        type="button"
                                        className="btn-secondary"
                                        onClick={() => {
                                          handleStrategyChange(row.strategy_id);
                                          setActiveTab('overview');
                                          executeBacktest();
                                        }}
                                        style={{ padding: '4px 10px', fontSize: '11px' }}
                                      >
                                        Load
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* Mobile Cards View */}
                          <div className="mobile-cards-view">
                            {comparisonPagination.paginatedItems.map((row: any, rIdx: number) => (
                              <div key={rIdx} className="mobile-strategy-card">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span className="mono bold" style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>#{rIdx + 1}</span>
                                    <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>{row.strategy_name}</strong>
                                  </div>
                                  <span className={`badge ${row.robustness === 'ROBUST' ? 'badge-success' : row.robustness === 'MODERATE' ? 'badge-warning' : 'badge-danger'} mono`} style={{ fontSize: '9px', padding: '1px 5px' }}>
                                    {row.robustness}
                                  </span>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--text-muted)' }}>
                                  <span>{row.total_trades} Trades · Win Rate {row.win_rate}%</span>
                                  <span className={`mono bold ${row.total_return_pct >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontSize: '12.5px' }}>
                                    {row.total_return_pct >= 0 ? '+' : ''}{row.total_return_pct}%
                                  </span>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10.5px', background: 'rgba(255,255,255,0.03)', padding: '5px 8px', borderRadius: '4px' }}>
                                  <span>CAGR: <strong className="mono">{row.cagr}%</strong></span>
                                  <span>Calmar: <strong className="mono" style={{ color: 'var(--profit-green)' }}>{row.calmar_ratio}</strong></span>
                                  <span>MaxDD: <strong className="mono text-danger">-{row.max_drawdown_pct}%</strong></span>
                                  <span>RW p: <strong className="mono">{row.romano_wolf_pvalue !== undefined ? Number(row.romano_wolf_pvalue).toFixed(2) : '—'}</strong></span>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={() => {
                                      handleStrategyChange(row.strategy_id);
                                      setActiveTab('overview');
                                      executeBacktest();
                                    }}
                                    style={{ padding: '3px 8px', fontSize: '10.5px' }}
                                  >
                                    Load
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                        );
                      })() : (
                        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          Click "Refresh Leaderboard" above to benchmark all 13 strategies on {symbol}.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: Executed Trade Log Table */}
              {activeTab === 'trades' && (
                <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                  {/* #34 D3 Trade Return Distribution Histogram */}
                  <div className="d3-subchart-card" style={{ margin: '16px 20px 0', borderRadius: '8px' }}>
                    <div className="d3-subchart-header">
                      <div>
                        <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                          Trade Return Distribution (P&amp;L %)
                        </strong>
                        <span style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                          Frequency histogram of closed trade returns with mean expectancy marker
                        </span>
                      </div>
                      {tradeDistData && (
                        <div className="d3-legend-row mono">
                          <span style={{ color: tradeDistData.meanRet >= 0 ? 'var(--profit-green)' : 'var(--loss-red)', fontWeight: 700 }}>
                            Mean Expectancy: {tradeDistData.meanRet >= 0 ? '+' : ''}{tradeDistData.meanRet.toFixed(2)}%
                          </span>
                          <span style={{ color: 'var(--text-secondary)' }}>
                            Median: {tradeDistData.medianRet >= 0 ? '+' : ''}{tradeDistData.medianRet.toFixed(2)}%
                          </span>
                          <span style={{ color: 'var(--accent-cyan)' }}>
                            Win Rate: {tradeDistData.winRate.toFixed(1)}% ({tradeDistData.totalTrades} trades)
                          </span>
                        </div>
                      )}
                    </div>

                    {!tradeDistData ? (
                      <EmptyState
                        compact
                        badge="NO TRADES"
                        title="No Trade Returns to Plot"
                        description="Run a backtest that executes closed trades to visualize the P&L % return distribution."
                      />
                    ) : (
                      <div className="d3-chart-frame">
                        {hoveredDistBin !== null && tradeDistData.bins[hoveredDistBin] && (() => {
                          const b = tradeDistData.bins[hoveredDistBin];
                          const pctOfTotal = (b.length / tradeDistData.totalTrades) * 100;
                          return (
                            <div className="d3-hover-hud mono">
                              <strong>
                                [{(b.x0 ?? 0).toFixed(1)}% to {(b.x1 ?? 0).toFixed(1)}%]
                              </strong>
                              <span style={{ color: 'var(--accent-cyan)' }}>{b.length} trades</span>
                              <span style={{ color: 'var(--text-muted)' }}>({pctOfTotal.toFixed(1)}% of total)</span>
                            </div>
                          );
                        })()}

                        <svg
                          viewBox={`0 0 ${tradeDistData.W} ${tradeDistData.H}`}
                          className="d3-responsive-svg"
                          role="img"
                          aria-label="Trade Return Distribution Histogram"
                        >
                          {/* Y-Axis Gridlines */}
                          {tradeDistData.yTicks.map((t, i) => (
                            <g key={i}>
                              <line
                                x1={tradeDistData.PAD.l}
                                y1={tradeDistData.yScale(t)}
                                x2={tradeDistData.W - tradeDistData.PAD.r}
                                y2={tradeDistData.yScale(t)}
                                stroke="var(--border-subtle, rgba(255,255,255,0.08))"
                                strokeDasharray={t === 0 ? undefined : '3 3'}
                              />
                              <text
                                x={tradeDistData.PAD.l - 8}
                                y={tradeDistData.yScale(t) + 3}
                                textAnchor="end"
                                className="chart-axis-label"
                              >
                                {t}
                              </text>
                            </g>
                          ))}

                          {/* Histogram Bins */}
                          {tradeDistData.bins.map((b, idx) => {
                            const x0 = tradeDistData.xScale(b.x0 ?? 0);
                            const x1 = tradeDistData.xScale(b.x1 ?? 0);
                            const barW = Math.max(2, x1 - x0 - 2);
                            const barY = tradeDistData.yScale(b.length);
                            const barH = Math.max(0, tradeDistData.yScale(0) - barY);
                            const fill = (b.x0 ?? 0) >= 0
                              ? 'var(--profit-green)'
                              : (b.x1 ?? 0) <= 0
                                ? 'var(--loss-red)'
                                : 'var(--accent-amber)';

                            return (
                              <rect
                                key={idx}
                                x={x0 + 1}
                                y={barY}
                                width={barW}
                                height={barH}
                                rx={2}
                                fill={fill}
                                opacity={hoveredDistBin === null || hoveredDistBin === idx ? 0.85 : 0.42}
                                style={{ cursor: 'pointer' }}
                                onMouseEnter={() => setHoveredDistBin(idx)}
                                onMouseLeave={() => setHoveredDistBin(null)}
                              />
                            );
                          })}

                          {/* 0% Breakeven Reference Line */}
                          {tradeDistData.zeroX !== null && (
                            <line
                              x1={tradeDistData.zeroX}
                              y1={tradeDistData.PAD.t}
                              x2={tradeDistData.zeroX}
                              y2={tradeDistData.H - tradeDistData.PAD.b}
                              stroke="var(--text-muted, rgba(255,255,255,0.35))"
                              strokeWidth={1.2}
                            />
                          )}

                          {/* Mean / Expectancy Vertical Marker */}
                          <g pointerEvents="none">
                            <line
                              x1={tradeDistData.meanX}
                              y1={tradeDistData.PAD.t - 6}
                              x2={tradeDistData.meanX}
                              y2={tradeDistData.H - tradeDistData.PAD.b}
                              stroke="var(--accent-cyan)"
                              strokeWidth={2}
                              strokeDasharray="4 3"
                            />
                            <text
                              x={Math.min(tradeDistData.W - tradeDistData.PAD.r - 4, Math.max(tradeDistData.PAD.l + 4, tradeDistData.meanX + 6))}
                              y={tradeDistData.PAD.t + 6}
                              textAnchor={tradeDistData.meanX > tradeDistData.W - 140 ? 'end' : 'start'}
                              className="chart-axis-label"
                              style={{ fill: 'var(--accent-cyan)', fontWeight: 700 }}
                            >
                              Mean: {tradeDistData.meanRet >= 0 ? '+' : ''}{tradeDistData.meanRet.toFixed(2)}%
                            </text>
                          </g>

                          {/* X-Axis Return % Ticks */}
                          {tradeDistData.xTicks.map((t, i) => (
                            <text
                              key={i}
                              x={tradeDistData.xScale(t)}
                              y={tradeDistData.H - 12}
                              textAnchor="middle"
                              className="chart-axis-label"
                            >
                              {t >= 0 ? `+${t.toFixed(0)}%` : `${t.toFixed(0)}%`}
                            </text>
                          ))}
                        </svg>
                      </div>
                    )}
                  </div>

                  <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <input
                      type="text"
                      placeholder="Search Trade Log (date, reason)..."
                      value={tradeSearch}
                      onChange={(e) => setTradeSearch(e.target.value)}
                      style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-dark)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', width: '260px', outline: 'none' }}
                    />
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Showing {tradeLog.length} simulated trades · Next-Bar Open Execution
                    </span>
                  </div>
                  {/* Desktop Table View */}
                  <div className="desktop-table-view" style={{ overflowX: 'auto' }}>
                    <table className="standard-table" style={{ textAlign: 'left' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                          <th style={{ padding: '14px 16px' }}>Trade ID</th>
                          <th style={{ padding: '14px 16px' }}>Entry Date</th>
                          <th style={{ padding: '14px 16px' }}>Exit Date</th>
                          <th style={{ padding: '14px 16px' }}>Qty</th>
                          <th style={{ padding: '14px 16px' }}>Entry</th>
                          <th style={{ padding: '14px 16px' }}>Exit</th>
                          <th style={{ padding: '14px 16px', textAlign: 'right' }}>STT/Fees (₹)</th>
                          <th style={{ padding: '14px 16px', textAlign: 'right' }}>Net P&L (₹)</th>
                          <th style={{ padding: '14px 16px', textAlign: 'right' }}>Return %</th>
                          <th style={{ padding: '14px 16px', textAlign: 'right' }}>MAE / MFE</th>
                          <th style={{ padding: '14px 16px', textAlign: 'right' }}>Hold</th>
                          <th style={{ padding: '14px 16px' }}>Exit Trigger</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tradeLog.length > 0 ? (
                          tradeLogPagination.paginatedItems.map((t: any, i: number) => (
                            <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                              <td style={{ padding: '14px 16px', fontSize: '12px', color: 'var(--text-muted)' }} className="mono">{t.trade_id}</td>
                              <td style={{ padding: '14px 16px', fontSize: '12px' }}>{t.entry_date}</td>
                              <td style={{ padding: '14px 16px', fontSize: '12px' }}>{t.exit_date}</td>
                              <td style={{ padding: '14px 16px' }} className="mono">{t.qty}</td>
                              <td style={{ padding: '14px 16px' }} className="mono">₹{t.entry_price?.toFixed(2)}</td>
                              <td style={{ padding: '14px 16px' }} className="mono">₹{t.exit_price?.toFixed(2)}</td>
                              <td style={{ padding: '14px 16px', textAlign: 'right' }} className="mono text-muted">
                                ₹{t.statutory_fees || 40}
                              </td>
                              <td style={{ padding: '14px 16px', textAlign: 'right' }} className={`mono ${t.pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                                {t.pnl >= 0 ? '+' : ''}₹{t.pnl?.toFixed(2)}
                              </td>
                              <td style={{ padding: '14px 16px', textAlign: 'right' }} className={`mono ${t.pnl_pct >= 0 ? 'text-success' : 'text-danger'}`}>
                                {t.pnl_pct >= 0 ? '+' : ''}{t.pnl_pct}%
                              </td>
                              <td style={{ padding: '14px 16px', textAlign: 'right', fontSize: '11.5px' }} className="mono">
                                <span className="text-danger">{t.mae_pct != null ? `${t.mae_pct}%` : '—'}</span>
                                {' / '}
                                <span className="text-success">{t.mfe_pct != null ? `+${t.mfe_pct}%` : '—'}</span>
                              </td>
                              <td style={{ padding: '14px 16px', textAlign: 'right', fontSize: '11.5px' }} className="mono text-muted">
                                {t.holding_bars != null ? `${t.holding_bars}d` : '—'}
                              </td>
                              <td style={{ padding: '14px 16px' }}>
                                <span className={`trade-reason-badge ${t.reason === 'TARGET' ? 'reason-target' : t.reason?.includes('STOP') ? 'reason-sl' : 'reason-signal'}`}>
                                  {t.reason}
                                </span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr><td colSpan={12} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>No trade signals generated for this period and parameters.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards View */}
                  <div className="mobile-cards-view">
                    {tradeLog.length > 0 ? (
                      tradeLogPagination.paginatedItems.map((t: any, i: number) => (
                        <div key={i} className="mobile-trade-card">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span className="mono bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>#{t.trade_id}</span>
                              <span className={`trade-reason-badge ${t.reason === 'TARGET' ? 'reason-target' : t.reason === 'STOP_LOSS' ? 'reason-sl' : 'reason-signal'}`} style={{ fontSize: '9px', padding: '1px 5px' }}>
                                {t.reason}
                              </span>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <span className={`mono bold ${t.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontSize: '13px' }}>
                                {t.pnl >= 0 ? '+' : ''}₹{t.pnl?.toFixed(2)}
                              </span>
                              <span className={`mono ${t.pnl_pct >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontSize: '10.5px', marginLeft: '4px' }}>
                                ({t.pnl_pct >= 0 ? '+' : ''}{t.pnl_pct}%)
                              </span>
                            </div>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--text-muted)' }}>
                            <span>{t.entry_date} → {t.exit_date}</span>
                            <span>{t.qty} Qty</span>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10.5px', color: 'var(--text-secondary)', background: 'rgba(255,255,255,0.03)', padding: '4px 8px', borderRadius: '4px' }}>
                            <span>Entry: <strong className="mono">₹{t.entry_price?.toFixed(2)}</strong></span>
                            <span>Exit: <strong className="mono">₹{t.exit_price?.toFixed(2)}</strong></span>
                            <span>Fees: <strong className="mono text-muted">₹{t.statutory_fees || 40}</strong></span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                        No trade signals generated for this period and parameters.
                      </div>
                    )}
                  </div>
                  {filteredTradeLog.length > 0 && (
                    <TablePagination
                      currentPage={tradeLogPagination.currentPage}
                      totalItems={tradeLogPagination.totalItems}
                      pageSize={tradeLogPagination.pageSize}
                      onPageChange={tradeLogPagination.setCurrentPage}
                      onPageSizeChange={tradeLogPagination.setPageSize}
                      pageSizeOptions={[15, 25, 50, 100]}
                    />
                  )}
                </div>
              )}

              {/* TAB 6: Monthly Returns Heatmap */}
              {activeTab === 'monthly' && (
                <div className="glass-card" style={{ padding: '24px' }}>
                  <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)', marginBottom: '8px' }}>Monthly Returns Heatmap Matrix</h3>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Percentage portfolio growth per month</span>

                  {monthlyMatrix.length > 0 ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '10px', marginTop: '20px' }}>
                      {monthlyMatrix.map((m: any, idx: number) => (
                        <div
                          key={idx}
                          className="matrix-tile"
                          style={{
                            padding: '12px 10px',
                            textAlign: 'center',
                            borderRadius: '4px',
                            background: m.return_pct >= 0 ? `rgba(94, 234, 212, ${Math.min(Math.abs(m.return_pct) / 15 + 0.08, 0.28)})` : `rgba(251, 113, 133, ${Math.min(Math.abs(m.return_pct) / 15 + 0.08, 0.28)})`,
                            border: m.return_pct >= 0 ? '1px solid rgba(94, 234, 212, 0.3)' : '1px solid rgba(251, 113, 133, 0.3)'
                          }}
                        >
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>{m.month} {m.year}</div>
                          <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: m.return_pct >= 0 ? '#5eead4' : '#fb7185' }}>
                            {m.return_pct >= 0 ? '+' : ''}{m.return_pct}%
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>No monthly return series generated.</div>
                  )}
                </div>
              )}

              {/* TAB 7: 6-Test Institutional Robustness Battery */}
              {activeTab === 'robustness' && (
                <div className="glass-card" style={{ padding: '24px' }}>
                  <div className="bt-robustness-head">
                    <div>
                      <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <ShieldCheck size={18} color="var(--profit-green)" />
                        8-Test Institutional Robustness Battery
                      </h3>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        Audits curve-fitting &amp; lookahead risk across Monte Carlo, OHLC noise, neighbor params, +1 bar delay, peer symbols, rolling windows, CPCV/PBO &amp; Romano-Wolf causality
                      </span>
                    </div>

                    <div className="bt-robustness-actions">
                      {robustnessData?.scorecard && (
                        <span
                          className={`badge ${robustnessData.scorecard.passed_count >= 6 ? 'badge-success' : robustnessData.scorecard.passed_count >= 4 ? 'badge-warning' : 'badge-danger'} mono`}
                          style={{ fontSize: '12px', padding: '6px 12px' }}
                        >
                          {robustnessData.scorecard.passed_count}/{robustnessData.scorecard.total_tests} Passed · {robustnessData.scorecard.verdict}
                        </span>
                      )}
                      {robustnessData?.referee_parity && (
                        <span
                          className={`bt-df-pill ${robustnessData.referee_parity.status === 'MATCH' ? 'pass' : 'warn'}`}
                          data-tooltip={`Cross-Engine Referee (${robustnessData.referee_parity.fill_rule})`}
                        >
                          Referee: {robustnessData.referee_parity.fills_matched}/{robustnessData.referee_parity.total_fills} Fills · ₹{robustnessData.referee_parity.pnl_diff_inr ?? 0} Diff
                        </span>
                      )}
                      <button
                        type="button"
                        className="btn-secondary utility-pill-btn"
                        onClick={handleRunMetaAndAudit}
                        disabled={metaAuditLoading}
                        title="Run Purged-CV Triple-Barrier Meta-Labeler (P(Hit 2R)) and Prefix-Truncation Zero-Lookahead Audit"
                      >
                        <Cpu size={12} className={metaAuditLoading ? 'spin' : ''} />
                        {metaAuditLoading ? 'Auditing...' : 'Meta-Label & Causal Audit'}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary utility-pill-btn"
                        onClick={handleLogToExperimentJournal}
                        disabled={!result && !robustnessData}
                        data-tooltip="Archive this backtest verdict, snapshot ID, and failure triage into Strategy Second Brain"
                      >
                        <CheckCircle2 size={12} />
                        {journalStatusMsg || 'Log to Journal'}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary utility-pill-btn"
                        onClick={handleRunRobustness}
                        disabled={robustnessLoading}
                      >
                        <RefreshCw size={12} className={robustnessLoading ? 'spin' : ''} />
                        {robustnessLoading ? 'Running 8 Stress Tests...' : 'Run Robustness Battery'}
                      </button>
                    </div>
                  </div>

                  {(metaLabelData || causalAuditData) && (
                    <div className="bt-meta-audit-strip">
                      {metaLabelData && (
                        <div className="bt-rob-detail-box" style={{ flex: 1 }}>
                          <h5>Triple-Barrier Meta-Labeling (Purged CV)</h5>
                          <div className="bt-rob-mini-list">
                            <div className="bt-rob-mini-row">
                              <span>P(Hit 2R before 1R SL)</span>
                              <strong className={metaLabelData.meta_win_prob >= 0.55 ? 'pos' : ''}>
                                {((metaLabelData.meta_win_prob ?? 0.5) * 100).toFixed(1)}% (Kelly ×{metaLabelData.recommended_kelly_mult})
                              </strong>
                            </div>
                            <div className="bt-rob-mini-row">
                              <span>OOS Precision / Samples</span>
                              <strong>{metaLabelData.oos_precision_pct ?? '—'}% ({metaLabelData.labeled_samples} trades)</strong>
                            </div>
                          </div>
                        </div>
                      )}
                      {causalAuditData && (
                        <div className="bt-rob-detail-box" style={{ flex: 1 }}>
                          <h5>Rulelint Prefix-Truncation &amp; Ledger Audit</h5>
                          <div className="bt-rob-mini-list">
                            <div className="bt-rob-mini-row">
                              <span>Causality Status</span>
                              <strong className={causalAuditData.passed ? 'pos' : 'neg'}>
                                {causalAuditData.passed ? 'CAUSAL CLEAN' : 'LEAKAGE DETECTED'} ({causalAuditData.lookahead_mismatches} mismatches)
                              </strong>
                            </div>
                            <div className="bt-rob-mini-row">
                              <span>Prefix Checkpoints / End Eq</span>
                              <strong>{causalAuditData.checkpoints_tested} checks · ₹{Number(causalAuditData.end_equity || 0).toLocaleString('en-IN')}</strong>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {robustnessLoading ? (
                    <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                      Evaluating 20 jittered bar paths, neighbor grid, lag matrix, peer NSE symbols, CPCV/PBO combos, and Romano-Wolf causal audit...
                    </div>
                  ) : robustnessData?.tests ? (
                    <>
                      {/* Overfitting Gauntlet Survival Funnel & Acceptance Checks */}
                      {Array.isArray(robustnessData.gauntlet_funnel) && (
                        <div className="bt-gauntlet-funnel-box">
                          <div className="bt-funnel-head">
                            <span className="mono">OVERFITTING GAUNTLET SURVIVAL FUNNEL</span>
                            {robustnessData.acceptance_gates?.checks && (
                              <div className="bt-funnel-gate-pills">
                                {robustnessData.acceptance_gates.checks.map((chk: any) => (
                                  <span key={chk.id} className={`bt-df-pill ${chk.passed ? 'pass' : 'warn'}`}>
                                    {chk.label}: {chk.measured}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="bt-funnel-stages">
                            {robustnessData.gauntlet_funnel.map((st: any) => (
                              <div key={st.stage} className={`bt-funnel-stage ${st.passed ? 'pass' : 'fail'}`}>
                                <span className="bt-funnel-stage-name">{st.stage}</span>
                                <strong className="mono">{st.count}</strong>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {Array.isArray(robustnessData.failure_triage) && robustnessData.failure_triage.length > 0 && (
                        <div className="bt-failure-triage-box">
                          <div className="bt-triage-title mono">AUTOMATED FAILURE TRIAGE</div>
                          <div className="bt-triage-list">
                            {robustnessData.failure_triage.map((ft: any) => (
                              <div key={ft.code} className="bt-triage-item">
                                <strong>{ft.title}</strong>
                                <span>{ft.detail}</span>
                                <em>Fix: {ft.suggested_action}</em>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="bt-robustness-grid">
                        {robustnessData.tests.map((t: any) => (
                          <div key={t.id} className={`bt-rob-card ${t.passed ? 'is-pass' : 'is-fail'}`}>
                            <div className="bt-rob-card-top">
                              <h4>{t.label}</h4>
                              <span className={`bt-rob-badge ${t.passed ? 'pass' : 'fail'}`}>
                                {t.passed ? 'PASS' : 'FAIL'}
                              </span>
                            </div>
                            <div className="bt-rob-stats">
                              <span>Target: <strong>{t.threshold}</strong></span>
                              <span>Measured: <strong>{t.measured}</strong></span>
                            </div>
                            <p className="bt-rob-summary">{t.summary}</p>
                          </div>
                        ))}
                      </div>

                      {robustnessData.details && (
                        <div className="bt-rob-details-grid">
                          <div className="bt-rob-detail-box">
                            <h5>Cross-Symbol Peer Validation</h5>
                            <div className="bt-rob-mini-list">
                              {(robustnessData.details.cross_symbol_results || []).map((peer: any) => (
                                <div key={peer.symbol} className="bt-rob-mini-row">
                                  <span>{peer.symbol} ({peer.total_trades} trades)</span>
                                  <strong className={peer.total_return_pct >= 0 ? 'pos' : 'neg'}>
                                    {peer.total_return_pct >= 0 ? '+' : ''}{peer.total_return_pct}% (SR {peer.sharpe_ratio})
                                  </strong>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="bt-rob-detail-box">
                            <h5>Execution Delay Sensitivity (0 to +2 Bars)</h5>
                            <div className="bt-rob-mini-list">
                              {(robustnessData.details.delay_matrix || []).map((d: any, idx: number) => (
                                <div key={idx} className="bt-rob-mini-row">
                                  <span>Entry +{d.entry_delay} / Exit +{d.exit_delay}</span>
                                  <strong className={d.total_return_pct >= 0 ? 'pos' : 'neg'}>
                                    {d.total_return_pct >= 0 ? '+' : ''}{d.total_return_pct}% (SR {d.sharpe_ratio})
                                  </strong>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="bt-rob-detail-box">
                            <h5>Parameter Neighborhood ({robustnessData.details.param_key})</h5>
                            <div className="bt-rob-mini-list">
                              {(robustnessData.details.neighbor_results || []).map((nb: any, idx: number) => (
                                <div key={idx} className="bt-rob-mini-row">
                                  <span>{robustnessData.details.param_key} = {nb.param_value}</span>
                                  <strong className={nb.total_return_pct >= 0 ? 'pos' : 'neg'}>
                                    {nb.total_return_pct >= 0 ? '+' : ''}{nb.total_return_pct}% (SR {nb.sharpe_ratio})
                                  </strong>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      Click &ldquo;Run Robustness Battery&rdquo; to evaluate curve-fitting &amp; lookahead resilience across all 8 tests.
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Composed 1-Click Quantitative Strategy Presets Launchpad */}
          {!result && !loading && (
            <div style={{ marginTop: '28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Layers size={18} color="var(--accent-cyan)" />
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Curated Quantitative Strategy Presets
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>- Click any card to configure & launch simulation</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                {/* Preset 1: Donchian Turtle Trend */}
                <div
                  className="glass-card"
                  onClick={() => {
                    setSymbol("NIFTY 50");
                    setStrategyType("donchian");
                    setParamFast(20);
                    setParamSlow(10);
                    setStopLossPct(4);
                    setTargetPct(15);
                  }}
                  style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(0, 245, 212, 0.25)', transition: 'transform 160ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms ease, background-color 160ms ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span className="badge badge-success" style={{ fontSize: '10px' }}>TURTLE SYSTEM</span>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 700 }}>NIFTY 50</span>
                    </div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Donchian Channel Breakout (20/10)
                    </h4>
                    <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      Legendary Turtle Trend system: enters on 20-day high breakout, trails stop along 10-day low channel.
                    </p>
                  </div>
                  <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                    <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +15% · SL: -4%</span>
                    <span style={{ fontSize: '12px', color: 'var(--accent-cyan)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      Load Strategy <ArrowRight size={13} />
                    </span>
                  </div>
                </div>

                {/* Preset 2: Nifty 50 Golden Cross */}
                <div
                  className="glass-card"
                  onClick={() => {
                    setSymbol("RELIANCE");
                    setStrategyType("sma_cross");
                    setParamFast(20);
                    setParamSlow(50);
                    setStopLossPct(5);
                    setTargetPct(15);
                  }}
                  style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(255, 159, 28, 0.25)', transition: 'transform 160ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms ease, background-color 160ms ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span className="badge badge-warning" style={{ fontSize: '10px' }}>TREND FOLLOWING</span>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)', fontWeight: 700 }}>RELIANCE</span>
                    </div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                      SMA Golden Cross (20/50)
                    </h4>
                    <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      Long-term structural trend-riding system. Buys when the 20-day SMA crosses above the 50-day SMA.
                    </p>
                  </div>
                  <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                    <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +15% · SL: -5%</span>
                    <span style={{ fontSize: '12px', color: 'var(--accent-amber)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      Load Strategy <ArrowRight size={13} />
                    </span>
                  </div>
                </div>

                {/* Preset 3: BankNifty Fast Momentum */}
                <div
                  className="glass-card"
                  onClick={() => {
                    setSymbol("BANKNIFTY");
                    setStrategyType("ema_cross");
                    setParamFast(9);
                    setParamSlow(21);
                    setStopLossPct(4);
                    setTargetPct(10);
                  }}
                  style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(139, 92, 246, 0.25)', transition: 'transform 160ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms ease, background-color 160ms ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span className="badge badge-info" style={{ fontSize: '10px' }}>HIGH BETA MOMENTUM</span>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-violet)', fontWeight: 700 }}>BANKNIFTY</span>
                    </div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Fast EMA Crossover (9/21)
                    </h4>
                    <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      High-responsiveness exponential moving average system tailored for financial sector swings.
                    </p>
                  </div>
                  <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                    <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +10% · SL: -4%</span>
                    <span style={{ fontSize: '12px', color: 'var(--accent-violet)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      Load Strategy <ArrowRight size={13} />
                    </span>
                  </div>
                </div>

                {/* Preset 4: Supertrend Volatility Breakout */}
                <div
                  className="glass-card"
                  onClick={() => {
                    setSymbol("TCS");
                    setStrategyType("supertrend");
                    setParamFast(10);
                    setParamSlow(3);
                    setStopLossPct(4);
                    setTargetPct(10);
                  }}
                  style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(56, 189, 248, 0.25)', transition: 'transform 160ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms ease, background-color 160ms ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span className="badge badge-success" style={{ fontSize: '10px' }}>VOLATILITY BREAKOUT</span>
                      <span className="mono" style={{ fontSize: '11px', color: '#38bdf8', fontWeight: 700 }}>TCS</span>
                    </div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Supertrend ATR Filter (10, 3.0)
                    </h4>
                    <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      Adaptive Average True Range breakout engine with dynamic volatility trailing stops.
                    </p>
                  </div>
                  <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                    <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +10% · SL: -4%</span>
                    <span style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      Load Strategy <ArrowRight size={13} />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <ExternalCsvAnalyzerModal
        open={csvAnalyzerOpen}
        onClose={() => setCsvAnalyzerOpen(false)}
        defaultCapital={capital}
      />
    </main>
  );
}
