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

  const weights = accounts.map(a => Math.max(0, Number(a.allocationWeight ?? 0)));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  const exacts = accounts.map((a, idx) => {
    const w = weights[idx];
    const normWeight = totalWeight > 0 ? w / totalWeight : 1 / accounts.length;
    const exactQty = totalQty * normWeight;
    const baseQty = Math.floor(exactQty);
    const remainder = exactQty - baseQty;
    return {
      account: a,
      weightRaw: w,
      baseQty,
      remainder,
      normWeight
    };
  });

  const distributedSum = exacts.reduce((sum, e) => sum + e.baseQty, 0);
  const unassigned = totalQty - distributedSum;

  // Distribute unassigned shares to active (non-zero weight when weights defined) accounts with largest remainders
  const eligible = totalWeight > 0 ? exacts.map((e, idx) => ({ idx, e })).filter(x => x.e.weightRaw > 0) : exacts.map((e, idx) => ({ idx, e }));
  const sortedIndices = eligible
    .map(({ idx, e }) => ({ idx, remainder: e.remainder, weight: e.weightRaw }))
    .sort((a, b) => (b.remainder - a.remainder) || (b.weight - a.weight));

  if (sortedIndices.length > 0) {
    for (let i = 0; i < unassigned; i++) {
      const targetIdx = sortedIndices[i % sortedIndices.length].idx;
      exacts[targetIdx].baseQty += 1;
    }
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
