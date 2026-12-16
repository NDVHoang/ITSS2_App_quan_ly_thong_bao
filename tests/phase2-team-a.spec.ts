import { test, expect } from '@playwright/test';
import { inputDate } from '../src/model';
import type { Store } from '../src/model';

const key = 'nhip-hoc-mvp-v2';

test('Task 1 & Task 2: Trạng thái nguồn, timestamp HH:mm DD/MM, âm báo khẩn & bền vững sau F5', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');

  // Before onboarding: all 4 sources show "Chưa có thông báo" and "Chưa cấp quyền"
  await expect(page.locator('.source-option').filter({ hasText: 'Chưa có thông báo' })).toHaveCount(4);
  await page.getByLabel('Zalo', { exact: false }).uncheck();
  await page.getByRole('button', { name: 'Cấp quyền mô phỏng', exact: true }).click();
  await expect(page.locator('.source-perm.granted')).toHaveCount(3);

  // Toggle audio off on S01 and verify persistence across F5
  const audioTopToggle = page.getByRole('button', { name: 'Tắt âm thanh cảnh báo', exact: true });
  await audioTopToggle.click();
  await expect(page.getByRole('button', { name: 'Bật âm thanh cảnh báo', exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Zalo', { exact: false })).not.toBeChecked();
  await expect(page.locator('.source-perm.granted')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Bật âm thanh cảnh báo', exact: true })).toBeVisible();

  // Complete setup -> timestamps formatted as HH:mm DD/MM
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await expect(page).toHaveURL(/#\/s02$/);
  await page.getByRole('link', { name: 'Nguồn tin', exact: true }).click();
  await expect(page.locator('.source-option').filter({ hasText: 'Teams' })).toContainText(/Gần nhất:\s*\d{2}:\d{2}\s+\d{2}\/\d{2}/);
  await expect(page.locator('.source-option').filter({ hasText: 'Zalo' })).toContainText('Chưa có thông báo');
  expect(errors).toEqual([]);
});

test('Task 3: Lọc đa chiều (Nguồn + Trạng thái đọc), Xóa bộ lọc, Đánh dấu tất cả đã đọc & badge điều hướng', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Để sau', exact: true }).click();
  await expect(page).toHaveURL(/#\/s02$/);

  // Initial unread badge = 3 (Teams, Gmail, Zalo unread; eHust read)
  await expect(page.locator('.nav-badge')).toHaveText('3');
  await page.getByRole('link', { name: 'Thông báo', exact: true }).click();

  // Filter eHust + Chưa đọc -> empty state with "Xóa bộ lọc"
  await page.getByLabel('Nguồn', { exact: true }).selectOption('eHust');
  await page.getByLabel('Trạng thái đọc', { exact: true }).selectOption('unread');
  await expect(page.getByText('Chưa có thông báo trong mục này.')).toBeVisible();
  await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await expect(page.locator('.notification-item')).toHaveCount(4);

  // Mark all read -> badge disappears and persists across F5 reload
  await page.getByRole('button', { name: /Đánh dấu tất cả đã đọc/ }).click();
  await expect(page.locator('.nav-badge')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.nav-badge')).toHaveCount(0);
});

test('Task 5, 6 & 9: Hạn mơ hồ S03, ưu tiên, đối chiếu ConflictDiffViewer & bảo toàn sau reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Để sau', exact: true }).click();

  // Open unclear-assignment -> orange ambiguous highlight
  await page.locator('.suggestions-disclosure').evaluate((el: HTMLDetailsElement) => { el.open = true; });
  await page.locator('.suggestion-card').filter({ hasText: 'Đọc bài 12' }).click();
  await expect(page.locator('.deadline-field.is-ambiguous')).toBeVisible();
  await expect(page.locator('.ambiguous-banner')).toContainText('Vui lòng chọn hạn nộp chính xác trước khi lưu');

  // Set priority High + valid future deadline & save
  await page.getByRole('radio', { name: 'Cao', exact: true }).check();
  await page.getByLabel('Hạn nộp').fill(inputDate(Date.now() + 4 * 86400000));
  await page.getByRole('button', { name: 'Lưu nhiệm vụ', exact: true }).click();
  await expect(page).toHaveURL(/#\/s02$/);

  // Trigger 1-click deadline conflict demo
  await page.getByRole('region', { name: 'Bảng điều khiển mô phỏng' }).getByRole('button', { name: 'Gửi tin mâu thuẫn deadline', exact: true }).click();
  const conflictDialog = page.getByRole('dialog', { name: /Thiết kế giao diện trang đăng nhập/ });
  await expect(conflictDialog).toBeVisible();
  await expect(conflictDialog.locator('.diff-timeline')).toBeVisible();
  await expect(conflictDialog.locator('.deadline-mark').first()).toBeVisible();

  // Close without choosing -> red badge "Có mâu thuẫn hạn" visible on S02
  await conflictDialog.getByRole('button', { name: 'Đóng bảng đối chiếu mâu thuẫn' }).click();
  await expect(page.locator('.conflict-alert-bar')).toBeVisible();
  await page.getByRole('button', { name: 'Đối chiếu', exact: true }).click();
  await expect(conflictDialog).toBeVisible();

  // Resolve with "Cập nhật theo hạn mới"
  await conflictDialog.getByRole('button', { name: 'Cập nhật theo hạn mới', exact: true }).click();
  await expect(conflictDialog).toHaveCount(0);
  await expect(page.locator('.conflict-alert-bar')).toHaveCount(0);

  // Save the updated suggestion into a task and verify S04 ConflictDiffViewer history survives F5 reload
  await page.locator('.suggestions-disclosure').evaluate((el: HTMLDetailsElement) => { el.open = true; });
  await page.locator('.suggestion-card').filter({ hasText: 'Thiết kế giao diện trang đăng nhập' }).click();
  await page.getByRole('button', { name: 'Lưu nhiệm vụ', exact: true }).click();
  await page.locator('.tasks-disclosure').evaluate((el: HTMLDetailsElement) => { el.open = true; });
  await page.getByRole('button', { name: 'Xem chi tiết: Thiết kế giao diện trang đăng nhập', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Lịch sử đối chiếu mâu thuẫn' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('region', { name: 'Lịch sử đối chiếu mâu thuẫn' })).toBeVisible();
});

test('Task 7: Đếm ngược hạn nộp, nhắc lặp tối đa 2 lần qua ?interview=1 và ngừng khi hoàn thành', async ({ page }) => {
  await page.goto('/?interview=1');
  await page.getByRole('button', { name: 'Để sau', exact: true }).click();

  await page.locator('.suggestions-disclosure').evaluate((el: HTMLDetailsElement) => { el.open = true; });
  await page.locator('.suggestion-card').filter({ hasText: 'Thiết kế giao diện trang đăng nhập' }).click();
  await page.getByLabel('Hạn nộp').fill(inputDate(Date.now() + 4 * 3600000));
  await page.getByRole('radio', { name: '2 giờ', exact: true }).check();
  await page.getByLabel(/Nhắc lặp lại/).check();
  await page.getByRole('button', { name: 'Lưu nhiệm vụ', exact: true }).click();

  // Countdown pill visible
  await page.locator('.tasks-disclosure').evaluate((el: HTMLDetailsElement) => { el.open = true; });
  await expect(page.locator('.countdown-pill').first()).toContainText(/còn\s+/);

  // Warp 1 -> Stage 1/2
  await page.getByRole('button', { name: 'Tua đến giờ nhắc', exact: true }).click();
  await expect(page.getByRole('alert', { name: 'Lời nhắc trước hạn' })).toContainText('Lần nhắc 1/2');

  // Warp 2 -> Stage 2/2 (15m before deadline)
  await page.getByRole('button', { name: 'Tua đến giờ nhắc', exact: true }).click();
  await expect(page.getByRole('alert', { name: 'Lời nhắc trước hạn' })).toContainText('Lần nhắc 2/2');

  // Warp 3 -> No more reminders (max 2)
  await page.getByRole('button', { name: 'Tua đến giờ nhắc', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Không có lượt nhắc mới');

  // Complete task -> reminder panel disappears immediately
  await page.locator('.tasks-disclosure').evaluate((el: HTMLDetailsElement) => { el.open = true; });
  await page.getByRole('button', { name: /Hoàn thành nhanh: Thiết kế giao diện trang đăng nhập/ }).click();
  await expect(page.getByRole('alert', { name: 'Lời nhắc trước hạn' })).toHaveCount(0);
});

test('Task 8: Widget Tóm tắt nhanh hiện cho tin dài (> 200 ký tự), lưu cache qua F5 và ẩn với tin ngắn', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Để sau', exact: true }).click();
  await page.getByRole('link', { name: 'Thông báo', exact: true }).click();

  // Long notice (> 200 chars): Smart Summary button visible
  await page.locator('.notification-item').filter({ hasText: 'Bài tập 03' }).click();
  const trigger = page.getByRole('button', { name: /Tóm tắt nhanh/ });
  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(page.getByRole('region', { name: 'Tóm tắt nhanh thông báo' })).toContainText('Công nghệ Web');
  await expect(page.locator('.smart-summary-cached')).toBeVisible();

  // Persists in cache across reload
  await page.reload();
  await page.locator('.notification-item').filter({ hasText: 'Bài tập 03' }).click();
  await expect(page.getByRole('region', { name: 'Tóm tắt nhanh thông báo' })).toBeVisible();

  // Short notice (<= 200 chars): Smart Summary hidden
  await page.locator('.notification-item').filter({ hasText: 'Lịch đăng ký học phần' }).click();
  await expect(page.locator('.smart-summary-widget')).toHaveCount(0);

  const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k)!) as Store, key);
  expect(saved.summaryCache['web-assignment']).toBeDefined();
});

test('Demo 360px: tổng hợp, đối chiếu và đặt lại sạch qua ba lượt', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const panel = page.getByRole('region', { name: 'Bảng điều khiển mô phỏng' });
  for (let round = 0; round < 3; round++) {
    await page.getByRole('button', { name: 'Để sau', exact: true }).click();
    await page.getByRole('button', { name: 'Tắt âm thanh cảnh báo', exact: true }).click();
    await panel.getByRole('button', { name: 'Gửi thông báo khẩn cấp', exact: true }).click();
    await expect(page.locator('.phone-banner.banner-urgent')).toBeVisible();
    await panel.getByRole('button', { name: 'Gửi tin mâu thuẫn deadline', exact: true }).click();
    await page.getByRole('button', { name: 'Cập nhật theo hạn mới', exact: true }).click();
    await page.getByRole('link', { name: 'Thông báo', exact: true }).click();
    await page.locator('.notification-item').filter({ hasText: 'Bài tập 03 · Thiết kế giao diện web' }).last().click();
    await page.getByRole('button', { name: /^Tóm tắt nhanh/ }).click();
    await expect(page.getByRole('region', { name: 'Tóm tắt nhanh thông báo' })).toBeVisible();
    expect(await page.locator('.app-scroll').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await panel.getByRole('button', { name: 'Đặt lại demo', exact: true }).click();
    await expect(page).toHaveURL(/#\/s01$/);
    await expect.poll(() => page.evaluate(k => localStorage.getItem(k), key)).toBeNull();
    await expect(page.getByRole('button', { name: 'Tắt âm thanh cảnh báo', exact: true })).toBeVisible();
  }
  expect(errors).toEqual([]);
});
