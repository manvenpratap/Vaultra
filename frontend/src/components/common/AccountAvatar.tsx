import React, { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Account } from '../../types';
import { extractGraphemeInitial } from '../../utils/formatters';
import { BrokerLogo } from '../accounts/BrokerLogo';

const SAFE_AVATAR_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

interface AccountAvatarProps {
  account?: (Partial<Omit<Account, 'broker'>> & { broker?: string }) | null;
  label?: string;
  broker?: string;
  avatarUrl?: string;
  size?: number;
  rounded?: 'full' | 'md';
  showBrokerBadge?: boolean;
  showHoverDetails?: boolean;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

/**
 * Displays a personalized profile photo for a family vault account,
 * gracefully falling back to a broker-tinted initial badge, with an
 * optional corner broker logo badge and delayed hover details popover.
 */
export const AccountAvatar = memo(function AccountAvatar({
  account,
  label,
  broker,
  avatarUrl,
  size = 24,
  rounded = 'md',
  showBrokerBadge = true,
  showHoverDetails = true,
  className = '',
  style,
  title,
}: AccountAvatarProps) {
  const resolvedLabel = label || account?.label || 'A';
  const resolvedBroker = (broker || account?.broker || '').toUpperCase();
  const rawPhoto = (avatarUrl ?? account?.avatarUrl ?? account?.avatar_url ?? '').trim();
  const resolvedPhoto = rawPhoto && SAFE_AVATAR_RE.test(rawPhoto) ? rawPhoto : '';
  const initial = extractGraphemeInitial(resolvedLabel, 'A');
  const bg = resolvedBroker === 'UPSTOX' ? '#6b21a8' : '#0043a8';
  const borderRadius = rounded === 'full' ? '50%' : `${Math.max(6, Math.round(size * 0.28))}px`;
  const fontSize = Math.max(9, Math.round(size * 0.44));
  const hasBadge = showBrokerBadge && (resolvedBroker === 'ZERODHA' || resolvedBroker === 'UPSTOX');
  const badgeDim = Math.max(9, Math.min(13, Math.round(size * 0.34)));
  const badgeOffset = -Math.max(2, Math.round(badgeDim * 0.38));
  const badgeIconPx = resolvedBroker === 'ZERODHA'
    ? Math.max(4.5, Number((badgeDim * 0.48).toFixed(1)))
    : Math.max(5.5, Number((badgeDim * 0.62).toFixed(1)));

  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);

  const clearTimers = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  useEffect(() => {
    if (!popoverPos) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverPos(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [popoverPos]);

  const handleMouseEnter = () => {
    if (!showHoverDetails) return;
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    hoverTimerRef.current = window.setTimeout(() => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      const top = rect.bottom + 8 + 110 > window.innerHeight ? Math.max(8, rect.top - 108) : rect.bottom + 8;
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - 248);
      setPopoverPos({ top, left });
    }, 300);
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    leaveTimerRef.current = window.setTimeout(() => {
      setPopoverPos(null);
    }, 120);
  };

  const userId = account?.userId || account?.user_id || '';
  const statusStr = account?.status;
  const allocPct = account?.holdingsAllocationPct !== undefined
    ? account.holdingsAllocationPct
    : (account?.allocationWeight !== undefined ? Number((account.allocationWeight * 100).toFixed(1)) : undefined);

  const innerStyle: React.CSSProperties = {
    width: `${size}px`,
    height: `${size}px`,
    minWidth: `${size}px`,
    minHeight: `${size}px`,
    borderRadius,
    background: resolvedPhoto ? 'transparent' : bg,
    color: '#ffffff',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 800,
    fontSize: `${fontSize}px`,
    lineHeight: 1,
    overflow: 'hidden',
    flexShrink: 0,
    userSelect: 'none',
  };

  return (
    <span
      ref={anchorRef}
      className={`vaultra-account-avatar ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleMouseEnter}
      onBlur={handleMouseLeave}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        minHeight: `${size}px`,
        marginRight: hasBadge ? '2px' : undefined,
        borderRadius,
        flexShrink: 0,
        padding: 0,
        boxSizing: 'border-box',
        ...style,
      }}
      title={showHoverDetails ? undefined : (title || resolvedLabel)}
    >
      <span className="vaultra-avatar-image-box" style={innerStyle}>
        {resolvedPhoto ? (
          <img
            src={resolvedPhoto}
            alt={resolvedLabel}
            decoding="async"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
        ) : (
          initial
        )}
      </span>
      {hasBadge && (
        <span
          className="vaultra-avatar-broker-badge"
          style={{
            position: 'absolute',
            top: `${badgeOffset}px`,
            right: `${badgeOffset}px`,
            width: `${badgeDim}px`,
            height: `${badgeDim}px`,
            borderRadius: '999px',
            background: 'var(--bg-card, #191c33)',
            border: '1px solid var(--bg-primary, #111322)',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.35)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 2,
          }}
          aria-hidden="true"
        >
          <BrokerLogo broker={resolvedBroker} size={badgeIconPx} variant="icon" />
        </span>
      )}
      {popoverPos && typeof document !== 'undefined' && createPortal(
        <div
          role="tooltip"
          className="account-avatar-popover"
          style={{
            position: 'fixed',
            top: `${popoverPos.top}px`,
            left: `${popoverPos.left}px`,
            zIndex: 9999,
            minWidth: '210px',
            maxWidth: '250px',
            padding: '10px 12px',
            borderRadius: '10px',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.14))',
            background: 'var(--bg-primary, #111322)',
            color: 'var(--text-primary, #f8fafc)',
            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.38)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            pointerEvents: 'none',
          }}
        >
          <AccountAvatar
            account={account}
            label={resolvedLabel}
            broker={resolvedBroker}
            avatarUrl={resolvedPhoto}
            size={32}
            rounded="md"
            showBrokerBadge={true}
            showHoverDetails={false}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
            <strong style={{ fontSize: '12.5px', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {resolvedLabel}
            </strong>
            <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary, #94a3b8)' }}>
              {resolvedBroker || 'VAULT'}{userId ? ` · ${userId}` : ''}
            </span>
            {(statusStr || allocPct !== undefined) && (
              <span className="mono" style={{ fontSize: '10.5px', color: statusStr === 'connected' ? 'var(--profit-green, #10b981)' : 'var(--text-muted, #94a3b8)' }}>
                {statusStr ? statusStr.toUpperCase() : ''}{statusStr && allocPct !== undefined ? ' · ' : ''}{allocPct !== undefined ? `${allocPct}% Alloc` : ''}
              </span>
            )}
          </div>
        </div>,
        document.body
      )}
    </span>
  );
});

/**
 * Center-crops and compresses an uploaded image file to a compact square JPEG data URL
 * suitable for persistent local vault storage.
 */
export function resizeImageToAvatarDataUrl(file: File, targetSize = 128): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
