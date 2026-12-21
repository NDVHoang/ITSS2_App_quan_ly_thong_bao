import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Store } from '../src/model';
import { createStore, decisionHistory, epoch, receive, saveTask } from '../src/model';
import { extractAssignment } from '../src/extraction';
import { fixed, freezeDemoClock } from './demo-clock';

const key='nhip-hoc-mvp-v2';
const read=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as Store,key);
async function start(page:Page, interview=false) {
  await freezeDemoClock(page);
  await page.goto(interview?'/?interview=1':'/');
  await page.getByRole('button',{name:'Để sau',exact:true}).click();
}
async function custom(page:Page,title:string,body:string,linked?:string,source='Teams') {
  await page.getByRole('region',{name:'Bảng điều khiển mô phỏng',exact:true}).getByRole('button',{name:'Gửi thông báo tự nhập',exact:true}).click();
  const form=page.getByRole('dialog',{name:'Gửi thông báo tự nhập',exact:true});
  await form.getByLabel('Nguồn',{exact:true}).selectOption(source);
  await form.getByLabel('Tiêu đề',{exact:true}).fill(title);
  await form.getByLabel('Nội dung',{exact:true}).fill(body);
  if(linked)await form.getByLabel('Liên kết nhiệm vụ (nếu biết)').selectOption(linked);
  await form.getByRole('button',{name:'Gửi',exact:true}).click();
  await expect(form).toHaveCount(0);
}
async function newTask(page:Page,repeat=false) {
  const data=await read(page);
  await page.goto(`/?interview=1#/s03/new/${data.suggestions[0].id}`);
  await page.getByLabel('Nhắc lặp',{exact:true}).setChecked(repeat);
  await page.getByRole('button',{name:'Lưu nhiệm vụ',exact:true}).click();
  await expect.poll(async()=>(await read(page)).tasks.length).toBe(1);
  return (await read(page)).tasks[0];
}

test('Nguồn: giờ Việt Nam, quyền và công tắc giữ sau reload; bật lại chờ tin thật',async({page},info)=>{
  await start(page);
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  const teams=page.locator('.source-option').filter({has:page.locator('strong',{hasText:/^Teams$/})});
  await expect(teams).toContainText('Lần nhận cuối: 10:00 01/01');
  await expect(teams).toContainText('Quyền mô phỏng: Đã cấp');
  await expect(teams.locator('.source-status').first()).toBeVisible();
  await expect(teams.locator('time')).toBeVisible();
  await page.screenshot({path:`artifacts/screenshots/${info.project.name}-mvp-sources-before.png`,fullPage:true});
  await page.getByLabel('Teams',{exact:false}).uncheck();
  await page.reload();
  await expect(page.getByLabel('Teams',{exact:false})).not.toBeChecked();
  await expect(teams).toContainText('10:00 01/01');
  await expect(teams.locator('time')).toBeVisible();
  await page.screenshot({path:`artifacts/screenshots/${info.project.name}-mvp-sources-disabled-reload.png`,fullPage:true});
  await page.getByRole('link',{name:'Trang chủ',exact:true}).click();
  const panel=page.getByRole('region',{name:'Bảng điều khiển mô phỏng',exact:true});
  await panel.getByRole('button',{name:'Gửi thông báo khẩn cấp',exact:true}).click();
  expect((await read(page)).notices).toHaveLength(4);
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  await page.getByLabel('Teams',{exact:false}).check();
  await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  expect((await read(page)).notices).toHaveLength(4);
  await page.clock.fastForward(60000);
  await panel.getByRole('button',{name:'Gửi thông báo',exact:true}).click();
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  await expect(teams).toContainText('10:01 01/01');
  await expect(teams.locator('time')).toBeVisible();
  await page.screenshot({path:`artifacts/screenshots/${info.project.name}-mvp-sources.png`,fullPage:true});
  for(const source of ['Teams','Gmail','Zalo','eHust'])await page.getByRole('checkbox',{name:source}).uncheck();
  await expect(page.getByText(/Hãy chọn ít nhất một nguồn/)).toBeVisible();
  await page.reload();
  expect((await read(page)).enabled).toEqual([]);
});

