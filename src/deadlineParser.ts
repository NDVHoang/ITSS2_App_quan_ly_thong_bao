import type { Source } from './model';

export type DeadlineParserInput = {
  tieu_de?: string;
  noi_dung: string;
  nguon?: Source;
  now?: number | string | Date;
};

export type ParsedDeadline = {
  isAssignment: boolean;
  taskTitle: string;
  courseName: string;
  rawDeadlineText: string;
  extractedDueDate: string | null;
  isAmbiguous: boolean;
  confidenceScore: number;
};

const VN_OFFSET_MS = 7 * 3600000;

const ASSIGNMENT_KEYWORD_RE =
  /(?:bài\s*tập|nộp\s*bài|nộp\s+trước|nộp\s+vào|nộp\s+slide|nộp\s+báo\s*cáo|nộp\s+lab|hạn\s*nộp|hạn\s*chót|deadline|gia\s*hạn|\blab\b|báo\s*cáo|\bslide\b|đồ\s*án|tiểu\s*luận|bài\s*thực\s*hành|bài\s*đọc)/i;

const DEADLINE_CLAUSE_RE =
  /(?:(?:hạn\s*(?:nộp|chót)|hạn\b|deadline|nộp\s*(?:bài|slide|báo\s*cáo|lab)?\s*(?:trước|vào|chậm\s*nhất(?:\s*là)?)|gia\s*hạn\s*(?:đến|tới|sang)|trước(?:\s+lúc)?)\s*[^.!?\n;]{2,85})/gi;

const VAGUE_DEADLINE_RE =
  /(?:(?:nộp\s*(?:bài\s*)?(?:vào|trước)?|trước|hạn\s*(?:nộp|chót)|deadline)\s*)?(?:tuần\s*(?:sau|tới|này)|buổi\s*học\s*(?:sau|tới|kế\s*tiếp)|cuối\s*tuần(?:\s*(?:này|sau))?|tháng\s*(?:sau|tới)|sớm\s*nhất\s*có\s*thể)/i;

const POSTING_DATE_PREFIX_RE = /(?:giao|đăng|phát|ra\s*đề)\s*(?:vào\s*)?(?:ngày\s*)?$/i;
const POSTING_DATE_PHRASE_RE =
  /(?:giao|đăng|phát|ra\s*đề)\s*(?:bài\s*)?(?:vào\s*)?(?:(?:ngày\s*)?\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?|hôm\s*nay)/gi;

