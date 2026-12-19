import { SOURCES, createStore, syncSources } from './model';
import type { Notice, Store } from './model';

export const STORAGE_KEY = 'nhip-hoc-mvp-v2';
const THIRTY_DAYS_MS = 30 * 86400000;

export function isQuotaExceededError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { name?: string; code?: number };
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  );
}

function savedRecord<T extends { id: string }>(items: unknown[], fields: readonly (keyof T)[]): T[] {
  const seen = new Set<string>();
  return items.filter((item): item is T => {
    if (!item || typeof item !== 'object' || !('id' in item) || typeof item.id !== 'string' || seen.has(item.id)) return false;
    const record = item as Record<keyof T, unknown>;
    if (!fields.every(key => typeof record[key] === 'string')) return false;
    seen.add(item.id);
    return true;
  });
}

export function hydrateStore(raw: unknown): Store {
  if (!raw || typeof raw !== 'object') return createStore();
  const data = raw as Record<string, unknown>;
  if (
    data.version !== 2 ||
    !Array.isArray(data.tasks) ||
    !Array.isArray(data.notices) ||
    !Array.isArray(data.suggestions) ||
    !Array.isArray(data.enabled) ||
    !Array.isArray(data.consumed)
  ) {
    return createStore();
  }

  const enabled = SOURCES.filter(s => (data.enabled as unknown[]).includes(s));
  const onboarded = Boolean(data.onboarded);
  const mode: Store['mode'] = data.mode === 'custom' ? 'custom' : 'demo';
  const fallbackGranted = onboarded && mode === 'custom';
  const notices = savedRecord<Notice>(data.notices, ['tieu_de', 'noi_dung', 'thoi_gian_nhan', 'nguon'])
    .filter(notice => SOURCES.includes(notice.nguon));
  const taskFields = ['tieu_de', 'thoi_gian', 'thong_bao_goc_id'] as const;
  const suggestions = savedRecord<Store['suggestions'][number]>(data.suggestions, taskFields);
  const tasks = savedRecord<Store['tasks'][number]>(data.tasks, taskFields);
  const rawSources = (data.sources ?? data.sourceMeta) as Parameters<typeof syncSources>[2];
  const audioEnabled = typeof data.audioEnabled === 'boolean' ? data.audioEnabled : true;
  const normalSoundEnabled = typeof data.normalSoundEnabled === 'boolean' ? data.normalSoundEnabled : true;
  const urgentSoundPreset: Store['urgentSoundPreset'] =
    data.urgentSoundPreset === 'pulse' || data.urgentSoundPreset === 'siren' ? data.urgentSoundPreset : 'chime';
  const conflictFields = ['taskId', 'oldDeadline', 'newDeadline', 'oldSnippet', 'newSnippet'] as const;
  const pendingConflicts = Array.isArray(data.pendingConflicts)
    ? savedRecord<Store['pendingConflicts'][number]>(data.pendingConflicts, conflictFields) : [];
  const conflictHistory = Array.isArray(data.conflictHistory)
    ? savedRecord<Store['conflictHistory'][number]>(data.conflictHistory, [...conflictFields, 'chosenDeadline', 'resolvedAt']) : [];
  const rawCache = data.summaryCache ?? data.summariesCache;
  const summaryCache = rawCache && typeof rawCache === 'object' && !Array.isArray(rawCache)
    ? Object.fromEntries(Object.entries(rawCache as Store['summaryCache']).filter(([, summary]) =>
        typeof summary?.summaryText === 'string' && Array.isArray(summary.actionItems) &&
        summary.actionItems.every(item => typeof item === 'string'),
      ))
    : {};
  const clockOffset = typeof data.clockOffset === 'number' && Number.isFinite(data.clockOffset) ? data.clockOffset : 0;
  const createdAt = typeof data.createdAt === 'number' && Number.isFinite(data.createdAt) ? data.createdAt : Date.now();

  return {
    version: 2,
    onboarded,
    mode,
    enabled,
    sources: syncSources(enabled, notices, rawSources, fallbackGranted),
    audioEnabled,
    normalSoundEnabled,
    urgentSoundPreset,
    notices,
    suggestions,
    tasks,
    consumed: [...new Set(data.consumed.filter((id): id is string => typeof id === 'string'))],
    pendingConflicts,
    conflictHistory,
    summaryCache,
    clockOffset,
    createdAt,
  };
}

export function pruneOldGeneralNotices(state: Store, nowMs: number = Date.now()): Store {
  const notices = state.notices.filter(n => {
    if (n.loai !== 'thong_bao_chung' || n.khan || n.urgency === 'CRITICAL') return true;
    const receivedMs = Date.parse(n.thoi_gian_nhan);
    if (!Number.isFinite(receivedMs)) return true;
    return nowMs - receivedMs <= THIRTY_DAYS_MS;
  });
  if (notices.length === state.notices.length) return state;
  return {
    ...state,
    notices,
    sources: syncSources(state.enabled, notices, state.sources),
    summaryCache: Object.fromEntries(notices.flatMap(({ id }) =>
      Object.hasOwn(state.summaryCache, id) ? [[id, state.summaryCache[id]]] : [],
    )),
  };
}

export type SaveResult = {
  ok: boolean;
  pruned: boolean;
  prunedState?: Store;
};

export const StorageService = {
  key: STORAGE_KEY,

  load(storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): Store {
    try {
      if (!storage) return createStore();
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return createStore();
      return hydrateStore(JSON.parse(raw));
    } catch {
      return createStore();
    }
  },

  save(
    state: Store,
    storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
    nowMs: number = Date.now(),
  ): SaveResult {
    if (!storage) return { ok: false, pruned: false };
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
      return { ok: true, pruned: false };
    } catch (error) {
      if (isQuotaExceededError(error)) {
        const prunedState = pruneOldGeneralNotices(state, nowMs);
        if (prunedState !== state) {
          try {
            storage.setItem(STORAGE_KEY, JSON.stringify(prunedState));
            return { ok: true, pruned: true, prunedState };
          } catch {
            return { ok: false, pruned: false };
          }
        }
      }
      return { ok: false, pruned: false };
    }
  },

  remove(storage: Pick<Storage, 'removeItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): boolean {
    try {
      if (!storage) return false;
      storage.removeItem(STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  },
};
