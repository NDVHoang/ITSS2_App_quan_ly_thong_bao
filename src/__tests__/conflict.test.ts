import { describe, expect, it } from 'vitest';
import { detectDeadlineConflict, extractTaskIdentifiers, isSameAssignment } from '../conflict';
import { conflictFixture, createStore, receive, resolveConflict, startDemo } from '../model';
import type { Notice, Task } from '../model';

const BASE = Date.parse('2026-12-10T10:00:00+07:00');

describe('conflict detection & resolution', () => {
  it('NEVER flags Lab 1 vs Lab 2, Bài tập 01 vs 02, BT1 vs BT2, or Chương 3 vs 4', () => {
    expect(extractTaskIdentifiers('Lab 1 - Web')).toEqual([{ kind: 'lab', num: 1 }]);
    expect(extractTaskIdentifiers('Lab 2 - Web')).toEqual([{ kind: 'lab', num: 2 }]);
    expect(isSameAssignment({ tieu_de: 'Lab 1 - Thiết kế web', mon_hoc: 'Công nghệ Web' }, { tieu_de: 'Lab 2 - Thiết kế web', mon_hoc: 'Công nghệ Web' })).toBe(false);
    expect(isSameAssignment({ tieu_de: 'Bài tập 01 SQL', mon_hoc: 'CSDL' }, { tieu_de: 'Bài tập 02 SQL', mon_hoc: 'CSDL' })).toBe(false);
    expect(isSameAssignment({ tieu_de: 'BT1 Mạng', mon_hoc: 'Mạng' }, { tieu_de: 'BT2 Mạng', mon_hoc: 'Mạng' })).toBe(false);
    expect(isSameAssignment({ tieu_de: 'Chương 3 HĐH', mon_hoc: 'HĐH' }, { tieu_de: 'Chương 4 HĐH', mon_hoc: 'HĐH' })).toBe(false);
  });

  it('detects > 1h deadline conflict across sources and NEVER auto-overwrites task deadline', () => {
    const store = startDemo({ ...createStore(), createdAt: BASE }, 'demo', ['Teams', 'Gmail', 'Zalo', 'eHust']);
    const s0 = store.suggestions.find(s => s.thong_bao_goc_id === 'web-assignment')!;
    const task: Task = { ...s0, id: 'task-web-assignment', trang_thai: 'da_luu', completed: false, notifiedFor: `${s0.thoi_gian}/1/0`, reminderStage: 1 };
    const next = receive({ ...store, suggestions: [], tasks: [task] }, [conflictFixture(BASE + 3600000)]);

    expect(next.tasks[0].thoi_gian).toBe(task.thoi_gian);
    expect(next.pendingConflicts).toHaveLength(1);
    expect(next.pendingConflicts[0].oldSource).toBe('Teams');
    expect(next.pendingConflicts[0].newSource).toBe('Zalo');
  });

  it('ignores <= 1h deadline difference', () => {
    const store = startDemo({ ...createStore(), createdAt: BASE }, 'demo', ['Teams', 'Zalo']);
    const existing = store.suggestions[0];
    const notice: Notice = {
      id: 'minor-diff',
      nguon: 'Zalo',
      nguoi_gui: 'Lớp trưởng',
      tieu_de: 'Bài tập 03 · Thiết kế giao diện web',
      noi_dung: 'Nhắc hạn nộp Bài tập 03.',
      thoi_gian_nhan: new Date(BASE + 1000).toISOString(),
      da_doc: false,
      loai: 'lich',
      khan: false,
      assignment: { tieu_de: existing.tieu_de, mon_hoc: existing.mon_hoc, requirements: 'Nhắc', thoi_gian: new Date(Date.parse(existing.thoi_gian) + 30 * 60000).toISOString() },
    };
    expect(detectDeadlineConflict(store, notice, BASE + 1000).hasConflict).toBe(false);
  });

  it('resolves kept_old, used_new, and custom modes with history and reminder reset', () => {
    const store = startDemo({ ...createStore(), createdAt: BASE }, 'demo', ['Teams', 'Gmail', 'Zalo', 'eHust']);
    const s0 = store.suggestions.find(s => s.thong_bao_goc_id === 'web-assignment')!;
    const task: Task = { ...s0, id: 'task-web-assignment', trang_thai: 'da_luu', completed: false, notifiedFor: 'old-key', reminderStage: 1 };
    const withConflict = receive({ ...store, suggestions: [], tasks: [task] }, [conflictFixture(BASE + 5000)]);
    const conflict = withConflict.pendingConflicts[0];

    const kept = resolveConflict(withConflict, conflict.id, { mode: 'kept_old' }, BASE + 6000);
    expect(kept.tasks[0].thoi_gian).toBe(task.thoi_gian);
    expect(kept.conflictHistory[0].status).toBe('kept_old');

    const updated = resolveConflict(withConflict, conflict.id, { mode: 'used_new' }, BASE + 6000);
    expect(updated.tasks[0].thoi_gian).toBe(conflict.newDeadline);
    expect(updated.tasks[0].notifiedFor).toBeUndefined();
    expect(updated.tasks[0].reminderStage).toBe(0);

    const customIso = '2026-12-20T22:00:00+07:00';
    const custom = resolveConflict(withConflict, conflict.id, { mode: 'custom', customDeadline: customIso }, BASE + 6000);
    expect(custom.tasks[0].thoi_gian).toBe(customIso);
    expect(custom.conflictHistory[0].chosenDeadline).toBe(customIso);
  });
});
