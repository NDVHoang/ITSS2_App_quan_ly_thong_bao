import { describe, expect, it } from 'vitest';
import {
  SOURCES,
  channelSampleFixture,
  createStore,
  currentReminderStage,
  fireReminders,
  formatCountdown,
  formatReminderLead,
  getReminderSchedule,
  getSourceTrust,
  isOfficialSource,
  nextReminderTrigger,
  reminderTime,
  secondReminderTime,
  sourceLabel,
  syncAllEnabledSources,
} from '../model';
import { StorageService, hydrateStore, pruneOldGeneralNotices } from '../storage';
import { playNormalSound, playUrgentSound } from '../sound';
import { extractFocusedDeadlineSentence, formatDeadlineDelta, highlightDeadlineSegments } from '../components/ConflictDiffViewer';
import type { Notice, Task } from '../model';

const NOW = Date.parse('2026-12-15T10:00:00+07:00');

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    tieu_de: 'Nộp bài tập Web',
    mon_hoc: 'Công nghệ Web',
    requirements: 'Nộp trên Teams',
    thoi_gian: '2026-12-15T13:00:00+07:00',
    nhac_truoc_gio: 2,
    trang_thai: 'da_luu',
    thong_bao_goc_id: 'notice-1',
    completed: false,
    repeatReminder: true,
    reminderStage: 0,
    ...overrides,
  };
}

