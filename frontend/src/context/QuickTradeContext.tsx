import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';

export interface QuickTradeParams {
  symbol?: string;
  initialTxType?: 'BUY' | 'SELL';
  initialPrice?: number;
  initialQuantity?: number;
  targetAccount?: string;
}

interface QuickTradeContextType {
  isOpen: boolean;
  params: QuickTradeParams;
  openQuickTrade: (params?: QuickTradeParams) => void;
  closeQuickTrade: () => void;
}

const QuickTradeContext = createContext<QuickTradeContextType | undefined>(undefined);

export function QuickTradeProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [params, setParams] = useState<QuickTradeParams>({});

  const openQuickTrade = useCallback((newParams: QuickTradeParams = {}) => {
    setParams(newParams);
    setIsOpen(true);
  }, []);

  const closeQuickTrade = useCallback(() => {
    setIsOpen(false);
  }, []);

  const value = useMemo(
    () => ({ isOpen, params, openQuickTrade, closeQuickTrade }),
    [isOpen, params, openQuickTrade, closeQuickTrade]
  );

  return (
    <QuickTradeContext.Provider value={value}>
      {children}
    </QuickTradeContext.Provider>
  );
}

export function useQuickTrade() {
  const context = useContext(QuickTradeContext);
  if (!context) {
    throw new Error('useQuickTrade must be used within a QuickTradeProvider');
  }
  return context;
}