test('Âm báo: mặc định tắt, chỉ một chuỗi mỗi tin khẩn nhận mới, không phát lại khi mở/reload',async({page})=>{
  await page.addInitScript(()=>{
    let tones=0;
    Object.defineProperty(window,'__tones',{get:()=>tones});
    class AudioMock {
      state='running';currentTime=0;destination={};sampleRate=44100;
      resume(){return Promise.resolve();}
      createBuffer(){return {};}
      createBufferSource(){return {buffer:null,connect(){},start(){}};}
      createOscillator(){return {frequency:{setValueAtTime(){}},onended:null,connect(){},disconnect(){},start(){tones++;},stop(){}};}
      createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};}
    }
    Object.defineProperty(window,'AudioContext',{value:AudioMock});
    Object.defineProperty(navigator,'vibrate',{value:()=>{throw new Error('Không hỗ trợ');}});
  });
  await start(page);
  const panel=page.getByRole('region',{name:'Bảng điều khiển mô phỏng',exact:true});
  await panel.getByRole('button',{name:'Gửi thông báo khẩn cấp',exact:true}).click();
  expect(await page.evaluate('window.__tones')).toBe(0);
  await page.clock.fastForward(5000);
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  await expect(page.getByLabel('Âm báo tin khẩn')).not.toBeChecked();
  await page.getByLabel('Âm báo tin khẩn').check();
  await page.getByRole('link',{name:'Trang chủ',exact:true}).click();
  await panel.getByRole('button',{name:'Gửi thông báo',exact:true}).click();
  expect(await page.evaluate('window.__tones')).toBe(0);
  await page.clock.fastForward(5000);
  await panel.getByRole('button',{name:'Gửi thông báo khẩn cấp',exact:true}).click();
  await expect(page.getByRole('alert', {name:'Thông báo hệ thống mô phỏng'})).toBeVisible();
  expect(await page.evaluate('window.__tones')).toBe(1);
  await page.getByRole('link',{name:'Thông báo',exact:true}).click();
  await page.clock.fastForward(5000);
  await page.locator('.notification-item').filter({hasText:'Đổi giờ thực hành'}).first().click();
  expect(await page.evaluate('window.__tones')).toBe(1);
  await page.reload();
  expect(await page.evaluate('window.__tones')).toBe(0);
  expect((await read(page)).soundEnabled).toBe(true);
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  await page.getByLabel('Teams',{exact:false}).uncheck();
  await panel.getByRole('button',{name:'Gửi thông báo khẩn cấp',exact:true}).click();
  expect(await page.evaluate('window.__tones')).toBe(0);
});

test('Âm thanh bị chặn và không có rung vẫn hiện banner; lựa chọn được giữ',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(window,'AudioContext',{value:class {constructor(){throw new Error('Blocked');}}});
    Object.defineProperty(navigator,'vibrate',{value:undefined});
  });
  await start(page);
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  await page.getByLabel('Âm báo tin khẩn').check();
  await expect(page.getByText(/Trình duyệt chưa cho phép âm thanh/)).toBeVisible();
  await page.getByRole('link',{name:'Trang chủ',exact:true}).click();
  await page.getByRole('region',{name:'Bảng điều khiển mô phỏng',exact:true}).getByRole('button',{name:'Gửi thông báo khẩn cấp',exact:true}).click();
  await expect(page.getByRole('alert', {name:'Thông báo hệ thống mô phỏng'})).toBeVisible();
  await expect(page.getByText(/Âm báo đang bị chặn/)).toBeVisible();
  await page.reload();
  await expect(page.locator('.phone-banner')).toHaveCount(0);
  expect((await read(page)).soundEnabled).toBe(true);
});

