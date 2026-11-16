import { useState, Suspense, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  Activity, Sparkles, Newspaper, Crosshair, Clock, Columns2, 
  LayoutGrid, Shield, BarChart2, Maximize2, Minimize2, SplitSquareVertical,
  Filter, ArrowLeftRight, ArrowLeft, ArrowRight, Layers, Compass
} from 'lucide-react';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';
import { Backtest } from './Backtest';
import { AICommand } from './AICommand';
import { SMCScanner } from '../components/SMCScanner';
import { OptionsMatrix } from '../components/OptionsMatrix';
import { MarketNewsFeed } from '../components/MarketNewsFeed';
import { AlgoMarketplace } from '../components/AlgoMarketplace';
import { ArbitrageSpreadScanner } from '../components/ArbitrageSpreadScanner';
import { AlphaScreeners } from '../components/AlphaScreeners';
import { SectorRotationRRG } from '../components/SectorRotationRRG';
import { BrokerChargesComparison } from '../components/BrokerChargesComparison';
import { EventCalendarWidget } from '../components/EventCalendarWidget';
import { Target, Zap, Scale, AlertTriangle, Calculator, Calendar } from 'lucide-react';
import { SectionHelpModal, SectionHelpButton } from '../components/common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../content/sectionHelpData';
import { LoadingState } from '../components/common/StateView';
import './QuantLab.css';

type CockpitSplit = '50-50' | '60-40' | '40-60' | 'focus-left' | 'focus-right';
type CockpitUnderlying = 'ALL' | 'NIFTY' | 'BANKNIFTY' | 'FINNIFTY';

