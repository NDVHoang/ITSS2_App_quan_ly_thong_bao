import { epoch, inputDate } from './dates';

export type Assignment = { tieu_de: string; mon_hoc: string; requirements: string; thoi_gian: string; deadlineExcerpt: string; assignmentCode?: string; dia_diem?: string; nhan?: 'bai_tap' | 'thi' | 'buoi_hoc' | 'khac' };
export const normalize = (text: string) => text.normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim();
export function assignmentCode(text: string) {
  const codes = [...text.matchAll(/\b(?:bài\s*(?:tập|thực hành)?|bt|assignment)\s*(?:số\s*)?(\d+[a-z]?)(?!\w)/giu)].map(m=>m[1].toLowerCase().replace(/^0+(?=\d)/, ''));
  const unique = [...new Set(codes)];
  // An empty code explicitly means conflicting identifiers; do not fall back to the title.
  return unique.length > 1 ? '' : unique[0];
}
export function deadlineIn(text: string, receivedAt: string): {deadlineExcerpt: string; thoi_gian: string} {
  // Only dates governed by a submission/deadline phrase are eligible. Never use the assignment date.
  const marker = /(?:hạn\s*(?:chót|nộp)?|deadline|nộp[^.!?\n;]*?(?:trước|chậm nhất|vào|lúc|đến|ngày)|nộp\s*:)/iu.exec(text);
  if (!marker) return {deadlineExcerpt: '', thoi_gian: ''};
  const excerpt = text.slice(marker.index).split(/[;!?]|\n\s*\n/)[0].trim();
  const result = {deadlineExcerpt: excerpt, thoi_gian: ''};
  const iso = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?/.exec(excerpt);
  if (iso) return {...result, thoi_gian: Number.isFinite(epoch(iso[0])) ? new Date(epoch(iso[0])).toISOString() : ''};
  // Missing year, date or clock time remains unresolved; no default 23:59 is invented.
  const date = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(excerpt);
  const clock = /\b(\d{1,2})(?::|h|giờ)\s*(\d{2})?\b/iu.exec(excerpt);
  if (!clock) return result;
  let calendar = date ? `${date[3]}-${date[2].padStart(2, '0')}-${date[1].padStart(2, '0')}` : '';
  if (!calendar && /\b(?:hôm nay|ngày mai|mai)\b/iu.test(excerpt) && Number.isFinite(epoch(receivedAt))) {
    calendar = inputDate(epoch(receivedAt) + (/ngày mai|\bmai\b/iu.test(excerpt) ? 86400000 : 0)).slice(0, 10);
  }
  if (!calendar) return result;
  const value = `${calendar}T${clock[1].padStart(2, '0')}:${clock[2] || '00'}`;
  return {...result, thoi_gian: Number.isFinite(epoch(value)) ? new Date(epoch(value)).toISOString() : ''};
}
export function extractAssignment(notice: {tieu_de: string; noi_dung: string; thoi_gian_nhan: string}): Assignment | undefined {
  const text = `${notice.tieu_de}\n${notice.noi_dung}`;
  const work = /bài\s*(?:tập|thực hành)|assignment|\bbt\s*\d|(?:đọc\s+bài|làm\s+bài|báo cáo|đồ án)/iu.test(text);
  const action = /(?:nộp|hoàn thành|hãy làm|yêu cầu|giao bài|deadline|hạn chót)/iu.test(text);
  if (!work || !action || /không (?:có |phải )?(?:bài tập|cần nộp)|chưa giao bài/iu.test(text)) return;
  const course = /(?:môn(?: học)?\s*[:：]?\s*)([^:\n.;]+)(?=[:：\n.;]|$)/iu.exec(text)?.[1]?.trim() || '';
  return {tieu_de: notice.tieu_de.trim(), mon_hoc: course, requirements: notice.noi_dung, ...deadlineIn(text, notice.thoi_gian_nhan), assignmentCode: assignmentCode(text), nhan: 'bai_tap'};
}
