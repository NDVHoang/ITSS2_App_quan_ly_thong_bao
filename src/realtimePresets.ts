import { epoch, inputDate } from './dates';
import type { Notice, Source, Store, Update } from './model';
import { assignmentCode, normalize } from './extraction';

export type PresetId =
  | 'normal_zalo'
  | 'urgent_room'
  | 'assignment_clear'
  | 'assignment_vague'
  | 'deadline_conflict';

export interface RealtimePresetMeta {
  id: PresetId;
  shortLabel: string;
  badge: string;
  nguon: Source;
  nguoi_gui: string;
  tieu_de: string;
  summary: string;
  urgent?: boolean;
}

export const REALTIME_PRESETS: readonly RealtimePresetMeta[] = [
  {
    id: 'normal_zalo',
    shortLabel: 'Mẫu 1 · Tin thường',
    badge: 'Tin thường',
    nguon: 'Zalo',
    nguoi_gui: 'Nhóm lớp',
    tieu_de: 'Tài liệu ôn tập đã có trong nhóm',
    summary: 'Chia sẻ slide ôn tập tuần này, không khẩn, không tạo nhiệm vụ.',
  },
  {
    id: 'urgent_room',
    shortLabel: 'Mẫu 2 · Đổi phòng khẩn cấp',
    badge: 'Khẩn cấp',
    nguon: 'Teams',
    nguoi_gui: 'Giảng viên Công nghệ Web',
    tieu_de: 'Thông báo đổi phòng học',
    summary: 'Đổi phòng hôm nay từ D3-301 sang D5-402 · kích hoạt cảnh báo khẩn.',
    urgent: true,
  },
  {
    id: 'assignment_clear',
    shortLabel: 'Mẫu 3 · Bài tập có deadline',
    badge: 'Đề xuất mới',
    nguon: 'Teams',
    nguoi_gui: 'Giảng viên Công nghệ Web',
    tieu_de: 'Bài tập 03 – Thiết kế giao diện web',
    summary: 'Hạn nộp 23:59 sau 2 ngày (giờ VN) · tạo đề xuất nhiệm vụ.',
  },
  {
    id: 'assignment_vague',
    shortLabel: 'Mẫu 4 · Deadline mơ hồ',
    badge: 'Thiếu hạn',
    nguon: 'Gmail',
    nguoi_gui: 'Giảng viên Tiếng Nhật',
    tieu_de: 'Chuẩn bị bài đọc cho buổi học tiếp theo',
    summary: 'Nộp trước buổi học sau · tạo đề xuất yêu cầu tự bổ sung hạn.',
  },
  {
    id: 'deadline_conflict',
    shortLabel: 'Mẫu 5 · Mâu thuẫn deadline',
    badge: 'Đối chiếu hạn',
    nguon: 'Gmail',
    nguoi_gui: 'Giảng viên Công nghệ Web',
    tieu_de: 'Cập nhật hạn nộp Bài tập 03',
    summary: 'Đổi hạn Bài tập 03 sang 17:00 sau 3 ngày · kích hoạt đối chiếu hạn.',
  },
] as const;

export function isPresetId(value: unknown): value is PresetId {
  return typeof value === 'string' && REALTIME_PRESETS.some(p => p.id === value);
}

function vnDatePlusDays(baseMs: number, days: number): { ymd: string; dmy: string } {
  const ymd = inputDate(baseMs + days * 86400000).slice(0, 10);
  const [y, m, d] = ymd.split('-');
  return { ymd, dmy: `${d}/${m}/${y}` };
}

function vnIsoAt(ymd: string, hhmm: string): string {
  return new Date(epoch(`${ymd}T${hhmm}`)).toISOString();
}

