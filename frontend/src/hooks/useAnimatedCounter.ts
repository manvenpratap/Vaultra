import { useState, useEffect, useRef } from 'react';

/**
 * High-performance 60fps number animation hook using requestAnimationFrame.
 * Employs cubic easing to smoothly animate from previous value to target value.
 */
export function useAnimatedCounter(
  targetValue: number | undefined | null,
  duration = 700
): number {
  const [currentValue, setCurrentValue] = useState<number>(targetValue || 0);
  const startValueRef = useRef<number>(targetValue || 0);
  const startTimeRef = useRef<number | null>(null);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (targetValue === undefined || targetValue === null || isNaN(targetValue)) {
      return;
    }

    const startVal = startValueRef.current;
    const endVal = targetValue;
    if (startVal === endVal) return;

    startTimeRef.current = null;

    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

    const step = (timestamp: number) => {
      if (!startTimeRef.current) startTimeRef.current = timestamp;
      const elapsed = timestamp - startTimeRef.current;
      const progress = Math.min(1, elapsed / duration);
      const easedProgress = easeOutCubic(progress);

      const nextVal = startVal + (endVal - startVal) * easedProgress;
      setCurrentValue(nextVal);

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        startValueRef.current = endVal;
        setCurrentValue(endVal);
      }
    };

    animFrameRef.current = requestAnimationFrame(step);

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [targetValue, duration]);

  return currentValue;
}
