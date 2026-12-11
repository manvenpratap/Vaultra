import { DevDataMode, getDevDataMode, setDevDataMode } from './breakUiFixtures';

const MODES: { id: DevDataMode; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'worst', label: 'Worst case' },
  { id: 'empty', label: 'Empty' },
  { id: 'one', label: 'One' },
  { id: 'huge', label: '1,000 rows' },
];

export function BreakUiToggle() {
  const active = getDevDataMode();
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const visible = Boolean(params?.has('data') || params?.has('breakui') || active !== 'live');

  if (!visible) return null;

  return (
    <div
      role="group"
      aria-label="Break-UI dataset switcher"
      style={{
        position: 'fixed',
        bottom: '10px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 99999,
        display: 'inline-flex',
        alignItems: 'center',
        gap: '2px',
        padding: '3px',
        borderRadius: '8px',
        background: '#e5e7eb',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.25)',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        lineHeight: 1,
        maxWidth: 'calc(100vw - 16px)',
        overflowX: 'auto',
      }}
    >
      {MODES.map((m) => {
        const isCurrent = active === m.id;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => setDevDataMode(m.id)}
            style={{
              border: 'none',
              borderRadius: '6px',
              padding: '5px 9px',
              minHeight: '24px',
              height: '24px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: '11px',
              fontWeight: isCurrent ? 700 : 500,
              background: isCurrent ? '#ffffff' : 'transparent',
              color: isCurrent ? '#111827' : '#4b5563',
              boxShadow: isCurrent ? '0 1px 2px rgba(0,0,0,0.12)' : 'none',
              whiteSpace: 'nowrap',
            }}
          >
            {m.label}
          </button>
        );
      })}
      <button
        type="button"
        aria-label="Hide Break-UI bar"
        title="Exit Break-UI mode and hide bar"
        onClick={() => setDevDataMode('live')}
        style={{
          border: 'none',
          borderRadius: '6px',
          padding: '5px 7px',
          minHeight: '24px',
          height: '24px',
          cursor: 'pointer',
          fontFamily: 'inherit',
          fontSize: '12px',
          fontWeight: 700,
          background: 'transparent',
          color: '#6b7280',
        }}
      >
        ×
      </button>
    </div>
  );
}
