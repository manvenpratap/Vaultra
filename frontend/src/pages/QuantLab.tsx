import { useState, Suspense } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Activity, Sparkles, Newspaper, Crosshair, Clock, Columns2, LayoutGrid, Shield } from 'lucide-react';
import { Backtest } from './Backtest';
import { AICommand } from './AICommand';
import { SMCScanner } from '../components/SMCScanner';
import { OptionsMatrix } from '../components/OptionsMatrix';
import { MarketNewsFeed } from '../components/MarketNewsFeed';
import { AlgoMarketplace } from '../components/AlgoMarketplace';
import './QuantLab.css';

export function QuantLab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const currentTab = searchParams.get('tab') || 'algos';
  const [viewMode, setViewMode] = useState<'tabs' | 'cockpit'>('tabs');

  const setTab = (tab: string) => {
    setSearchParams({ tab });
  };

  return (
    <div className="quant-lab-page-shell">
      {/* ── Top Hub Segmented Switcher ──────────────────────────────── */}
      <div className="quant-lab-nav-header">
        <div className="quant-lab-nav-row1">
          <div className="quant-lab-title-group">
            <div className="quant-lab-badge">
              <Activity size={12} /> Quantitative Research
            </div>
            <h1 className="quant-lab-title">Quant Lab &amp; Strategy Engine</h1>
          </div>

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

        {viewMode === 'tabs' && (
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
        )}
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
    </div>
  );
}
