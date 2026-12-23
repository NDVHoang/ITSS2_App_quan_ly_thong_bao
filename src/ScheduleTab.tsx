import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleCheck,
  Clock3,
  Eye,
  ListTodo,
  MessageSquare,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import { formatCountdown } from './dates';
import { epoch, formatDate, timeOnly, type Notice, type Store, type Task } from './model';
import { SourceIcon } from './SourceIcon';
import {
  buildMonthGrid,
  daysInMonth,
  formatDateKey,
  formatVietnameseDayHeading,
  formatVietnameseMonthTitle,
  getDayDots,
  getTaskDotStatus,
  groupTasksForList,
  parseDateKey,
  shiftMonth,
  sortDayTasks,
  taskDateKey,
  vnDateKey,
  type TaskDotStatus,
} from './schedule/calendar';

export type ScheduleViewMode = 'month' | 'list';

const VIEW_STORAGE_KEY = 'nhip-hoc-schedule-view-v1';
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

function readSavedView(): ScheduleViewMode {
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY) === 'list' ? 'list' : 'month';
  } catch {
    return 'month';
  }
}

function saveView(mode: ScheduleViewMode) {
  try {
    localStorage.setItem(VIEW_STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}

function reminderLabel(hours: Task['nhac_truoc_gio']): string {
  if (hours === 0.5) return 'Nhắc trước 30 phút';
  if (hours === 24) return 'Nhắc trước 1 ngày';
  return `Nhắc trước ${hours} giờ`;
}

function statusPillLabel(status: TaskDotStatus): { text: string; cls: string } {
  switch (status) {
    case 'overdue':
      return { text: 'Quá hạn', cls: 'overdue' };
    case 'due_soon':
      return { text: 'Sắp đến hạn', cls: 'due-soon' };
    case 'completed':
      return { text: 'Đã hoàn thành', cls: 'completed' };
    case 'upcoming':
      return { text: 'Chưa hoàn thành', cls: 'upcoming' };
  }
}

function MiniSourceIcon({ nguon }: { nguon: Notice['nguon'] }) {
  return <SourceIcon nguon={nguon} className="schedule-src-icon" />;
}

interface ScheduleTaskCardProps {
  task: Task;
  notice?: Notice;
  nowMs: number;
  showFullDate?: boolean;
  onComplete: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenNotice: (noticeId: string) => void;
}

function ScheduleTaskCard({
  task,
  notice,
  nowMs,
  showFullDate = false,
  onComplete,
  onOpenDetail,
  onEdit,
  onDelete,
  onOpenNotice,
}: ScheduleTaskCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const dotStatus = getTaskDotStatus(task, nowMs);
  const badge = statusPillLabel(dotStatus);
  const hasDue = Number.isFinite(epoch(task.thoi_gian));
  const countdown = !task.completed && hasDue ? formatCountdown(task.thoi_gian, nowMs) : null;

  return (
    <article className={`schedule-task-card ${task.completed ? 'is-completed' : ''} status-${badge.cls}`}>
      <button
        type="button"
        className="schedule-check-btn"
        aria-label={`${task.completed ? 'Hoàn tác hoàn thành' : 'Đánh dấu hoàn thành'}: ${task.tieu_de}`}
        aria-pressed={task.completed}
        onClick={() => onComplete(task.id)}
      >
        {task.completed ? <CircleCheck size={22} /> : <Circle size={22} />}
      </button>

      <button type="button" className="schedule-task-body" onClick={() => onOpenDetail(task.id)}>
        <div className="schedule-task-top">
          <strong className="schedule-task-title">{task.tieu_de}</strong>
          <span className={`schedule-status-chip ${badge.cls}`}>{badge.text}</span>
        </div>
        {task.mon_hoc && <span className="schedule-task-course">{task.mon_hoc}</span>}
        <div className="schedule-task-meta">
          <span className={`schedule-time ${dotStatus === 'overdue' ? 'overdue' : ''}`}>
            <Clock3 size={12} aria-hidden="true" />
            {hasDue ? (showFullDate ? formatDate(task.thoi_gian) : timeOnly(task.thoi_gian)) : 'Chưa có hạn'}
          </span>
          {notice && (
            <span className="schedule-source-pill">
              <MiniSourceIcon nguon={notice.nguon} />
              {notice.nguon}
            </span>
          )}
          {countdown && !countdown.overdue && (
            <span className="schedule-countdown">{countdown.text}</span>
          )}
        </div>
        <span className="schedule-task-reminder">
          <Bell size={11} aria-hidden="true" />
          {task.completed ? 'Đã hoàn thành · đã ngừng nhắc' : reminderLabel(task.nhac_truoc_gio)}
        </span>
      </button>

      <div className="schedule-menu-wrap" ref={menuRef}>
        <button
          type="button"
          className="icon-button schedule-menu-btn"
          aria-label={`Tùy chọn nhiệm vụ: ${task.tieu_de}`}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen(v => !v)}
        >
          <MoreVertical size={17} />
        </button>
        {menuOpen && (
          <div className="schedule-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenDetail(task.id);
              }}
            >
              <Eye size={14} /> Xem chi tiết
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onEdit(task.id);
              }}
            >
              <Pencil size={14} /> Sửa hạn &amp; nhắc nhở
            </button>
            {notice && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenNotice(notice.id);
                }}
              >
                <MessageSquare size={14} /> Xem thông báo gốc
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="destructive"
              onClick={() => {
                setMenuOpen(false);
                onDelete(task.id);
              }}
            >
              <Trash2 size={14} /> Xóa nhiệm vụ
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

