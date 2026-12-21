import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { freezeDemoClock } from './demo-clock';
import { isUrgent, receive, createStore, startDemo, sortedTasks, fireReminders, reminderTime, inputDate } from '../src/model';

const key = 'nhip-hoc-mvp-v2';
async function skip(page:Page, interview=false) {await page.goto(interview?'/?interview=1':'/');await page.getByRole('button',{name:'Để sau',exact:true}).click();await expect(page).toHaveURL(/#\/s02$/);}
async function proposal(page:Page, unclear=false) {await page.locator('.suggestions-disclosure').evaluate((el:HTMLDetailsElement)=>{el.open=true;});await page.locator('.suggestion-card').filter({hasText:unclear?'Đọc bài 12':'Thiết kế giao diện trang đăng nhập'}).click();await expect(page).toHaveURL(/#\/s03\/new\//);}
async function saveTask(page:Page, title='Bài tập thử nghiệm') {await proposal(page);await page.getByLabel('Tên nhiệm vụ').fill(title);await page.getByRole('button',{name:'Lưu nhiệm vụ',exact:true}).click();await expect(page).toHaveURL(/#\/s02$/);}
async function storage(page:Page) {return page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);}
async function shot(page:Page, name:string) {await page.locator('.app-scroll').evaluate(el=>{el.scrollTop=0;});const dir=process.env.DEMO_URL?'artifacts/hosted-check/screenshots':'artifacts/screenshots';await page.screenshot({path:`${dir}/${test.info().project.name}-${name}.png`,fullPage:true});}
async function noOverflow(page:Page) {expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);expect(await page.locator('.app-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);}

test('S02 ưu tiên chờ xác nhận, đóng mặc định và truy cập từ thống kê',async({page})=>{
  await skip(page);
  await expect(page.locator('.page-heading')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Thiết lập nguồn và quyền'})).toHaveCount(0);
  const pending=page.locator('.suggestions-disclosure');
  await expect(pending).not.toHaveAttribute('open','');
  expect(await pending.evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('.notifications')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await page.getByRole('button',{name:/Chờ bạn xác nhận/}).click();
  await expect(pending).toHaveAttribute('open','');
  await expect(pending.locator('summary')).toBeFocused();
  await noOverflow(page);await shot(page,'s02-pending');
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  await expect(page).toHaveURL(/#\/s01$/);
});

test('Banner nổi không đẩy bố cục, cùng kiểu cho tin thường và khẩn',async({page})=>{
  await freezeDemoClock(page);await skip(page);
  await expect(page.locator('.suggestions-disclosure')).toHaveText(/Chờ xác nhận\s+2/);
  await expect(page.locator('.suggestions-disclosure .section-title')).toHaveCount(0);
  const cells=page.locator('.overview-stats > :not(.source-stat)');
  expect(await cells.evaluateAll(els=>new Set(els.map(el=>getComputedStyle(el).flexDirection)).size)).toBe(1);
  await page.clock.fastForward(3000);
  await expect(page.locator('.toast')).toHaveCount(0);
  const stats = page.locator('.overview-stats');
  const position = () => stats.evaluate(el=>el.getBoundingClientRect().top - el.closest('.app-shell')!.getBoundingClientRect().top);
  const before = await position();
  const popup = page.locator('.phone-banner');
  const styles = [];
  for(const name of ['Gửi thông báo','Gửi thông báo khẩn cấp']) {
    await page.getByRole('button',{name,exact:true}).click();
    await expect(popup).toBeVisible();
    await page.clock.fastForward(500);
    await expect(popup).toBeInViewport({ratio:1});
    const banner = await popup.boundingBox();
    const frame = await page.locator('.app-shell').boundingBox();
    expect(banner!.y).toBeGreaterThanOrEqual(frame!.y);
    expect(banner!.y-frame!.y).toBeLessThan(before);
    expect(await position()).toBeCloseTo(before, 1);
    await expect(popup.locator('.lucide-triangle-alert')).toHaveCount(0);
    styles.push(await popup.evaluate(el=>{
      const css = getComputedStyle(el);
      return [css.backgroundColor,css.color,css.borderLeft,css.boxShadow];
    }));
    await shot(page,name==='Gửi thông báo'?'banner-regular':'banner-urgent');
    await page.clock.fastForward(4500);
  }
  expect(styles[1]).toEqual(styles[0]);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('region',{name:'Bảng điều khiển mô phỏng'}).getByRole('button',{name:'Đặt lại demo',exact:true}).click();
  await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  for(const locator of [page.locator('.setup h1'),page.getByRole('button',{name:'Tiếp tục',exact:true})]) {
    await locator.scrollIntoViewIfNeeded();
    const scroll=await page.locator('.app-scroll').boundingBox();
    const box=await locator.boundingBox();expect(box!.y).toBeGreaterThanOrEqual(scroll!.y);expect(box!.y+box!.height).toBeLessThanOrEqual(scroll!.y+scroll!.height);
  }
});

test('Banner hiện trước timeline, xếp hàng các lần gửi và không có toast gửi',async({page})=>{
  await page.clock.install();await skip(page);
  const panel=page.getByRole('region',{name:'Bảng điều khiển mô phỏng'});
  await panel.getByRole('button',{name:'Gửi thông báo',exact:true}).click();
  await expect(page.locator('.phone-banner')).toContainText('Teams');
  await expect(page.locator('.phone-banner')).toContainText('Giảng viên');
  await expect(page.locator('.notification-item')).toHaveCount(3);
  await expect(page.locator('.toast')).toHaveCount(0);
  await panel.getByRole('button',{name:'Gửi thông báo bài tập',exact:true}).click();
  await page.clock.fastForward(5000);
  await expect(page.locator('.notification-item')).toHaveCount(3);
  await expect(page.locator('.phone-banner')).toContainText('Bài thực hành');
  await page.clock.fastForward(5000);
  await expect(page.locator('.notification-item')).toHaveCount(3);
  await expect(page.locator('.suggestion-card')).toHaveCount(3);
  await expect(page.locator('.phone-banner')).toHaveCount(0);
});

test('S01 truy cập được các nút khi cuộn, tiếp tục không cần quyền và nguồn tự lưu',async({page})=>{
  await page.goto('/');
  const scroll=await page.locator('.app-scroll').boundingBox();
  for(const name of ['Cấp quyền mô phỏng','Tiếp tục','Để sau']) {
    await page.getByRole('button',{name,exact:true}).scrollIntoViewIfNeeded();
    const box=await page.getByRole('button',{name,exact:true}).boundingBox();
    expect(box!.y+box!.height).toBeLessThanOrEqual(scroll!.y+scroll!.height);
  }
  await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  await expect(page).toHaveURL(/#\/s02$/);
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  await page.getByLabel('Teams',{exact:false}).uncheck();
  await page.getByRole('link',{name:'Trang chủ',exact:true}).click();
  expect((await storage(page)).enabled).not.toContain('Teams');
  await expect(page.getByRole('region',{name:'Bảng điều khiển mô phỏng'})).toContainText('Teams đang tắt');
});

test('T1: tự nhận tin khẩn, xem phòng mới và đánh dấu đọc tại S02',async({page})=>{
  await page.clock.install();
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await skip(page);
  await page.clock.fastForward(15000);
  await expect(page.getByRole('alert', {name:'Thông báo hệ thống mô phỏng'})).toBeVisible();
  await page.clock.fastForward(5000);
  await expect(page.locator('.urgent-notification')).toBeVisible();
  await page.locator('.urgent-notification').click();
  const content=page.getByRole('region',{name:'Nội dung thông báo'});await expect(content.getByText('D5-402',{exact:true})).toBeVisible();await expect(content.getByText('D3-301',{exact:true})).toBeVisible();await expect(content.locator('.source-badge')).toContainText('Teams');
  await expect(page).toHaveURL(/#\/notifications\//);await expect(page.getByRole('button',{name:'Đã đọc thông báo'})).toBeDisabled();
  await noOverflow(page);await shot(page,'s02-alert-open');await page.reload();await expect(page.getByRole('button',{name:'Đã đọc thông báo'})).toBeDisabled();await page.getByRole('button',{name:'Tin thường',exact:true}).click();await expect(page.locator('.notification-item')).toHaveCount(4);
  await page.getByRole('button',{name:'Tin khẩn',exact:true}).click();await expect(page.locator('.notification-item')).toHaveCount(1);expect(errors).toEqual([]);
});

test('Nguồn Teams bị tắt: lọc tin mới; cấu hình tự lưu',async({page})=>{
  await page.clock.install();await page.goto('/');await page.getByLabel('Teams',{exact:false}).uncheck();await page.getByRole('button',{name:'Cấp quyền mô phỏng',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  await page.clock.fastForward(18000);expect((await storage(page)).notices.some((n: {nguon: string; id: string})=>n.nguon==='Teams')).toBe(false);await expect(page.locator('.urgent-notification')).toHaveCount(0);
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();await expect(page.getByLabel('Teams',{exact:false})).not.toBeChecked();await page.getByLabel('Teams',{exact:false}).check();await expect(page.getByRole('button',{name:'Quay lại trang chủ',exact:true})).toHaveText('Quay lại trang chủ');await page.getByRole('button',{name:'Quay lại trang chủ'}).click();expect((await storage(page)).enabled).toContain('Teams');
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();await expect(page.getByLabel('Teams',{exact:false})).toBeChecked();await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();await page.clock.fastForward(18000);await expect(page.locator('.urgent-notification')).toBeVisible();
});

test('T2: lưu S03 về S02, chỉnh sửa từ S04, tua nhắc, hoàn thành đồng bộ',async({page})=>{
  await skip(page,true);await proposal(page);await expect(page.getByLabel('Tên nhiệm vụ')).toHaveValue('Thiết kế giao diện trang đăng nhập');await expect(page.getByRole('radio',{name:'1 giờ',exact:true})).toBeChecked();
  await expect(page.locator('.original-notice small')).toHaveText(/^Nhận lúc\s+\d/);
  await page.locator('#deadline-help').scrollIntoViewIfNeeded();
  await expect(page.locator('#deadline-help')).toBeVisible();
  await expect(page.locator('#deadline-help')).toHaveText('Đối chiếu với thông báo gốc và sửa nếu cần. Giờ Việt Nam (UTC+7).');
  await page.screenshot({path:`artifacts/screenshots/${test.info().project.name}-s03-spacing.png`,fullPage:true});
  const deadline=inputDate(Date.now()+5*86400000);await page.getByLabel('Tên nhiệm vụ').fill('Nộp giao diện đăng nhập');await page.getByLabel('Hạn nộp').fill(deadline);await page.getByRole('radio',{name:'1 ngày',exact:true}).check();await noOverflow(page);await shot(page,'s03-confirm');await page.getByRole('button',{name:'Lưu nhiệm vụ',exact:true}).click();await expect(page).toHaveURL(/#\/s02$/);
  await page.locator('.tasks-disclosure').evaluate((el:HTMLDetailsElement)=>{el.open=true;});await page.getByRole('button',{name:/Công nghệ Web Nộp giao diện đăng nhập/}).click();await expect(page).toHaveURL(/#\/s04\//);await expect(page.getByText('Nhắc trước 1 ngày',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();await page.getByLabel('Tên nhiệm vụ').fill('Bản chỉnh sửa chưa lưu');await page.getByRole('button',{name:'Hủy',exact:true}).click();await expect(page).toHaveURL(/#\/s04\//);await expect(page.getByRole('heading',{name:'Nộp giao diện đăng nhập',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();const changed=inputDate(Date.now()+3*86400000);await page.getByLabel('Hạn nộp').fill(changed);await page.getByRole('radio',{name:'1 giờ',exact:true}).check();await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();await expect(page).toHaveURL(/#\/s04\//);const saved=(await storage(page)).tasks[0];expect(inputDate(Date.parse(saved.thoi_gian))).toBe(changed);expect(saved.nhac_truoc_gio).toBe(1);
  await page.reload();await expect(page.getByRole('heading',{name:'Nộp giao diện đăng nhập',exact:true})).toBeVisible();await noOverflow(page);await shot(page,'s04-detail');await page.getByRole('button',{name:'Tua đến giờ nhắc',exact:true}).click();await expect(page).toHaveURL(/#\/s02$/);await expect(page.getByRole('alert',{name:'Lời nhắc trước hạn'})).toContainText('Nộp giao diện đăng nhập');
  await page.getByRole('alert',{name:'Lời nhắc trước hạn'}).getByRole('button').click();await page.getByRole('button',{name:'Đánh dấu hoàn thành',exact:true}).click();await expect(page).toHaveURL(/#\/s04\//);await expect(page.locator('.status-pill')).toContainText('Đã hoàn thành');await page.getByRole('button',{name:'Về danh sách',exact:true}).first().click();await page.locator('.tasks-disclosure').evaluate((el:HTMLDetailsElement)=>{el.open=true;});await expect(page.locator('.task-row.completed')).toHaveCount(1);await expect(page.getByRole('alert',{name:'Lời nhắc trước hạn'})).toHaveCount(0);await page.reload();await page.locator('.tasks-disclosure').evaluate((el:HTMLDetailsElement)=>{el.open=true;});await expect(page.locator('.task-row.completed')).toHaveCount(1);
});

test('Hạn mơ hồ, lỗi tại chỗ, hủy/quay lại và bỏ đề xuất không sinh lại',async({page})=>{
  await skip(page);await proposal(page,true);await expect(page.getByLabel('Hạn nộp')).toHaveValue('');const original=await page.getByLabel('Tên nhiệm vụ').inputValue();
  await page.getByLabel('Tên nhiệm vụ').fill('');await page.getByLabel('Yêu cầu').fill('Giữ nguyên nội dung đã nhập');await page.getByRole('button',{name:'Lưu nhiệm vụ',exact:true}).click();await expect(page).toHaveURL(/#\/s03\/new\//);await expect(page.getByText('Hãy nhập tên nhiệm vụ.',{exact:true})).toBeVisible();await expect(page.getByText('Hãy nhập đầy đủ ngày và giờ hợp lệ.',{exact:true})).toBeVisible();await expect(page.getByLabel('Yêu cầu')).toHaveValue('Giữ nguyên nội dung đã nhập');
  await page.getByLabel('Tên nhiệm vụ').fill('Tên tạm');await page.getByLabel('Hạn nộp').fill('2020-01-01T10:00');await page.getByRole('button',{name:'Lưu nhiệm vụ',exact:true}).click();await expect(page.getByText('Hạn nộp cần ở sau thời gian hiện tại của demo.')).toBeVisible();
  await page.getByRole('button',{name:'Hủy',exact:true}).click();await proposal(page,true);await expect(page.getByLabel('Tên nhiệm vụ')).toHaveValue(original);await expect(page.getByLabel('Hạn nộp')).toHaveValue('');await page.getByRole('button',{name:'Quay lại trang chủ',exact:true}).click();expect((await storage(page)).suggestions).toHaveLength(2);
  await proposal(page,true);await page.getByRole('button',{name:'Bỏ đề xuất',exact:true}).click();await expect(page).toHaveURL(/#\/s02$/);expect((await storage(page)).suggestions).toHaveLength(1);await page.reload();expect((await storage(page)).suggestions).toHaveLength(1);await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();await page.getByRole('button',{name:'Để sau',exact:true}).click();expect((await storage(page)).suggestions).toHaveLength(1);expect((await storage(page)).notices.filter((n: {nguon: string; id: string})=>n.id==='unclear-assignment')).toHaveLength(1);
});

test('Bổ sung hạn, sắp xếp, hoàn thành nhanh và đặt lại toàn bộ demo',async({page})=>{
  await skip(page,true);await proposal(page,true);await page.getByLabel('Hạn nộp').fill(inputDate(Date.now()+6*86400000));await page.getByRole('button',{name:'Lưu nhiệm vụ',exact:true}).click();await saveTask(page,'Việc gần hạn');await page.locator('.tasks-disclosure').evaluate((el:HTMLDetailsElement)=>{el.open=true;});await expect(page.locator('.task-row').first()).toContainText('Việc gần hạn');await page.getByRole('button',{name:'Hoàn thành nhanh: Việc gần hạn',exact:true}).click();await expect(page).toHaveURL(/#\/s02$/);await page.locator('.tasks-disclosure').evaluate((el:HTMLDetailsElement)=>{el.open=true;});await expect(page.locator('.task-row.completed')).toHaveCount(1);await page.locator('.tasks-disclosure').evaluate((el:HTMLDetailsElement)=>{el.open=true;});await expect(page.locator('.task-row').last()).toContainText('Việc gần hạn');await page.reload();await page.locator('.tasks-disclosure').evaluate((el:HTMLDetailsElement)=>{el.open=true;});await expect(page.locator('.task-row.completed')).toHaveCount(1);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('region',{name:'Bảng điều khiển mô phỏng'}).getByRole('button',{name:'Đặt lại demo',exact:true}).click();await expect(page).toHaveURL(/#\/s01$/);expect(await storage(page)).toBeNull();await page.getByRole('button',{name:'Để sau',exact:true}).click();expect((await storage(page)).suggestions).toHaveLength(2);await expect(page.locator('.urgent-notification')).toBeVisible({timeout:22000});await noOverflow(page);await shot(page,'s02-home');
});

test('Giao diện mặc định, quyền mô phỏng và tắt toàn bộ nguồn',async({page})=>{
  await page.goto('/');await noOverflow(page);await shot(page,'s01-setup');await expect(page.getByRole('region',{name:'Chế độ phỏng vấn'})).toHaveCount(0);for(const source of ['Teams','Gmail','Zalo','eHust'])await page.getByLabel(source,{exact:false}).uncheck();await page.getByRole('button',{name:'Cấp quyền mô phỏng',exact:true}).click();await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();await page.waitForTimeout(4500);const data=await storage(page);expect(data.enabled).toHaveLength(0);expect(data.notices).toHaveLength(0);expect(data.suggestions).toHaveLength(0);await expect(page.getByRole('button',{name:'Tua đến giờ nhắc'})).toHaveCount(0);await noOverflow(page);
});

test('Bộ quy tắc: đổi phòng/giờ/hủy; mỗi tin một đề xuất; nhắc đúng giờ',()=>{
  for(const text of ['ĐỔI PHÒNG sang D5','đổi giờ từ 7h sang 9h','hủy buổi học sáng nay'])expect(isUrgent(text)).toBe(true);expect(isUrgent('Tài liệu ôn tập tuần 2')).toBe(false);
  const initial=startDemo(createStore(),'demo',['Teams','Gmail']);const duplicate=receive(initial,initial.notices);expect(duplicate).toBe(initial);expect(initial.suggestions).toHaveLength(2);
  const suggestion=initial.suggestions[0];const task={...suggestion,trang_thai:'da_luu' as const,completed:false};const state={...initial,tasks:[task]};expect(fireReminders(state,reminderTime(task)-1)).toBe(state);const fired=fireReminders(state,reminderTime(task));expect(fired.tasks[0].notifiedFor).toBeTruthy();expect(fireReminders(fired,reminderTime(task)+1)).toBe(fired);expect(fireReminders({...state,tasks:[{...task,completed:true}]},reminderTime(task)).tasks[0].notifiedFor).toBeUndefined();
  const earlier={...task,id:'earlier',thoi_gian:inputDate(Date.now()+86400000)};expect(sortedTasks([{...earlier,completed:true},task,earlier]).map(t=>t.completed)).toEqual([false,false,true]);
});

test('App luôn có bố cục mobile; đồng hồ tự nhắc và bỏ qua việc đã hoàn thành',async({page})=>{
  await page.clock.install({time:new Date()});await skip(page);const frame=await page.locator('.phone-frame').boundingBox();expect(frame).not.toBeNull();expect(frame!.width).toBeLessThanOrEqual(430);if(test.info().project.name==='mobile'){expect(frame!.width).toBe(390);await expect(page.locator('.presentation')).toBeHidden();}else{await expect(page.locator('.presentation')).toBeVisible();expect(frame!.width).toBe(430);}
  await proposal(page);const deadline=inputDate(Date.now()+2*3600000);await page.getByLabel('Hạn nộp').fill(deadline);await page.getByRole('button',{name:'Lưu nhiệm vụ',exact:true}).click();const task=(await storage(page)).tasks[0];await page.clock.fastForward(reminderTime(task)-(await page.evaluate(()=>Date.now()))+1500);await expect(page.getByRole('alert',{name:'Lời nhắc trước hạn'})).toContainText(task.tieu_de);await page.locator('.tasks-disclosure').evaluate((el:HTMLDetailsElement)=>{el.open=true;});await page.getByRole('button',{name:`Hoàn thành nhanh: ${task.tieu_de}`,exact:true}).click();await expect(page.getByRole('alert',{name:'Lời nhắc trước hạn'})).toHaveCount(0);await page.clock.fastForward(86400000);await expect(page.getByRole('alert',{name:'Lời nhắc trước hạn'})).toHaveCount(0);await noOverflow(page);
});
