import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createStore, STORAGE_KEY } from '../src/model';
import type { Store, Task } from '../src/model';
import { ictTimestamp } from '../src/dates';

const day = '2030-01-10';
const at = (time: string) => new Date(`${day}T${time}+07:00`);
const start = at('09:00');
const clock = (iso: string) => ictTimestamp(Date.parse(iso)).slice(11, 19);

function task(id: string, title: string, deadline: string, options: Partial<Task> = {}): Task {
  return {
    id, tieu_de: title, thoi_gian: at(deadline).toISOString(), mon_hoc: 'Công nghệ Web',
    thong_bao_goc_id: 'tin-' + id, requirements: 'Nộp bài trên hệ thống.',
    nhac_truoc_gio: 1, repeatReminder: true, completed: false, trang_thai: 'da_luu',
    deadlineVersion: 0, reminderDeliveries: [], ...options,
  };
}

function sample(): Store {
  // Deliberately unsorted. B precedes A so ties cannot pass by alphabetical sorting.
  const tasks = [
    task('task-late', 'Viết báo cáo', '14:00', {nhac_truoc_gio: 2, repeatReminder: false}),
    task('task-done', 'Đọc tài liệu', '10:15', {completed: true}),
    task('task-b', 'Kiểm thử biểu mẫu', '11:00'),
    task('task-past', 'Nộp đề cương', '08:30'),
    task('task-a', 'Thiết kế biểu mẫu', '11:00'),
  ];
  return {
    ...createStore(), onboarded: true, createdAt: start.getTime(), enabled: ['Gmail'], permissions: ['Gmail'], tasks,
    notices: tasks.map(t => ({
      id: t.thong_bao_goc_id, nguon: 'Gmail', nguoi_gui: 'Giảng viên', loai: 'lich', khan: false,
      tieu_de: t.tieu_de, noi_dung: t.requirements, da_doc: true, thoi_gian_nhan: at('07:00').toISOString(),
    })),
  };
}

test.beforeEach(async ({page}) => {
  await page.clock.install({time: start});
  await page.clock.pauseAt(start);
  await page.addInitScript(({key, state}) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
  }, {key: STORAGE_KEY, state: sample()});
  await page.goto('/?interview=1#/s02');
  await expect(page.getByText(/Đồng hồ mô phỏng/)).toContainText('09:00 10/01/2030');
});

const warp = (page: Page) => page.getByRole('button', {name:'Tua đến giờ nhắc', exact:true}).click();
const alerts = (page: Page) => page.getByRole('alert', {name:'Lời nhắc trước hạn'});
const rows = (page: Page) => page.locator('.task-main strong');
const openList = (page: Page) => page.locator('.tasks-disclosure summary').click();
const details = (page: Page, title: string) => page.getByRole('button', {name:'Xem chi tiết: ' + title}).click();
const back = (page: Page) => page.getByRole('button', {name:'Về danh sách'}).first().click();

// Capture the real persisted log at each checkpoint, including older deadline versions.
async function checkpoint(page: Page, label: string, time: string, counts: Record<string, number>) {
  const {state, now} = await page.evaluate(key => {
    const state: Store = JSON.parse(localStorage.getItem(key)!);
    return {state, now: Date.now() + state.clockOffset};
  }, STORAGE_KEY);
  const log = state.tasks.map(t => ({
    id: t.id, deadline: clock(t.thoi_gian), version: t.deadlineVersion,
    status: t.completed ? 'completed' : t.trang_thai === 'da_huy' ? 'cancelled' :
      Date.parse(t.thoi_gian) <= now ? 'overdue' : 'active',
    repeat: t.repeatReminder, count: t.reminderDeliveries!.length,
    planned: [t.nhac_truoc_gio * 60, ...(t.repeatReminder ? [15] : [])].map(minutes =>
      ictTimestamp(Date.parse(t.thoi_gian) - minutes * 60000).slice(11, 19)),
    deliveries: t.reminderDeliveries!.map(d => ({
      round: d.round, scheduled: clock(d.scheduledAt), fired: clock(d.firedAt), key: d.key,
    })),
  }));
  await test.info().attach(label, {
    body: JSON.stringify({demo: ictTimestamp(now), tasks: log}, null, 2), contentType:'application/json',
  });
  expect(now).toBe(at(time).getTime());
  expect(log.map(t => t.id).sort()).toEqual(['task-a','task-b','task-done','task-late','task-past']);
  for (const t of log) expect(t.deliveries, t.id).toHaveLength(counts[t.id] ?? 0);
  return Object.fromEntries(log.map(t => [t.id, t]));
}