test('Nguyên văn nhiều dòng dài, kết hợp lọc/đã đọc và badge giữ sau reload',async({page},info)=>{
  await start(page);
  const data=await read(page);
  const body='Dòng đầu\n\n'+('Nội dung nguyên văn '.repeat(150))+'\nDòng cuối';
  data.notices=Array.from({length:25},(_,i)=>({id:`long-${i}`,nguon:i%2?'Gmail':'Teams',nguoi_gui:'Giảng viên',tieu_de:`Tin dài ${i}`,noi_dung:body,thoi_gian_nhan:new Date(fixed.getTime()+i*1000).toISOString(),loai:'thong_bao_chung',khan:i%2===0,da_doc:false}));
  await page.evaluate(({key,data})=>localStorage.setItem(key,JSON.stringify(data)),{key,data});
  await page.goto('/#/notifications');
  await page.reload();
  await page.getByRole('button',{name:'Sau',exact:true}).click();
  await page.getByLabel('Nguồn',{exact:true}).selectOption('Teams');
  await page.getByRole('button',{name:'Tin khẩn',exact:true}).click();
  await expect(page.getByRole('navigation',{name:'Phân trang thông báo'})).toContainText('Trang 1/2');
  await page.locator('.notification-item').first().click();
  const original=page.getByRole('region',{name:'Nội dung thông báo'});
  await expect(original.locator('.notice-original-text')).toHaveText(body);
  await expect(original).toContainText('Teams');
  await expect(page.locator('.unread-count')).toContainText('24 tin chưa đọc');
  await page.screenshot({path:`artifacts/screenshots/${info.project.name}-mvp-long-notice.png`,fullPage:true});
  expect(await page.locator('.app-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.getByLabel('Nguồn',{exact:true}).selectOption('Gmail');
  await expect(page.locator('.notification-item')).toHaveCount(0);
  await page.reload();
  // Filters reset on route remount/reload, read state persists by notification ID.
  await expect(page.getByLabel('Nguồn',{exact:true})).toHaveValue('all');
  expect((await read(page)).notices.find(n=>n.id==='long-24')?.da_doc).toBe(true);
  await expect(page.locator('.unread-count')).toContainText('24 tin chưa đọc');
});

for(const mode of ['network','missing-fields','bad-date','ambiguous-ai'] as const) {
  test(`Bài tập tự nhập và xác nhận khi AI ${mode}`,async({page})=>{
    await page.route('**/classify',route=>mode==='network'?route.abort():route.fulfill({json:{loai:'lich',khan:false,do_tin_cay:.95,ly_do:'Bài tập',lich:mode==='missing-fields'?{tieu_de:'Bài tập'}:{tieu_de:'Bài tập AI',mon_hoc:'Toán',nhan:'bai_tap',thoi_gian:mode==='bad-date'?'2030-02-31T23:00+07:00':'2030-01-09T23:59+07:00'}}}));
    await start(page);
    const body=mode==='ambiguous-ai'?'Môn Toán: Bài tập 09, nộp trước buổi học sau.':'Môn Toán: Giao bài tập 09 ngày 01/01/2030. Hạn nộp 23:00 04/01/2030.';
    await custom(page,'Bài tập 09',body);
    const state=await read(page);
    const suggestion=state.suggestions.at(-1)!;
    expect(suggestion.thong_bao_goc_id).toBe(state.notices[0].id);
    expect(suggestion.deadlineExcerpt).toContain(mode==='ambiguous-ai'?'buổi học sau':'04/01/2030');
    expect(suggestion.thoi_gian ? epoch(suggestion.thoi_gian) : '').toBe(mode==='ambiguous-ai'?'':epoch('2030-01-04T23:00+07:00'));
    if(mode!=='ambiguous-ai')expect(state.notices[0].canh_bao_ai).toBeTruthy();
    await page.goto(`/#/s03/new/${suggestion.id}`);
    await expect(page.locator('.original-notice')).toContainText(body);
    if(mode==='ambiguous-ai') {
      await page.getByRole('button',{name:'Lưu nhiệm vụ',exact:true}).click();
      await expect(page.locator('#deadline-error')).toContainText('ngày và giờ hợp lệ');
    }
    await page.getByLabel('Tên nhiệm vụ').fill('Bài đã xác nhận');
    await page.getByLabel('Môn học',{exact:true}).fill('Toán rời rạc');
    await page.getByLabel('Hạn nộp',{exact:false}).fill('2020-01-01T10:00');
    await page.getByRole('button',{name:'Lưu nhiệm vụ',exact:true}).click();
    await expect(page.locator('#deadline-error')).toContainText('sau thời gian hiện tại');
    await page.getByLabel('Hạn nộp',{exact:false}).fill('2030-01-06T20:00');
    await page.getByRole('radio',{name:'8 giờ',exact:true}).check();
    await page.getByRole('button',{name:'Lưu nhiệm vụ',exact:true}).click();
    const task=(await read(page)).tasks[0];
    expect(task).toMatchObject({tieu_de:'Bài đã xác nhận',mon_hoc:'Toán rời rạc',nhac_truoc_gio:8,thong_bao_goc_id:state.notices[0].id});
    await page.goto(`/#/s04/${task.id}`);
    await expect(page.locator('.detail-title')).toContainText('Bài đã xác nhận');
    await expect(page.locator('.detail-card')).toContainText('20:00');
    await page.reload();
    expect((await read(page)).tasks).toHaveLength(1);
  });
}

test('Mâu thuẫn qua tin tự nhập: đóng/giữ/nhận, nguồn và nguyên văn; hạn thiếu giờ không ghi đè',async({page},info)=>{
  await page.route('**/classify',route=>route.abort());
  await start(page);
  const task=await newTask(page,true);
  const originalDeadline=task.thoi_gian;
  await custom(page,'Đổi hạn','Hạn nộp mới: 23:00 06/01/2030.',task.id,'Gmail');
  expect((await read(page)).tasks[0].thoi_gian).toBe(originalDeadline);
  await page.getByRole('button',{name:/^Đối chiếu:/}).click();
  const dialog=page.getByRole('dialog',{name:'Đối chiếu hạn nộp',exact:true});
  await expect(dialog).toContainText('Gmail');
  await expect(dialog).toContainText('Teams');
  await expect(dialog).toContainText('Hạn nộp mới: 23:00 06/01/2030.');
  await page.screenshot({path:`artifacts/screenshots/${info.project.name}-mvp-conflict.png`,fullPage:true});
  await dialog.getByRole('button',{name:'Đóng đối chiếu',exact:true}).click();
  await page.reload();
  expect((await read(page)).tasks[0].thoi_gian).toBe(originalDeadline);
  expect((await read(page)).conflicts[0].status).toBe('pending');
  await page.getByRole('button',{name:/^Đối chiếu:/}).click();
  await dialog.getByRole('button',{name:'Giữ hạn cũ',exact:true}).click();
  expect((await read(page)).tasks[0].thoi_gian).toBe(originalDeadline);
  await custom(page,'Đổi hạn lần hai','Hạn nộp mới: 23:00 07/01/2030.',task.id);
  await page.getByRole('button',{name:/^Đối chiếu:/}).click();
  await dialog.getByRole('button',{name:'Chấp nhận hạn mới',exact:true}).click();
  const changed=(await read(page)).tasks[0];
  expect(epoch(changed.thoi_gian)).toBe(epoch('2030-01-07T23:00+07:00'));
  expect(changed.deadlineVersion).toBe(1);
  await custom(page,'Thiếu giờ','Hạn nộp mới ngày 08/01/2030.',task.id);
  await page.getByRole('button',{name:/^Đối chiếu:/}).click();
  await expect(dialog.getByRole('button',{name:'Chấp nhận hạn mới',exact:true})).toBeDisabled();
  await page.keyboard.press('Escape');
  expect(epoch((await read(page)).tasks[0].thoi_gian)).toBe(epoch('2030-01-07T23:00+07:00'));
});

async function mockDeadlineChange(page: Page, taskId: string, proposed: string) {
  const requests: {id:string; lich_id:string; thoi_gian_hien_tai:string}[] = [];
  await page.route('**/classify', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({json:{
      loai:'thay_doi_lich', khan:false, do_tin_cay:0.98, ly_do:'Cập nhật hạn',
      thay_doi:{lich_id:taskId, kieu:'doi_gio', thoi_gian_moi:proposed},
    }});
  });
  return requests;
}

test('T22 · Tin thiếu giờ chặn hạn AI tự điền, giữ hạn và lưu căn cứ sau F5', async ({page}) => {
  await start(page);
  const task = await newTask(page);
  const requests = await mockDeadlineChange(page, task.id, '2030-01-08T23:59:00+07:00');
  const body = 'Hạn nộp mới ngày 08/01/2030.';
  await custom(page, 'Thông báo bài 03', body, task.id, 'Gmail');
  expect(requests).toMatchObject([{lich_id:task.id, thoi_gian_hien_tai:fixed.toISOString()}]);
  const pending = await read(page);
  expect(pending.notices[0]).toMatchObject({id:requests[0].id, changeField:'thoi_gian'});
  expect(pending.conflicts).toMatchObject([{newDeadline:'', status:'pending'}]);
  await page.getByRole('button', {name:/^Đối chiếu:/}).click();
  const dialog = page.getByRole('dialog', {name:'Đối chiếu hạn nộp'});
  await expect(dialog).toContainText('Chưa xác định');
  await expect(dialog.getByText('Chấp nhận hạn mới')).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.reload();
  expect((await read(page)).conflicts).toEqual(pending.conflicts);
  await page.getByRole('button', {name:/^Đối chiếu:/}).click();
  await dialog.getByRole('button', {name:'Giữ hạn cũ', exact:true}).click();
  await page.goto(`/#/s04/${task.id}`);
  await page.reload();
  const saved = await read(page);
  expect(saved.tasks).toEqual([task]);
  expect(saved.conflicts).toMatchObject([{
    id:pending.conflicts[0].id, taskId:task.id, status:'kept', oldDeadlineNoticeId:task.thong_bao_goc_id,
    noticeId:requests[0].id, newDeadline:'', resultingDeadline:task.thoi_gian, confirmedAt:'2030-01-01T10:00:00.000+07:00',
  }]);
  const history = page.getByRole('region', {name:'Lịch sử quyết định'});
  await history.getByText('Giữ hạn cũ').click();
  await expect(history).toContainText('Chưa xác định');
  await expect(history).toContainText(body);
});

test('T22 · Đổi hạn qua AI, gửi lại cùng đề xuất và F5 chỉ ghi một quyết định', async ({page}) => {
  await start(page);
  const task = await newTask(page, true);
  const deadline = '2030-01-08T13:00:00.000Z';
  const requests = await mockDeadlineChange(page, task.id, deadline);
  const body = 'Hạn nộp mới: 20:00 08/01/2030.';
  await custom(page, 'Lịch nộp bài 03', body, task.id, 'Gmail');
  const pending = await read(page);
  expect(pending.tasks[0].thoi_gian).toBe(task.thoi_gian);
  expect(pending.notices[0].changeField).toBe('thoi_gian');
  await page.getByRole('button', {name:/^Đối chiếu:/}).click();
  await page.clock.fastForward(60000);
  await page.getByRole('button', {name:'Chấp nhận hạn mới'}).click();
  const confirmed = await read(page);
  expect(confirmed.conflicts).toMatchObject([{
    id:pending.conflicts[0].id, taskId:task.id, oldDeadlineNoticeId:task.thong_bao_goc_id,
    noticeId:requests[0].id, status:'accepted', oldDeadline:task.thoi_gian, newDeadline:deadline,
    resultingDeadline:deadline, confirmedAt:'2030-01-01T10:01:00.000+07:00',
  }]);
  await custom(page, 'Gửi lại lịch nộp', body, task.id, 'Zalo');
  expect(requests).toHaveLength(2);
  expect(requests[1].id).not.toBe(requests[0].id);
  await expect(page.getByRole('button', {name:/^Đối chiếu:/})).toHaveCount(0);
  await page.goto(`/#/s04/${task.id}`);
  await page.reload();
  const saved = await read(page);
  expect(saved.conflicts).toEqual(confirmed.conflicts);
  expect(saved.tasks).toMatchObject([{id:task.id, deadlineNoticeId:requests[0].id, deadlineVersion:1,
    thoi_gian:deadline, thay_doi:[{thong_bao_id:requests[0].id, gia_tri_moi:deadline}]}]);
  await expect(page.locator('.detail-dates')).toContainText('20:00 08/01/2030');
  const history = page.getByRole('region', {name:'Lịch sử quyết định'});
  await expect(history.locator('summary')).toHaveCount(1);
  await history.getByText('Đổi sang hạn mới').click();
  await expect(history).toContainText(requests[0].id);
  await expect(history).not.toContainText(requests[1].id);
});

test('T15–T16 · Đổi rồi giữ hạn, xem đúng hai cặp tin sau F5 và khi mất nguồn', async ({page}, info) => {
  await page.route('**/classify', route => route.abort());
  await start(page, true);
  const task = await newTask(page);
  // Stable source IDs let reviewers reproduce the evidence on both viewports.
  await page.evaluate(() => {
    let sequence = 0;
    Object.defineProperty(crypto, 'randomUUID', {value: () => `deadline-${++sequence}`});
  });
  const review = page.getByRole('button', {name:/^Đối chiếu:/});
  const dialog = page.getByRole('dialog', {name:'Đối chiếu hạn nộp'});
  await custom(page, 'Gia hạn lần một', 'Hạn nộp mới: 23:00 06/01/2030.', task.id, 'Gmail');
  await review.click();
  await dialog.getByText('Chấp nhận hạn mới').click();
  await page.clock.fastForward(60000);
  await custom(page, 'Đề xuất lần hai', 'Hạn nộp mới: 17:00 08/01/2030.', task.id, 'Zalo');
  await review.click();
  await dialog.getByText('Giữ hạn cũ').click();
  const state = await read(page);
  const entries = decisionHistory(state.conflicts, task.id);
  const deadline = '2030-01-06T16:00:00.000Z';
  expect(entries).toMatchObject([
    {taskId:'task-web-assignment', oldDeadlineNoticeId:'custom-deadline-1', noticeId:'custom-deadline-2',
      oldDeadline:deadline, newDeadline:'2030-01-08T10:00:00.000Z', resultingDeadline:deadline,
      status:'kept', confirmedAt:'2030-01-01T10:01:00.000+07:00'},
    {taskId:'task-web-assignment', oldDeadlineNoticeId:'web-assignment', noticeId:'custom-deadline-1',
      oldDeadline:task.thoi_gian, newDeadline:deadline, resultingDeadline:deadline,
      status:'accepted', confirmedAt:'2030-01-01T10:00:00.000+07:00'},
  ]);
  await page.goto(`/?interview=1#/s04/${task.id}`);
  const history = page.getByRole('region', {name:'Lịch sử quyết định'});
  const summaries = history.locator('summary');
  await expect(summaries).toHaveCount(2);
  await page.reload();
  await expect(page.locator('.detail-dates strong').first()).toContainText('23:00 06/01/2030');
  await expect(summaries).toHaveCount(2);
  await expect(summaries.first()).toContainText('Giữ hạn cũ');
  await expect(summaries.first()).toContainText('10:01 01/01/2030 ICT');
  await expect(summaries.last()).toContainText('Đổi sang hạn mới');
  await expect(summaries.last()).toContainText('10:00 01/01/2030 ICT');
  expect((await read(page)).tasks[0].thoi_gian).toBe(deadline);
  expect((await read(page)).conflicts).toEqual(state.conflicts);
  for (const [index, entry] of entries.entries()) {
    await summaries.nth(index).click();
    const pair = history.locator('details[open]');
    for (const id of [entry.oldDeadlineNoticeId, entry.noticeId]) {
      await expect(pair).toContainText('ID tin: ' + id);
      await expect(pair).toContainText(state.notices.find(n => n.id === id)!.noi_dung);
    }
    await expect(pair).toContainText(index === 0 ? '17:00 08/01/2030' : '23:59 03/01/2030');
    await expect(pair).toContainText('23:00 06/01/2030');
    await expect(pair.getByRole('button')).toHaveCount(0);
    await history.screenshot({path:info.outputPath(`decision-${entry.status}.png`)});
    await summaries.nth(index).click();
  }
  await page.evaluate(k => {
    const saved: Store = JSON.parse(localStorage.getItem(k)!);
    saved.notices = saved.notices.filter(n => n.id !== 'custom-deadline-1');
    localStorage.setItem(k, JSON.stringify(saved));
  }, key);
  await page.reload();
  await summaries.first().click();
  await summaries.last().click();
  await expect(history.getByText('Không mở được tin nguồn.')).toHaveCount(2);
  await expect(history.getByText('ID tin: custom-deadline-1')).toHaveCount(2);
  await expect(history.getByText(/Trích đoạn đã lưu:.*23:00 06\/01\/2030/s)).toHaveCount(2);
  await expect(history).toContainText('Đề xuất lần hai');
  expect((await read(page)).conflicts).toEqual(state.conflicts);
  expect((await read(page)).tasks[0].thoi_gian).toBe(deadline);
  await summaries.last().click();
  await history.screenshot({path:info.outputPath('decision-missing.png')});
});

test('T15–T16 · Dữ liệu cũ thiếu lịch sử vẫn mở đúng nhiệm vụ sau F5', async ({page}, info) => {
  await start(page, true);
  const task = await newTask(page);
  await page.goto(`/?interview=1#/s04/${task.id}`);
  await page.evaluate(k => {
    const saved = JSON.parse(localStorage.getItem(k)!);
    delete saved.conflicts;
    localStorage.setItem(k, JSON.stringify(saved));
  }, key);
  await page.reload();
  const history = page.getByRole('region', {name:'Lịch sử quyết định'});
  await expect(history).toContainText('Chưa có quyết định nào.');
  await expect(history.locator('summary')).toHaveCount(0);
  await expect(page.locator('.detail-card')).toContainText(task.id);
  await expect(page.locator('.detail-dates strong').first()).toContainText('23:59 03/01/2030');
  expect((await read(page)).tasks[0].thoi_gian).toBe(task.thoi_gian);
  await history.screenshot({path:info.outputPath('decision-empty.png')});
});

test('Đồng hồ demo: hai lượt, reload không nhắc lại, đổi hạn sau lượt đầu, tắt lặp/hoàn thành/hủy/quá hạn',async({page})=>{
  await start(page,true);
  const task=await newTask(page,true);
  const warp=page.getByRole('button',{name:'Tua đến giờ nhắc',exact:true});
  await warp.click();
  expect((await read(page)).tasks[0].reminderDeliveries?.map(d=>d.round)).toEqual([1]);
  await page.reload();
  await page.clock.fastForward(1000);
  expect((await read(page)).tasks[0].reminderDeliveries).toHaveLength(1);
  await warp.click();
  expect((await read(page)).tasks[0].reminderDeliveries?.map(d=>d.round)).toEqual([1,2]);
  await warp.click();
  expect((await read(page)).tasks[0].reminderDeliveries).toHaveLength(2);
  await page.goto(`/?interview=1#/s03/edit/${task.id}`);
  await page.getByLabel('Hạn nộp').fill('2030-01-07T23:00');
  await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
  await page.goto('/?interview=1#/s02');
  await warp.click();
  let state=await read(page);
  expect(state.tasks[0].deadlineVersion).toBe(1);
  expect(state.tasks[0].reminderDeliveries).toHaveLength(3);
  await page.goto(`/?interview=1#/s03/edit/${task.id}`);
  await page.getByLabel('Nhắc lặp',{exact:true}).uncheck();
  await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
  state=await read(page);
  await page.clock.fastForward(epoch(state.tasks[0].thoi_gian)-(fixed.getTime()+state.clockOffset)-10*60000);
  expect((await read(page)).tasks[0].reminderDeliveries).toHaveLength(3);
  await page.getByRole('button',{name:'Đánh dấu hoàn thành',exact:true}).click();
  await page.reload();
  expect((await read(page)).tasks[0].completed).toBe(true);
  await page.getByRole('button',{name:'Hủy nhiệm vụ',exact:true}).click();
  await page.goto('/?interview=1#/s02');
  await expect(page.getByRole('alert',{name:'Lời nhắc trước hạn'})).toHaveCount(0);
  await page.clock.fastForward(86400000);
  await expect(page.getByRole('alert',{name:'Lời nhắc trước hạn'})).toHaveCount(0);
});

test('Hủy/rời form không tạo task; submit hai lần chỉ lưu một task',async({page})=>{
  await start(page);
  const item=(await read(page)).suggestions[0];
  await page.goto(`/#/s03/new/${item.id}`);
  await page.getByLabel('Tên nhiệm vụ').fill('Bản nháp bị hủy');
  await page.getByRole('button',{name:'Hủy',exact:true}).click();
  expect((await read(page)).tasks).toHaveLength(0);
  await page.goto(`/#/s03/new/${item.id}`);
  await page.getByLabel('Tên nhiệm vụ').fill('Bản nháp rời trang');
  await page.goto('/#/s02');
  expect((await read(page)).tasks).toHaveLength(0);
  await page.goto(`/#/s03/new/${item.id}`);
  await expect(page.getByLabel('Tên nhiệm vụ')).toHaveValue(item.tieu_de);
  await page.locator('.task-form').evaluate((form:HTMLFormElement)=>{form.requestSubmit();form.requestSubmit();});
  await expect.poll(async()=>(await read(page)).tasks.length).toBe(1);
  await page.reload();
  expect((await read(page)).suggestions.some(s=>s.id===item.id)).toBe(false);
});

test('Máy đặt múi giờ khác vẫn lưu/hiển thị hạn theo Việt Nam',async({browser})=>{
  const context=await browser.newContext({baseURL:process.env.DEMO_URL || 'http://127.0.0.1:4173',timezoneId:'America/New_York'});
  const page=await context.newPage();
  try {
    await start(page);
    const task=await newTask(page);
    await page.goto(`/#/s03/edit/${task.id}`);
    await page.getByLabel('Hạn nộp').fill('2030-01-08T20:30');
    await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
    expect((await read(page)).tasks[0].thoi_gian).toBe('2030-01-08T13:30:00.000Z');
    await expect(page.locator('.detail-card')).toContainText('20:30');
  } finally {await context.close();}
});

test('Tiếp nhận API chậm: tắt nguồn trong lúc chờ chặn cả tin, banner và thay đổi lịch',async({page})=>{
  const n={id:'base',nguon:'Teams' as const,tieu_de:'Bài tập 03',noi_dung:'Môn Toán: Bài tập 03, hạn nộp 23h 03/01/2030.',thoi_gian_nhan:fixed.toISOString(),nguoi_gui:'Giảng viên',khan:false,loai:'lich' as const,da_doc:false};
  let state=receive({...createStore(),onboarded:true},[{...n,assignment:extractAssignment(n)}]);
  state=saveTask(state,state.suggestions[0],false,fixed.getTime());
  await page.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state));},{key,state});
  let release:()=>void=()=>{};
  let began:()=>void=()=>{};
  const waiting=new Promise<void>(resolve=>release=resolve);
  const request=new Promise<void>(resolve=>began=resolve);
  await page.route('**/classify',async route=>{began();await waiting;await route.fulfill({json:{loai:'thay_doi_lich',khan:true,do_tin_cay:.95,ly_do:'Thay đổi',thay_doi:{lich_id:state.tasks[0].id,kieu:'doi_gio',thoi_gian_moi:'2030-01-05T23:00+07:00'}}});});
  await page.goto('/');
  await page.getByRole('region',{name:'Bảng điều khiển mô phỏng',exact:true}).getByRole('button',{name:'Gửi thông báo tự nhập',exact:true}).click();
  await page.getByLabel('Liên kết nhiệm vụ (nếu biết)').selectOption(state.tasks[0].id);
  await page.getByLabel('Nội dung',{exact:true}).fill('Đổi hạn: 23h 05/01/2030.');
  await page.getByRole('button',{name:'Gửi',exact:true}).click();
  await request;
  // Escape closes the modal while the request is in flight, allowing source settings to change.
  await page.keyboard.press('Escape');
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  await page.getByLabel('Teams',{exact:false}).uncheck();
  release();
  await expect(page).toHaveURL(/#\/s02$/);
  expect((await read(page)).notices).toHaveLength(1);
  expect((await read(page)).conflicts).toHaveLength(0);
  await expect(page.locator('.phone-banner')).toHaveCount(0);
});

