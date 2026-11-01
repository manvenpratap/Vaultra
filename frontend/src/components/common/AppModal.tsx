import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  CheckCircle2, AlertCircle, AlertTriangle, ShieldAlert, 
  Info, X, Loader2 
} from 'lucide-react';
import { AppModalOptions, ModalReceiptItem } from '../../context/AppModalContext';
import './AppModal.css';

export interface AppModalHostProps {
  isOpen: boolean;
  type: 'success' | 'error' | 'confirm' | 'info';
  options: AppModalOptions;
  onClose: () => void;
}

export function AppModalHost({
  isOpen,
  type,
  options,
  onClose
}: AppModalHostProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);

  // Lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = orig;
    };
  }, [isOpen]);

  // Auto focus primary button
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        primaryBtnRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!isSubmitting) {
          if (type === 'confirm' && options.onCancel) {
            options.onCancel();
          }
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, type, options, onClose]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    if (options.onConfirm) {
      try {
        setIsSubmitting(true);
        const res = options.onConfirm();
        if (res instanceof Promise) {
          await res;
        }
      } catch (err) {
        console.error('Modal confirm error:', err);
      } finally {
        setIsSubmitting(false);
        onClose();
      }
    } else {
      onClose();
    }
  };

  const handleCancel = () => {
    if (isSubmitting) return;
    if (options.onCancel) {
      options.onCancel();
    }
    onClose();
  };

  const handleAction = () => {
    if (options.onAction) {
      options.onAction();
    }
    onClose();
  };

  // Resolve Badge
  const badgeText = options.badge || (
    type === 'success' ? 'TRANSACTION // SUCCESS' :
    type === 'error' ? 'TRANSACTION // FAILED' :
    type === 'confirm' ? 'ACTION // CONFIRMATION' :
    'SYSTEM // NOTICE'
  );

  // Normalize Receipt
  let receiptItems: ModalReceiptItem[] = [];
  if (options.receipt) {
    if (Array.isArray(options.receipt)) {
      receiptItems = options.receipt;
    } else {
      receiptItems = Object.entries(options.receipt)
        .filter(([_, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => ({
          label: k.replace(/_/g, ' '),
          value: String(v)
        }));
    }
  }

  const modalContent = (
    <div 
      className="app-modal-overlay" 
      role="dialog" 
      aria-modal="true" 
      onClick={() => {
        if (!isSubmitting) {
          if (type === 'confirm' && options.onCancel) options.onCancel();
          onClose();
        }
      }}
    >
      <div 
        className="app-modal-container" 
        onClick={e => e.stopPropagation()}
      >
        {/* Subtle Ambient Flare */}
        <div className={`app-modal-flare type-${type}`} aria-hidden="true" />

        {/* Modal Header */}
        <div className="app-modal-header">
          <span className={`app-modal-badge mono type-${type}`}>
            <span className="app-modal-dot" />
            {badgeText}
          </span>
          <button 
            type="button" 
            className="app-modal-close-btn" 
            onClick={() => {
              if (!isSubmitting) {
                if (type === 'confirm' && options.onCancel) options.onCancel();
                onClose();
              }
            }}
            disabled={isSubmitting}
            aria-label="Close dialog"
          >
            <X size={16} />
          </button>
        </div>

        {/* Dynamic Icon */}
        <div className={`app-modal-icon-box type-${type}`}>
          {type === 'success' && <CheckCircle2 size={34} />}
          {type === 'error' && <AlertCircle size={34} />}
          {type === 'confirm' && (options.danger ? <AlertTriangle size={34} /> : <ShieldAlert size={34} />)}
          {type === 'info' && <Info size={34} />}
        </div>

        {/* Title & Message */}
        <h3 className="app-modal-title">{options.title}</h3>
        {options.message && (
          <p className="app-modal-message">{options.message}</p>
        )}

        {/* Monospaced Receipt Card */}
        {receiptItems.length > 0 && (
          <div className="app-modal-receipt mono">
            {receiptItems.map((item, idx) => (
              <div key={idx} className="app-modal-receipt-row">
                <span className="app-modal-receipt-k">{item.label}:</span>
                <span className={`app-modal-receipt-v ${item.highlight ? 'highlight' : ''}`}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        )}

        {options.children}

        {/* Action Buttons */}
        <div className="app-modal-actions">
          {type === 'confirm' ? (
            <>
              <button 
                type="button" 
                className="btn-secondary" 
                onClick={handleCancel}
                disabled={isSubmitting}
              >
                {options.cancelLabel || 'Cancel'}
              </button>
              <button 
                ref={primaryBtnRef}
                type="button" 
                className={options.danger ? 'btn-danger btn-modal-danger' : 'btn-primary'} 
                onClick={handleConfirm}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={14} className="spin" />
                    <span>Processing…</span>
                  </>
                ) : (
                  <span>{options.confirmLabel || 'Confirm'}</span>
                )}
              </button>
            </>
          ) : (
            <button 
              ref={primaryBtnRef}
              type="button" 
              className="btn-primary" 
              onClick={handleAction}
            >
              <span>{options.actionLabel || 'Done'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
