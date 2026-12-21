import { expect, test } from '@playwright/test';
import { deadlineIn, extractAssignment, suggestDeadline } from '../src/extraction';

const received = '2026-11-17T10:00:00+07:00'; // Thứ Ba
for (const [text, iso] of [
  ['Deadline bài tập tuần 8: 18h thứ 5 tuần này.', '2026-11-19T11:00:00.000Z'],
  ['Nộp slide trước 23h59 thứ 6 tuần sau.', '2026-11-27T16:59:00.000Z'],
  ['Deadline Lab 3, môn IT4409, phòng D3-301: 18h30 T5 tuần tới', '2026-11-26T11:30:00.000Z'],
  ['Hạn nộp thứ sáu tuần sau lúc 8 giờ tối', '2026-11-27T13:00:00.000Z'],
  ['Nộp trước CN tuần này lúc 12 giờ trưa', '2026-11-22T05:00:00.000Z'],
  ['Nộp vào chủ nhật tuần sau lúc 9 giờ 15 phút sáng', '2026-11-29T02:15:00.000Z'],
  ['Hạn chót nộp đồ án: 14 giờ 30 ngày 24 tháng 11 năm 2026.', '2026-11-24T07:30:00.000Z'],
  ['Hạn nộp ngày 3 tháng 1 năm 2027 lúc 3h chiều', '2027-01-03T08:00:00.000Z'],
  ['Nộp slide báo cáo trước 8 giờ tối ngày 19 tháng 11 năm 2026.', '2026-11-19T13:00:00.000Z'],
  ['Bài tập 03 giao ngày 17/11 lúc 8h. Hạn nộp báo cáo trước 20:00 ngày 22/11/2026.', '2026-11-22T13:00:00.000Z'],
  ['Nộp trước 23:59 ngày 25/11/2026.', '2026-11-25T16:59:00.000Z'],
  ['Hạn nộp 12 giờ sáng ngày kia', '2026-11-18T17:00:00.000Z'],
]) {
  test(text, () => expect(deadlineIn(text, received).thoi_gian).toBe(iso));
}

test('Tuần sau tính từ thứ Hai theo ngày nhận ICT, kể cả qua năm', () => {
  expect(deadlineIn('Nộp trước T2 tuần sau 8h', '2026-12-27T17:01Z').thoi_gian).toBe('');
  expect(deadlineIn('Nộp trước T2 tuần sau 8h sáng', '2026-12-27T17:01Z').thoi_gian).toBe('2027-01-04T01:00:00.000Z');
});

for (const text of [
  'Deadline bài tập tuần 8: thứ 5 tuần này', 'Hạn nộp lúc 18: ngày mai',
  'Nộp trước 24h ngày mai', 'Nộp trước 8 giờ 75 ngày mai', 'Hạn nộp 23:00:80 ngày mai',
  'Giao bài lúc 08:00 ngày 17/11. Nộp vào tuần sau.',
  'Hạn nộp ngày mai. Học lúc 09:00.', 'Hạn nộp ngày mai, giao bài lúc 08:00.',
  'Hạn nộp 19h hoặc 20h ngày mai', 'Hạn nộp 20h ngày 19/11/2026 hoặc 20/11/2026',
  'Nộp trước 9h ngày 31 tháng 11 năm 2026', 'Nộp trước 8h ngày 16/11', 'Nộp trước 8h ngày 03/01',
  'Nộp trước 9h ngày 19/11/27', 'Nộp trước 9h ngày 19 tháng 11 năm 27',
]) {
  test(`Không đoán: ${text}`, () => {
    const result = deadlineIn(text, received);
    expect(result.thoi_gian).toBe('');
    expect(result.deadlineExcerpt).toBeTruthy();
  });
}

test('Không dùng đồng hồ máy khi ngày nhận lỗi', () => {
  expect(deadlineIn('Nộp trước 23h T6 tuần sau', 'bad').thoi_gian).toBe('');
  expect(deadlineIn('Nộp trước 23h 25/11', 'bad').thoi_gian).toBe('');
});

test('Trích môn, mã bài và hạn trong thân tin thay vì ngày giao hoặc tiêu đề', () => {
  const noi_dung = 'Giao bài ngày 17/11 lúc 8h. Gia hạn đến 23:59 ngày 28/11/2026 cho bài tập Lab 04 môn Cơ sở dữ liệu.';
  expect(extractAssignment({tieu_de:'Gia hạn Lab 04', noi_dung, thoi_gian_nhan:received})).toMatchObject({
    tieu_de:'Gia hạn Lab 04', requirements:noi_dung, mon_hoc:'Cơ sở dữ liệu', assignmentCode:'lab4', thoi_gian:'2026-11-28T16:59:00.000Z',
  });
});

