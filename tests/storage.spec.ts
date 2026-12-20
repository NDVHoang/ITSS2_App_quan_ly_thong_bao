import { expect, test } from '@playwright/test';
import { createStore, startDemo } from '../src/model';
import { hydrateStore, persistStore } from '../src/storage';

test('Khôi phục các bản ghi còn dùng được, giữ lịch và tin gốc khi đầy bộ nhớ', () => {
  const state = startDemo(createStore(), 'demo', ['Teams']);
  const saved = hydrateStore({...state, notices:[null,...state.notices], tasks:[null], conflicts:[{}]});
  expect(saved.notices).toEqual(state.notices);
  expect(saved.tasks).toEqual([]);
  expect(saved.conflicts).toEqual([]);
  saved.summaryCache['web-assignment'] = {summaryText:'Tóm tắt',actionItems:['Nộp bài']};
  let written = '';
  persistStore(saved, {setItem(_, value) {
    if (JSON.parse(value).summaryCache['web-assignment']) throw new DOMException('Full','QuotaExceededError');
    written = value;
  }});
  expect(JSON.parse(written)).toMatchObject({notices:state.notices, suggestions:state.suggestions,summaryCache:{}});
});

test('Dữ liệu Team A giữ lựa chọn, nguồn hạn và hai lượt nhắc đã phát', () => {
  const restored = hydrateStore({version:2, audioEnabled:true, tasks:[{
    id:'t', thong_bao_goc_id:'first', tieu_de:'Bài tập', thoi_gian:'2030-01-10T13:00Z',
    nhac_truoc_gio:0.5, notifiedFor:'old', reminderStage:2, reminderReceivedAt:'2030-01-10T12:45Z',
  }], conflictHistory:[{id:'review', taskId:'t', oldNoticeId:'first', newNoticeId:'second',
    oldDeadline:'2030-01-08T13:00Z', newDeadline:'2030-01-10T13:00Z', oldSnippet:'Tin cũ', newSnippet:'Tin mới',
    status:'used_new', chosenDeadline:'2030-01-10T13:00Z', resolvedAt:'2030-01-02T10:00Z'}]});
  expect(restored.soundEnabled).toBe(true);
  expect(restored.conflicts[0]).toMatchObject({status:'accepted',noticeId:'second',oldDeadlineNoticeId:'first'});
  expect(restored.tasks[0].deadlineNoticeId).toBe('second');
  expect(restored.tasks[0].reminderDeliveries?.map(d=>d.round)).toEqual([1,2]);
});

test('Khôi phục lịch sử Team A sau khi đề xuất đã chuyển thành nhiệm vụ', () => {
  const state = hydrateStore({version:2, tasks:[{
    id:'task-first', thong_bao_goc_id:'first', tieu_de:'Bài tập', thoi_gian:'2030-01-10T13:00Z',
  }], conflictHistory:[{id:'review', taskId:'suggestion-first', targetKind:'suggestion', oldNoticeId:'first',
    newNoticeId:'second', oldDeadline:'2030-01-08T13:00Z', newDeadline:'2030-01-10T13:00Z',
    oldSnippet:'Tin cũ', newSnippet:'Tin mới', status:'used_new', chosenDeadline:'2030-01-10T13:00Z', resolvedAt:'2030-01-02T10:00Z'}]});
  expect(state.conflicts[0].taskId).toBe('task-first');
  expect(state.tasks[0].deadlineNoticeId).toBe('second');
  expect(hydrateStore(state).conflicts).toEqual(state.conflicts);
});

test('Bỏ trường hỏng, vẫn đọc được tin, đề xuất và lịch sử hợp lệ', () => {
  const demo = startDemo(createStore(), 'demo', ['Teams']);
  const change = {thong_bao_id:'n',truong:'dia_diem',gia_tri_cu:'A',gia_tri_moi:'B',luc:'2030-01-01T10:00Z'};
  const state = hydrateStore({...demo, clockOffset:1e30,
    notices:[{...demo.notices[0],canh_bao_ai:{},assignment:{deadlineExcerpt:[]}}],
    suggestions:[{...demo.suggestions[0],dia_diem:{},deadlineExcerpt:[],thay_doi:[change,{...change,gia_tri_moi:{}}]}]});
  expect(state.suggestions[0].dia_diem).toBeUndefined();
  expect(state.suggestions[0].deadlineExcerpt).toBeUndefined();
  expect(state.suggestions[0].thay_doi).toEqual([change]);
  expect(state.notices[0].canh_bao_ai).toBeUndefined();
  expect(state.notices[0].assignment?.deadlineExcerpt).toBeUndefined();
  expect(state.clockOffset).toBe(0);
});
