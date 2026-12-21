import {test, expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import type {Store} from '../src/model';
import {freezeDemoClock} from './demo-clock';

test.beforeEach(async ({page}) => freezeDemoClock(page));

const key = 'nhip-hoc-mvp-v2';
const state = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!) as Store, key);
async function start(page: Page) {
  await page.goto('/');
  await page.getByRole('button', {name: 'Để sau', exact: true}).click();
}
async function custom(page: Page, title: string, body = 'Nội dung tự nhập', inside = false) {
  if (inside) await page.getByRole('button', {name: 'Mở bảng điều khiển mô phỏng'}).click();
  const panel = page.getByRole(inside ? 'dialog' : 'region', {name: inside ? 'Mô phỏng' : 'Bảng điều khiển mô phỏng', exact: true});
  await panel.getByRole('button', {name: 'Gửi thông báo tự nhập', exact: true}).click();
  const form = page.getByRole('dialog', {name: 'Gửi thông báo tự nhập', exact: true});
  await form.getByLabel('Người gửi', {exact: true}).fill('Giảng viên');
  await form.getByLabel('Tiêu đề', {exact: true}).fill(title);
  await form.getByLabel('Nội dung', {exact: true}).fill(body);
  await form.getByRole('button', {name: 'Gửi', exact: true}).click();
  await expect(form).toHaveCount(0);
}
const general = {loai: 'thong_bao_chung', khan: false, do_tin_cay: 0.95, ly_do: 'Chỉ để biết'};

test('Model v2, đóng đề xuất, nguồn tự nhập chỉ gồm nguồn bật và kiểm tra nội dung', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('nhip-hoc-mvp-v1', JSON.stringify({onboarded: true})));
  await page.goto('/');
  await expect(page.getByRole('button', {name: 'Để sau', exact: true})).toBeVisible();
  await page.getByLabel('Teams', {exact: false}).uncheck();
  await page.getByRole('button', {name: 'Tiếp tục', exact: true}).click();
  await expect(page.locator('.suggestions-disclosure')).not.toHaveAttribute('open', '');
  const data = await state(page);
  expect(data.version).toBe(2);
  expect(data.notices.every(n => ['lich', 'thay_doi_lich', 'thong_bao_chung'].includes(n.loai) && typeof n.khan === 'boolean')).toBe(true);
  await page.getByRole('region', {name: 'Bảng điều khiển mô phỏng'}).getByRole('button', {name: 'Gửi thông báo tự nhập', exact: true}).click();
  const form = page.getByRole('dialog', {name: 'Gửi thông báo tự nhập', exact: true});
  expect(await form.getByLabel('Nguồn', {exact: true}).locator('option').allTextContents()).not.toContain('Teams');
  await form.getByRole('button', {name: 'Gửi', exact: true}).click();
  expect(await form.getByLabel('Nội dung', {exact: true}).evaluate((el: HTMLTextAreaElement) => el.checkValidity())).toBe(false);
});

test('AI lịch mới chỉ chờ xác nhận; khẩn theo AI, banner tối 5 giây và form trong điện thoại đóng', async ({page}, info) => {
  let payload: {lich_hien_co: unknown[]; thoi_gian_hien_tai: string; noi_dung: string} | undefined;
  await page.route('**/classify', async route => {
    payload = route.request().postDataJSON();
    await route.fulfill({json: {...general, loai: 'lich', khan: true, lich: {tieu_de: 'Kiểm tra AI', mon_hoc: 'Toán', thoi_gian: '2030-01-20T09:00:00+07:00', dia_diem: 'D3-301', nhan: 'thi'}}});
  });
  await start(page);
  await custom(page, 'Tin lịch AI', 'Kiểm tra tại D3-301', true);
  await expect(page.getByRole('dialog', {name: 'Mô phỏng', exact: true})).toHaveCount(0);
  await expect(page.getByRole('alert', {name:'Thông báo hệ thống mô phỏng'})).toContainText('Tin lịch AI');
  const data = await state(page);
  expect(data.tasks).toHaveLength(0);
  expect(data.suggestions.at(-1)).toMatchObject({tieu_de: 'Kiểm tra AI', trang_thai: 'cho_xac_nhan', nhac_truoc_gio: 1});
  expect(payload?.noi_dung).toBe('Kiểm tra tại D3-301');
  expect(Number.isFinite(Date.parse(payload!.thoi_gian_hien_tai))).toBe(true);
  expect(Array.isArray(payload?.lich_hien_co)).toBe(true);
  await page.clock.fastForward(600);
  await page.screenshot({path: `artifacts/screenshots/${info.project.name}-ai-dark-banner.png`, fullPage: true});
  await page.clock.fastForward(4399);
  await expect(page.locator('.phone-banner')).toHaveCount(1);
  await page.clock.fastForward(1);
  await expect(page.locator('.phone-banner')).toHaveCount(0);
  await page.getByRole('link', {name:'Thông báo',exact:true}).click();
  await page.getByRole('button', {name: 'Tin khẩn', exact: true}).click();
  await expect(page.locator('.notification-item')).toContainText('Tin lịch AI');
  await expect(page.locator('.notification-item')).toContainText('Lịch');
});

