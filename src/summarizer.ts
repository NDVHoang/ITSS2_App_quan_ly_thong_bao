import type { Notice } from './model';
import { formatDate } from './model';

export type NoticeSummary = {
  summaryText: string;
  actionItems: string[];
  isPreset?: boolean;
};

export type PeriodSummary = {
  tong_quan: string;
  muc: { thong_bao_ids: string[]; noi_dung: string; thoi_gian?: string; khan: boolean }[];
  so_thong_bao: number;
};

export const PRESET_SUMMARIES: Record<string, NoticeSummary> = {
  'web-assignment': {
    summaryText:
      'Môn Công nghệ Web yêu cầu hoàn thiện Bài tập 03: thiết kế trang đăng nhập responsive bằng HTML/CSS và nộp mã nguồn kèm ảnh chụp màn hình trên Teams đúng hạn.',
    actionItems: [
      'Thiết kế trang đăng nhập responsive bằng HTML/CSS tương thích mobile và desktop.',
      'Chụp ảnh kết quả hiển thị và nén mã nguồn theo đúng quy cách.',
      'Nộp bài trên kênh Teams môn Công nghệ Web trước hạn chót.',
    ],
    isPreset: true,
  },
  'unclear-assignment': {
    summaryText:
      'Môn Tiếng Nhật yêu cầu đọc trước Bài 12 và tổng hợp 10 từ mới kèm ví dụ. Thông báo gốc chỉ ghi «nộp trước buổi học sau» nên cần tự xác nhận mốc giờ nộp cụ thể.',
    actionItems: [
      'Đọc kỹ Bài 12 trong giáo trình Tiếng Nhật.',
      'Ghi lại 10 từ mới kèm nghĩa và câu ví dụ vào vở hoặc file nộp.',
      'Kiểm tra lại lịch buổi học sau để nộp bài đúng hạn.',
    ],
    isPreset: true,
  },
};

const URGENT_SCORE_RE = /đổi\s*phòng|đổi\s*lớp|đổi\s*giờ|hủy\s*(?:buổi\s*)?học|nghỉ\s*học|thi\s*đột\s*xuất|khẩn/i;
const DEADLINE_SCORE_RE = /hạn\s*(?:nộp|chót)|deadline|nộp\s*trước|gia\s*hạn|\b\d{1,2}[:h]\d{0,2}\b|\b\d{1,2}\/\d{1,2}\b/i;
const ACTION_SCORE_RE = /\b(?:nộp|chuẩn\s*bị|hoàn\s*thành|đọc|viết|chụp\s*ảnh|làm\s*bài|đăng\s*ký|mang\s*theo|đến\s*phòng|kiểm\s*tra|thiết\s*kế|nén\s*file|gửi\s*bài)\b/i;
const CONTEXT_SCORE_RE = /\b(?:môn|học\s*phần|phòng\s*[A-Z]\d|teams|ehust|gmail|zalo|pdf|zip|slide|lab|báo\s*cáo|đồ\s*án)\b/i;
const NOTE_SCORE_RE = /\b(?:lưu\s*ý|chú\s*ý|bắt\s*buộc|không\s*nhận\s*muộn|trừ\s*điểm|quy\s*cách)\b/i;

function splitSentences(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/(?:\n+|(?<=[.!?])\s+)/)
    .map(s => s.replace(/^[-•*]\s*/, '').trim())
    .filter(s => s.length >= 6);
}

function truncateWords(text: string, maxWords = 92): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= maxWords) return text.trim();
  return `${words.slice(0, maxWords).join(' ').replace(/[,;:\s]+$/, '')}…`;
}

function cleanActionClause(sentence: string, defaultVerb: string): string {
  const trimmed = sentence.replace(/^[-•*\d.)\s]+/, '').trim();
  const verbStart = /^(?:Nộp|Chuẩn bị|Hoàn thành|Đọc|Viết|Chụp|Làm|Đăng ký|Mang|Đến|Kiểm tra|Thiết kế|Gửi|Lưu ý|Cập nhật|Ôn tập)\b/i;
  if (verbStart.test(trimmed)) {
    const first = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    return truncateWords(first, 26);
  }
  const lowered = trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  return truncateWords(`${defaultVerb} ${lowered}`, 26);
}

