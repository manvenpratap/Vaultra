import { Link } from 'react-router-dom';
import { Activity, Compass, Newspaper, Radio } from 'lucide-react';
import { MarketMoodWidget } from './MarketMoodWidget';
import { SectorPulseWidget } from './SectorPulseWidget';
import { SectionHelpButton } from '../common/SectionHelpModal';

export function MarketMoodHub() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
      <div
        className="glass-card"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          padding: '14px 18px',
          borderRadius: '12px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={16} color="var(--accent-cyan)" />
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>
              Market Mood, Breadth &amp; Sector Pulse
            </h2>
          </div>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            Live market mood index, institutional delivery accumulation, and sector advance/decline strength
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Link to="/lab/signals" className="btn-secondary" style={{ fontSize: '11.5px', padding: '6px 12px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Radio size={13} color="var(--accent-cyan)" /> Live AI Signals
          </Link>
          <Link to="/lab/rrg" className="btn-secondary" style={{ fontSize: '11.5px', padding: '6px 12px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Compass size={13} color="var(--profit-green)" /> Sector Rotation (RRG)
          </Link>
          <Link to="/lab/news" className="btn-secondary" style={{ fontSize: '11.5px', padding: '6px 12px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Newspaper size={13} color="var(--accent-amber)" /> Market News
          </Link>
          <SectionHelpButton guideKey="labMood" label="Guide" />
        </div>
      </div>

      <MarketMoodWidget />
      <SectorPulseWidget />
    </div>
  );
}
