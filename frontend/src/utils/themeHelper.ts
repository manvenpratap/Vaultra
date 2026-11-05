/**
 * Helper to resolve computed CSS variables for HTML5 Canvas, Chart.js,
 * and TradingView Lightweight Charts that require resolved color strings.
 */
export function getThemeToken(name: string, fallback: string): string {
  if (typeof window === 'undefined' || !document?.documentElement) {
    return fallback;
  }
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}
