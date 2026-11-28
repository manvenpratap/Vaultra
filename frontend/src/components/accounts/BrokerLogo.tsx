import React, { useState } from 'react';
import './BrokerLogo.css';

export type BrokerType = 'ZERODHA' | 'UPSTOX' | 'zerodha' | 'upstox' | 'angelone' | 'groww' | string;

export interface BrokerLogoProps {
  broker?: BrokerType;
  size?: 'xs' | 'sm' | 'md' | 'lg' | number;
  variant?: 'badge' | 'icon' | 'mark';
  showName?: boolean;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

// Online primary and CDN fallback sources
const ONLINE_LOGOS: Record<string, { primary: string; fallback: string; name: string }> = {
  zerodha: {
    primary: 'https://kite.zerodha.com/static/images/kite-logo.svg',
    fallback: 'https://www.google.com/s2/favicons?domain=zerodha.com&sz=128',
    name: 'Zerodha',
  },
  upstox: {
    primary: 'https://assets.upstox.com/content/assets/images/logos/UPSTOX/UPSTOX.png',
    fallback: 'https://www.google.com/s2/favicons?domain=upstox.com&sz=128',
    name: 'Upstox',
  },
  angelone: {
    primary: 'https://www.google.com/s2/favicons?domain=angelone.in&sz=128',
    fallback: '/logos/angelone-icon.png',
    name: 'Angel One',
  },
  groww: {
    primary: 'https://www.google.com/s2/favicons?domain=groww.in&sz=128',
    fallback: '/logos/groww-icon.png',
    name: 'Groww',
  },
};

export const BrokerLogo: React.FC<BrokerLogoProps> = ({
  broker = 'zerodha',
  size = 'sm',
  variant = 'badge',
  showName = false,
  className = '',
  style,
  title,
}) => {
  const [imgError, setImgError] = useState(false);
  const [useFallback, setUseFallback] = useState(false);

  const normalizedBroker = (broker || '').toLowerCase().trim();
  const isZerodha = normalizedBroker.includes('zerodha') || normalizedBroker === 'kite';
  const isUpstox = normalizedBroker.includes('upstox');
  const isAngel = normalizedBroker.includes('angel');
  const isGroww = normalizedBroker.includes('groww');

  const key = isZerodha ? 'zerodha' : isUpstox ? 'upstox' : isAngel ? 'angelone' : isGroww ? 'groww' : 'zerodha';
  const config = ONLINE_LOGOS[key] || ONLINE_LOGOS.zerodha;
  const displayName = title || config.name;

  // Resolve pixel dimensions based on size
  let pxSize = 16;
  if (typeof size === 'number') {
    pxSize = size;
  } else {
    switch (size) {
      case 'xs':
        pxSize = 13;
        break;
      case 'sm':
        pxSize = 16;
        break;
      case 'md':
        pxSize = 20;
        break;
      case 'lg':
        pxSize = 26;
        break;
    }
  }

  const handleImageError = () => {
    if (!useFallback) {
      setUseFallback(true);
    } else {
      setImgError(true);
    }
  };

  const imageSrc = useFallback ? config.fallback : config.primary;

  // Inline SVG fallback in case of strict offline or network block
  const renderFallbackVector = () => {
    if (isZerodha) {
      return (
        <svg
          viewBox="0 0 90 60"
          width={pxSize * 1.5}
          height={pxSize}
          className="broker-svg-vector"
          aria-hidden="true"
        >
          <polygon points="30 0 0 30 30 60 60 30 90 0 30 0" fill="#f6461a" />
          <polygon points="30 60 60 30 90 60 30 60" fill="#db342c" />
        </svg>
      );
    }
    if (isUpstox) {
      return (
        <svg
          viewBox="0 0 24 24"
          width={pxSize}
          height={pxSize}
          className="broker-svg-vector"
          aria-hidden="true"
        >
          <rect width="24" height="24" rx="5" fill="#542087" />
          <path
            d="M6 7v6c0 2.2 1.8 4 4 4s4-1.8 4-4V7h-2.5v6c0 .8-.7 1.5-1.5 1.5s-1.5-.7-1.5-1.5V7H6z"
            fill="#ffffff"
          />
        </svg>
      );
    }
    return (
      <span className="broker-fallback-initial" style={{ width: pxSize, height: pxSize }}>
        {displayName.charAt(0)}
      </span>
    );
  };

  const content = (
    <>
      {!imgError ? (
        <img
          src={imageSrc}
          alt={displayName}
          className={`broker-logo-img broker-${key}`}
          style={{
            height: pxSize,
            width: isZerodha && !useFallback ? pxSize * 1.5 : pxSize,
            objectFit: 'contain',
          }}
          onError={handleImageError}
          loading="lazy"
        />
      ) : (
        renderFallbackVector()
      )}
      {showName && <span className="broker-logo-text">{displayName}</span>}
    </>
  );

  if (variant === 'icon' || variant === 'mark') {
    return (
      <span
        className={`broker-logo-icon-wrap broker-${key} ${className}`}
        style={style}
        title={displayName}
        aria-label={displayName}
      >
        {content}
      </span>
    );
  }

  return (
    <span
      className={`broker-logo-badge broker-${key} size-${typeof size === 'string' ? size : 'custom'} ${className}`}
      style={style}
      title={displayName}
      aria-label={displayName}
    >
      {content}
    </span>
  );
};

export default BrokerLogo;

