import { describe, expect, it } from 'vitest';
import { summarizeBatchLocal, summarizeNoticeLocal } from '../summarizer';
import { fixtures } from '../model';
import type { Notice } from '../model';

const BASE = Date.parse('2026-12-15T10:00:00+07:00');

describe('summarizer local engine', () => {
  const sampleFixtures = fixtures(BASE);

  it('uses preset summary for long web-assignment and unclear-assignment fixtures (> 200 chars)', () => {
    const web = sampleFixtures.find(n => n.id === 'web-assignment')!;
    const unclear = sampleFixtures.find(n => n.id === 'unclear-assignment')!;
    expect(web.noi_dung.length).toBeGreaterThan(200);
    expect(unclear.noi_dung.length).toBeGreaterThan(200);

    const webSum = summarizeNoticeLocal(web);
    expect(webSum.isPreset).toBe(true);
    expect(webSum.summaryText).toContain('Công nghệ Web');
    expect(webSum.actionItems.length).toBeGreaterThanOrEqual(1);

    const unclearSum = summarizeNoticeLocal(unclear);
    expect(unclearSum.isPreset).toBe(true);
    expect(unclearSum.summaryText).toContain('Bài 12');
  });

  it('summarizes long custom notices (< 100 words, < 50ms) and extracts action items', () => {
    const notice: Notice = {
      id: 'custom-long-it',
      nguon: 'Teams',
      nguoi_gui: 'TS. Nguyễn Văn A',
      tieu_de: 'Bài tập lớn Cơ sở dữ liệu',
      noi_dung:
        'Chào cả lớp, tuần này chúng ta hoàn thiện thiết kế lược đồ quan hệ cho môn Cơ sở dữ liệu.\n' +
        'Các nhóm chuẩn bị biểu đồ ERD chuẩn hóa dạng 3NF và viết đầy đủ script SQL tạo bảng.\n' +
        'Nộp file báo cáo PDF kèm mã nguồn SQL trên eHust trước 23:59 ngày 22/12.\n' +
        'Lưu ý bắt buộc ghi rõ MSSV từng thành viên ở trang bìa.',
      thoi_gian_nhan: new Date(BASE).toISOString(),
      da_doc: false,
      loai: 'lich',
      khan: false,
    };
    const t0 = performance.now();
    const res = summarizeNoticeLocal(notice);
    expect(performance.now() - t0).toBeLessThan(50);
    expect(res.summaryText.split(/\s+/).length).toBeLessThan(100);
    expect(res.summaryText).toContain('23:59 ngày 22/12');
    expect(res.actionItems.length).toBeGreaterThanOrEqual(1);
    expect(res.actionItems.length).toBeLessThanOrEqual(3);
  });

  it('returns reference fallback when long notice has no action keywords', () => {
    const notice: Notice = {
      id: 'custom-long-ref',
      nguon: 'Gmail',
      nguoi_gui: 'Phòng CTSV',
      tieu_de: 'Giới thiệu câu lạc bộ',
      noi_dung:
        'Thân gửi các bạn sinh viên khóa mới, nhà trường hiện có nhiều câu lạc bộ học thuật và ngoại khóa năng động.\n' +
        'Đây là không gian giúp các bạn giao lưu, chia sẻ kinh nghiệm học đại học và mở rộng mối quan hệ bạn bè.\n' +
        'Thông tin chi tiết về các gian hàng giới thiệu sẽ được cập nhật thường xuyên trên bản tin điện tử của trường.',
      thoi_gian_nhan: new Date(BASE).toISOString(),
      da_doc: false,
      loai: 'thong_bao_chung',
      khan: false,
    };
    expect(notice.noi_dung.length).toBeGreaterThan(200);
    const res = summarizeNoticeLocal(notice);
    expect(res.actionItems).toEqual(['Tin tham khảo — không yêu cầu nộp bài']);
  });

  it('preserves negation and conditions in extracted actions', () => {
    const notice = { ...sampleFixtures[0], id: 'custom-conditions', noi_dung: 'Không nộp bài qua Teams. Chỉ gửi bài qua eHust nếu giảng viên yêu cầu.' };
    expect(summarizeNoticeLocal(notice).actionItems).toEqual([
      'Không nộp bài qua Teams.', 'Chỉ gửi bài qua eHust nếu giảng viên yêu cầu.',
    ]);
  });

  it('summarizes a batch locally in < 50ms', () => {
    const t0 = performance.now();
    const batch = summarizeBatchLocal(sampleFixtures);
    expect(performance.now() - t0).toBeLessThan(50);
    expect(batch.so_thong_bao).toBe(sampleFixtures.length);
    expect(batch.muc).toHaveLength(sampleFixtures.length);
  });
});
