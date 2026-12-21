import { expect, it } from 'vitest';
import { classifyInput, classifyOutput } from '../src/schemas/classify.js';

it('keeps ambiguous assignments as proposals with an empty deadline and original excerpt',()=>{
  const result=classifyOutput.parse({loai:'lich',khan:false,do_tin_cay:.95,ly_do:'Đã nhận diện bài tập, hạn chưa rõ',lich:{tieu_de:'Bài tập 03',mon_hoc:'Toán',nhan:'bai_tap',thoi_gian:'',deadlineExcerpt:'nộp trước buổi học sau'}});
  expect(result.lich?.thoi_gian).toBe('');
  expect(result.lich?.deadlineExcerpt).toBe('nộp trước buổi học sau');
});

it('accepts unresolved deadline changes but rejects malformed or missing date fields',()=>{
  const change={loai:'thay_doi_lich',khan:false,do_tin_cay:.9,ly_do:'Đổi hạn',thay_doi:{lich_id:'task-03',kieu:'doi_gio',thoi_gian_moi:''}};
  expect(classifyOutput.safeParse(change).success).toBe(true);
  expect(classifyOutput.safeParse({...change,thay_doi:{...change.thay_doi,thoi_gian_moi:'2030-02-31T23:00:00+07:00'}}).success).toBe(false);
  expect(classifyOutput.safeParse({...change,thay_doi:{lich_id:'task-03',kieu:'doi_gio'}}).success).toBe(false);
});

it('passes receipt timestamp, notification ID and explicit task link to the model',()=>{
  const input=classifyInput.parse({id:'notice-03',lich_id:'task-03',nguon:'Gmail',tieu_de:'Bài tập 03',noi_dung:'Hạn nộp lúc 23h ngày mai',thoi_gian_nhan:'2030-01-01T10:00:00+07:00',thoi_gian_hien_tai:'2030-01-02T10:00:00+07:00',lich_hien_co:[]});
  expect(input).toMatchObject({id:'notice-03',lich_id:'task-03',thoi_gian_nhan:'2030-01-01T10:00:00+07:00'});
});

it('rejects contradictory classification payloads instead of applying a second action',()=>{
  const general = {loai:'thong_bao_chung',khan:false,do_tin_cay:0.92,ly_do:'Tài liệu tham khảo'};
  const lich = {tieu_de:'Bài tập 03',nhan:'bai_tap',thoi_gian:''};
  const thay_doi = {lich_id:null,kieu:'huy'};
  for (const result of [{...general,lich},{...general,thay_doi},
    {...general,loai:'lich',lich,thay_doi},{...general,loai:'thay_doi_lich',lich,thay_doi}]) {
    expect(classifyOutput.safeParse(result).success).toBe(false);
  }
});
