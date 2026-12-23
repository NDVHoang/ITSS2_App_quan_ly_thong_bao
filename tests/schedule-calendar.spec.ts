import { expect, test } from '@playwright/test';
import {
  buildMonthGrid,
  daysInMonth,
  getDayDots,
  shiftMonth,
  vnDateKey,
} from '../src/schedule/calendar';
import { epoch, inputDate, type Store, type Task } from '../src/model';

const STORAGE_KEY = 'nhip-hoc-mvp-v2';

test.describe('Tab Lịch (Lịch tháng + Danh sách)', () => {
  test('Logic lịch: 28/29/30/31 ngày, chuyển tháng 12→1, múi giờ VN gần nửa đêm, ưu tiên chấm và +N', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29); // năm nhuận
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);

    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 });

    const dec2026 = buildMonthGrid(2026, 12);
    expect(dec2026.length % 7).toBe(0);
    expect(dec2026.filter(c => c.inCurrentMonth)).toHaveLength(31);
    // 2026-12-01 is Tuesday -> index 1 in Monday-first grid (index 0 is 2026-11-30)
    expect(dec2026[0].dateKey).toBe('2026-11-30');
    expect(dec2026[1].dateKey).toBe('2026-12-01');

    // Timezone Asia/Ho_Chi_Minh near midnight (00:15 ICT = 17:15 UTC previous day)
    const nearMidnightIct = epoch('2026-12-25T00:15:00+07:00');
    expect(vnDateKey(nearMidnightIct)).toBe('2026-12-25');

    // Priority & +N overflow + completed never overdue
    const now = epoch('2026-12-23T12:00:00+07:00');
    const mkTask = (id: string, thoi_gian: string, completed = false): Task => ({
      id,
      thong_bao_goc_id: `n-${id}`,
      tieu_de: id,
      mon_hoc: 'Test',
      requirements: '',
      thoi_gian,
      nhac_truoc_gio: 1,
      trang_thai: 'da_luu',
      completed,
    });
    const summary = getDayDots(
      [
        mkTask('done-old', '2026-12-20T10:00:00+07:00', true), // past but completed -> green, NOT overdue
        mkTask('upcoming', '2026-12-26T20:00:00+07:00', false), // > 24h -> blue
        mkTask('soon', '2026-12-24T08:00:00+07:00', false), // <= 24h -> orange
        mkTask('late', '2026-12-22T20:00:00+07:00', false), // overdue -> red
      ],
      now,
    );
    expect(summary.total).toBe(4);
    expect(summary.overdueCount).toBe(1);
    expect(summary.completedCount).toBe(1);
    expect(summary.dots).toEqual(['overdue', 'due_soon']);
    expect(summary.overflow).toBe(2);
  });

  test('Kịch bản demo ITSS2 đầy đủ trên tab Lịch + đổi ngày + xóa + Danh sách + F5 + chụp screenshot', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Chạy luồng đầy đủ trên desktop phone-frame');

    await page.goto('/');
    await page.getByRole('button', { name: 'Để sau', exact: true }).click();

    // Dismiss initial banners if any
    while (await page.getByRole('button', { name: 'Đóng thông báo' }).isVisible().catch(() => false)) {
      await page.getByRole('button', { name: 'Đóng thông báo' }).click();
    }

    // Seed realistic ITSS2 scenario directly into existing localStorage store:
    // - Today + 2 days: Japanese (08:00, Gmail, 1-day reminder) + Web (23:59, Teams, 8h reminder)
    // - Today - 1 day: 1 overdue task
    // - Today + 5 hours: 1 due-soon task
    // - Today + 5 days: 4 tasks to verify 2 dots + "+2"
    const nowMs = Date.now();
    const dayPlus = (d: number) => inputDate(nowMs + d * 86400000).slice(0, 10);
    const day2Key = dayPlus(2);
    const day3Key = dayPlus(3);
    const day5Key = dayPlus(5);

    await page.evaluate(
      ({ key, day2, dayMinus1, day5, soonIso }) => {
        const store = JSON.parse(localStorage.getItem(key)!) as Store;
        const isoAt = (ymd: string, hhmm: string) => new Date(`${ymd}T${hhmm}:00+07:00`).toISOString();
        const mkTask = (
          id: string,
          noticeId: string,
          title: string,
          course: string,
          iso: string,
          remind: 1 | 8 | 24,
        ): Task => ({
          id,
          thong_bao_goc_id: noticeId,
          tieu_de: title,
          mon_hoc: course,
          requirements: title,
          thoi_gian: iso,
          nhac_truoc_gio: remind,
          trang_thai: 'da_luu',
          completed: false,
          deadlineVersion: 0,
          reminderDeliveries: [],
        });

        store.tasks = [
          mkTask('task-web', 'web-assignment', 'Bài tập 03 – Thiết kế giao diện web', 'Công nghệ Web', isoAt(day2, '23:59'), 8),
          mkTask('task-jp', 'unclear-assignment', 'Chuẩn bị bài 12 cho buổi học tiếp theo', 'Tiếng Nhật', isoAt(day2, '08:00'), 24),
          mkTask('task-overdue', 'zalo-regular', 'Nộp báo cáo thực hành tuần trước', 'Nhập môn CNTT', isoAt(dayMinus1, '18:00'), 1),
          mkTask('task-soon', 'ehust-regular', 'Kiểm tra nhanh trên lớp', 'Giải tích', soonIso, 1),
          mkTask('task-m1', 'zalo-regular', 'Đọc tài liệu chương 4', 'Cơ sở dữ liệu', isoAt(day5, '09:00'), 1),
          mkTask('task-m2', 'zalo-regular', 'Làm bài tập nhóm 2', 'ITSS2', isoAt(day5, '14:00'), 1),
          mkTask('task-m3', 'zalo-regular', 'Nộp slide thuyết trình', 'ITSS2', isoAt(day5, '18:00'), 1),
          mkTask('task-m4', 'zalo-regular', 'Ôn tập kiểm tra giữa kỳ', 'Tiếng Nhật', isoAt(day5, '21:00'), 1),
        ];
        localStorage.setItem(key, JSON.stringify(store));
      },
      {
        key: STORAGE_KEY,
        day2: day2Key,
        dayMinus1: dayPlus(-1),
        day5: day5Key,
        soonIso: new Date(nowMs + 5 * 3600 * 1000).toISOString(),
      },
    );

    await page.reload();

    // Open Lịch tab -> defaults to Lịch tháng
    await page.getByRole('link', { name: 'Lịch', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Lịch tháng' })).toHaveAttribute('aria-selected', 'true');

    // Click day+2 -> see 2 dots and 2 tasks ordered: Japanese (08:00) then Web (23:59)
    const day2Btn = page.locator(`button.calendar-day[data-date="${day2Key}"]`);
    await expect(day2Btn.locator('.cal-dot')).toHaveCount(2);
    await day2Btn.click();
    await expect(page.getByTestId('selected-day-summary')).toContainText('2 nhiệm vụ • 2 chưa hoàn thành');
    const dayTitles = await page.locator('.day-tasks-section .schedule-task-title').allTextContents();
    expect(dayTitles[0]).toContain('Chuẩn bị bài 12');
    expect(dayTitles[1]).toContain('Bài tập 03');

    // Verify day+5 has 2 dots + "+2" overflow
    const day5Btn = page.locator(`button.calendar-day[data-date="${day5Key}"]`);
    await expect(day5Btn.locator('.cal-dot')).toHaveCount(2);
    await expect(day5Btn.locator('.cal-dot-more')).toHaveText('+2');

    // Capture screenshot: Month view with selected day having 2 tasks + multi-task dots
    await page.locator('.phone-frame').screenshot({ path: 'artifacts/screenshots/schedule-month-two-tasks.png' });

    // Mark Japanese completed -> dot turns green, counter updates to 1 chưa hoàn thành
    await page.getByRole('button', { name: /Đánh dấu hoàn thành: Chuẩn bị bài 12/ }).click();
    await expect(page.getByTestId('selected-day-summary')).toContainText('2 nhiệm vụ • 1 chưa hoàn thành');
    await expect(day2Btn.locator('.cal-dot.dot-completed')).toHaveCount(1);

    // Capture screenshot: Completed task with green dot
    await page.locator('.phone-frame').screenshot({ path: 'artifacts/screenshots/schedule-month-completed.png' });

    // Simulate deadline update on Web task -> moves from day+2 to day+3 (17:00)
    await page.getByRole('button', { name: /Tùy chọn nhiệm vụ: Bài tập 03/ }).click();
    await page.getByRole('menuitem', { name: /Sửa hạn/ }).click();
    await page.getByLabel('Hạn nộp').fill(`${day3Key}T17:00`);
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await page.getByRole('button', { name: /Về danh sách/ }).first().click();

    // Day+2 now has only 1 dot (green Japanese), Day+3 now has 1 dot (Web)
    await expect(page.locator(`button.calendar-day[data-date="${day2Key}"] .cal-dot`)).toHaveCount(1);
    await expect(page.locator(`button.calendar-day[data-date="${day3Key}"] .cal-dot`)).toHaveCount(1);

    // Switch to Danh sách -> verify grouped sections and capture screenshot
    await page.getByRole('tab', { name: 'Danh sách' }).click();
    await expect(page.getByRole('heading', { name: 'Quá hạn' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sắp tới' })).toBeVisible();
    await page.locator('.phone-frame').screenshot({ path: 'artifacts/screenshots/schedule-list-view.png' });

    // Delete one task with confirmation
    page.once('dialog', d => d.accept());
    await page.getByRole('button', { name: /Tùy chọn nhiệm vụ: Nộp báo cáo thực hành tuần trước/ }).click();
    await page.getByRole('menuitem', { name: 'Xóa nhiệm vụ' }).click();
    await expect(page.getByText('Nộp báo cáo thực hành tuần trước')).toHaveCount(0);

    // F5 reload -> persists Danh sách view & tasks
    await page.reload();
    await expect(page.getByRole('tab', { name: 'Danh sách' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Nộp báo cáo thực hành tuần trước')).toHaveCount(0);
    await expect(page.getByText('Bài tập 03 – Thiết kế giao diện web')).toBeVisible();
  });

  test('Mobile responsive (360×800, 375×812, 390×844, 412×915): không tràn ngang và chụp screenshot mobile', async ({
    browser,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Tự chạy 4 viewport mobile trong 1 test');

    for (const [width, height] of [
      [360, 800],
      [375, 812],
      [390, 844],
      [412, 915],
    ] as const) {
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      await page.goto('/');
      await page.getByRole('button', { name: 'Để sau', exact: true }).click();
      await page.getByRole('link', { name: 'Lịch', exact: true }).click();
      await expect(page.getByTestId('calendar-month-title')).toBeVisible();
      const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(noOverflow, `Overflow at ${width}x${height}`).toBe(true);
      if (width === 390) {
        await page.screenshot({ path: 'artifacts/screenshots/schedule-mobile-390x844.png' });
      }
      await ctx.close();
    }
  });
});
