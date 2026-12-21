import { test, expect } from '@playwright/test';
import { deadlineIn, extractAssignment } from '../src/extraction';
import { isUrgent, createStore, startDemo, simulateConflict, receive, receiveClassified, saveTask, resolveConflict, decisionHistory, fireReminders, reminderSchedule, reminderTime, reminderKey, pendingReminders, epoch, lastReceived, sourceTime, updateTask, loadStore, STORAGE_KEY } from '../src/model';
import type { Notice, Store } from '../src/model';

const received = '2030-01-01T10:00:00+07:00';
const now = epoch(received);
const deadline = '2030-01-03T23:00:00+07:00';
function notice(id:string, body:string, title='Bài tập 03', source:Notice['nguon']='Teams'):Notice {
  const n:Notice = {id, nguon:source, tieu_de:title, noi_dung:body, nguoi_gui:'Giảng viên', thoi_gian_nhan:received, da_doc:false, khan:false, loai:'lich'};
  return {...n, assignment:extractAssignment(n)};
}
function saved():Store {
  const state = receive({...createStore(),onboarded:true}, [notice('original','Môn Toán: Giao bài ngày 01/01/2030. Nộp trước 23:00 03/01/2030.')]);
  return saveTask(state, {...state.suggestions[0],repeatReminder:true}, false, now);
}

for (const [body, expected] of [
  ['Giao bài ngày 01/01/2030. Nộp trước 23:00 03/01/2030.', deadline],
  ['Ngày giao 01/01/2030 08:00; hạn nộp 03/01/2030 lúc 23h00.', deadline],
  ['Hạn nộp: 2030-01-03T16:00:00Z.', deadline],
  ['Nộp trước 23h ngày 03/01/2030.', deadline],
  ['Nộp trước buổi học sau.', ''],
  ['Hạn nộp ngày 03/01/2030.', ''],
  ['Hạn nộp 23:00 ngày 03/01.', ''],
  ['Giao ngày 03/01/2030 lúc 23:00. Nộp vào buổi tới.', ''],
  ['Hạn nộp 23:00 31/02/2030.', ''],
  ['Hạn nộp 25:00 03/01/2030.', ''],
  ['Hạn nộp 23:00 ngày mai.', '2030-01-02T23:00:00+07:00'],
  ['Nộp mã nguồn và ảnh chụp trên Teams trước 23:00 03/01/2030.', deadline],
  ['Hạn nộp:\n23:00 ngày 03/01/2030.', deadline],
] as const) {
  test(`Trích hạn: ${body}`, () => {
    const result = deadlineIn(body, received);
    expect(result.deadlineExcerpt).toBeTruthy();
    expect(result.thoi_gian ? epoch(result.thoi_gian) : '').toBe(expected ? epoch(expected) : '');
  });
}

test('Tin thường không thành bài tập; bài tập chưa có ngày vẫn có đề xuất và đoạn hạn',()=>{
  expect(extractAssignment(notice('n','Tài liệu ôn tập đã có.','Tài liệu mới'))).toBeUndefined();
  expect(extractAssignment(notice('n','Không có bài tập, không cần nộp.'))).toBeUndefined();
  const n = notice('n','Môn Toán: Làm bài tập 03, nộp trước buổi học sau.');
  expect(n.assignment).toMatchObject({mon_hoc:'Toán',thoi_gian:'',assignmentCode:'3'});
  const s = receive(createStore(),[n]).suggestions[0];
  expect(s.thong_bao_goc_id).toBe('n');
  expect(s.deadlineExcerpt).toContain('buổi học sau');
});

test('Nguồn tắt giữ lịch sử/lần nhận; bật lại không phát lại fixtures; chống ID trùng trong cùng batch',()=>{
  const n=notice('n','Tin thường','Thông báo');
  let state=receive(createStore(),[n,n]);
  expect(state.notices).toHaveLength(1);
  expect(sourceTime(lastReceived(state,'Teams'))).toBe('10:00 01/01');
  expect(sourceTime(lastReceived(state,'Gmail'))).toBe('Chưa nhận');
  state={...state,onboarded:true,enabled:[]};
  expect(receive(state,[{...n,id:'blocked'}])).toBe(state);
  state=startDemo(state,'custom',['Teams']);
  expect(state.notices).toHaveLength(1);
  expect(lastReceived(state,'Teams')).toBe(received);
  state=receive(state,[{...n,id:'new',thoi_gian_nhan:'2030-01-02T10:00:00+07:00'}]);
  expect(sourceTime(lastReceived(state,'Teams'))).toBe('10:00 02/01');
});