interface ScheduleTabProps {
  data: Store;
  initialMode?: ScheduleViewMode;
  onModeChange?: (mode: ScheduleViewMode) => void;
  onComplete: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenNotice: (noticeId: string) => void;
}

export function ScheduleTab({
  data,
  initialMode,
  onModeChange,
  onComplete,
  onOpenDetail,
  onEdit,
  onDelete,
  onOpenNotice,
}: ScheduleTabProps) {
  const nowMs = Date.now() + data.clockOffset;
  const todayKey = vnDateKey(nowMs);
  const todayParts = parseDateKey(todayKey);

  const [mode, setMode] = useState<ScheduleViewMode>(() => initialMode ?? readSavedView());
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>({
    year: todayParts.year,
    month: todayParts.month,
  });
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [listFilter, setListFilter] = useState<'all' | 'active' | 'done'>('all');

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
      saveView(initialMode);
    }
  }, [initialMode]);

  const switchMode = (next: ScheduleViewMode) => {
    setMode(next);
    saveView(next);
    onModeChange?.(next);
  };

  // Only confirmed & saved (non-cancelled) tasks appear on the calendar
  const savedTasks = useMemo(
    () => data.tasks.filter(t => t.trang_thai !== 'da_huy'),
    [data.tasks],
  );

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of savedTasks) {
      const key = taskDateKey(task);
      if (!key) continue;
      const list = map.get(key) || [];
      list.push(task);
      map.set(key, list);
    }
    return map;
  }, [savedTasks]);

  const grid = useMemo(
    () => buildMonthGrid(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month],
  );

  const selectedDayTasks = useMemo(
    () => sortDayTasks(tasksByDate.get(selectedDate) || []),
    [tasksByDate, selectedDate],
  );

  const selectedIncompleteCount = selectedDayTasks.filter(t => !t.completed).length;

  const listGroups = useMemo(() => {
    const filtered = savedTasks.filter(t =>
      listFilter === 'all' ? true : listFilter === 'done' ? t.completed : !t.completed,
    );
    return groupTasksForList(filtered, nowMs);
  }, [savedTasks, listFilter, nowMs]);

  const noticeById = useMemo(() => {
    const map = new Map<string, Notice>();
    for (const n of data.notices) map.set(n.id, n);
    return map;
  }, [data.notices]);

  const goMonth = (delta: number) => {
    const next = shiftMonth(viewMonth.year, viewMonth.month, delta);
    setViewMonth(next);
    // Keep selection sensible: if switching to today's month, select today; otherwise clamp day cleanly
    if (next.year === todayParts.year && next.month === todayParts.month) {
      setSelectedDate(todayKey);
    } else {
      const curDay = parseDateKey(selectedDate).day;
      const clampedDay = Math.min(curDay, daysInMonth(next.year, next.month));
      setSelectedDate(formatDateKey(next.year, next.month, clampedDay));
    }
  };

  const goToday = () => {
    setViewMonth({ year: todayParts.year, month: todayParts.month });
    setSelectedDate(todayKey);
  };

  const activeCount = savedTasks.filter(t => !t.completed).length;

  return (
    <section className="schedule-screen" aria-label="Lịch nhiệm vụ">
      <div className="schedule-header">
        <div className="section-title">
          <div>
            <CalendarDays size={19} />
            <h2>Lịch</h2>
            <span className="count">{activeCount}</span>
          </div>
        </div>

        <div className="schedule-segmented" role="tablist" aria-label="Chế độ xem lịch">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'month'}
            className={mode === 'month' ? 'selected' : ''}
            onClick={() => switchMode('month')}
          >
            <CalendarDays size={14} aria-hidden="true" />
            Lịch tháng
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'list'}
            className={mode === 'list' ? 'selected' : ''}
            onClick={() => switchMode('list')}
          >
            <ListTodo size={14} aria-hidden="true" />
            Danh sách
          </button>
        </div>
      </div>

      {mode === 'month' ? (
        <div className="schedule-month-view">
          <div className="calendar-toolbar">
            <button
              type="button"
              className="icon-button calendar-nav-btn"
              aria-label="Tháng trước"
              onClick={() => goMonth(-1)}
            >
              <ChevronLeft size={19} />
            </button>
            <strong className="calendar-month-title" data-testid="calendar-month-title">
              {formatVietnameseMonthTitle(viewMonth.year, viewMonth.month)}
            </strong>
            <div className="calendar-toolbar-right">
              <button
                type="button"
                className="calendar-today-btn"
                onClick={goToday}
              >
                Hôm nay
              </button>
              <button
                type="button"
                className="icon-button calendar-nav-btn"
                aria-label="Tháng sau"
                onClick={() => goMonth(1)}
              >
                <ChevronRight size={19} />
              </button>
            </div>
          </div>

          <div className="calendar-weekdays" aria-hidden="true">
            {WEEKDAYS.map(day => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className="calendar-grid" role="grid" aria-label={formatVietnameseMonthTitle(viewMonth.year, viewMonth.month)}>
            {grid.map(cell => {
              const dayTasks = tasksByDate.get(cell.dateKey) || [];
              const summary = getDayDots(dayTasks, nowMs);
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDate;
              const statusDesc = summary.total
                ? `${summary.total} nhiệm vụ${summary.overdueCount ? `, ${summary.overdueCount} quá hạn` : ''}${summary.dueSoonCount ? `, ${summary.dueSoonCount} sắp đến hạn` : ''}${summary.completedCount ? `, ${summary.completedCount} hoàn thành` : ''}`
                : 'không có nhiệm vụ';
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  data-date={cell.dateKey}
                  aria-pressed={isSelected}
                  aria-label={`${cell.day} tháng ${cell.month}, ${cell.year}${isToday ? ' (Hôm nay)' : ''} · ${statusDesc}`}
                  className={`calendar-day ${cell.inCurrentMonth ? '' : 'outside'} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => {
                    setSelectedDate(cell.dateKey);
                    if (!cell.inCurrentMonth) {
                      setViewMonth({ year: cell.year, month: cell.month });
                    }
                  }}
                >
                  <span className="calendar-day-num">{cell.day}</span>
                  <span className="calendar-dots" aria-hidden="true">
                    {summary.dots.map((status, idx) => (
                      <i key={`${status}-${idx}`} className={`cal-dot dot-${status}`} />
                    ))}
                    {summary.overflow > 0 && (
                      <em className="cal-dot-more">+{summary.overflow}</em>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="calendar-legend" aria-label="Chú thích màu trạng thái">
            <span><i className="cal-dot dot-overdue" /> Quá hạn</span>
            <span><i className="cal-dot dot-due_soon" /> ≤ 24 giờ</span>
            <span><i className="cal-dot dot-upcoming" /> &gt; 24 giờ</span>
            <span><i className="cal-dot dot-completed" /> Hoàn thành</span>
          </div>

          <section className="day-tasks-section" aria-label="Nhiệm vụ trong ngày đã chọn">
            <header className="day-tasks-header">
              <div>
                <h3 data-testid="selected-day-heading">{formatVietnameseDayHeading(selectedDate)}</h3>
                <small data-testid="selected-day-summary">
                  {selectedDayTasks.length} nhiệm vụ
                  {selectedDayTasks.length > 0 && ` • ${selectedIncompleteCount} chưa hoàn thành`}
                </small>
              </div>
            </header>

            {selectedDayTasks.length === 0 ? (
              <div className="schedule-empty">
                <p>Bạn không có nhiệm vụ nào trong ngày này.</p>
              </div>
            ) : (
              <div className="schedule-task-list">
                {selectedDayTasks.map(task => (
                  <ScheduleTaskCard
                    key={task.id}
                    task={task}
                    notice={noticeById.get(task.thong_bao_goc_id)}
                    nowMs={nowMs}
                    onComplete={onComplete}
                    onOpenDetail={onOpenDetail}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onOpenNotice={onOpenNotice}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="schedule-list-view">
          <div className="tabs schedule-list-filter" aria-label="Lọc danh sách nhiệm vụ">
            {(
              [
                ['all', 'Tất cả'],
                ['active', 'Cần làm'],
                ['done', 'Hoàn thành'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={listFilter === key ? 'selected' : ''}
                aria-pressed={listFilter === key}
                onClick={() => setListFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {listGroups.length === 0 ? (
            <div className="schedule-empty">
              <p>
                {savedTasks.length
                  ? 'Không có nhiệm vụ nào trong bộ lọc này.'
                  : 'Chưa có nhiệm vụ nào được lưu. Hãy xác nhận đề xuất ở Trang chủ.'}
              </p>
            </div>
          ) : (
            <div className="schedule-groups">
              {listGroups.map(group =>
                group.key === 'completed' ? (
                  <details key={group.key} className="schedule-completed-group" open={listFilter === 'done'}>
                    <summary>
                      <span>{group.label}</span>
                      <span className="count">{group.tasks.length}</span>
                    </summary>
                    <div className="schedule-task-list">
                      {group.tasks.map(task => (
                        <ScheduleTaskCard
                          key={task.id}
                          task={task}
                          notice={noticeById.get(task.thong_bao_goc_id)}
                          nowMs={nowMs}
                          showFullDate
                          onComplete={onComplete}
                          onOpenDetail={onOpenDetail}
                          onEdit={onEdit}
                          onDelete={onDelete}
                          onOpenNotice={onOpenNotice}
                        />
                      ))}
                    </div>
                  </details>
                ) : (
                  <section key={group.key} className={`schedule-group group-${group.key}`}>
                    <header className="schedule-group-header">
                      <h3>{group.label}</h3>
                      <span className="count">{group.tasks.length}</span>
                    </header>
                    <div className="schedule-task-list">
                      {group.tasks.map(task => (
                        <ScheduleTaskCard
                          key={task.id}
                          task={task}
                          notice={noticeById.get(task.thong_bao_goc_id)}
                          nowMs={nowMs}
                          showFullDate
                          onComplete={onComplete}
                          onOpenDetail={onOpenDetail}
                          onEdit={onEdit}
                          onDelete={onDelete}
                          onOpenNotice={onOpenNotice}
                        />
                      ))}
                    </div>
                  </section>
                ),
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
