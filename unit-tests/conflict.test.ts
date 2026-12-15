import { describe, expect, it } from 'vitest';
import { detectDeadlineConflict, extractTaskIdentifiers, isSameAssignment } from '../src/conflict';
import { conflictFixture, createStore, receive, resolveConflict, startDemo } from '../src/model';
import type { Notice, Task } from '../src/model';

const BASE = Date.parse('2026-12-10T10:00:00+07:00');

describe('conflict detection & resolution (Task 6)', () => {
  it('NEVER flags Lab 1 vs Lab 2, Bài tập 01 vs 02, BT1 vs BT2, or Chương 3 vs Chương 4 as conflicts', () => {
    expect(extractTaskIdentifiers('Lab 1 - Thiết kế web')).toEqual([{ kind: 'lab', num: 1 }]);
    expect(extractTaskIdentifiers('Lab 2 - Thiết kế web')).toEqual([{ kind: 'lab', num: 2 }]);

    expect(isSameAssignment(
      { tieu_de: 'Lab 1 - Thiết kế giao diện', mon_hoc: 'Công nghệ Web' },
      { tieu_de: 'Lab 2 - Thiết kế giao diện', mon_hoc: 'Công nghệ Web' },
    )).toBe(false);

    expect(isSameAssignment(
      { tieu_de: 'Bài tập 01: SQL cơ bản', mon_hoc: 'Cơ sở dữ liệu' },
      { tieu_de: 'Bài tập 02: SQL cơ bản', mon_hoc: 'Cơ sở dữ liệu' },
    )).toBe(false);

    expect(isSameAssignment(
      { tieu_de: 'BT1 Mạng máy tính', mon_hoc: 'Mạng máy tính' },
      { tieu_de: 'BT2 Mạng máy tính', mon_hoc: 'Mạng máy tính' },
    )).toBe(false);

    expect(isSameAssignment(
      { tieu_de: 'Chương 3 - Quản lý tiến trình', mon_hoc: 'Hệ điều hành' },
      { tieu_de: 'Chương 4 - Quản lý tiến trình', mon_hoc: 'Hệ điều hành' },
    )).toBe(false);
  });

  it('detects conflict (> 1h diff) for the same assignment across sources and NEVER auto-overwrites', () => {
    const store = startDemo({ ...createStore(), createdAt: BASE }, 'demo', ['Teams', 'Gmail', 'Zalo', 'eHust']);
    const originalSuggestion = store.suggestions.find(s => s.thong_bao_goc_id === 'web-assignment')!;
    const savedTask: Task = {
      ...originalSuggestion,
      id: 'task-web-assignment',
      trang_thai: 'da_luu',
      completed: false,
      notifiedFor: `${originalSuggestion.thoi_gian}/1`,
    };
    const stateWithTask = {
      ...store,
      suggestions: store.suggestions.filter(s => s.id !== originalSuggestion.id),
      tasks: [savedTask],
    };

    const incoming = conflictFixture(BASE + 3600000);
    const next = receive(stateWithTask, [incoming]);

    // Must NOT overwrite existing task deadline automatically
    expect(next.tasks[0].thoi_gian).toBe(savedTask.thoi_gian);
    // Must create a pending conflict
    expect(next.pendingConflicts).toHaveLength(1);
    expect(next.pendingConflicts[0].taskId).toBe(savedTask.id);
    expect(next.pendingConflicts[0].oldSource).toBe('Teams');
    expect(next.pendingConflicts[0].newSource).toBe('Zalo');
    expect(next.pendingConflicts[0].status).toBe('pending');
  });

  it('ignores deadline difference <= 1 hour', () => {
    const store = startDemo({ ...createStore(), createdAt: BASE }, 'demo', ['Teams', 'Zalo']);
    const existing = store.suggestions[0];
    const thirtyMinLater = new Date(Date.parse(existing.thoi_gian) + 30 * 60000).toISOString();
    const minorNotice: Notice = {
      id: 'minor-diff',
      nguon: 'Zalo',
      nguoi_gui: 'Lớp trưởng',
      tieu_de: 'Bài tập 03 · Thiết kế giao diện web',
      noi_dung: 'Nhắc lại hạn nộp Bài tập 03.',
      thoi_gian_nhan: new Date(BASE + 1000).toISOString(),
      da_doc: false,
      loai: 'lich',
      khan: false,
      assignment: {
        tieu_de: existing.tieu_de,
        mon_hoc: existing.mon_hoc,
        requirements: 'Nhắc lại',
        thoi_gian: thirtyMinLater,
      },
    };
    expect(detectDeadlineConflict(store, minorNotice, BASE + 1000).hasConflict).toBe(false);
  });

  it('resolves conflicts cleanly for kept_old, used_new, and custom modes with history & reminder reset', () => {
    const store = startDemo({ ...createStore(), createdAt: BASE }, 'demo', ['Teams', 'Gmail', 'Zalo', 'eHust']);
    const s0 = store.suggestions.find(s => s.thong_bao_goc_id === 'web-assignment')!;
    const task: Task = { ...s0, id: 'task-web-assignment', trang_thai: 'da_luu', completed: false, notifiedFor: 'old-key' };
    const withConflict = receive({ ...store, suggestions: [], tasks: [task] }, [conflictFixture(BASE + 5000)]);
    const conflict = withConflict.pendingConflicts[0];

    // 1. kept_old
    const kept = resolveConflict(withConflict, conflict.id, { mode: 'kept_old' }, BASE + 6000);
    expect(kept.pendingConflicts).toHaveLength(0);
    expect(kept.tasks[0].thoi_gian).toBe(task.thoi_gian);
    expect(kept.conflictHistory[0].status).toBe('kept_old');

    // 2. used_new
    const updated = resolveConflict(withConflict, conflict.id, { mode: 'used_new' }, BASE + 6000);
    expect(updated.pendingConflicts).toHaveLength(0);
    expect(updated.tasks[0].thoi_gian).toBe(conflict.newDeadline);
    expect(updated.tasks[0].notifiedFor).toBeUndefined();
    expect(updated.tasks[0].thay_doi).toHaveLength(1);
    expect(updated.conflictHistory[0].status).toBe('used_new');

    // 3. custom
    const customDeadline = '2026-12-20T22:00:00+07:00';
    const custom = resolveConflict(withConflict, conflict.id, { mode: 'custom', customDeadline }, BASE + 6000);
    expect(custom.pendingConflicts).toHaveLength(0);
    expect(custom.tasks[0].thoi_gian).toBe(customDeadline);
    expect(custom.tasks[0].notifiedFor).toBeUndefined();
    expect(custom.conflictHistory[0].status).toBe('custom');
    expect(custom.conflictHistory[0].chosenDeadline).toBe(customDeadline);
  });
});
