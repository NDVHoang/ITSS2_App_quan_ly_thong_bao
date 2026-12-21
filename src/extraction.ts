import { clockOptions, relativeMinutes } from '../server/src/time';
import { epoch, inputDate } from './dates';

export type Assignment = { tieu_de: string; mon_hoc: string; requirements: string; thoi_gian: string; deadlineExcerpt: string; assignmentCode?: string; dia_diem?: string; nhan?: 'bai_tap' | 'thi' | 'buoi_hoc' | 'khac' };
export const normalize = (text: string) => text.normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim();
export function assignmentCode(text: string) {
  const codes = [...text.matchAll(/\b(?:bài\s*(?:tập|thực hành)?|bt|assignment|lab)\s*(?:số\s*)?(\d+[a-z]?)(?!\w)/giu)].map(m=>(/^lab/i.test(m[0]) ? 'lab' : '') + m[1].toLowerCase().replace(/^0+(?=\d)/, ''));
  const unique = [...new Set(codes)];
  // An empty code explicitly means conflicting identifiers; do not fall back to the title.
  return unique.length > 1 ? '' : unique[0];
}

const weekdayNames = ['hai', 'ba', 'tư', 'năm', 'sáu', 'bảy'];
function calendarIn(text: string, receivedAt: string, partialOnly = false) {
  const received = epoch(receivedAt);
  const today = inputDate(received).slice(0, 10);
  const dates = [...text.matchAll(/(?<![\p{L}\d/-])(?:(\d{1,2})\s*[/-]\s*(\d{1,2})(?:\s*[/-]\s*(\d+))?|ngày\s*(\d{1,2})(?:\s*tháng\s*(\d{1,2})(?:\s*năm\s*(\d+))?)?)(?![\p{L}\d/-])/giu)];
  const relative = [...text.matchAll(/(?<!\p{L})(hôm nay|(?:sáng|trưa|chiều|tối|đêm)\s+nay|ngày mai|mai|ngày kia)(?!\p{L})/giu)];
  const weekdays = [...text.matchAll(/(?<![\p{L}\d])(?:thứ\s*([2-7]|hai|ba|tư|năm|sáu|bảy)|t([2-7])|chủ\s*nhật|cn)(?:\s*tuần\s*(này|sau|tới))?(?![\p{L}\d])/giu)];
  if (dates.length + relative.length + weekdays.length !== 1) return '';
  if (dates.length) {
    const [, d, m, y, day, month, year] = dates[0];
    if (!(m || month)) return '';
    const md = `${(m || month).padStart(2, '0')}-${(d || day).padStart(2, '0')}`;
    if (partialOnly) return y || year ? '' : md;
    return y || year ? `${y || year}-${md}` : '';
  }
  if (partialOnly || !today) return '';
  if (relative.length) {
    const day = normalize(relative[0][1]);
    return inputDate(received + (day.endsWith(' nay') ? 0 : day === 'ngày kia' ? 2 : 1) * 86400000).slice(0, 10);
  }
  const [, name, short, week] = weekdays[0];
  const target = name || short;
  const index = !target ? 6 : Number(target) ? Number(target) - 2 : weekdayNames.indexOf(normalize(target));
  const mondayIndex = (new Date(today).getUTCDay() + 6) % 7;
  const diff = index - mondayIndex;
  const days = !week ? (diff + 7) % 7 : normalize(week) === 'này' ? diff : diff + 7;
  return inputDate(received + days * 86400000).slice(0, 10);
}

function clockIn(text: string) {
  const clocks = clockOptions(text);
  return clocks.length === 1 ? clocks[0] : '';
}

export function timeChoices(text:string, receivedAt:string) {
  const clocks = clockOptions(text);
  if (clocks.length !== 2) return [];
  const date = calendarIn(text,receivedAt);
  return clocks.map(clock=>({clock, date: Number.isFinite(epoch(`${date}T${clock}`)) ? date : ''}));
}

export function eventTime(text:string, receivedAt:string) {
  const minutes = relativeMinutes(text);
  const ms = minutes === undefined ? epoch(`${calendarIn(text,receivedAt)}T${clockIn(text)}`) : epoch(receivedAt)+minutes*60000;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
}

