import React, { useState } from 'react';
import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import './ProgressiveReveal.css';

interface ProgressiveRevealProps {
  title: string;
  subtitle?: string;
  badge?: string | number;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  buttonTestId?: string;
  revealLabel?: string;
  hideLabel?: string;
  children: React.ReactNode;
  className?: string;
}

export function ProgressiveReveal({
  title,
  subtitle,
  badge,
  icon,
  defaultOpen = false,
  open,
  onToggle,
  buttonTestId,
  revealLabel = 'Reveal Details',
  hideLabel = 'Hide Details',
  children,
  className = '',
}: ProgressiveRevealProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = typeof open === 'boolean';
  const isOpen = isControlled ? open : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (!isControlled) setInternalOpen(next);
    onToggle?.(next);
  };

  return (
    <section className={`progressive-reveal-wrap ${isOpen ? 'is-open' : ''} ${className}`}>
      <div className="progressive-reveal-bar">
        <div className="progressive-reveal-meta">
          {icon && <span className="progressive-reveal-icon">{icon}</span>}
          <div className="progressive-reveal-text">
            <div className="progressive-reveal-title-row">
              <span className="progressive-reveal-title">{title}</span>
              {badge !== undefined && badge !== null && badge !== '' && (
                <span className="progressive-reveal-badge mono">{badge}</span>
              )}
            </div>
            {subtitle && <div className="progressive-reveal-subtitle">{subtitle}</div>}
          </div>
        </div>

        <button
          type="button"
          className="progressive-reveal-btn"
          aria-expanded={isOpen}
          data-testid={buttonTestId}
          onClick={handleToggle}
        >
          {isOpen ? <EyeOff size={14} /> : <Eye size={14} />}
          <span>{isOpen ? hideLabel : revealLabel}</span>
          <ChevronDown size={14} className={`progressive-reveal-chevron ${isOpen ? 'rotated' : ''}`} />
        </button>
      </div>

      {isOpen && (
        <div className="progressive-reveal-body">
          {children}
        </div>
      )}
    </section>
  );
}
