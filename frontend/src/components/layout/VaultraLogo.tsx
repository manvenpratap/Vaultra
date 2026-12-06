import { useState } from 'react';

interface VaultraLogoProps {
  size?: number;
  className?: string;
  showText?: boolean;
}

export function VaultraLogo({ size = 28, className = '', showText = false }: VaultraLogoProps) {
  const [pulsing, setPulsing] = useState(false);

  const handleDoubleClick = () => {
    setPulsing(true);
    window.dispatchEvent(
      new CustomEvent('vaultra:aurora', {
        detail: { message: 'Vaultra Core Calibrated · Zero-Drift Telemetry' },
      }),
    );
    window.setTimeout(() => setPulsing(false), 900);
  };

  return (
    <div
      className={`vaultra-logo-container ${pulsing ? 'vaultra-logo-pulse' : ''} ${className}`}
      onDoubleClick={handleDoubleClick}
      title="Vaultra · Double-click for Quant Pulse"
      style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ filter: 'drop-shadow(0 0 10px rgba(0, 245, 212, 0.35))' }}
      >
        <defs>
          {/* Cyber Cyan to Emerald Gradient */}
          <linearGradient id="vaultraCyanGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00F5D4" />
            <stop offset="100%" stopColor="#01F4FF" />
          </linearGradient>

          {/* Electric Amber to Gold Gradient */}
          <linearGradient id="vaultraAmberGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FF9F1C" />
            <stop offset="100%" stopColor="#FFC107" />
          </linearGradient>

          {/* Glowing Ring Gradient */}
          <linearGradient id="vaultraShieldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(0, 245, 212, 0.6)" />
            <stop offset="100%" stopColor="rgba(255, 159, 28, 0.2)" />
          </linearGradient>
        </defs>

        {/* Outer Hexagonal Shield Vault Ring */}
        <polygon
          points="20,2 36,10 36,30 20,38 4,30 4,10"
          fill="var(--bg-secondary)"
          stroke="url(#vaultraShieldGrad)"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Left Wing Vector of V */}
        <path
          d="M10 12 L20 32 L15 32 L7 16 Z"
          fill="url(#vaultraCyanGrad)"
        />

        {/* Right Wing Vector of V */}
        <path
          d="M30 12 L20 32 L25 32 L33 16 Z"
          fill="url(#vaultraAmberGrad)"
        />

        {/* Center Interlocking Vault Apex Core */}
        <polygon
          points="20,10 24,18 20,24 16,18"
          fill="#ffffff"
          opacity="0.95"
        />
      </svg>

      {showText && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="logo-text" style={{ fontSize: '18px', fontWeight: '900', letterSpacing: '1.5px', color: 'var(--text-primary)', lineHeight: 1 }}>
            VAULTRA
          </span>
          <span className="logo-sub mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)', letterSpacing: '1px', marginTop: '3px' }}>
            FAMILY WEALTH ENGINE
          </span>
        </div>
      )}
    </div>
  );
}