test('Đối chiếu nằm trong điện thoại, quay lại giữ mục chờ, hạn tự chọn lưu qua F5', async ({page}) => {
  await start(page);
  await newTask(page);
  await page.getByRole('button',{name:'Mở bảng điều khiển mô phỏng'}).click();
  await page.locator('.phone-simulation').getByText('Gửi tin mâu thuẫn hạn nộp').click();
  const review = page.getByRole('button',{name:/^Đối chiếu:/});
  await review.click();
  const screen = page.locator('.app-shell').getByRole('dialog',{name:'Đối chiếu hạn nộp'});
  await expect(screen.locator('mark').first()).toBeVisible();
  expect(await screen.evaluate(el => {
    const phone = el.closest('.app-shell')!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return !el.matches(':modal') && r.left >= phone.left && r.top >= phone.top &&
      r.bottom <= phone.bottom && r.right <= phone.right && el.scrollWidth <= el.clientWidth;
  })).toBe(true);
  await page.keyboard.press('Escape');
  await expect(review).toBeFocused();
  await review.click();
  await screen.getByText('Nhập hạn tự chọn').click();
  await screen.getByLabel('Hạn tự chọn', {exact:true}).fill('2030-01-08T12:30');
  await screen.getByText('Lưu hạn tự chọn').click();
  await page.reload();
  const state = await read(page);
  expect(state.tasks[0].thoi_gian).toBe('2030-01-08T05:30:00.000Z');
  expect(state.conflicts[0].status).toBe('custom');
});

