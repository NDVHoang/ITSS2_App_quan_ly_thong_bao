import { epoch, inputDate } from '../dates';
import type { Notice, Source } from '../model';
import type { PresetId as LegacyPresetSlot } from '../realtimePresets';

export type DemoPresetId =
  | 'demo-study-material'
  | 'demo-campus-news'
  | 'demo-urgent-room-change'
  | 'demo-web-assignment'
  | 'demo-class-slides'
  | 'demo-japanese-ambiguous-deadline'
  | 'demo-web-deadline-update';

export type DemoSceneId = 'scene-01' | 'scene-02' | 'scene-03' | 'scene-04' | 'scene-05';

export type DemoPresetTone = 'normal' | 'urgent' | 'assignment' | 'conflict';

export interface DemoSceneMeta {
  id: DemoSceneId;
  code: string;
  title: string;
  timeRange: string;
  allowSendScene?: boolean;
}

export interface DemoPresetMeta {
  id: DemoPresetId;
  legacySlot: LegacyPresetSlot;
  scene: DemoSceneId;
  order: number;
  source: Source;
  sender: string;
  contextLabel?: string;
  shortTitle: string;
  title: string;
  expectedBehavior: string;
  expectedBadge: string;
  tone: DemoPresetTone;
  speakerCue: string;
  requiresSavedWebTask?: boolean;
}

export const DEMO_SCENES: readonly DemoSceneMeta[] = [
  {
    id: 'scene-01',
    code: '01',
    title: 'Buổi sáng – Nhiều nguồn thông báo',
    timeRange: '0:00–0:40',
    allowSendScene: true,
  },
  {
    id: 'scene-02',
    code: '02',
    title: 'Trước giờ học – Thay đổi khẩn cấp',
    timeRange: '0:40–1:40',
  },
  {
    id: 'scene-03',
    code: '03',
    title: 'Buổi trưa – Bài tập giữa hàng loạt thông báo',
    timeRange: '1:40–2:50',
    allowSendScene: true,
  },
  {
    id: 'scene-04',
    code: '04',
    title: 'Buổi chiều – Deadline không rõ ràng',
    timeRange: '2:50–3:55',
  },
  {
    id: 'scene-05',
    code: '05',
    title: 'Buổi tối – Thay đổi deadline',
    timeRange: '3:55–5:00',
  },
] as const;

