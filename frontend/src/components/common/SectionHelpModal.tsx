import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X, BookOpen, Cpu, ShieldCheck, Sparkles, CheckCircle2 } from 'lucide-react';
import './SectionHelpModal.css';

export interface SectionHelpContent {
  title: string;
  badge?: string;
  summary: string;
  features?: string[];
  methodology?: { label: string; text: string }[];
  tips?: string[];
}

interface SectionHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  content: SectionHelpContent;
}

export function SectionHelpModal({ isOpen, onClose, content }: SectionHelpModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modal = (
    <div className="section-help-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div role="presentation" className="section-help-container" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="section-help-header">
          <div className="section-help-header-left">
            <span className="section-help-badge mono">
              <BookOpen size={12} /> {content.badge || 'WORKSTATION GUIDE'}
            </span>
            <h2 className="section-help-title">{content.title}</h2>
          </div>
          <button
            type="button"
            className="section-help-close-btn"
            onClick={onClose}
            aria-label="Close help"
            title="Close documentation (Esc)"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="section-help-body">
          {/* Summary / Mission */}
          <div className="section-help-card summary-card">
            <p className="section-help-summary-text">{content.summary}</p>
          </div>

          {/* Features Inventory */}
          {content.features && content.features.length > 0 && (
            <div className="section-help-section">
              <h3 className="section-help-subtitle">
                <Sparkles size={14} style={{ color: 'var(--accent-cyan)' }} /> Feature Capabilities
              </h3>
              <ul className="section-help-feature-list">
                {content.features.map((feat, idx) => (
                  <li key={idx} className="section-help-feature-item">
                    <CheckCircle2 size={14} className="feature-check-icon" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Technical Methodology & Calculations */}
          {content.methodology && content.methodology.length > 0 && (
            <div className="section-help-section">
              <h3 className="section-help-subtitle">
                <Cpu size={14} style={{ color: 'var(--accent-amber)' }} /> Formulas &amp; Methodology
              </h3>
              <div className="section-help-methodology-grid">
                {content.methodology.map((m, idx) => (
                  <div key={idx} className="methodology-card">
                    <span className="methodology-label mono">{m.label}</span>
                    <p className="methodology-text">{m.text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Professional Pro-Tips */}
          {content.tips && content.tips.length > 0 && (
            <div className="section-help-section">
              <h3 className="section-help-subtitle">
                <ShieldCheck size={14} style={{ color: 'var(--profit-green)' }} /> Pro Tips &amp; Keyboard Shortcuts
              </h3>
              <div className="section-help-tips-card">
                {content.tips.map((tip, idx) => (
                  <div key={idx} className="tip-row">
                    <span className="tip-bullet mono">#{idx + 1}</span>
                    <span>{tip}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="section-help-footer">
          <button type="button" className="section-help-dismiss-btn" onClick={onClose}>
            Got it, dismiss guide
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}

interface SectionHelpButtonProps {
  onClick: () => void;
  title?: string;
  label?: string;
}

export function SectionHelpButton({ onClick, title = 'Section Help & Methodology', label }: SectionHelpButtonProps) {
  const tooltipText = label ? `${label} — ${title}` : title;
  return (
    <button
      type="button"
      className="section-help-trigger-btn spell-haptic"
      onClick={onClick}
      title={tooltipText}
      data-tooltip={tooltipText}
      aria-label={tooltipText}
    >
      <HelpCircle size={15} />
    </button>
  );
}
