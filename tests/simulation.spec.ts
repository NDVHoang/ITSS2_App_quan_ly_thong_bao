import { inputDate } from '../src/model';
import { test, expect } from '@playwright/test';
import type { Store } from '../src/model';
import { freezeDemoClock } from './demo-clock';

test.beforeEach(async ({page}) => freezeDemoClock(page));

const key = 'nhip-hoc-mvp-v2';
const state = (page: import('@playwright/test').Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!) as Store, key);

test('Panel ngoài điện thoại: gửi lặp, phân loại, lưu/bỏ bài tập và reset', async ({ page }) => {
  await page.goto('/');
  const panel = page.getByRole('region', { name: 'Bảng điều khiển mô phỏng' });
  await expect(panel).toBeVisible();
  expect(await panel.evaluate(el => el.closest('.phone-frame'))).toBeNull();
  await expect(panel.getByRole('button', { name: 'Gửi thông báo', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Để sau', exact: true }).click();
  await panel.getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  await panel.getByRole('button', { name: 'Gửi thông báo', exact: true }).click();
  const regular = (await state(page)).notices.filter(n => n.id.startsWith('simulation-'));
  expect(regular).toHaveLength(2);
  expect(new Set(regular.map(n => n.id)).size).toBe(2);
  await page.getByRole('link', {name:'Thông báo',exact:true}).click();
  await page.getByRole('button', { name: 'Tin thường', exact: true }).click();
  // React schedules the next five-second timer after switching banners.
  const banner = page.getByRole('status', {name:'Thông báo hệ thống mô phỏng'});
  await expect(banner).toContainText(regular[1].tieu_de);
  await page.clock.fastForward(5000);
  await expect(banner).toContainText(regular[0].tieu_de);
  await page.clock.fastForward(5000);
  await expect(banner).toHaveCount(0);
  await expect(page.locator('.notification-item').filter({ hasText: regular[0].tieu_de })).toHaveCount(1);
  expect(regular[0].tieu_de).not.toBe(regular[1].tieu_de);

  for (const action of ['Lưu nhiệm vụ', 'Bỏ đề xuất']) {
    const before = (await state(page)).suggestions.length;
    await panel.getByRole('button', { name: 'Gửi thông báo bài tập', exact: true }).click();
    const data = await state(page);
    expect(data.suggestions).toHaveLength(before + 1);
    const suggestion = data.suggestions.at(-1)!;
    expect(Number.isFinite(Date.parse(suggestion.thoi_gian))).toBe(true);
    await page.clock.fastForward(5000);
    await page.locator('.suggestions-disclosure').evaluate((el:HTMLDetailsElement)=>{el.open=true;});
    await page.locator('.suggestion-card').filter({ hasText: suggestion.tieu_de }).last().click();
    await expect(page.getByLabel('Hạn nộp')).toHaveValue(inputDate(Date.parse(suggestion.thoi_gian)));
    await page.getByRole('button', { name: action, exact: true }).click();
    await page.reload();
    const processed = await state(page);
    expect(processed.consumed).toContain(suggestion.thong_bao_goc_id);
    expect(processed.suggestions.some(s => s.thong_bao_goc_id === suggestion.thong_bao_goc_id)).toBe(false);
    expect(processed.tasks.filter(t => t.thong_bao_goc_id === suggestion.thong_bao_goc_id)).toHaveLength(action === 'Lưu nhiệm vụ' ? 1 : 0);
  }
  await page.evaluate(() => localStorage.setItem('unrelated-demo', 'keep'));
  page.once('dialog', dialog => dialog.dismiss());
  await panel.getByRole('button', { name: 'Đặt lại demo', exact: true }).click();
  expect((await state(page)).tasks).toHaveLength(1);
  page.once('dialog', dialog => dialog.accept());
  await panel.getByRole('button', { name: 'Đặt lại demo', exact: true }).click();
  await expect(page).toHaveURL(/#\/s01$/);
  await expect.poll(() => page.evaluate(k => localStorage.getItem(k), key)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('unrelated-demo'))).toBe('keep');
  await page.clock.fastForward(4500);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Để sau', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Gửi thông báo', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Tin khẩn rung hai nhịp, chỉ khi nhận tin mới trong tab hiển thị', async ({ page }) => {
  await page.addInitScript(() => {
    const calls: unknown[] = [];
    Object.defineProperty(window, 'vibrations', { value: calls });
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (pattern: unknown) => { calls.push(pattern); return true; } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Để sau', exact: true }).click();
  // Let the existing automatic urgent notification arrive first.
  await expect(page.getByRole('link', {name:'Trang chủ', exact:true})).toHaveAttribute('aria-current', 'page');
  await page.clock.fastForward(15000);
  await expect(page.getByRole('alert', {name:'Thông báo hệ thống mô phỏng'})).toBeVisible();
  await page.clock.fastForward(8500);
  await page.getByRole('link', {name:'Thông báo',exact:true}).click();
  await expect(page.locator('.urgent-notification')).toHaveCount(1);
  await page.evaluate(() => { (window as unknown as { vibrations: unknown[] }).vibrations.length = 0; });
  const send = page.getByRole('button', { name: 'Gửi thông báo khẩn cấp', exact: true });
  await send.click();
  await expect(page.getByRole('alert', {name:'Thông báo hệ thống mô phỏng'})).toBeVisible();
  await page.clock.fastForward(8500);
  await page.getByRole('link', {name:'Thông báo',exact:true}).click();
  await expect(page.locator('.urgent-notification')).toHaveCount(2);
  await page.getByRole('link', {name:'Thông báo',exact:true}).click();
  await expect(page.locator('.urgent-notification')).toHaveCount(2);
  expect(await page.evaluate(() => (window as unknown as { vibrations: unknown[] }).vibrations)).toEqual([[300, 150, 300, 150, 400]]);
  await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }));
  await send.click();
  await page.clock.fastForward(8500);
  await page.getByRole('link', {name:'Thông báo',exact:true}).click();
  await expect(page.locator('.urgent-notification')).toHaveCount(3);
  expect(await page.evaluate(() => (window as unknown as { vibrations: unknown[] }).vibrations)).toHaveLength(1);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await send.click();
  await expect(page.getByRole('alert', {name:'Thông báo hệ thống mô phỏng'})).toBeVisible();
  await page.clock.fastForward(8500);
  await page.getByRole('link', {name:'Thông báo',exact:true}).click();
  await expect(page.locator('.urgent-notification')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('Cả ba nút gửi đều tuân theo nguồn Teams đã tắt', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Teams', { exact: false }).uncheck();
  await page.getByRole('button', { name: 'Cấp quyền mô phỏng', exact: true }).click();
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  const before = await state(page);
  for (const name of ['Gửi thông báo', 'Gửi thông báo bài tập', 'Gửi thông báo khẩn cấp']) {
    await page.getByRole('button', { name, exact: true }).click();
  }
  expect((await state(page)).notices).toEqual(before.notices);
  expect((await state(page)).suggestions).toEqual(before.suggestions);
});

test('Đóng banner giữ tin chưa đọc, chạm banner kế tiếp mở đúng tin', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name:'Để sau', exact:true}).click();
  const panel = page.getByRole('region', {name:'Bảng điều khiển mô phỏng'});
  await panel.getByRole('button', {name:'Gửi thông báo', exact:true}).click();
  await panel.getByRole('button', {name:'Gửi thông báo khẩn cấp', exact:true}).click();
  const [urgent, regular] = (await state(page)).notices;
  const banner = page.locator('.phone-banner');
  await expect(banner).toContainText(regular.tieu_de);
  await banner.getByRole('button',{name:'Đóng thông báo'}).click();
  await expect(banner).toContainText(urgent.tieu_de);
  await banner.getByRole('button',{name:/^Mở thông báo từ Teams/}).click();
  await expect(page.getByRole('region',{name:'Nội dung thông báo'})).toContainText(urgent.tieu_de);
  await expect(banner).toHaveCount(0);
  await expect.poll(async () => (await state(page)).notices.slice(0,2).map(n=>n.da_doc)).toEqual([true,false]);
});