test('Tin dài có việc cần làm; đánh dấu theo bộ lọc không ảnh hưởng nguồn khác', async ({page}) => {
  await start(page);
  await page.getByText('Xem tất cả',{exact:true}).click();
  await page.getByLabel('Trạng thái đọc').selectOption('unread');
  await page.getByLabel('Nguồn',{exact:true}).selectOption('Teams');
  await page.locator('.notification-item').click();
  await page.getByRole('button',{name:'Tóm tắt nhanh',exact:true}).click();
  await expect(page.locator('.quick-summary li').first()).toBeVisible();
  await page.getByLabel('Nguồn',{exact:true}).selectOption('Gmail');
  await page.getByText('Đánh dấu tất cả đã đọc').click();
  await page.reload();
  const data = await read(page);
  expect(data.notices.find(n=>n.nguon==='Gmail')?.da_doc).toBe(true);
  expect(data.notices.find(n=>n.nguon==='Zalo')?.da_doc).toBe(false);
  expect(data.summaryCache['web-assignment'].actionItems.length).toBeGreaterThan(0);
});

test('Trang chủ không lồng thẻ và form gửi tin mở trong máy', async ({page}) => {
  await start(page);
  for (const selector of ['.overview-stats','.suggestions-disclosure','.notifications','.notification-item']) {
    await expect(page.locator(selector).first()).toHaveCSS('border-radius','0px');
  }
  await page.getByRole('button',{name:'Mở bảng điều khiển mô phỏng'}).click();
  await page.locator('.phone-simulation').getByText('Gửi thông báo tự nhập').click();
  const form = page.locator('.app-shell').getByRole('dialog',{name:'Gửi thông báo tự nhập'});
  await expect(form).toBeVisible();
  expect(await form.evaluate(el=>el.matches(':modal'))).toBe(false);
  await page.keyboard.press('Escape');
  await expect(form).toHaveCount(0);
});

