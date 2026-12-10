import { describe, expect, it } from 'vitest';
import { parseDeadline } from '../src/deadlineParser';
import { classifyUrgency, isUrgent } from '../src/model';
import type { Source } from '../src/model';

// Fixed reference: Tuesday, 2026-11-17 10:00:00+07:00 (Asia/Ho_Chi_Minh)
const NOW = '2026-11-17T10:00:00+07:00';

type SampleCase = {
  id: number;
  nguon: Source;
  tieu_de: string;
  noi_dung: string;
  expectedAssignment: boolean;
  expectedAmbiguous: boolean;
  expectedDueDate: string | null;
  expectedCourse?: string;
  expectedRawContains?: string;
};

const CLEAR_CASES: SampleCase[] = [
  {
    id: 1,
    nguon: 'Teams',
    tieu_de: 'Nộp Lab 02',
    noi_dung: 'Môn Công nghệ Web: Nộp bài tập Lab 02 trước 23:59 hôm nay.',
    expectedAssignment: true,
    expectedAmbiguous: false,
    expectedDueDate: '2026-11-17T23:59:00+07:00',
    expectedCourse: 'Công nghệ Web',
    expectedRawContains: '23:59 hôm nay',
  },
  {
    id: 2,
    nguon: 'Gmail',
    tieu_de: 'Bài đọc chương 5',
    noi_dung: 'Môn Tiếng Nhật: Nộp bài đọc chương 5 trước 17:30 ngày mai.',
    expectedAssignment: true,
    expectedAmbiguous: false,
    expectedDueDate: '2026-11-18T17:30:00+07:00',
    expectedCourse: 'Tiếng Nhật',
    expectedRawContains: '17:30 ngày mai',
  },
  {
    id: 3,
    nguon: 'Teams',
    tieu_de: 'Bài tập lớn',
    noi_dung: 'Nộp bài tập lớn môn IT4409 trước 23:59 ngày 25/11.',
    expectedAssignment: true,
    expectedAmbiguous: false,
    expectedDueDate: '2026-11-25T23:59:00+07:00',
    expectedCourse: 'IT4409',
  },
  {
    id: 4,
    nguon: 'eHust',
    tieu_de: 'Báo cáo thực tập',
    noi_dung: 'Hạn nộp báo cáo thực tập trước 21:00 30/11/2026 trên cổng đào tạo.',
    expectedAssignment: true,
    expectedAmbiguous: false,
    expectedDueDate: '2026-11-30T21:00:00+07:00',
  },
  {
    id: 5,
    nguon: 'Teams',
    tieu_de: 'Bài tập tuần 8',
    noi_dung: 'Deadline bài tập tuần 8: 18h thứ 5 tuần này.',
    expectedAssignment: true,
    expectedAmbiguous: false,
    expectedDueDate: '2026-11-19T18:00:00+07:00',
  },
  {
    id: 6,
    nguon: 'Zalo',
    tieu_de: 'Slide thuyết trình',
    noi_dung: 'Các nhóm nộp slide thuyết trình trước 23h59 thứ 6 tuần sau.',
    expectedAssignment: true,
    expectedAmbiguous: false,
    expectedDueDate: '2026-11-27T23:59:00+07:00',
  },
  {
    id: 7,
    nguon: 'Gmail',
    tieu_de: 'Bài tập 03',
    noi_dung: 'Bài tập 03 giao ngày 17/11. Hạn nộp báo cáo trước 20:00 ngày 22/11.',
    expectedAssignment: true,
    expectedAmbiguous: false,
    expectedDueDate: '2026-11-22T20:00:00+07:00',
  },
  {
    id: 8,
    nguon: 'Teams',
    tieu_de: 'Gia hạn Lab 04',
    noi_dung: 'Gia hạn đến 23:59 ngày 28/11 cho bài tập Lab 04 môn Cơ sở dữ liệu.',
    expectedAssignment: true,
    expectedAmbiguous: false,
    expectedDueDate: '2026-11-28T23:59:00+07:00',
    expectedCourse: 'Cơ sở dữ liệu',
  },
  {
    id: 9,
    nguon: 'eHust',
    tieu_de: 'Nộp đồ án môn học',
    noi_dung: 'Hạn chót nộp đồ án: 14 giờ 30 ngày 24 tháng 11.',
    expectedAssignment: true,
    expectedAmbiguous: false,
    expectedDueDate: '2026-11-24T14:30:00+07:00',
  },
  {
    id: 10,
    nguon: 'Zalo',
    tieu_de: 'Slide báo cáo nhóm',
    noi_dung: 'Nhớ nộp slide báo cáo trước 8 giờ tối ngày 19.',
    expectedAssignment: true,
    expectedAmbiguous: false,
    expectedDueDate: '2026-11-19T20:00:00+07:00',
  },
];

