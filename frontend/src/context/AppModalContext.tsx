import { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef, ReactNode } from 'react';
import { AppModalHost } from '../components/common/AppModal';

let activeShowConfirmBridge: ((opts: AppModalOptions) => void) | null = null;
let activeShowErrorBridge: ((opts: AppModalOptions) => void) | null = null;
let activeShowSuccessBridge: ((opts: AppModalOptions) => void) | null = null;
let pendingConfirmResolver: ((confirmed: boolean) => void) | null = null;

/**
 * Promise-based confirmation helper wired through AppModalHost when mounted.
 * Replaces blocking native window.confirm() popups across ledger & workflow screens.
 */
export function requestAppConfirm(
  message: string,
  options: { title?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean } = {}
): Promise<boolean> {
  if (!activeShowConfirmBridge) {
    return Promise.resolve(false);
  }
  if (pendingConfirmResolver) {
    pendingConfirmResolver(false);
    pendingConfirmResolver = null;
  }
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const settle = (value: boolean) => {
      if (settled) return;
      settled = true;
      if (pendingConfirmResolver === settle) pendingConfirmResolver = null;
      resolve(value);
    };
    pendingConfirmResolver = settle;
    activeShowConfirmBridge!({
      title: options.title || 'Confirm Action',
      message,
      confirmLabel: options.confirmLabel || 'Delete Record',
      cancelLabel: options.cancelLabel || 'Cancel',
      danger: options.danger ?? true,
      onConfirm: () => settle(true),
      onCancel: () => settle(false),
    });
  });
}

export function notifyAppError(message: string, title = 'Operation Failed'): void {
  if (activeShowErrorBridge) {
    activeShowErrorBridge({ title, message });
  }
}

export function notifyAppSuccess(message: string, title = 'Completed'): void {
  if (activeShowSuccessBridge) {
    activeShowSuccessBridge({ title, message });
  }
}

export interface ModalReceiptItem {
  label: string;
  value: string | number;
  highlight?: boolean;
}

export interface AppModalOptions {
  title: string;
  message?: string;
  badge?: string;
  receipt?: ModalReceiptItem[] | Record<string, string | number | undefined>;
  actionLabel?: string;
  onAction?: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm?: () => void | Promise<void>;
  onCancel?: () => void;
  children?: ReactNode;
}

export interface AppModalContextValue {
  showSuccess: (opts: AppModalOptions) => void;
  showError: (opts: AppModalOptions) => void;
  showConfirm: (opts: AppModalOptions) => void;
  showInfo: (opts: AppModalOptions) => void;
  closeModal: () => void;
}

const AppModalContext = createContext<AppModalContextValue | undefined>(undefined);

export function AppModalProvider({ children }: { children: ReactNode }) {
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    type: 'success' | 'error' | 'confirm' | 'info';
    options: AppModalOptions;
  }>({
    isOpen: false,
    type: 'info',
    options: { title: '', message: '' }
  });

  const closeModal = useCallback(() => {
    setModalState(prev => ({ ...prev, isOpen: false }));
  }, []);

  const showSuccess = useCallback((options: AppModalOptions) => {
    setModalState({ isOpen: true, type: 'success', options });
  }, []);

  const showError = useCallback((options: AppModalOptions) => {
    setModalState({ isOpen: true, type: 'error', options });
  }, []);

  const showConfirm = useCallback((options: AppModalOptions) => {
    setModalState({ isOpen: true, type: 'confirm', options });
  }, []);

  const showInfo = useCallback((options: AppModalOptions) => {
    setModalState({ isOpen: true, type: 'info', options });
  }, []);

  const value = useMemo(
    () => ({ showSuccess, showError, showConfirm, showInfo, closeModal }),
    [showSuccess, showError, showConfirm, showInfo, closeModal]
  );

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    activeShowConfirmBridge = showConfirm;
    activeShowErrorBridge = showError;
    activeShowSuccessBridge = showSuccess;
    return () => {
      mountedRef.current = false;
      if (activeShowConfirmBridge === showConfirm) activeShowConfirmBridge = null;
      if (activeShowErrorBridge === showError) activeShowErrorBridge = null;
      if (activeShowSuccessBridge === showSuccess) activeShowSuccessBridge = null;
      if (pendingConfirmResolver) {
        pendingConfirmResolver(false);
        pendingConfirmResolver = null;
      }
    };
  }, [showConfirm, showError, showSuccess]);

  return (
    <AppModalContext.Provider value={value}>
      {children}
      {modalState.isOpen && (
        <AppModalHost
          isOpen={modalState.isOpen}
          type={modalState.type}
          options={modalState.options}
          onClose={closeModal}
        />
      )}
    </AppModalContext.Provider>
  );
}

export function useAppModal(): AppModalContextValue {
  const ctx = useContext(AppModalContext);
  if (!ctx) {
    throw new Error('useAppModal must be used within an AppModalProvider');
  }
  return ctx;
}
