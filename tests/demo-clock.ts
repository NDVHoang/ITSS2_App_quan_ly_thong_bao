import type { Page } from '@playwright/test';

export const fixed = new Date('2030-01-01T10:00:00+07:00');

export async function freezeDemoClock(page: Page) {
  await page.clock.install({time: fixed.getTime() - 1000});
  await page.clock.pauseAt(fixed);
}