export const DEMO_PRESETS: readonly DemoPresetMeta[] = [
  {
    id: 'demo-study-material',
    legacySlot: 'normal_zalo',
    scene: 'scene-01',
    order: 1,
    source: 'Zalo',
    sender: 'Nguyễn Minh Anh',
    contextLabel: 'ITSS2 – Nhóm 5',
    shortTitle: 'Tài liệu ôn tập tuần này',
    title: 'Tài liệu ôn tập tuần này',
    expectedBehavior: 'Tin thông thường · không cảnh báo khẩn · không tạo nhiệm vụ.',
    expectedBadge: 'Tin thường',
    tone: 'normal',
    speakerCue: 'Gửi khi Speaker bắt đầu nói về việc kiểm tra điện thoại vào buổi sáng.',
  },
  {
    id: 'demo-campus-news',
    legacySlot: 'normal_zalo',
    scene: 'scene-01',
    order: 2,
    source: 'eHust',
    sender: 'Phòng Công tác sinh viên',
    shortTitle: 'Ngày hội Câu lạc bộ sinh viên',
    title: 'Thông tin về Ngày hội Câu lạc bộ sinh viên',
    expectedBehavior: 'Tin thông thường · không cảnh báo khẩn · không tạo nhiệm vụ.',
    expectedBadge: 'Tin thường',
    tone: 'normal',
    speakerCue: 'Gửi sau tin 01 khoảng 2–3 giây, khi Speaker nhắc đến nhiều nguồn thông báo.',
  },
  {
    id: 'demo-urgent-room-change',
    legacySlot: 'urgent_room',
    scene: 'scene-02',
    order: 3,
    source: 'Teams',
    sender: 'Nguyễn Văn Nam',
    contextLabel: 'Lớp Công nghệ Web',
    shortTitle: 'Đổi phòng D3-301 → D5-402',
    title: '[KHẨN] Thay đổi phòng học buổi học hôm nay',
    expectedBehavior: 'Banner khẩn cấp · âm báo/rung · hiện rõ D3-301 → D5-402 · không tạo bài tập.',
    expectedBadge: 'Khẩn cấp',
    tone: 'urgent',
    speakerCue: 'Gửi ngay khi Speaker nói: "いつもの教室はD3の301号室です。" (Phòng học thường ngày của mình là D3-301.)',
  },
  {
    id: 'demo-web-assignment',
    legacySlot: 'assignment_clear',
    scene: 'scene-03',
    order: 4,
    source: 'Teams',
    sender: 'Nguyễn Văn Nam',
    contextLabel: 'Lớp Công nghệ Web',
    shortTitle: 'Bài tập 03 – Công nghệ Web',
    title: 'Bài tập 03 – Thiết kế giao diện web',
    expectedBehavior: 'Tạo đề xuất Chờ xác nhận · đúng môn & hạn 23:59 (+2 ngày) · lưu với nhắc trước 8 giờ.',
    expectedBadge: 'Bài tập',
    tone: 'assignment',
    speakerCue: 'Gửi khi Speaker bắt đầu nói: "授業が終わって、今は昼休みです。" (Buổi học đã kết thúc và bây giờ là giờ nghỉ trưa.)',
  },
  {
    id: 'demo-class-slides',
    legacySlot: 'normal_zalo',
    scene: 'scene-03',
    order: 5,
    source: 'Zalo',
    sender: 'Trần Quốc Huy',
    contextLabel: 'Lớp CNTT',
    shortTitle: 'Slide bài giảng hôm nay (gây nhiễu)',
    title: 'Slide bài giảng hôm nay',
    expectedBehavior: 'Tin thường đẩy bài Web xuống dưới, nhưng bài Web vẫn nổi bật ở Chờ xác nhận.',
    expectedBadge: 'Tin nhiễu',
    tone: 'normal',
    speakerCue: 'Gửi ngay sau tin 04 khoảng 2–3 giây.',
  },
  {
    id: 'demo-japanese-ambiguous-deadline',
    legacySlot: 'assignment_vague',
    scene: 'scene-04',
    order: 6,
    source: 'Gmail',
    sender: '佐藤先生',
    shortTitle: 'Bài tập Tiếng Nhật (hạn mơ hồ)',
    title: '[Tiếng Nhật] Chuẩn bị bài 12 cho buổi học tiếp theo',
    expectedBehavior: 'Tạo đề xuất "Cần bổ sung hạn nộp" · không đoán giờ · tự nhập 08:00 ngày kia & nhắc trước 1 ngày.',
    expectedBadge: 'Hạn mơ hồ',
    tone: 'assignment',
    speakerCue: 'Gửi sau khi Minh đã lưu nhiệm vụ Công nghệ Web và Speaker chuyển sang bài tập tiếng Nhật.',
  },
  {
    id: 'demo-web-deadline-update',
    legacySlot: 'deadline_conflict',
    scene: 'scene-05',
    order: 7,
    source: 'Gmail',
    sender: 'Nguyễn Văn Nam',
    shortTitle: 'Gia hạn Bài tập 03 → 17:00 (+3 ngày)',
    title: '[Công nghệ Web] Cập nhật hạn nộp Bài tập 03 – Thiết kế giao diện web',
    expectedBehavior: 'Khớp bài Web đã lưu · bật Đối chiếu hạn (Teams vs Gmail) · không tạo task thứ hai.',
    expectedBadge: 'Mâu thuẫn hạn',
    tone: 'conflict',
    speakerCue: 'CHỈ gửi sau khi nhiệm vụ Công nghệ Web đã được xác nhận và lưu thành công.',
    requiresSavedWebTask: true,
  },
] as const;

export function isDemoPresetId(value: unknown): value is DemoPresetId {
  return typeof value === 'string' && DEMO_PRESETS.some(p => p.id === value);
}

export function getDemoPreset(id: DemoPresetId): DemoPresetMeta {
  return DEMO_PRESETS.find(p => p.id === id)!;
}

function vnDatePlusDays(baseMs: number, days: number): { ymd: string; dmy: string } {
  const ymd = inputDate(baseMs + days * 86400000).slice(0, 10);
  const [y, m, d] = ymd.split('-');
  return { ymd, dmy: `${d}/${m}/${y}` };
}

function vnIsoAt(ymd: string, hhmm: string): string {
  return new Date(epoch(`${ymd}T${hhmm}`)).toISOString();
}

