import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../src/services/ai.js',async importOriginal=>({...await importOriginal<typeof import('../src/services/ai.js')>(),askAI:vi.fn()}));
import { askAI, readConfig } from '../src/services/ai.js';
import { createApp } from '../src/app.js';
const config = {model:'test',apiKey:'test',baseURL:'https://example.com/v1',port:3000,origins:['http://localhost:5173']};
const now = '2026-11-17T10:00:00+07:00';
const input = {nguon:'Teams',noi_dung:'Đổi phòng sang D5',thoi_gian_hien_tai:now,lich_hien_co:[]};
const post = (app:ReturnType<typeof createApp>,path:string,data:unknown)=>app.request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({toFake:['Date']});
  vi.setSystemTime(new Date(now));
});
afterEach(() => { vi.useRealTimers(); });
describe('HTTP boundaries',()=>{
  it('health and CORS only allow configured origins',async()=>{
    const app = createApp(config);
    expect(await (await app.request('/health')).json()).toEqual({status:'ok'});
    expect((await app.request('/health',{headers:{Origin:'http://localhost:5173'}})).headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect((await app.request('/health',{headers:{Origin:'https://evil.example'}})).headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
  it('requires all model configuration',()=>{
    for (const key of ['MODEL','LLM_API_KEY','LLM_BASE_URL']) expect(()=>readConfig({...{MODEL:'m',LLM_API_KEY:'k',LLM_BASE_URL:'https://example.com/v1'},[key]:''})).toThrow(key);
  });
  it('rejects malformed inputs and oversized bodies without AI',async()=>{
    const app = createApp(config);
    expect((await post(app,'/classify',{})).status).toBe(400);
    expect((await post(app,'/classify',{...input,noi_dung:'x'.repeat(1024*1024)})).status).toBe(413);
    expect(askAI).not.toHaveBeenCalled();
  });
  it('rate limits per socket identity rather than caller supplied headers',async()=>{
    const app = createApp(config);
    for(let i=0;i<30;i++) await post(app,'/classify',{});
    expect((await post(app,'/classify',input)).status).toBe(429);
  });
});
describe('AI routes',()=>{
  it.each(['nguon','noi_dung','thoi_gian_hien_tai','lich_hien_co'])(
    'T21 /classify rejects missing %s without calling AI', async field => {
      const response = await post(createApp(config), '/classify', {...input, [field]:undefined});
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({error:'Dữ liệu phân loại không hợp lệ.'});
      expect(askAI).not.toHaveBeenCalled();
    },
  );
  it('T21 /classify preserves a valid linked deadline change and receipt time', async () => {
    const body = {
      ...input, id:'tin-03', lich_id:'task-03', thoi_gian_nhan:now,
      noi_dung:'Hạn nộp mới: 20:00 20/11/2026.',
      lich_hien_co:[{id:'task-03', tieu_de:'Bài tập 03', thoi_gian:'2026-11-19T20:00:00+07:00'}],
    };
    const result = {
      loai:'thay_doi_lich', khan:false, do_tin_cay:0.95, ly_do:'Đổi hạn nộp',
      thay_doi:{lich_id:'task-03', kieu:'doi_gio', thoi_gian_moi:'2026-11-20T20:00:00+07:00'},
    };
    vi.mocked(askAI).mockResolvedValueOnce(result);
    const response = await post(createApp(config), '/classify', body);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(result);
    expect(askAI).toHaveBeenCalledTimes(1);
    expect(vi.mocked(askAI).mock.calls[0][3]).toEqual(body);
  });
  it('T21 /classify keeps an ambiguous deadline empty and retains its excerpt', async () => {
    const deadlineExcerpt = 'nộp trước buổi học sau';
    const result = {
      loai:'lich', khan:false, do_tin_cay:0.94, ly_do:'Chưa rõ hạn nộp',
      lich:{tieu_de:'Bài tập 03', nhan:'bai_tap', thoi_gian:'', deadlineExcerpt},
    };
    vi.mocked(askAI).mockResolvedValueOnce(result);
    const response = await post(createApp(config), '/classify', {...input, noi_dung:'Bài tập 03, ' + deadlineExcerpt});
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(result);
  });
  it('returns validated classification and removes invented IDs',async()=>{
    vi.mocked(askAI).mockResolvedValue({loai:'thay_doi_lich',khan:true,do_tin_cay:.9,ly_do:'Đổi phòng',thay_doi:{lich_id:'invented',kieu:'doi_phong',dia_diem_moi:'D5'}});
    const response = await post(createApp(config),'/classify',input);
    expect(response.status).toBe(200);
    expect((await response.json()).thay_doi.lich_id).toBeNull();
  });
  it('invalid model schema and AI failures return safe 502',async()=>{
    for(const value of [{loai:'bad'},{loai:'lich',khan:true,do_tin_cay:1,ly_do:'Thiếu giờ'}]) {
      vi.mocked(askAI).mockResolvedValue(value);
      expect((await post(createApp(config),'/classify',input)).status).toBe(502);
    }
    vi.mocked(askAI).mockRejectedValue(new Error('private content'));
    const response = await post(createApp(config),'/classify',input);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({error:'Không thể phân loại thông báo bằng AI.'});
  });
  it('restores missing summary IDs, drops invented IDs and puts urgent first',async()=>{
    vi.mocked(askAI).mockResolvedValue({tong_quan:'Hai tin.',muc:[{thong_bao_ids:['a','invented'],noi_dung:'Tin a',khan:false}],so_thong_bao:1});
    const notices = ['a','b'].map(id=>({id,nguon:'Teams',tieu_de:`Tiêu đề ${id}`,noi_dung:'Gốc',thoi_gian_nhan:now,loai:'thong_bao_chung',khan:id==='b'}));
    const response = await post(createApp(config),'/summarize',{moc:'hom_nay',tu:now,den:now,thoi_gian_hien_tai:now,thong_bao:notices});
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.so_thong_bao).toBe(2);
    expect(result.muc).toEqual([{thong_bao_ids:['b'],noi_dung:'Tiêu đề b',khan:true},{thong_bao_ids:['a'],noi_dung:'Tin a',khan:false}]);
  });
  it('rejects more than 50 notices and invalid summary schema',async()=>{
    const base={moc:'hom_nay',tu:now,den:now,thoi_gian_hien_tai:now,thong_bao:[]};
    expect((await post(createApp(config),'/summarize',{...base,thong_bao:Array(51).fill({})})).status).toBe(400);
    vi.mocked(askAI).mockResolvedValue({muc:[]});
    expect((await post(createApp(config),'/summarize',base)).status).toBe(502);
  });
  it('T21 /summarize rejects a reversed interval before calling AI', async () => {
    const response = await post(createApp(config), '/summarize', {
      moc:'hom_nay', tu:'2026-11-17T10:01:00+07:00', den:now, thoi_gian_hien_tai:now, thong_bao:[],
    });
    expect(response.status).toBe(400);
    expect(askAI).not.toHaveBeenCalled();
  });
  it('T21 /summarize returns a safe 502 on a provider failure', async () => {
    vi.mocked(askAI).mockRejectedValueOnce(new Error('private content'));
    const response = await post(createApp(config), '/summarize', {
      moc:'hom_nay', tu:now, den:now, thoi_gian_hien_tai:now,
      thong_bao:[{id:'tin-01', nguon:'Gmail', tieu_de:'Tin lớp', noi_dung:'Tài liệu',
        thoi_gian_nhan:now, loai:'thong_bao_chung', khan:false}],
    });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({error:'Không thể tóm tắt thông báo bằng AI.'});
    expect(askAI).toHaveBeenCalledTimes(1);
  });
});

it.each(['Học bù lúc 2h ngày mai', 'Tí nữa kiểm tra đầu giờ', 'Lớp chuẩn bị bắt đầu'])('không dùng giờ AI bịa khi tin chưa đủ rõ: %s', async noi_dung=>{
  vi.mocked(askAI).mockResolvedValueOnce({loai:'lich',khan:true,do_tin_cay:.94,ly_do:'Thông báo lịch',
    lich:{nhan:'buoi_hoc',tieu_de:'Học bù',thoi_gian:'2026-11-18T02:00:00+07:00'}});
  const response = await post(createApp(config),'/classify',{...input,noi_dung});
  expect(response.status).toBe(200);
  expect((await response.json()).lich.thoi_gian).toBe('');
});
