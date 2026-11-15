/**
 * Modern Web INP & Main Thread Scheduling Helper
 * Based on modern-web-guidance: performance & scheduler.yield()
 */

/**
 * Yields execution back to the browser's main thread to prevent long tasks (>50ms)
 * from blocking user interaction (INP) during heavy client computations (e.g., tax sieve scans,
 * Monte Carlo simulations, portfolio aggregations).
 *
 * Uses native scheduler.yield() when available (prioritizing continuation at the front
 * of the queue), falling back to setTimeout(0).
 */
export async function yieldToMain(): Promise<void> {
  if (typeof window !== 'undefined' && 'scheduler' in window && typeof (window as any).scheduler?.yield === 'function') {
    return (window as any).scheduler.yield();
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}
