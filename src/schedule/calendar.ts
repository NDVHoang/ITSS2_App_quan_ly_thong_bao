import { epoch, ictTimestamp } from '../dates';
import type { Task } from '../model';

export type TaskDotStatus = 'overdue' | 'due_soon' | 'upcoming' | 'completed';

export interface CalendarCell {
  dateKey: string; // YYYY-MM-DD in Asia/Ho_Chi_Minh
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  inCurrentMonth: boolean;
}

export interface DayDotsSummary {
  dots: TaskDotStatus[];
  overflow: number;
  total: number;
  overdueCount: number;
  dueSoonCount: number;
  completedCount: number;
}

const DOT_PRIORITY: Record<TaskDotStatus, number> = {
  overdue: 0,
  due_soon: 1,
  upcoming: 2,
  completed: 3,
};

export function vnDateKey(ms: number): string {
  return Number.isFinite(ms) ? ictTimestamp(ms).slice(0, 10) : '';
}

export function taskDateKey(task: Pick<Task, 'thoi_gian'>): string | null {
  const ms = epoch(task.thoi_gian);
  if (!Number.isFinite(ms)) return null;
  return vnDateKey(ms);
}

export function formatDateKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseDateKey(key: string): { year: number; month: number; day: number } {
  const [y, m, d] = key.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = ((zeroBased % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

/**
 * Builds a Monday-first (T2..CN) calendar grid for the given Vietnam month (1..12).
 */
export function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const firstWeekdayMon = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const totalDays = daysInMonth(year, month);
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const prevTotal = daysInMonth(prev.year, prev.month);

  const cells: CalendarCell[] = [];

  for (let i = firstWeekdayMon - 1; i >= 0; i--) {
    const day = prevTotal - i;
    cells.push({
      dateKey: formatDateKey(prev.year, prev.month, day),
      year: prev.year,
      month: prev.month,
      day,
      inCurrentMonth: false,
    });
  }

  for (let day = 1; day <= totalDays; day++) {
    cells.push({
      dateKey: formatDateKey(year, month, day),
      year,
      month,
      day,
      inCurrentMonth: true,
    });
  }

  const remainder = cells.length % 7;
  const trailing = remainder === 0 ? 0 : 7 - remainder;
  for (let day = 1; day <= trailing; day++) {
    cells.push({
      dateKey: formatDateKey(next.year, next.month, day),
      year: next.year,
      month: next.month,
      day,
      inCurrentMonth: false,
    });
  }

  return cells;
}

export function formatVietnameseMonthTitle(year: number, month: number): string {
  return `Tháng ${month}, ${year}`;
}

export function formatVietnameseDayHeading(dateKey: string): string {
  const ms = epoch(`${dateKey}T12:00`);
  if (!Number.isFinite(ms)) return dateKey;
  const { month, day } = parseDateKey(dateKey);
  const weekday = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'long',
  }).format(ms);
  const capitalized = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${capitalized}, ${day} tháng ${month}`;
}

export function getTaskDotStatus(task: Task, nowMs: number): TaskDotStatus {
  if (task.completed) return 'completed';
  const dueMs = epoch(task.thoi_gian);
  if (!Number.isFinite(dueMs)) return 'upcoming';
  const diff = dueMs - nowMs;
  if (diff <= 0) return 'overdue';
  if (diff <= 86400000) return 'due_soon';
  return 'upcoming';
}

export function sortDayTasks(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) => Number(a.completed) - Number(b.completed) || epoch(a.thoi_gian) - epoch(b.thoi_gian),
  );
}

export function getDayDots(tasks: Task[], nowMs: number): DayDotsSummary {
  const active = tasks.filter(t => t.trang_thai !== 'da_huy');
  if (!active.length) {
    return { dots: [], overflow: 0, total: 0, overdueCount: 0, dueSoonCount: 0, completedCount: 0 };
  }
  const statuses = active
    .map(t => getTaskDotStatus(t, nowMs))
    .sort((a, b) => DOT_PRIORITY[a] - DOT_PRIORITY[b]);

  const overdueCount = statuses.filter(s => s === 'overdue').length;
  const dueSoonCount = statuses.filter(s => s === 'due_soon').length;
  const completedCount = statuses.filter(s => s === 'completed').length;

  if (statuses.length <= 3) {
    return { dots: statuses, overflow: 0, total: statuses.length, overdueCount, dueSoonCount, completedCount };
  }
  return {
    dots: statuses.slice(0, 2),
    overflow: statuses.length - 2,
    total: statuses.length,
    overdueCount,
    dueSoonCount,
    completedCount,
  };
}

export interface TaskListGroup {
  key: 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'no_deadline' | 'completed';
  label: string;
  tasks: Task[];
}

export function groupTasksForList(tasks: Task[], nowMs: number): TaskListGroup[] {
  const visible = tasks.filter(t => t.trang_thai !== 'da_huy');
  const todayKey = vnDateKey(nowMs);
  const tomorrowKey = vnDateKey(nowMs + 86400000);

  const buckets: Record<TaskListGroup['key'], Task[]> = {
    overdue: [],
    today: [],
    tomorrow: [],
    upcoming: [],
    no_deadline: [],
    completed: [],
  };

  for (const task of visible) {
    if (task.completed) {
      buckets.completed.push(task);
      continue;
    }
    const dueMs = epoch(task.thoi_gian);
    if (!Number.isFinite(dueMs)) {
      buckets.no_deadline.push(task);
      continue;
    }
    if (dueMs <= nowMs) {
      buckets.overdue.push(task);
      continue;
    }
    const key = vnDateKey(dueMs);
    if (key === todayKey) buckets.today.push(task);
    else if (key === tomorrowKey) buckets.tomorrow.push(task);
    else buckets.upcoming.push(task);
  }

  const byDue = (a: Task, b: Task) => (epoch(a.thoi_gian) || Infinity) - (epoch(b.thoi_gian) || Infinity);
  buckets.overdue.sort(byDue);
  buckets.today.sort(byDue);
  buckets.tomorrow.sort(byDue);
  buckets.upcoming.sort(byDue);
  buckets.completed.sort((a, b) => (epoch(b.thoi_gian) || 0) - (epoch(a.thoi_gian) || 0));

  const defs: [TaskListGroup['key'], string][] = [
    ['overdue', 'Quá hạn'],
    ['today', 'Hôm nay'],
    ['tomorrow', 'Ngày mai'],
    ['upcoming', 'Sắp tới'],
    ['no_deadline', 'Chưa có hạn nộp'],
    ['completed', 'Đã hoàn thành'],
  ];

  return defs
    .map(([key, label]) => ({ key, label, tasks: buckets[key] }))
    .filter(g => g.tasks.length > 0);
}