const first = {'task-b':1, 'task-a':1};
const both = {'task-b':2, 'task-a':2};

test('T17 · Hai lượt đúng mốc, task tắt lặp chỉ phát một lần', async ({page}, info) => {
  await page.clock.fastForward(3599000);
  await checkpoint(page, 'Trước lượt một', '09:59:59', {});
  await page.clock.fastForward(1000);
  const initial = await checkpoint(page, 'Lượt một', '10:00', first);
  expect(initial['task-b'].planned).toEqual(['10:00:00', '10:45:00']);
  expect(initial['task-late'].planned).toEqual(['12:00:00']);
  await expect(alerts(page).locator('.reminder-row')).toHaveCount(2);
  await expect(alerts(page).locator('small')).toHaveText([/Nhắc trước 1 giờ · Lượt 1\/2/, /Nhắc trước 1 giờ · Lượt 1\/2/]);
  await warp(page);
  const log = await checkpoint(page, 'Lượt hai', '10:45', both);
  for (const id of Object.keys(both)) {
    expect(log[id].deliveries).toMatchObject([
      {round:1, scheduled:'10:00:00', fired:'10:00:00'},
      {round:2, scheduled:'10:45:00', fired:'10:45:00'},
    ]);
  }
  await expect(alerts(page).locator('small')).toHaveText([/Nhắc trước 15 phút · Lượt 2\/2/, /Nhắc trước 15 phút · Lượt 2\/2/]);
  await alerts(page).screenshot({path:info.outputPath('round-two.png')});
  await warp(page);
  const late = await checkpoint(page, 'Hạn muộn', '12:00', {...both, 'task-late':1});
  expect(late['task-late'].deliveries).toMatchObject([{round:1, scheduled:'12:00:00', fired:'12:00:00'}]);
  await expect(alerts(page).locator('.reminder-row')).toHaveCount(1);
  await expect(alerts(page)).toContainText('Nhắc trước 2 giờ · Lượt 1/1');
  await page.clock.fastForward(2 * 3600000);
  await checkpoint(page, 'Đã đến hạn', '14:00', {...both, 'task-late':1});
  await expect(alerts(page)).toHaveCount(0);
});

test('T18 · Đổi hạn và tắt lặp giữa hai lượt, F5 giữ đúng phiên', async ({page}) => {
  await warp(page);
  const before = await checkpoint(page, 'Trước khi đổi hạn', '10:00', first);
  await openList(page);
  await details(page, 'Kiểm thử biểu mẫu');
  await page.getByRole('button', {name:'Chỉnh sửa'}).click();
  await page.getByLabel('Hạn nộp').fill(day + 'T13:00');
  await page.getByRole('button', {name:'Lưu thay đổi'}).click();
  await expect(page.locator('.detail-dates')).toContainText('12:00 10/01/2030');
  await back(page);
  await openList(page);
  await expect(rows(page)).toHaveText(['Nộp đề cương','Thiết kế biểu mẫu','Kiểm thử biểu mẫu','Viết báo cáo','Đọc tài liệu']);
  await details(page, 'Thiết kế biểu mẫu');
  await page.getByRole('button', {name:'Chỉnh sửa'}).click();
  await page.getByLabel('Nhắc lặp', {exact:true}).uncheck();
  await page.getByRole('button', {name:'Lưu thay đổi'}).click();
  await back(page);
  await page.reload();
  await page.clock.fastForward(45 * 60000);
  const after = await checkpoint(page, 'Mốc cũ sau F5', '10:45', first);
  expect(after['task-b']).toMatchObject({version:1, deadline:'13:00:00', deliveries:before['task-b'].deliveries});
  expect(after['task-a'].repeat).toBe(false);
  await expect(alerts(page)).not.toContainText('Kiểm thử biểu mẫu');
  await warp(page);
  await checkpoint(page, 'Phiên mới lượt một', '12:00', {'task-a':1, 'task-b':2, 'task-late':1});
  await warp(page);
  await page.reload();
  const log = await checkpoint(page, 'Phiên mới lượt hai', '12:45', {'task-a':1, 'task-b':3, 'task-late':1});
  const key = at('13:00').getTime() + '/1';
  expect(log['task-b'].deliveries).toEqual([
    ...before['task-b'].deliveries,
    {key, round:1, scheduled:'12:00:00', fired:'12:00:00'},
    {key, round:2, scheduled:'12:45:00', fired:'12:45:00'},
  ]);
});