function resolveNowMs(now?: number | string | Date): number {
  if (typeof now === 'number' && Number.isFinite(now)) return now;
  if (now instanceof Date && Number.isFinite(now.getTime())) return now.getTime();
  if (typeof now === 'string') {
    const parsed = Date.parse(now);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function vnParts(ms: number) {
  const d = new Date(ms + VN_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    dow: d.getUTCDay(),
  };
}

function addVnDays(ms: number, days: number) {
  return vnParts(ms + days * 86400000);
}

function toVnIso(year: number, month: number, day: number, hour: number, minute: number): string | null {
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const iso = `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+07:00`;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return null;
  const check = vnParts(parsed);
  if (check.year !== year || check.month !== month || check.day !== day) return null;
  return iso;
}

function extractTime(segment: string): { hour: number; minute: number; text: string } | null {
  const re = /(?<![\p{L}\p{N}-])(\d{1,2})\s*(?::\s*(\d{2})|(?:h|giờ)(?:\s*(\d{2}))?)(?![\p{L}\p{N}])(?:\s*phút)?(?:\s*(sáng|trưa|chiều|tối|đêm|am|pm)(?!\p{L}))?/iu;
  const match = segment.match(re);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? match[3] ?? 0);
  const period = (match[4] || '').toLowerCase();
  if (hour > 23 || minute > 59) return null;
  if ((period === 'chiều' || period === 'tối' || period === 'đêm' || period === 'pm') && hour >= 1 && hour < 12) {
    hour += 12;
  } else if ((period === 'sáng' || period === 'am') && hour === 12) {
    hour = 0;
  }
  return { hour, minute, text: match[0].trim() };
}

function extractDate(segment: string, nowMs: number): { year: number; month: number; day: number; text: string } | null {
  const now = vnParts(nowMs);

  // 1. DD/MM/YYYY, DD-MM-YYYY, DD/MM, or "ngày DD tháng MM (năm YYYY)"
  const explicit =
    segment.match(/(?<![\p{L}\p{N}-])(?:ngày\s*)?(\d{1,2})\s*[/-]\s*(\d{1,2})(?:\s*[/-]\s*(\d{2,4}))?(?![\p{L}\p{N}/-])/iu) ||
    segment.match(/ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})(?:\s*năm\s*(\d{4}))?\b/i);
  if (explicit) {
    const day = Number(explicit[1]);
    const month = Number(explicit[2]);
    let year = explicit[3] ? Number(explicit[3]) : now.year;
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      if (!explicit[3]) {
        const candidateIso = toVnIso(year, month, day, 23, 59);
        if (candidateIso && nowMs - Date.parse(candidateIso) > 60 * 86400000) {
          year += 1;
        }
      }
      if (toVnIso(year, month, day, 12, 0)) {
        return { year, month, day, text: explicit[0].trim() };
      }
    }
  }

  // 2. Day of month only: "ngày 25" (not followed by / - or tháng)
  const dayOnly = segment.match(/\bngày\s*(\d{1,2})\b(?!\s*(?:[/-]|tháng))/i);
  if (dayOnly) {
    const day = Number(dayOnly[1]);
    if (day >= 1 && day <= 31) {
      let year = now.year;
      let month = now.month;
      if (day < now.day) {
        month += 1;
        if (month > 12) {
          month = 1;
          year += 1;
        }
      }
      if (toVnIso(year, month, day, 12, 0)) {
        return { year, month, day, text: dayOnly[0].trim() };
      }
    }
  }

  // 3. Relative day: hôm nay, ngày mai / mai, ngày kia
  const relDay = segment.match(/\b(hôm\s*nay|ngày\s*mai|ngày\s*kia|mai)\b/i);
  if (relDay) {
    const token = relDay[1].toLowerCase().replace(/\s+/g, ' ');
    const offset = token === 'hôm nay' ? 0 : token === 'ngày kia' ? 2 : 1;
    const d = addVnDays(nowMs, offset);
    return { year: d.year, month: d.month, day: d.day, text: relDay[0].trim() };
  }

  // 4. Weekday: thứ 2..7, T2..T7, chủ nhật / CN (+ tuần này / tuần sau / tuần tới)
  const weekday = segment.match(/\b(?:thứ\s*([2-7])|t([2-7])|(chủ\s*nhật|cn))(?:\s*(tuần\s*(?:này|sau|tới)))?\b/i);
  if (weekday) {
    const targetDow = weekday[3] ? 0 : Number(weekday[1] || weekday[2]) - 1;
    const weekMod = (weekday[4] || '').toLowerCase();
    const monIdx = (now.dow + 6) % 7;
    const targetMonIdx = (targetDow + 6) % 7;
    let diff: number;
    if (/tuần\s*(?:sau|tới)/.test(weekMod)) {
      diff = (7 - monIdx) + targetMonIdx;
    } else if (/tuần\s*này/.test(weekMod)) {
      diff = targetMonIdx - monIdx;
    } else {
      diff = (targetDow - now.dow + 7) % 7;
    }
    const d = addVnDays(nowMs, diff);
    return { year: d.year, month: d.month, day: d.day, text: weekday[0].trim() };
  }

  return null;
}

function extractCourseName(tieu_de: string, noi_dung: string): string {
  const code = `${tieu_de} ${noi_dung}`.match(/\b(?:IT|MI|JP|EM|ET|EE|ME|PH|SSH)\d{4}\b/i);
  if (code) return code[0].toUpperCase();
  const fromBody = noi_dung.match(/(?:môn|học\s*phần|lớp)\s+([^:.,;\n–-]{2,45})/i);
  if (fromBody) {
    return fromBody[1].replace(/\s+(?:trước|hạn|deadline|nộp|vào|ngày|thứ|lúc)\b.*$/i, '').trim();
  }
  const titlePrefix = tieu_de.match(/^([^·:–-]{2,40})\s*[·:]/);
  if (titlePrefix && !/^(?:bài\s*tập|thông\s*báo|deadline|nhắc|nộp)/i.test(titlePrefix[1].trim())) {
    return titlePrefix[1].trim();
  }
  return '';
}