function extractActionItems(sentences: string[], fullText: string): string[] {
  const items: string[] = [];
  const pushUnique = (item: string) => {
    const clean = item.trim().replace(/[.;,\s]+$/, '') + '.';
    if (clean.length < 8) return;
    if (!items.some(existing => existing.toLowerCase() === clean.toLowerCase())) {
      items.push(clean);
    }
  };

  // 1. Room change action
  const roomMatch = fullText.match(/(?:đổi\s*(?:phòng|lớp)[^.!?\n]*?(?:sang|tới|thành)\s*([A-Z]\d[\w-]*|\S+))/i);
  if (roomMatch) {
    pushUnique(`Đến phòng ${roomMatch[1].replace(/[.,;]+$/, '')} theo thông báo đổi phòng mới`);
  }

  // 2. Scan sentences for concrete action clauses
  for (const s of sentences) {
    if (items.length >= 3) break;
    if (/(?:nộp|gửi\s*bài|upload|đăng\s*tải)/i.test(s)) {
      const m = s.match(/(?:nộp|gửi\s*bài|upload)[^.!?\n]{4,110}/i);
      if (m) pushUnique(cleanActionClause(m[0], 'Nộp'));
    } else if (/(?:chuẩn\s*bị|đọc|viết|thiết\s*kế|hoàn\s*thành|làm\s*bài|chụp\s*ảnh|kiểm\s*tra|mang\s*theo|đăng\s*ký|ôn\s*tập)/i.test(s)) {
      const m = s.match(/(?:chuẩn\s*bị|đọc|viết|thiết\s*kế|hoàn\s*thành|làm\s*bài|chụp\s*ảnh|kiểm\s*tra|mang\s*theo|đăng\s*ký|ôn\s*tập)[^.!?\n]{4,110}/i);
      if (m) pushUnique(cleanActionClause(m[0], 'Chuẩn bị'));
    } else if (NOTE_SCORE_RE.test(s) && items.length < 3) {
      pushUnique(cleanActionClause(s, 'Lưu ý'));
    }
  }

  if (!items.length) {
    return ['Tin tham khảo — không yêu cầu nộp bài'];
  }
  return items.slice(0, 3);
}

export function summarizeNoticeLocal(notice: Notice): NoticeSummary {
  const preset = PRESET_SUMMARIES[notice.id];
  if (preset) {
    if (notice.id === 'web-assignment' && notice.assignment?.thoi_gian) {
      return {
        ...preset,
        summaryText: `Môn Công nghệ Web yêu cầu hoàn thiện Bài tập 03: thiết kế trang đăng nhập responsive bằng HTML/CSS và nộp mã nguồn kèm ảnh chụp trên Teams trước ${formatDate(notice.assignment.thoi_gian)}.`,
      };
    }
    return { ...preset };
  }

  const body = (notice.noi_dung || '').trim();
  const sentences = splitSentences(body);
  if (!sentences.length) {
    return {
      summaryText: truncateWords(notice.tieu_de || body || 'Thông báo không có nội dung chi tiết.', 40),
      actionItems: ['Tin tham khảo — không yêu cầu nộp bài'],
    };
  }

  const hasActionSignal =
    URGENT_SCORE_RE.test(body) || DEADLINE_SCORE_RE.test(body) || ACTION_SCORE_RE.test(body);

  if (!hasActionSignal) {
    const opening = sentences.slice(0, 2).join(' ');
    return {
      summaryText: truncateWords(opening, 90),
      actionItems: ['Tin tham khảo — không yêu cầu nộp bài'],
    };
  }

  const scored = sentences.map((sentence, index) => {
    let score = index === 0 ? 1.5 : 0;
    if (URGENT_SCORE_RE.test(sentence)) score += 6;
    if (DEADLINE_SCORE_RE.test(sentence)) score += 5;
    if (ACTION_SCORE_RE.test(sentence)) score += 4;
    if (CONTEXT_SCORE_RE.test(sentence)) score += 3;
    if (NOTE_SCORE_RE.test(sentence)) score += 3;
    return { sentence, index, score };
  });

  const topTwo = [...scored]
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 2)
    .sort((a, b) => a.index - b.index)
    .map(item => item.sentence);

  return {
    summaryText: truncateWords(topTwo.join(' '), 90),
    actionItems: extractActionItems(sentences, body),
  };
}

export function summarizeBatchLocal(notices: Notice[]): PeriodSummary {
  const urgentCount = notices.filter(n => n.khan || n.urgency === 'CRITICAL').length;
  const taskCount = notices.filter(n => n.loai === 'lich').length;
  const parts = [`${notices.length} thông báo`];
  if (urgentCount > 0) parts.push(`${urgentCount} tin khẩn`);
  if (taskCount > 0) parts.push(`${taskCount} bài tập/lịch`);

  const muc = [...notices]
    .sort((a, b) => {
      const uA = Number(a.khan || a.urgency === 'CRITICAL');
      const uB = Number(b.khan || b.urgency === 'CRITICAL');
      if (uB !== uA) return uB - uA;
      const tA = a.assignment?.thoi_gian ? Date.parse(a.assignment.thoi_gian) : Infinity;
      const tB = b.assignment?.thoi_gian ? Date.parse(b.assignment.thoi_gian) : Infinity;
      return tA - tB;
    })
    .map(n => {
      const local = summarizeNoticeLocal(n);
      return {
        thong_bao_ids: [n.id],
        noi_dung: truncateWords(local.summaryText, 24),
        thoi_gian: n.assignment?.thoi_gian || undefined,
        khan: Boolean(n.khan || n.urgency === 'CRITICAL'),
      };
    });

  return {
    tong_quan: parts.join(' · '),
    muc,
    so_thong_bao: notices.length,
  };
}
