import { expect, test } from '@playwright/test';

test.describe('Hệ thống cảnh báo 4 mức (Âm thanh + Rung + Onboarding)', () => {
  test('4 mức cảnh báo (NORMAL, TASK, CONFLICT, URGENT) + toggle độc lập + thử âm thanh/rung + AudioContext suspended', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Chạy trên project desktop');

    await page.addInitScript(() => {
      const sounds: number[][] = [];
      const vibrations: unknown[] = [];
      let mockState: 'running' | 'suspended' = 'running';
      let allowResume = true;

      class TrackedAudioContext {
        currentTime = 0;
        sampleRate = 48000;
        destination = {};
        get state() {
          return mockState;
        }
        resume() {
          if (allowResume) mockState = 'running';
          return Promise.resolve();
        }
        createBuffer() {
          return {};
        }
        createBufferSource() {
          return { buffer: null, connect() {}, start() {} };
        }
        createOscillator() {
          const freqs: number[] = [];
          const tone = {
            type: 'sine',
            frequency: {
              setValueAtTime(f: number) {
                freqs.push(Math.round(f));
              },
              linearRampToValueAtTime(f: number) {
                freqs.push(Math.round(f));
              },
            },
            onended: null as (() => void) | null,
            connect() {},
            disconnect() {},
            start() {
              sounds.push(freqs);
            },
            stop() {},
          };
          return tone;
        }
        createGain() {
          return {
            gain: { setValueAtTime() {}, linearRampToValueAtTime() {} },
            connect() {},
            disconnect() {},
          };
        }
      }

      Object.defineProperty(window, 'AudioContext', { value: TrackedAudioContext });
      Object.defineProperty(navigator, 'vibrate', {
        configurable: true,
        value: (pattern: unknown) => {
          vibrations.push(pattern);
          return true;
        },
      });
      Object.defineProperty(window, '__alertProbe', {
        value: {
          sounds,
          vibrations,
          clear() {
            sounds.length = 0;
            vibrations.length = 0;
          },
          setSuspended(suspended: boolean, canResume: boolean) {
            mockState = suspended ? 'suspended' : 'running';
            allowResume = canResume;
          },
        },
      });
    });

    await page.goto('/');
    // Onboarding: enable sound + vibration and click "Thử âm thanh và rung"
    await page.getByLabel('Âm thanh thông báo').check();
    await expect(page.getByLabel('Rung khi có thông báo')).toBeChecked();
    await page.getByRole('button', { name: 'Thử âm thanh và rung' }).click();
    await expect(page.getByText(/Đã kích hoạt và phát còi siren thử/)).toBeVisible();
    await page.waitForTimeout(1600);

    await page.getByRole('button', { name: 'Tiếp tục' }).click();
    await page.evaluate(() => (window as unknown as { __alertProbe: { clear: () => void } }).__alertProbe.clear());

    const panel = page.getByRole('region', { name: 'Bảng điều khiển mô phỏng' });

    // 1. NORMAL -> no sound, no vibration
    await panel.getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
    await expect(page.getByRole('status', { name: 'Thông báo hệ thống mô phỏng' })).toBeVisible();
    let probe = await page.evaluate(() => {
      const p = (window as unknown as { __alertProbe: { sounds: number[][]; vibrations: unknown[] } }).__alertProbe;
      return { sounds: [...p.sounds], vibrations: [...p.vibrations] };
    });
    expect(probe.sounds).toHaveLength(0);
    expect(probe.vibrations).toHaveLength(0);

    // 2. TASK -> soft ting (880, 1175) + vibrate [120]
    await panel.getByRole('button', { name: 'Gửi thông báo bài tập', exact: true }).click();
    probe = await page.evaluate(() => {
      const p = (window as unknown as { __alertProbe: { sounds: number[][]; vibrations: unknown[]; clear: () => void } }).__alertProbe;
      const out = { sounds: [...p.sounds], vibrations: [...p.vibrations] };
      p.clear();
      return out;
    });
    expect(probe.sounds).toEqual([[880, 1175]]);
    expect(probe.vibrations).toEqual([[120]]);

    // 3. DEADLINE CONFLICT -> 2-beat distinct pitch (660, 523) + vibrate [250, 150, 250] (no extra TASK sound)
    await panel.getByRole('button', { name: 'Gửi tin mâu thuẫn hạn nộp', exact: true }).click();
    probe = await page.evaluate(() => {
      const p = (window as unknown as { __alertProbe: { sounds: number[][]; vibrations: unknown[]; clear: () => void } }).__alertProbe;
      const out = { sounds: [...p.sounds], vibrations: [...p.vibrations] };
      p.clear();
      return out;
    });
    expect(probe.sounds).toEqual([[660, 523]]);
    expect(probe.vibrations).toContainEqual([250, 150, 250]);

    // 4. URGENT -> 3-sweep siren (660 -> 1380 -> 660, x3) + vibrate [300, 150, 300, 150, 400]
    await panel.getByRole('button', { name: 'Gửi thông báo khẩn cấp', exact: true }).click();
    probe = await page.evaluate(() => {
      const p = (window as unknown as { __alertProbe: { sounds: number[][]; vibrations: unknown[]; clear: () => void } }).__alertProbe;
      const out = { sounds: [...p.sounds], vibrations: [...p.vibrations] };
      p.clear();
      return out;
    });
    expect(probe.sounds).toEqual([[660, 1380, 660, 660, 1380, 660, 660, 1480, 660]]);
    expect(probe.vibrations).toContainEqual([300, 150, 300, 150, 400]);

    // 4b. Priority protection: TASK arriving while URGENT is still active must NOT interrupt URGENT
    await panel.getByRole('button', { name: 'Gửi thông báo bài tập', exact: true }).click();
    probe = await page.evaluate(() => {
      const p = (window as unknown as { __alertProbe: { sounds: number[][]; vibrations: unknown[]; clear: () => void } }).__alertProbe;
      const out = { sounds: [...p.sounds], vibrations: [...p.vibrations] };
      p.clear();
      return out;
    });
    expect(probe.sounds).toHaveLength(0);
    expect(probe.vibrations).toHaveLength(0);

    // Wait for URGENT siren window (~1.5s) to finish before testing independent toggles
    await page.waitForTimeout(1600);

    // 5. Independent toggles: turn OFF vibration, keep sound ON
    await page.getByRole('link', { name: 'Nguồn tin', exact: true }).click();
    await page.getByLabel('Rung khi có thông báo').uncheck();
    await page.getByRole('link', { name: 'Trang chủ', exact: true }).click();
    await panel.getByRole('button', { name: 'Gửi thông báo bài tập', exact: true }).click();
    probe = await page.evaluate(() => {
      const p = (window as unknown as { __alertProbe: { sounds: number[][]; vibrations: unknown[]; clear: () => void } }).__alertProbe;
      const out = { sounds: [...p.sounds], vibrations: [...p.vibrations] };
      p.clear();
      return out;
    });
    expect(probe.sounds).toEqual([[880, 1175]]);
    expect(probe.vibrations).toHaveLength(0);

    // 6. AudioContext suspended & blocked -> shows "Bật lại âm thanh" pill, clicking unlocks it
    await page.evaluate(() =>
      (window as unknown as { __alertProbe: { setSuspended: (s: boolean, r: boolean) => void } }).__alertProbe.setSuspended(true, false),
    );
    await panel.getByRole('button', { name: 'Gửi thông báo khẩn cấp', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Bật lại âm thanh' })).toBeVisible();
    await page.evaluate(() =>
      (window as unknown as { __alertProbe: { setSuspended: (s: boolean, r: boolean) => void } }).__alertProbe.setSuspended(true, true),
    );
    while (await page.getByRole('button', { name: 'Đóng thông báo' }).isVisible().catch(() => false)) {
      await page.getByRole('button', { name: 'Đóng thông báo' }).click();
    }
    await page.getByRole('button', { name: 'Bật lại âm thanh' }).click();
    await expect(page.getByRole('button', { name: 'Bật lại âm thanh' })).toHaveCount(0);

    // 7. F5 reload does NOT replay historical alerts
    await page.reload();
    probe = await page.evaluate(() => {
      const p = (window as unknown as { __alertProbe: { sounds: number[][]; vibrations: unknown[] } }).__alertProbe;
      return { sounds: [...p.sounds], vibrations: [...p.vibrations] };
    });
    expect(probe.sounds).toHaveLength(0);
    expect(probe.vibrations).toHaveLength(0);
  });
});
