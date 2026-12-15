import { describe, expect, it } from 'vitest';
import { formatDeadlineDelta, highlightDeadlineSegments } from '../src/components/ConflictDiffViewer';
import { createStore } from '../src/model';
import { StorageService, hydrateStore, pruneOldGeneralNotices } from '../src/storage';
import type { Notice } from '../src/model';

const NOW = Date.parse('2026-12-15T12:00:00+07:00');

describe('Task 9 — ConflictDiffViewer helpers & StorageService', () => {
  it('computes accurate earlier (red) and later (green) deadline deltas', () => {
    const earlier = formatDeadlineDelta('2026-12-17T23:59:00+07:00', '2026-12-17T18:59:00+07:00');
    expect(earlier).toEqual({ label: 'Sớm hơn 5 giờ', isEarlier: true });

    const later = formatDeadlineDelta('2026-12-17T18:00:00+07:00', '2026-12-19T18:00:00+07:00');
    expect(later).toEqual({ label: 'Lùi thêm +2 ngày', isEarlier: false });
  });

  it('highlights deadline date/time phrases inside source quotes', () => {
    const segments = highlightDeadlineSegments('Nộp bài tập trên Teams trước 23:59 17/12/2026 nhé.');
    const marks = segments.filter(s => s.highlight).map(s => s.text);
    expect(marks.length).toBeGreaterThanOrEqual(1);
    expect(marks.join(' ')).toContain('23:59');
  });

  it('hydrates legacy Phase 1 JSON smoothly to full Phase 2 Store in < 100ms', () => {
    const legacyRaw = {
      version: 2,
      onboarded: true,
      mode: 'custom',
      enabled: ['Teams', 'Gmail'],
      notices: [
        {
          id: 'n1',
          nguon: 'Teams',
          nguoi_gui: 'GV',
          tieu_de: 'BT1',
          noi_dung: 'Nội dung',
          thoi_gian_nhan: new Date(NOW).toISOString(),
          da_doc: false,
          loai: 'lich',
          khan: false,
        },
      ],
      suggestions: [],
      tasks: [],
      consumed: [],
      clockOffset: 0,
      createdAt: NOW,
    };

    const start = performance.now();
    const hydrated = hydrateStore(legacyRaw);
    expect(performance.now() - start).toBeLessThan(100);

    expect(hydrated.audioEnabled).toBe(true);
    expect(hydrated.pendingConflicts).toEqual([]);
    expect(hydrated.conflictHistory).toEqual([]);
    expect(hydrated.summaryCache).toEqual({});
    expect(hydrated.sources.Teams.isEnabled).toBe(true);
    expect(hydrated.sources.Teams.hasPermission).toBe(true);
    expect(hydrated.sources.Teams.unreadCount).toBe(1);
    expect(hydrated.sources.Zalo.isEnabled).toBe(false);
  });

  it('prunes > 30-day general notices on QuotaExceededError and retries save safely', () => {
    const oldGeneral: Notice = {
      id: 'old-general',
      nguon: 'Zalo',
      nguoi_gui: '',
      tieu_de: 'Tin cũ',
      noi_dung: 'Tin tham khảo 40 ngày trước',
      thoi_gian_nhan: new Date(NOW - 40 * 86400000).toISOString(),
      da_doc: true,
      loai: 'thong_bao_chung',
      khan: false,
    };
    const oldUrgent: Notice = {
      ...oldGeneral,
      id: 'old-urgent',
      loai: 'thay_doi_lich',
      khan: true,
    };
    const recentGeneral: Notice = {
      ...oldGeneral,
      id: 'recent-general',
      thoi_gian_nhan: new Date(NOW - 5 * 86400000).toISOString(),
    };
    const state = { ...createStore(), notices: [oldGeneral, oldUrgent, recentGeneral] };

    const pruned = pruneOldGeneralNotices(state, NOW);
    expect(pruned.notices.map(n => n.id)).toEqual(['old-urgent', 'recent-general']);

    let calls = 0;
    const mockStorage = {
      setItem: (_k: string, _v: string) => {
        calls++;
        if (calls === 1) {
          const err = new Error('Quota exceeded');
          err.name = 'QuotaExceededError';
          throw err;
        }
      },
    };
    const result = StorageService.save(state, mockStorage, NOW);
    expect(result.ok).toBe(true);
    expect(result.pruned).toBe(true);
    expect(result.prunedState?.notices.map(n => n.id)).toEqual(['old-urgent', 'recent-general']);
    expect(calls).toBe(2);
  });
});
