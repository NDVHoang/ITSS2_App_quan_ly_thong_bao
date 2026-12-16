import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Store } from '../src/model';

const key = 'nhip-hoc-mvp-v2';
const state = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!) as Store, key);

async function start(page: Page) {
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await page.goto('/');
  await page.getByRole('button', { name: 'Để sau', exact: true }).click();
  await expect(page).toHaveURL(/#\/s02$/);
}

async function custom(page: Page, title: string, body = 'Nội dung tự nhập', inside = false) {
  if (inside) await page.getByRole('button', { name: 'Mở bảng điều khiển mô phỏng' }).click();
  const panel = page.getByRole(inside ? 'dialog' : 'region', { name: inside ? 'Mô phỏng' : 'Bảng điều khiển mô phỏng', exact: true });
  await panel.getByRole('button', { name: 'Gửi thông báo tự nhập', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Gửi thông báo tự nhập', exact: true });
  await form.getByLabel('Người gửi', { exact: true }).fill('Giảng viên');
  await form.getByLabel('Tiêu đề', { exact: true }).fill(title);
  await form.getByLabel('Nội dung', { exact: true }).fill(body);
  await form.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(form).toHaveCount(0);
}

test('Model v2, đóng đề xuất, nguồn tự nhập chỉ gồm nguồn bật và kiểm tra nội dung', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nhip-hoc-mvp-v1', JSON.stringify({ onboarded: true })));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Để sau', exact: true })).toBeVisible();
  await page.getByLabel('Teams', { exact: false }).uncheck();
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await expect(page.locator('.suggestions-disclosure')).not.toHaveAttribute('open', '');
  const data = await state(page);
  expect(data.version).toBe(2);
  expect(data.notices.every(n => ['lich', 'thay_doi_lich', 'thong_bao_chung'].includes(n.loai) && typeof n.khan === 'boolean')).toBe(true);
  await page.getByRole('region', { name: 'Bảng điều khiển mô phỏng' }).getByRole('button', { name: 'Gửi thông báo tự nhập', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Gửi thông báo tự nhập', exact: true });
  expect(await form.getByLabel('Nguồn', { exact: true }).locator('option').allTextContents()).not.toContain('Teams');
  await form.getByRole('button', { name: 'Gửi', exact: true }).click();
  expect(await form.getByLabel('Nội dung', { exact: true }).evaluate((el: HTMLTextAreaElement) => el.checkValidity())).toBe(false);
});

test('Phân loại cục bộ: nhận diện bài tập hạn rõ/mơ hồ, tin khẩn và tin thường không gọi backend', async ({ page }, info) => {
  const backendCalls: string[] = [];
  await page.route('**/{classify,summarize}', route => {
    backendCalls.push(route.request().url());
    return route.abort();
  });

  await start(page);
  await custom(page, 'Đổi phòng thực hành', 'Lớp đổi phòng từ D3-301 sang D5-402 lúc 14:00', true);
  await expect(page.getByRole('dialog', { name: 'Mô phỏng', exact: true })).toHaveCount(0);
  await expect(page.locator('.phone-banner.banner-urgent')).toContainText('Đổi phòng thực hành');
  await page.clock.fastForward(600);
  await page.screenshot({ path: `artifacts/screenshots/${info.project.name}-ai-dark-banner.png`, fullPage: true });
  await page.clock.fastForward(4400);
  await expect(page.locator('.phone-banner')).toHaveCount(0);

  await custom(page, 'Báo cáo tuần', 'Môn IT4409: Nộp báo cáo vào tuần sau nhé.');
  await page.clock.fastForward(5000);
  const afterAmbiguous = await state(page);
  const ambSuggestion = afterAmbiguous.suggestions.find(s => s.tieu_de === 'Báo cáo tuần');
  expect(ambSuggestion).toBeDefined();
  expect(ambSuggestion?.thoi_gian).toBe('');
  expect(ambSuggestion?.isAmbiguous).toBe(true);

  await custom(page, 'Tin tham khảo', 'Chúc cả lớp cuối tuần vui vẻ!');
  await page.clock.fastForward(5000);
  const general = (await state(page)).notices.find(n => n.tieu_de === 'Tin tham khảo');
  expect(general).toMatchObject({ loai: 'thong_bao_chung', khan: false });
  expect(general?.canh_bao_ai).toBeUndefined();
  expect(backendCalls).toEqual([]);
});

test('Tóm tắt cục bộ theo 3 mốc thời gian: phản hồi tức thì, mở tin gốc và xử lý mốc trống', async ({ page }, info) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('nhip-hoc-last-open-v2')) {
      localStorage.setItem('nhip-hoc-last-open-v2', new Date(Date.now() - 86400000).toISOString());
    }
  });
  await start(page);
  await page.getByRole('link', { name: 'Thông báo', exact: true }).click();
  await page.getByRole('button', { name: 'Tóm tắt', exact: true }).click();

  for (const label of ['Hôm nay', '7 ngày qua', 'Từ lần mở trước']) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator('.summary-overview')).toContainText('4 thông báo');
  }

  await page.screenshot({ path: `artifacts/screenshots/${info.project.name}-ai-summary.png`, fullPage: true });
  await page.locator('.summary-item').first().click();
  await expect(page.getByRole('region', { name: 'Nội dung thông báo' })).toBeVisible();

  await page.evaluate(k => {
    const data = JSON.parse(localStorage.getItem(k)!);
    data.notices = [];
    localStorage.setItem(k, JSON.stringify(data));
  }, key);
  await page.reload();
  await page.getByRole('link', { name: 'Thông báo', exact: true }).click();
  await page.getByRole('button', { name: 'Tóm tắt', exact: true }).click();
  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await expect(page.getByText(/Không có thông báo/).last()).toBeVisible();
});
