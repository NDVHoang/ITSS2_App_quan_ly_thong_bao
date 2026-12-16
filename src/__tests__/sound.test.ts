import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('audio unlock', () => {
  it('checks the browser state again after resuming', async () => {
    class Context {
      state = 'suspended';
      async resume() { this.state = 'running'; }
    }
    vi.stubGlobal('window', { AudioContext: Context });
    const { unlockAudio } = await import('../sound');
    expect(await unlockAudio()).toBe(true);
  });

  it('keeps alerts usable without Web Audio support', async () => {
    vi.stubGlobal('window', {});
    const { unlockAudio, playUrgentAlert } = await import('../sound');
    expect(await unlockAudio()).toBe(false);
    expect(await playUrgentAlert()).toBe('unsupported');
  });
});
