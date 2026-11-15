# Kết quả kiểm thử MVP Nhịp học

Ngày kiểm chứng: 15/11/2026. Nhánh: `fix/pr3-followup-ui-polish`, PR #4 (đang mở).
Stack: React 19, TypeScript, Vite 6. Trình duyệt: Microsoft Edge headless qua Playwright, context riêng cho từng test.

## Lệnh và kết quả thực tế

- `npm ci`: thành công; audit báo 0 vulnerabilities.
- `npm run build`: thành công (TypeScript và Vite).
- `npm test`: **30 passed (2.7m)**, không thất bại hoặc bỏ qua.
- Có **15 test case**: `tests/demo.spec.ts` có **12**, `tests/simulation.spec.ts` có **3**.
- `playwright.config.ts` chạy 2 project: desktop 1440×1000 và mobile 390×844. Tổng: **15 × 2 = 30 lượt chạy**, không phải 26.

## Phạm vi bộ kiểm thử hiện tại

| File | Test case | Nội dung |
| --- | ---: | --- |
| `tests/demo.spec.ts` | 12 | Bố cục S02 và thống kê mở đề xuất; một tiêu đề chờ xác nhận; banner không che thống kê; S01 và tự lưu nguồn; nhận khẩn sau 15 giây, đọc/lọc; lưu/sửa/hủy/bỏ nhiệm vụ; hạn nhập; reset; quy tắc phân loại/chống trùng/nhắc hạn; khung điện thoại và đồng hồ |
| `tests/simulation.spec.ts` | 3 | Panel ngoài điện thoại, gửi lặp/lưu/bỏ/reset; rung hai nhịp và không có API rung; cả ba nút tuân theo lọc nguồn Teams |

## Kiểm chứng lỗi (4): khoảng trắng

Đã kiểm tra render trên cả hai project bằng assertion trong test hiện có, không thêm test case mới:

- Nút S01 có text chính xác `Quay lại trang chủ`.
- Dòng thông báo gốc ở S03 khớp `Nhận lúc` + khoảng trắng + thời gian.
- Cuộn tới `#deadline-help`, xác nhận đang hiển thị và có text chính xác: `Đối chiếu với thông báo gốc và sửa nếu cần. Giờ Việt Nam (UTC+7).`.
- Đã xem ảnh S03 sau khi cuộn ở cả desktop/mobile: `artifacts/screenshots/desktop-s03-spacing.png` và `artifacts/screenshots/mobile-s03-spacing.png`.

Cả ba chuỗi **đã kiểm tra, đã có khoảng trắng trên main**. Không sửa code giao diện cho lỗi (4); chỉ bổ sung assertion và ảnh chứng cứ. Không thay đổi `receive()`, dữ liệu hoặc phân loại.

## Giới hạn và trạng thái

- Mobile là mô phỏng viewport/touch trong Edge, không phải thiết bị Android/iOS thật. Chưa kiểm tra Safari iOS hoặc rung trên phần cứng.
- Quyền và thông báo là mô phỏng; không có push khi đóng trang hay đồng bộ máy chủ.
- Kiểm thử trên local, không xác nhận deployment Vercel.
- Chờ test local; KHÔNG merge.
