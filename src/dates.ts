// All wall-clock inputs without an offset are Vietnam time, regardless of browser timezone.
export function epoch(value: string): number {
  if (!value) return NaN;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if (!match) return NaN;
  const [, y, m, d, h, min, sec = '0', , zone] = match;
  const day = new Date(Date.UTC(+y, +m - 1, +d));
  if (day.getUTCFullYear() !== +y || day.getUTCMonth() !== +m - 1 || day.getUTCDate() !== +d || +h > 23 || +min > 59 || +sec > 59) return NaN;
  if (zone && zone !== 'Z' && (+zone.slice(1, 3) > 23 || +zone.slice(4) > 59)) return NaN;
  return Date.parse(value + (zone ? '' : '+07:00'));
}
export function ictTimestamp(ms: number) {
  return new Date(ms + 7 * 3600000).toISOString().replace('Z', '+07:00');
}
export function inputDate(ms: number) { return Number.isFinite(ms) ? ictTimestamp(ms).slice(0, 16) : ''; }
export function formatDate(value: string | number) {
  const ms = typeof value === 'number' ? value : epoch(value);
  return Number.isFinite(ms) ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(ms) : 'Chưa xác định';
}
export function timeOnly(value: string) {
  return Number.isFinite(epoch(value)) ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }).format(epoch(value)) : 'Chưa xác định';
}
export function sourceTime(value?: string) {
  if (!value || !Number.isFinite(epoch(value))) return 'Chưa nhận';
  const date = inputDate(epoch(value));
  return `${date.slice(11, 16)} ${date.slice(8, 10)}/${date.slice(5, 7)}`;
}
export function formatCountdown(dueIso: string, nowMs: number): { text: string; overdue: boolean } {
  const dueMs = epoch(dueIso);
  if (!Number.isFinite(dueMs)) return { text: 'Chưa xác định', overdue: false };
  const diff = dueMs - nowMs;
  if (diff <= 0) return { text: 'Quá hạn', overdue: true };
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
