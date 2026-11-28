import React from 'react';
import { Receipt } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

export interface OrderCostFooterProps {
  marginLoading: boolean;
  effectiveMargin: number;
  totalAvailableMargin: number;
  marginSource?: string;
  chargesTotal: number;
  onOpenChargesModal: () => void;
}

export const OrderCostFooter: React.FC<OrderCostFooterProps> = ({
  marginLoading,
  effectiveMargin,
  totalAvailableMargin,
  marginSource,
  chargesTotal,
  onOpenChargesModal,
}) => {
  return (
    <div className="order-cost-bar" data-margin-source={marginSource}>
      <div className="ocf-item">
        <span className="ocf-lbl">Req. Margin</span>
        <strong className="ocf-val mono">
          {marginLoading ? 'Calculating…' : formatCurrency(effectiveMargin)}
        </strong>
        <span className="ocf-sub mono">
          (Avail: {formatCurrency(totalAvailableMargin)})
        </span>
      </div>

      <button
        id="charges-preview-btn"
        type="button"
        className="ocf-charges-btn"
        onClick={onOpenChargesModal}
        title="View full Virtual Contract Note fee & tax breakdown"
      >
        <Receipt size={12} />
        <span>Charges: <strong className="mono">{formatCurrency(chargesTotal)}</strong></span>
        <span className="ocf-link">Breakdown ↗</span>
      </button>
    </div>
  );
};
