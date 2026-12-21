import type { Notice, Store, LichHen } from './model';
import { uncertainTime } from '../server/src/time';
import { isUrgent, scheduleChange, epoch } from './model';
import { extractAssignment, deadlineIn, assignmentCode, normalize, eventTime } from './extraction';
const env = (import.meta as ImportMeta & {env: {DEV:boolean; VITE_API_BASE_URL?:string}}).env;
const base = env.VITE_API_BASE_URL ?? (env.DEV ? 'http://localhost:3000' : '');
export async function post(path: string, input: unknown): Promise<unknown> {
  if (!base) throw new Error('Chưa cấu hình API');
  const response = await fetch(`${base.replace(/\/$/, '')}/${path}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(input), signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error('API không khả dụng');
  return response.json();
}
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null; }
function iso(value: unknown): value is string { return typeof value === 'string' && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(epoch(value)); }
export async function classify(notice: Notice, state: Store): Promise<{notice: Notice; update?: {id: string; field: 'dia_diem' | 'thoi_gian' | 'trang_thai'; value: string}}> {
  const linked = state.tasks.find(t=>t.id===notice.lich_id && !t.completed && t.trang_thai !== 'da_huy');
  const text = `${notice.tieu_de}\n${notice.noi_dung}`.normalize('NFC');
  const rawDeadline = deadlineIn(text, notice.thoi_gian_nhan);
  const extracted = extractAssignment(notice) || (linked && rawDeadline.deadlineExcerpt ? {tieu_de:linked.tieu_de, mon_hoc:linked.mon_hoc, requirements:notice.noi_dung, ...rawDeadline, assignmentCode:linked.assignmentCode, nhan:linked.nhan} : undefined);
  const change = scheduleChange(normalize(text));
  const due = epoch(extracted?.thoi_gian || '') - epoch(notice.thoi_gian_nhan);
  const urgent = isUrgent(text) || (due > 0 && due <= 86400000);
  const event = !change && !extracted && (urgent || uncertainTime(text) || eventTime(text,notice.thoi_gian_nhan)) &&
    /(?<!\p{L})(?:lớp|buổi học|học bù|họp|kiểm tra|thi|điểm danh|tập trung|thuyết trình)(?!\p{L})/iu.test(text) && !/\?|không (?:cần|phải|có|đổi)/iu.test(text);
  const assignment = extracted || (event ? {
    tieu_de:notice.tieu_de, mon_hoc:'', requirements:notice.noi_dung, deadlineExcerpt:notice.noi_dung,
    thoi_gian:eventTime(text,notice.thoi_gian_nhan), nhan:/kiểm tra|(?<!\p{L})thi(?!\p{L})/iu.test(text) ? 'thi' as const : 'buoi_hoc' as const,
  } : undefined);
  const fallback: Notice = {...notice, assignment, loai:assignment ? 'lich' : change ? 'thay_doi_lich' : 'thong_bao_chung', khan:urgent};
  let warning = 'Không thể phân loại bằng AI. Đang dùng phân loại dự phòng; hãy đối chiếu tin gốc và xác nhận hạn trước khi lưu.';
  try {
    const result = await post('classify', {...notice, thoi_gian_hien_tai:new Date(Date.now()+state.clockOffset).toISOString(), lich_hien_co:[...state.suggestions,...state.tasks].filter(t=>t.trang_thai!=='da_huy' && Number.isFinite(Date.parse(t.thoi_gian))).map(({id,tieu_de,mon_hoc,thoi_gian,dia_diem})=>({id,tieu_de,mon_hoc,thoi_gian,dia_diem}))});
    if (record(result) && typeof result.do_tin_cay === 'number' && result.do_tin_cay >= 0 && result.do_tin_cay < .7) warning = 'AI chưa đủ chắc chắn. Đang dùng phân loại dự phòng; bạn cần kiểm tra ngày giờ trong tin gốc.';
    if (!record(result) || typeof result.khan !== 'boolean' || typeof result.do_tin_cay !== 'number' || result.do_tin_cay < .7 || result.do_tin_cay > 1 || typeof result.ly_do !== 'string') throw new Error('Phân loại không hợp lệ');
    const next = {...notice, khan:result.khan};
    if (result.loai === 'lich') {
      const l = result.lich;
      if (!record(l) || typeof l.tieu_de !== 'string' || !l.tieu_de.trim() || !(l.thoi_gian === '' || iso(l.thoi_gian)) || (l.mon_hoc !== undefined && typeof l.mon_hoc !== 'string') || (l.dia_diem !== undefined && typeof l.dia_diem !== 'string') || !['bai_tap','thi','buoi_hoc','khac'].includes(String(l.nhan))) throw new Error('Lịch không hợp lệ');
      const isAssignment = !!extracted || l.nhan === 'bai_tap';
      const thoi_gian = isAssignment ? rawDeadline.thoi_gian : uncertainTime(text) ? '' : l.thoi_gian;
      return {notice:{...next,loai:'lich',assignment:{tieu_de:l.tieu_de,mon_hoc:typeof l.mon_hoc==='string'?l.mon_hoc:'',thoi_gian,deadlineExcerpt:rawDeadline.deadlineExcerpt || (!isAssignment ? text : ''),assignmentCode:extracted?.assignmentCode,dia_diem:typeof l.dia_diem==='string'?l.dia_diem:undefined,nhan:l.nhan as LichHen['nhan'],requirements:notice.noi_dung}}};
    }
    if (result.loai === 'thay_doi_lich') {
      const c = result.thay_doi;
      if (!record(c) || !(c.lich_id === null || typeof c.lich_id === 'string') || !['doi_phong','doi_gio','huy'].includes(String(c.kieu))) throw new Error('Thay đổi không hợp lệ');
      const field = c.kieu === 'huy' ? 'trang_thai' : c.kieu === 'doi_gio' ? 'thoi_gian' : 'dia_diem';
      const value = c.kieu === 'huy' ? 'da_huy' : c.kieu === 'doi_gio' ? c.thoi_gian_moi : c.dia_diem_moi;
      if (typeof value !== 'string' || (field === 'thoi_gian' && value !== '' && !iso(value))) throw new Error('Giá trị không hợp lệ');
      const targetId = notice.lich_id || c.lich_id;
      if (field === 'thoi_gian' && targetId && !notice.lich_id) {
        const code = extracted?.assignmentCode;
        const matches = [...state.tasks,...state.suggestions].filter(t=>t.trang_thai!=='da_huy' && code && extracted?.mon_hoc && normalize(t.mon_hoc)===normalize(extracted.mon_hoc) && (t.assignmentCode ?? assignmentCode(t.tieu_de))===code);
        if (matches.length !== 1 || matches[0].id !== targetId) return {notice:{...fallback,canh_bao_ai:'AI đề xuất ghép lịch nhưng chưa đủ môn và mã bài để xác minh. Hạn đã lưu được giữ nguyên; bạn có thể gửi lại với nhiệm vụ được liên kết.'}};
      }
      // Only the original notice can supply a deadline. AI can identify the change, not fill in missing time.
      const safeValue = field === 'thoi_gian' ? rawDeadline.thoi_gian : value;
      return {notice:{...next,loai:'thay_doi_lich',assignment:extracted,...(targetId ? {lich_id:targetId as string} : {})},update:targetId ? {id:targetId as string,field,value:safeValue} : undefined};
    }
    if (result.loai !== 'thong_bao_chung') throw new Error('Loại không hợp lệ');
    return extracted ? {notice:{...fallback,canh_bao_ai:'AI không nhận diện bài tập. Đang dùng trích xuất dự phòng; hãy kiểm tra hạn.'}} : {notice:{...next,loai:'thong_bao_chung'}};
  } catch { return {notice:{...fallback,canh_bao_ai:warning}}; }
}
export type Summary = {tong_quan:string; muc:{thong_bao_ids:string[];noi_dung:string;thoi_gian?:string;khan:boolean}[];so_thong_bao:number};
export function validSummary(value: unknown, notices: Notice[]): value is Summary {
  return record(value) && typeof value.tong_quan === 'string' && value.so_thong_bao === notices.length && Array.isArray(value.muc) && value.muc.every(m=>record(m) && Array.isArray(m.thong_bao_ids) && m.thong_bao_ids.length>0 && m.thong_bao_ids.every(id=>typeof id==='string' && notices.some(n=>n.id===id)) && typeof m.noi_dung==='string' && typeof m.khan==='boolean' && (m.thoi_gian===undefined || iso(m.thoi_gian))) && notices.every(n=>(value.muc as Summary['muc']).some(m=>m.thong_bao_ids.includes(n.id)));
}