test('Lưu nguyên giá trị đã sửa, liên kết và mốc nhắc; chống lưu hai lần và dữ liệu không hợp lệ',()=>{
  const n=notice('n','Môn Toán: Bài tập 03, nộp trước 23h ngày 03/01/2030.');
  const initial=receive(createStore(),[n]);
  const s={...initial.suggestions[0],tieu_de:'  Tên đã sửa  ',mon_hoc:'Toán rời rạc',nhac_truoc_gio:8 as const};
  expect(saveTask(initial,{...s,tieu_de:' '},false,now)).toBe(initial);
  for(const date of ['', '2030-02-31T10:00','2020-01-01T12:00','bad']) expect(saveTask(initial,{...s,thoi_gian:date},false,now)).toBe(initial);
  const state=saveTask(initial,s,false,now);
  expect(saveTask(state,s,false,now)).toBe(state);
  expect(state.tasks).toHaveLength(1);
  expect(state.tasks[0]).toMatchObject({tieu_de:'Tên đã sửa',mon_hoc:'Toán rời rạc',thong_bao_goc_id:'n',nhac_truoc_gio:8,repeatReminder:false});
});

test('Mâu thuẫn: chờ lựa chọn, giữ cũ, chống tin lặp và cùng thời điểm khác múi giờ',()=>{
  const initial=saved();
  const changed=notice('change','Môn Toán: Bài tập 03, hạn nộp 23h ngày 04/01/2030.','Đổi hạn bài tập 03','Gmail');
  let state=receive(initial,[changed]);
  expect(state.tasks[0].thoi_gian).toBe(initial.tasks[0].thoi_gian);
  expect(state.conflicts).toHaveLength(1);
  expect(state.suggestions).toHaveLength(0);
  expect(receive(state,[{...changed,id:'duplicate'}]).conflicts).toHaveLength(1);
  state=resolveConflict(state,state.conflicts[0].id,false,now);
  expect(state.conflicts[0].status).toBe('kept');
  expect(state.tasks[0]).toEqual(initial.tasks[0]);
  expect(receive(state,[{...changed,id:'duplicate-again'}]).conflicts).toHaveLength(1);
  const equivalent=notice('same','Môn Toán: Bài tập 03, hạn nộp 2030-01-03T16:00:00Z.');
  expect(receive(initial,[equivalent]).conflicts).toHaveLength(0);
});

test('Lịch sử chỉ ghi một lần cho lựa chọn trực tiếp, bỏ qua mục cũ và mục tự đóng', () => {
  const state = receive(saved(), [
    notice('change-1','Môn Toán: Bài tập 03, hạn nộp 23h ngày 04/01/2030.'),
    notice('change-2','Môn Toán: Bài tập 03, hạn nộp 23h ngày 05/01/2030.'),
  ]);
  const id = state.conflicts[0].id;
  const taskId = state.tasks[0].id;
  expect(decisionHistory(state.conflicts,taskId)).toEqual([]);
  const accepted = resolveConflict(state,id,true,now);
  expect(resolveConflict(accepted,id,false,now+1)).toBe(accepted);
  expect(resolveConflict(accepted,id,true,now+2)).toBe(accepted);
  expect(decisionHistory(accepted.conflicts,taskId)).toMatchObject([{noticeId:'change-1',status:'accepted'}]);
  expect(decisionHistory(accepted.conflicts,'task-other')).toEqual([]);
  expect(decisionHistory([{...state.conflicts[0],status:'accepted'}],taskId)).toEqual([]);
});

