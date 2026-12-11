import { useState, useEffect } from 'react';

/**
 * MotionBudget: Battery-aware & accessibility frame governor
 * Dynamically calibrates canvas animation framerates and particle counts
 * based on device battery level, charging state, and accessibility preferences.
 */

export interface MotionBudget {
  prefersReducedMotion: boolean;
  isBatteryLow: boolean;
  batteryLevelPct: number | null;
  isCharging: boolean;
  targetFps: number; // 60, 30, or 0 (static)
  allowParticles: boolean;
  allow3DOrbit: boolean;
}

const STORAGE_KEY = 'vaultra_battery_saver_override';

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function getBatterySaverOverride(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setBatterySaverOverride(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {}
}

export function useMotionBudget(): MotionBudget {
  const [budget, setBudget] = useState<MotionBudget>(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const manualSaver = getBatterySaverOverride();

    return {
      prefersReducedMotion: prefersReduced,
      isBatteryLow: manualSaver,
      batteryLevelPct: null,
      isCharging: true,
      targetFps: prefersReduced ? 0 : manualSaver ? 30 : 60,
      allowParticles: !prefersReduced && !manualSaver,
      allow3DOrbit: !prefersReduced,
    };
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. Accessibility Media Query Listener
    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMotionChange = (e: MediaQueryListEvent) => {
      setBudget((prev) => ({
        ...prev,
        prefersReducedMotion: e.matches,
        targetFps: e.matches ? 0 : prev.isBatteryLow ? 30 : 60,
        allowParticles: !e.matches && !prev.isBatteryLow,
        allow3DOrbit: !e.matches,
      }));
    };

    if (motionMedia.addEventListener) {
      motionMedia.addEventListener('change', handleMotionChange);
    }

    // 2. Battery API Listener (if supported by browser/platform)
    let batteryInstance: any = null;
    const updateBattery = (battery: any) => {
      const levelPct = Math.round((battery.level || 1.0) * 100);
      const isLow = !battery.charging && levelPct <= 20;
      const manualSaver = getBatterySaverOverride();
      const shouldThrottle = isLow || manualSaver;

      setBudget((prev) => ({
        ...prev,
        batteryLevelPct: levelPct,
        isCharging: Boolean(battery.charging),
        isBatteryLow: shouldThrottle,
        targetFps: prev.prefersReducedMotion ? 0 : shouldThrottle ? 30 : 60,
        allowParticles: !prev.prefersReducedMotion && !shouldThrottle,
      }));
    };

    if ('getBattery' in navigator) {
      (navigator as any)
        .getBattery()
        .then((battery: any) => {
          batteryInstance = battery;
          updateBattery(battery);
          battery.addEventListener('levelchange', () => updateBattery(battery));
          battery.addEventListener('chargingchange', () => updateBattery(battery));
        })
        .catch(() => {});
    }

    return () => {
      if (motionMedia.removeEventListener) {
        motionMedia.removeEventListener('change', handleMotionChange);
      }
      if (batteryInstance) {
        try {
          batteryInstance.removeEventListener('levelchange', () => updateBattery(batteryInstance));
          batteryInstance.removeEventListener('chargingchange', () => updateBattery(batteryInstance));
        } catch {}
      }
    };
  }, []);

  return budget;
}
