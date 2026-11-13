export const SOURCES = ['Teams', 'Gmail', 'Zalo', 'eHust'] as const;
export type Source = typeof SOURCES[number];
export type Notice = { id: string; source: Source; title: string; body: string; receivedAt: string; read: boolean; sender?: string; oldInfo?: string; newInfo?: string; assignment?: { title: string; course: string; requirements: string; deadline: string } };
export type Suggestion = { id: string; noticeId: string; title: string; course: string; requirements: string; deadline: string; reminder: number };
export type Task = Suggestion & { completed: boolean; notifiedFor?: string; reminderReceivedAt?: string };
export type Store = { version: 1; onboarded: boolean; mode: 'demo' | 'custom'; enabled: Source[]; notices: Notice[]; suggestions: Suggestion[]; tasks: Task[]; consumed: string[]; clockOffset: number; createdAt: number };
export const STORAGE_KEY = 'nhip-hoc-mvp-v1';
export const epoch = (value: string) => Date.parse(value + ':00+07:00');
export function inputDate(ms: number) { return new Date(ms + 7 * 3600000).toISOString().slice(0, 16); }
export function formatDate(value: string | number) { const ms = typeof value === 'number' ? value : epoch(value); return Number.isFinite(ms) ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(ms) : 'Chưa xác định'; }
export function timeOnly(value: string) { return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }).format(new Date(value)); }
export const reminderTime = (task: Suggestion) => epoch(task.deadline) - task.reminder * 3600000;
export const reminderKey = (task: Suggestion) => `${task.deadline}/${task.reminder}`;
export function isUrgent(body: string) { return /đổi phòng|đổi giờ|hủy buổi học/i.test(body); }
export function createStore(): Store { return {version: 1, onboarded: false, mode: 'demo', enabled: [...SOURCES], notices: [], suggestions: [], tasks: [], consumed: [], clockOffset: 0, createdAt: Date.now()}; }
export function loadStore(): Store { try { const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); if (data?.version === 1 && Array.isArray(data.tasks) && Array.isArray(data.notices) && Array.isArray(data.suggestions) && Array.isArray(data.enabled) && Array.isArray(data.consumed)) return data; } catch { /* A fresh demo also works when storage is unavailable. */ } return createStore(); }
export function fixtures(base: number): Notice[] {
  const deadline = inputDate(base + 2 * 86400000).slice(0, 10) + 'T23:59';
  const receivedAt = new Date(base).toISOString();
  return [
    { id: 'web-assignment', source: 'Teams', title: 'Bài tập 03 · Thiết kế giao diện web', body: `Môn Công nghệ Web: Thiết kế giao diện trang đăng nhập responsive bằng HTML/CSS. Nộp mã nguồn và ảnh chụp trên Teams trước ${formatDate(deadline)}.`, receivedAt, read: false, assignment: {title: 'Thiết kế giao diện trang đăng nhập', course: 'Công nghệ Web', requirements: 'Thiết kế giao diện responsive bằng HTML/CSS. Nộp mã nguồn và ảnh chụp kết quả trên Teams.', deadline} },
    { id: 'unclear-assignment', source: 'Gmail', title: 'Chuẩn bị bài đọc cho buổi tới', body: 'Môn Tiếng Nhật: Đọc bài 12, ghi lại 10 từ mới và nộp trước buổi học sau.', receivedAt, read: false, assignment: {title: 'Đọc bài 12 và ghi lại 10 từ mới', course: 'Tiếng Nhật', requirements: 'Đọc bài 12 và ghi lại 10 từ mới. Thông báo gốc ghi: “nộp trước buổi học sau”. Hãy xác nhận hạn nộp.', deadline: ''} },
    { id: 'zalo-regular', source: 'Zalo', title: 'Tài liệu ôn tập đã có trong nhóm', body: 'Nhóm lớp đã chia sẻ slide ôn tập tuần này. Mọi người xem trong mục Tệp khi thuận tiện nhé.', receivedAt, read: false },
    { id: 'ehust-regular', source: 'eHust', title: 'Lịch đăng ký học phần học kỳ tới', body: 'Sinh viên có thể xem kế hoạch đăng ký học phần học kỳ tới trên cổng đào tạo.', receivedAt, read: true },
  ];
}
export function urgentFixture(base: number): Notice { return {id: 'urgent-room', source: 'Teams', sender: 'Giảng viên Công nghệ Web', title: 'Công nghệ Web · Đổi phòng học', body: 'Lớp Công nghệ Web sắp bắt đầu, đổi phòng từ D3-301 sang D5-402. Giờ học giữ nguyên.', oldInfo: 'D3-301', newInfo: 'D5-402', receivedAt: new Date(base).toISOString(), read: false}; }
export function simulationFixture(kind: 'regular' | 'assignment' | 'urgent', base: number): Notice {
  const id = `simulation-${crypto.randomUUID()}`;
  const receivedAt = new Date(base).toISOString();
  const stamp = `${timeOnly(receivedAt)} · ${id.slice(-6)}`;
  const sender = 'Giảng viên Công nghệ Web';
  if (kind === 'urgent') return {...urgentFixture(base), id, title: `Đổi giờ thực hành · ${stamp}`, body: `Đổi giờ buổi thực hành từ 7:00 sang 9:00, phòng D5-402. Lượt mô phỏng ${stamp}.`, oldInfo: undefined, newInfo: undefined};
  if (kind === 'assignment') {
    const deadline = inputDate(base + 3 * 86400000);
    const title = `Bài thực hành · Kiểm tra biểu mẫu · ${stamp}`;
    const requirements = `Kiểm tra biểu mẫu đăng ký và ghi lại ba lỗi cần sửa. Lượt mô phỏng ${stamp}.`;
    return {id, source: 'Teams', sender, title, body: `${requirements} Nộp trước ${formatDate(deadline)}.`, receivedAt, read: false, assignment: {title, course: 'Công nghệ Web', requirements, deadline}};
  }
  return {id, source: 'Teams', sender, title: `Tài liệu thực hành mới · ${stamp}`, body: `Đã chia sẻ hướng dẫn kiểm tra biểu mẫu trong mục Tệp. Lượt mô phỏng ${stamp}.`, receivedAt, read: false};
}
export function receive(state: Store, notices: Notice[]): Store {
  const incoming = notices.filter(n => state.enabled.includes(n.source) && !state.notices.some(x => x.id === n.id));
  if (!incoming.length) return state;
  const suggestions = incoming.filter(n => n.assignment && !state.consumed.includes(n.id)).map(n => ({id: `suggestion-${n.id}`, noticeId: n.id, ...n.assignment!, reminder: 1}));
  return {...state, notices: [...incoming, ...state.notices], suggestions: [...state.suggestions, ...suggestions]};
}
export function startDemo(state: Store, mode: Store['mode'], enabled: Source[]): Store {
  return receive({...state, onboarded: true, mode, enabled}, fixtures(state.createdAt));
}
export function fireReminders(state: Store, now: number): Store {
  let changed = false;
  const tasks = state.tasks.map(t => { if (!t.completed && now >= reminderTime(t) && t.notifiedFor !== reminderKey(t)) { changed = true; return {...t, notifiedFor: reminderKey(t), reminderReceivedAt: new Date(now).toISOString()}; } return t; });
  return changed ? {...state, tasks} : state;
}
export function sortedTasks(tasks: Task[]) { return [...tasks].sort((a, b) => Number(a.completed) - Number(b.completed) || epoch(a.deadline) - epoch(b.deadline)); }
