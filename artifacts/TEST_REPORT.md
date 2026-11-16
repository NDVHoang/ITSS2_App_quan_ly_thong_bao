# Kết quả kiểm thử MVP Nhịp học

Ngày kiểm chứng: 16/11/2026. Nhánh: `feat/virtual-home-button`, base `origin/main` tại `7c70921`.
Stack: React 19, TypeScript, Vite 6. Trình duyệt: Microsoft Edge headless qua Playwright, context riêng cho từng test.

## Lệnh và kết quả thực tế

- `npm ci`: thành công, 77 packages được cài. Không ghi nhận kết quả audit chi tiết trong output nên không khẳng định số vulnerabilities.
- `npm run build`: thành công (TypeScript và Vite 6.4.6).
- `DEMO_URL=http://127.0.0.1:4183 npm test`: **34 passed (2.4m)**, không thất bại hoặc bỏ qua.
- Có **17 test case**: `tests/demo.spec.ts` có **12**, `tests/simulation.spec.ts` có **3**, `tests/virtual-home.spec.ts` có **2**.
- Hai project: desktop 1440×1000 và mobile 390×844. Tổng: **17 × 2 = 34 lượt chạy**.

## Phạm vi kiểm thử

| File | Test case | Nội dung |
| --- | ---: | --- |
| `tests/demo.spec.ts` | 12 | Thống kê/chờ xác nhận; banner/toast không đè thao tác; S01, nguồn tự lưu; nhận/đọc/lọc tin; lưu/sửa/hủy/bỏ nhiệm vụ; hạn nhập; reset; phân loại/chống trùng/nhắc hạn; khung điện thoại và đồng hồ |
| `tests/simulation.spec.ts` | 3 | Bảng ngoài giữ nguyên: gửi lặp/lưu/bỏ/reset; rung hai nhịp và không có API rung; lọc nguồn Teams |
| `tests/virtual-home.spec.ts` | 2 | Nút trên S01/S02/S03; không đè vùng cuộn/điều hướng/banner; mở/đóng X, ngoài, Escape và trả focus; disable khi chưa thiết lập; gửi thường vào timeline, khẩn hiện banner đỏ, bài tập vào S03, reset; chung state lọc Teams |

## Screenshot

Được chụp bằng Playwright trong test, theo quy ước `artifacts/screenshots/`:

- [Desktop — nút nổi](screenshots/desktop-virtual-home.png)
- [Desktop — panel mở](screenshots/desktop-virtual-home-panel.png)
- [Mobile — nút nổi](screenshots/mobile-virtual-home.png)
- [Mobile — panel mở](screenshots/mobile-virtual-home-panel.png)

Đã xem ảnh desktop nút nổi và mobile panel mở: thống kê vẫn đọc được, nút ở phía trên điều hướng, bảng ngoài còn nguyên. Ảnh S03 spacing desktop/mobile được test cũ cập nhật theo layout có dải điều khiển mới; assertions khoảng trắng vẫn pass.

## Thiết kế và giới hạn

- Nút 44px, opacity .58; panel kính mờ gắn trong app-shell, hiển thị trên tất cả route. Dành dải 52px phía trên điều hướng để không che nội dung/nút chính; vùng cuộn vì vậy thấp hơn 52px.
- Panel là dialog không modal: không khóa focus toàn trang; Escape/X/chạm ngoài đóng. Hành động gọi nguyên `simulate`/`reset` của bảng ngoài và tự đóng.
- Không thêm dependency, kéo-thả hoặc logic gửi mới; không sửa bảng ngoài, `receive()`, dữ liệu mẫu, regex hay flow màn hình.
- Mobile là mô phỏng viewport/touch trong Edge, chưa kiểm tra Safari iOS hoặc rung trên phần cứng. Chưa xác nhận deployment Vercel.
- Preview local cổng 4183 (PID 17544) đã dừng sau kiểm thử. Không tác động branch `fix/pr3-followup-ui-polish`.
- Chờ test local; KHÔNG merge.
