import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../src/services/ai.js',async importOriginal=>({...await importOriginal<typeof import('../src/services/ai.js')>(),askAI:vi.fn()}));
import { askAI, readConfig } from '../src/services/ai.js';
import { createApp } from '../src/app.js';
const config = {model:'test',apiKey:'test',baseURL:'https://example.com/v1',port:3000,origins:['http://localhost:5173']};
const now = '2026-11-17T10:00:00+07:00';
const input = {nguon:'Teams',noi_dung:'Đổi phòng sang D5',thoi_gian_hien_tai:now,lich_hien_co:[]};
const post = (app:ReturnType<typeof createApp>,path:string,data:unknown)=>app.request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
beforeEach(()=>vi.resetAllMocks());
describe('HTTP boundaries',()=>{
  it('health and CORS only allow configured origins',async()=>{
    const app = createApp(config);
    expect(await (await app.request('/health')).json()).toEqual({status:'ok'});
    expect((await app.request('/health',{headers:{Origin:'http://localhost:5173'}})).headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect((await app.request('/health',{headers:{Origin:'https://evil.example'}})).headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
  it('accepts JSON preflight only for configured browser origins', async () => {
    const app = createApp(config);
    const preflight = (origin: string) => app.request('/summarize', { method: 'OPTIONS', headers: {
      Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'Content-Type',
    } });
    const allowed = await preflight(config.origins[0]);
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe(config.origins[0]);
    expect(allowed.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    expect(allowed.headers.get('Access-Control-Allow-Headers')?.toLowerCase()).toContain('content-type');
    expect((await preflight('https://other.example')).headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(askAI).not.toHaveBeenCalled();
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
    expect(await (await post(createApp(config),'/classify',input)).text()).not.toContain('private');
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
});
