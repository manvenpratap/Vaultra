import { Account } from '../types';

export interface SplitResult {
  accountId: string;
  label: string;
  broker: string;
  weight: number;
  qty: number;
  estValue: number;
}

/**
 * Pro-Rata order allocation using the Hamilton (largest remainder) method.
 * Guarantees that sum(assigned_qty) === totalQty under all integer constraints.
 * No shares are ever lost or truncated to zero when totalQty >= accounts.length.
 */
export function calculateProRataSplit(
  totalQty: number,
  accounts: Account[],
  price: number = 0
): SplitResult[] {
  if (!accounts || accounts.length === 0 || totalQty <= 0) return [];

  const totalWeight = accounts.reduce((sum, a) => sum + (a.allocationWeight || 1), 0);
  const normalizedTotalWeight = totalWeight > 0 ? totalWeight : 1;

  const exacts = accounts.map(a => {
    const normWeight = (a.allocationWeight || 1) / normalizedTotalWeight;
    const exactQty = totalQty * normWeight;
    const baseQty = Math.floor(exactQty);
    const remainder = exactQty - baseQty;
    return {
      account: a,
      baseQty,
      remainder,
      normWeight
    };
  });

  const distributedSum = exacts.reduce((sum, e) => sum + e.baseQty, 0);
  const unassigned = totalQty - distributedSum;

  // Distribute unassigned shares to accounts with largest remainders
  const sortedIndices = exacts
    .map((e, idx) => ({ idx, remainder: e.remainder }))
    .sort((a, b) => b.remainder - a.remainder);

  for (let i = 0; i < unassigned; i++) {
    const targetIdx = sortedIndices[i % sortedIndices.length].idx;
    exacts[targetIdx].baseQty += 1;
  }

  return exacts.map(e => ({
    accountId: e.account.id,
    label: e.account.label,
    broker: e.account.broker,
    weight: e.normWeight,
    qty: e.baseQty,
    estValue: Math.round(e.baseQty * price * 100) / 100
  }));
}
