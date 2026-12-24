import { imminent, relativeMinutes } from '../server/src/time';
export const SOURCES = ['Teams', 'Gmail', 'Zalo', 'eHust'] as const;
export type Source = typeof SOURCES[number];
import type { ThongBao, LichHen } from '../server/src/schemas/model';
export type { ThongBao, LichHen } from '../server/src/schemas/model';
import { epoch, inputDate, formatDate, timeOnly, ictTimestamp } from './dates';
import { assignmentCode, deadlineIn, normalize } from './extraction';
import type { Assignment } from './extraction';
import type { NoticeSummary } from './summarizer';
export { epoch, inputDate, formatDate, timeOnly, sourceTime } from './dates';
export type Notice = ThongBao & { canh_bao_ai?: string; oldInfo?: string; newInfo?: string; changeField?: 'dia_diem' | 'thoi_gian' | 'trang_thai'; assignment?: Omit<Assignment, 'deadlineExcerpt'> & {deadlineExcerpt?: string} };
export const REMINDER_HOURS = [0.5,1,2,8,24] as const;
export type Priority = 'low' | 'medium' | 'high';
export type Suggestion = Omit<LichHen,'nhac_truoc_gio'> & { nhac_truoc_gio: 0.5 | LichHen['nhac_truoc_gio']; priority?: Priority; mon_hoc: string; requirements: string; deadlineExcerpt?: string; assignmentCode?: string; repeatReminder?: boolean; deadlineNoticeId?: string };
export type Delivery = {key: string; round: number; scheduledAt: string; firedAt: string};
export type Task = Suggestion & { completed: boolean; notifiedFor?: string; reminderReceivedAt?: string; deadlineVersion?: number; reminderDeliveries?: Delivery[]; reminderStoppedFor?: string };
export type Conflict = {
  id: string; taskId: string; noticeId: string; oldDeadlineNoticeId?: string;
  oldDeadline: string; newDeadline: string; excerpt: string; status: 'pending' | 'kept' | 'accepted' | 'custom';
  // Only an explicit choice has a timestamp. Older and automatically closed conflicts do not.
  confirmedAt?: string; resultingDeadline?: string; previousExcerpt?: string;
};
export type Decision = Conflict & {
  status: 'kept' | 'accepted' | 'custom'; confirmedAt: string; resultingDeadline: string; oldDeadlineNoticeId: string;
};
export function decisionHistory(conflicts: Conflict[], taskId: string): Decision[] {
  return conflicts.filter((c): c is Decision =>
    c.taskId === taskId && (c.status === 'kept' || c.status === 'accepted' || c.status === 'custom') &&
    !!c.oldDeadlineNoticeId && !!c.confirmedAt && typeof c.resultingDeadline === 'string'
  ).reverse();
}
export type Update = {id: string; field: 'dia_diem' | 'thoi_gian' | 'trang_thai'; value: string};
export type Store = { version: 2; summaryCache: Record<string, NoticeSummary>; onboarded: boolean; mode: 'demo' | 'custom'; enabled: Source[]; permissions: Source[]; soundEnabled: boolean; vibrationEnabled: boolean; alertedIds: string[]; conflicts: Conflict[]; notices: Notice[]; suggestions: Suggestion[]; tasks: Task[]; consumed: string[]; clockOffset: number; createdAt: number };
export const STORAGE_KEY = 'nhip-hoc-mvp-v2';
export const reminderTime = (task: Suggestion) => epoch(task.thoi_gian) - task.nhac_truoc_gio * 3600000;
export const reminderKey = (task: Suggestion & {deadlineVersion?: number}) => `${epoch(task.thoi_gian)}/${task.deadlineVersion || 0}`;
export function scheduleChange(text:string) {
  return /đổi phòng|đổi giờ|hủy (?:buổi )?học|nghỉ học/iu.test(text) && !/(?:không|chưa) (?:có |phải |cần )?(?:đổi|hủy|nghỉ)/iu.test(text);
}
export function isUrgent(text: string) {
  return normalize(text).split(/[.!;]+/u).some(part=>{
    if (/\?|không (?:cần|phải|có)|tuần (?:sau|tới)|tháng (?:sau|tới)/u.test(part)) return false;
    if (scheduleChange(part)) return true;
    const minutes = relativeMinutes(part);
    return (imminent(part) || (minutes !== undefined && minutes <= 1440)) &&
      /(?<!\p{L})(?:bắt đầu|vào lớp|giờ học|học bù|học online|họp|kiểm tra|thi|điểm danh|nộp|đóng cổng|tập trung|thuyết trình|hết hạn)(?!\p{L})/u.test(part);
  });
}
export function createStore(): Store { return {version: 2, summaryCache:{}, onboarded: false, mode: 'demo', enabled: [...SOURCES], permissions: [], soundEnabled: false, vibrationEnabled: true, alertedIds: [], conflicts: [], notices: [], suggestions: [], tasks: [], consumed: [], clockOffset: 0, createdAt: Date.now()}; }
export { loadStore } from './storage';
export function lastReceived(state: Store, source: Source) {
  return state.notices.filter(n => n.nguon === source).sort((a,b) => epoch(b.thoi_gian_nhan)-epoch(a.thoi_gian_nhan))[0]?.thoi_gian_nhan;
}
export function fixtures(base: number): Notice[] {
  const thoi_gian = new Date(epoch(inputDate(base + 2 * 86400000).slice(0, 10) + 'T23:59')).toISOString();
  const thoi_gian_nhan = new Date(base).toISOString();
  return [
    { id: 'web-assignment', nguoi_gui: 'Giảng viên Công nghệ Web', loai: 'lich', khan: false, nguon: 'Teams', tieu_de: 'Bài tập 03 · Thiết kế giao diện web', noi_dung: `Môn Công nghệ Web: Sinh viên thực hiện Bài tập 03 thiết kế giao diện trang đăng nhập responsive bằng HTML/CSS thuần (không dùng framework bên ngoài).\nYêu cầu hiển thị chuẩn trên cả màn hình máy tính (1440px) và điện thoại (390px), có kiểm tra hợp lệ ô email/mật khẩu.\nNộp mã nguồn nén .zip kèm 2 ảnh chụp màn hình trên kênh Teams trước ${formatDate(thoi_gian)}. Lưu ý không nhận bài nộp muộn quá 15 phút.`, thoi_gian_nhan, da_doc: false, assignment: {tieu_de: 'Thiết kế giao diện trang đăng nhập', mon_hoc: 'Công nghệ Web', requirements: 'Thiết kế giao diện responsive bằng HTML/CSS. Nộp mã nguồn và ảnh chụp kết quả trên Teams.', thoi_gian} },
    { id: 'unclear-assignment', nguoi_gui: 'Giảng viên Tiếng Nhật', loai: 'lich', khan: false, nguon: 'Gmail', tieu_de: 'Chuẩn bị bài đọc cho buổi tới', noi_dung: `Môn Tiếng Nhật: Để chuẩn bị tốt cho tiết luyện đọc và hội thoại tuần tới, sinh viên đọc kỹ Bài 12 trong giáo trình Minna no Nihongo, gạch chân các mẫu ngữ pháp mới.\nGhi lại ít nhất 10 từ mới kèm nghĩa tiếng Việt và 1 câu ví dụ tự đặt cho mỗi từ vào vở bài tập hoặc file PDF.\nSinh viên nộp trước buổi học sau để giảng viên chấm điểm chuyên cần và gọi trình bày trên lớp.`, thoi_gian_nhan, da_doc: false, assignment: {tieu_de: 'Đọc bài 12 và ghi lại 10 từ mới', mon_hoc: 'Tiếng Nhật', requirements: 'Đọc bài 12 và ghi lại 10 từ mới. Thông báo gốc ghi: “nộp trước buổi học sau”. Hãy xác nhận hạn nộp.', thoi_gian: '', deadlineExcerpt: 'nộp trước buổi học sau'} },
    { id: 'zalo-regular', nguoi_gui: '', loai: 'thong_bao_chung', khan: false, nguon: 'Zalo', tieu_de: 'Tài liệu ôn tập đã có trong nhóm', noi_dung: 'Nhóm lớp đã chia sẻ slide ôn tập tuần này. Mọi người xem trong mục Tệp khi thuận tiện nhé.', thoi_gian_nhan, da_doc: false },
    { id: 'ehust-regular', nguoi_gui: '', loai: 'thong_bao_chung', khan: false, nguon: 'eHust', tieu_de: 'Lịch đăng ký học phần học kỳ tới', noi_dung: 'Sinh viên có thể xem kế hoạch đăng ký học phần học kỳ tới trên cổng đào tạo.', thoi_gian_nhan, da_doc: true },
  ];
}
export function urgentFixture(base: number): Notice { return {id: 'urgent-room', loai: 'thay_doi_lich', khan: true, nguon: 'Teams', nguoi_gui: 'Giảng viên Công nghệ Web', tieu_de: 'Công nghệ Web · Đổi phòng học', noi_dung: 'Lớp Công nghệ Web sắp bắt đầu, đổi phòng từ D3-301 sang D5-402. Giờ học giữ nguyên.', oldInfo: 'D3-301', newInfo: 'D5-402', thoi_gian_nhan: new Date(base).toISOString(), da_doc: false}; }
export function simulateConflict(state: Store, now: number): Store {
  const target = [...state.tasks, ...state.suggestions].find(t => t.thong_bao_goc_id === 'web-assignment' &&
    t.trang_thai !== 'da_huy' && !('completed' in t && t.completed));
  if (!target || !state.enabled.includes('Zalo')) return state;
  const reviews = state.conflicts.filter(c=>c.taskId===target.id && c.oldDeadline===target.thoi_gian);
  if (reviews.some(c=>c.status==='pending')) return state;
  const last = reviews.reduce((ms,c)=>Math.max(ms,epoch(c.newDeadline) || 0), now);
  const due = new Date(Math.max(epoch(target.thoi_gian) || now, last) + 86400000).toISOString();
  const body = `Bài tập 03 môn Công nghệ Web đổi hạn nộp sang ${formatDate(due)}.`;
  const notice: Notice = {
    id:`conflict-${crypto.randomUUID()}`, nguon:'Zalo', nguoi_gui:'Lớp trưởng Công nghệ Web',
    tieu_de:'Bài tập 03 · Đổi hạn nộp', noi_dung:body, loai:'lich', khan:false,
    thoi_gian_nhan:new Date(now).toISOString(), da_doc:false, lich_id:target.id,
  };
  return receiveClassified(state,notice,{id:target.id,field:'thoi_gian',value:due});
}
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
    return {id, loai: 'lich', khan: false, nguon: 'Teams', nguoi_gui, tieu_de, noi_dung: `${requirements} Nộp trước ${formatDate(thoi_gian)}.`, thoi_gian_nhan, da_doc: false, assignment: {tieu_de, mon_hoc: 'Công nghệ Web', requirements, thoi_gian}};
  }
  return {id, loai: 'thong_bao_chung', khan: false, nguon: 'Teams', nguoi_gui, tieu_de: `Tài liệu thực hành mới · ${stamp}`, noi_dung: `Đã chia sẻ hướng dẫn kiểm tra biểu mẫu trong mục Tệp. Lượt mô phỏng ${stamp}.`, thoi_gian_nhan, da_doc: false};
}
function matchTask(state: Store, notice: Notice): Task | undefined {
  if (notice.lich_id) return state.tasks.find(t => t.id === notice.lich_id && t.trang_thai !== 'da_huy' && !t.completed);
  const a = notice.assignment;
  if (!a?.mon_hoc.trim()) return;
  const code = a.assignmentCode ?? assignmentCode(a.tieu_de);
  if (!code) return;
  const matches = state.tasks.filter(t => t.trang_thai !== 'da_huy' && !t.completed && normalize(t.mon_hoc) === normalize(a.mon_hoc) && (t.assignmentCode ?? assignmentCode(t.tieu_de)) === code);
  return matches.length === 1 ? matches[0] : undefined;
}
function queueConflict(state: Store, task: Suggestion & {deadlineVersion?:number}, notice: Notice, value: string, excerpt: string): Store {
  const proposed = Number.isFinite(epoch(value)) ? new Date(epoch(value)).toISOString() : '';
  if (proposed && epoch(task.thoi_gian) === epoch(proposed)) return state;
  // Re-delivery with a different notification ID must not reopen an already decided proposal.
  const id = `conflict/${task.id}/${reminderKey(task)}/${proposed || normalize(excerpt)}`;
  if (state.conflicts.some(c => c.id === id)) return state;
  return {...state, conflicts: [...state.conflicts, {id, taskId:task.id, noticeId:notice.id, oldDeadlineNoticeId:task.deadlineNoticeId || task.thong_bao_goc_id, oldDeadline:task.thoi_gian, newDeadline:proposed, excerpt, status:'pending'}]};
}
export function receive(state: Store, notices: Notice[]): Store {
  let next = state;
  for (const notice of notices) {
    if (!next.enabled.includes(notice.nguon) || next.notices.some(n => n.id === notice.id)) continue;
    next = {...next, notices:[notice, ...next.notices]};
    if (!notice.assignment || next.consumed.includes(notice.id)) continue;
    const target = matchTask(next, notice);
    if (target) {
      next = queueConflict(next, target, notice, notice.assignment.thoi_gian, notice.assignment.deadlineExcerpt || notice.noi_dung);
      continue;
    }
    next = {...next, suggestions:[...next.suggestions, {id:`suggestion-${notice.id}`, thong_bao_goc_id:notice.id, ...notice.assignment, deadlineExcerpt:notice.assignment.deadlineExcerpt ?? deadlineIn(notice.noi_dung, notice.thoi_gian_nhan).deadlineExcerpt, assignmentCode:notice.assignment.assignmentCode ?? assignmentCode(notice.tieu_de), nhac_truoc_gio:1, repeatReminder:false, trang_thai:'cho_xac_nhan'}]};
  }
  return next;
}
export function receiveClassified(state: Store, notice: Notice, change?: Update): Store {
  if (!state.enabled.includes(notice.nguon) || state.notices.some(n => n.id === notice.id)) return state;
  if (!change) return receive(state, [notice]);
  const target = [...state.tasks, ...state.suggestions].find(t => t.id === change.id);
  if (!target) return receive(state, [{...notice, canh_bao_ai:notice.canh_bao_ai || 'Không tìm thấy nhiệm vụ để đối chiếu. Hạn đã lưu được giữ nguyên.'}]);
  const incoming = {...notice, lich_id:target.id, changeField:change.field, oldInfo:target[change.field] || 'Chưa xác định', newInfo:change.value};
  let next = receive(state, [{...incoming, assignment:undefined}]);
  if (change.field === 'thoi_gian') {
    // Even AI-linked changes require confirmation; unresolved deadlines never overwrite a saved one.
    return queueConflict(next, target, incoming, change.value, notice.assignment?.deadlineExcerpt || notice.noi_dung);
  }
  const update = <T extends Suggestion>(item:T):T => item.id !== change.id ? item : {...item, [change.field]:change.value, thay_doi:[...(item.thay_doi || []), {thong_bao_id:notice.id, truong:change.field, gia_tri_cu:item[change.field] || '', gia_tri_moi:change.value, luc:notice.thoi_gian_nhan}]};
  next = {...next, tasks:next.tasks.map(update), suggestions:next.suggestions.map(update)};
  return next;
}
function pastHistorySeed(base: number): { notices: Notice[]; tasks: Task[]; consumed: string[] } {
  const vnAt = (dayOffset: number, hhmm: string) =>
    new Date(epoch(`${inputDate(base + dayOffset * 86400000).slice(0, 10)}T${hhmm}`)).toISOString();

  const osDue = vnAt(-2, '23:59');
  const dbDue = vnAt(-1, '20:00');
  const jpDue = vnAt(-3, '18:00');

  const notices: Notice[] = [
    {
      id: 'past-db-report',
      nguon: 'Gmail',
      nguoi_gui: 'Giảng viên Cơ sở dữ liệu',
      tieu_de: 'Báo cáo thiết kế ERD và chuẩn hóa 3NF',
      noi_dung: `Môn Cơ sở dữ liệu: Sinh viên nộp báo cáo thiết kế sơ đồ ERD và chuẩn hóa lược đồ quan hệ đến dạng chuẩn 3NF trước ${formatDate(dbDue)}.`,
      thoi_gian_nhan: vnAt(-3, '14:20'),
      da_doc: true,
      loai: 'lich',
      khan: false,
      assignment: {
        tieu_de: 'Báo cáo thiết kế ERD và chuẩn hóa 3NF',
        mon_hoc: 'Cơ sở dữ liệu',
        requirements: 'Thiết kế sơ đồ ERD và chuẩn hóa lược đồ quan hệ đến dạng chuẩn 3NF.',
        thoi_gian: dbDue,
      },
    },
    {
      id: 'past-zalo-slides',
      nguon: 'Zalo',
      nguoi_gui: 'Lớp trưởng CNTT',
      tieu_de: 'Tài liệu ôn tập giữa kỳ Hệ điều hành',
      noi_dung: 'Nhóm lớp đã tổng hợp bộ slide và đề ôn tập giữa kỳ môn Hệ điều hành trong mục Tệp. Mọi người tải về xem trước nhé.',
      thoi_gian_nhan: vnAt(-2, '09:15'),
      da_doc: true,
      loai: 'thong_bao_chung',
      khan: false,
    },
    {
      id: 'past-os-lab',
      nguon: 'Teams',
      nguoi_gui: 'Giảng viên Hệ điều hành',
      tieu_de: 'Lab 02 · Mô phỏng lập lịch tiến trình CPU',
      noi_dung: `Môn Hệ điều hành: Hoàn thành Lab 02 mô phỏng thuật toán Round Robin và SJF, nộp mã nguồn kèm báo cáo trên Teams trước ${formatDate(osDue)}.`,
      thoi_gian_nhan: vnAt(-4, '10:30'),
      da_doc: true,
      loai: 'lich',
      khan: false,
      assignment: {
        tieu_de: 'Lab 02 · Mô phỏng lập lịch tiến trình CPU',
        mon_hoc: 'Hệ điều hành',
        requirements: 'Mô phỏng thuật toán Round Robin và SJF, nộp mã nguồn kèm báo cáo trên Teams.',
        thoi_gian: osDue,
        assignmentCode: 'lab2',
      },
    },
    {
      id: 'past-ehust-tuition',
      nguon: 'eHust',
      nguoi_gui: 'Phòng Đào tạo',
      tieu_de: 'Kế hoạch đăng ký học phần học kỳ tới',
      noi_dung: 'Sinh viên xem thời gian mở cổng đăng ký học phần và điều chỉnh lớp học trên cổng đào tạo eHust.',
      thoi_gian_nhan: vnAt(-4, '08:00'),
      da_doc: true,
      loai: 'thong_bao_chung',
      khan: false,
    },
    {
      id: 'past-jp-kanji',
      nguon: 'Gmail',
      nguoi_gui: '佐藤先生',
      tieu_de: 'Bài tập Kanji bài 11',
      noi_dung: `Môn Tiếng Nhật: Hoàn thành phiếu luyện viết Kanji bài 11 và nộp lại trước ${formatDate(jpDue)}.`,
      thoi_gian_nhan: vnAt(-5, '16:10'),
      da_doc: true,
      loai: 'lich',
      khan: false,
      assignment: {
        tieu_de: 'Bài tập Kanji bài 11',
        mon_hoc: 'Tiếng Nhật',
        requirements: 'Hoàn thành phiếu luyện viết Kanji bài 11.',
        thoi_gian: jpDue,
        assignmentCode: '11',
      },
    },
  ];

  const tasks: Task[] = [
    {
      id: 'task-past-db-report',
      thong_bao_goc_id: 'past-db-report',
      tieu_de: 'Báo cáo thiết kế ERD và chuẩn hóa 3NF',
      mon_hoc: 'Cơ sở dữ liệu',
      requirements: 'Thiết kế sơ đồ ERD và chuẩn hóa lược đồ quan hệ đến dạng chuẩn 3NF.',
      thoi_gian: dbDue,
      nhac_truoc_gio: 2,
      priority: 'medium',
      trang_thai: 'da_luu',
      completed: true,
      deadlineVersion: 0,
      reminderDeliveries: [],
    },
    {
      id: 'task-past-os-lab',
      thong_bao_goc_id: 'past-os-lab',
      tieu_de: 'Lab 02 · Mô phỏng lập lịch tiến trình CPU',
      mon_hoc: 'Hệ điều hành',
      requirements: 'Mô phỏng thuật toán Round Robin và SJF, nộp mã nguồn kèm báo cáo trên Teams.',
      thoi_gian: osDue,
      nhac_truoc_gio: 8,
      priority: 'high',
      assignmentCode: 'lab2',
      trang_thai: 'da_luu',
      completed: true,
      deadlineVersion: 0,
      reminderDeliveries: [],
    },
    {
      id: 'task-past-jp-kanji',
      thong_bao_goc_id: 'past-jp-kanji',
      tieu_de: 'Bài tập Kanji bài 11',
      mon_hoc: 'Tiếng Nhật',
      requirements: 'Hoàn thành phiếu luyện viết Kanji bài 11.',
      thoi_gian: jpDue,
      nhac_truoc_gio: 24,
      priority: 'low',
      assignmentCode: '11',
      trang_thai: 'da_luu',
      completed: true,
      deadlineVersion: 0,
      reminderDeliveries: [],
    },
  ];

  return {
    notices,
    tasks,
    consumed: ['past-db-report', 'past-os-lab', 'past-jp-kanji'],
  };
}