export function QuantLab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const currentTab = searchParams.get('tab') || 'signals';
  const initialMode = searchParams.get('mode') === 'cockpit' || searchParams.get('tab') === 'cockpit' ? 'cockpit' : 'tabs';
  const [viewMode, setViewMode] = useState<'tabs' | 'cockpit'>(initialMode);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Cockpit view controls & layout FSM
  const [cockpitSplit, setCockpitSplit] = useState<CockpitSplit>('50-50');
  const [savedSplit, setSavedSplit] = useState<'50-50' | '60-40' | '40-60'>('50-50');
  const [sharedUnderlying, setSharedUnderlying] = useState<CockpitUnderlying>('ALL');
  const [mobileActivePane, setMobileActivePane] = useState<'left' | 'right' | 'split'>('left');
  const cockpitGridRef = useRef<HTMLDivElement | null>(null);

  const selectSplit = (split: '50-50' | '60-40' | '40-60') => {
    setSavedSplit(split);
    setCockpitSplit(split);
  };

  const handleCockpitScroll = () => {
    if (!cockpitGridRef.current || mobileActivePane === 'split') return;
    const { scrollLeft, clientWidth } = cockpitGridRef.current;
    if (clientWidth <= 0) return;
    const paneIdx = Math.round(scrollLeft / clientWidth);
    if (paneIdx === 0 && mobileActivePane !== 'left') {
      setMobileActivePane('left');
    } else if (paneIdx === 1 && mobileActivePane !== 'right') {
      setMobileActivePane('right');
    }
  };

  const scrollToMobilePane = (target: 'left' | 'right') => {
    setMobileActivePane(target);
    if (cockpitGridRef.current) {
      const targetLeft = target === 'left' ? 0 : cockpitGridRef.current.clientWidth;
      cockpitGridRef.current.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  };

  const toggleMaximize = (target: 'focus-left' | 'focus-right') => {
    setCockpitSplit(current => {
      if (current === target) {
        return savedSplit;
      }
      if (current !== 'focus-left' && current !== 'focus-right') {
        setSavedSplit(current as '50-50' | '60-40' | '40-60');
      }
      return target;
    });
  };

  useEffect(() => {
    if (searchParams.get('mode') === 'cockpit' || searchParams.get('tab') === 'cockpit') {
      setViewMode('cockpit');
    }
  }, [searchParams]);

  const setTab = (tab: string) => {
    const params = new URLSearchParams(searchParams);
    params.set('tab', tab);
    params.delete('mode');
    setSearchParams(params);
    setViewMode('tabs');
  };

  const handleSwitchMode = (mode: 'tabs' | 'cockpit') => {
    setViewMode(mode);
    const params = new URLSearchParams(searchParams);
    if (mode === 'cockpit') {
      params.set('mode', 'cockpit');
    } else {
      params.delete('mode');
      if (currentTab === 'cockpit') {
        params.set('tab', 'smc');
      }
    }
    setSearchParams(params);
  };

  return (
    <div className={`quant-lab-page-shell ${viewMode === 'cockpit' ? 'cockpit-active' : ''}`}>
      {/* ── Sleek Scope Ribbon ── */}
      <ScopeIndicatorBanner />

      {/* ──────────────────────────────────────────────────────────────────
          QUANT LAB HERO
          Shown in Tab mode; collapsed in Cockpit mode for maximum vertical canvas
          ────────────────────────────────────────────────────────────────── */}
      <section className={`quant-lab-hero-section v-hero-section ${viewMode === 'cockpit' ? 'v-hero-cockpit-slim' : ''}`}>
        <div className="quant-lab-hero-ambient-glow" />
        <div className="quant-lab-hero-container v-hero-container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <h1 className="quant-lab-hero-title v-hero-title" style={{ margin: 0 }}>
                Quant Lab &amp; Strategy Studio
              </h1>
              {viewMode === 'cockpit' && (
                <span className="cockpit-brand-pill" style={{ margin: 0 }}>
                  <Columns2 size={13} className="text-cyan" />
                  <span>DUAL RADAR COCKPIT</span>
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {viewMode === 'cockpit' && (
                <button
                  type="button"
                  className="quant-lab-btn-hero-secondary"
                  onClick={() => setViewMode('tabs')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '12px' }}
                >
                  <Layers size={13} /> <span>Exit Cockpit</span>
                </button>
              )}
              <SectionHelpButton onClick={() => setIsHelpOpen(true)} label="Quant Guide" />
            </div>
          </div>

          {viewMode !== 'cockpit' && (
            <>
              <div className="quant-lab-hero-actions v-hero-actions">
                <button
                  type="button"
                  className="quant-lab-btn-hero-primary"
                  onClick={() => setTab('algos')}
                >
                  <Shield size={15} /> 12-Algo Portfolio
                </button>
                <button
                  type="button"
                  className="quant-lab-btn-hero-secondary"
                  onClick={() => setTab('blotter')}
                >
                  <Activity size={15} /> Paper Blotter
                </button>
                <button
                  type="button"
                  className="quant-lab-btn-hero-secondary"
                  onClick={() => setTab('smc')}
                >
                  <Crosshair size={15} /> SMC Order Blocks
                </button>
                <button
                  type="button"
                  className="quant-lab-btn-hero-secondary"
                  onClick={() => setTab('options')}
                >
                  <Clock size={15} /> Option Clock
                </button>
                <button
                  type="button"
                  className="quant-lab-btn-hero-secondary"
                  onClick={() => setTab('backtest')}
                >
                  <BarChart2 size={15} /> Backtest Engine
                </button>
                <button
                  type="button"
                  className="quant-lab-btn-hero-secondary"
                  onClick={() => setTab('rrg')}
                >
                  <Compass size={15} /> Sector RRG Radar
                </button>
              </div>

              {/* Ambient Live Telemetry Strip */}
              <div className="quant-lab-hero-telemetry-bar v-hero-telemetry-bar">
                <div className="quant-lab-telemetry-item v-hero-telemetry-item">
                  <span className="quant-lab-telemetry-label">Active Strategy Models</span>
                  <span className="quant-lab-telemetry-value">
                    12 Index Algos (Nifty + Sensex)
                  </span>
                </div>
                <div className="quant-lab-telemetry-item v-hero-telemetry-item">
                  <span className="quant-lab-telemetry-label">Capital Recycling Ratio</span>
                  <span className="quant-lab-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>
                    ~3.3x Daily Margin Reuse
                  </span>
                </div>
                <div className="quant-lab-telemetry-item v-hero-telemetry-item">
                  <span className="quant-lab-telemetry-label">Execution Posture</span>
                  <span className="quant-lab-telemetry-value">
                    Paper &amp; Live Multi-Broker
                  </span>
                </div>
                <div className="quant-lab-telemetry-item v-hero-telemetry-item">
                  <span className="quant-lab-telemetry-label">Session Schedule</span>
                  <span className="quant-lab-telemetry-value" style={{ color: 'var(--accent-amber)' }}>
                    09:20 Entry · 15:15 Exit
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* ── Subnav Segmented Switcher & Cockpit Command Bar ─────────── */}
      <div className={`quant-lab-nav-header v-subnav-bar ${viewMode === 'cockpit' ? 'cockpit-nav-bar' : ''}`}>
        <div className="quant-lab-subnav-row">
          {viewMode === 'tabs' ? (
            <div className="quant-lab-tab-bar v-subnav-bar" role="tablist" aria-label="Quant Lab Sections">
              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'algos'}
                className={`quant-lab-tab-btn ${currentTab === 'algos' ? 'active' : ''}`}
                onClick={() => setTab('algos')}
              >
                <Shield size={14} />
                <span>12 Algos &amp; Portfolio</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'blotter'}
                className={`quant-lab-tab-btn ${currentTab === 'blotter' ? 'active' : ''}`}
                onClick={() => setTab('blotter')}
              >
                <Activity size={14} />
                <span>Active Paper Blotter</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'smc'}
                className={`quant-lab-tab-btn ${currentTab === 'smc' ? 'active' : ''}`}
                onClick={() => setTab('smc')}
              >
                <Crosshair size={14} />
                <span>SMC &amp; Order Blocks</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'options'}
                className={`quant-lab-tab-btn ${currentTab === 'options' ? 'active' : ''}`}
                onClick={() => setTab('options')}
              >
                <Clock size={14} />
                <span>Options &amp; Flow Matrix</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'backtest'}
                className={`quant-lab-tab-btn ${currentTab === 'backtest' ? 'active' : ''}`}
                onClick={() => setTab('backtest')}
              >
                <BarChart2 size={14} />
                <span>Strategy Backtester</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'signals'}
                className={`quant-lab-tab-btn ${currentTab === 'signals' ? 'active' : ''}`}
                onClick={() => setTab('signals')}
              >
                <Sparkles size={14} />
                <span>Live Quant Signals</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'news'}
                className={`quant-lab-tab-btn ${currentTab === 'news' ? 'active' : ''}`}
                onClick={() => setTab('news')}
              >
                <Newspaper size={14} />
                <span>Market News &amp; Sentiment</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'arbitrage'}
                className={`quant-lab-tab-btn ${currentTab === 'arbitrage' ? 'active' : ''}`}
                onClick={() => setTab('arbitrage')}
              >
                <ArrowLeftRight size={14} />
                <span>Cross-Vault Arbitrage</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'vcp'}
                className={`quant-lab-tab-btn ${currentTab === 'vcp' ? 'active' : ''}`}
                onClick={() => setTab('vcp')}
              >
                <Target size={14} />
                <span>Minervini VCP</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'stockbee'}
                className={`quant-lab-tab-btn ${currentTab === 'stockbee' ? 'active' : ''}`}
                onClick={() => setTab('stockbee')}
              >
                <Zap size={14} />
                <span>Stockbee Momentum</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'pairs'}
                className={`quant-lab-tab-btn ${currentTab === 'pairs' ? 'active' : ''}`}
                onClick={() => setTab('pairs')}
              >
                <Scale size={14} />
                <span>Statistical Pairs</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'exhaustion'}
                className={`quant-lab-tab-btn ${currentTab === 'exhaustion' ? 'active' : ''}`}
                onClick={() => setTab('exhaustion')}
              >
                <AlertTriangle size={14} />
                <span>Exhaustion Reversals</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'rrg'}
                className={`quant-lab-tab-btn ${currentTab === 'rrg' ? 'active' : ''}`}
                onClick={() => setTab('rrg')}
              >
                <Compass size={14} />
                <span>Sector Rotation RRG™</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'charges'}
                className={`quant-lab-tab-btn ${currentTab === 'charges' ? 'active' : ''}`}
                onClick={() => setTab('charges')}
              >
                <Calculator size={14} />
                <span>Broker Charges (2026)</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'calendar'}
                className={`quant-lab-tab-btn ${currentTab === 'calendar' ? 'active' : ''}`}
                onClick={() => setTab('calendar')}
              >
                <Calendar size={14} />
                <span>Event &amp; Expiry Calendar</span>
              </button>
            </div>
          ) : (
            <div className="quant-lab-cockpit-command-strip">
              <div className="cockpit-brand-pill">
                <Columns2 size={14} className="text-cyan" />
                <span className="cockpit-brand-title">DUAL COCKPIT</span>
                <span className="cockpit-live-pulse" />
              </div>

              {/* Synchronized Index Quick Switch */}
              <div className="cockpit-index-sync-group">
                <span className="cockpit-sync-label">
                  <Filter size={11} /> SYNC:
                </span>
                {(['ALL', 'NIFTY', 'BANKNIFTY', 'FINNIFTY'] as const).map(idx => (
                  <button
                    key={idx}
                    type="button"
                    className={`cockpit-sync-chip ${sharedUnderlying === idx ? 'active' : ''}`}
                    onClick={() => setSharedUnderlying(idx)}
                    title={`Filter both SMC and Options Matrix for ${idx}`}
                  >
                    {idx === 'ALL' ? 'All F&O' : idx}
                  </button>
                ))}
              </div>

              {/* Split Ratio Presets */}
              <div className="cockpit-split-selector">
                <span className="cockpit-sync-label">
                  <SplitSquareVertical size={11} /> SPLIT:
                </span>
                <button
                  type="button"
                  className={`cockpit-split-btn ${cockpitSplit === '50-50' ? 'active' : ''}`}
                  onClick={() => selectSplit('50-50')}
                  title="Equal 50:50 View"
                >
                  50:50
                </button>
                <button
                  type="button"
                  className={`cockpit-split-btn ${cockpitSplit === '60-40' ? 'active' : ''}`}
                  onClick={() => selectSplit('60-40')}
                  title="SMC Focus (60:40)"
                >
                  60:40 SMC
                </button>
                <button
                  type="button"
                  className={`cockpit-split-btn ${cockpitSplit === '40-60' ? 'active' : ''}`}
                  onClick={() => selectSplit('40-60')}
                  title="Options Focus (40:60)"
                >
                  40:60 Opt
                </button>
              </div>
            </div>
          )}

          {/* Mode Switch: Focus Tabs vs Dual-Pane Cockpit */}
          <div className="quant-lab-mode-actions">
            {viewMode === 'cockpit' && (
              <SectionHelpButton onClick={() => setIsHelpOpen(true)} label="Help" />
            )}
            <div className="quant-lab-mode-switch">
              <button
                type="button"
                className={`quant-mode-btn ${viewMode === 'tabs' ? 'active' : ''}`}
                onClick={() => handleSwitchMode('tabs')}
                title="Single Workspace Tab View"
              >
                <LayoutGrid size={13} />
                <span>Tabs</span>
              </button>
              <button
                type="button"
                className={`quant-mode-btn ${viewMode === 'cockpit' ? 'active' : ''}`}
                onClick={() => handleSwitchMode('cockpit')}
                title="Dual Cockpit: SMC Scanner + Option Clock Matrix Side-by-Side"
              >
                <Columns2 size={13} />
                <span>Cockpit</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Active View Rendering ───────────────────────────────────── */}
      <div className="quant-lab-content">
        <Suspense fallback={
          <div style={{ padding: '48px 16px' }}>
            <LoadingState title="Loading Quantitative Strategy Studio…" compact />
          </div>
        }>
          {viewMode === 'cockpit' ? (
            <>
              {/* Mobile Cockpit Touch Command Bar & Snap Indicators */}
              <div className="mobile-cockpit-touch-bar">
                <div className="mobile-cockpit-panes-toggle" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileActivePane === 'left'}
                    className={`mobile-cockpit-pane-btn ${mobileActivePane === 'left' ? 'active' : ''}`}
                    onClick={() => scrollToMobilePane('left')}
                  >
                    <Crosshair size={13} />
                    <span>SMC Radar</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileActivePane === 'right'}
                    className={`mobile-cockpit-pane-btn ${mobileActivePane === 'right' ? 'active' : ''}`}
                    onClick={() => scrollToMobilePane('right')}
                  >
                    <Clock size={13} />
                    <span>Option Clock</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileActivePane === 'split'}
                    className={`mobile-cockpit-pane-btn ${mobileActivePane === 'split' ? 'active' : ''}`}
                    onClick={() => setMobileActivePane(mobileActivePane === 'split' ? 'left' : 'split')}
                    title="Toggle Vertical Stacked View"
                  >
                    <Columns2 size={13} />
                    <span>Stack</span>
                  </button>
                </div>

                {/* Snap-Scrolling Indicator Dots for Mobile Comparison Panes */}
                <div className="mobile-cockpit-snap-dots" aria-hidden="true">
                  <button
                    type="button"
                    className={`mobile-cockpit-dot ${mobileActivePane === 'left' ? 'active' : ''}`}
                    onClick={() => scrollToMobilePane('left')}
                    tabIndex={-1}
                    title="SMC Radar"
                  />
                  <button
                    type="button"
                    className={`mobile-cockpit-dot ${mobileActivePane === 'right' ? 'active' : ''}`}
                    onClick={() => scrollToMobilePane('right')}
                    tabIndex={-1}
                    title="Option Clock"
                  />
                </div>

                {/* Underlying Filter Chips Row */}
                <div className="mobile-cockpit-underlying-row">
                  {(['ALL', 'NIFTY', 'BANKNIFTY', 'FINNIFTY'] as const).map(idx => (
                    <button
                      key={idx}
                      type="button"
                      className={`mobile-underlying-chip ${sharedUnderlying === idx ? 'active' : ''}`}
                      onClick={() => setSharedUnderlying(idx)}
                    >
                      {idx === 'ALL' ? 'All F&O' : idx}
                    </button>
                  ))}
                </div>
              </div>

              <div 
                ref={cockpitGridRef}
                onScroll={handleCockpitScroll}
                className={`quant-lab-cockpit-grid split-${cockpitSplit} ${mobileActivePane === 'split' ? 'mobile-split-stacked' : 'mobile-swipe-mode'} anim-slide-up`}
              >
                {cockpitSplit !== 'focus-right' && (
                  <div className="cockpit-pane cockpit-pane-left">
                    <div className="cockpit-pane-header">
                      <div className="cockpit-pane-title-group">
                        <span className="cockpit-live-beacon" />
                        <span className="cockpit-pane-tag">INSTITUTIONAL SMC RADAR</span>
                        <span className="cockpit-pane-sub font-mono">Order Blocks &amp; Liquidity</span>
                      </div>
                      <div className="cockpit-pane-controls">
                        <button
                          type="button"
                          className="mobile-pane-jump-btn"
                          onClick={() => scrollToMobilePane('right')}
                          title="Jump to Option Clock"
                        >
                          <span>Option Clock</span>
                          <ArrowRight size={11} />
                        </button>
                        <button
                          type="button"
                          className={`cockpit-pane-action-btn ${cockpitSplit === 'focus-left' ? 'active' : ''}`}
                          onClick={() => toggleMaximize('focus-left')}
                          title={cockpitSplit === 'focus-left' ? 'Restore Dual View' : 'Maximize SMC Radar'}
                        >
                          {cockpitSplit === 'focus-left' ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
                          <span>{cockpitSplit === 'focus-left' ? 'Restore' : 'Expand'}</span>
                        </button>
                      </div>
                    </div>
                    <div className="cockpit-pane-body">
                      <SMCScanner 
                        isCockpit={true}
                        sharedSearch={sharedUnderlying === 'ALL' ? '' : sharedUnderlying}
                        onOpenTrading={(sym) => navigate(`/trading?symbol=${encodeURIComponent(sym)}`)}
                      />
                    </div>
                  </div>
                )}

                {cockpitSplit !== 'focus-left' && (
                  <div className="cockpit-pane cockpit-pane-right">
                    <div className="cockpit-pane-header">
                      <div className="cockpit-pane-title-group">
                        <span className="cockpit-live-beacon" />
                        <span className="cockpit-pane-tag">RADIAL OPTION CLOCK</span>
                        <span className="cockpit-pane-sub font-mono">Order Flow &amp; Delta Buildup</span>
                      </div>
                      <div className="cockpit-pane-controls">
                        <button
                          type="button"
                          className="mobile-pane-jump-btn"
                          onClick={() => scrollToMobilePane('left')}
                          title="Jump to SMC Radar"
                        >
                          <ArrowLeft size={11} />
                          <span>SMC Radar</span>
                        </button>
                        <button
                          type="button"
                          className={`cockpit-pane-action-btn ${cockpitSplit === 'focus-right' ? 'active' : ''}`}
                          onClick={() => toggleMaximize('focus-right')}
                          title={cockpitSplit === 'focus-right' ? 'Restore Dual View' : 'Maximize Option Clock'}
                        >
                          {cockpitSplit === 'focus-right' ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
                          <span>{cockpitSplit === 'focus-right' ? 'Restore' : 'Expand'}</span>
                        </button>
                      </div>
                    </div>
                    <div className="cockpit-pane-body">
                      <OptionsMatrix 
                        isCockpit={true}
                        sharedUnderlying={sharedUnderlying === 'ALL' ? 'NIFTY' : sharedUnderlying as any}
                        onUnderlyingChange={(u) => setSharedUnderlying(u)}
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {currentTab === 'algos' && <AlgoMarketplace embedded />}
              {currentTab === 'blotter' && <AlgoMarketplace embedded initialSection="blotter" />}
              {currentTab === 'smc' && (
                <SMCScanner 
                  onOpenTrading={(sym) => navigate(`/trading?symbol=${encodeURIComponent(sym)}`)}
                />
              )}
              {currentTab === 'options' && <OptionsMatrix />}
              {currentTab === 'backtest' && <Backtest embedded />}
              {currentTab === 'signals' && <AICommand />}
              {currentTab === 'news' && (
                <div className="quant-lab-news-wrap">
                  <MarketNewsFeed />
                </div>
              )}
              {currentTab === 'arbitrage' && <ArbitrageSpreadScanner />}
              {currentTab === 'vcp' && (
                <AlphaScreeners 
                  initialTab="vcp" 
                  onOpenTrading={(sym) => navigate(`/trading?symbol=${encodeURIComponent(sym)}`)} 
                />
              )}
              {currentTab === 'stockbee' && (
                <AlphaScreeners 
                  initialTab="stockbee" 
                  onOpenTrading={(sym) => navigate(`/trading?symbol=${encodeURIComponent(sym)}`)} 
                />
              )}
              {currentTab === 'pairs' && (
                <AlphaScreeners 
                  initialTab="pairs" 
                  onOpenTrading={(sym) => navigate(`/trading?symbol=${encodeURIComponent(sym)}`)} 
                />
              )}
              {currentTab === 'exhaustion' && (
                <AlphaScreeners 
                  initialTab="exhaustion" 
                  onOpenTrading={(sym) => navigate(`/trading?symbol=${encodeURIComponent(sym)}`)} 
                />
              )}
              {currentTab === 'rrg' && <SectorRotationRRG />}
              {currentTab === 'charges' && <BrokerChargesComparison />}
              {currentTab === 'calendar' && <EventCalendarWidget />}
            </>
          )}
        </Suspense>
      </div>

      {/* Section Documentation & Methodology Help Modal */}
      <SectionHelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        content={SECTION_HELP_DATA.quantLab}
      />
    </div>
  );
}
