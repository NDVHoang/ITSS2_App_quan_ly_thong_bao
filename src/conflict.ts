import type { DeadlineConflict, Notice, Store, Suggestion } from './model';
import { epoch } from './model';

const STOP_WORDS = new Set([
  'mon', 'nop', 'bai', 'tap', 'han', 'truoc', 'ngay', 'cua', 'cho', 've', 'va',
  'tren', 'trong', 'tu', 'den', 'cac', 'em', 'nhom', 'lop', 'hoc', 'sinh', 'vien',
  'thay', 'co', 'gui', 'thong', 'bao', 'cap', 'nhat', 'moi', 'cu', 'deadline',
]);

export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export type TaskIdentifier = { kind: string; num: number };

export function extractTaskIdentifiers(text: string): TaskIdentifier[] {
  const norm = normalizeText(text);
  const found: TaskIdentifier[] = [];
  const patterns: Array<{ kind: string; re: RegExp }> = [
    { kind: 'bt', re: /\b(?:bai\s*tap|bt)\s*0*(\d+)\b/g },
    { kind: 'lab', re: /\blab\s*0*(\d+)\b/g },
    { kind: 'ch', re: /\b(?:chuong|ch|bai\s*doc)\s*0*(\d+)\b/g },
    { kind: 'week', re: /\b(?:tuan|week)\s*0*(\d+)\b/g },
  ];
  for (const { kind, re } of patterns) {
    for (const match of norm.matchAll(re)) {
      const num = Number(match[1]);
      if (Number.isFinite(num) && !found.some(item => item.kind === kind && item.num === num)) {
        found.push({ kind, num });
      }
    }
  }
  return found;
}

function tokenize(text: string): Set<string> {
  const tokens = normalizeText(text)
    .split(' ')
    .filter(token => token.length >= 2 && !STOP_WORDS.has(token) && !/^\d+$/.test(token));
  return new Set(tokens);
}

function tokenOverlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const t of a) if (b.has(t)) common++;
  return common / Math.min(a.size, b.size);
}

export function isSameAssignment(
  existing: { tieu_de: string; mon_hoc?: string },
  incoming: { tieu_de: string; mon_hoc?: string; noi_dung?: string },
): boolean {
  const existingCourse = normalizeText(existing.mon_hoc || '');
  const incomingCourse = normalizeText(incoming.mon_hoc || '');
  const bothCourses = Boolean(existingCourse && incomingCourse);
  const coursesMatch = bothCourses && (existingCourse.includes(incomingCourse) || incomingCourse.includes(existingCourse));
  if (bothCourses && !coursesMatch) return false;

  const existingIds = extractTaskIdentifiers(existing.tieu_de);
  const incomingIds = extractTaskIdentifiers(`${incoming.tieu_de} ${incoming.noi_dung || ''}`);

  // STRICT RULE: If both items have an identifier of the same kind with DIFFERENT numbers
  // (e.g. Lab 1 vs Lab 2, Bài tập 01 vs Bài tập 02, BT1 vs BT2, Chương 3 vs Chương 4),
  // they are NEVER the same assignment.
  let hasSharedExactId = false;
  for (const eId of existingIds) {
    const sameKindIncoming = incomingIds.filter(iId => iId.kind === eId.kind);
    if (sameKindIncoming.length > 0) {
      if (sameKindIncoming.some(iId => iId.num === eId.num)) {
        hasSharedExactId = true;
      } else {
        return false;
      }
    }
  }

  // Also reject when each has a single primary numeric identifier of different kinds/numbers
  if (existingIds.length > 0 && incomingIds.length > 0 && !hasSharedExactId) {
    return false;
  }

  const overlap = tokenOverlap(tokenize(existing.tieu_de), tokenize(incoming.tieu_de));

  if (hasSharedExactId) {
    return coursesMatch || overlap >= 0.35;
  }

  return overlap >= 0.55;
}

export function detectDeadlineConflict(
  state: Store,
  incomingNotice: Notice,
  nowMs: number = Date.now(),
): { hasConflict: boolean; conflict?: DeadlineConflict } {
  const assignment = incomingNotice.assignment;
  if (!assignment || !assignment.thoi_gian) return { hasConflict: false };
  const newMs = epoch(assignment.thoi_gian);
  if (!Number.isFinite(newMs)) return { hasConflict: false };

  const candidates: Array<{ item: Suggestion; kind: 'task' | 'suggestion' }> = [
    ...state.tasks.filter(t => t.trang_thai !== 'da_huy').map(item => ({ item, kind: 'task' as const })),
    ...state.suggestions.filter(s => s.trang_thai !== 'da_huy').map(item => ({ item, kind: 'suggestion' as const })),
  ];

  for (const { item, kind } of candidates) {
    if (!item.thoi_gian) continue;
    const oldMs = epoch(item.thoi_gian);
    if (!Number.isFinite(oldMs)) continue;
    if (Math.abs(newMs - oldMs) <= 3600000) continue;

    if (!isSameAssignment(item, { tieu_de: assignment.tieu_de || incomingNotice.tieu_de, mon_hoc: assignment.mon_hoc, noi_dung: incomingNotice.noi_dung })) {
      continue;
    }

    const alreadyPending = state.pendingConflicts.some(
      c => c.taskId === item.id && c.newNoticeId === incomingNotice.id,
    );
    if (alreadyPending) return { hasConflict: false };

    const oldNotice = state.notices.find(n => n.id === item.thong_bao_goc_id);
    const conflict: DeadlineConflict = {
      id: `conflict-${item.id}-${incomingNotice.id}`,
      taskId: item.id,
      targetKind: kind,
      taskTitle: item.tieu_de,
      mon_hoc: item.mon_hoc || assignment.mon_hoc || '',
      oldDeadline: item.thoi_gian,
      oldSource: oldNotice?.nguon || incomingNotice.nguon,
      oldNoticeId: item.thong_bao_goc_id,
      oldReceivedAt: oldNotice?.thoi_gian_nhan || new Date(state.createdAt).toISOString(),
      oldSnippet: oldNotice?.noi_dung || item.requirements,
      newDeadline: assignment.thoi_gian,
      newSource: incomingNotice.nguon,
      newNoticeId: incomingNotice.id,
      newReceivedAt: incomingNotice.thoi_gian_nhan,
      newSnippet: incomingNotice.noi_dung,
      detectedAt: new Date(nowMs).toISOString(),
      status: 'pending',
    };
    return { hasConflict: true, conflict };
  }

  return { hasConflict: false };
}
