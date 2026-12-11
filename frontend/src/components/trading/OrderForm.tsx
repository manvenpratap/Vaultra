import { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAccounts } from '../../hooks/useAccounts';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import { placeOrder, fetchOrderMargins, fetchVirtualContractNote, fetchQuotes, fetchAmoStatus, fetchExposureCoach, calculatePositionSize, fetchEventCalendar, fetchEquitySafetyCheck, prefetchInstrumentAnalytics } from '../../utils/api';
import { getAmoWindowClientStatus, ClientAmoStatus } from '../../utils/marketHours';
import { OrderRequest } from '../../types';
import { formatCurrency, formatTargetUpsideSuffix } from '../../utils/formatters';
import { calculateProRataSplit, SplitResult } from '../../utils/orderSplit';
import { getSpotIndexMapping, TRADABLE_DEFAULT_SYMBOL } from '../../utils/indices';
import { 
  Zap, Info, CheckCircle2, AlertTriangle, Layers,
  Receipt, X, Clock, Plus, Minus, ArrowUpRight, 
  ArrowDownRight, RefreshCw, SlidersHorizontal
} from 'lucide-react';
import { FormValidationBadge, SuccessStateModal, SessionExpiredModal } from '../common/StateView';

const InstrumentDetailsModal = lazy(() =>
  import('../research/InstrumentDetailsModal').then(m => ({ default: m.InstrumentDetailsModal })),
);
import { OrderPreFlightModal, PreFlightInstruction } from '../common/OrderPreFlightModal';
import { TickerAutocomplete } from './TickerAutocomplete';
import { VaultRoutingPicker } from './VaultRoutingPicker';
import { OrderCostFooter } from './OrderCostFooter';
import { SORAuditLogDrawer } from './SORAuditLogDrawer';
import { BrokerChargesComparison } from '../research/BrokerChargesComparison';
import { playOrderFillSound, playOrderDispatchedSound, playRiskAlertSound } from '../../utils/soundService';
import './OrderForm.css';

export interface SetupMeta {
  target2?: number;
  score?: number;
  rr?: number;
  atrExt?: number;
  volSurge?: number;
  wick?: number;
  directive?: string;
  fno?: boolean;
}

export interface OrderFormProps {
  initialSymbol?: string;
  initialPrice?: number;
  availableSymbols?: string[];
  initialSide?: 'BUY' | 'SELL';
  initialTriggerPrice?: number;
  initialStopLoss?: number;
  initialTarget?: number;
  setupPattern?: string;
  setupMeta?: SetupMeta;
  onOrderExecuted?: (orderRecord: any) => void;
}

