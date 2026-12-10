import type { Notice, Store } from './model';
import { classifyUrgency, isUrgent } from './model';
import { parseDeadline } from './deadlineParser';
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
  const nowMs = Date.now() + state.clockOffset;
  if (isUrgent(notice.noi_dung, null, nowMs)) {
    return { notice: { ...notice, loai: 'thay_doi_lich', khan: true, urgency: 'CRITICAL' } };
  }
  const parsed = parseDeadline({
    tieu_de: notice.tieu_de,
    noi_dung: notice.noi_dung,
    nguon: notice.nguon,
    now: nowMs,
  });
  if (parsed.isAssignment) {
    const urgency = classifyUrgency(notice.noi_dung, parsed.extractedDueDate, nowMs);
    const khan = urgency === 'CRITICAL' || urgency === 'HIGH';
    const requirements = parsed.isAmbiguous && parsed.rawDeadlineText
      ? `${notice.noi_dung} (Thông báo gốc ghi: “${parsed.rawDeadlineText}” — hãy xác nhận hạn nộp.)`
      : notice.noi_dung;
    return {
      notice: {
        ...notice,
        loai: 'lich',
        khan,
        urgency,
        assignment: {
          tieu_de: parsed.taskTitle,
          mon_hoc: parsed.courseName,
          requirements,
          thoi_gian: parsed.extractedDueDate || '',
          nhan: 'bai_tap',
          isAmbiguous: parsed.isAmbiguous,
          rawDeadlineText: parsed.rawDeadlineText,
          confidenceScore: parsed.confidenceScore,
        },
      },
    };
  }
  return { notice: { ...notice, loai: 'thong_bao_chung', khan: false, urgency: 'NORMAL' } };
}
export type Summary = {tong_quan:string; muc:{thong_bao_ids:string[];noi_dung:string;thoi_gian?:string;khan:boolean}[];so_thong_bao:number};
export function validSummary(value: unknown, notices: Notice[]): value is Summary {
  return record(value) && typeof value.tong_quan === 'string' && value.so_thong_bao === notices.length && Array.isArray(value.muc) && value.muc.every(m=>record(m) && Array.isArray(m.thong_bao_ids) && m.thong_bao_ids.length>0 && m.thong_bao_ids.every(id=>typeof id==='string' && notices.some(n=>n.id===id)) && typeof m.noi_dung==='string' && typeof m.khan==='boolean' && (m.thoi_gian===undefined || iso(m.thoi_gian))) && notices.every(n=>(value.muc as Summary['muc']).some(m=>m.thong_bao_ids.includes(n.id)));
}
