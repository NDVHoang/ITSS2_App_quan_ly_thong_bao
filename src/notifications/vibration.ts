import type { SoundAlertType } from './audio';

const VIBRATION_PRIORITY: Record<SoundAlertType, number> = {
  task: 1,
  conflict: 2,
  urgent: 3,
};

export const VIBRATION_PATTERNS: Record<SoundAlertType, number[]> = {
  task: [120],
  conflict: [250, 150, 250],
  urgent: [300, 150, 300, 150, 400],
};

let activeVibration: { type: SoundAlertType; endsAt: number } | null = null;

export function isVibrationSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function stopVibration(): void {
  if (!activeVibration) return;
  activeVibration = null;
  if (!isVibrationSupported()) return;
  try {
    navigator.vibrate(0);
  } catch {
    /* Ignore unsupported or blocked vibration stop */
  }
}

export function triggerVibration(type: SoundAlertType): boolean {
  if (!isVibrationSupported()) return false;
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
    return false;
  }

  const now = Date.now();
  if (activeVibration && activeVibration.endsAt > now) {
    // Never let a lower-priority vibration interrupt an active urgent/higher alert
    if (VIBRATION_PRIORITY[type] < VIBRATION_PRIORITY[activeVibration.type]) {
      return false;
    }
    stopVibration();
  }

  const pattern = VIBRATION_PATTERNS[type];
  const durationMs = pattern.reduce((sum, ms) => sum + ms, 0);

  try {
    const accepted = navigator.vibrate(pattern);
    if (accepted) {
      activeVibration = { type, endsAt: now + durationMs };
    }
    return accepted;
  } catch {
    return false;
  }
}