test('Quyết định trên đề xuất theo đúng ID nhiệm vụ khi lưu', () => {
  const initial = startDemo({...createStore(),createdAt:now},'demo',['Teams']);
  const suggestion = initial.suggestions[0];
  const pending = receiveClassified(initial, notice('change','Hạn mới'), {
    id:suggestion.id, field:'thoi_gian', value:'2030-01-06T23:00:00+07:00',
  });
  const kept = resolveConflict(pending,pending.conflicts[0].id,false,now);
  const state = saveTask(kept,{...suggestion,thoi_gian:deadline},false,now);
  expect(decisionHistory(state.conflicts,state.tasks[0].id)).toMatchObject([{
    taskId:'task-web-assignment', oldDeadlineNoticeId:'web-assignment', noticeId:'change',status:'kept',
  }]);
});

test('Chấp nhận hạn mới đổi phiên, tính lại nhắc; hạn thiếu giờ và mâu thuẫn lỗi thời không ghi đè',()=>{
  const initial=saved();
  const fired=fireReminders(initial,reminderTime(initial.tasks[0]));
  const n=notice('change','Môn Toán: Bài tập 03, hạn nộp 23h ngày 04/01/2030.');
  let state=receive(fired,[n]);
  state=resolveConflict(state,state.conflicts[0].id,true,now);
  expect(state.tasks[0].deadlineVersion).toBe(1);
  expect(state.tasks[0].notifiedFor).toBeUndefined();
  expect(reminderTime(state.tasks[0])).toBe(epoch('2030-01-04T22:00+07:00'));
  const ambiguous=notice('unclear','Môn Toán: Bài tập 03, hạn nộp ngày 05/01/2030.');
  state=receive(state,[ambiguous]);
  const pending=state.conflicts.find(c=>c.status==='pending')!;
  expect(pending.newDeadline).toBe('');
  expect(resolveConflict(state,pending.id,true,now)).toBe(state);
  const stale=receive(initial,[n]);
  const edited={...stale,tasks:[updateTask(stale.tasks[0],{...stale.tasks[0],thoi_gian:'2030-01-06T23:00+07:00'})]};
  expect(resolveConflict(edited,stale.conflicts[0].id,true,now)).toBe(edited);
  expect(resolveConflict(edited,stale.conflicts[0].id,false,now).conflicts[0].status).toBe('kept');
});

test('Ghép chính xác môn/mã bài; không ghép tên gần giống; ID rõ ưu tiên, ID lạ không ghép nhầm',()=>{
  const initial=saved();
  for(const n of [notice('other','Môn Toán: Bài tập 04, hạn nộp 23h ngày 04/01/2030.'),notice('course','Môn Lý: Bài tập 03, hạn nộp 23h ngày 04/01/2030.'),notice('unknown','Bài tập 03, hạn nộp 23h ngày 04/01/2030.')]) {
    expect(receive(initial,[n]).conflicts).toHaveLength(0);
    expect(receive(initial,[n]).suggestions).toHaveLength(1);
  }
  const explicit={...notice('id','Bài tập mới: nộp trước 23h ngày 04/01/2030.','Thay đổi'),lich_id:initial.tasks[0].id};
  expect(receive(initial,[explicit]).conflicts).toHaveLength(1);
  expect(receive(initial,[{...explicit,lich_id:'missing'}]).conflicts).toHaveLength(0);
  const ambiguous={...initial,tasks:[...initial.tasks,{...initial.tasks[0],id:'other-task'}]};
  expect(receive(ambiguous,[notice('duplicate-code','Môn Toán: Bài tập 03, hạn nộp 23h ngày 04/01/2030.')]).conflicts).toHaveLength(0);
});

test('AI update hạn luôn chờ, nguồn tắt không được tạo mục chờ hoặc thay đổi task',()=>{
  const initial=saved();
  const n=notice('update','Nội dung thay đổi','Đổi giờ');
  const update={id:initial.tasks[0].id,field:'thoi_gian' as const,value:'2030-01-04T23:00+07:00'};
  expect(receiveClassified({...initial,enabled:[]},n,update).conflicts).toHaveLength(0);
  const state=receiveClassified(initial,n,update);
  expect(state.tasks).toEqual(initial.tasks);
  expect(state.conflicts).toHaveLength(1);
  expect(receiveClassified(state,n,update)).toBe(state);
});