test('Nhận mã môn, không lấy thêm cụm hạn hoặc gán bài cho tin thường', () => {
  const parse = (noi_dung: string) => extractAssignment({tieu_de:'Thông báo tự nhập', noi_dung, thoi_gian_nhan:received});
  expect(parse('Nộp bài tập 03 môn it4409 trước 23:59 ngày 25/11/2026.')).toMatchObject({mon_hoc:'IT4409', assignmentCode:'3', thoi_gian:'2026-11-25T16:59:00.000Z'});
  expect(parse('Nộp bài đọc môn Tiếng Nhật trước buổi học sau.')).toMatchObject({mon_hoc:'Tiếng Nhật', thoi_gian:''});
  expect(parse('Nhóm lớp đã chia sẻ slide ôn tập tuần này.')).toBeUndefined();
  expect(parse('Không cần nộp slide tuần sau.')).toBeUndefined();
});

test('Giữ nguyên giờ và ngày thiếu năm để người dùng xác nhận', () => {
  for (const text of ['Nộp trước 23:59 ngày 25/11', 'Hạn chót: 14 giờ 30 ngày 24 tháng 11', 'Nộp slide trước 8 giờ tối ngày 19']) {
    expect(deadlineIn(text, received)).toEqual({deadlineExcerpt:text, thoi_gian:''});
  }
});

test('Gợi ý riêng năm gần nhất không ở quá khứ theo ICT, không điền hạn', () => {
  for (const [text, expected] of [
    ['Hạn nộp 23:00 ngày 25/11', '2026-11-25T16:00:00.000Z'],
    ['Hạn nộp 23h 03/01', '2027-01-03T16:00:00.000Z'],
    ['Nộp trước 8 giờ tối ngày 19 tháng 11', '2026-11-19T13:00:00.000Z'],
    ['Nộp trước 09h ngày 17/11', '2027-11-17T02:00:00.000Z'],
    ['Nộp trước 9h sáng ngày 29/02', '2028-02-29T02:00:00.000Z'],
  ]) {
    const result = deadlineIn(text, received);
    expect(result.thoi_gian).toBe('');
    expect(suggestDeadline(result.deadlineExcerpt, received)).toBe(expected);
  }
  expect(suggestDeadline('Hạn 7h sáng ngày 01/01', '2026-12-31T18:00Z')).toBe('2027-01-01T00:00:00.000Z');
});

test('Không gợi ý cho hạn thiếu giờ, mâu thuẫn, sai ngày hoặc đã ghi năm', () => {
  for (const excerpt of ['Hạn 25/11', 'Hạn 31/02 lúc 9h', 'Hạn 25/11 lúc 25h', 'Hạn 25/11 hoặc 26/11 lúc 9h', 'Hạn 9h ngày 19', 'Hạn 9h ngày 19/11/2027', 'Hạn 9h ngày 19 tháng 11 năm 27', 'Hạn 9h mai']) {
    expect(suggestDeadline(excerpt, received)).toBe('');
  }
  expect(suggestDeadline('Hạn 9h ngày 19/11', 'bad')).toBe('');
});

test('Tiêu đề đổi hạn không che ngày thiếu năm trong thân tin', () => {
  const result = deadlineIn('Đổi hạn bài tập 03\nHạn nộp mới: 20:00 26/11.', received);
  expect(result.thoi_gian).toBe('');
  expect(suggestDeadline(result.deadlineExcerpt,received)).toBe('2026-11-26T13:00:00.000Z');
});

test('Không chọn buổi cho giờ viết tắt, kể cả ngày đã rõ', () => {
  for (const time of ['2h','2 giờ','2h30','2:15','8h','2 giờ 30 phút']) {
    expect(deadlineIn(`Hạn nộp ${time} ngày mai`,received).thoi_gian, time).toBe('');
    expect(suggestDeadline(`Hạn nộp ${time} ngày 18/11`,received), time).toBe('');
  }
});

test('Nhận buổi trước hoặc sau giờ, giữ giờ 24h và khoảng thời gian tương đối', () => {
  for (const [text,iso] of [
    ['Nộp trước 2h chiều mai','2026-11-18T07:00:00.000Z'],
    ['Hạn nộp lúc 2h sáng mai','2026-11-17T19:00:00.000Z'],
    ['Hạn nộp chiều nay lúc 2h30','2026-11-17T07:30:00.000Z'],
    ['Hạn nộp 2 giờ chiều nay','2026-11-17T07:00:00.000Z'],
    ['Hạn nộp 02:00 ngày mai','2026-11-17T19:00:00.000Z'],
    ['Hạn nộp 14h ngày mai','2026-11-18T07:00:00.000Z'],
    ['Hạn nộp sau 2h','2026-11-17T05:00:00.000Z'],
    ['Hạn nộp 15 phút nữa','2026-11-17T03:15:00.000Z'],
    ['Hạn nộp lát nữa',''], ['Hạn nộp tí nữa',''], ['Hạn nộp 2h',''],
  ]) expect(deadlineIn(text,received).thoi_gian,text).toBe(iso);
});
