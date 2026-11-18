export const formatCurrency = (value: number | string | undefined | null, maximumFractionDigits: number = 2): string => {
  const num = typeof value === 'number' && !isNaN(value)
    ? value
    : (typeof value === 'string' ? parseFloat(value.replace(/[^0-9.-]/g, '')) || 0 : 0);
  const sign = num < 0 ? '-' : '';
  const formattedNumber = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: maximumFractionDigits === 0 ? 0 : 2,
    maximumFractionDigits,
  }).format(Math.abs(num));
  return (`${sign}₹${formattedNumber}`).replace(/₹\s*₹+/g, '₹');
};

export const formatCompactCurrency = (value: number | undefined | null): string => {
  const num = typeof value === 'number' && !isNaN(value) ? value : 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)} L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(0)} K`;
  return `${sign}₹${Math.round(abs)}`;
};

export const formatPercent = (value: number | undefined | null): string => {
  const num = typeof value === 'number' && !isNaN(value) ? value : 0;
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(2)}%`;
};

export const formatNumber = (value: number | undefined | null): string => {
  const num = typeof value === 'number' && !isNaN(value) ? value : 0;
  return new Intl.NumberFormat('en-IN').format(num);
};

export const formatTime = (dateString: string | Date | undefined | null): string => {
  if (!dateString) return '--:--:--';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '--:--:--';
    return date.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return '--:--:--';
  }
};

export const getPnlClass = (value: number | undefined | null): string => {
  const num = typeof value === 'number' && !isNaN(value) ? value : 0;
  if (num > 0) return 'profit';
  if (num < 0) return 'loss';
  return '';
};

/**
 * Robust initial/avatar symbol extractor that handles multi-byte graphemes,
 * emoji ZWJ sequences (e.g. 👩🏽‍💻), multi-word names, and single tokens without surrogate pair slicing.
 */
export const getInitials = (label: string | undefined | null): string => {
  if (!label) return '-';
  const raw = label.trim();
  if (!raw) return '-';

  // 1. Check if string contains an emoji cluster (e.g. 👩🏽‍💻)
  const emojiMatch = raw.match(/\p{Extended_Pictographic}(?:\u200D\p{Extended_Pictographic}|\uFE0F|\p{Emoji_Modifier})*/u);
  if (emojiMatch) {
    return emojiMatch[0];
  }

  // 2. Strip parenthesized suffixes like (ACC-1) or (JO) if there is text before them
  const cleaned = raw.replace(/\s*\([^)]*\)/g, '').trim() || raw;

  // 3. Multi-word or separated name (e.g. "Christopher Montgomery" -> "CM", "Zerodha-Main" -> "ZM")
  const words = cleaned.split(/[\s\-_.]+/).filter(Boolean);
  if (words.length >= 2) {
    const c1 = Array.from(words[0].replace(/[^\p{L}\p{N}]/gu, ''))[0] || '';
    const c2 = Array.from(words[1].replace(/[^\p{L}\p{N}]/gu, ''))[0] || '';
    if (c1 && c2) return (c1 + c2).toUpperCase();
  }

  // 4. Single word / token: return first 1-2 characters safely using Array.from
  const alphaNum = Array.from(cleaned.replace(/[^\p{L}\p{N}]/gu, ''));
  if (alphaNum.length === 0) return '-';
  return alphaNum.slice(0, Math.min(2, alphaNum.length)).join('').toUpperCase();
};

/**
 * Normalizes a SIP installment amount to its monthly equivalent run-rate based on frequency.
 */
export const getMonthlySipEquivalent = (amount: number | undefined | null, frequency?: string): number => {
  const val = typeof amount === 'number' && !isNaN(amount) ? amount : 0;
  const freq = (frequency || 'MONTHLY').toUpperCase().trim();
  if (freq === 'WEEKLY') return (val * 52) / 12;
  if (freq === 'FORTNIGHTLY' || freq === 'BIWEEKLY') return (val * 26) / 12;
  if (freq === 'QUARTERLY') return val / 3;
  if (freq === 'YEARLY' || freq === 'ANNUAL') return val / 12;
  if (freq === 'DAILY') return val * 30;
  return val; // Default is MONTHLY
};

/**
 * Returns a short frequency suffix (e.g., '/ wk', '/ mo', '/ qtr')
 */
export const getFrequencySuffix = (frequency?: string): string => {
  const freq = (frequency || 'MONTHLY').toUpperCase().trim();
  if (freq === 'WEEKLY') return '/ wk';
  if (freq === 'FORTNIGHTLY' || freq === 'BIWEEKLY') return '/ 2wk';
  if (freq === 'QUARTERLY') return '/ qtr';
  if (freq === 'YEARLY' || freq === 'ANNUAL') return '/ yr';
  if (freq === 'DAILY') return '/ day';
  return '/ mo';
};

