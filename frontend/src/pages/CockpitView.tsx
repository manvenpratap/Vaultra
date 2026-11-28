import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crosshair, Clock, Columns2, Maximize2, Minimize2, ArrowLeft, ArrowRight } from 'lucide-react';
import { SMCScanner } from '../components/research/SMCScanner';
import { OptionsMatrix } from '../components/research/OptionsMatrix';
import './QuantLab.css';

type CockpitSplit = '50-50' | '60-40' | '40-60' | 'focus-left' | 'focus-right';
type CockpitUnderlying = 'ALL' | 'NIFTY' | 'BANKNIFTY' | 'FINNIFTY';

export function CockpitView() {
  const navigate = useNavigate();
  const [cockpitSplit, setCockpitSplit] = useState<CockpitSplit>('50-50');
  const [savedSplit, setSavedSplit] = useState<'50-50' | '60-40' | '40-60'>('50-50');
  const [sharedUnderlying, setSharedUnderlying] = useState<CockpitUnderlying>('ALL');
  const [mobileActivePane, setMobileActivePane] = useState<'left' | 'right' | 'split'>('left');
  const cockpitGridRef = useRef<HTMLDivElement | null>(null);

  const scrollToMobilePane = (target: 'left' | 'right') => {
    setMobileActivePane(target);
    if (cockpitGridRef.current) {
      const targetLeft = target === 'left' ? 0 : cockpitGridRef.current.clientWidth;
      cockpitGridRef.current.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  };

  const toggleMaximize = (target: 'focus-left' | 'focus-right') => {
    setCockpitSplit(current => {
      if (current === target) return savedSplit;
      if (current !== 'focus-left' && current !== 'focus-right') {
        setSavedSplit(current as '50-50' | '60-40' | '40-60');
      }
      return target;
    });
  };

  const handleCockpitScroll = () => {
    if (!cockpitGridRef.current || mobileActivePane === 'split') return;
    const { scrollLeft, clientWidth } = cockpitGridRef.current;
    if (clientWidth <= 0) return;
    const paneIdx = Math.round(scrollLeft / clientWidth);
    if (paneIdx === 0 && mobileActivePane !== 'left') setMobileActivePane('left');
    else if (paneIdx === 1 && mobileActivePane !== 'right') setMobileActivePane('right');
  };

  return (
    <div className="cockpit-active">
      <section className="quant-lab-hero-section v-hero-section v-hero-cockpit-slim">
        <div className="quant-lab-hero-ambient-glow" />
        <div className="quant-lab-hero-container v-hero-container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <h1 className="quant-lab-hero-title v-hero-title" style={{ margin: 0 }}>Quant Lab &amp; Strategy Studio</h1>
              <span className="cockpit-brand-pill" style={{ margin: 0 }}>
                <Columns2 size={13} className="text-cyan" /><span>DUAL RADAR COCKPIT</span>
              </span>
            </div>
          </div>
        </div>
      </section>
      <div className="quant-lab-content">
        <div className="mobile-cockpit-touch-bar">
          <div className="mobile-cockpit-panes-toggle" role="tablist">
            <button type="button" role="tab" aria-selected={mobileActivePane === 'left'} className={`mobile-cockpit-pane-btn ${mobileActivePane === 'left' ? 'active' : ''}`} onClick={() => scrollToMobilePane('left')}><Crosshair size={13} /><span>SMC Radar</span></button>
            <button type="button" role="tab" aria-selected={mobileActivePane === 'right'} className={`mobile-cockpit-pane-btn ${mobileActivePane === 'right' ? 'active' : ''}`} onClick={() => scrollToMobilePane('right')}><Clock size={13} /><span>Option Clock</span></button>
            <button type="button" role="tab" aria-selected={mobileActivePane === 'split'} className={`mobile-cockpit-pane-btn ${mobileActivePane === 'split' ? 'active' : ''}`} onClick={() => setMobileActivePane(mobileActivePane === 'split' ? 'left' : 'split')} title="Toggle Vertical Stacked View"><Columns2 size={13} /><span>Stack</span></button>
          </div>
          <div className="mobile-cockpit-snap-dots" aria-hidden="true">
            <button type="button" className={`mobile-cockpit-dot ${mobileActivePane === 'left' ? 'active' : ''}`} onClick={() => scrollToMobilePane('left')} tabIndex={-1} title="SMC Radar" />
            <button type="button" className={`mobile-cockpit-dot ${mobileActivePane === 'right' ? 'active' : ''}`} onClick={() => scrollToMobilePane('right')} tabIndex={-1} title="Option Clock" />
          </div>
          <div className="mobile-cockpit-underlying-row">
            {(['ALL', 'NIFTY', 'BANKNIFTY', 'FINNIFTY'] as const).map(idx => (
              <button key={idx} type="button" className={`mobile-underlying-chip ${sharedUnderlying === idx ? 'active' : ''}`} onClick={() => setSharedUnderlying(idx)}>{idx === 'ALL' ? 'All F&O' : idx}</button>
            ))}
          </div>
        </div>
        <div ref={cockpitGridRef} onScroll={handleCockpitScroll} className={`quant-lab-cockpit-grid split-${cockpitSplit} ${mobileActivePane === 'split' ? 'mobile-split-stacked' : 'mobile-swipe-mode'} anim-slide-up`}>
          {cockpitSplit !== 'focus-right' && (
            <div className="cockpit-pane cockpit-pane-left">
              <div className="cockpit-pane-header">
                <div className="cockpit-pane-title-group"><span className="cockpit-live-beacon" /><span className="cockpit-pane-tag">INSTITUTIONAL SMC RADAR</span><span className="cockpit-pane-sub font-mono">Order Blocks &amp; Liquidity</span></div>
                <div className="cockpit-pane-controls">
                  <button type="button" className="mobile-pane-jump-btn" onClick={() => scrollToMobilePane('right')} title="Jump to Option Clock"><span>Option Clock</span><ArrowRight size={11} /></button>
                  <button type="button" className={`cockpit-pane-action-btn ${cockpitSplit === 'focus-left' ? 'active' : ''}`} onClick={() => toggleMaximize('focus-left')} title={cockpitSplit === 'focus-left' ? 'Restore Dual View' : 'Maximize SMC Radar'}>{cockpitSplit === 'focus-left' ? <Minimize2 size={11} /> : <Maximize2 size={11} />}<span>{cockpitSplit === 'focus-left' ? 'Restore' : 'Expand'}</span></button>
                </div>
              </div>
              <div className="cockpit-pane-body"><SMCScanner isCockpit sharedSearch={sharedUnderlying === 'ALL' ? '' : sharedUnderlying} onOpenTrading={(sym) => navigate(`/trading/order_form?symbol=${encodeURIComponent(sym)}`)} /></div>
            </div>
          )}
          {cockpitSplit !== 'focus-left' && (
            <div className="cockpit-pane cockpit-pane-right">
              <div className="cockpit-pane-header">
                <div className="cockpit-pane-title-group"><span className="cockpit-live-beacon" /><span className="cockpit-pane-tag">RADIAL OPTION CLOCK</span><span className="cockpit-pane-sub font-mono">Order Flow &amp; Delta Buildup</span></div>
                <div className="cockpit-pane-controls">
                  <button type="button" className="mobile-pane-jump-btn" onClick={() => scrollToMobilePane('left')} title="Jump to SMC Radar"><ArrowLeft size={11} /><span>SMC Radar</span></button>
                  <button type="button" className={`cockpit-pane-action-btn ${cockpitSplit === 'focus-right' ? 'active' : ''}`} onClick={() => toggleMaximize('focus-right')} title={cockpitSplit === 'focus-right' ? 'Restore Dual View' : 'Maximize Option Clock'}>{cockpitSplit === 'focus-right' ? <Minimize2 size={11} /> : <Maximize2 size={11} />}<span>{cockpitSplit === 'focus-right' ? 'Restore' : 'Expand'}</span></button>
                </div>
              </div>
              <div className="cockpit-pane-body"><OptionsMatrix isCockpit sharedUnderlying={sharedUnderlying === 'ALL' ? 'NIFTY' : sharedUnderlying as any} onUnderlyingChange={(u) => setSharedUnderlying(u)} /></div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