test('AI đổi phòng/giờ/hủy cập nhật lịch và giữ lịch sử; không tìm thấy không tạo lịch', async ({page}) => {
  await start(page);
  const id = (await state(page)).suggestions[0].id;
  let change: object = {lich_id: id, kieu: 'doi_phong', dia_diem_moi: 'D5-402'};
  await page.route('**/classify', route => route.fulfill({json: {...general, loai: 'thay_doi_lich', khan: true, thay_doi: change}}));
  await custom(page, 'Đổi phòng AI');
  await expect.poll(async () => (await state(page)).suggestions[0].dia_diem).toBe('D5-402');
  expect((await state(page)).suggestions[0].thay_doi?.at(-1)).toMatchObject({truong: 'dia_diem', gia_tri_moi: 'D5-402'});
  change = {lich_id: id, kieu: 'doi_gio', thoi_gian_moi: '2030-02-20T09:00:00+07:00'};
  const oldDeadline = (await state(page)).suggestions[0].thoi_gian;
  await custom(page, 'Đổi hạn bài tập 03', 'Môn Công nghệ Web: Bài tập 03, hạn nộp 09:00 20/02/2030.');
  await expect.poll(async () => (await state(page)).conflicts.length).toBe(1);
  expect((await state(page)).suggestions[0].thoi_gian).toBe(oldDeadline);
  await page.getByRole('button', {name:/^Đối chiếu:/}).click();
  await page.getByRole('button', {name:'Chấp nhận hạn mới',exact:true}).click();
  await expect.poll(async () => Date.parse((await state(page)).suggestions[0].thoi_gian)).toBe(Date.parse('2030-02-20T09:00:00+07:00'));
  await page.clock.fastForward(5000);
  await expect(page.locator('.phone-banner')).toContainText('Đổi hạn bài tập 03');
  await page.clock.fastForward(5000);
  const changedNotice=(await state(page)).notices.find(n=>n.tieu_de==='Đổi hạn bài tập 03')!;
  await page.goto(`/#/notifications/${changedNotice.id}`);
  await expect(page.getByRole('region',{name:'Nội dung thông báo'})).toContainText('HẠN ĐỀ XUẤT');
  await page.getByRole('link',{name:'Trang chủ',exact:true}).click();
  change = {lich_id: null, kieu: 'huy'};
  const count = (await state(page)).suggestions.length;
  await custom(page, 'Không tìm thấy lịch');
  await expect.poll(async () => (await state(page)).notices.length).toBe(7);
  expect((await state(page)).suggestions).toHaveLength(count);
  change = {lich_id: id, kieu: 'huy'};
  await custom(page, 'Hủy AI');
  await expect.poll(async () => [...(await state(page)).suggestions, ...(await state(page)).tasks].find(t => t.id === id)?.trang_thai).toBe('da_huy');
  await page.reload();
  await expect(page.locator('.suggestion-card')).toHaveCount(count - 1);
  await page.goto(`/#/s03/new/${id}`);
  await expect(page.getByText(/đã hủy/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Lưu nhiệm vụ'})).toHaveCount(0);
});

for (const mode of ['error', 'low-confidence', 'invalid'] as const) {
  test(`Phân loại ${mode}: regex dự phòng, ID duy nhất, không tự tạo lịch`, async ({page}) => {
    await page.route('**/classify', route => mode === 'error' ? route.fulfill({status: 502, json: {error: 'Unavailable'}}) : route.fulfill({json: mode === 'invalid' ? {loai: 'invalid'} : {...general, do_tin_cay: 0.2}}));
    await start(page);
    await custom(page, 'Regex dự phòng', 'đổi phòng sang D5-402');
    await expect.poll(async () => (await state(page)).notices.length).toBe(5);
    expect((await state(page)).notices[0]).toMatchObject({loai: 'thay_doi_lich', khan: true});
    await custom(page, 'Tin thường dự phòng', 'Tài liệu mới');
    const data = await state(page);
    expect(data.notices[0]).toMatchObject({loai: 'thong_bao_chung', khan: false});
    expect(new Set(data.notices.map(n => n.id)).size).toBe(data.notices.length);
    expect(data.suggestions).toHaveLength(2);
    await page.clock.fastForward(5000);
    await expect(page.locator('.phone-banner')).toContainText('Tin thường dự phòng');
    await page.clock.fastForward(5000);
    const warning = mode === 'low-confidence' ? 'AI chưa đủ chắc chắn.' : 'Không thể phân loại bằng AI.';
    await expect(page.locator('.notification-item').filter({hasText:'Tin thường dự phòng'}).locator('.ai-warning')).toContainText(warning);
    expect(data.notices[0].canh_bao_ai).toContain(warning);
  });
}

test('Tóm tắt AI: gửi đúng mốc và id, trạng thái tải, mở thông báo gốc', async ({page}, info) => {
  let request: {moc: string; thong_bao: {id: string}[]} | undefined;
  let release: (() => void) | undefined;
  const waiting = new Promise<void>(resolve => {release = resolve;});
  await page.route('**/summarize', async route => {
    request = route.request().postDataJSON();
    await waiting;
    await route.fulfill({json: {tong_quan: '4 thông báo cần đọc', so_thong_bao: 4, muc: [{thong_bao_ids: ['web-assignment'], noi_dung: 'Xem bài tập gốc', khan: true, thoi_gian: '2030-01-20T09:00:00+07:00'}, {thong_bao_ids: ['unclear-assignment','zalo-regular','ehust-regular'], noi_dung: 'Các thông báo còn lại', khan: false}]}});
  });
  await start(page);
  await page.getByRole('link', {name:'Thông báo',exact:true}).click();
  await page.getByRole('button', {name: 'Tóm tắt', exact: true}).click();
  await page.getByRole('button', {name: 'Hôm nay', exact: true}).click();
  await expect(page.getByText(/Đang tóm tắt/)).toBeVisible();
  release!();
  await expect(page.getByText('4 thông báo cần đọc', {exact: true})).toBeVisible();
  expect(request?.moc).toBe('hom_nay');
  expect(request?.thong_bao.map(n => n.id).sort()).toEqual(['ehust-regular', 'unclear-assignment', 'web-assignment', 'zalo-regular']);
  await page.screenshot({path: `artifacts/screenshots/${info.project.name}-ai-summary.png`, fullPage: true});
  await page.getByRole('button', {name: /Xem bài tập gốc/}).click();
  await expect(page.getByRole('region', {name: 'Nội dung thông báo'})).toContainText('Bài tập 03');
});

test('Tóm tắt backend lỗi giữ mọi tiêu đề; cả ba mốc; mốc trống không gọi API', async ({page}) => {
  const periods: string[] = [];
  await page.route('**/summarize', route => {periods.push(route.request().postDataJSON().moc); return route.fulfill({status: 502, json: {error: 'Unavailable'}});});
  await page.addInitScript(() => {if (!localStorage.getItem('nhip-hoc-last-open-v2')) localStorage.setItem('nhip-hoc-last-open-v2', new Date(Date.now()-86400000).toISOString());});
  await start(page);
  await page.getByRole('link', {name:'Thông báo',exact:true}).click();
  await page.getByRole('button', {name: 'Tóm tắt', exact: true}).click();
  for (const name of ['Hôm nay', '7 ngày qua', 'Từ lần mở trước']) {
    await page.getByRole('button', {name, exact: true}).click();
    await expect(page.getByText('Tóm tắt nhanh (không dùng AI)', {exact: true})).toBeVisible();
    for (const n of (await state(page)).notices) await expect(page.getByRole('button', {name: new RegExp(n.tieu_de.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))}).last()).toBeVisible();
  }
  expect(periods).toEqual(['hom_nay', '7_ngay', 'tu_lan_mo_truoc']);
  await page.evaluate(k => {const data = JSON.parse(localStorage.getItem(k)!); data.notices = []; localStorage.setItem(k, JSON.stringify(data));}, key);
  await page.reload();
  await page.getByRole('link', {name:'Thông báo',exact:true}).click();
  await page.getByRole('button', {name: 'Tóm tắt', exact: true}).click();
  await page.getByRole('button', {name: 'Hôm nay', exact: true}).click();
  await expect(page.getByText(/Không có thông báo/).last()).toBeVisible();
  expect(periods).toHaveLength(3);
});

test('Giờ mơ hồ: không nhận giờ AI tự đoán, cho chọn buổi và lưu giờ Việt Nam',async({page})=>{
  await page.route('**/classify',route=>route.fulfill({json:{...general,loai:'lich',
    lich:{nhan:'buoi_hoc',tieu_de:'Học bù',thoi_gian:'2030-01-02T02:00:00+07:00'}}}));
  await start(page);
  await custom(page,'Học bù','Lớp mình học bù lúc 2h ngày mai.');
  const item=(await state(page)).suggestions.at(-1)!;
  expect(item.thoi_gian).toBe('');
  await page.clock.fastForward(5000);
  await page.goto(`/#/s03/new/${item.id}`);
  await expect(page.locator('#thoi_gian')).toHaveValue('');
  await expect(page.getByRole('button',{name:/02:00/})).toBeVisible();
  await page.getByRole('button',{name:/14:00/}).click();
  await expect(page.locator('#thoi_gian')).toHaveValue('2030-01-02T14:00');
  await page.getByRole('button',{name:'Lưu nhiệm vụ'}).click();
  await expect.poll(async ()=>(await state(page)).tasks[0]?.thoi_gian).toBe('2030-01-02T07:00:00.000Z');
});

test('Dự phòng: lịch sắp diễn ra cần chú ý nhưng không tự tạo giờ hoặc đổi lịch',async({page})=>{
  await page.route('**/classify',route=>route.abort());
  await start(page);
  await custom(page,'Kiểm tra','Lát nữa kiểm tra đầu giờ, cả lớp chuẩn bị vào phòng.');
  const data = await state(page);
  expect(data.notices[0]).toMatchObject({loai:'lich',khan:true});
  expect(data.suggestions.at(-1)).toMatchObject({nhan:'thi',thoi_gian:''});
  expect(data.conflicts).toHaveLength(0);
});
