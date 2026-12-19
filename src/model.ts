export const SOURCES = ['Teams', 'Gmail', 'Zalo', 'eHust', 'Slack', 'Messenger'] as const;
export type Source = typeof SOURCES[number];
export type SourceTrust = 'official' | 'community';
export const SOURCE_LABELS: Record<Source, string> = {
  Teams: 'Teams',
  Gmail: 'Gmail',
  Zalo: 'Zalo',
  eHust: 'eHust (QLĐT)',
  Slack: 'Slack',
  Messenger: 'Messenger',
};
export const SOURCE_TRUST: Record<Source, SourceTrust> = {
  Teams: 'official',
  Gmail: 'official',
  eHust: 'official',
  Slack: 'official',
  Zalo: 'community',
  Messenger: 'community',
};
export const sourceLabel = (source: Source): string => SOURCE_LABELS[source];
export const getSourceTrust = (source: Source): SourceTrust => SOURCE_TRUST[source];
export const isOfficialSource = (source: Source): boolean => SOURCE_TRUST[source] === 'official';
import type { ThongBao, LichHen } from '../server/src/schemas/model';
export type { ThongBao, LichHen } from '../server/src/schemas/model';
import { detectDeadlineConflict } from './conflict';
import type { NoticeSummary } from './summarizer';
import type { UrgentSoundPreset } from './sound';
import { StorageService } from './storage';
export { STORAGE_KEY } from './storage';
export type Urgency = 'CRITICAL' | 'HIGH' | 'NORMAL';
export type Priority = 'high' | 'medium' | 'low';
export type ReminderLeadHours = 0.5 | 1 | 2 | 8 | 24 | 48 | 72;
export type MaxReminders = 1 | 2 | 3;
export type FinalReminderMinutes = 15 | 30 | 60;
export type Notice = Omit<ThongBao, 'nguon'> & { nguon: Source; urgency?: Urgency; canh_bao_ai?: string; oldInfo?: string; newInfo?: string; assignment?: { tieu_de: string; mon_hoc: string; requirements: string; thoi_gian: string; dia_diem?: string; nhan?: LichHen['nhan']; priority?: Priority; repeatReminder?: boolean; maxReminders?: MaxReminders; secondReminderBeforeMinutes?: FinalReminderMinutes; rawDeadlineText?: string; isAmbiguous?: boolean; confidenceScore?: number } };
export type Suggestion = Omit<LichHen, 'nhac_truoc_gio'> & { nhac_truoc_gio: ReminderLeadHours; mon_hoc: string; requirements: string; priority?: Priority; repeatReminder?: boolean; maxReminders?: MaxReminders; secondReminderBeforeMinutes?: FinalReminderMinutes; rawDeadlineText?: string; isAmbiguous?: boolean; confidenceScore?: number };
export type Task = Suggestion & { completed: boolean; notifiedFor?: string; reminderReceivedAt?: string; reminderStage?: 0 | 1 | 2 | 3 };
export type SourceState = {
  id: Source;
  name: Source;
  isEnabled: boolean;
  hasPermission: boolean;
  lastReceivedAt: string | null;
  lastSyncedAt: string | null;
  unreadCount: number;
};
export type DeadlineConflict = {
  id: string;
  taskId: string;
  targetKind: 'task' | 'suggestion';
  taskTitle: string;
  mon_hoc: string;
  oldDeadline: string;
  oldSource: Source;
  oldNoticeId: string;
  oldReceivedAt: string;
  oldSnippet: string;
  newDeadline: string;
  newSource: Source;
  newNoticeId: string;
  newReceivedAt: string;
  newSnippet: string;
  detectedAt: string;
  status: 'pending' | 'kept_old' | 'used_new' | 'custom';
};
export type ResolvedConflict = DeadlineConflict & {
  status: 'kept_old' | 'used_new' | 'custom';
  chosenDeadline: string;
  resolvedAt: string;
};
export type Store = { version: 2; onboarded: boolean; mode: 'demo' | 'custom'; enabled: Source[]; sources: Record<Source, SourceState>; audioEnabled: boolean; normalSoundEnabled: boolean; urgentSoundPreset: UrgentSoundPreset; notices: Notice[]; suggestions: Suggestion[]; tasks: Task[]; consumed: string[]; pendingConflicts: DeadlineConflict[]; conflictHistory: ResolvedConflict[]; summaryCache: Record<string, NoticeSummary>; clockOffset: number; createdAt: number };
export const epoch = (value: string) => Date.parse(/Z$|[+-]\d\d:\d\d$/.test(value) ? value : value + ':00+07:00');
export function inputDate(ms: number) { return new Date(ms + 7 * 3600000).toISOString().slice(0, 16); }
export function formatDate(value: string | number) { const ms = typeof value === 'number' ? value : epoch(value); return Number.isFinite(ms) ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(ms) : 'Chưa xác định'; }
export function formatLastReceived(value: string | null | undefined): string {
  if (!value) return 'Chưa có thông báo';
  const ms = epoch(value);
  if (!Number.isFinite(ms)) return 'Chưa có thông báo';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hour12: false }).formatToParts(ms);
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${hour}:${get('minute')} ${get('day')}/${get('month')}`;
}
export function timeOnly(value: string) { return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }).format(new Date(value)); }
export const DEFAULT_FINAL_REMINDER_MINUTES: FinalReminderMinutes = 30;
export function effectiveMaxReminders(task: Suggestion): MaxReminders {
  if (task.repeatReminder === false) return 1;
  if (task.maxReminders === 1 || task.maxReminders === 2 || task.maxReminders === 3) return task.maxReminders;
  return task.repeatReminder ? 2 : 1;
}
export function effectiveFinalReminderMinutes(task: Suggestion): FinalReminderMinutes {
  if (task.secondReminderBeforeMinutes === 15 || task.secondReminderBeforeMinutes === 60) {
    return task.secondReminderBeforeMinutes;
  }
  return DEFAULT_FINAL_REMINDER_MINUTES;
}
export function formatFinalReminder(minutes: number): string {
  return minutes === 60 ? '1 giờ' : `${minutes} phút`;
}
export const reminderTime = (task: Suggestion) => epoch(task.thoi_gian) - task.nhac_truoc_gio * 3600000;
export const secondReminderTime = (task: Suggestion) => epoch(task.thoi_gian) - effectiveFinalReminderMinutes(task) * 60000;
export function getReminderSchedule(task: Suggestion): number[] {
  const dueMs = epoch(task.thoi_gian);
  if (!Number.isFinite(dueMs)) return [];
  const t1 = dueMs - task.nhac_truoc_gio * 3600000;
  const max = effectiveMaxReminders(task);
  if (max === 1) return [t1];
  const finalMs = dueMs - effectiveFinalReminderMinutes(task) * 60000;
  if (finalMs <= t1) return [t1];
  if (max === 2) return [t1, finalMs];
  // max === 3: pick a sensible intermediate point strictly between t1 and finalMs
  const twoHoursBefore = dueMs - 2 * 3600000;
  let midMs: number | null = null;
  if (twoHoursBefore >= t1 + 60000 && twoHoursBefore <= finalMs - 60000) {
    midMs = twoHoursBefore;
  } else if (finalMs - t1 >= 2 * 60000) {
    midMs = Math.round((t1 + finalMs) / 2);
  }
  return midMs !== null && midMs > t1 && midMs < finalMs ? [t1, midMs, finalMs] : [t1, finalMs];
}
export const hasSecondReminder = (task: Suggestion) => getReminderSchedule(task).length >= 2;
export const reminderKey = (task: Suggestion) =>
  `${task.thoi_gian}/${task.nhac_truoc_gio}/${effectiveMaxReminders(task)}/${effectiveFinalReminderMinutes(task)}`;
export function formatReminderLead(hours: number): string {
  if (hours === 72) return '3 ngày';
  if (hours === 48) return '2 ngày';
  if (hours === 24) return '1 ngày';
  if (hours === 0.5) return '30 phút';
  return `${hours} giờ`;
}
export function formatCountdown(dueIso: string, nowMs: number): { text: string; overdue: boolean } {
  const dueMs = epoch(dueIso);
  if (!Number.isFinite(dueMs)) return { text: 'Chưa xác định', overdue: false };
  const diff = dueMs - nowMs;
  if (diff < 0) return { text: 'Quá hạn', overdue: true };
  const totalMin = Math.max(1, Math.ceil(diff / 60000));
  if (totalMin < 60) return { text: `còn ${totalMin} phút`, overdue: false };
  const totalHours = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  if (totalHours < 24) {
    return { text: remMin > 0 && totalHours < 3 ? `còn ${totalHours} giờ ${remMin} phút` : `còn ${totalHours} giờ`, overdue: false };
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return { text: remHours > 0 ? `còn ${days} ngày ${remHours} giờ` : `còn ${days} ngày`, overdue: false };
}
export function currentReminderStage(task: Task): 0 | 1 | 2 | 3 {
  const key = reminderKey(task);
  const legacyKey1 = `${task.thoi_gian}/${task.nhac_truoc_gio}`;
  const legacyKey2 = `${task.thoi_gian}/${task.nhac_truoc_gio}/${task.repeatReminder ? 1 : 0}`;
  if (task.notifiedFor !== key && task.notifiedFor !== legacyKey1 && task.notifiedFor !== legacyKey2) return 0;
  return task.reminderStage ?? 1;
}
export function nextReminderTrigger(task: Task, nowMs: number): { stage: 1 | 2 | 3; total: number; at: number } | null {
  if (task.trang_thai === 'da_huy' || task.completed) return null;
  const dueMs = epoch(task.thoi_gian);
  if (!Number.isFinite(dueMs) || dueMs < nowMs) return null;
  const schedule = getReminderSchedule(task);
  const stage = currentReminderStage(task);
  if (stage >= schedule.length) return null;
  return { stage: (stage + 1) as 1 | 2 | 3, total: schedule.length, at: schedule[stage] };
}
const URGENT_KEYWORD_RE = /đổi\s*phòng|đổi\s*lớp|đổi\s*giờ|hủy\s*(?:buổi\s*)?học|nghỉ\s*học\s*đột\s*xuất|thi\s*đột\s*xuất/i;
function isWithinHours(eventTime: string | number | null | undefined, nowMs: number, hours: number): boolean {
  if (eventTime === null || eventTime === undefined || eventTime === '') return false;
  const ms = typeof eventTime === 'number' ? eventTime : epoch(eventTime);
  return Number.isFinite(ms) && ms >= nowMs && ms - nowMs <= hours * 3600000;
}
function mentionsImminentClassTime(noi_dung: string, nowMs: number): boolean {
  const match = noi_dung.match(/(?:ca\s*học|ca|lúc|giờ\s*học|bắt\s*đầu\s*(?:lúc)?)\s*(\d{1,2})\s*(?::|h|giờ)\s*(\d{2})?/i);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  if (hour > 23 || minute > 59) return false;
  const dateStr = inputDate(nowMs).slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  const targetMs = epoch(`${dateStr}T${pad(hour)}:${pad(minute)}`);
  return Number.isFinite(targetMs) && targetMs >= nowMs && targetMs - nowMs <= 2 * 3600000;
}
export function isUrgent(noi_dung: string, eventTime?: string | number | null, nowMs?: number): boolean {
  if (URGENT_KEYWORD_RE.test(noi_dung)) return true;
  const refNow = nowMs ?? Date.now();
  if (isWithinHours(eventTime, refNow, 2)) return true;
  if (nowMs !== undefined && mentionsImminentClassTime(noi_dung, nowMs)) return true;
  return false;
}
export function classifyUrgency(noi_dung: string, eventTime?: string | number | null, nowMs?: number): Urgency {
  if (isUrgent(noi_dung, eventTime, nowMs)) return 'CRITICAL';
  const refNow = nowMs ?? Date.now();
  if (isWithinHours(eventTime, refNow, 24)) return 'HIGH';
  return 'NORMAL';
}
function latestIso(a: string | null | undefined, b: string | null | undefined): string | null {
  const msA = a ? epoch(a) : NaN;
  const msB = b ? epoch(b) : NaN;
  if (Number.isFinite(msA) && Number.isFinite(msB)) return msB > msA ? b! : a!;
  if (Number.isFinite(msB)) return b!;
  if (Number.isFinite(msA)) return a!;
  return null;
}
export function syncSources(
  enabled: Source[],
  notices: Notice[],
  existing?: Partial<Record<Source, Partial<SourceState>>>,
  fallbackGranted = false,
): Record<Source, SourceState> {
  const result = {} as Record<Source, SourceState>;
  for (const id of SOURCES) {
    const prev = existing?.[id];
    const isEnabled = enabled.includes(id);
    let lastReceivedAt = typeof prev?.lastReceivedAt === 'string' ? prev.lastReceivedAt : null;
    let unreadCount = 0;
    for (const notice of notices) {
      if (notice.nguon !== id) continue;
      if (!notice.da_doc) unreadCount++;
      lastReceivedAt = latestIso(lastReceivedAt, notice.thoi_gian_nhan);
    }
    const lastSyncedAt =
      typeof prev?.lastSyncedAt === 'string'
        ? prev.lastSyncedAt
        : isEnabled && lastReceivedAt
          ? lastReceivedAt
          : null;
    const hasPermission = typeof prev?.hasPermission === 'boolean' ? prev.hasPermission : (fallbackGranted && isEnabled);
    result[id] = { id, name: id, isEnabled, hasPermission, lastReceivedAt, lastSyncedAt, unreadCount };
  }
  return result;
}
export function getSourceStates(state: Store): SourceState[] {
  return SOURCES.map(id => state.sources[id]);
}
export function setEnabledSources(state: Store, enabled: Source[], nowMs: number = Date.now()): Store {
  const validEnabled = SOURCES.filter(s => enabled.includes(s));
  const nowIso = new Date(nowMs).toISOString();
  const updated: Partial<Record<Source, Partial<SourceState>>> = { ...state.sources };
  for (const id of validEnabled) {
    const prev = state.sources[id];
    if (!prev?.isEnabled) {
      updated[id] = { ...prev, lastSyncedAt: nowIso };
    }
  }
  return { ...state, enabled: validEnabled, sources: syncSources(validEnabled, state.notices, updated) };
}
export function syncAllEnabledSources(state: Store, nowMs: number = Date.now()): Store {
  const nowIso = new Date(nowMs).toISOString();
  const updated: Partial<Record<Source, Partial<SourceState>>> = { ...state.sources };
  for (const id of state.enabled) {
    updated[id] = { ...state.sources[id], lastSyncedAt: nowIso };
  }
  return { ...state, sources: syncSources(state.enabled, state.notices, updated) };
}
export function grantSourcePermissions(state: Store): Store {
  const updated: Partial<Record<Source, Partial<SourceState>>> = { ...state.sources };
  for (const id of SOURCES) {
    const current = state.sources[id];
    updated[id] = { ...current, hasPermission: state.enabled.includes(id) ? true : current.hasPermission };
  }
  return { ...state, sources: syncSources(state.enabled, state.notices, updated) };
}
export function setNoticeRead(state: Store, id: string, da_doc: boolean): Store {
  const notices = state.notices.map(n => n.id === id ? { ...n, da_doc } : n);
  return { ...state, notices, sources: syncSources(state.enabled, notices, state.sources) };
}
export function markNoticeRead(state: Store, id: string): Store {
  return setNoticeRead(state, id, true);
}
export function markNoticesRead(state: Store, ids: string[]): Store {
  if (!ids.length) return state;
  const target = new Set(ids);
  let changed = false;
  const notices = state.notices.map(n => {
    if (target.has(n.id) && !n.da_doc) { changed = true; return { ...n, da_doc: true }; }
    return n;
  });
  return changed ? { ...state, notices, sources: syncSources(state.enabled, notices, state.sources) } : state;
}
export function cacheNoticeSummary(state: Store, noticeId: string, summary: NoticeSummary): Store {
  return { ...state, summaryCache: { ...state.summaryCache, [noticeId]: summary } };
}
export function createStore(): Store {
  const enabled: Source[] = [...SOURCES];
  return { version: 2, onboarded: false, mode: 'demo', enabled, sources: syncSources(enabled, []), audioEnabled: true, normalSoundEnabled: true, urgentSoundPreset: 'chime', notices: [], suggestions: [], tasks: [], consumed: [], pendingConflicts: [], conflictHistory: [], summaryCache: {}, clockOffset: 0, createdAt: Date.now() };
}
export function loadStore(): Store {
  return StorageService.load();
}
export function fixtures(base: number): Notice[] {
  const thoi_gian = new Date(epoch(inputDate(base + 2 * 86400000).slice(0, 10) + 'T23:59')).toISOString();
  const thoi_gian_nhan = new Date(base).toISOString();
  return [
    { id: 'web-assignment', nguoi_gui: 'Giảng viên Công nghệ Web', loai: 'lich', khan: false, nguon: 'Teams', tieu_de: 'Bài tập 03 · Thiết kế giao diện web', noi_dung: `Môn Công nghệ Web: Sinh viên thực hiện Bài tập 03 thiết kế giao diện trang đăng nhập responsive bằng HTML/CSS thuần (không dùng framework bên ngoài).\nYêu cầu hiển thị chuẩn trên cả màn hình máy tính (1440px) và điện thoại (390px), có kiểm tra hợp lệ ô email/mật khẩu.\nNộp mã nguồn nén .zip kèm 2 ảnh chụp màn hình trên kênh Teams trước ${formatDate(thoi_gian)}. Lưu ý không nhận bài nộp muộn quá 15 phút.`, thoi_gian_nhan, da_doc: false, assignment: {tieu_de: 'Thiết kế giao diện trang đăng nhập', mon_hoc: 'Công nghệ Web', requirements: 'Thiết kế giao diện responsive bằng HTML/CSS. Nộp mã nguồn và ảnh chụp kết quả trên Teams.', thoi_gian} },
    { id: 'unclear-assignment', nguoi_gui: 'Giảng viên Tiếng Nhật', loai: 'lich', khan: false, nguon: 'Gmail', tieu_de: 'Chuẩn bị bài đọc cho buổi tới', noi_dung: `Môn Tiếng Nhật: Để chuẩn bị tốt cho tiết luyện đọc và hội thoại tuần tới, sinh viên đọc kỹ Bài 12 trong giáo trình Minna no Nihongo, gạch chân các mẫu ngữ pháp mới.\nGhi lại ít nhất 10 từ mới kèm nghĩa tiếng Việt và 1 câu ví dụ tự đặt cho mỗi từ vào vở bài tập hoặc file PDF.\nSinh viên nộp trước buổi học sau để giảng viên chấm điểm chuyên cần và gọi trình bày trên lớp.`, thoi_gian_nhan, da_doc: false, assignment: {tieu_de: 'Đọc bài 12 và ghi lại 10 từ mới', mon_hoc: 'Tiếng Nhật', requirements: 'Đọc bài 12 và ghi lại 10 từ mới. Thông báo gốc ghi: “nộp trước buổi học sau”. Hãy xác nhận hạn nộp.', thoi_gian: '', priority: 'medium', isAmbiguous: true, rawDeadlineText: 'nộp trước buổi học sau'} },
    { id: 'zalo-regular', nguoi_gui: '', loai: 'thong_bao_chung', khan: false, nguon: 'Zalo', tieu_de: 'Tài liệu ôn tập đã có trong nhóm', noi_dung: 'Nhóm lớp đã chia sẻ slide ôn tập tuần này. Mọi người xem trong mục Tệp khi thuận tiện nhé.', thoi_gian_nhan, da_doc: false },
    { id: 'ehust-regular', nguoi_gui: '', loai: 'thong_bao_chung', khan: false, nguon: 'eHust', tieu_de: 'Lịch đăng ký học phần học kỳ tới', noi_dung: 'Sinh viên có thể xem kế hoạch đăng ký học phần học kỳ tới trên cổng đào tạo.', thoi_gian_nhan, da_doc: true },
  ];
}
export function urgentFixture(base: number): Notice { return {id: 'urgent-room', loai: 'thay_doi_lich', khan: true, urgency: 'CRITICAL', nguon: 'Teams', nguoi_gui: 'Giảng viên Công nghệ Web', tieu_de: 'Công nghệ Web · Đổi phòng học', noi_dung: 'Lớp Công nghệ Web sắp bắt đầu, đổi phòng từ D3-301 sang D5-402. Giờ học giữ nguyên.', oldInfo: 'D3-301', newInfo: 'D5-402', thoi_gian_nhan: new Date(base).toISOString(), da_doc: false}; }
export function simulationFixture(kind: 'regular' | 'assignment' | 'urgent', base: number): Notice {
  const id = `simulation-${crypto.randomUUID()}`;
  const thoi_gian_nhan = new Date(base).toISOString();
  const stamp = `${timeOnly(thoi_gian_nhan)} · ${id.slice(-6)}`;
  const nguoi_gui = 'Giảng viên Công nghệ Web';
  if (kind === 'urgent') return {...urgentFixture(base), id, tieu_de: `Đổi giờ thực hành · ${stamp}`, noi_dung: `Đổi giờ buổi thực hành từ 7:00 sang 9:00, phòng D5-402. Lượt mô phỏng ${stamp}.`, oldInfo: undefined, newInfo: undefined};
  if (kind === 'assignment') {
    const thoi_gian = new Date(base + 3 * 86400000).toISOString();
    const tieu_de = `Bài thực hành · Kiểm tra biểu mẫu · ${stamp}`;
    const requirements = `Kiểm tra biểu mẫu đăng ký và ghi lại ba lỗi cần sửa. Lượt mô phỏng ${stamp}.`;
    return {id, loai: 'lich', khan: false, nguon: 'Teams', nguoi_gui, tieu_de, noi_dung: `Môn Công nghệ Web: ${requirements}\nSinh viên chạy kiểm thử trên cả mobile 390px và desktop, chụp ảnh minh chứng cho từng lỗi giao diện và giải thích ngắn nguyên nhân.\nNộp báo cáo PDF kèm ảnh chụp trên Teams trước ${formatDate(thoi_gian)}. Lưu ý đặt tên file theo cú pháp MSSV_HoTen_TH.pdf.`, thoi_gian_nhan, da_doc: false, assignment: {tieu_de, mon_hoc: 'Công nghệ Web', requirements, thoi_gian}};
  }
  return {id, loai: 'thong_bao_chung', khan: false, nguon: 'Teams', nguoi_gui, tieu_de: `Tài liệu thực hành mới · ${stamp}`, noi_dung: `Đã chia sẻ hướng dẫn kiểm tra biểu mẫu trong mục Tệp. Lượt mô phỏng ${stamp}.`, thoi_gian_nhan, da_doc: false};
}
export function conflictFixture(base: number): Notice {
  const id = `conflict-${crypto.randomUUID()}`;
  const thoi_gian_nhan = new Date(base).toISOString();
  const newDue = new Date(epoch(inputDate(base + 4 * 86400000).slice(0, 10) + 'T18:00')).toISOString();
  return {
    id,
    loai: 'lich',
    khan: false,
    urgency: 'HIGH',
    nguon: 'Zalo',
    nguoi_gui: 'Lớp trưởng Công nghệ Web',
    tieu_de: 'Bài tập 03 · Thiết kế giao diện web (Cập nhật hạn)',
    noi_dung: `Môn Công nghệ Web: Thầy vừa nhắn đổi hạn nộp Bài tập 03 thiết kế giao diện web sang ${formatDate(newDue)} nhé mọi người.`,
    thoi_gian_nhan,
    da_doc: false,
    assignment: {
      tieu_de: 'Thiết kế giao diện trang đăng nhập',
      mon_hoc: 'Công nghệ Web',
      requirements: `Cập nhật từ Zalo: Hạn nộp Bài tập 03 đổi sang ${formatDate(newDue)}.`,
      thoi_gian: newDue,
      nhan: 'bai_tap',
    },
  };
}
export function receive(state: Store, notices: Notice[]): Store {
  const incoming = notices.filter(n => state.enabled.includes(n.nguon) && !state.notices.some(x => x.id === n.id));
  if (!incoming.length) return state;
  let nextNotices = [...state.notices];
  let nextSuggestions = [...state.suggestions];
  let nextConsumed = [...state.consumed];
  let nextConflicts = [...state.pendingConflicts];
  for (const n of incoming) {
    const snapshot: Store = { ...state, notices: nextNotices, suggestions: nextSuggestions, consumed: nextConsumed, pendingConflicts: nextConflicts };
    const detected = detectDeadlineConflict(snapshot, n, Date.parse(n.thoi_gian_nhan) || Date.now());
    nextNotices = [n, ...nextNotices];
    if (detected.hasConflict && detected.conflict) {
      nextConflicts = [detected.conflict, ...nextConflicts];
      if (!nextConsumed.includes(n.id)) nextConsumed = [...nextConsumed, n.id];
    } else if (n.assignment && !nextConsumed.includes(n.id)) {
      nextSuggestions = [...nextSuggestions, { id: `suggestion-${n.id}`, thong_bao_goc_id: n.id, ...n.assignment, nhac_truoc_gio: 1 as const, trang_thai: 'cho_xac_nhan' as const }];
    }
  }
  return {
    ...state,
    notices: nextNotices,
    suggestions: nextSuggestions,
    consumed: nextConsumed,
    pendingConflicts: nextConflicts,
    sources: syncSources(state.enabled, nextNotices, state.sources),
  };
}
export function resolveConflict(
  state: Store,
  conflictId: string,
  resolution: { mode: 'kept_old' | 'used_new' | 'custom'; customDeadline?: string },
  nowMs: number = Date.now(),
): Store {
  const conflict = state.pendingConflicts.find(c => c.id === conflictId);
  if (!conflict) return state;
  const chosenDeadline =
    resolution.mode === 'kept_old'
      ? conflict.oldDeadline
      : resolution.mode === 'used_new'
        ? conflict.newDeadline
        : resolution.customDeadline || conflict.oldDeadline;
  const resolvedAt = new Date(nowMs).toISOString();
  const record: ResolvedConflict = {
    ...conflict,
    status: resolution.mode,
    chosenDeadline,
    resolvedAt,
  };
  const changeEntry = {
    thong_bao_id: conflict.newNoticeId,
    truong: 'thoi_gian',
    gia_tri_cu: conflict.oldDeadline,
    gia_tri_moi: chosenDeadline,
    luc: resolvedAt,
  };
  const shouldUpdate = resolution.mode === 'used_new' || resolution.mode === 'custom';
  const tasks = shouldUpdate
    ? state.tasks.map(t =>
        t.id === conflict.taskId
          ? { ...t, thoi_gian: chosenDeadline, notifiedFor: undefined, reminderReceivedAt: undefined, reminderStage: 0 as const, thay_doi: [...(t.thay_doi || []), changeEntry] }
          : t,
      )
    : state.tasks;
  const suggestions = shouldUpdate
    ? state.suggestions.map(s =>
        s.id === conflict.taskId
          ? { ...s, thoi_gian: chosenDeadline, thay_doi: [...(s.thay_doi || []), changeEntry] }
          : s,
      )
    : state.suggestions;
  return {
    ...state,
    tasks,
    suggestions,
    pendingConflicts: state.pendingConflicts.filter(c => c.id !== conflictId),
    conflictHistory: [record, ...state.conflictHistory],
  };
}
export function channelSampleFixture(source: 'Slack' | 'Messenger', base: number): Notice {
  const id = `channel-${source.toLowerCase()}-${crypto.randomUUID()}`;
  const thoi_gian_nhan = new Date(base).toISOString();
  const stamp = `${timeOnly(thoi_gian_nhan)} · ${id.slice(-4)}`;
  const due = new Date(epoch(inputDate(base + 2 * 86400000).slice(0, 10) + 'T21:00')).toISOString();
  if (source === 'Slack') {
    return {
      id,
      loai: 'lich',
      khan: false,
      urgency: 'NORMAL',
      nguon: 'Slack',
      nguoi_gui: 'Trợ giảng ITSS (#itss-project)',
      tieu_de: `Slack · Nộp báo cáo Sprint 2 · ${stamp}`,
      noi_dung: `Môn ITSS Nhật 2: Các nhóm cập nhật tiến độ Sprint 2 và nộp link bản demo cùng bảng phân công trên kênh #itss-project trước ${formatDate(due)}.\nLưu ý đính kèm kết quả phỏng vấn người dùng lần 2 để trợ giảng nhận xét trước buổi review.`,
      thoi_gian_nhan,
      da_doc: false,
      assignment: {
        tieu_de: `Nộp báo cáo Sprint 2 · ${stamp}`,
        mon_hoc: 'ITSS Nhật 2',
        requirements: `Nộp link demo và kết quả phỏng vấn lần 2 trên Slack trước ${formatDate(due)}.`,
        thoi_gian: due,
        nhan: 'bai_tap',
      },
    };
  }
  return {
    id,
    loai: 'thong_bao_chung',
    khan: false,
    urgency: 'NORMAL',
    nguon: 'Messenger',
    nguoi_gui: 'Nhóm đồ án ITSS',
    tieu_de: `Messenger · Nhắc họp nhóm tối nay · ${stamp}`,
    noi_dung: `Mọi người nhớ xem trước slide thuyết trình nhóm mình vừa gửi trong đoạn chat Messenger nhé, 20:30 tối nay họp online 20 phút để chốt demo.`,
    thoi_gian_nhan,
    da_doc: false,
  };
}
export function startDemo(state: Store, mode: Store['mode'], enabled: Source[]): Store {
  const validEnabled = SOURCES.filter(s => enabled.includes(s));
  const nowIso = new Date(state.createdAt).toISOString();
  const updated: Partial<Record<Source, Partial<SourceState>>> = { ...state.sources };
  for (const id of validEnabled) {
    updated[id] = { ...state.sources[id], lastSyncedAt: state.sources[id]?.lastSyncedAt || nowIso };
  }
  const next: Store = {...state, onboarded: true, mode, enabled: validEnabled, sources: syncSources(validEnabled, state.notices, updated)};
  return receive(next, fixtures(state.createdAt));
}
export function fireReminders(state: Store, now: number): Store {
  let changed = false;
  const tasks = state.tasks.map(t => {
    if (t.trang_thai === 'da_huy' || t.completed) return t;
    const dueMs = epoch(t.thoi_gian);
    if (!Number.isFinite(dueMs) || dueMs < now) return t;
    const schedule = getReminderSchedule(t);
    const stage = currentReminderStage(t);
    let reached = 0;
    for (const at of schedule) {
      if (now >= at) reached++;
    }
    if (reached > stage) {
      changed = true;
      return { ...t, notifiedFor: reminderKey(t), reminderStage: reached as 1 | 2 | 3, reminderReceivedAt: new Date(now).toISOString() };
    }
    return t;
  });
  return changed ? { ...state, tasks } : state;
}
export function sortedTasks(tasks: Task[]) { return [...tasks].sort((a, b) => Number(a.completed) - Number(b.completed) || epoch(a.thoi_gian) - epoch(b.thoi_gian)); }
