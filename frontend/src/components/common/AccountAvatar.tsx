import React, { memo } from 'react';
import { Account } from '../../types';

const SAFE_AVATAR_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

interface AccountAvatarProps {
  account?: Partial<Account> | null;
  label?: string;
  broker?: string;
  avatarUrl?: string;
  size?: number;
  rounded?: 'full' | 'md';
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

/**
 * Displays a personalized profile photo for a family vault account,
 * gracefully falling back to a broker-tinted initial badge.
 */
export const AccountAvatar = memo(function AccountAvatar({
  account,
  label,
  broker,
  avatarUrl,
  size = 24,
  rounded = 'full',
  className = '',
  style,
  title,
}: AccountAvatarProps) {
  const resolvedLabel = label || account?.label || 'A';
  const resolvedBroker = (broker || account?.broker || '').toUpperCase();
  const rawPhoto = (avatarUrl ?? account?.avatarUrl ?? account?.avatar_url ?? '').trim();
  const resolvedPhoto = rawPhoto && SAFE_AVATAR_RE.test(rawPhoto) ? rawPhoto : '';
  const initial = resolvedLabel.trim().charAt(0).toUpperCase() || 'A';
  const bg = resolvedBroker === 'UPSTOX' ? '#6b21a8' : '#0043a8';
  const borderRadius = rounded === 'full' ? '50%' : `${Math.max(6, Math.round(size * 0.28))}px`;
  const fontSize = Math.max(9, Math.round(size * 0.44));

  const baseStyle: React.CSSProperties = {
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
    ...style,
  };

  if (resolvedPhoto) {
    return (
      <span className={`vaultra-account-avatar ${className}`} style={baseStyle} title={title || resolvedLabel}>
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
      </span>
    );
  }

  return (
    <span className={`vaultra-account-avatar ${className}`} style={baseStyle} title={title || resolvedLabel}>
      {initial}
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