export function buildPresetNotice(
  presetId: PresetId,
  eventId: string,
  nowMs: number,
  state: Store,
): { notice: Notice; update?: Update } {
  const thoi_gian_nhan = new Date(nowMs).toISOString();

  if (presetId === 'normal_zalo') {
    return {
      notice: {
        id: eventId,
        nguon: 'Zalo',
        nguoi_gui: 'Nhóm lớp',
        tieu_de: 'Tài liệu ôn tập đã có trong nhóm',
        noi_dung:
          'Nhóm lớp đã chia sẻ slide ôn tập tuần này. Mọi người xem trong mục Tệp khi thuận tiện nhé.',
        thoi_gian_nhan,
        da_doc: false,
        loai: 'thong_bao_chung',
        khan: false,
      },
    };
  }

  if (presetId === 'urgent_room') {
    return {
      notice: {
        id: eventId,
        nguon: 'Teams',
        nguoi_gui: 'Giảng viên Công nghệ Web',
        tieu_de: 'Thông báo đổi phòng học',
        noi_dung:
          'Lớp Công nghệ Web sắp bắt đầu. Đổi phòng học hôm nay từ D3-301 sang D5-402. Giờ học giữ nguyên.',
        thoi_gian_nhan,
        da_doc: false,
        loai: 'thay_doi_lich',
        khan: true,
        oldInfo: 'D3-301',
        newInfo: 'D5-402',
        changeField: 'dia_diem',
      },
    };
  }

  if (presetId === 'assignment_clear') {
    const { ymd, dmy } = vnDatePlusDays(nowMs, 2);
    const thoi_gian = vnIsoAt(ymd, '23:59');
    const tieu_de = 'Bài tập 03 – Thiết kế giao diện web';
    const noi_dung = `Môn Công nghệ Web: Thiết kế giao diện trang đăng nhập responsive bằng HTML/CSS. Nộp mã nguồn và ảnh chụp kết quả trên Teams trước 23:59 ngày ${dmy}.`;
    return {
      notice: {
        id: eventId,
        nguon: 'Teams',
        nguoi_gui: 'Giảng viên Công nghệ Web',
        tieu_de,
        noi_dung,
        thoi_gian_nhan,
        da_doc: false,
        loai: 'lich',
        khan: false,
        assignment: {
          tieu_de,
          mon_hoc: 'Công nghệ Web',
          requirements: noi_dung,
          thoi_gian,
          deadlineExcerpt: `trước 23:59 ngày ${dmy}`,
          assignmentCode: '3',
          nhan: 'bai_tap',
        },
      },
    };
  }

  if (presetId === 'assignment_vague') {
    const tieu_de = 'Chuẩn bị bài đọc cho buổi học tiếp theo';
    const noi_dung =
      'Môn Tiếng Nhật: Đọc bài 12, ghi lại 10 từ mới và nộp trước buổi học sau.';
    return {
      notice: {
        id: eventId,
        nguon: 'Gmail',
        nguoi_gui: 'Giảng viên Tiếng Nhật',
        tieu_de,
        noi_dung,
        thoi_gian_nhan,
        da_doc: false,
        loai: 'lich',
        khan: false,
        assignment: {
          tieu_de,
          mon_hoc: 'Tiếng Nhật',
          requirements: noi_dung,
          thoi_gian: '',
          deadlineExcerpt: 'nộp trước buổi học sau',
          assignmentCode: '12',
          nhan: 'bai_tap',
        },
      },
    };
  }

  // presetId === 'deadline_conflict'
  const { ymd, dmy } = vnDatePlusDays(nowMs, 3);
  const dueIso = vnIsoAt(ymd, '17:00');
  const tieu_de = 'Cập nhật hạn nộp Bài tập 03';
  const noi_dung = `Môn Công nghệ Web: Bài tập 03 – Thiết kế giao diện web được thay đổi hạn nộp thành 17:00 ngày ${dmy}.`;

  // Match the saved task (or pending suggestion) for Công nghệ Web + Bài tập 03
  const target = [...state.tasks, ...state.suggestions].find(
    t =>
      t.trang_thai !== 'da_huy' &&
      !('completed' in t && t.completed) &&
      normalize(t.mon_hoc) === normalize('Công nghệ Web') &&
      (t.assignmentCode ?? assignmentCode(t.tieu_de)) === '3',
  );

  const notice: Notice = {
    id: eventId,
    nguon: 'Gmail',
    nguoi_gui: 'Giảng viên Công nghệ Web',
    tieu_de,
    noi_dung,
    thoi_gian_nhan,
    da_doc: false,
    loai: 'thay_doi_lich',
    khan: false,
    ...(target ? { lich_id: target.id } : {}),
    assignment: {
      tieu_de: 'Bài tập 03 – Thiết kế giao diện web',
      mon_hoc: 'Công nghệ Web',
      requirements: noi_dung,
      thoi_gian: dueIso,
      deadlineExcerpt: `17:00 ngày ${dmy}`,
      assignmentCode: '3',
      nhan: 'bai_tap',
    },
  };

  return target
    ? { notice, update: { id: target.id, field: 'thoi_gian', value: dueIso } }
    : { notice };
}