test('T19 · Hoàn thành và hủy riêng giữa hai lượt, tải lại không phát thêm', async ({page}) => {
  await warp(page);
  await checkpoint(page, 'Trước khi dừng', '10:00', first);
  await page.clock.fastForward(10 * 60000);
  await openList(page);
  await page.getByRole('button', {name:'Hoàn thành nhanh: Kiểm thử biểu mẫu'}).click();
  await details(page, 'Thiết kế biểu mẫu');
  await page.getByRole('button', {name:'Hủy nhiệm vụ'}).click();
  await expect(page.locator('.status-pill')).toHaveText('Đã hủy');
  await back(page);
  await checkpoint(page, 'Sau khi dừng', '10:10', first);
  await page.reload();
  await page.clock.fastForward(35 * 60000);
  const log = await checkpoint(page, 'Qua mốc hai sau F5', '10:45', first);
  expect(log['task-b'].status).toBe('completed');
  expect(log['task-a'].status).toBe('cancelled');
  await expect(alerts(page)).toHaveCount(0);
  await openList(page);
  await page.getByRole('button', {name:'Cần làm', exact:true}).click();
  await expect(rows(page)).toHaveText(['Nộp đề cương', 'Viết báo cáo']);
  await page.getByRole('button', {name:'Hoàn thành', exact:true}).click();
  await expect(rows(page)).toHaveText(['Đọc tài liệu', 'Kiểm thử biểu mẫu']);
  await warp(page);
  await checkpoint(page, 'Mốc tiếp theo', '12:00', {...first, 'task-late':1});
});

test('T20 · Thứ tự theo hạn, cùng hạn, quá hạn và mốc đến trong lúc tải lại', async ({page}, info) => {
  const order = ['Nộp đề cương','Kiểm thử biểu mẫu','Thiết kế biểu mẫu','Viết báo cáo','Đọc tài liệu'];
  await openList(page);
  await expect(rows(page)).toHaveText(order);
  await expect(page.locator('.task-due.overdue')).toContainText('Quá hạn');
  await expect(page.locator('.task-row.completed')).toContainText('Đọc tài liệu');
  await page.locator('.task-list').screenshot({path:info.outputPath('order.png')});
  await page.clock.fastForward(3599000);
  const before = await checkpoint(page, 'Trước F5', '09:59:59', {});
  expect(before['task-done'].status).toBe('completed');
  expect(before['task-past'].status).toBe('overdue');
  // Advance the wall clock without running the prior document's interval.
  await page.clock.setSystemTime(at('10:00:05'));
  await page.reload();
  await expect(alerts(page).locator('.reminder-row')).toHaveCount(2);
  const log = await checkpoint(page, 'Sau F5', '10:00:05', first);
  for (const id of Object.keys(first)) {
    expect(log[id].deliveries).toMatchObject([{round:1, scheduled:'10:00:00', fired:'10:00:05'}]);
  }
  await page.reload();
  await page.clock.fastForward(1000);
  const reloaded = await checkpoint(page, 'F5 lần hai', '10:00:06', first);
  expect(reloaded).toEqual(log);
  await openList(page);
  await expect(rows(page)).toHaveText(order);
  await warp(page);
  await checkpoint(page, 'Lượt hai sau tải lại', '10:45', both);
  // Leave the page until the late task has expired, skipping its 12:00 reminder.
  const offset = await page.evaluate(key => (JSON.parse(localStorage.getItem(key)!) as Store).clockOffset, STORAGE_KEY);
  await page.clock.setSystemTime(at('14:01').getTime() - offset);
  await page.reload();
  const expired = await checkpoint(page, 'Sau hạn cuối', '14:01', both);
  expect(expired['task-late'].status).toBe('overdue');
  await expect(alerts(page)).toHaveCount(0);
});