const AMBIGUOUS_CASES: SampleCase[] = [
  {
    id: 11,
    nguon: 'Zalo',
    tieu_de: 'Báo cáo nhóm',
    noi_dung: 'Các nhóm hoàn thiện báo cáo và nộp vào tuần sau nhé.',
    expectedAssignment: true,
    expectedAmbiguous: true,
    expectedDueDate: null,
    expectedRawContains: 'tuần sau',
  },
  {
    id: 12,
    nguon: 'Gmail',
    tieu_de: 'Chuẩn bị bài đọc',
    noi_dung: 'Môn Tiếng Nhật: Đọc bài 12 và nộp bài trước buổi học sau.',
    expectedAssignment: true,
    expectedAmbiguous: true,
    expectedDueDate: null,
    expectedCourse: 'Tiếng Nhật',
    expectedRawContains: 'buổi học sau',
  },
  {
    id: 13,
    nguon: 'Teams',
    tieu_de: 'Bài tập Lab 03',
    noi_dung: 'Môn IT4409: Sinh viên nộp bài tập Lab 03 trước ngày 25/11.',
    expectedAssignment: true,
    expectedAmbiguous: true,
    expectedDueDate: null,
    expectedCourse: 'IT4409',
    expectedRawContains: '25/11',
  },
  {
    id: 14,
    nguon: 'Teams',
    tieu_de: 'Báo cáo tiến độ',
    noi_dung: 'Hạn nộp báo cáo tiến độ trước thứ 6 tuần này.',
    expectedAssignment: true,
    expectedAmbiguous: true,
    expectedDueDate: null,
    expectedRawContains: 'thứ 6',
  },
  {
    id: 15,
    nguon: 'Zalo',
    tieu_de: 'Bài tập slide nhóm',
    noi_dung: 'Bài tập slide nhóm giao ngày 17/11, các nhóm chuẩn bị đầy đủ nội dung.',
    expectedAssignment: true,
    expectedAmbiguous: true,
    expectedDueDate: null,
  },
];

const NORMAL_CASES: SampleCase[] = [
  {
    id: 16,
    nguon: 'Zalo',
    tieu_de: 'Tài liệu ôn tập',
    noi_dung: 'Nhóm lớp đã chia sẻ tài liệu ôn tập tuần này trong mục Tệp.',
    expectedAssignment: false,
    expectedAmbiguous: false,
    expectedDueDate: null,
  },
  {
    id: 17,
    nguon: 'eHust',
    tieu_de: 'Kế hoạch đăng ký học phần',
    noi_dung: 'Sinh viên xem kế hoạch đăng ký học phần học kỳ tới trên cổng đào tạo eHust.',
    expectedAssignment: false,
    expectedAmbiguous: false,
    expectedDueDate: null,
  },
  {
    id: 18,
    nguon: 'Zalo',
    tieu_de: 'Thông báo lớp',
    noi_dung: 'Chúc cả lớp cuối tuần vui vẻ, tuần sau học bình thường nhé.',
    expectedAssignment: false,
    expectedAmbiguous: false,
    expectedDueDate: null,
  },
  {
    id: 19,
    nguon: 'Gmail',
    tieu_de: 'Hội thảo sinh viên',
    noi_dung: 'Thư mời tham gia hội thảo định hướng nghề nghiệp CNTT vào tháng tới.',
    expectedAssignment: false,
    expectedAmbiguous: false,
    expectedDueDate: null,
  },
  {
    id: 20,
    nguon: 'Teams',
    tieu_de: 'Cập nhật link nhóm',
    noi_dung: 'Lớp mình vừa cập nhật link phòng họp trực tuyến mới trên Teams.',
    expectedAssignment: false,
    expectedAmbiguous: false,
    expectedDueDate: null,
  },
];

