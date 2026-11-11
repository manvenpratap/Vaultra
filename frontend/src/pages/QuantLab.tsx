import { useState, Suspense } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Activity, Sparkles, Newspaper, Crosshair, Clock, Columns2, LayoutGrid, Shield, BarChart2 } from 'lucide-react';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';
import { Backtest } from './Backtest';
import { AICommand } from './AICommand';
import { SMCScanner } from '../components/SMCScanner';
import { OptionsMatrix } from '../components/OptionsMatrix';
import { MarketNewsFeed } from '../components/MarketNewsFeed';
import { AlgoMarketplace } from '../components/AlgoMarketplace';
import { SectionHelpModal, SectionHelpButton } from '../components/common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../content/sectionHelpData';
import './QuantLab.css';

export function QuantLab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const currentTab = searchParams.get('tab') || 'algos';
  const [viewMode, setViewMode] = useState<'tabs' | 'cockpit'>('tabs');
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const setTab = (tab: string) => {
    setSearchParams({ tab });
  };

  return (
    <div className="quant-lab-page-shell">
      {/* ── Sleek Scope Ribbon ── */}
      <ScopeIndicatorBanner />

      {/* ──────────────────────────────────────────────────────────────────
          QUANT LAB HERO
          Clean, dignified workstation header with Section Help
          ────────────────────────────────────────────────────────────────── */}
      <section className="quant-lab-hero-section">
        <div className="quant-lab-hero-ambient-glow" />
        <div className="quant-lab-hero-container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="quant-lab-hero-title" style={{ margin: 0 }}>
              Quant Lab &amp; Strategy Studio
            </h1>
            <SectionHelpButton onClick={() => setIsHelpOpen(true)} label="Quant Guide" />
          </div>

          <div className="quant-lab-hero-actions">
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
          </div>

          {/* Ambient Live Telemetry Strip */}
          <div className="quant-lab-hero-telemetry-bar">
            <div className="quant-lab-telemetry-item">
              <span className="quant-lab-telemetry-label">Active Strategy Models</span>
              <span className="quant-lab-telemetry-value">
                12 Index Algos (Nifty + Sensex)
              </span>
            </div>
            <div className="quant-lab-telemetry-item">
              <span className="quant-lab-telemetry-label">Capital Recycling Ratio</span>
              <span className="quant-lab-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>
                ~3.3x Daily Margin Reuse
              </span>
            </div>
            <div className="quant-lab-telemetry-item">
              <span className="quant-lab-telemetry-label">Execution Posture</span>
              <span className="quant-lab-telemetry-value">
                Paper &amp; Live Multi-Broker
              </span>
            </div>
            <div className="quant-lab-telemetry-item">
              <span className="quant-lab-telemetry-label">Session Schedule</span>
              <span className="quant-lab-telemetry-value" style={{ color: 'var(--accent-amber)' }}>
                09:20 Entry · 15:15 Exit
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Subnav Segmented Switcher & Cockpit Mode Toggle ─────────── */}
      <div className="quant-lab-nav-header v-subnav-bar">
        <div className="quant-lab-subnav-row">
          {viewMode === 'tabs' ? (
            <div className="quant-lab-tab-bar" role="tablist" aria-label="Quant Lab Sections">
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
                <Activity size={14} />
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
            </div>
          ) : (
            <div className="quant-lab-cockpit-banner-label">
              <Columns2 size={15} className="text-cyan" />
              <span>Dual Workspace Cockpit: SMC Scanner + Option Clock Matrix Side-by-Side</span>
            </div>
          )}

          {/* Mode Switch: Focus Tabs vs Dual-Pane Cockpit */}
          <div className="quant-lab-mode-switch">
            <button
              type="button"
              className={`quant-mode-btn ${viewMode === 'tabs' ? 'active' : ''}`}
              onClick={() => setViewMode('tabs')}
              title="Single Workspace Tab View"
            >
              <LayoutGrid size={13} />
              <span>Tabs</span>
            </button>
            <button
              type="button"
              className={`quant-mode-btn ${viewMode === 'cockpit' ? 'active' : ''}`}
              onClick={() => setViewMode('cockpit')}
              title="Dual Cockpit: SMC Scanner + Option Clock Matrix Side-by-Side"
            >
              <Columns2 size={13} />
              <span>Cockpit</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Active View Rendering ───────────────────────────────────── */}
      <div className="quant-lab-content">
        <Suspense fallback={
          <div className="quant-lab-loading mono">LOADING QUANT WORKSPACE…</div>
        }>
          {viewMode === 'cockpit' ? (
            <div className="quant-lab-cockpit-grid anim-slide-up">
              <div className="cockpit-pane-left">
                <div className="cockpit-pane-header">
                  <span className="cockpit-pane-tag">INSTITUTIONAL SMC RADAR</span>
                  <span className="cockpit-pane-sub font-mono">Real-Time Order Blocks &amp; Liquidity</span>
                </div>
                <SMCScanner 
                  onOpenTrading={(sym) => navigate(`/trading?symbol=${encodeURIComponent(sym)}`)}
                />
              </div>
              <div className="cockpit-pane-right">
                <div className="cockpit-pane-header">
                  <span className="cockpit-pane-tag">RADIAL OPTION CLOCK</span>
                  <span className="cockpit-pane-sub font-mono">Session Flow Windows &amp; Apex Buildup</span>
                </div>
                <OptionsMatrix />
              </div>
            </div>
          ) : (
            <>
              {currentTab === 'algos' && <AlgoMarketplace />}
              {currentTab === 'blotter' && <AlgoMarketplace initialSection="blotter" />}
              {currentTab === 'smc' && (
                <SMCScanner 
                  onOpenTrading={(sym) => navigate(`/trading?symbol=${encodeURIComponent(sym)}`)}
                />
              )}
              {currentTab === 'options' && <OptionsMatrix />}
              {currentTab === 'backtest' && <Backtest />}
              {currentTab === 'signals' && <AICommand />}
              {currentTab === 'news' && (
                <div className="quant-lab-news-wrap">
                  <MarketNewsFeed />
                </div>
              )}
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
