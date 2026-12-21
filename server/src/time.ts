// Shared by the API and the offline parser. A duration is not a time of day.
export function relativeMinutes(text: string): number | undefined {
  const matches = [...text.matchAll(/(?<![\p{L}\d.,:/-])(?:(sau|trong)\s+)?(\d{1,3})\s*(giờ|h|phút|ph)(?![\p{L}\d])(?:\s+(nữa|tới))?/giu)];
  if (matches.length !== 1) return;
  const [,prefix,n,unit,suffix] = matches[0];
  if ((!prefix && !suffix) || !Number(n) || /(?:hôm nay|mai|ngày kia|thứ\s|tuần|tháng|ngày\s*\d|chủ nhật|sáng|trưa|chiều|tối|đêm|\d[/-]\d|\d:\d)/iu.test(text)) return;
  return Number(n) * (/^ph/iu.test(unit) ? 1 : 60);
}

export function clockOptions(text: string): string[] {
  const clocks = [...text.matchAll(/(?<![\p{L}\d:/-])(\d{1,2})\s*(?::(\d{2})|(?:h|giờ)(?:\s*(\d{2})(?![\d/-]))?(?!\s*\d+(?![\d/-])))(?:\s*phút)?(?:\s*(sáng|trưa|chiều|tối|đêm|am|pm))?(?![\p{L}\d:])/giu)];
  if (clocks.length !== 1 || relativeMinutes(text) !== undefined) return [];
  const [,h,mm,minutes,suffix] = clocks[0];
  const hour = Number(h), minute = mm || minutes || '00';
  if (hour > 23 || Number(minute) > 59) return [];
  const before = text.slice(0,clocks[0].index);
  const prefix = /(?<!\p{L})(sáng|trưa|chiều|tối|đêm)(?:\s+(?:nay|mai|ngày mai|hôm nay))?\s*(?:lúc|vào)?\s*$/iu.exec(before)?.[1];
  const period = (suffix || prefix)?.toLowerCase();
  const format = (value:number) => `${String(value).padStart(2,'0')}:${minute}`;
  if (!period) {
    if (hour >= 1 && hour <= 12 && !h.startsWith('0') && !(mm && h.length === 2)) {
      return [format(hour % 12),format(hour % 12 + 12)];
    }
    return [format(hour)];
  }
  if (hour < 1 || hour > 12 || (prefix && suffix && prefix.toLowerCase() !== period)) return [];
  if (period === 'trưa') return hour >= 11 ? [format(hour)] : [];
  if (period === 'sáng' || period === 'am' || (period === 'đêm' && (hour <= 5 || hour === 12))) return [format(hour % 12)];
  return [format(hour % 12 + 12)];
}

export function imminent(text: string) {
  return /(?<!\p{L})(?:(?:lát|tí|tý|chút|chốc|xíu|tẹo|ít phút|vài phút)\s+nữa|sắp(?: sửa)?|ngay bây giờ|chuẩn bị (?:bắt đầu|vào|đến giờ|thi|kiểm tra|họp|diễn ra|điểm danh|nộp))(?!\p{L})/iu.test(text);
}

export function uncertainTime(text: string) {
  const clocks = clockOptions(text);
  return clocks.length > 1 || (!clocks.length && imminent(text) && relativeMinutes(text) === undefined);
}
