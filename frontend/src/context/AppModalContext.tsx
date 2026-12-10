import { createContext, useContext, useState, useCallback, useMemo, ReactNode } from 'react';
import { AppModalHost } from '../components/common/AppModal';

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
