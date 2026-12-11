import React, { useEffect, useRef, useState } from 'react';

export interface HoldToConfirmButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  onConfirm: () => void | Promise<void>;
  holdMs?: number;
  holdHint?: string;
  children: React.ReactNode;
}

/**
 * Shared safety-gate button for irreversible trading/liquidation actions.
 * Prevents fat-finger clicks via a 1.2s continuous pointer or Space/Enter hold
 * backed by a GPU clip-path progress sweep that snaps back on early release.
 */
export function HoldToConfirmButton({
  onConfirm,
  holdMs = 1200,
  holdHint = 'Hold to confirm',
  disabled = false,
  className = '',
  title,
  children,
  style,
  ...rest
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const clearHold = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  };

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const beginHold = () => {
    if (disabled || holding) return;
    completedRef.current = false;
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      completedRef.current = true;
      setHolding(false);
      void onConfirm();
    }, holdMs);
  };

  const cancelHold = () => {
    if (completedRef.current) {
      completedRef.current = false;
      return;
    }
    clearHold();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      className={`hold-confirm-btn ${holding ? 'is-holding' : ''} ${className}`.trim()}
      title={title ? `${title} (${holdHint})` : holdHint}
      aria-busy={holding || undefined}
      style={{ ...style, ['--hold-duration' as string]: `${holdMs}ms` }}
      onPointerDown={(e) => {
        if (e.button === 0 || e.pointerType !== 'mouse') beginHold();
      }}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
      onBlur={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          beginHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          cancelHold();
        }
      }}
      {...rest}
    >
      <span className="hold-confirm-content">
        {holding ? `${holdHint}…` : children}
      </span>
    </button>
  );
}