export interface SipCommitmentSummary {
  rawTotal: number;
  monthlyTotal: number;
  suffix: string;
  label: string;
  hasMixedFrequencies: boolean;
  dominantFrequency: string;
}

/**
 * Computes the raw installment total and true monthly equivalent for a group of SIPs.
 */
export const calculateSipCommitment = (sips: Array<{ installment_amount?: number; installmentAmount?: number; frequency?: string; status?: string }>): SipCommitmentSummary => {
  const active = sips.filter(s => (s.status || 'ACTIVE').toUpperCase() === 'ACTIVE');
  if (active.length === 0) {
    return { rawTotal: 0, monthlyTotal: 0, suffix: '/ mo', label: 'Monthly', hasMixedFrequencies: false, dominantFrequency: 'MONTHLY' };
  }

  const rawTotal = active.reduce((sum, s) => sum + (s.installment_amount || s.installmentAmount || 0), 0);
  const monthlyTotal = active.reduce((sum, s) => sum + getMonthlySipEquivalent(s.installment_amount || s.installmentAmount || 0, s.frequency), 0);

  const freqSet = new Set(active.map(s => (s.frequency || 'MONTHLY').toUpperCase().trim()));
  const isUniform = freqSet.size === 1;
  const dominantFrequency = Array.from(freqSet)[0] || 'MONTHLY';
  const suffix = isUniform ? getFrequencySuffix(dominantFrequency) : '/ mo';
  const label = isUniform 
    ? (dominantFrequency === 'WEEKLY' ? 'Weekly' : dominantFrequency === 'MONTHLY' ? 'Monthly' : dominantFrequency.charAt(0).toUpperCase() + dominantFrequency.slice(1).toLowerCase())
    : 'Monthly Run-Rate';

  return {
    rawTotal,
    monthlyTotal,
    suffix,
    label,
    hasMixedFrequencies: !isUniform,
    dominantFrequency
  };
};

/**
 * Formats a number in strict accounting format (parenthesised negatives, e.g. (₹12,400.00)).
 */
export const formatAccountingCurrency = (
  value: number | string | undefined | null,
  currency: string = 'INR',
  maximumFractionDigits: number = 2
): string => {
  const num = typeof value === 'number' && !isNaN(value)
    ? value
    : (typeof value === 'string' ? parseFloat(value.replace(/[^0-9.-]/g, '')) || 0 : 0);

  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      currencySign: 'accounting',
      minimumFractionDigits: maximumFractionDigits === 0 ? 0 : 2,
      maximumFractionDigits,
    }).format(num);
  } catch {
    const isNeg = num < 0;
    const abs = Math.abs(num);
    const formatted = new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: maximumFractionDigits === 0 ? 0 : 2,
      maximumFractionDigits,
    }).format(abs);
    return isNeg ? `(₹${formatted})` : `₹${formatted}`;
  }
};

/**
 * Formats a plain numeric value with accounting parenthesised negatives if negative.
 */
export const formatAccountingNumber = (
  value: number | undefined | null,
  maximumFractionDigits: number = 2
): string => {
  const num = typeof value === 'number' && !isNaN(value) ? value : 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'decimal',
      currencySign: 'accounting',
      minimumFractionDigits: maximumFractionDigits === 0 ? 0 : 2,
      maximumFractionDigits,
    }).format(num);
  } catch {
    return num < 0 ? `(${Math.abs(num).toLocaleString('en-IN')})` : num.toLocaleString('en-IN');
  }
};

export interface VarianceResult {
  diff: number;
  pct: number;
  isFavorable: boolean;
  fuLabel: 'F' | 'U';
  formattedDiff: string;
  formattedPct: string;
  color: string;
}

/**
 * Computes financial variance (Actual - Budget).
 * When isCost is true, higher actual cost is Unfavorable (U, red).
 */
export const formatVariance = (
  actual: number,
  budget: number,
  isCost: boolean = false
): VarianceResult => {
  const diff = actual - budget;
  const pct = budget !== 0 ? (diff / Math.abs(budget)) * 100 : 0;
  const isFavorable = isCost ? diff <= 0 : diff >= 0;
  const fuLabel: 'F' | 'U' = isFavorable ? 'F' : 'U';
  const color = isFavorable ? '#059669' : '#DC2626';

  return {
    diff,
    pct,
    isFavorable,
    fuLabel,
    formattedDiff: formatAccountingCurrency(diff),
    formattedPct: `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`,
    color,
  };
};

