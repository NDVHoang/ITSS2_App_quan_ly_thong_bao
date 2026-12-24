export type SoundAlertType = 'task' | 'conflict' | 'urgent';

export type AudioSystemState =
  | 'uninitialized'
  | 'running'
  | 'suspended'
  | 'interrupted'
  | 'closed'
  | 'unsupported';

const SOUND_PRIORITY: Record<SoundAlertType, number> = {
  task: 1,
  conflict: 2,
  urgent: 3,
};

interface ActivePlayback {
  type: SoundAlertType;
  endsAt: number;
  stop: () => void;
}

let sharedContext: AudioContext | undefined;
let activePlayback: ActivePlayback | null = null;

function getAudioContextConstructor(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  return (
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  );
}

export function getAudioState(): AudioSystemState {
  if (!getAudioContextConstructor()) return 'unsupported';
  if (!sharedContext) return 'uninitialized';
  return sharedContext.state as AudioSystemState;
}

export async function unlockAudio(): Promise<boolean> {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return false;
  if (!sharedContext || sharedContext.state === 'closed') {
    sharedContext = new Ctor();
  }
  if (sharedContext.state !== 'running') {
    try {
      await sharedContext.resume();
    } catch {
      return false;
    }
  }
  if (sharedContext.state !== 'running') return false;
  try {
    const buffer = sharedContext.createBuffer(1, 1, sharedContext.sampleRate);
    const source = sharedContext.createBufferSource();
    source.buffer = buffer;
    source.connect(sharedContext.destination);
    source.start();
  } catch {
    /* Silent warmup failed; context is still running */
  }
  return true;
}

export async function tryResumeAudio(): Promise<boolean> {
  const ctx = sharedContext;
  if (!ctx || ctx.state === 'closed') return false;
  if (ctx.state === 'running') return true;
  try {
    await ctx.resume();
    return (ctx.state as AudioSystemState) === 'running';
  } catch {
    return false;
  }
}

export function stopCurrentSound(): void {
  if (!activePlayback) return;
  const current = activePlayback;
  activePlayback = null;
  current.stop();
}

interface TonePulse {
  offset: number;
  duration: number;
  frequency: number;
  endFrequency?: number;
  peak: number;
}

const SOUND_PROFILES: Record<SoundAlertType, { wave: OscillatorType; pulses: readonly TonePulse[] }> = {
  // Level 2 - TASK: soft pleasant "ting" (~340ms)
  task: {
    wave: 'sine',
    pulses: [
      { offset: 0, duration: 0.14, frequency: 880, peak: 0.18 },
      { offset: 0.13, duration: 0.21, frequency: 1175, peak: 0.2 },
    ],
  },
  // Level 4 - DEADLINE CONFLICT: clear siren sweep (~1.42s) for deadline change alerts
  conflict: {
    wave: 'sawtooth',
    pulses: [
      { offset: 0, duration: 0.42, frequency: 660, endFrequency: 1380, peak: 0.34 },
      { offset: 0.48, duration: 0.42, frequency: 660, endFrequency: 1380, peak: 0.34 },
      { offset: 0.96, duration: 0.44, frequency: 660, endFrequency: 1480, peak: 0.36 },
    ],
  },
  // Level 3 - URGENT: clear 3-sweep siren (~1.42s), loud & unmistakable in a classroom
  urgent: {
    wave: 'sawtooth',
    pulses: [
      { offset: 0, duration: 0.42, frequency: 660, endFrequency: 1380, peak: 0.34 },
      { offset: 0.48, duration: 0.42, frequency: 660, endFrequency: 1380, peak: 0.34 },
      { offset: 0.96, duration: 0.44, frequency: 660, endFrequency: 1480, peak: 0.36 },
    ],
  },
};

export async function playNotificationSound(type: SoundAlertType): Promise<void> {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) throw new Error('Trình duyệt không hỗ trợ Web Audio API.');

  if (!sharedContext || sharedContext.state === 'closed') {
    throw new Error('Cần tương tác để kích hoạt âm thanh.');
  }

  if (sharedContext.state !== 'running') {
    try {
      await sharedContext.resume();
    } catch {
      throw new Error('Âm thanh đang bị trình duyệt tạm dừng.');
    }
  }
  if (sharedContext.state !== 'running') {
    throw new Error('Cần tương tác để kích hoạt âm thanh.');
  }

  const nowMs = Date.now();
  if (activePlayback && activePlayback.endsAt > nowMs) {
    // Never let a lower-priority alert cut off an ongoing higher-priority alert (e.g. URGENT)
    if (SOUND_PRIORITY[type] < SOUND_PRIORITY[activePlayback.type]) {
      return;
    }
    stopCurrentSound();
  }

  const ctx = sharedContext;
  const profile = SOUND_PROFILES[type];
  const start = ctx.currentTime + 0.02;
  const lastPulse = profile.pulses[profile.pulses.length - 1];
  const totalDuration = lastPulse.offset + lastPulse.duration + 0.05;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = profile.wave;
  gain.gain.setValueAtTime(0, ctx.currentTime);

  for (const pulse of profile.pulses) {
    const at = start + pulse.offset;
    const attack = Math.min(0.012, pulse.duration * 0.2);
    const release = Math.min(0.06, pulse.duration * 0.35);
    const sustainEnd = Math.max(at + attack, at + pulse.duration - release);

    osc.frequency.setValueAtTime(pulse.frequency, at);
    if (pulse.endFrequency !== undefined) {
      const peakAt = at + pulse.duration * 0.6;
      osc.frequency.linearRampToValueAtTime(pulse.endFrequency, peakAt);
      osc.frequency.linearRampToValueAtTime(pulse.frequency, at + pulse.duration);
    }
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(pulse.peak, at + attack);
    gain.gain.setValueAtTime(pulse.peak, sustainEnd);
    gain.gain.linearRampToValueAtTime(0, at + pulse.duration);
  }

  osc.connect(gain);
  gain.connect(ctx.destination);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    try {
      osc.disconnect();
    } catch {
      /* ignore */
    }
    try {
      gain.disconnect();
    } catch {
      /* ignore */
    }
    if (activePlayback?.stop === stopFn) {
      activePlayback = null;
    }
  };

  const stopFn = () => {
    try {
      osc.stop();
    } catch {
      /* ignore already stopped */
    }
    cleanup();
  };

  osc.onended = cleanup;
  activePlayback = {
    type,
    endsAt: nowMs + Math.ceil((totalDuration + 0.05) * 1000),
    stop: stopFn,
  };

  osc.start(start);
  osc.stop(start + totalDuration);
}
