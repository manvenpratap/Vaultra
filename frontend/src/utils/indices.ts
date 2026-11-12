/**
 * Spot Index Tradability & Derivative/ETF Mappings
 * 
 * In Indian equity markets (NSE/BSE), cash spot indices like NIFTY 50,
 * BANKNIFTY, FINNIFTY, MIDCPNIFTY, and SENSEX are non-tradable benchmarks.
 * Direct cash (CNC) and intraday (MIS) orders cannot be routed to spot indices.
 * 
 * Only their derivatives (Futures/Options on NFO/BFO) or Cash ETFs (on NSE/BSE)
 * can be traded.
 */

export interface SpotIndexMapping {
  name: string;
  future: string;
  lotSize: number;
  etf?: string;
  etfName?: string;
  exchange: 'NSE' | 'BSE';
}

export const SPOT_INDEX_MAPPINGS: Record<string, SpotIndexMapping> = {
  'NIFTY': {
    name: 'NIFTY 50',
    future: 'NIFTY26NOVFUT',
    lotSize: 65,
    etf: 'NIFTYBEES',
    etfName: 'Nippon India Nifty 50 ETF',
    exchange: 'NSE'
  },
  'NIFTY50': {
    name: 'NIFTY 50',
    future: 'NIFTY26NOVFUT',
    lotSize: 65,
    etf: 'NIFTYBEES',
    etfName: 'Nippon India Nifty 50 ETF',
    exchange: 'NSE'
  },
  'NIFTY 50': {
    name: 'NIFTY 50',
    future: 'NIFTY26NOVFUT',
    lotSize: 65,
    etf: 'NIFTYBEES',
    etfName: 'Nippon India Nifty 50 ETF',
    exchange: 'NSE'
  },
  'BANKNIFTY': {
    name: 'Nifty Bank',
    future: 'BANKNIFTY26NOVFUT',
    lotSize: 30,
    etf: 'BANKBEES',
    etfName: 'Nippon India Bank ETF',
    exchange: 'NSE'
  },
  'NIFTY BANK': {
    name: 'Nifty Bank',
    future: 'BANKNIFTY26NOVFUT',
    lotSize: 30,
    etf: 'BANKBEES',
    etfName: 'Nippon India Bank ETF',
    exchange: 'NSE'
  },
  'FINNIFTY': {
    name: 'Nifty Financial Services',
    future: 'FINNIFTY26NOVFUT',
    lotSize: 65,
    exchange: 'NSE'
  },
  'NIFTY FIN SERVICE': {
    name: 'Nifty Financial Services',
    future: 'FINNIFTY26NOVFUT',
    lotSize: 65,
    exchange: 'NSE'
  },
  'MIDCPNIFTY': {
    name: 'Nifty Midcap Select',
    future: 'MIDCPNIFTY26NOVFUT',
    lotSize: 75,
    exchange: 'NSE'
  },
  'NIFTY MIDCAP SELECT': {
    name: 'Nifty Midcap Select',
    future: 'MIDCPNIFTY26NOVFUT',
    lotSize: 75,
    exchange: 'NSE'
  },
  'SENSEX': {
    name: 'BSE SENSEX',
    future: 'SENSEX26NOVFUT',
    lotSize: 10,
    etf: 'SENSEXBEES',
    etfName: 'Nippon India Sensex ETF',
    exchange: 'BSE'
  },
  'BSE:SENSEX': {
    name: 'BSE SENSEX',
    future: 'SENSEX26NOVFUT',
    lotSize: 10,
    etf: 'SENSEXBEES',
    etfName: 'Nippon India Sensex ETF',
    exchange: 'BSE'
  },
  'NIFTY IT': {
    name: 'Nifty IT Sector',
    future: 'NIFTYIT26NOVFUT',
    lotSize: 25,
    etf: 'ITBEES',
    etfName: 'Nippon India IT ETF',
    exchange: 'NSE'
  },
  'NIFTY AUTO': {
    name: 'Nifty Auto Sector',
    future: 'NIFTYAUTO26NOVFUT',
    lotSize: 25,
    etf: 'AUTOBEES',
    etfName: 'Nippon India Auto ETF',
    exchange: 'NSE'
  },
  'NIFTY PHARMA': {
    name: 'Nifty Pharma Sector',
    future: 'NIFTYPHARMA26NOVFUT',
    lotSize: 25,
    etf: 'PHARMABEES',
    etfName: 'Nippon India Pharma ETF',
    exchange: 'NSE'
  },
  'NIFTY FMCG': {
    name: 'Nifty FMCG Sector',
    future: 'NIFTYFMCG26NOVFUT',
    lotSize: 25,
    exchange: 'NSE'
  },
  'NIFTY METAL': {
    name: 'Nifty Metal Sector',
    future: 'NIFTYMETAL26NOVFUT',
    lotSize: 25,
    exchange: 'NSE'
  }
};

const NON_TRADABLE_NORMALIZED_SET = new Set([
  'NIFTY', 'NIFTY50', 'BANKNIFTY', 'NIFTYBANK', 'FINNIFTY', 'NIFTYFINSERVICE',
  'MIDCPNIFTY', 'NIFTYMIDCAPSELECT', 'SENSEX', 'NIFTYIT', 'NIFTYAUTO',
  'NIFTYPHARMA', 'NIFTYFMCG', 'NIFTYMETAL'
]);

/**
 * Check if a symbol string represents a non-tradable cash spot index.
 */
export function isSpotIndex(symbol: string): boolean {
  if (!symbol) return false;
  const clean = symbol.trim().toUpperCase();
  if (SPOT_INDEX_MAPPINGS[clean]) return true;
  const norm = clean.replace(/^(NSE|BSE):/, '').replace(/[\s\-_]+/g, '');
  return NON_TRADABLE_NORMALIZED_SET.has(norm);
}

/**
 * Retrieve derivative and ETF conversion mapping for a spot index.
 */
export function getSpotIndexMapping(symbol: string): SpotIndexMapping | null {
  if (!symbol) return null;
  const clean = symbol.trim().toUpperCase();
  if (SPOT_INDEX_MAPPINGS[clean]) return SPOT_INDEX_MAPPINGS[clean];
  const norm = clean.replace(/^(NSE|BSE):/, '').replace(/[\s\-_]+/g, '');
  for (const [key, mapping] of Object.entries(SPOT_INDEX_MAPPINGS)) {
    if (key.replace(/^(NSE|BSE):/, '').replace(/[\s\-_]+/g, '') === norm) {
      return mapping;
    }
  }
  return null;
}

export const TRADABLE_DEFAULT_SYMBOL = 'RELIANCE';