test('Hai lượt nhắc đúng mốc, không quá hai, không lặp lại sau JSON round trip; tắt lặp/dừng/quá hạn',()=>{
  let state=saved();
  const task=state.tasks[0];
  const schedule=reminderSchedule(task);
  expect(schedule).toEqual([{round:1,at:epoch(deadline)-3600000},{round:2,at:epoch(deadline)-900000}]);
  expect(fireReminders(state,schedule[0].at-1)).toBe(state);
  state=fireReminders(state,schedule[0].at);
  expect(state.tasks[0].reminderDeliveries).toHaveLength(1);
  expect(fireReminders(state,schedule[0].at+1)).toBe(state);
  const reloaded=JSON.parse(JSON.stringify(state)) as Store;
  expect(fireReminders(reloaded,schedule[0].at+1)).toBe(reloaded);
  expect(pendingReminders({...state.tasks[0],repeatReminder:false},schedule[1].at)).toHaveLength(0);
  state=fireReminders(state,schedule[1].at);
  expect(state.tasks[0].reminderDeliveries?.map(d=>d.round)).toEqual([1,2]);
  expect(fireReminders(state,schedule[1].at+1)).toBe(state);
  for(const stopped of [{...task,completed:true},{...task,trang_thai:'da_huy' as const},{...task,reminderStoppedFor:reminderKey(task)}]) {
    expect(fireReminders({...state,tasks:[stopped]},schedule[0].at).tasks[0].reminderDeliveries).toHaveLength(0);
  }
  expect(fireReminders({...state,tasks:[task]},epoch(deadline)).tasks[0].reminderDeliveries).toHaveLength(0);
});

test('Đổi hạn sau lượt đầu tạo phiên mới; cùng thời điểm/đổi mốc nhắc không phát lại lượt đã gửi',()=>{
  const initial=saved();
  const fired=fireReminders(initial,reminderTime(initial.tasks[0]));
  const t=fired.tasks[0];
  const same=updateTask(t,{...t,thoi_gian:'2030-01-03T16:00Z',nhac_truoc_gio:2});
  expect(reminderKey(same)).toBe(reminderKey(t));
  expect(pendingReminders(same,now).map(r=>r.round)).toEqual([2]);
  const edited=updateTask(t,{...t,thoi_gian:'2030-01-05T23:00+07:00'});
  expect(reminderKey(edited)).not.toBe(reminderKey(t));
  expect(pendingReminders(edited,now).map(r=>r.round)).toEqual([1,2]);
  const state=fireReminders({...fired,tasks:[edited]},reminderTime(edited));
  expect(state.tasks[0].reminderDeliveries).toHaveLength(2);
  expect(state.tasks[0].reminderDeliveries?.[1].key).toBe(reminderKey(edited));
});

test('Giữ form mở qua giờ nhắc: bản nháp cũ không ghi đè log mới hoặc trạng thái hoàn thành',()=>{
  const initial=saved();
  const draft={...initial.tasks[0],tieu_de:'Tên sửa trong bản nháp'};
  const fired=fireReminders(initial,reminderTime(initial.tasks[0]));
  const state=saveTask(fired,draft,true,reminderTime(initial.tasks[0]));
  expect(state.tasks[0].reminderDeliveries).toEqual(fired.tasks[0].reminderDeliveries);
  expect(state.tasks[0].notifiedFor).toBe(fired.tasks[0].notifiedFor);
  expect(pendingReminders(state.tasks[0],now).map(r=>r.round)).toEqual([2]);
  const completed={...fired,tasks:[{...fired.tasks[0],completed:true}]};
  expect(saveTask(completed,draft,true,now).tasks[0].completed).toBe(true);
});

test('Hạn ở tiêu đề cũng được trích xuất khi nội dung xác định bài tập',()=>{
  const n=notice('title-deadline','Môn Toán: Làm bài tập và nộp trên Teams.','Bài tập 03 · Hạn nộp 23:00 03/01/2030');
  expect(epoch(n.assignment!.thoi_gian)).toBe(epoch(deadline));
});