export function OrderForm({ 
  initialSymbol, 
  initialPrice,
  availableSymbols: _availableSymbols,
  initialSide,
  initialTriggerPrice,
  initialStopLoss,
  initialTarget,
  setupPattern,
  setupMeta,
  onOrderExecuted 
}: OrderFormProps) {
  const navigate = useNavigate();
  const { accounts, margins } = useAccounts();
  const { scope, selectedAccountId, activeAccount } = usePortfolioScope();
  const isSingleAccountMode = scope === 'individual' && selectedAccountId !== 'ALL';
  const singleAccount = useMemo(() => {
    if (!isSingleAccountMode) return null;
    return activeAccount || accounts.find(a => a.id === selectedAccountId || a.userId === selectedAccountId) || accounts[0] || null;
  }, [isSingleAccountMode, activeAccount, accounts, selectedAccountId]);

  const [symbol, setSymbol] = useState(initialSymbol || TRADABLE_DEFAULT_SYMBOL);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [showRoutingPanel, setShowRoutingPanel] = useState<boolean>(false);
  const [qty, setQty] = useState<number>(50);
  const [txType, setTxType] = useState<'BUY' | 'SELL'>(initialSide || 'BUY');
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT' | 'SL' | 'SL-M'>(
    initialTriggerPrice && initialTriggerPrice > 0 ? 'LIMIT' : 'MARKET'
  );
  const [product, setProduct] = useState<'CNC' | 'MIS' | 'NRML' | 'MTF'>('CNC');
  const [validity, setValidity] = useState<'DAY' | 'IOC' | 'TTL'>('DAY');
  const [validityTtl, setValidityTtl] = useState<number>(10);
  const [disclosedQty, setDisclosedQty] = useState<number | ''>('');
  const [useIceberg, setUseIceberg] = useState<boolean>(false);
  const [icebergLegs, setIcebergLegs] = useState<number>(2);
  const [marketProtectionMode, setMarketProtectionMode] = useState<'auto' | 'off' | 'custom'>('auto');
  const [marketProtectionPct, setMarketProtectionPct] = useState<number>(2);
  const [orderTag, setOrderTag] = useState<string>('');
  const [price, setPrice] = useState<number>(
    initialTriggerPrice && initialTriggerPrice > 0
      ? initialTriggerPrice
      : (initialPrice && initialPrice > 0 
          ? initialPrice 
          : ((initialSymbol || TRADABLE_DEFAULT_SYMBOL).toUpperCase().startsWith('NIFTY') ? 25044.65 : 2473.40))
  );
  const [triggerPrice, setTriggerPrice] = useState<number | ''>(
    initialTriggerPrice && initialTriggerPrice > 0 ? initialTriggerPrice : ''
  );

  const suggestedSetupQty = useMemo(() => {
    if (!setupPattern || !initialTriggerPrice || initialTriggerPrice <= 0) return null;
    const riskPerShare = initialStopLoss
      ? Math.max(1, Math.abs(initialTriggerPrice - initialStopLoss))
      : initialTriggerPrice * 0.025;
    const byRisk = Math.floor(2500 / riskPerShare);
    const byNotional = Math.floor(75000 / initialTriggerPrice);
    return Math.max(1, Math.min(byRisk || 1, byNotional || 1));
  }, [setupPattern, initialTriggerPrice, initialStopLoss]);

  useEffect(() => {
    if (initialSide) setTxType(initialSide);
    if (setupPattern) {
      setProduct(initialSide === 'SELL' ? 'MIS' : 'CNC');
    }
    if (suggestedSetupQty) {
      setQty(suggestedSetupQty);
    }
    if (initialTriggerPrice && initialTriggerPrice > 0) {
      setPrice(initialTriggerPrice);
      setTriggerPrice(initialTriggerPrice);
      setOrderType('LIMIT');
    }
  }, [initialSide, initialTriggerPrice, setupPattern, suggestedSetupQty]);
  
  const initialAmoStatus = useMemo(() => getAmoWindowClientStatus('EQUITY'), []);
  const [isAmo, setIsAmo] = useState<boolean>(initialAmoStatus.isAmoOpen);
  const [amoStatus, setAmoStatus] = useState<ClientAmoStatus>(initialAmoStatus);

  useEffect(() => {
    fetchAmoStatus('EQUITY')
      .then(res => {
        if (res) {
          setAmoStatus({
            isAmoOpen: res.is_amo_open,
            isWeekend: res.is_weekend,
            currentIstTime: res.current_ist_time,
            currentIstDate: res.current_ist_date,
            statusText: res.status_text,
            timingDescription: res.timing_description,
            segment: res.segment,
            windowStart: res.window_start,
            windowEnd: res.window_end
          });
        }
      })
      .catch(() => {});
  }, []);

  const spotIndexInfo = useMemo(() => getSpotIndexMapping(symbol), [symbol]);
  
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [isAllAccounts, setIsAllAccounts] = useState(true);
  const [loading, setLoading] = useState(false);
  const [pendingPreFlight, setPendingPreFlight] = useState<PreFlightInstruction | null>(null);
  const [toast, setToast] = useState<{msg: string, type: 'success'|'error'} | null>(null);
  const [selectedAnalyticsSymbol, setSelectedAnalyticsSymbol] = useState<string | null>(null);
  const [requiredMargin, setRequiredMargin] = useState<number | null>(null);
  const [marginSource, setMarginSource] = useState<string>('local_engine');
  const [chargesNote, setChargesNote] = useState<any | null>(null);
  const [showChargesModal, setShowChargesModal] = useState(false);
  const [chargesModalTab, setChargesModalTab] = useState<'note' | 'compare'>('note');
  const [marginLoading, setMarginLoading] = useState(false);
  const [isVaultsExpanded, setIsVaultsExpanded] = useState(false);
  const [autoSlice, setAutoSlice] = useState(false);
  const [routingMode, setRoutingMode] = useState<'SOR' | 'PRO_RATA' | 'SINGLE'>('SOR');
  const [showAuditDrawer, setShowAuditDrawer] = useState(false);
  const [sorAnalysis, setSorAnalysis] = useState<any | null>(null);
  const [exposureCoach, setExposureCoach] = useState<any | null>(null);
  const [optimalSizeHint, setOptimalSizeHint] = useState<{ shares: number; riskAmount: number; warnings: string[] } | null>(null);
  const [eventCollision, setEventCollision] = useState<string | null>(null);
  const [safetyShield, setSafetyShield] = useState<{
    safety_score: number;
    trap_risk_score: number;
    verdict: string;
    summary: string;
    flags?: Array<{ severity: string; code: string; detail: string }>;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchExposureCoach()
      .then((res) => {
        if (!cancelled && res) setExposureCoach(res);
      })
      .catch(() => {});
    fetchEventCalendar(10)
      .then((cal: any) => {
        if (cancelled || !cal) return;
        const events = cal?.upcoming_events || cal?.events || [];
        const highImpact = events.find((ev: any) => String(ev.impact || ev.severity || '').toUpperCase() === 'HIGH');
        if (highImpact) {
          setEventCollision(`${highImpact.title || highImpact.name || 'Macro Event'} (${highImpact.date || ''})`);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // ── 10 States Architecture Additions ───────────────────────────────────────
  // State 8: Session Expired & Draft Preservation
  const [sessionExpiredState, setSessionExpiredState] = useState<{
    isOpen: boolean;
    accountId: string;
    draft: any;
  }>({ isOpen: false, accountId: '', draft: null });

  // State 10: Celebratory Success Modal
  const [successModalData, setSuccessModalData] = useState<any | null>(null);

  // Auto-save in-flight draft to local vault memory
  useEffect(() => {
    if (symbol && qty > 0) {
      try {
        localStorage.setItem('vaultra_order_draft', JSON.stringify({
          symbol,
          qty,
          price,
          orderType,
          product,
          txType,
          timestamp: new Date().toISOString()
        }));
      } catch (e) {}
    }
  }, [symbol, qty, price, orderType, product, txType]);

  // Sync initial symbol & price if changed externally
  useEffect(() => {
    if (initialSymbol) {
      setSymbol(initialSymbol.toUpperCase());
    }
  }, [initialSymbol]);

  useEffect(() => {
    if (initialPrice && initialPrice > 0 && initialSymbol && symbol.toUpperCase() === initialSymbol.toUpperCase()) {
      setPrice(initialPrice);
    }
  }, [initialPrice, initialSymbol, symbol]);

  // When symbol changes, fetch current LTP if not matching initialSymbol
  useEffect(() => {
    if (!symbol) return;
    if (initialSymbol && symbol.toUpperCase() === initialSymbol.toUpperCase() && initialPrice && initialPrice > 0) {
      setPrice(initialPrice);
      return;
    }
    let isCurrent = true;
    fetchQuotes([symbol.toUpperCase()])
      .then(quotes => {
        if (!isCurrent) return;
        const q = quotes.find(item => item.symbol.toUpperCase() === symbol.toUpperCase() || item.symbol.toUpperCase().includes(symbol.toUpperCase()));
        if (q?.ltp && q.ltp > 0) {
          setPrice(q.ltp);
        }
      })
      .catch(() => {});
    return () => { isCurrent = false; };
  }, [symbol, initialSymbol, initialPrice]);

  // Global hotkeys for Buy/Sell toggling & Cmd+Enter Execution Dispatch
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 1. Hands-on-keyboard execution: Cmd+Enter / Ctrl+Enter submits order from anywhere
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        const submitBtn = document.querySelector<HTMLButtonElement>('.execute-order-btn:not(:disabled)');
        if (submitBtn) {
          submitBtn.click();
        }
        return;
      }

      // 2. Buy/Sell hotkeys [B] and [S] (only when not typing in inputs)
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') return;

      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        setTxType('BUY');
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setTxType('SELL');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Escape key listener for Charges Breakdown modal
  useEffect(() => {
    if (!showChargesModal) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowChargesModal(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [showChargesModal]);

  // Connected Active Accounts & Routing Target
  const activeAccounts = accounts.filter(a => a.status === 'connected');
  const targetAccounts = useMemo(() => {
    if (isSingleAccountMode && singleAccount) {
      return [singleAccount];
    }
    if (isAllAccounts) {
      return activeAccounts;
    }
    return activeAccounts.filter(a => selectedAccounts.includes(a.id));
  }, [isSingleAccountMode, singleAccount, isAllAccounts, activeAccounts, selectedAccounts]);

  // Current Estimated Price & Total Capital Value
  const effectivePrice = useMemo(() => {
    const symbolMatchesInitial = Boolean(initialSymbol && symbol.toUpperCase() === initialSymbol.toUpperCase());
    if (orderType === 'LIMIT' || orderType === 'SL') {
      return Number(price || (symbolMatchesInitial ? initialPrice : 0) || 1335.0);
    }
    if (symbolMatchesInitial && initialPrice && initialPrice > 0) {
      return Number(initialPrice);
    }
    if (price && price > 0) {
      return Number(price);
    }
    return symbol.toUpperCase().startsWith('NIFTY') ? 25044.65 : 1335.0;
  }, [orderType, price, initialPrice, initialSymbol, symbol]);
  const estTotalValue = Math.round(Number(qty || 0) * effectivePrice * 100) / 100;

  // Hamilton Pro-Rata Share Allocations
  const proRataAllocations: SplitResult[] = useMemo(() => {
    if (isSingleAccountMode && singleAccount) {
      return [{
        accountId: singleAccount.id,
        label: singleAccount.label,
        broker: singleAccount.broker,
        qty: Number(qty || 0),
        estValue: estTotalValue,
        weight: 1.0
      }];
    }
    return calculateProRataSplit(qty, targetAccounts, effectivePrice);
  }, [isSingleAccountMode, singleAccount, qty, estTotalValue, targetAccounts, effectivePrice]);

  // Margin & Virtual Contract Note Calculation
  useEffect(() => {
    if (!symbol || !qty || qty <= 0) {
      setRequiredMargin(null);
      setChargesNote(null);
      return;
    }

    let isMounted = true;
    const getMargin = async () => {
      setMarginLoading(true);
      try {
        const orderPayload = {
          exchange: 'NSE',
          tradingsymbol: symbol.toUpperCase(),
          transaction_type: txType,
          quantity: Number(qty),
          price: effectivePrice,
          product,
          order_type: orderType
        };
        const targetAccountId = isSingleAccountMode && singleAccount ? singleAccount.id : 'ALL';
        const [marginRes, noteRes] = await Promise.allSettled([
          fetchOrderMargins([orderPayload], targetAccountId),
          fetchVirtualContractNote([orderPayload], targetAccountId)
        ]);

        if (!isMounted) return;

        if (marginRes.status === 'fulfilled' && marginRes.value) {
          const res = marginRes.value;
          setMarginSource(res.source || 'local_engine');
          const total = res.data?.[0]?.total ?? res[0]?.total ?? res.data?.total ?? null;
          if (total !== null && Number(total) > 0) {
            setRequiredMargin(Number(total));
          } else {
            setRequiredMargin(null);
          }
        } else {
          setRequiredMargin(null);
          setMarginSource('local_engine');
        }

        if (noteRes.status === 'fulfilled' && noteRes.value) {
          const res = noteRes.value;
          const note = res.data?.[0] ?? res[0] ?? null;
          setChargesNote(note);
        } else {
          setChargesNote(null);
        }
      } catch (err) {
        if (isMounted) {
          setRequiredMargin(null);
          setChargesNote(null);
        }
      } finally {
        if (isMounted) setMarginLoading(false);
      }
    };

    const timer = setTimeout(getMargin, 300);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [symbol, qty, txType, orderType, product, effectivePrice, isSingleAccountMode, singleAccount]);

  // Stepper handlers
  const handleStepQty = (delta: number) => {
    setQty(prev => Math.max(1, prev + delta));
  };

  const handleAddQty = (amount: number) => {
    setQty(prev => Math.max(1, prev + amount));
  };

  const handleStepPrice = (delta: number) => {
    setPrice(prev => {
      const current = Number(prev) || initialPrice || 1000;
      return Math.max(0.05, Math.round((current + delta) * 100) / 100);
    });
  };

  const handleSnapToLTP = () => {
    if (initialPrice && initialPrice > 0) {
      setPrice(initialPrice);
    }
  };

  const executeOrder = async () => {
    if (!symbol || !qty || qty <= 0) return;
    if (spotIndexInfo) {
      setToast({
        msg: `${symbol} is a non-tradable spot index. Route orders to its Futures contract or ETF.`,
        type: 'error'
      });
      return;
    }

    setPendingPreFlight(null);
    setLoading(true);
    playOrderDispatchedSound();
    const resolvedVariety: OrderRequest['variety'] = isAmo ? 'amo' : (useIceberg ? 'iceberg' : 'regular');
    const resolvedMarketProtection =
      orderType === 'MARKET' || orderType === 'SL-M'
        ? (marketProtectionMode === 'auto' ? -1 : marketProtectionMode === 'off' ? 0 : Math.min(100, Math.max(1, Number(marketProtectionPct) || 2)))
        : undefined;
    const req: OrderRequest = {
      symbol: symbol.toUpperCase(),
      quantity: Number(qty),
      transactionType: txType,
      orderType,
      product,
      variety: resolvedVariety,
      is_amo: isAmo,
      validity,
      validity_ttl: validity === 'TTL' ? Math.max(1, Number(validityTtl) || 10) : undefined,
      disclosed_quantity: Number(disclosedQty) > 0 ? Number(disclosedQty) : undefined,
      iceberg_legs: useIceberg && !isAmo ? Math.min(50, Math.max(2, Number(icebergLegs) || 2)) : undefined,
      iceberg_quantity: useIceberg && !isAmo ? Math.max(1, Math.ceil(Number(qty) / Math.max(2, Number(icebergLegs) || 2))) : undefined,
      market_protection: resolvedMarketProtection,
      tag: orderTag.trim() ? orderTag.trim().slice(0, 20) : undefined,
      price: orderType === 'LIMIT' || orderType === 'SL' ? Number(price) : undefined,
      triggerPrice: orderType === 'SL' || orderType === 'SL-M' ? Number(triggerPrice) : undefined,
      accounts: routingMode === 'SOR'
        ? 'SOR'
        : (isSingleAccountMode && singleAccount ? [singleAccount.id] : (isAllAccounts ? 'ALL' : selectedAccounts)),
      autoslice: autoSlice,
      smart_route: routingMode === 'SOR',
      strategy_preference: 'BEST_EXECUTION'
    };

    try {
      const res = await placeOrder(req);
      const responses = res.responses || [];
      const rejectedResp = responses.find((r: any) => r.status === 'REJECTED');
      const successfulOrders = responses.filter((r: any) => r.status !== 'REJECTED');

      if (responses.length > 0 && successfulOrders.length === 0) {
        throw new Error(rejectedResp?.message || 'Order rejected by broker');
      }

      const executionRecord = {
        id: `ORD-${Date.now().toString().slice(-6)}`,
        time: new Date().toLocaleTimeString('en-US', { hour12: false }),
        symbol: symbol.toUpperCase(),
        txType,
        qty: Number(qty),
        orderType,
        product,
        estValue: estTotalValue,
        accountsCount: targetAccounts.length,
        status: 'EXECUTED',
        message: res.message || 'Multi-broker order dispatched successfully'
      };

      // State 10: Open Celebratory Success Modal
      playOrderFillSound();
      setSuccessModalData({
        orderId: executionRecord.id,
        symbol: symbol.toUpperCase(),
        quantity: Number(qty),
        price: effectivePrice,
        transactionType: txType,
        product,
        accountsExecutedCount: targetAccounts.length,
        totalDeployedValue: estTotalValue
      });

      // Clear local storage draft since trade was committed
      try { localStorage.removeItem('vaultra_order_draft'); } catch (e) {}

      setToast({ 
        msg: `Order ${executionRecord.id} executed successfully across ${executionRecord.accountsCount} vaults (${qty} shares of ${symbol})`, 
        type: 'success' 
      });
      
      if (onOrderExecuted) {
        onOrderExecuted(executionRecord);
      }
    } catch (err: any) {
      playRiskAlertSound();
      const errMsg = err?.message || '';
      // State 8: Detect broker session expiration or read-only token and auto-preserve draft
      if (errMsg.includes('401') || errMsg.toLowerCase().includes('session') || errMsg.toLowerCase().includes('token') || errMsg.toLowerCase().includes('unauthorized') || errMsg.toLowerCase().includes('read only')) {
        setSessionExpiredState({
          isOpen: true,
          accountId: targetAccounts[0]?.id || 'upstox_8588859886',
          draft: { symbol: symbol.toUpperCase(), qty, price: effectivePrice, orderType, product }
        });
        setToast({ msg: errMsg, type: 'error' });
      } else {
        setToast({ msg: errMsg || 'Order execution failed across broker endpoints', type: 'error' });
      }
    } finally {
      setLoading(false);
      setTimeout(() => setToast(null), 5000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symbol || !qty || qty <= 0) return;
    if (spotIndexInfo) {
      setToast({
        msg: `${symbol} is a non-tradable spot index. Route orders to its Futures contract or ETF.`,
        type: 'error'
      });
      return;
    }

    // Check if autoApprove is explicitly enabled in settings (defaults to requiring verification)
    const isAutoApprove = typeof window !== 'undefined' && localStorage.getItem('multitrader_auto_approve') === 'true';

    if (isAutoApprove) {
      executeOrder();
    } else {
      // Construct comprehensive pre-flight verification instruction
      const instruction: PreFlightInstruction = {
        type: 'PLACE',
        symbol: symbol.toUpperCase(),
        exchange: 'NSE',
        side: txType,
        orderType,
        product,
        variety: isAmo ? 'amo' : 'regular',
        is_amo: isAmo,
        price: orderType === 'LIMIT' || orderType === 'SL' ? Number(price) : undefined,
        triggerPrice: orderType === 'SL' || orderType === 'SL-M' ? Number(triggerPrice) : undefined,
        quantity: Number(qty),
        estTotalValue,
        requiredMargin: effectiveMargin || undefined,
        allocations: targetAccounts.map(a => {
          const alloc = proRataAllocations.find(p => p.accountId === a.id);
          return {
            accountId: a.id,
            label: a.label,
            broker: a.broker,
            qty: alloc ? alloc.qty : (isSingleAccountMode ? Number(qty) : Math.round(Number(qty) / Math.max(1, targetAccounts.length))),
            weight: isSingleAccountMode ? 1.0 : a.allocationWeight,
            estValue: alloc ? alloc.estValue : (isSingleAccountMode ? estTotalValue : (Number(qty) / Math.max(1, targetAccounts.length)) * effectivePrice),
            availableCash: margins[a.id]?.availableCash ?? a.cashBalance ?? 0
          };
        }),
        chargesBreakdown: activeNote?.charges ? {
          brokerage: activeNote.charges.brokerage,
          stt: activeNote.charges.stt,
          exchange_turnover_charge: activeNote.charges.exchange_turnover_charge,
          stamp_duty: activeNote.charges.stamp_duty,
          sebi_turnover_charge: activeNote.charges.sebi_turnover_charge,
          gst: activeNote.charges.gst,
          total: activeNote.charges.total
        } : undefined,
        sorRecommendation: routingMode === 'SOR' && sorAnalysis ? {
          recommendedRoute: sorAnalysis.recommended_route,
          strategyUsed: sorAnalysis.strategy_used,
          priceImprovement: sorAnalysis.price_improvement?.total_rupees,
          statutorySavings: sorAnalysis.statutory_differential?.net_savings_rupees,
          totalAdvantage: sorAnalysis.total_financial_advantage_rupees,
          latencyAdvantageMs: sorAnalysis.latency_differential_ms,
          reasoning: sorAnalysis.reasoning
        } : undefined
      };
      setPendingPreFlight(instruction);
    }
  };

  // Statutory charges calculation
  const fallbackBrokerage = product === 'CNC' ? 0.0 : Math.min(20.0, Math.round(estTotalValue * 0.0003 * 100) / 100);
  const fallbackStt = product === 'CNC' 
    ? Math.round(estTotalValue * 0.001 * 100) / 100 
    : (txType === 'SELL' ? Math.round(estTotalValue * 0.00025 * 100) / 100 : 0.0);
  const fallbackExch = Math.round(estTotalValue * 0.0000297 * 100) / 100;
  const fallbackStamp = txType === 'BUY' ? Math.round(estTotalValue * 0.00015 * 100) / 100 : 0.0;
  const fallbackSebi = Math.round(estTotalValue * 0.000001 * 100) / 100;
  const fallbackGst = Math.round((fallbackBrokerage + fallbackExch + fallbackSebi) * 0.18 * 100) / 100;
  const fallbackTotalCharges = Math.round((fallbackBrokerage + fallbackStt + fallbackExch + fallbackStamp + fallbackSebi + fallbackGst) * 100) / 100;
  const fallbackBE = Number(qty) > 0 ? Math.round((fallbackTotalCharges / Number(qty)) * 100) / 100 : 0.0;

  const activeNote = chargesNote || {
    tradingsymbol: symbol || 'STOCK',
    transaction_type: txType,
    turnover: estTotalValue,
    charges: {
      brokerage: fallbackBrokerage,
      stt: fallbackStt,
      exchange_turnover_charge: fallbackExch,
      stamp_duty: fallbackStamp,
      sebi_turnover_charge: fallbackSebi,
      gst: fallbackGst,
      total: fallbackTotalCharges
    },
    breakeven_points: fallbackBE
  };

  const fallbackMargin = Math.round(
    estTotalValue * (product === 'CNC' ? 1.0 : (product === 'MIS' ? 0.20 : 0.25)) * 100
  ) / 100;

  const effectiveMargin = (requiredMargin !== null && requiredMargin > 0) 
    ? requiredMargin 
    : fallbackMargin;

  // ── State 9: Real-time Field Validations ──────────────────────────────────
  const qtyError = useMemo(() => {
    if (qty <= 0) return { msg: 'Quantity must be at least 1 unit', fix: { label: 'Set to 1', onApply: () => setQty(1) } };
    if (qty > 50000) return { msg: 'Exceeds SEBI single order freeze limit (50,000 shares)', fix: { label: 'Slice to 50,000', onApply: () => setQty(50000) } };
    return null;
  }, [qty]);

  const priceWarning = useMemo(() => {
    if (orderType === 'LIMIT' || orderType === 'SL') {
      if (price <= 0) return { msg: 'Limit price must be greater than zero', fix: { label: 'Snap to LTP', onApply: handleSnapToLTP }, level: 'error' as const };
      if (initialPrice && initialPrice > 0 && price > initialPrice * 1.2) {
        return { msg: `Price is 20%+ above live LTP (near upper circuit ₹${(initialPrice * 1.2).toFixed(1)})`, level: 'warning' as const };
      }
      if (initialPrice && initialPrice > 0 && price < initialPrice * 0.8) {
        return { msg: `Price is 20%+ below live LTP (near lower circuit ₹${(initialPrice * 0.8).toFixed(1)})`, level: 'warning' as const };
      }
    }
    return null;
  }, [orderType, price, initialPrice]);

  const totalAvailableMargin = useMemo(() => {
    if (isSingleAccountMode && singleAccount) {
      const cash = margins[singleAccount.id]?.availableCash;
      if (cash !== undefined && cash !== null) return Number(cash);
      return Number(singleAccount.cashBalance || 0);
    }
    return targetAccounts.reduce((sum, a) => {
      const cash = margins[a.id]?.availableCash;
      if (cash !== undefined && cash !== null) return sum + Number(cash);
      return sum + Number(a.cashBalance || 0);
    }, 0);
  }, [isSingleAccountMode, singleAccount, targetAccounts, margins]);

  useEffect(() => {
    if (!symbol.trim() || effectivePrice <= 0 || spotIndexInfo) {
      setOptimalSizeHint(null);
      return;
    }
    let cancelled = false;
    const stopPrice = txType === 'SELL' ? effectivePrice * 1.03 : effectivePrice * 0.97;
    const capBasis = Math.max(totalAvailableMargin, effectivePrice * Math.max(qty, 1), 100000);
    calculatePositionSize({
      account_id: isSingleAccountMode && singleAccount ? singleAccount.id : undefined,
      symbol: symbol.trim(),
      entry_price: Number(effectivePrice.toFixed(2)),
      stop_loss: Number(stopPrice.toFixed(2)),
      account_capital: Math.round(capBasis),
      risk_pct: 1.5,
    })
      .then((res) => {
        if (!cancelled && res && typeof res.shares === 'number') {
          setOptimalSizeHint({
            shares: Math.max(1, res.shares),
            riskAmount: Math.round(res.risk_amount || 0),
            warnings: Array.isArray(res.warnings) ? res.warnings : [],
          });
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [symbol, effectivePrice, txType, totalAvailableMargin, isSingleAccountMode, singleAccount, spotIndexInfo]);

  useEffect(() => {
    const clean = symbol?.trim().toUpperCase();
    if (!clean || clean.length < 2) {
      setSafetyShield(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchEquitySafetyCheck(clean)
        .then((res) => {
          if (!cancelled && res && res.status === 'success' && typeof res.safety_score === 'number') {
            setSafetyShield(res);
          } else if (!cancelled) {
            setSafetyShield(null);
          }
        })
        .catch(() => { if (!cancelled) setSafetyShield(null); });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [symbol]);

  const marginWarning = useMemo(() => {
    if (effectiveMargin > totalAvailableMargin && totalAvailableMargin > 0) {
      const affordableQty = Math.max(1, Math.floor(totalAvailableMargin / (effectivePrice * (product === 'CNC' ? 1.0 : (product === 'MIS' ? 0.2 : 0.25)))));
      return {
        msg: `Margin shortfall: Required ₹${Math.round(effectiveMargin).toLocaleString('en-IN')} exceeds available ₹${Math.round(totalAvailableMargin).toLocaleString('en-IN')}`,
        fix: {
          label: `Fit to margin (${affordableQty} qty)`,
          onApply: () => setQty(affordableQty)
        }
      };
    }
    return null;
  }, [effectiveMargin, totalAvailableMargin, effectivePrice, product]);

  return (
    <div className={`order-form-container action-${txType.toLowerCase()}`}>
      {/* ── Optical Multi-Broker Laser Routing Beam ── */}
      {loading && (
        <div className="laser-routing-beam-track" aria-hidden="true">
          <div className="laser-routing-beam-pulse" />
        </div>
      )}

      {/* ── Top Header Toolbar: Unified Symbol Command & Buy/Sell Segmented Switcher ── */}
      <div className="order-header-toolbar">
        <div className="oht-left">
          <div className="oht-search-wrap">
            <TickerAutocomplete
              id="order-symbol-input"
              value={symbol}
              onChange={val => setSymbol(val)}
              onSelect={(sym, item) => {
                setSymbol(sym);
                if (item?.exchange === 'NFO' || item?.series === 'FUT' || item?.series === 'CE' || item?.series === 'PE') {
                  setProduct('NRML');
                  const lot = item.lot_size || item.lotSize;
                  if (lot && lot > 1) {
                    setQty(lot);
                  }
                }
              }}
              placeholder="Search ticker, future, or option..."
              size="compact"
            />
          </div>

          <div className="oht-ticker-meta">
            <span className={`oht-exchange mono ${spotIndexInfo ? 'index-warning' : ''}`}>
              {spotIndexInfo 
                ? `${spotIndexInfo.exchange} · INDEX (NON-TRADABLE)` 
                : symbol.startsWith('BSE:') 
                  ? 'BSE · A' 
                  : symbol.startsWith('NFO:') || symbol.endsWith('FUT') 
                    ? 'NFO · FUT' 
                    : symbol.endsWith('CE') || symbol.endsWith('PE') 
                      ? 'NFO · OPT' 
                      : 'NSE · EQ'}
            </span>

            {effectivePrice > 0 && (
              <div className="oht-ltp-pill mono">
                <span className="oht-ltp-label">LTP:</span>
                <strong className="oht-ltp-val">{formatCurrency(effectivePrice)}</strong>
              </div>
            )}

            <button
              type="button"
              className="btn-secondary oht-analytics-btn"
              onMouseEnter={() => prefetchInstrumentAnalytics(symbol)}
              onClick={() => setSelectedAnalyticsSymbol(symbol)}
              title={`Inspect fundamentals and technical ratings for ${symbol}`}
            >
              <Info size={12} color="var(--accent-cyan)" />
              <span>Analytics</span>
            </button>
          </div>
        </div>

        <div className="oht-right">
          <button
            type="button"
            className={`order-mode-toggle-btn ${showAdvanced ? 'active' : ''}`}
            onClick={() => setShowAdvanced(!showAdvanced)}
            title={showAdvanced ? 'Switch to clean Simple ticket' : 'Show quick chips, SL/SL-M, and AMO options'}
            aria-pressed={showAdvanced}
          >
            <SlidersHorizontal size={12} />
            <span>{showAdvanced ? 'Simple' : 'Advanced'}</span>
          </button>

          <div className="tx-toggle-tactile">
            <button 
              type="button" 
              className={`tx-toggle-btn buy ${txType === 'BUY' ? 'active' : ''}`}
              onClick={() => setTxType('BUY')}
              aria-pressed={txType === 'BUY'}
              title="Buy [B]"
            >
              <ArrowUpRight size={14} />
              <span>Buy</span>
              <span className="mono key-hint">[B]</span>
            </button>
            <button 
              type="button" 
              className={`tx-toggle-btn sell ${txType === 'SELL' ? 'active' : ''}`}
              onClick={() => setTxType('SELL')}
              aria-pressed={txType === 'SELL'}
              title="Sell [S]"
            >
              <ArrowDownRight size={14} />
              <span>Sell</span>
              <span className="mono key-hint">[S]</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Inbound Exhaustion Reversal / Algo Setup Intelligence Card ── */}
      {setupPattern && (
        <div className="inbound-setup-banner">
          <div className="inbound-setup-top">
            <div className="inbound-setup-badge">
              <Zap size={13} className="text-cyan" />
              <span>ALGO SETUP: {setupPattern.replace(/_/g, ' ')}</span>
              {setupMeta?.score !== undefined && (
                <span className="inbound-setup-score mono">Score {setupMeta.score}</span>
              )}
            </div>
            <div className="inbound-setup-action-pill mono">
              AUTO-SUGGESTED: {initialSide === 'SELL' ? 'SHORT SELL (MIS)' : 'BUY LONG (CNC)'} &middot; {suggestedSetupQty ?? qty} SH
              {setupMeta?.rr ? ` · 1:${setupMeta.rr} R:R` : ''}
            </div>
          </div>

          <div className="inbound-setup-levels mono">
            {initialTriggerPrice && <span>Trigger: ₹{initialTriggerPrice.toLocaleString('en-IN')}</span>}
            {initialStopLoss && <span className="text-rose">• Invalidation SL: ₹{initialStopLoss.toLocaleString('en-IN')}</span>}
            {initialTarget && (
              <span className="text-emerald">
                • Target 1: ₹{initialTarget.toLocaleString('en-IN')}
                {formatTargetUpsideSuffix(initialTarget, initialTriggerPrice || effectivePrice, null, initialSide)}
              </span>
            )}
            {setupMeta?.target2 && (
              <span className="text-emerald">
                • Target 2: ₹{setupMeta.target2.toLocaleString('en-IN')}
                {formatTargetUpsideSuffix(setupMeta.target2, initialTriggerPrice || effectivePrice, null, initialSide)}
              </span>
            )}
            {initialTriggerPrice && initialStopLoss && (
              <span style={{ color: 'var(--text-muted)' }}>
                • Est. Risk: ₹{Math.round(Math.abs(initialTriggerPrice - initialStopLoss) * qty).toLocaleString('en-IN')}
              </span>
            )}
          </div>

          <div className="inbound-setup-thesis">
            {setupPattern === 'CLIMAX_TOP' ? (
              <>
                <strong>Why this trade benefits you:</strong> Price is overextended{' '}
                {setupMeta?.atrExt ? `${setupMeta.atrExt}x ATR` : 'parabolically'} above its 20 EMA on{' '}
                {setupMeta?.volSurge ? `${setupMeta.volSurge}x` : 'heavy'} volume with a{' '}
                {setupMeta?.wick ? `${setupMeta.wick}%` : 'sharp'} upper rejection wick, signaling buyer exhaustion.
                Shorting below trigger (MIS intraday{setupMeta?.fno ? ' or F&O puts/futures for overnight' : ''}) captures
                a fast mean-reversion snapback with a tight stop above the climax high.
              </>
            ) : setupPattern === 'WASHOUT_BOTTOM' ? (
              <>
                <strong>Why this trade benefits you:</strong> Price flushed{' '}
                {setupMeta?.atrExt ? `${setupMeta.atrExt}x ATR` : 'sharply'} below its 20 EMA on{' '}
                {setupMeta?.volSurge ? `${setupMeta.volSurge}x` : 'capitulation'} volume with a{' '}
                {setupMeta?.wick ? `${setupMeta.wick}%` : 'strong'} lower absorption wick, signaling institutional support.
                Entering above trigger captures the rebound with defined risk below the washout low.
              </>
            ) : (
              setupMeta?.directive || 'Algorithmic setup pre-loaded with trigger, invalidation stop-loss, and risk-capped quantity.'
            )}
          </div>
        </div>
      )}

      {/* ── Spot Index Non-Tradable Warning & Smart Conversion ── */}
      {spotIndexInfo && (
        <div className="non-tradable-index-banner" role="alert">
          <div className="ntib-top">
            <div className="ntib-icon-wrap">
              <AlertTriangle size={16} color="#ffab00" />
            </div>
            <div className="ntib-content">
              <div className="ntib-title">
                <strong>{spotIndexInfo.name}</strong> is a non-tradable spot index
              </div>
              <div className="ntib-desc">
                Spot benchmark indices cannot be bought or sold directly. Select an active derivative contract or liquid cash ETF:
              </div>
            </div>
          </div>
          <div className="ntib-actions">
            <button
              type="button"
              className="ntib-switch-btn future"
              onClick={() => {
                setSymbol(spotIndexInfo.future);
                setProduct('NRML');
                setQty(spotIndexInfo.lotSize);
              }}
              title={`Switch to active Futures contract ${spotIndexInfo.future} (Lot: ${spotIndexInfo.lotSize})`}
            >
              <Zap size={13} />
              <span>Switch to <strong>{spotIndexInfo.future}</strong> (Futures · Lot {spotIndexInfo.lotSize})</span>
            </button>
            {spotIndexInfo.etf && (
              <button
                type="button"
                className="ntib-switch-btn etf"
                onClick={() => {
                  setSymbol(spotIndexInfo.etf!);
                  setProduct('CNC');
                  setQty(10);
                }}
                title={`Switch to cash ETF ${spotIndexInfo.etf} (${spotIndexInfo.etfName})`}
              >
                <Layers size={13} />
                <span>Switch to <strong>{spotIndexInfo.etf}</strong> (Cash ETF · CNC)</span>
              </button>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="order-form-body">
        {/* ── Form Row 1: Quantity & Price / Market Execution with Height Parity ── */}
        <div className="form-grid grid-cols-2">
          {/* Quantity with Precision Stepper */}
          <div className="form-group">
            <div className="form-group-label">
              <span>Quantity</span>
              <span className="label-val mono">
                Est. {formatCurrency(estTotalValue)}
              </span>
            </div>

            <div className="stepper-input-group">
              <button 
                type="button" 
                className="stepper-btn minus" 
                onClick={() => handleStepQty(-1)}
                title="Decrease quantity by 1"
                aria-label="Decrease quantity by 1"
              >
                <Minus size={13} />
              </button>
              <input 
                type="number" 
                value={qty} 
                onChange={e => setQty(Math.max(1, Number(e.target.value)))} 
                placeholder="0"
                className="mono stepper-input-field"
                required 
                min="1"
              />
              <button 
                type="button" 
                className="stepper-btn plus" 
                onClick={() => handleStepQty(1)}
                title="Increase quantity by 1"
                aria-label="Increase quantity by 1"
              >
                <Plus size={13} />
              </button>
            </div>

            {/* Quick lots chips: Advanced Mode Only */}
            {showAdvanced && (
            <div className="quick-lots-grid">
              {[10, 25, 50, 100, 500].map(val => (
                <button
                  key={val}
                  type="button"
                  className="quick-lot-chip mono"
                  onClick={() => handleAddQty(val)}
                  title={`Add ${val} shares`}
                >
                  +{val}
                </button>
              ))}
              <button
                type="button"
                className="quick-lot-chip reset mono"
                onClick={() => setQty(1)}
                title="Reset quantity to 1"
              >
                ×1
              </button>
            </div>
            )}

            {qtyError && (
              <FormValidationBadge
                message={qtyError.msg}
                level="error"
                quickFix={qtyError.fix}
              />
            )}
          </div>

          {/* Price / Market Execution Column */}
          <div className="form-group">
            {orderType === 'MARKET' || orderType === 'SL-M' ? (
              <div className="market-fill-card">
                <div className="form-group-label">
                  <span>Execution Type</span>
                </div>
                <div className="market-fill-inner">
                  <div className="mfi-top">
                    <Zap size={14} color="var(--accent-cyan)" />
                    <span className="mfi-title">Market Execution</span>
                    <span className="mfi-sub mono">~{formatCurrency(effectivePrice)}</span>
                  </div>
                  <div className="mfi-badges-row">
                    <span className="mfi-badge mono">Instant Best LTP</span>
                    <span className="mfi-badge mono">Zero Slippage Route</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="limit-price-card">
                <div className="form-group-label">
                  <span>Limit price (₹)</span>
                  {initialPrice && initialPrice > 0 && (
                    <button 
                      type="button" 
                      className="snap-ltp-link mono" 
                      onClick={handleSnapToLTP}
                      title="Snap price to current live market LTP"
                    >
                      Snap LTP ({formatCurrency(initialPrice)})
                    </button>
                  )}
                </div>

                <div className="price-input-wrapper">
                  <input 
                    type="number" 
                    step="0.05"
                    value={price} 
                    onChange={e => setPrice(Number(e.target.value))} 
                    className="mono price-input-field"
                    placeholder="0.00"
                    required
                  />
                  <div className="price-stepper-btns">
                    <button type="button" onClick={() => handleStepPrice(0.50)} className="price-mini-step mono">+0.50</button>
                    <button type="button" onClick={() => handleStepPrice(-0.50)} className="price-mini-step mono">-0.50</button>
                  </div>
                </div>

                {/* Quick price adjust strip: Advanced Mode Only */}
                {showAdvanced && (
                <div className="quick-lots-grid">
                  {[-1.0, -0.5, 0.5, 1.0].map(val => (
                    <button
                      key={val}
                      type="button"
                      className="quick-lot-chip mono"
                      onClick={() => handleStepPrice(val)}
                      title={`${val > 0 ? '+' : ''}${val.toFixed(2)}`}
                    >
                      {val > 0 ? `+${val.toFixed(2)}` : val.toFixed(2)}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="quick-lot-chip snap mono"
                    onClick={handleSnapToLTP}
                    title="Snap limit price to live LTP"
                  >
                    Snap LTP
                  </button>
                </div>
                )}

                {priceWarning && (
                  <FormValidationBadge
                    message={priceWarning.msg}
                    level={priceWarning.level}
                    quickFix={(priceWarning as any).fix}
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Form Row 2: Product, Order Type & Optional Window Controls ── */}
        <div className={`form-grid ${showAdvanced || isAmo ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {/* Product Segmented Control */}
          <div className="form-group">
            <label className="form-group-label">Product</label>
            <div className="segmented-pill-group" role="radiogroup" aria-label="Product Type">
              {((showAdvanced || product === 'MTF')
                ? (['CNC', 'MIS', 'NRML', 'MTF'] as const)
                : (['CNC', 'MIS', 'NRML'] as const)
              ).map(p => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={product === p}
                  className={`segmented-pill-btn ${product === p ? 'active' : ''}`}
                  onClick={() => setProduct(p)}
                  title={
                    p === 'CNC' ? 'Delivery (CNC)' :
                    p === 'MIS' ? 'Intraday (MIS)' :
                    p === 'NRML' ? 'Derivatives (NRML)' :
                    'Margin Trading Facility (MTF)'
                  }
                >
                  <span className="pill-label-short">{p}</span>
                  <span className="pill-label-long">
                    {p === 'CNC' ? 'Delivery' : p === 'MIS' ? 'Intraday' : p === 'NRML' ? 'Derivatives' : 'MTF'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Order Type Segmented Control */}
          <div className="form-group">
            <label className="form-group-label">Order type</label>
            <div className="segmented-pill-group" role="radiogroup" aria-label="Order Execution Type">
              {((showAdvanced || orderType === 'SL' || orderType === 'SL-M')
                ? (['MARKET', 'LIMIT', 'SL', 'SL-M'] as const)
                : (['MARKET', 'LIMIT'] as const)
              ).map(ot => (
                <button
                  key={ot}
                  type="button"
                  role="radio"
                  aria-checked={orderType === ot}
                  className={`segmented-pill-btn ${orderType === ot ? 'active' : ''}`}
                  onClick={() => setOrderType(ot)}
                >
                  {ot}
                </button>
              ))}
            </div>
          </div>

          {/* Execution Window / AMO Control (Advanced or active AMO) */}
          {(showAdvanced || isAmo) && (
          <div className="form-group">
            <label className="form-group-label">Window</label>
            <div className="segmented-pill-group" role="radiogroup" aria-label="Order Window">
              <button
                type="button"
                role="radio"
                aria-checked={!isAmo}
                className={`segmented-pill-btn ${!isAmo ? 'active' : ''}`}
                onClick={() => setIsAmo(false)}
              >
                Regular
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={isAmo}
                className={`segmented-pill-btn ${isAmo ? 'active' : ''}`}
                onClick={() => setIsAmo(true)}
              >
                AMO
              </button>
            </div>
          </div>
          )}
        </div>

        {isAmo && (
          <div className="amo-timing-banner" style={{ marginTop: '4px', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Clock size={13} style={{ flexShrink: 0 }} />
              <span>{amoStatus.timingDescription}</span>
            </div>
            <span className={`amo-status-badge ${amoStatus.isAmoOpen ? 'open' : 'closed'}`} style={{ fontSize: '10.5px', padding: '2px 7px', flexShrink: 0 }}>
              <span className="amo-pulse-dot" />
              {amoStatus.isAmoOpen ? (amoStatus.isWeekend ? 'Weekend AMO' : 'AMO Active') : 'Live Market'}
            </span>
          </div>
        )}

        {/* Intraday Advisory Banner */}
        {product === 'MIS' && (
          <div className="intraday-advisory-pill">
            <Clock size={13} style={{ flexShrink: 0 }} />
            <span>Intraday MIS positions auto square-off at 3:15 PM IST. Unclosed positions will be liquidated by broker risk engine.</span>
          </div>
        )}

        {/* Derivatives (NRML) Advisory Banner */}
        {product === 'NRML' && (() => {
          const upperSym = symbol.trim().toUpperCase();
          const isFnoContract =
            upperSym.startsWith('NFO:') ||
            upperSym.startsWith('BFO:') ||
            upperSym.endsWith('FUT') ||
            upperSym.endsWith('CE') ||
            upperSym.endsWith('PE');
          return (
            <div
              className="intraday-advisory-pill"
              style={isFnoContract ? {
                background: 'color-mix(in srgb, var(--accent-cyan) 10%, transparent)',
                borderColor: 'color-mix(in srgb, var(--accent-cyan) 32%, transparent)',
                color: 'var(--accent-cyan)',
              } : undefined}
            >
              <AlertTriangle size={13} style={{ flexShrink: 0 }} />
              <span>
                {isFnoContract
                  ? 'NRML Overnight F&O Carry · Exchange SPAN + Exposure margin applies. Lot-sized execution enabled.'
                  : `Derivatives (NRML) is for Futures & Options contracts. Search an F&O contract (e.g. NIFTY26DECFUT) above or switch to Delivery (CNC) / Intraday (MIS) for ${upperSym || 'equity'}.`}
              </span>
            </div>
          );
        })()}

        {/* Stop Loss Trigger Price */}
        {(orderType === 'SL' || orderType === 'SL-M') && (
          <div className="form-group sl-trigger-row">
            <label className="form-group-label" style={{ color: 'var(--color-accent-2)' }}>
              Trigger price (₹): Order arms on exchange when market ticks here
            </label>
            <input 
              type="number" 
              step="0.05"
              value={triggerPrice} 
              onChange={e => setTriggerPrice(Number(e.target.value))} 
              className="mono price-input-field"
              placeholder="e.g. 1330.00"
              required
            />
          </div>
        )}

        {/* ── Advanced Kite Connect v3 Options (Validity, Iceberg, Disclosed, Market Protection, Tag) ── */}
        {showAdvanced && (
          <div
            className="kite-advanced-options-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: '10px',
              padding: '10px',
              borderRadius: '8px',
              marginBottom: '10px',
            }}
          >
            {/* Validity */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-group-label">Validity</label>
              <div className="segmented-pill-group" role="radiogroup" aria-label="Order Validity">
                {(['DAY', 'IOC', 'TTL'] as const).map(v => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={validity === v}
                    className={`segmented-pill-btn ${validity === v ? 'active' : ''}`}
                    onClick={() => setValidity(v)}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            {validity === 'TTL' && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-group-label">TTL (Minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={validityTtl}
                  onChange={e => setValidityTtl(Math.max(1, Number(e.target.value)))}
                  className="mono price-input-field"
                />
              </div>
            )}

            {/* Disclosed Quantity */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-group-label">Disclosed Qty</label>
              <input
                type="number"
                min={0}
                value={disclosedQty}
                onChange={e => setDisclosedQty(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))}
                className="mono price-input-field"
                placeholder="Optional (0 = none)"
              />
            </div>

            {/* Iceberg Order */}
            {!isAmo && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <label className="form-group-label" style={{ marginBottom: 0 }}>Iceberg Split</label>
                  <button
                    type="button"
                    className={`segmented-pill-btn ${useIceberg ? 'active' : ''}`}
                    style={{ padding: '2px 8px', fontSize: '10.5px' }}
                    onClick={() => setUseIceberg(v => !v)}
                  >
                    {useIceberg ? 'ON' : 'OFF'}
                  </button>
                </div>
                {useIceberg ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="number"
                      min={2}
                      max={50}
                      value={icebergLegs}
                      onChange={e => setIcebergLegs(Math.min(50, Math.max(2, Number(e.target.value))))}
                      className="mono price-input-field"
                      title="Iceberg legs (2-50)"
                    />
                    <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {Math.max(1, Math.ceil(Number(qty) / Math.max(2, icebergLegs)))}/leg
                    </span>
                  </div>
                ) : (
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', paddingTop: '6px' }}>
                    Split large orders (2–50 legs)
                  </div>
                )}
              </div>
            )}

            {/* Market Protection for MARKET / SL-M */}
            {(orderType === 'MARKET' || orderType === 'SL-M') && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-group-label">Market Protection</label>
                <div className="segmented-pill-group">
                  <button
                    type="button"
                    className={`segmented-pill-btn ${marketProtectionMode === 'auto' ? 'active' : ''}`}
                    onClick={() => setMarketProtectionMode('auto')}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    className={`segmented-pill-btn ${marketProtectionMode === 'off' ? 'active' : ''}`}
                    onClick={() => setMarketProtectionMode('off')}
                  >
                    Off
                  </button>
                  <button
                    type="button"
                    className={`segmented-pill-btn ${marketProtectionMode === 'custom' ? 'active' : ''}`}
                    onClick={() => setMarketProtectionMode('custom')}
                  >
                    %
                  </button>
                </div>
                {marketProtectionMode === 'custom' && (
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={marketProtectionPct}
                    onChange={e => setMarketProtectionPct(Math.min(100, Math.max(1, Number(e.target.value))))}
                    className="mono price-input-field"
                    style={{ marginTop: '6px' }}
                    placeholder="1-100%"
                  />
                )}
              </div>
            )}

            {/* Order Tag */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-group-label">Order Tag</label>
              <input
                type="text"
                maxLength={20}
                value={orderTag}
                onChange={e => setOrderTag(e.target.value)}
                className="mono price-input-field"
                placeholder="Max 20 chars"
              />
            </div>
          </div>
        )}

        {/* ── Form Row 3: Compact Multi-Vault Routing Summary + Expandable Split Drawer ── */}
        <VaultRoutingPicker
          isSingleAccountMode={isSingleAccountMode}
          singleAccount={singleAccount}
          activeAccounts={activeAccounts}
          targetAccounts={targetAccounts}
          routingMode={routingMode}
          setRoutingMode={setRoutingMode}
          isAllAccounts={isAllAccounts}
          setIsAllAccounts={setIsAllAccounts}
          selectedAccounts={selectedAccounts}
          setSelectedAccounts={setSelectedAccounts}
          autoSlice={autoSlice}
          setAutoSlice={setAutoSlice}
          showPanel={showRoutingPanel}
          setShowPanel={setShowRoutingPanel}
          isVaultsExpanded={isVaultsExpanded}
          setIsVaultsExpanded={setIsVaultsExpanded}
          proRataAllocations={proRataAllocations}
          symbol={symbol}
          qty={qty}
          txType={txType}
          product={product}
          orderType={orderType}
          price={price}
          onOpenAuditLogs={() => setShowAuditDrawer(true)}
          onAnalysisUpdate={setSorAnalysis}
        />

        {/* ── Compact 1-Line Margin & Charges Summary ── */}
        <OrderCostFooter
          marginLoading={marginLoading}
          effectiveMargin={effectiveMargin}
          totalAvailableMargin={totalAvailableMargin}
          marginSource={marginSource}
          chargesTotal={activeNote.charges?.total ?? 0}
          chargesBreakdown={activeNote.charges}
          onOpenChargesModal={() => setShowChargesModal(true)}
        />

        {/* ── Execution Action Button ── */}
        <div className="execute-btn-wrap">
          <button 
            type="submit" 
            className={`execute-order-btn ${txType.toLowerCase()} ${spotIndexInfo ? 'disabled-blocked' : ''}`}
            disabled={loading || targetAccounts.length === 0 || Boolean(spotIndexInfo)}
          >
            {loading ? (
              <>
                <RefreshCw size={15} className="spin-icon" />
                <span>
                  {isSingleAccountMode && singleAccount 
                    ? `Routing order to ${singleAccount.label}…`
                    : `Routing orders across ${targetAccounts.length} broker vaults…`}
                </span>
              </>
            ) : spotIndexInfo ? (
              <div className="eob-main">
                <AlertTriangle size={15} />
                <span>Non-Tradable Index · Switch to Future/ETF Above</span>
              </div>
            ) : (
              <>
                <div className="eob-main">
                  <Zap size={15} />
                  <span>
                    Execute {txType} {qty} shares ({formatCurrency(estTotalValue)})
                    {isSingleAccountMode && singleAccount ? ` · ${singleAccount.label}` : ''}
                  </span>
                </div>
              </>
            )}
          </button>
          {!loading && !spotIndexInfo && (
            <div className="execute-shortcut-hint" aria-hidden="true">
              <kbd className="kbd-pill">⌘</kbd> + <kbd className="kbd-pill">Enter</kbd> to execute
            </div>
          )}
        </div>

        {targetAccounts.length === 0 && (
          <FormValidationBadge
            message="No broker vaults armed. Select at least one account to route orders."
            level="warning"
            quickFix={{
              label: "Arm all vaults",
              onApply: () => {
                setIsAllAccounts(true);
                setSelectedAccounts(activeAccounts.map(a => a.id));
              }
            }}
          />
        )}

        {marginWarning && (
          <FormValidationBadge
            message={marginWarning.msg}
            level="warning"
            quickFix={marginWarning.fix}
          />
        )}

        {(exposureCoach || optimalSizeHint || eventCollision || safetyShield) && (
          <div className="order-discipline-gate" role="status" aria-label="Pre-Trade Risk & Discipline Gate">
            {exposureCoach && (
              <span className={`odg-pill ${exposureCoach.global_posture === 'CAPITAL_PRESERVATION' ? 'warn' : 'ok'}`}>
                Circuit: {exposureCoach.global_posture?.replace(/_/g, ' ') || 'ARMED'} ({exposureCoach.max_equity_pct ?? 100}% Cap)
              </span>
            )}
            {safetyShield && (
              <span
                className={`odg-pill ${
                  safetyShield.verdict === 'HIGH_RISK_TRAP' ? 'danger' : safetyShield.verdict === 'CAUTION' ? 'warn' : 'ok'
                }`}
                data-tooltip={
                  safetyShield.flags && safetyShield.flags.length > 0
                    ? safetyShield.flags.map((f) => f.detail).join(' | ')
                    : safetyShield.summary
                }
              >
                Shield: {safetyShield.verdict.replace(/_/g, ' ')} ({safetyShield.safety_score}/100)
              </span>
            )}
            {optimalSizeHint && (
              <button
                type="button"
                className="odg-pill action mono"
                onClick={() => setQty(optimalSizeHint.shares)}
                title="Click to size quantity for 1.5% capital risk at 3% stop distance"
              >
                ATR/Risk Fit: {optimalSizeHint.shares} SH (₹{optimalSizeHint.riskAmount.toLocaleString('en-IN')})
              </button>
            )}
            {eventCollision && (
              <span className="odg-pill warn" title="High-impact exchange expiry or macro event within 10-day holding window">
                Event Collision: {eventCollision}
              </span>
            )}
          </div>
        )}

        {/* Real-time Order Placement Toast */}
        {toast && (
          <div className={`order-status-toast ${toast.type}`}>
            {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            <span>{toast.msg}</span>
          </div>
        )}
      </form>

      {/* Fundamental & Technical Details Modal */}
      {selectedAnalyticsSymbol && (
        <Suspense fallback={null}>
          <InstrumentDetailsModal
            symbol={selectedAnalyticsSymbol}
            onClose={() => setSelectedAnalyticsSymbol(null)}
          />
        </Suspense>
      )}

      {/* Kite Virtual Contract Note Breakdown Modal (Portal to body to prevent clipping) */}
      {showChargesModal && activeNote && typeof document !== 'undefined' && createPortal(
        <div 
          className="charges-modal-backdrop" 
          onClick={() => setShowChargesModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="charges-dialog-title"
        >
          <div role="presentation" className="contract-note-dialog charges-modal-dialog" onClick={e => e.stopPropagation()}>
            <div className="charges-modal-header">
              <div className="cmh-title-group">
                <div className="cmh-icon-box">
                  <Receipt size={16} />
                </div>
                <div>
                  <h3 id="charges-dialog-title" className="cmh-title">Virtual Contract Note</h3>
                  <span className="cmh-subtitle">April 2026 Statutory levies &amp; 5-Broker fee schedule</span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <div style={{ display: 'flex', background: 'rgba(255,255,255,0.05)', borderRadius: '6px', padding: '2px' }}>
                  <button
                    type="button"
                    style={{
                      padding: '4px 8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      borderRadius: '4px',
                      border: 'none',
                      background: chargesModalTab === 'note' ? 'var(--bg-card)' : 'transparent',
                      color: chargesModalTab === 'note' ? 'var(--text-main)' : 'var(--text-muted)',
                      cursor: 'pointer'
                    }}
                    onClick={() => setChargesModalTab('note')}
                  >
                    Itemized Note
                  </button>
                  <button
                    type="button"
                    style={{
                      padding: '4px 8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      borderRadius: '4px',
                      border: 'none',
                      background: chargesModalTab === 'compare' ? 'var(--bg-card)' : 'transparent',
                      color: chargesModalTab === 'compare' ? 'var(--accent-cyan)' : 'var(--text-muted)',
                      cursor: 'pointer'
                    }}
                    onClick={() => setChargesModalTab('compare')}
                  >
                    5-Broker Comparison
                  </button>
                </div>

                <button 
                  type="button"
                  className="charges-modal-close" 
                  onClick={() => setShowChargesModal(false)}
                  aria-label="Close charges breakdown"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="charges-modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              {chargesModalTab === 'compare' ? (
                <BrokerChargesComparison
                  initialSegment={
                    product === 'CNC' 
                      ? 'delivery' 
                      : product === 'MIS' 
                        ? 'intraday' 
                        : (symbol.toUpperCase().includes('CE') || symbol.toUpperCase().includes('PE')) 
                          ? 'options' 
                          : 'futures'
                  }
                  initialBuyPrice={effectivePrice || 100}
                  initialSellPrice={(effectivePrice || 100) * 1.01}
                  initialQty={qty || 1}
                />
              ) : (
                <>
                  {/* Summary Band */}
                  <div className="charges-summary-band">
                    <div className="csb-col">
                      <span className="csb-label">Instrument</span>
                      <span className="csb-val mono">{activeNote.tradingsymbol} · {activeNote.transaction_type}</span>
                    </div>
                    <div className="csb-col right">
                      <span className="csb-label">Estimated turnover</span>
                      <span className="csb-val mono">{formatCurrency(activeNote.turnover)}</span>
                    </div>
                  </div>

                  {/* Itemized charges table */}
                  <div className="charges-table">
                    <div className="charge-row">
                      <span className="charge-name">Brokerage</span>
                      <span className="charge-value mono">{formatCurrency(activeNote.charges?.brokerage ?? 0)}</span>
                    </div>
                    <div className="charge-row">
                      <span className="charge-name">Securities Transaction Tax (STT - 2026)</span>
                      <span className="charge-value mono">{formatCurrency(activeNote.charges?.stt ?? 0)}</span>
                    </div>
                    <div className="charge-row">
                      <span className="charge-name">Exchange Turnover Charge</span>
                      <span className="charge-value mono">{formatCurrency(activeNote.charges?.exchange_turnover_charge ?? 0)}</span>
                    </div>
                    <div className="charge-row">
                      <span className="charge-name">Stamp Duty</span>
                      <span className="charge-value mono">{formatCurrency(activeNote.charges?.stamp_duty ?? 0)}</span>
                    </div>
                    <div className="charge-row">
                      <span className="charge-name">SEBI Turnover Fee</span>
                      <span className="charge-value mono">{formatCurrency(activeNote.charges?.sebi_turnover_charge ?? 0)}</span>
                    </div>
                    <div className="charge-row">
                      <span className="charge-name">GST (18% on Statutory Services)</span>
                      <span className="charge-value mono">{formatCurrency(activeNote.charges?.gst ?? 0)}</span>
                    </div>

                    <div className="charges-table-divider" />

                    <div className="charge-row total">
                      <span className="charge-name">Total estimated charges</span>
                      <span className="charge-value mono">{formatCurrency(activeNote.charges?.total ?? 0)}</span>
                    </div>
                  </div>

                  {activeNote.breakeven_points > 0 && (
                    <div className="charges-breakeven-pill">
                      <span className="cb-bullet">●</span>
                      <span>Instrument price must advance <strong>+₹{activeNote.breakeven_points}</strong> to achieve net breakeven.</span>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="charges-modal-footer">
              <button 
                id="close-charges-modal-btn"
                type="button"
                onClick={() => setShowChargesModal(false)}
                className="charges-done-btn"
              >
                Close breakdown
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Pre-Flight Order & Instruction Verification Modal */}
      <OrderPreFlightModal
        isOpen={!!pendingPreFlight}
        instruction={pendingPreFlight}
        isSubmitting={loading}
        onConfirm={() => {
          setPendingPreFlight(null);
          executeOrder();
        }}
        onCancel={() => setPendingPreFlight(null)}
      />

      {/* ── State 10: Celebratory Multi-Broker Success Receipt Modal ── */}
      {successModalData && (
        <SuccessStateModal
          isOpen={true}
          orderId={successModalData.orderId}
          symbol={successModalData.symbol}
          quantity={successModalData.quantity}
          price={successModalData.price}
          transactionType={successModalData.transactionType}
          product={successModalData.product}
          accountsExecutedCount={successModalData.accountsExecutedCount}
          totalDeployedValue={successModalData.totalDeployedValue}
          onViewOrders={() => {
            setSuccessModalData(null);
            navigate('/trading/audit_log');
          }}
          onSetGTT={() => {
            const sym = successModalData.symbol;
            setSuccessModalData(null);
            navigate(`/trading/gtt?symbol=${encodeURIComponent(sym)}`);
          }}
          onViewTrajectory={() => {
            setSuccessModalData(null);
            navigate('/portfolio/analyzer');
          }}
          onNewTrade={() => setSuccessModalData(null)}
          onClose={() => setSuccessModalData(null)}
        />
      )}

      {/* ── State 8: Session Expired Modal with Draft Preservation ── */}
      <SessionExpiredModal
        isOpen={sessionExpiredState.isOpen}
        accountId={sessionExpiredState.accountId}
        savedDraftSummary={sessionExpiredState.draft}
        onReauthenticate={() => {
          setSessionExpiredState(prev => ({ ...prev, isOpen: false }));
          window.location.href = '/accounts';
        }}
        onDismiss={() => setSessionExpiredState(prev => ({ ...prev, isOpen: false }))}
      />

      {/* ── Smart Order Router (SOR) Execution Audit Log Drawer ── */}
      <SORAuditLogDrawer
        isOpen={showAuditDrawer}
        onClose={() => setShowAuditDrawer(false)}
        onSelectSymbol={(sym) => setSymbol(sym)}
      />
    </div>
  );
}