function extractTaskTitle(tieu_de: string, noi_dung: string): string {
  const cleaned = tieu_de.trim();
  if (cleaned && cleaned !== 'Thông báo tự nhập') return cleaned.slice(0, 120);
  const firstSentence = noi_dung.trim().split(/[\n.!?]/)[0]?.trim() || 'Nhiệm vụ từ thông báo';
  return firstSentence.length > 80 ? `${firstSentence.slice(0, 79).trimEnd()}…` : firstSentence;
}

function collectDeadlineSegments(text: string): string[] {
  const segments: string[] = [];
  for (const match of text.matchAll(DEADLINE_CLAUSE_RE)) {
    const idx = match.index ?? 0;
    const before = text.slice(Math.max(0, idx - 24), idx);
    if (POSTING_DATE_PREFIX_RE.test(before)) continue;
    segments.push(match[0].trim());
  }
  return segments;
}

export function parseDeadline(input: DeadlineParserInput): ParsedDeadline {
  const nowMs = resolveNowMs(input.now);
  const title = input.tieu_de || '';
  const body = input.noi_dung || '';
  const fullText = `${title}\n${body}`.trim();
  const isAssignment = ASSIGNMENT_KEYWORD_RE.test(fullText);
  const taskTitle = extractTaskTitle(title, body);
  const courseName = extractCourseName(title, body);

  if (!isAssignment) {
    return {
      isAssignment: false,
      taskTitle,
      courseName,
      rawDeadlineText: '',
      extractedDueDate: null,
      isAmbiguous: false,
      confidenceScore: 0.85,
    };
  }

  // Prioritize deadline-anchored clauses and strip posting-date phrases ("Giao ngày 17/11")
  const segments = collectDeadlineSegments(body);
  const cleanedBody = body.replace(POSTING_DATE_PHRASE_RE, ' ');
  const candidates = segments.length ? segments : [cleanedBody];

  // Pass 1: Both concrete date AND concrete time found -> clear ISO (+07:00)
  for (const segment of candidates) {
    const date = extractDate(segment, nowMs);
    const time = extractTime(segment);
    if (date && time) {
      const iso = toVnIso(date.year, date.month, date.day, time.hour, time.minute);
      if (iso) {
        return {
          isAssignment: true,
          taskTitle,
          courseName,
          rawDeadlineText: segment.replace(/[,;:\s]+$/, ''),
          extractedDueDate: iso,
          isAmbiguous: false,
          confidenceScore: segments.length ? 0.9 : 0.78,
        };
      }
    }
  }

  // Pass 2: Date found without specific time -> ambiguous, NEVER guess time!
  for (const segment of candidates) {
    const date = extractDate(segment, nowMs);
    if (date) {
      return {
        isAssignment: true,
        taskTitle,
        courseName,
        rawDeadlineText: segments.length ? segment.replace(/[,;:\s]+$/, '') : date.text,
        extractedDueDate: null,
        isAmbiguous: true,
        confidenceScore: 0.55,
      };
    }
  }

  // Pass 3: Vague deadline text ("nộp vào tuần sau", "trước buổi học sau", ...)
  const vagueMatch = (segments[0] || cleanedBody).match(VAGUE_DEADLINE_RE);
  if (vagueMatch || segments.length) {
    return {
      isAssignment: true,
      taskTitle,
      courseName,
      rawDeadlineText: (segments[0] || vagueMatch?.[0] || '').replace(/[,;:\s]+$/, ''),
      extractedDueDate: null,
      isAmbiguous: true,
      confidenceScore: 0.45,
    };
  }

  // Pass 4: Assignment keywords present with no deadline phrase -> still ambiguous
  return {
    isAssignment: true,
    taskTitle,
    courseName,
    rawDeadlineText: '',
    extractedDueDate: null,
    isAmbiguous: true,
    confidenceScore: 0.4,
  };
}