describe('deadlineParser (Frontend-only, 20 Vietnamese student notices)', () => {
  it.each(CLEAR_CASES)('Clear deadline #$id: $tieu_de', sample => {
    const result = parseDeadline({
      tieu_de: sample.tieu_de,
      noi_dung: sample.noi_dung,
      nguon: sample.nguon,
      now: NOW,
    });
    expect(result.isAssignment).toBe(sample.expectedAssignment);
    expect(result.isAmbiguous).toBe(sample.expectedAmbiguous);
    expect(result.extractedDueDate).toBe(sample.expectedDueDate);
    expect(result.confidenceScore).toBeGreaterThanOrEqual(0.7);
    if (sample.expectedCourse) expect(result.courseName).toBe(sample.expectedCourse);
    if (sample.expectedRawContains) expect(result.rawDeadlineText.toLowerCase()).toContain(sample.expectedRawContains.toLowerCase());
  });

  it.each(AMBIGUOUS_CASES)('Ambiguous deadline #$id (never guesses time): $tieu_de', sample => {
    const result = parseDeadline({
      tieu_de: sample.tieu_de,
      noi_dung: sample.noi_dung,
      nguon: sample.nguon,
      now: NOW,
    });
    expect(result.isAssignment).toBe(true);
    expect(result.isAmbiguous).toBe(true);
    expect(result.extractedDueDate).toBeNull();
    if (sample.expectedCourse) expect(result.courseName).toBe(sample.expectedCourse);
    if (sample.expectedRawContains) expect(result.rawDeadlineText.toLowerCase()).toContain(sample.expectedRawContains.toLowerCase());
  });

  it.each(NORMAL_CASES)('Normal non-deadline notice #$id: $tieu_de', sample => {
    const result = parseDeadline({
      tieu_de: sample.tieu_de,
      noi_dung: sample.noi_dung,
      nguon: sample.nguon,
      now: NOW,
    });
    expect(result.isAssignment).toBe(false);
    expect(result.isAmbiguous).toBe(false);
    expect(result.extractedDueDate).toBeNull();
  });

  it('achieves > 90% accuracy across all 20 sample notices', () => {
    const all = [...CLEAR_CASES, ...AMBIGUOUS_CASES, ...NORMAL_CASES];
    let passed = 0;
    for (const sample of all) {
      const r = parseDeadline({ tieu_de: sample.tieu_de, noi_dung: sample.noi_dung, nguon: sample.nguon, now: NOW });
      if (
        r.isAssignment === sample.expectedAssignment &&
        r.isAmbiguous === sample.expectedAmbiguous &&
        r.extractedDueDate === sample.expectedDueDate
      ) {
        passed++;
      }
    }
    expect(all).toHaveLength(20);
    expect(passed / all.length).toBeGreaterThan(0.9);
  });
});

describe('urgent detection (Task 2)', () => {
  it('detects expanded urgent keywords as CRITICAL', () => {
    for (const text of [
      'Đổi phòng từ D3-301 sang D5-402',
      'Thông báo đổi lớp sang phòng B1-201',
      'Đổi giờ học từ 7h sang 9h',
      'Hủy học sáng nay do giảng viên bận',
      'Hủy buổi học chiều thứ 4',
      'Nghỉ học đột xuất môn Giải tích',
      'Thi đột xuất 15 phút đầu giờ',
    ]) {
      expect(isUrgent(text)).toBe(true);
      expect(classifyUrgency(text)).toBe('CRITICAL');
    }
  });

  it('detects imminent class notice at 13:40 for 14:00 class (< 2 hours) as CRITICAL', () => {
    const at1340 = Date.parse('2026-12-10T13:40:00+07:00');
    const class1400 = '2026-12-10T14:00:00+07:00';
    expect(isUrgent('Lớp Công nghệ Web ca học 14:00 đổi phòng sang D5-402', class1400, at1340)).toBe(true);
    expect(isUrgent('Nhắc lịch ca học 14:00 hôm nay tại D5-402', null, at1340)).toBe(true);
    expect(classifyUrgency('Nhắc lịch ca học 14:00 hôm nay tại D5-402', null, at1340)).toBe('CRITICAL');
    expect(classifyUrgency('Tài liệu ôn tập tuần này', null, at1340)).toBe('NORMAL');
  });
});
