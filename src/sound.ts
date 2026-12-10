export type SoundPlayResult = 'played' | 'blocked' | 'unsupported';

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

function scheduleBeat(ctx: AudioContext, startAt: number, startHz: number, endHz: number, duration: number, peakGain = 0.22) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(startHz, startAt);
  osc.frequency.exponentialRampToValueAtTime(endHz, startAt + duration * 0.65);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

export async function playUrgentAlert(options?: { allowResume?: boolean }): Promise<SoundPlayResult> {
  const ctx = getOrCreateContext();
  if (!ctx) return 'unsupported';

  if (ctx.state === 'suspended' && options?.allowResume) {
    try {
      await ctx.resume();
    } catch {
      return 'blocked';
    }
  }

  if (ctx.state !== 'running') {
    return 'blocked';
  }

  try {
    const now = ctx.currentTime;
    // Two-beat alert chime at safe volume (~0.22 <= 0.25)
    scheduleBeat(ctx, now, 880, 1046.5, 0.16, 0.22);
    scheduleBeat(ctx, now + 0.25, 880, 1174.66, 0.18, 0.22);
    return 'played';
  } catch {
    return 'blocked';
  }
}
