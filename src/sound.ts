export type SoundPlayResult = 'played' | 'blocked' | 'unsupported';
export type UrgentSoundPreset = 'chime' | 'pulse' | 'siren';

export const URGENT_SOUND_LABELS: Record<UrgentSoundPreset, string> = {
  chime: 'Chuông kép sáng',
  pulse: 'Nhịp gấp 3 tiếng',
  siren: 'Cảnh báo nổi bật',
};

type AudioContextCtor = typeof AudioContext;

let sharedContext: AudioContext | null = null;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { webkitAudioContext?: AudioContextCtor };
  return window.AudioContext || w.webkitAudioContext || null;
}

function getOrCreateContext(): AudioContext | null {
  if (sharedContext) return sharedContext;
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  try {
    sharedContext = new Ctor();
    return sharedContext;
  } catch {
    return null;
  }
}

export async function unlockAudio(): Promise<boolean> {
  const ctx = getOrCreateContext();
  if (!ctx) return false;
  if (ctx.state === 'running') return true;
  try {
    await ctx.resume();
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function installAudioUnlockListeners(): () => void {
  if (typeof window === 'undefined') return () => {};
  let active = true;
  const cleanup = () => {
    if (!active) return;
    active = false;
    window.removeEventListener('pointerdown', handleGesture, true);
    window.removeEventListener('click', handleGesture, true);
    window.removeEventListener('keydown', handleGesture, true);
  };
  const handleGesture = () => {
    void unlockAudio().then(unlocked => {
      if (unlocked) cleanup();
    });
  };
  window.addEventListener('pointerdown', handleGesture, { capture: true, passive: true });
  window.addEventListener('click', handleGesture, { capture: true, passive: true });
  window.addEventListener('keydown', handleGesture, { capture: true, passive: true });
  return cleanup;
}

function scheduleTone(
  ctx: AudioContext,
  startAt: number,
  startHz: number,
  endHz: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'triangle',
) {
  const safeGain = Math.min(peakGain, 0.24);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(startHz, startAt);
  osc.frequency.exponentialRampToValueAtTime(endHz, startAt + duration * 0.65);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(safeGain, startAt + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

async function prepareContext(options?: { allowResume?: boolean }): Promise<AudioContext | SoundPlayResult> {
  const ctx = getOrCreateContext();
  if (!ctx) return 'unsupported';
  if (ctx.state === 'suspended' && options?.allowResume) {
    try {
      await ctx.resume();
    } catch {
      return 'blocked';
    }
  }
  if (ctx.state !== 'running') return 'blocked';
  return ctx;
}

export async function playUrgentSound(
  preset: UrgentSoundPreset = 'chime',
  options?: { allowResume?: boolean },
): Promise<SoundPlayResult> {
  const ready = await prepareContext(options);
  if (typeof ready === 'string') return ready;

  try {
    const now = ready.currentTime;
    if (preset === 'pulse') {
      // Fast, crisp 3-beat alert
      scheduleTone(ready, now, 987.77, 1174.66, 0.1, 0.22, 'triangle');
      scheduleTone(ready, now + 0.14, 987.77, 1174.66, 0.1, 0.22, 'triangle');
      scheduleTone(ready, now + 0.28, 1046.5, 1318.51, 0.13, 0.23, 'triangle');
    } else if (preset === 'siren') {
      // Distinct 2-cycle warning sweep (safe gain <= 0.25)
      scheduleTone(ready, now, 740, 1108.73, 0.18, 0.21, 'sawtooth');
      scheduleTone(ready, now + 0.2, 1108.73, 783.99, 0.18, 0.2, 'sawtooth');
      scheduleTone(ready, now + 0.4, 783.99, 1174.66, 0.18, 0.21, 'sawtooth');
    } else {
      // Default 'chime': bright 2-beat urgent chime
      scheduleTone(ready, now, 880, 1046.5, 0.16, 0.22, 'triangle');
      scheduleTone(ready, now + 0.24, 880, 1174.66, 0.18, 0.22, 'triangle');
    }
    return 'played';
  } catch {
    return 'blocked';
  }
}

export async function playNormalSound(options?: { allowResume?: boolean }): Promise<SoundPlayResult> {
  const ready = await prepareContext(options);
  if (typeof ready === 'string') return ready;

  try {
    const now = ready.currentTime;
    // Soft, gentle single "ding" clearly distinct from urgent alerts
    scheduleTone(ready, now, 659.25, 783.99, 0.14, 0.13, 'sine');
    return 'played';
  } catch {
    return 'blocked';
  }
}

export async function playUrgentAlert(options?: { allowResume?: boolean }): Promise<SoundPlayResult> {
  return playUrgentSound('chime', options);
}
