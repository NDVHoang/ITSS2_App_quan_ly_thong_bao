import { REMINDER_HOURS, SOURCES, STORAGE_KEY, createStore, reminderKey, reminderTime } from './model';
import type { Conflict, Notice, Store, Suggestion, Task } from './model';
import { epoch } from './dates';
import type { NoticeSummary } from './summarizer';

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function records<T extends {id:string}>(items: unknown, fields: readonly (keyof T & string)[]): T[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  return items.filter((item): item is T => {
    if (!record(item) || typeof item.id !== 'string' || !item.id || seen.has(item.id)) return false;
    if (!fields.every(k => typeof item[k] === 'string')) return false;
    seen.add(item.id);
    return true;
  });
}
function text(value: unknown) {
  return typeof value === 'string' ? value : undefined;
}
function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}
function isSummary(value: unknown): value is NoticeSummary {
  return record(value) && typeof value.summaryText === 'string' && Array.isArray(value.actionItems) &&
    value.actionItems.every(item => typeof item === 'string');
}
function restoredTask(item: Task & {reminderStage?: number}): Task {
  const key = reminderKey(item);
  const deliveries = Array.isArray(item.reminderDeliveries) ? item.reminderDeliveries.filter(d =>
    d && typeof d.key === 'string' && (d.round === 1 || d.round === 2) && Number.isFinite(epoch(d.firedAt))) : [];
  if (item.notifiedFor && !deliveries.length) {
    const firedAt = item.reminderReceivedAt || new Date().toISOString();
    deliveries.push({key, round:1, scheduledAt:new Date(reminderTime(item)).toISOString(), firedAt});
    if (item.reminderStage === 2) deliveries.push({key, round:2, scheduledAt:new Date(epoch(item.thoi_gian)-900000).toISOString(), firedAt});
  }
  return {...item, reminderDeliveries:deliveries, notifiedFor:item.notifiedFor ? key : undefined};
}

// Team A stored pending and resolved comparisons separately under the same v2 key.
function legacyConflicts(data: Record<string, unknown>) {
  const rows = [...(Array.isArray(data.conflictHistory) ? [...data.conflictHistory].reverse() : []),
    ...(Array.isArray(data.pendingConflicts) ? data.pendingConflicts : [])];
  return rows.filter(record).map(c => ({...c, noticeId:c.newNoticeId, oldDeadlineNoticeId:c.oldNoticeId,
    excerpt:c.newSnippet, previousExcerpt:c.oldSnippet, confirmedAt:c.resolvedAt, resultingDeadline:c.chosenDeadline,
    status:c.status === 'used_new' ? 'accepted' : c.status === 'kept_old' ? 'kept' : c.status,
  }));
}

