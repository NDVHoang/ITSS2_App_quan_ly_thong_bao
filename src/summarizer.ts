import type { Notice } from './model';
import type { Summary } from './api';

export type NoticeSummary = {
  summaryText: string;
  actionItems: string[];
};

const URGENT_SCORE_RE = /đổi\s*phòng|đổi\s*lớp|đổi\s*giờ|hủy\s*(?:buổi\s*)?học|nghỉ\s*học|thi\s*đột\s*xuất|khẩn/i;
const DEADLINE_SCORE_RE = /hạn\s*(?:nộp|chót)|deadline|nộp\s*trước|gia\s*hạn|\b\d{1,2}[:h]\d{0,2}\b|\b\d{1,2}\/\d{1,2}\b/i;
const ACTION_SCORE_RE = /(?<![\p{L}\p{N}])(?:nộp|chuẩn\s*bị|hoàn\s*thành|đọc|viết|chụp\s*ảnh|làm\s*bài|đăng\s*ký|mang\s*theo|đến\s*phòng|kiểm\s*tra|thiết\s*kế|nén\s*file|gửi\s*bài|upload|đăng\s*tải)(?![\p{L}\p{N}])/iu;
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

function extractActionItems(sentences: string[]): string[] {
  // Keep the original wording so negation, conditions and room changes retain their meaning.
  const items = [...new Set(sentences.filter(s =>
    ACTION_SCORE_RE.test(s) || URGENT_SCORE_RE.test(s) || NOTE_SCORE_RE.test(s),
  ))].slice(0, 3);
  return items.length ? items : ['Chưa tìm thấy yêu cầu cụ thể. Hãy kiểm tra tin gốc.'];
}

export function summarizeNoticeLocal(notice: Notice): NoticeSummary {
  const body = (notice.noi_dung || '').trim();
  const sentences = splitSentences(body);
  if (!sentences.length) {
    return {
      summaryText: truncateWords(notice.tieu_de || body || 'Thông báo không có nội dung chi tiết.', 40),
      actionItems: ['Chưa tìm thấy yêu cầu cụ thể. Hãy kiểm tra tin gốc.'],
    };
  }

  const hasActionSignal =
    URGENT_SCORE_RE.test(body) || DEADLINE_SCORE_RE.test(body) || ACTION_SCORE_RE.test(body);

  if (!hasActionSignal) {
    const opening = sentences.slice(0, 2).join(' ');
    return {
      summaryText: truncateWords(opening, 90),
      actionItems: ['Chưa tìm thấy yêu cầu cụ thể. Hãy kiểm tra tin gốc.'],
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
    actionItems: extractActionItems(sentences),
  };
}

export function summarizeBatchLocal(notices: Notice[]): Summary {
  const urgentCount = notices.filter(n => n.khan).length;
  const taskCount = notices.filter(n => n.loai === 'lich').length;
  const parts = [`${notices.length} thông báo`];
  if (urgentCount > 0) parts.push(`${urgentCount} tin khẩn`);
  if (taskCount > 0) parts.push(`${taskCount} bài tập/lịch`);

  const muc = [...notices]
    .sort((a, b) => {
      const uA = Number(a.khan);
      const uB = Number(b.khan);
      if (uB !== uA) return uB - uA;
      const tA = a.assignment?.thoi_gian ? Date.parse(a.assignment.thoi_gian) : Infinity;
      const tB = b.assignment?.thoi_gian ? Date.parse(b.assignment.thoi_gian) : Infinity;
      return tA - tB;
    })
    .map(n => {
      const local = summarizeNoticeLocal(n);
      return {
        thong_bao_ids: [n.id],
        noi_dung: `${n.tieu_de}: ${truncateWords(local.summaryText, 24)}`,
        thoi_gian: n.assignment?.thoi_gian || undefined,
        khan: n.khan,
      };
    });

  return {
    tong_quan: parts.join(' · '),
    muc,
    so_thong_bao: notices.length,
  };
}