// Only for an explicit confirmation action; never populate Assignment.thoi_gian from this.
export function suggestDeadline(excerpt: string, receivedAt: string): string {
  const received = epoch(receivedAt);
  const md = calendarIn(excerpt, receivedAt, true);
  const clock = clockIn(excerpt);
  if (!Number.isFinite(received) || !md || !clock) return '';
  const year = Number(inputDate(received).slice(0, 4));
  // A leap day can be eight years away across a non-leap century.
  for (let y = year; y <= year + 8; y++) {
    const ms = epoch(`${y}-${md}T${clock}`);
    if (ms >= received) return new Date(ms).toISOString();
  }
  return '';
}

export function deadlineIn(text: string, receivedAt: string): {deadlineExcerpt: string; thoi_gian: string} {
  const marker = /(?<!\p{L})(?:gia\s+hạn|hạn(?:\s*(?:chót|nộp))?|deadline|nộp(?=[^.!?\n;]*?(?:trước|chậm nhất|vào|lúc|đến|ngày|thứ|tuần|hôm nay|mai|sau [0-9]|phút nữa|lát nữa|t[íý] nữa|chút nữa|\d+h|\d+:\d|:)))(?!\p{L})/iu;
  const clauses = text.normalize('NFC').split(/[;!?]|\.(?!\d)|\n(?![ \t]*(?:\d|ngày|lúc|thứ|hôm|mai|trước))/u);
  const result = {deadlineExcerpt: '', thoi_gian: ''};
  for (const clause of clauses) {
    const match = marker.exec(clause);
    if (!match) continue;
    const excerpt = clause.slice(match.index).split(/(?:ngày\s+)?(?:giao|đăng|phát|ra đề)(?!\p{L})/iu)[0].trim();
    if (!result.deadlineExcerpt || (!/\d/.test(result.deadlineExcerpt) && /\d/.test(excerpt)) ||
        (calendarIn(excerpt, receivedAt, true) && clockIn(excerpt)) || clockOptions(excerpt).length === 2) result.deadlineExcerpt = excerpt;
    const iso = /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?(?![\w.:+-])/.exec(excerpt);
    const value = iso?.[0] ?? eventTime(excerpt, receivedAt);
    const ms = epoch(value);
    if (Number.isFinite(ms)) return {deadlineExcerpt: excerpt, thoi_gian: new Date(ms).toISOString()};
  }
  return result;
}

export function extractAssignment(notice: {tieu_de: string; noi_dung: string; thoi_gian_nhan: string}): Assignment | undefined {
  const text = `${notice.tieu_de}\n${notice.noi_dung}`.normalize('NFC');
  const work = /bài\s*(?:tập|thực hành|đọc)|assignment|\bbt\s*\d|đọc\s+bài|làm\s+bài|nộp\s+bài|báo cáo|đồ án|tiểu luận|\b(?:lab|slide)\b/iu.test(text);
  const action = /(?:nộp|hoàn thành|hãy làm|yêu cầu|giao bài|bài tập.*giao ngày|deadline|hạn chót|gia hạn)/iu.test(text);
  if (!work || !action || /không (?:có |phải |cần )?(?:bài tập|nộp)|chưa giao bài/iu.test(text)) return;
  const code = /\b(?:IT|MI|JP|EM|ET|EE|ME|PH|SSH)\d{4}\b/iu.exec(text);
  const namedCourse = /(?:môn(?: học)?|học phần|lớp)(?:[ \t]*[:：][ \t]*|[ \t]+)([^:：\n.,;·]+?)(?=\s+(?:trước|hạn|deadline|nộp|vào|ngày|thứ|lúc|bài tập)|[:：\n.,;·]|$)/iu.exec(text)?.[1]?.trim();
  const prefix = /^([^·:–-]{2,40})[·:]/u.exec(notice.tieu_de)?.[1].trim();
  const course = code?.[0].toUpperCase() || namedCourse || (prefix && !/^(?:bài|thông báo|deadline|nhắc|nộp|hạn|lab)/iu.test(prefix) ? prefix : '');
  const title = notice.tieu_de.trim();
  const task = title && title !== 'Thông báo tự nhập' ? title : notice.noi_dung.trim().split(/[\n.!?]/)[0].slice(0, 80);
  return {tieu_de: task, mon_hoc: course, requirements: notice.noi_dung, ...deadlineIn(text, notice.thoi_gian_nhan), assignmentCode: assignmentCode(text), nhan: 'bai_tap'};
}
