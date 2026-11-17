import type { Notice, Store, LichHen } from './model';
import { isUrgent } from './model';
const base = (import.meta as ImportMeta & {env: Record<string, string | undefined>}).env.VITE_API_BASE_URL;
export async function post(path: string, input: unknown): Promise<unknown> {
  if (!base) throw new Error('Chưa cấu hình API');
  const response = await fetch(`${base.replace(/\/$/, '')}/${path}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(input), signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error('API không khả dụng');
  return response.json();
}
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null; }
function iso(value: unknown): value is string { return typeof value === 'string' && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value)); }
export async function classify(notice: Notice, state: Store): Promise<{notice: Notice; update?: {id: string; field: 'dia_diem' | 'thoi_gian' | 'trang_thai'; value: string}}> {
  const fallback = {...notice, loai: isUrgent(notice.noi_dung) ? 'thay_doi_lich' as const : 'thong_bao_chung' as const, khan:isUrgent(notice.noi_dung)};
  let warning = 'Không thể phân loại bằng AI. Đang dùng phân loại dự phòng; lịch chưa được tạo hoặc cập nhật.';
  try {
    const result = await post('classify', {...notice, thoi_gian_hien_tai:new Date(Date.now()+state.clockOffset).toISOString(), lich_hien_co:[...state.suggestions,...state.tasks].filter(t=>t.trang_thai!=='da_huy' && Number.isFinite(Date.parse(t.thoi_gian))).map(({id,tieu_de,mon_hoc,thoi_gian,dia_diem})=>({id,tieu_de,mon_hoc,thoi_gian,dia_diem}))});
    if (record(result) && typeof result.do_tin_cay === 'number' && result.do_tin_cay >= 0 && result.do_tin_cay < .7) warning = 'AI chưa đủ chắc chắn. Đang dùng phân loại dự phòng; bạn cần kiểm tra ngày giờ trong tin gốc.';
    if (!record(result) || typeof result.khan !== 'boolean' || typeof result.do_tin_cay !== 'number' || result.do_tin_cay < .7 || result.do_tin_cay > 1 || typeof result.ly_do !== 'string') throw new Error('Phân loại không hợp lệ');
    const next = {...notice, khan:result.khan};
    if (result.loai === 'lich') {
      const l = result.lich;
      if (!record(l) || typeof l.tieu_de !== 'string' || !iso(l.thoi_gian) || (l.mon_hoc !== undefined && typeof l.mon_hoc !== 'string') || (l.dia_diem !== undefined && typeof l.dia_diem !== 'string') || !['bai_tap','thi','buoi_hoc','khac'].includes(String(l.nhan))) throw new Error('Lịch không hợp lệ');
      return {notice:{...next,loai:'lich',assignment:{tieu_de:l.tieu_de,mon_hoc:typeof l.mon_hoc==='string'?l.mon_hoc:'',thoi_gian:l.thoi_gian,dia_diem:typeof l.dia_diem==='string'?l.dia_diem:undefined,nhan:l.nhan as LichHen['nhan'],requirements:notice.noi_dung}}};
    }
    if (result.loai === 'thay_doi_lich') {
      const c = result.thay_doi;
      if (!record(c) || !(c.lich_id === null || typeof c.lich_id === 'string') || !['doi_phong','doi_gio','huy'].includes(String(c.kieu))) throw new Error('Thay đổi không hợp lệ');
      const field = c.kieu === 'huy' ? 'trang_thai' : c.kieu === 'doi_gio' ? 'thoi_gian' : 'dia_diem';
      const value = c.kieu === 'huy' ? 'da_huy' : c.kieu === 'doi_gio' ? c.thoi_gian_moi : c.dia_diem_moi;
      if (typeof value !== 'string' || (field === 'thoi_gian' && !iso(value))) throw new Error('Giá trị không hợp lệ');
      return {notice:{...next,loai:'thay_doi_lich',...(c.lich_id ? {lich_id:c.lich_id} : {})},update:c.lich_id ? {id:c.lich_id,field,value} : undefined};
    }
    if (result.loai !== 'thong_bao_chung') throw new Error('Loại không hợp lệ');
    return {notice:{...next,loai:'thong_bao_chung'}};
  } catch { return {notice:{...fallback,canh_bao_ai:warning}}; }
}
export type Summary = {tong_quan:string; muc:{thong_bao_ids:string[];noi_dung:string;thoi_gian?:string;khan:boolean}[];so_thong_bao:number};
export function validSummary(value: unknown, notices: Notice[]): value is Summary {
  return record(value) && typeof value.tong_quan === 'string' && value.so_thong_bao === notices.length && Array.isArray(value.muc) && value.muc.every(m=>record(m) && Array.isArray(m.thong_bao_ids) && m.thong_bao_ids.length>0 && m.thong_bao_ids.every(id=>typeof id==='string' && notices.some(n=>n.id===id)) && typeof m.noi_dung==='string' && typeof m.khan==='boolean' && (m.thoi_gian===undefined || iso(m.thoi_gian))) && notices.every(n=>(value.muc as Summary['muc']).some(m=>m.thong_bao_ids.includes(n.id)));
}
