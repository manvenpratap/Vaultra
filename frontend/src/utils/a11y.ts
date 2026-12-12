import type React from 'react';

/** Keyboard Enter/Space activation handler for custom role="button" elements. */
export function onButtonKeyDown(action: () => void) {
  return (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      action();
    }
  };
}
