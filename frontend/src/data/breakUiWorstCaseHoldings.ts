import { Holding } from '../types';

export const WORST_CASE_HOLDINGS: Holding[] = [
  // 1. Long, compound name with hyphens & diacritics + huge value
  {
    symbol: 'BHARAT-ELECTRONICS-DEFENSE-AERONAUTICS-LTD',
    qty: 1284000,
    avgPrice: 145620.75,
    currentPrice: 152890.50,
    pnl: 9334860000,
    pnlPct: 4.99,
    broker: 'UPSTOX',
    accountId: 'Aleksandra Wiśniewska-Kowalczyk (Northwind-Industries-Holdings Trust)'
  },
  // 2. Short 1-character symbol and 1-share count (pluralization break)
  {
    symbol: 'J',
    qty: 1,
    avgPrice: 0.10,
    currentPrice: 0.20,
    pnl: 0.10,
    pnlPct: 100.0,
    broker: 'ZERODHA',
    accountId: 'Jo (Personal Vault)'
  },
  // 3. Unbreakable long string: 65-char email as account identifier
  {
    symbol: 'HDFCBANK',
    qty: 50,
    avgPrice: 1600.00,
    currentPrice: 1420.00,
    pnl: -9000.00,
    pnlPct: -11.25,
    broker: 'ANGELONE',
    accountId: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com'
  },
  // 4. Ultra penny stock with multi-decimal floating-point jitter & 10M shares
  {
    symbol: 'IDEA',
    qty: 10000000,
    avgPrice: 7.1234567,
    currentPrice: 7.1234568,
    pnl: 1.000000000001,
    pnlPct: 0.000014,
    broker: 'KOTAK',
    accountId: 'Priya 👩🏽‍💻 (Direct Equity Sub-Vault)'
  },
  // 5. Severe negative drawdown (-99%) & long suffix name
  {
    symbol: 'SUZLON-ENERGY-SYSTEMS-EQUITY-SHARES-INR10',
    qty: 25000,
    avgPrice: 420.00,
    currentPrice: 4.20,
    pnl: -10395000,
    pnlPct: -99.0,
    broker: 'GROWW',
    accountId: 'Christopher Alexander Montgomery III'
  },
  // 6. Zero quantity / zero avgPrice edge case
  {
    symbol: 'YESBANK',
    qty: 0,
    avgPrice: 0,
    currentPrice: 18.50,
    pnl: 0,
    pnlPct: 0,
    broker: 'UPSTOX',
    accountId: 'Aryan (UPSTOX - 8588859886)'
  },
  // 7. Compound German tag / long label candidate
  {
    symbol: 'RELIANCE',
    qty: 1200,
    avgPrice: 2800.00,
    currentPrice: 2800.00,
    pnl: 0.0,
    pnlPct: 0.0,
    broker: 'ICICI',
    accountId: 'Konstantin Oberhauser-Wettstein (Institutional Arbitrage Sub-Account)'
  }
];

export function generateHugeHoldings(count = 1000): Holding[] {
  const brokers = ['ZERODHA', 'UPSTOX', 'ANGELONE', 'GROWW', 'KOTAK', 'ICICI'];
  const symbols = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN', 'BHARTIARTL', 'ITC', 'KOTAKBANK', 'LT'];
  const accounts = [
    'Aleksandra Wiśniewska-Kowalczyk',
    'Jo',
    'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
    'Christopher Alexander Montgomery III',
    'Priya 👩🏽‍💻'
  ];

  return Array.from({ length: count }, (_, i) => {
    const sym = `${symbols[i % symbols.length]}_SERIES_${i + 1}`;
    const qty = ((i * 37) % 5000) + 1;
    const avg = ((i * 13) % 2500) + 50;
    const cur = avg * (1 + (((i % 41) - 20) / 100));
    const pnl = (cur - avg) * qty;
    return {
      symbol: sym,
      qty,
      avgPrice: avg,
      currentPrice: cur,
      pnl,
      pnlPct: ((cur - avg) / avg) * 100,
      broker: brokers[i % brokers.length],
      accountId: accounts[i % accounts.length]
    };
  });
}