test('Reload tương thích v2 cũ: lựa chọn mặc định, cờ đã nhắc và đã đọc được giữ',()=>{
  const state=saved();
  const legacy={...state,tasks:[{...state.tasks[0],reminderDeliveries:undefined,notifiedFor:'legacy',reminderReceivedAt:received}],soundEnabled:undefined,permissions:undefined,alertedIds:undefined,conflicts:undefined};
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>key===STORAGE_KEY?JSON.stringify(legacy):null}});
  try {
    const reloaded=loadStore();
    expect(reloaded.soundEnabled).toBe(false);
    expect(reloaded.tasks[0].reminderDeliveries).toHaveLength(1);
    expect(pendingReminders(reloaded.tasks[0],now).map(r=>r.round)).toEqual([2]);
    expect(reloaded.alertedIds).toContain('original');
    expect(reloaded.conflicts).toEqual([]);
  } finally {
    if(original)Object.defineProperty(globalThis,'localStorage',original);else Reflect.deleteProperty(globalThis,'localStorage');
  }
});

test('Hạn tự chọn ghi riêng với hạn đề xuất; không nhận ngày cũ hoặc đề xuất lỗi thời', () => {
  const original = saved();
  const changed = notice('change', 'Môn Toán: Bài tập 03, hạn nộp 23h ngày 04/01/2030.');
  const state = receive(original, [changed]);
  const conflict = state.conflicts[0];
  expect(resolveConflict(state, conflict.id, '2029-01-04T09:00', now)).toBe(state);
  const task = state.tasks[0];
  const edited = saveTask(state, {...task, priority:'high', thoi_gian:'2030-01-09T15:00'}, true, now);
  expect(edited.tasks[0].priority).toBe('high');
  expect(resolveConflict(edited, conflict.id, '2030-01-05T09:00', now)).toBe(edited);
  const resolved = resolveConflict(state, conflict.id, '2030-01-05T09:00', now);
  expect(resolved.tasks[0]).toMatchObject({thoi_gian:'2030-01-05T02:00:00.000Z', deadlineVersion:1});
  expect(decisionHistory(resolved.conflicts, task.id)).toMatchObject([{
    status:'custom', newDeadline:conflict.newDeadline, resultingDeadline:'2030-01-05T02:00:00.000Z',
  }]);
});

test('Mô phỏng lại sau khi giữ hạn tạo đề xuất mới, không lặp mục chờ', () => {
  const demo = startDemo({...createStore(),createdAt:now}, 'demo', ['Teams','Zalo']);
  const first = simulateConflict(demo, now);
  expect(first.conflicts).toHaveLength(1);
  expect(simulateConflict(first, now).conflicts).toHaveLength(1);
  const kept = resolveConflict(first,first.conflicts[0].id,false,now);
  const second = simulateConflict(kept,now);
  expect(second.conflicts[1].status).toBe('pending');
  expect(second.conflicts[1].newDeadline).not.toBe(first.conflicts[0].newDeadline);
});

test('Từ chối cập nhật nhiệm vụ đã hủy hoặc không còn tồn tại', () => {
  const state = saved();
  const draft = {...state.tasks[0],tieu_de:'Tên mới'};
  state.tasks[0].trang_thai = 'da_huy';
  expect(saveTask(state,draft,true,now)).toBe(state);
  expect(saveTask(state,{...draft,id:'missing'},true,now)).toBe(state);
});

test('Nhận diện việc sắp diễn ra, không báo khẩn chỉ vì cần chuẩn bị tài liệu',()=>{
  for(const text of ['Lớp chuẩn bị bắt đầu','Lát nữa kiểm tra đầu giờ','Tí nữa lớp mình họp',
    'Tý nữa nộp bài','Chút nữa thi','Sắp đến giờ học','Ít phút nữa vào lớp']) expect(isUrgent(text),text).toBe(true);
  for(const text of ['Chuẩn bị tài liệu cho tuần sau','Không đổi phòng, vẫn học như cũ',
    'Tí nữa mình gửi slide tham khảo','Không cần nộp bài lát nữa','Chuẩn bị bài đọc','Lát nữa có thi không?']) expect(isUrgent(text),text).toBe(false);
});
