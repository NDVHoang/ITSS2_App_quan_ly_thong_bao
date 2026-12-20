import {epoch} from './dates';

export function formatDeadlineDelta(oldDeadline: string, newDeadline: string): { label: string; isEarlier: boolean } {
  const oldMs = epoch(oldDeadline);
  const newMs = epoch(newDeadline);
  if (!Number.isFinite(oldMs) || !Number.isFinite(newMs)) {
    return { label: 'Chưa đủ thông tin để so sánh', isEarlier: false };
  }
  const diffMs = newMs - oldMs;
  const isEarlier = diffMs < 0;
  if (diffMs === 0) return { label: 'Cùng hạn nộp', isEarlier: false };
  const minutes = Math.floor(Math.abs(diffMs) / 60000);
  const span = [
    minutes >= 1440 && `${Math.floor(minutes / 1440)} ngày`,
    minutes % 1440 >= 60 && `${Math.floor(minutes % 1440 / 60)} giờ`,
    minutes % 60 > 0 && `${minutes % 60} phút`,
  ].filter(Boolean).join(' ') || 'dưới 1 phút';
  return {
    label: isEarlier ? `Sớm hơn ${span}` : `Muộn hơn ${span}`,
    isEarlier,
  };
}

const DEADLINE_HIGHLIGHT_RE =
  /((?:hạn\s*(?:nộp|chót)|deadline|nộp\s*trước|gia\s*hạn\s*(?:đến|sang)|trước)\s*\d{1,2}[:h]\d{0,2}[^.,;\n]{0,24}|\b\d{1,2}[:h]\d{2}(?:\s*,?\s*(?:ngày\s*)?\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?)?|\b(?:ngày\s*)?\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b)/gi;

export function highlightDeadlineSegments(text: string): Array<{ text: string; highlight: boolean }> {
  if (!text) return [];
  const parts: Array<{ text: string; highlight: boolean }> = [];
  let lastIndex = 0;
  for (const match of text.matchAll(DEADLINE_HIGHLIGHT_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push({ text: text.slice(lastIndex, idx), highlight: false });
    }
    parts.push({ text: match[0], highlight: true });
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), highlight: false });
  }
  return parts;
}
