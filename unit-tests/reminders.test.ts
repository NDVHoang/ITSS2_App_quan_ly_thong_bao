import { describe, expect, it } from 'vitest';
import {
  createStore,
  currentReminderStage,
  fireReminders,
  formatCountdown,
  nextReminderTrigger,
  reminderTime,
  secondReminderTime,
} from '../src/model';
import type { Task } from '../src/model';

const NOW = Date.parse('2026-12-15T10:00:00+07:00');

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    tieu_de: 'Nộp bài tập Web',
    mon_hoc: 'Công nghệ Web',
    requirements: 'Nộp trên Teams',
    thoi_gian: '2026-12-15T13:00:00+07:00', // +3h from NOW
    nhac_truoc_gio: 2,
    trang_thai: 'da_luu',
    thong_bao_goc_id: 'notice-1',
    completed: false,
    repeatReminder: true,
    reminderStage: 0,
    ...overrides,
  };
}

describe('Task 7 — countdown & max-2 repeat reminders', () => {
  it('formats relative countdown and overdue status accurately', () => {
    expect(formatCountdown('2026-12-15T10:25:00+07:00', NOW)).toEqual({ text: 'còn 25 phút', overdue: false });
    expect(formatCountdown('2026-12-15T13:00:00+07:00', NOW)).toEqual({ text: 'còn 3 giờ', overdue: false });
    expect(formatCountdown('2026-12-16T12:00:00+07:00', NOW)).toEqual({ text: 'còn 1 ngày 2 giờ', overdue: false });
    expect(formatCountdown('2026-12-15T09:59:00+07:00', NOW)).toEqual({ text: 'Quá hạn', overdue: true });
  });

  it('fires stage 1 at selected lead time, stage 2 at 15 min before due, and NEVER exceeds 2 reminders', () => {
    const task = makeTask({ nhac_truoc_gio: 2, repeatReminder: true });
    const base = { ...createStore(), tasks: [task] };

    // Before stage 1
    const t1 = reminderTime(task); // 11:00
    const t2 = secondReminderTime(task); // 12:45
    expect(fireReminders(base, t1 - 1000)).toBe(base);
    expect(nextReminderTrigger(task, NOW)).toEqual({ stage: 1, at: t1 });

    // Stage 1 fires at 11:00
    const after1 = fireReminders(base, t1);
    expect(currentReminderStage(after1.tasks[0])).toBe(1);
    expect(fireReminders(after1, t1 + 60000)).toBe(after1);
    expect(nextReminderTrigger(after1.tasks[0], t1)).toEqual({ stage: 2, at: t2 });

    // Stage 2 fires at 12:45 (15m before deadline)
    const after2 = fireReminders(after1, t2);
    expect(currentReminderStage(after2.tasks[0])).toBe(2);
    // No 3rd reminder ever fires
    expect(fireReminders(after2, t2 + 60000)).toBe(after2);
    expect(nextReminderTrigger(after2.tasks[0], t2)).toBeNull();
  });

  it('does NOT fire stage 2 when repeatReminder is false', () => {
    const task = makeTask({ nhac_truoc_gio: 2, repeatReminder: false });
    const base = { ...createStore(), tasks: [task] };
    const after1 = fireReminders(base, reminderTime(task));
    expect(currentReminderStage(after1.tasks[0])).toBe(1);
    expect(nextReminderTrigger(after1.tasks[0], reminderTime(task))).toBeNull();
    expect(fireReminders(after1, secondReminderTime(task))).toBe(after1);
  });

  it('stops all reminders when task is completed, cancelled, or overdue', () => {
    const completed = makeTask({ completed: true });
    const cancelled = makeTask({ trang_thai: 'da_huy' });
    const overdue = makeTask({ thoi_gian: '2026-12-15T09:00:00+07:00' });
    const store = { ...createStore(), tasks: [completed, cancelled, overdue] };

    expect(fireReminders(store, NOW)).toBe(store);
    expect(nextReminderTrigger(completed, NOW)).toBeNull();
    expect(nextReminderTrigger(cancelled, NOW)).toBeNull();
    expect(nextReminderTrigger(overdue, NOW)).toBeNull();
  });
});
