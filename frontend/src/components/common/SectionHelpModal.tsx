import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  HelpCircle,
  X,
  BookOpen,
  Cpu,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  GitBranch,
  Calculator,
  Lightbulb,
  ArrowRight,
  ArrowDown,
} from 'lucide-react';
import { useGuide } from '../../context/guideStore';
import './SectionHelpModal.css';

export type GuideDiagramTone = 'cyan' | 'indigo' | 'emerald' | 'amber' | 'rose';

export interface SectionHelpDiagramNode {
  title: string;
  sub?: string;
  tone?: GuideDiagramTone;
}

export interface SectionHelpDiagramBranch {
  group: string;
  items: string[];
  note?: string;
  tone?: GuideDiagramTone;
}

export interface SectionHelpDiagram {
  title: string;
  caption?: string;
  flow?: SectionHelpDiagramNode[];
  branches?: SectionHelpDiagramBranch[];
}

export interface SectionHelpCalculation {
  name: string;
  formula: string;
  variables?: string[];
  example: string;
}

export interface SectionHelpExample {
  title: string;
  setup: string;
  steps: string[];
  result: string;
}

export interface SectionHelpContent {
  title: string;
  badge?: string;
  summary: string;
  diagram?: SectionHelpDiagram;
  features?: string[];
  calculations?: SectionHelpCalculation[];
  examples?: SectionHelpExample[];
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
    <div className="section-help-overlay" role="dialog" aria-modal="true" aria-label={content.title} onClick={onClose}>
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

          {/* Interactive Architecture & Signal Flow Diagram */}
          {content.diagram && (content.diagram.flow?.length || content.diagram.branches?.length) && (
            <div className="section-help-section">
              <h3 className="section-help-subtitle">
                <GitBranch size={14} className="help-icon-cyan" /> Architecture &amp; Decision Flow Diagram
              </h3>
              <div className="section-help-diagram-card">
                <div className="diagram-header-row">
                  <span className="diagram-title mono">{content.diagram.title}</span>
                  {content.diagram.caption && (
                    <span className="diagram-caption">{content.diagram.caption}</span>
                  )}
                </div>

                {content.diagram.flow && content.diagram.flow.length > 0 && (
                  <div className="diagram-flow-rail" role="list" aria-label={content.diagram.title}>
                    {content.diagram.flow.map((node, idx) => (
                      <div key={idx} className="diagram-flow-step-wrap" role="listitem">
                        <div className={`diagram-node tone-${node.tone || 'indigo'}`}>
                          <span className="diagram-node-step mono">{String(idx + 1).padStart(2, '0')}</span>
                          <div className="diagram-node-title">{node.title}</div>
                          {node.sub && <div className="diagram-node-sub">{node.sub}</div>}
                        </div>
                        {idx < content.diagram!.flow!.length - 1 && (
                          <div className="diagram-connector" aria-hidden="true">
                            <ArrowRight size={14} className="connector-horiz" />
                            <ArrowDown size={14} className="connector-vert" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {content.diagram.branches && content.diagram.branches.length > 0 && (
                  <div className="diagram-branches-grid">
                    {content.diagram.branches.map((br, idx) => (
                      <div key={idx} className={`diagram-branch-box tone-${br.tone || 'cyan'}`}>
                        <div className="diagram-branch-title mono">{br.group}</div>
                        <ul className="diagram-branch-list">
                          {br.items.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                        {br.note && <div className="diagram-branch-note">{br.note}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Formulas & Worked Mathematical Calculations */}
          {content.calculations && content.calculations.length > 0 && (
            <div className="section-help-section">
              <h3 className="section-help-subtitle">
                <Calculator size={14} className="help-icon-indigo" /> Quantitative Calculations &amp; Formulas
              </h3>
              <div className="section-help-calc-grid">
                {content.calculations.map((calc, idx) => (
                  <div key={idx} className="help-calc-card">
                    <div className="help-calc-name">{calc.name}</div>
                    <pre className="help-calc-formula mono">{calc.formula}</pre>
                    {calc.variables && calc.variables.length > 0 && (
                      <ul className="help-calc-vars">
                        {calc.variables.map((v, i) => (
                          <li key={i}>{v}</li>
                        ))}
                      </ul>
                    )}
                    <div className="help-calc-example">
                      <span className="help-calc-example-lbl mono">WORKED CALCULATION</span>
                      <p className="help-calc-example-text">{calc.example}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Concrete End-to-End Worked Scenarios */}
          {content.examples && content.examples.length > 0 && (
            <div className="section-help-section">
              <h3 className="section-help-subtitle">
                <Lightbulb size={14} className="help-icon-amber" /> Step-by-Step Worked Examples
              </h3>
              <div className="section-help-examples-grid">
                {content.examples.map((ex, idx) => (
                  <div key={idx} className="help-example-card">
                    <div className="help-example-title">{ex.title}</div>
                    <div className="help-example-setup">{ex.setup}</div>
                    <ol className="help-example-steps">
                      {ex.steps.map((st, i) => (
                        <li key={i}>{st}</li>
                      ))}
                    </ol>
                    <div className="help-example-result">
                      <span className="help-example-result-lbl mono">RESULT</span>
                      <span>{ex.result}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Features Inventory */}
          {content.features && content.features.length > 0 && (
            <div className="section-help-section">
              <h3 className="section-help-subtitle">
                <Sparkles size={14} className="help-icon-cyan" /> Feature Capabilities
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

          {/* Technical Methodology Notes */}
          {content.methodology && content.methodology.length > 0 && (
            <div className="section-help-section">
              <h3 className="section-help-subtitle">
                <Cpu size={14} className="help-icon-amber" /> Methodology &amp; Statutory Rules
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
                <ShieldCheck size={14} className="help-icon-emerald" /> Pro Tips &amp; Operational Checks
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
  onClick?: () => void;
  guideKey?: string;
  title?: string;
  label?: string;
}

export function SectionHelpButton({
  onClick,
  guideKey,
  title = 'Detailed Guide, Diagrams & Worked Math',
  label,
}: SectionHelpButtonProps) {
  const { openGuide } = useGuide();
  const tooltipText = label ? `${label} — ${title}` : title;
  const handleClick = () => {
    if (onClick) onClick();
    else openGuide(guideKey);
  };

  return (
    <button
      type="button"
      className={`section-help-trigger-btn spell-haptic ${label ? 'with-label' : ''}`}
      onClick={handleClick}
      title={tooltipText}
      data-tooltip={tooltipText}
      aria-label={tooltipText}
    >
      <HelpCircle size={14} />
      {label && <span className="section-help-trigger-label">{label}</span>}
    </button>
  );
}
