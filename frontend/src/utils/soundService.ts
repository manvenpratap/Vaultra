/**
 * SoundService: Native Web Audio API Acoustic Feedback Engine
 * Synthesizes pure harmonic frequencies without external audio files or network requests.
 * Fully configurable via Settings and muted by default for institutional discretion.
 */

export interface SoundSettings {
  enabled: boolean;
  volume: number; // 0.0 to 1.0
  orderFills: boolean;
  orderDispatched: boolean;
  riskAlerts: boolean;
  microTicks: boolean;
}

const STORAGE_KEY = 'vaultra_acoustic_settings';

const DEFAULT_SETTINGS: SoundSettings = {
  enabled: false, // Discretion by default
  volume: 0.35,
  orderFills: true,
  orderDispatched: true,
  riskAlerts: true,
  microTicks: false,
};

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function getSoundSettings(): SoundSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSoundSettings(settings: Partial<SoundSettings>): SoundSettings {
  const current = getSoundSettings();
  const next = { ...current, ...settings };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

/**
 * Institutional Harmonized Chime: Order Fill (440Hz -> 880Hz octave chime with warm decay)
 */
export function playOrderFillSound() {
  const settings = getSoundSettings();
  if (!settings.enabled || !settings.orderFills) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(523.25, now); // C5
    osc1.frequency.exponentialRampToValueAtTime(1046.5, now + 0.12); // C6

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(659.25, now); // E5
    osc2.frequency.exponentialRampToValueAtTime(1318.5, now + 0.12); // E6

    const vol = Math.max(0.01, Math.min(1.0, settings.volume * 0.4));
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.36);
    osc2.stop(now + 0.36);
  } catch {}
}

/**
 * Optical Dispatch Pulse: High-velocity 920Hz ping (40ms departure pulse)
 */
export function playOrderDispatchedSound() {
  const settings = getSoundSettings();
  if (!settings.enabled || !settings.orderDispatched) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.05);

    const vol = Math.max(0.01, Math.min(1.0, settings.volume * 0.25));
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.09);
  } catch {}
}

/**
 * Risk Alert Chime: Dual minor-third warning interval (330Hz + 392Hz)
 */
export function playRiskAlertSound() {
  const settings = getSoundSettings();
  if (!settings.enabled || !settings.riskAlerts) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(329.63, now); // E4
    osc1.frequency.setValueAtTime(329.63, now + 0.08);

    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(392.0, now); // G4
    osc2.frequency.setValueAtTime(392.0, now + 0.08);

    const vol = Math.max(0.01, Math.min(1.0, settings.volume * 0.35));
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.29);
    osc2.stop(now + 0.29);
  } catch {}
}

/**
 * Tactile Mechanical Micro-Tick: Sub-bass 75Hz impulse for dials & toggles
 */
export function playMicroTickSound() {
  const settings = getSoundSettings();
  if (!settings.enabled || !settings.microTicks) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.025);

    const vol = Math.max(0.01, Math.min(1.0, settings.volume * 0.15));
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.035);
  } catch {}
}

/**
 * Emergency Kill-Switch Alarm: Dramatic sweep (440Hz -> 110Hz)
 */
export function playKillSwitchSound() {
  const settings = getSoundSettings();
  if (!settings.enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.45);

    const vol = Math.max(0.01, Math.min(1.0, settings.volume * 0.5));
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.51);
  } catch {}
}