export function startDemo(state: Store, mode: Store['mode'], enabled: Source[], _skipFixtures = false): Store {
  void _skipFixtures;
  const next = {...state, onboarded:true, mode, enabled, permissions:[...new Set([...state.permissions,...enabled])]};
  // Setup changes are configuration, not a new delivery of the initial seed.
  if (state.onboarded) return next;
  const seed = pastHistorySeed(state.createdAt);
  const allowedNotices = seed.notices.filter(n => enabled.includes(n.nguon));
  const allowedIds = new Set(allowedNotices.map(n => n.id));
  const allowedTasks = seed.tasks.filter(t => allowedIds.has(t.thong_bao_goc_id));
  return {
    ...next,
    notices: [...allowedNotices, ...next.notices],
    tasks: [...next.tasks, ...allowedTasks],
    consumed: [...new Set([...next.consumed, ...seed.consumed])],
  };
}
export function updateTask<T extends Suggestion>(task:T, draft:Suggestion):T {
  const changed = epoch(task.thoi_gian) !== epoch(draft.thoi_gian);
  // A form may have been open while a reminder fired: preserve live delivery/status fields.
  const {tieu_de,mon_hoc,requirements,thoi_gian,dia_diem,nhac_truoc_gio,repeatReminder,priority,thay_doi,deadlineNoticeId} = draft;
  return {...task, tieu_de,mon_hoc,requirements,thoi_gian,dia_diem,nhac_truoc_gio,repeatReminder,priority,thay_doi,deadlineNoticeId, ...(changed ? {deadlineVersion:((task as Suggestion & {deadlineVersion?: number}).deadlineVersion || 0)+1, notifiedFor:undefined, reminderReceivedAt:undefined, reminderStoppedFor:undefined} : {})};
}
export function saveTask(state: Store, draft: Suggestion, edit: boolean, now: number): Store {
  if (!draft.tieu_de.trim() || !Number.isFinite(epoch(draft.thoi_gian)) || epoch(draft.thoi_gian) <= now || !REMINDER_HOURS.includes(draft.nhac_truoc_gio)) return state;
  const confirmed = {...draft, tieu_de:draft.tieu_de.trim(), thoi_gian:new Date(epoch(draft.thoi_gian)).toISOString()};
  if (edit) {
    const task = state.tasks.find(t => t.id === draft.id && t.thong_bao_goc_id === draft.thong_bao_goc_id);
    if (!task || task.trang_thai === 'da_huy') return state;
    const updated = updateTask(task, {...confirmed, thay_doi:task.thay_doi, deadlineNoticeId:task.deadlineNoticeId});
    return {...state, tasks:state.tasks.map(t => t === task ? updated : t)};
  }
  if (!state.suggestions.some(s => s.id === draft.id && s.thong_bao_goc_id === draft.thong_bao_goc_id && s.trang_thai !== 'da_huy') || state.consumed.includes(draft.thong_bao_goc_id) || state.tasks.some(t => t.thong_bao_goc_id === draft.thong_bao_goc_id)) return state;
  const taskId = `task-${draft.thong_bao_goc_id}`;
  return {...state, suggestions:state.suggestions.filter(s => s.id !== draft.id), consumed:[...new Set([...state.consumed, draft.thong_bao_goc_id])],
    conflicts:state.conflicts.map(c => c.taskId === draft.id ? {...c, taskId} : c),
    tasks:[...state.tasks, {...confirmed, id:taskId, completed:false, trang_thai:'da_luu', deadlineVersion:0, reminderDeliveries:[]}]};
}
export function canChangeDeadline(task:Suggestion | undefined, conflict:Conflict) {
  return !!task && task.trang_thai !== 'da_huy' && !('completed' in task && task.completed) &&
    (task.thoi_gian === conflict.oldDeadline || epoch(task.thoi_gian) === epoch(conflict.oldDeadline));
}
export function resolveConflict(state: Store, id: string, choice: boolean | string, now: number): Store {
  const custom = typeof choice === 'string';
  const accept = choice !== false;
  const conflict = state.conflicts.find(c => c.id === id && c.status === 'pending');
  if (!conflict) return state;
  const task = [...state.tasks, ...state.suggestions].find(t => t.id === conflict.taskId);
  if (!task) return accept ? state : {...state, conflicts:state.conflicts.filter(c => c.id !== id)};
  const chosen = epoch(custom ? choice : conflict.newDeadline);
  if (accept && (!canChangeDeadline(task,conflict) || !Number.isFinite(chosen) || chosen <= now)) return state;

  const oldDeadlineNoticeId = conflict.oldDeadlineNoticeId || task.deadlineNoticeId || task.thong_bao_goc_id;
  const previous = state.notices.find(n => n.id === oldDeadlineNoticeId);
  const decision: Decision = {
    ...conflict, oldDeadlineNoticeId, status: custom ? 'custom' : accept ? 'accepted' : 'kept',
    confirmedAt: ictTimestamp(now), resultingDeadline: accept ? new Date(chosen).toISOString() : task.thoi_gian,
    previousExcerpt: previous?.assignment?.deadlineExcerpt || previous?.noi_dung.slice(0, 300),
  };
  const update = <T extends Suggestion>(t:T):T => t.id !== conflict.taskId || !accept ? t : updateTask(t, {
    ...t, thoi_gian:decision.resultingDeadline, deadlineNoticeId:custom ? oldDeadlineNoticeId : decision.noticeId,
    thay_doi:[...(t.thay_doi || []), {thong_bao_id:decision.noticeId, truong:'thoi_gian',
      gia_tri_cu:t.thoi_gian, gia_tri_moi:decision.resultingDeadline, luc:decision.confirmedAt}],
  });
  // Store the decision in place of its pending comparison, in confirmation order.
  const others = state.conflicts.filter(c => c.id !== id).map((c): Conflict =>
    accept && c.taskId === task.id && c.status === 'pending' ? {...c, status:'kept'} : c);
  return {...state, tasks:state.tasks.map(update), suggestions:state.suggestions.map(update), conflicts:[...others, decision]};
}
export function reminderSchedule(task: Task): {round:number; at:number}[] {
  const first = reminderTime(task), due = epoch(task.thoi_gian), second = due-15*60000;
  if (!Number.isFinite(first) || !Number.isFinite(due)) return [];
  return [{round:1, at:first}, ...(task.repeatReminder && second > first && second < due ? [{round:2, at:second}] : [])];
}
export function pendingReminders(task: Task, now: number) {
  if (task.completed || task.trang_thai === 'da_huy' || now >= epoch(task.thoi_gian) || task.reminderStoppedFor === reminderKey(task)) return [];
  return reminderSchedule(task).filter(r => !(task.reminderDeliveries || []).some(d => d.key === reminderKey(task) && d.round === r.round));
}
export function fireReminders(state: Store, now: number): Store {
  let changed = false;
  const tasks = state.tasks.map(t => {
    const due = pendingReminders(t, now).filter(r => now >= r.at);
    if (!due.length) return t;
    changed = true;
    return {...t, notifiedFor:reminderKey(t), reminderReceivedAt:new Date(now).toISOString(), reminderDeliveries:[...(t.reminderDeliveries || []), ...due.map(r => ({key:reminderKey(t), round:r.round, scheduledAt:new Date(r.at).toISOString(), firedAt:new Date(now).toISOString()}))]};
  });
  return changed ? {...state, tasks} : state;
}
export function sortedTasks(tasks: Task[]) { return [...tasks].sort((a,b) => Number(a.completed)-Number(b.completed) || epoch(a.thoi_gian)-epoch(b.thoi_gian)); }
