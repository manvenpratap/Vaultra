const numberFormatter = new Intl.NumberFormat('en-IN');
const currencyFormatCache = new Map<string, Intl.NumberFormat>();
const timeFormatter = new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function getCachedNumberFormat(key: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  let fmt = currencyFormatCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-IN', options);
    currencyFormatCache.set(key, fmt);
  }
  return fmt;
}

export const formatCurrency = (value: number | string | undefined | null, maximumFractionDigits: number = 2): string => {
  const num = typeof value === 'number' && !isNaN(value)
    ? value
    : (typeof value === 'string' ? parseFloat(value.replace(/[^0-9.-]/g, '')) || 0 : 0);
  const sign = num < 0 ? '-' : '';
  const minFrac = maximumFractionDigits === 0 ? 0 : 2;
  const formattedNumber = getCachedNumberFormat(`num:${minFrac}:${maximumFractionDigits}`, {
    minimumFractionDigits: minFrac,
    maximumFractionDigits,
  }).format(Math.abs(num));
  return (`${sign}₹${formattedNumber}`).replace(/₹\s*₹+/g, '₹');
};

export const formatInrZero = (val: number): string =>
  getCachedNumberFormat('inr:0', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val);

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

/** Computes signed target upside percentage relative to basePrice (inverting sign for SHORT/SELL/BEAR setups). */
export const calcTargetUpsidePct = (
  target: number | null | undefined,
  basePrice: number | null | undefined,
  direction?: string | null,
): number | null => {
  if (target === null || target === undefined || basePrice === null || basePrice === undefined) return null;
  if (!Number.isFinite(target) || !Number.isFinite(basePrice) || target <= 0 || basePrice <= 0) return null;
  const raw = ((target - basePrice) / basePrice) * 100;
  const isShort = typeof direction === 'string' && /SELL|BEAR|SHORT|CLIMAX_TOP/i.test(direction);
  return isShort ? -raw : raw;
};

/** Formats " (+12.4%)" upside suffix from explicit presetPct (if non-zero) or target vs basePrice. */
export const formatTargetUpsideSuffix = (
  target: number | null | undefined,
  basePrice: number | null | undefined,
  presetPct?: number | null,
  direction?: string | null,
): string => {
  const pct =
    presetPct !== undefined && presetPct !== null && Number.isFinite(presetPct) && presetPct !== 0
      ? presetPct
      : calcTargetUpsidePct(target, basePrice, direction);
  if (pct === null || !Number.isFinite(pct)) return '';
  return ` (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)`;
};

export const formatNumber = (value: number | undefined | null): string => {
  const num = typeof value === 'number' && !isNaN(value) ? value : 0;
  return numberFormatter.format(num);
};

