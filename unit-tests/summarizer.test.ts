import { describe, expect, it } from 'vitest';
import { summarizeBatchLocal, summarizeNoticeLocal } from '../src/summarizer';
import { fixtures } from '../src/model';
import type { Notice } from '../src/model';

const BASE = Date.parse('2026-12-15T10:00:00+07:00');

describe('Task 8 — local Smart Summary (5 realistic long notices)', () => {
  const sampleFixtures = fixtures(BASE);

  it('1. Uses crisp preset summary for built-in long web-assignment fixture (> 250 chars)', () => {
    const notice = sampleFixtures.find(n => n.id === 'web-assignment')!;
    expect(notice.noi_dung.length).toBeGreaterThan(250);
    const result = summarizeNoticeLocal(notice);
    expect(result.isPreset).toBe(true);
    expect(result.summaryText).toContain('Công nghệ Web');
    expect(result.summaryText.split(/\s+/).length).toBeLessThan(100);
    expect(result.actionItems.length).toBeGreaterThanOrEqual(1);
    expect(result.actionItems.length).toBeLessThanOrEqual(3);
  });

  it('2. Uses crisp preset summary for built-in long unclear-assignment fixture (> 250 chars)', () => {
    const notice = sampleFixtures.find(n => n.id === 'unclear-assignment')!;
    expect(notice.noi_dung.length).toBeGreaterThan(250);
    const result = summarizeNoticeLocal(notice);
    expect(result.isPreset).toBe(true);
    expect(result.summaryText).toContain('Tiếng Nhật');
    expect(result.summaryText).toContain('Bài 12');
    expect(result.actionItems.length).toBeGreaterThanOrEqual(1);
  });

  it('3. Summarizes long custom IT assignment accurately (< 100 words, < 50ms) preserving deadline & course', () => {
    const notice: Notice = {
      id: 'custom-long-it',
      nguon: 'Teams',
      nguoi_gui: 'TS. Nguyễn Văn A',
      tieu_de: 'Bài tập lớn Cơ sở dữ liệu',
      noi_dung:
        'Chào cả lớp, tuần này chúng ta bước sang giai đoạn thiết kế lược đồ quan hệ cho môn Cơ sở dữ liệu.\n' +
        'Các nhóm cần hoàn thành biểu đồ ERD chuẩn hóa dạng 3NF và viết đầy đủ script SQL tạo bảng có khóa ngoại.\n' +
        'Nộp file báo cáo PDF kèm mã nguồn SQL trên cổng eHust trước 23:59 ngày 22/12.\n' +
        'Lưu ý bắt buộc ghi rõ MSSV từng thành viên ở trang bìa, bài nộp muộn sẽ bị trừ điểm theo quy định.',
      thoi_gian_nhan: new Date(BASE).toISOString(),
      da_doc: false,
      loai: 'lich',
      khan: false,
    };
    const start = performance.now();
    const result = summarizeNoticeLocal(notice);
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(50);
    expect(result.isPreset).toBeUndefined();
    expect(result.summaryText.split(/\s+/).length).toBeLessThan(100);
    expect(result.summaryText).toContain('23:59 ngày 22/12');
    expect(result.actionItems.length).toBeGreaterThanOrEqual(1);
    expect(result.actionItems.length).toBeLessThanOrEqual(3);
  });

  it('4. Summarizes long urgent room-change + preparation notice with concrete room action', () => {
    const notice: Notice = {
      id: 'custom-long-room',
      nguon: 'Zalo',
      nguoi_gui: 'Lớp trưởng',
      tieu_de: 'Đổi phòng thực hành Mạng máy tính',
      noi_dung:
        'Thông báo khẩn tới toàn bộ sinh viên lớp Mạng máy tính ca chiều nay.\n' +
        'Do phòng máy cũ đang bảo trì điều hòa, buổi thực hành lúc 14:00 đổi phòng từ B1-302 sang D5-405.\n' +
        'Các bạn chuẩn bị sẵn laptop đã cài Wireshark và mang theo dây mạng cá nhân để làm bài lab tại lớp.',
      thoi_gian_nhan: new Date(BASE).toISOString(),
      da_doc: false,
      loai: 'thay_doi_lich',
      khan: true,
    };
    const result = summarizeNoticeLocal(notice);
    expect(result.summaryText).toContain('D5-405');
    expect(result.actionItems.some(item => item.includes('D5-405'))).toBe(true);
    expect(result.actionItems.length).toBeLessThanOrEqual(3);
  });

  it('5. Handles long informational notice without action keywords gracefully', () => {
    const notice: Notice = {
      id: 'custom-long-info',
      nguon: 'Gmail',
      nguoi_gui: 'Phòng Công tác Sinh viên',
      tieu_de: 'Giới thiệu câu lạc bộ học thuật học kỳ mới',
      noi_dung:
        'Thân gửi các bạn sinh viên khóa mới, nhà trường hiện có nhiều câu lạc bộ học thuật và ngoại khóa năng động.\n' +
        'Đây là không gian giúp các bạn giao lưu, chia sẻ kinh nghiệm học đại học và mở rộng mối quan hệ bạn bè.\n' +
        'Thông tin chi tiết về các gian hàng giới thiệu sẽ được cập nhật thường xuyên trên bản tin điện tử của trường trong suốt học kỳ.',
      thoi_gian_nhan: new Date(BASE).toISOString(),
      da_doc: false,
      loai: 'thong_bao_chung',
      khan: false,
    };
    expect(notice.noi_dung.length).toBeGreaterThan(200);
    const result = summarizeNoticeLocal(notice);
    expect(result.summaryText.length).toBeGreaterThan(20);
    expect(result.actionItems).toEqual(['Tin tham khảo — không yêu cầu nộp bài']);
  });

  it('summarizeBatchLocal summarizes a period batch locally in < 50ms', () => {
    const start = performance.now();
    const batch = summarizeBatchLocal(sampleFixtures);
    expect(performance.now() - start).toBeLessThan(50);
    expect(batch.so_thong_bao).toBe(sampleFixtures.length);
    expect(batch.muc).toHaveLength(sampleFixtures.length);
    expect(batch.tong_quan).toContain(`${sampleFixtures.length} thông báo`);
  });
});
