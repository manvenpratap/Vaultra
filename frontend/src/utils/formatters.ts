export const formatCurrency = (value: number | undefined | null, maximumFractionDigits: number = 2): string => {
  const num = typeof value === 'number' && !isNaN(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits,
  }).format(num);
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