export function hydrateStore(raw: unknown): Store {
  const fresh = createStore();
  if (!record(raw) || raw.version !== 2) return fresh;
  const enabled = Array.isArray(raw.enabled) ? SOURCES.filter(s => strings(raw.enabled).includes(s)) : fresh.enabled;
  const notices = records<Notice>(raw.notices, ['nguon','tieu_de','noi_dung','thoi_gian_nhan','loai'])
    .filter(n=>SOURCES.includes(n.nguon) && ['lich','thay_doi_lich','thong_bao_chung'].includes(n.loai))
    .map(n=>({...n, nguoi_gui:text(n.nguoi_gui) ?? '', khan:n.khan === true, da_doc:n.da_doc === true,
      canh_bao_ai:text(n.canh_bao_ai), oldInfo:text(n.oldInfo), newInfo:text(n.newInfo),
      assignment:record(n.assignment) && typeof n.assignment.thoi_gian === 'string'
        ? {...n.assignment, deadlineExcerpt:text(n.assignment.deadlineExcerpt)} : undefined}));
  const fields = ['thong_bao_goc_id','tieu_de','thoi_gian'] as const;
  function clean<T extends Suggestion>(item:T):T {
    return {...item, mon_hoc:text(item.mon_hoc) ?? '', requirements:text(item.requirements) ?? '',
      dia_diem:text(item.dia_diem), deadlineExcerpt:text(item.deadlineExcerpt),
      deadlineNoticeId:text(item.deadlineNoticeId), assignmentCode:text(item.assignmentCode),
      nhac_truoc_gio:REMINDER_HOURS.includes(item.nhac_truoc_gio) ? item.nhac_truoc_gio : 1,
      priority:['low','medium','high'].includes(item.priority || '') ? item.priority : undefined,
      thay_doi:Array.isArray(item.thay_doi) ? item.thay_doi.filter(c=>record(c) &&
        [c.thong_bao_id,c.truong,c.gia_tri_cu,c.gia_tri_moi,c.luc].every(v=>typeof v === 'string')) : undefined};
  }
  const tasks = records<Task>(raw.tasks, fields).filter(t=>Number.isFinite(epoch(t.thoi_gian))).map(clean).map(restoredTask);
  const suggestions = records<Suggestion>(raw.suggestions, fields).map(clean);
  const legacy = !Array.isArray(raw.conflicts);
  const conflicts = records<Conflict>(legacy ? legacyConflicts(raw) : raw.conflicts,
    ['taskId','noticeId','oldDeadline','newDeadline','excerpt','status']).map(c => ({...c,
      previousExcerpt:text(c.previousExcerpt), oldDeadlineNoticeId:text(c.oldDeadlineNoticeId),
      confirmedAt:text(c.confirmedAt), resultingDeadline:text(c.resultingDeadline)}));
  for (const decision of conflicts) {
    // Older saves retained the suggestion ID even after promotion to a task.
    const original = decision.oldDeadlineNoticeId;
    const promoted = original && decision.taskId === `suggestion-${original}` &&
      !suggestions.some(s=>s.id===decision.taskId) && tasks.find(t=>t.thong_bao_goc_id===original);
    if (promoted) decision.taskId = promoted.id;
    if ((!legacy && !promoted) || decision.status !== 'accepted') continue;
    const task = tasks.find(t=>t.id===decision.taskId);
    if (task && epoch(task.thoi_gian)===epoch(decision.newDeadline)) task.deadlineNoticeId = decision.noticeId;
  }
  const cache = record(raw.summaryCache) ? raw.summaryCache : {};
  const summaryCache:Store['summaryCache'] = Object.create(null);
  for (const n of notices) {
    const summary = cache[n.id];
    if (isSummary(summary)) summaryCache[n.id] = summary;
  }
  return {...fresh, enabled, notices, tasks, suggestions, conflicts, summaryCache,
    onboarded:raw.onboarded === true, mode:raw.mode === 'custom' ? 'custom' : 'demo',
    consumed:strings(raw.consumed), soundEnabled:(raw.soundEnabled ?? raw.audioEnabled) === true,
    vibrationEnabled:raw.vibrationEnabled !== false,
    permissions:Array.isArray(raw.permissions) ? SOURCES.filter(s=>strings(raw.permissions).includes(s)) : raw.onboarded ? enabled : [],
    alertedIds:[...new Set([...strings(raw.alertedIds), ...notices.map(n=>n.id)])],
    clockOffset:typeof raw.clockOffset === 'number' && Number.isFinite(new Date(Date.now()+raw.clockOffset).getTime()) ? raw.clockOffset : 0,
    createdAt:typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : fresh.createdAt,
  };
}

export function loadStore(storageKey: string = STORAGE_KEY): Store {
  try { return hydrateStore(JSON.parse(localStorage.getItem(storageKey) || 'null')); }
  catch { return createStore(); }
}

export function persistStore(state:Store, storage: Pick<Storage,'setItem'> = localStorage, storageKey: string = STORAGE_KEY) {
  try { storage.setItem(storageKey, JSON.stringify(state)); }
  catch (error) {
    if (!record(error) || !['QuotaExceededError','NS_ERROR_DOM_QUOTA_REACHED'].includes(String(error.name)) ||
        !Object.keys(state.summaryCache).length) throw error;
    // Summaries can be recomputed. Never evict original notices, tasks or decision history.
    storage.setItem(storageKey, JSON.stringify({...state, summaryCache:{}}));
  }
}
