import React, { useEffect, useRef, useState } from 'react';
import { formatCurrency } from '../../utils/formatters';
import { playMicroTickSound } from '../../utils/soundService';

interface ShimmerPriceProps {
  value: number;
  format?: (val: number) => string;
  className?: string;
  playAudio?: boolean;
}

export const ShimmerPrice: React.FC<ShimmerPriceProps> = ({
  value,
  format = (v) => formatCurrency(v),
  className = '',
  playAudio = false,
}) => {
  const [tickDirection, setTickDirection] = useState<'up' | 'down' | null>(null);
  const prevValueRef = useRef<number>(value);
  const isFirstRender = useRef<boolean>(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      prevValueRef.current = value;
      return;
    }

    if (value !== prevValueRef.current && prevValueRef.current !== 0) {
      const dir = value > prevValueRef.current ? 'up' : 'down';
      setTickDirection(dir);
      if (playAudio) {
        playMicroTickSound();
      }
      prevValueRef.current = value;

      const timer = setTimeout(() => {
        setTickDirection(null);
      }, 1200);

      return () => clearTimeout(timer);
    }
    prevValueRef.current = value;
  }, [value, playAudio]);

  const tickClass = tickDirection === 'up' 
    ? 'tick-shimmer-up' 
    : tickDirection === 'down' 
      ? 'tick-shimmer-down' 
      : '';

  return (
    <span className={`${tickClass} ${className}`}>
      {format(value)}
    </span>
  );
};
