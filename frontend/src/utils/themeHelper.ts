/**
 * Helper to resolve computed CSS variables for HTML5 Canvas, Chart.js,
 * and TradingView Lightweight Charts that require standard rgb/rgba color strings.
 */
let sharedCanvas: HTMLCanvasElement | null = null;
let sharedCtx: CanvasRenderingContext2D | null = null;
const colorCache = new Map<string, string>();

export function getThemeToken(name: string, fallback: string): string {
  if (typeof window === 'undefined' || !document?.documentElement) {
    return fallback;
  }
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  // If already standard hex (#fff, #10b981) or simple rgb, return directly
  if (/^#(?:[0-9a-fA-F]{3,8})$/.test(val)) {
    return val;
  }

  if (colorCache.has(val)) {
    return colorCache.get(val)!;
  }

  try {
    if (!sharedCanvas) {
      sharedCanvas = document.createElement('canvas');
      sharedCanvas.width = 1;
      sharedCanvas.height = 1;
      sharedCtx = sharedCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (sharedCtx) {
      sharedCtx.clearRect(0, 0, 1, 1);
      sharedCtx.fillStyle = val;
      sharedCtx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = sharedCtx.getImageData(0, 0, 1, 1).data;
      const alpha = +(a / 255).toFixed(2);
      const result = alpha === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
      colorCache.set(val, result);
      return result;
    }
  } catch {
    // fallback if context unavailable
  }

  return fallback;
}
