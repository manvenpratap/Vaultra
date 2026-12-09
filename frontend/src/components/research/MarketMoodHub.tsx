import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Compass, Newspaper, Radio, Copy, Check } from 'lucide-react';
import { MarketMoodWidget } from './MarketMoodWidget';
import { SectorPulseWidget } from './SectorPulseWidget';
import { SectionHelpButton } from '../common/SectionHelpModal';
import { fetchPremarketBrief } from '../../utils/api';

export function MarketMoodHub() {
  const [brief, setBrief] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchPremarketBrief().then((res) => {
      if (res) setBrief(res);
    }).catch(() => {});
  }, []);

  const handleCopyBrief = () => {
    if (!brief) return;
    const text = [
      `VAULTRA 08:45 IST PRE-MARKET BRIEF (${brief.generated_at_ist || ''})`,
      `Regime: ${brief.regime?.regime_label || brief.regime?.regime || 'N/A'}`,
      `Event Posture: ${brief.event_calendar?.risk_level || 'NORMAL'} - ${brief.event_calendar?.posture_directive || ''}`,
      `Next Event: ${brief.event_calendar?.next_event ? `${brief.event_calendar.next_event.title} (${brief.event_calendar.next_event.date})` : 'None imminent'}`,
    ].join('\n');
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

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

      {brief && (
        <div className="glass-card" style={{ padding: '12px 16px', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span className="mono" style={{ fontSize: '10.5px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
              08:45 IST PRE-MARKET BRIEF · {brief.generated_at_ist}
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '12px', color: 'var(--text-secondary)' }}>
              <span>Regime: <strong style={{ color: 'var(--text-primary)' }}>{brief.regime?.regime_label || brief.regime?.regime || 'Unavailable'}</strong></span>
              <span>Event Risk: <strong style={{ color: 'var(--text-primary)' }}>{brief.event_calendar?.risk_level || 'NORMAL'}</strong></span>
              {brief.event_calendar?.next_event && (
                <span>Next: <strong style={{ color: 'var(--accent-amber)' }}>{brief.event_calendar.next_event.title} ({brief.event_calendar.next_event.date})</strong></span>
              )}
            </div>
          </div>
          <button type="button" className="btn-secondary" style={{ fontSize: '11.5px', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }} onClick={handleCopyBrief}>
            {copied ? <Check size={13} color="var(--profit-green)" /> : <Copy size={13} />}
            {copied ? 'Copied Brief' : 'Copy 08:45 Brief'}
          </button>
        </div>
      )}

      <MarketMoodWidget />
      <SectorPulseWidget />
    </div>
  );
}