describe('StorageService, reminders (max 2), and ConflictDiffViewer helpers', () => {
  it('formats relative countdown and overdue status accurately', () => {
    expect(formatCountdown('2026-12-15T10:25:00+07:00', NOW)).toEqual({ text: 'còn 25 phút', overdue: false });
    expect(formatCountdown('2026-12-15T13:00:00+07:00', NOW)).toEqual({ text: 'còn 3 giờ', overdue: false });
    expect(formatCountdown('2026-12-16T12:00:00+07:00', NOW)).toEqual({ text: 'còn 1 ngày 2 giờ', overdue: false });
    expect(formatCountdown('2026-12-15T09:59:00+07:00', NOW)).toEqual({ text: 'Quá hạn', overdue: true });
  });

  it('supports 48h/72h lead times, customizable final reminder (30p/60p), max 2 or 3 reminders, and stops on complete/cancel/overdue', () => {
    expect(formatReminderLead(72)).toBe('3 ngày');
    expect(formatReminderLead(48)).toBe('2 ngày');

    // Max 2 reminders with default 30m final reminder
    const task2 = makeTask({ nhac_truoc_gio: 2, repeatReminder: true, maxReminders: 2 });
    const base2 = { ...createStore(), tasks: [task2] };
    const t1 = reminderTime(task2);
    const t2 = secondReminderTime(task2); // default 30m before due
    expect(t2).toBe(Date.parse(task2.thoi_gian) - 30 * 60000);
    expect(fireReminders(base2, t1 - 1000)).toBe(base2);
    const after1 = fireReminders(base2, t1);
    expect(currentReminderStage(after1.tasks[0])).toBe(1);
    expect(nextReminderTrigger(after1.tasks[0], t1)).toEqual({ stage: 2, total: 2, at: t2 });
    const after2 = fireReminders(after1, t2);
    expect(currentReminderStage(after2.tasks[0])).toBe(2);
    expect(fireReminders(after2, t2 + 60000)).toBe(after2);
    expect(nextReminderTrigger(after2.tasks[0], t2)).toBeNull();

    // Max 3 reminders with 72h lead time and 60m final reminder -> strictly increasing 3 stages
    const task3 = makeTask({
      thoi_gian: '2026-12-20T23:59:00+07:00',
      nhac_truoc_gio: 72,
      repeatReminder: true,
      maxReminders: 3,
      secondReminderBeforeMinutes: 60,
    });
    const schedule3 = getReminderSchedule(task3);
    expect(schedule3).toHaveLength(3);
    expect(schedule3[0]).toBeLessThan(schedule3[1]);
    expect(schedule3[1]).toBeLessThan(schedule3[2]);
    expect(schedule3[2]).toBe(Date.parse(task3.thoi_gian) - 60 * 60000);

    let s3 = { ...createStore(), tasks: [task3] };
    s3 = fireReminders(s3, schedule3[0]);
    expect(currentReminderStage(s3.tasks[0])).toBe(1);
    s3 = fireReminders(s3, schedule3[1]);
    expect(currentReminderStage(s3.tasks[0])).toBe(2);
    s3 = fireReminders(s3, schedule3[2]);
    expect(currentReminderStage(s3.tasks[0])).toBe(3);
    expect(nextReminderTrigger(s3.tasks[0], schedule3[2])).toBeNull();
    expect(fireReminders(s3, schedule3[2] + 60000)).toBe(s3);

    // Stops immediately on completed, cancelled, or overdue
    const stopped = { ...createStore(), tasks: [makeTask({ completed: true }), makeTask({ id: 't2', trang_thai: 'da_huy' }), makeTask({ id: 't3', thoi_gian: '2026-12-15T09:00:00+07:00' })] };
    expect(fireReminders(stopped, NOW)).toBe(stopped);
  });

  it('hydrates legacy 4-source localStorage JSON smoothly with Slack & Messenger defaults in < 100ms', () => {
    const legacy = { version: 2, onboarded: true, mode: 'custom', enabled: ['Teams', 'eHust'], notices: [], suggestions: [], tasks: [], consumed: [], clockOffset: 0, createdAt: NOW };
    const t0 = performance.now();
    const store = hydrateStore(legacy);
    expect(performance.now() - t0).toBeLessThan(100);
    expect(SOURCES).toEqual(['Teams', 'Gmail', 'Zalo', 'eHust', 'Slack', 'Messenger']);
    expect(sourceLabel('eHust')).toBe('eHust (QLĐT)');
    expect(getSourceTrust('Teams')).toBe('official');
    expect(getSourceTrust('Slack')).toBe('official');
    expect(isOfficialSource('eHust')).toBe(true);
    expect(getSourceTrust('Zalo')).toBe('community');
    expect(getSourceTrust('Messenger')).toBe('community');
    expect(store.audioEnabled).toBe(true);
    expect(store.pendingConflicts).toEqual([]);
    expect(store.conflictHistory).toEqual([]);
    expect(store.summaryCache).toEqual({});
    expect(store.sources.Teams.isEnabled).toBe(true);
    expect(store.sources.Slack.isEnabled).toBe(false);
    expect(store.sources.Slack.lastSyncedAt).toBeNull();
    expect(store.sources.Messenger.isEnabled).toBe(false);
    expect(store.sources.Messenger.lastReceivedAt).toBeNull();

    const synced = syncAllEnabledSources(store, NOW + 60000);
    expect(synced.sources.Teams.lastSyncedAt).toBe(new Date(NOW + 60000).toISOString());
    expect(synced.sources.Slack.lastSyncedAt).toBeNull();

    const slackSample = channelSampleFixture('Slack', NOW);
    const messengerSample = channelSampleFixture('Messenger', NOW);
    expect(slackSample.nguon).toBe('Slack');
    expect(messengerSample.nguon).toBe('Messenger');
  });

  it('recovers valid records instead of losing the session when saved arrays are partially corrupt', () => {
    const task = makeTask();
    const store = hydrateStore({ ...createStore(), onboarded: true, audioEnabled: false,
      notices: [null], tasks: [null, task, task, { id: 'broken', thoi_gian: 42 }],
      summaryCache: { broken: { summaryText: 'Tin', actionItems: null } },
    });
    expect(store).toMatchObject({ onboarded: true, audioEnabled: false, tasks: [task], notices: [], summaryCache: {} });
  });

  it('prunes > 30-day general notices on QuotaExceededError and retries save', () => {
    const oldGeneral: Notice = { id: 'old-g', nguon: 'Zalo', nguoi_gui: '', tieu_de: 'Cũ', noi_dung: 'Tin cũ', thoi_gian_nhan: new Date(NOW - 40 * 86400000).toISOString(), da_doc: true, loai: 'thong_bao_chung', khan: false };
    const oldUrgent: Notice = { ...oldGeneral, id: 'old-u', loai: 'thay_doi_lich', khan: true };
    const state = { ...createStore(), notices: [oldGeneral, oldUrgent] };
    expect(pruneOldGeneralNotices(state, NOW).notices.map(n => n.id)).toEqual(['old-u']);

    let calls = 0;
    const mockStorage = {
      setItem: () => {
        calls++;
        if (calls === 1) {
          const err = new Error('Quota');
          err.name = 'QuotaExceededError';
          throw err;
        }
      },
    };
    const res = StorageService.save(state, mockStorage, NOW);
    expect(res.ok).toBe(true);
    expect(res.pruned).toBe(true);
    expect(calls).toBe(2);
  });

  it('computes deadline delta labels and highlights deadline phrases', () => {
    expect(formatDeadlineDelta('2026-12-17T23:59:00+07:00', '2026-12-17T18:59:00+07:00')).toEqual({ label: 'Sớm hơn 5 giờ', isEarlier: true });
    expect(formatDeadlineDelta('2026-12-17T18:00:00+07:00', '2026-12-19T18:00:00+07:00')).toEqual({ label: 'Lùi thêm +2 ngày', isEarlier: false });
    expect(formatDeadlineDelta('2026-12-17T23:59:00+07:00', '2026-12-17T22:29:00+07:00')).toEqual({ label: 'Sớm hơn 1 giờ 30 phút', isEarlier: true });
    const marks = highlightDeadlineSegments('Nộp trước 23:59 ngày 17/12/2026').filter(s => s.highlight);
    expect(marks.length).toBeGreaterThanOrEqual(1);

    const longNotice = 'Chào cả lớp, đây là hướng dẫn chi tiết về bài tập lớn.\nNộp mã nguồn nén .zip trên Teams trước 23:59 ngày 20/12.\nLưu ý đặt tên file đúng cú pháp.';
    const focused = extractFocusedDeadlineSentence(longNotice);
    expect(focused.isTruncated).toBe(true);
    expect(focused.focused).toContain('23:59 ngày 20/12');
    expect(focused.focused).not.toContain('Chào cả lớp');
  });

  it('persists audio preset & normalSoundEnabled across reload and plays safely without throwing', async () => {
    const legacy = hydrateStore({ version: 2, onboarded: true, mode: 'demo', enabled: ['Teams'], notices: [], suggestions: [], tasks: [], consumed: [], clockOffset: 0, createdAt: NOW });
    expect(legacy.normalSoundEnabled).toBe(true);
    expect(legacy.urgentSoundPreset).toBe('chime');

    const custom = hydrateStore({ ...legacy, normalSoundEnabled: false, urgentSoundPreset: 'siren' });
    expect(custom.normalSoundEnabled).toBe(false);
    expect(custom.urgentSoundPreset).toBe('siren');

    expect(await playUrgentSound('chime')).toBe('unsupported');
    expect(await playUrgentSound('pulse')).toBe('unsupported');
    expect(await playUrgentSound('siren')).toBe('unsupported');
    expect(await playNormalSound()).toBe('unsupported');
  });
});