export const formatTime = (dateString: string | Date | undefined | null): string => {
  if (!dateString) return '--:--:--';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '--:--:--';
    return timeFormatter.format(date);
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

  const minFrac = maximumFractionDigits === 0 ? 0 : 2;
  try {
    return getCachedNumberFormat(`acct:${currency}:${minFrac}:${maximumFractionDigits}`, {
      style: 'currency',
      currency,
      currencySign: 'accounting',
      minimumFractionDigits: minFrac,
      maximumFractionDigits,
    }).format(num);
  } catch {
    const isNeg = num < 0;
    const abs = Math.abs(num);
    const formatted = getCachedNumberFormat(`num:${minFrac}:${maximumFractionDigits}`, {
      minimumFractionDigits: minFrac,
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
  const minFrac = maximumFractionDigits === 0 ? 0 : 2;
  try {
    return getCachedNumberFormat(`acct-dec:${minFrac}:${maximumFractionDigits}`, {
      style: 'decimal',
      currencySign: 'accounting',
      minimumFractionDigits: minFrac,
      maximumFractionDigits,
    }).format(num);
  } catch {
    return num < 0 ? `(${numberFormatter.format(Math.abs(num))})` : numberFormatter.format(num);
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

export interface SipFundDisplay {
  displayName: string;
  displaySymbol: string;
  showSymbolTag: boolean;
}

// Fallback lookup of popular mutual fund ISINs in India
export const KNOWN_MF_ISIN_MAP: Record<string, string> = {
  'INF846K01EW2': 'Parag Parikh Flexi Cap Fund - Direct Growth',
  'INF579M01AN2': 'Parag Parikh Flexi Cap Fund - Direct Growth',
  'INF579M01018': 'Parag Parikh Flexi Cap Fund - Regular Growth',
  'INF579M01AO0': 'Parag Parikh Tax Saver Fund - Direct Growth',
  'INF769K01EZ5': 'Mirae Asset Large & Midcap Fund - Direct Growth',
  'INF769K01EY8': 'Mirae Asset Large & Midcap Fund - Regular Growth',
  'INF769K01100': 'Mirae Asset Large Cap Fund - Direct Growth',
  'INF767K01011': 'Mirae Asset Large Cap Fund - Direct Growth',
  'INF767K01037': 'Mirae Asset ELSS Tax Saver Fund - Direct Growth',
  'INF200K01048': 'SBI Bluechip Fund - Direct Growth',
  'INF200K01UK8': 'SBI Bluechip Fund - Direct Growth',
  'INF200K01VR0': 'SBI Small Cap Fund - Direct Growth',
  'INF204K01W68': 'Nippon India Small Cap Fund - Direct Growth',
  'INF204K01L04': 'Nippon India Small Cap Fund - Direct Growth',
  'INF204K01851': 'Nippon India Small Cap Fund - Direct Growth',
  'INF109K012R0': 'ICICI Prudential Bluechip Fund - Direct Growth',
  'INF109K01BN2': 'ICICI Prudential Bluechip Fund - Direct Growth',
  'INF209K01164': 'Aditya Birla Sun Life Frontline Equity Fund - Direct Growth',
  'INF209K01157': 'Aditya Birla Sun Life Frontline Equity Fund - Direct Growth',
  'INF179K01965': 'HDFC Mid-Cap Opportunities Fund - Regular Growth',
  'INF179K01974': 'HDFC Mid-Cap Opportunities Fund - Direct Growth',
  'INF179K01CY1': 'HDFC Mid-Cap Opportunities Fund - Direct Growth',
  'INF179K01CN4': 'HDFC Small Cap Fund - Direct Growth',
  'INF179K01234': 'HDFC Flexi Cap Fund - Direct Growth',
  'INF966L01018': 'Quant ELSS Tax Saver Fund - Direct Growth',
  'INF209K01UN8': 'Quant Small Cap Fund - Direct Growth',
  'INF209K01UM0': 'Quant Mid Cap Fund - Direct Growth',
  'INF209K01UL2': 'Quant Flexi Cap Fund - Direct Growth',
  'INF846K01133': 'Axis Small Cap Fund - Direct Growth',
  'INF846K01018': 'Axis Bluechip Fund - Direct Growth',
  'INF846K01208': 'Axis Midcap Fund - Direct Growth',
  'INF846K01111': 'Axis Long Term Equity Fund - Direct Growth',
  'INF174K01LS2': 'Kotak Emerging Equity Fund - Direct Growth',
  'INF174K01LK9': 'Kotak Small Cap Fund - Direct Growth',
  'INF174K01LG7': 'Kotak Flexicap Fund - Direct Growth',
  'INF789F01AU9': 'UTI Nifty 50 Index Fund - Direct Growth',
  'INF277K01584': 'Tata Digital India Fund - Direct Growth',
  'INF277K01626': 'Tata Small Cap Fund - Direct Growth',
  'INF740K01021': 'DSP Midcap Fund - Direct Growth',
  'INF247L01644': 'Motilal Oswal Midcap Fund - Direct Growth',
};

/**
 * Resolves a clean human-readable scheme name and symbol for a SIP,
 * preventing identical ISIN codes from showing twice when fund_name is an ISIN.
 */
export const resolveSipFundDisplay = (
  sip: { fund_name?: string; fundName?: string; tradingsymbol?: string; symbol?: string },
  mfHoldings?: Array<{ fund_name?: string; fundName?: string; tradingsymbol?: string; symbol?: string; isin?: string }>
): SipFundDisplay => {
  const rawFund = (sip.fund_name || sip.fundName || '').trim();
  const rawSym = (sip.tradingsymbol || sip.symbol || '').trim();

  let fundName = rawFund;
  let symbol = rawSym;

  const isFundAnIsin = /^INF[0-9A-Z]{9}$/i.test(fundName);
  const isSymAnIsin = /^INF[0-9A-Z]{9}$/i.test(symbol);

  // If fundName is an ISIN but symbol has a human name, swap them
  if (isFundAnIsin && symbol && !isSymAnIsin) {
    fundName = symbol;
    symbol = rawFund;
  } else if (isFundAnIsin || !fundName || fundName === symbol) {
    const isinToMatch = (isFundAnIsin ? fundName : symbol).toUpperCase();
    if (isinToMatch) {
      // 1. Check in user's MF holdings
      if (mfHoldings && mfHoldings.length > 0) {
        const found = mfHoldings.find(h => {
          const hSym = (h.tradingsymbol || h.symbol || h.isin || '').toUpperCase();
          return hSym === isinToMatch;
        });
        const hName = (found?.fund_name || found?.fundName || '').trim();
        if (hName && !/^INF[0-9A-Z]{9}$/i.test(hName)) {
          fundName = hName;
          symbol = isinToMatch;
        }
      }

      // 2. Fallback to known ISIN dictionary
      if ((!fundName || /^INF[0-9A-Z]{9}$/i.test(fundName)) && KNOWN_MF_ISIN_MAP[isinToMatch]) {
        fundName = KNOWN_MF_ISIN_MAP[isinToMatch];
        symbol = isinToMatch;
      }
    }
  }

  if (!symbol && fundName && !/^INF[0-9A-Z]{9}$/i.test(fundName)) {
    symbol = fundName.split(' - ')[0] || '';
  }

  // Never show the symbol badge if it is identical to the scheme display name
  const showSymbolTag = Boolean(symbol && symbol.toUpperCase() !== fundName.toUpperCase());

  return {
    displayName: fundName || symbol || 'Mutual Fund SIP',
    displaySymbol: symbol,
    showSymbolTag,
  };
};

/** Middle-truncate long unbreakable identifiers while keeping both head and tail legible. */
export function middleTruncate(raw: string, maxLen = 18): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const chars = Array.from(clean);
  if (chars.length <= maxLen) return clean;
  const keepStart = Math.max(4, Math.ceil((maxLen - 1) / 2));
  const keepEnd = Math.max(4, Math.floor((maxLen - 1) / 2));
  return `${chars.slice(0, keepStart).join('')}…${chars.slice(-keepEnd).join('')}`;
}

/** Extract the first intact visual grapheme cluster for initials without splitting surrogate pairs/emojis. */
export function extractGraphemeInitial(raw: string, fallback = 'A'): string {
  const clean = (raw || '').trim();
  if (!clean) return fallback;
  let first = '';
  const SegmenterCtor = (Intl as any)?.Segmenter;
  if (typeof SegmenterCtor === 'function') {
    const seg = new SegmenterCtor(undefined, { granularity: 'grapheme' });
    const iter = seg.segment(clean)[Symbol.iterator]();
    const step = iter.next();
    if (!step.done && step.value?.segment) {
      first = step.value.segment;
    }
  }
  if (!first) {
    first = Array.from(clean)[0] || fallback;
  }
  return first.toLocaleUpperCase();
}