export function formatDemoPresetContent(id: DemoPresetId, baseMs: number): string {
  const plus2 = vnDatePlusDays(baseMs, 2);
  const plus3 = vnDatePlusDays(baseMs, 3);

  switch (id) {
    case 'demo-study-material':
      return 'Mình vừa tổng hợp lại slide và tài liệu tham khảo của tuần này rồi nhé. Mọi người có thể xem trong mục Tệp của nhóm khi cần nha.';
    case 'demo-campus-news':
      return 'Đại học Bách khoa Hà Nội giới thiệu Ngày hội Câu lạc bộ sinh viên với nhiều hoạt động giao lưu, trải nghiệm và tìm hiểu các câu lạc bộ trong trường. Thông tin chi tiết được đăng trên cổng thông tin sinh viên.';
    case 'demo-urgent-room-change':
      return 'Các em lưu ý, do phòng D3-301 gặp sự cố thiết bị, buổi học Công nghệ Web hôm nay sẽ chuyển sang phòng D5-402. Giờ học giữ nguyên. Lớp sắp bắt đầu, các em di chuyển trực tiếp đến phòng mới nhé.';
    case 'demo-web-assignment':
      return `Các em thực hiện Bài tập 03 môn Công nghệ Web: Thiết kế giao diện trang đăng nhập responsive bằng HTML và CSS. Sinh viên nộp mã nguồn và ảnh chụp kết quả thực hiện trên Teams. Hạn nộp: 23:59 ngày ${plus2.dmy}.`;
    case 'demo-class-slides':
      return 'Mình vừa xin được slide bài giảng sáng nay của thầy rồi. Mình gửi lên nhóm để mọi người tiện xem lại nhé. Phần ví dụ cuối bài cũng có trong slide luôn đó.';
    case 'demo-japanese-ambiguous-deadline':
      return 'Chào các em,\n\nĐể chuẩn bị cho buổi học tiếp theo, các em hãy đọc trước bài 12 trong giáo trình và ghi lại 10 từ mới kèm theo nghĩa tiếng Việt.\n\nCác em nộp bài trước buổi học sau nhé.\n\nChúc các em học tốt!';
    case 'demo-web-deadline-update':
      return `Chào các em,\n\nTheo phản hồi của lớp, thầy quyết định gia hạn thời gian nộp Bài tập 03 – Thiết kế giao diện web môn Công nghệ Web.\n\nHạn nộp cũ: 23:59 ngày ${plus2.dmy}.\nHạn nộp mới: 17:00 ngày ${plus3.dmy}.\n\nCác yêu cầu về nội dung bài tập và hình thức nộp trên Teams vẫn giữ nguyên.\n\nCác em lưu ý sử dụng thời hạn mới.`;
  }
}

/**
 * Builds a deterministic Notice from a demo preset using the session's fixed baseDateMs.
 * Does NOT force or fake conflict state: Preset 07 flows through the real receive() ->
 * matchTask() -> queueConflict() pipeline on Receiver.
 */
export function buildDemoPresetNotice(
  presetId: DemoPresetId,
  eventId: string,
  receivedAtMs: number,
  baseDateMs: number,
): Notice {
  const meta = getDemoPreset(presetId);
  const noi_dung = formatDemoPresetContent(presetId, baseDateMs);
  const thoi_gian_nhan = new Date(receivedAtMs).toISOString();
  const plus2 = vnDatePlusDays(baseDateMs, 2);
  const plus3 = vnDatePlusDays(baseDateMs, 3);

  const baseNotice: Notice = {
    id: eventId,
    nguon: meta.source,
    nguoi_gui: meta.sender,
    tieu_de: meta.title,
    noi_dung,
    thoi_gian_nhan,
    da_doc: false,
    loai: 'thong_bao_chung',
    khan: false,
  };

  if (presetId === 'demo-study-material' || presetId === 'demo-campus-news' || presetId === 'demo-class-slides') {
    return baseNotice;
  }

  if (presetId === 'demo-urgent-room-change') {
    return {
      ...baseNotice,
      loai: 'thay_doi_lich',
      khan: true,
      oldInfo: 'D3-301',
      newInfo: 'D5-402',
      changeField: 'dia_diem',
    };
  }

  if (presetId === 'demo-web-assignment') {
    return {
      ...baseNotice,
      loai: 'lich',
      khan: false,
      assignment: {
        tieu_de: 'Bài tập 03 – Thiết kế giao diện web',
        mon_hoc: 'Công nghệ Web',
        requirements:
          'Thiết kế giao diện trang đăng nhập responsive bằng HTML và CSS. Nộp mã nguồn và ảnh chụp kết quả thực hiện trên Teams.',
        thoi_gian: vnIsoAt(plus2.ymd, '23:59'),
        deadlineExcerpt: `Hạn nộp: 23:59 ngày ${plus2.dmy}`,
        assignmentCode: '3',
        nhan: 'bai_tap',
      },
    };
  }

  if (presetId === 'demo-japanese-ambiguous-deadline') {
    return {
      ...baseNotice,
      loai: 'lich',
      khan: false,
      assignment: {
        tieu_de: 'Chuẩn bị bài 12 cho buổi học tiếp theo',
        mon_hoc: 'Tiếng Nhật',
        requirements:
          'Đọc trước bài 12 trong giáo trình và ghi lại 10 từ mới kèm theo nghĩa tiếng Việt. Nộp bài trước buổi học sau.',
        thoi_gian: '',
        deadlineExcerpt: 'nộp bài trước buổi học sau',
        assignmentCode: '12',
        nhan: 'bai_tap',
      },
    };
  }

  // demo-web-deadline-update: flows through receive() -> matchTask() -> queueConflict() naturally
  return {
    ...baseNotice,
    loai: 'thay_doi_lich',
    khan: false,
    assignment: {
      tieu_de: 'Bài tập 03 – Thiết kế giao diện web',
      mon_hoc: 'Công nghệ Web',
      requirements:
        'Các yêu cầu về nội dung bài tập và hình thức nộp trên Teams vẫn giữ nguyên.',
      thoi_gian: vnIsoAt(plus3.ymd, '17:00'),
      deadlineExcerpt: `Hạn nộp mới: 17:00 ngày ${plus3.dmy}`,
      assignmentCode: '3',
      nhan: 'bai_tap',
    },
  };
}
