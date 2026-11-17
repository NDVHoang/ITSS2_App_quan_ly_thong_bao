export type Nguon = 'Zalo' | 'Gmail' | 'Teams' | 'eHust';
export type Loai = 'lich' | 'thay_doi_lich' | 'thong_bao_chung';
export type Nhan = 'bai_tap' | 'thi' | 'buoi_hoc' | 'khac';
export type ThongBao = { id: string; nguon: Nguon; nguoi_gui: string; tieu_de: string; noi_dung: string; thoi_gian_nhan: string; da_doc: boolean; loai: Loai; khan: boolean; lich_id?: string };
export type LichHen = { id: string; tieu_de: string; mon_hoc?: string; thoi_gian: string; dia_diem?: string; nhan?: Nhan; nhac_truoc_gio: 1 | 2 | 8 | 24; trang_thai: 'cho_xac_nhan' | 'da_luu' | 'da_huy'; thong_bao_goc_id: string; thay_doi?: { thong_bao_id: string; truong: string; gia_tri_cu: string; gia_tri_moi: string; luc: string }[] };