test('Tin dời lịch không có giờ không được lấy giờ AI kể cả khi thiếu từ khóa hạn', async ({page}) => {
  await start(page);
  const task = await newTask(page);
  await mockDeadlineChange(page,task.id,'2030-01-08T23:59:00+07:00');
  await custom(page,'Dời lịch','Dời sang ngày 08/01/2030.',task.id);
  expect((await read(page)).conflicts[0].newDeadline).toBe('');
  await page.getByRole('button',{name:/^Đối chiếu:/}).click();
  await expect(page.getByRole('button',{name:'Chấp nhận hạn mới'})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Nhập hạn tự chọn'})).toBeEnabled();
});

test('Nhiệm vụ đã hủy chỉ được xem, kể cả qua đường dẫn sửa trực tiếp', async ({page}) => {
  await start(page);
  const task = await newTask(page);
  await page.goto(`/#/s04/${task.id}`);
  await page.getByRole('button',{name:'Hủy nhiệm vụ'}).click();
  await expect(page.getByRole('button',{name:'Chỉnh sửa'})).toBeDisabled();
  await page.goto(`/#/s03/edit/${task.id}`);
  await expect(page.getByText(/Nhiệm vụ đã hủy/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Lưu thay đổi'})).toHaveCount(0);
});

test('Từ lần mở trước không lấy lại tin cũ sau khi tua giờ và tải lại', async ({page}) => {
  await start(page,true);
  await newTask(page);
  await page.getByRole('button',{name:'Tua đến giờ nhắc'}).click();
  await page.getByRole('region',{name:'Bảng điều khiển mô phỏng'}).getByRole('button',{name:'Gửi thông báo',exact:true}).click();
  await page.clock.fastForward(6000);
  await page.reload();
  await page.clock.fastForward(1000);
  await page.reload();
  await page.getByRole('link',{name:'Thông báo',exact:true}).click();
  await page.getByRole('button',{name:'Tóm tắt',exact:true}).click();
  await page.getByRole('button',{name:'Từ lần mở trước'}).click();
  await expect(page.locator('.summary-status')).toContainText('Không có thông báo');
});

test('Bộ nhớ đầy giữ nguyên bản nháp để thử lưu lại', async ({page}) => {
  await start(page);
  const item = (await read(page)).suggestions[0];
  await page.goto(`/#/s03/new/${item.id}`);
  await page.getByLabel('Tên nhiệm vụ').fill('Bản nháp cần giữ');
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      Storage.prototype.setItem = write;
      throw new DOMException('Full','QuotaExceededError');
    };
  });
  await page.getByRole('button',{name:'Lưu nhiệm vụ'}).click();
  await expect(page.locator('.task-form [role=alert]')).toContainText('Chưa lưu');
  await expect(page.getByLabel('Tên nhiệm vụ')).toHaveValue('Bản nháp cần giữ');
  expect((await read(page)).tasks).toHaveLength(0);
  await page.getByRole('button',{name:'Lưu nhiệm vụ'}).click();
  await expect(page.locator('.toast')).toBeInViewport({ratio:1});
  await page.reload();
  expect((await read(page)).tasks).toMatchObject([{tieu_de:'Bản nháp cần giữ'}]);
});

test('Tin chỉ chứa khoảng trắng báo lỗi tại chỗ và cho phép sửa', async ({page}) => {
  await start(page);
  await page.getByRole('region',{name:'Bảng điều khiển mô phỏng'}).getByRole('button',{name:'Gửi thông báo tự nhập'}).click();
  const body = page.getByLabel('Nội dung',{exact:true});
  await body.fill('   ');
  await page.getByRole('button',{name:'Gửi',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('nội dung');
  await expect(body).toBeFocused();
  await body.fill('Lịch học mới');
  await expect(page.locator('.custom-notice [role=alert]')).toHaveCount(0);
  expect(await body.evaluate(el=>el.clientWidth >= el.parentElement!.clientWidth-4)).toBe(true);
});
