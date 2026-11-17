# Kiểm thử AI backend và điều khiển demo

Ngày: 17/11/2026. Nhánh `feat/ai-backend-and-demo-controls`, tạo từ `origin/main` tại `9a43fe3`.

## Lệnh đã chạy

- Root `npm ci`: thành công, 77 packages, audit 0 vulnerabilities. Lần đầu bị Windows khóa binary Rollup do Vite đang chạy; đã dừng Vite của phiên và chạy lại thành công.
- Root `npm run build`: thành công, TypeScript strict + Vite 6.4.6, 1587 modules.
- `cd server; npm ci`: thành công, 55 packages, audit 0 vulnerabilities.
- Server `npm run build`: thành công.
- Server `npm test`: Vitest 5.1.0, **13/13 passed**, 3 files; không gọi AI thật.
- `npx playwright test tests/ai-controls.spec.ts`: **16/16 passed** desktop/mobile.
- Root `npm test`: **50/50 passed (3.9 phút)** ở lượt full cuối, không failed/skipped.
- `git diff --check`: không có lỗi whitespace.

Lượt full đầu: 45 passed, 5 failed. Nguyên nhân là hai selector test đổi nhầm khi đổi tên trường dữ liệu và bốn lựa chọn nhắc giờ làm tràn form S03. Đã sửa selector và cho lựa chọn nhắc giờ xuống dòng; không bỏ assertion kiểm tra tràn ngang.

## Phạm vi

25 test case × desktop 1440×1000 và mobile 390×844, Microsoft Edge headless. Vite local cổng 4173 chạy với `VITE_API_BASE_URL=http://127.0.0.1:9999` để Playwright chặn/mock API; không có AI thật.

- 17 case cũ: demo, mô phỏng ngoài/trong điện thoại, lưu/sửa/bỏ nhiệm vụ, lời nhắc, nguồn, reset, keyboard/focus và bố cục.
- 8 case mới: model v2, không migrate v1, chờ xác nhận đóng; nguồn tự nhập và nội dung bắt buộc; AI tạo lịch chờ xác nhận; khẩn theo AI và banner 5 giây; đổi phòng/giờ/hủy và lịch sử; không khớp không tạo lịch; lỗi/độ tin cậy thấp/sai schema fallback regex; tóm tắt/loading/mở gốc/ba mốc/đủ tiêu đề khi lỗi/mốc trống không gọi API.
- 13 server tests: config bắt buộc, health/CORS, body/input/rate limit, validated classification, model sai schema, lỗi AI, summary thiếu ID, giới hạn 50, JSON fallback retry. Transport mock xác nhận request thực dùng `json_schema` rồi `json_object`.

## Ảnh

Ảnh cũ được cập nhật theo quy ước `artifacts/screenshots/`. Ảnh mới:

- [Desktop banner tối](screenshots/desktop-ai-dark-banner.png)
- [Mobile banner tối](screenshots/mobile-ai-dark-banner.png)
- [Desktop tóm tắt](screenshots/desktop-ai-summary.png)
- [Mobile tóm tắt](screenshots/mobile-ai-summary.png)

Đã xem ảnh mobile banner và tóm tắt: banner nằm trên thống kê; dòng khẩn có điểm nhấn; tóm tắt hiển thị đủ các mục mock và nút mở gốc.

## Giới hạn và bàn giao

- Chưa gọi model thật hoặc deploy Render: cần người dùng cung cấp endpoint/key qua môi trường và triển khai theo `server/README.md`. AI SDK 6 được giữ để đáp ứng yêu cầu `generateObject`; provider là `@ai-sdk/openai-compatible`, không dùng SDK riêng của nhà cung cấp.
- Rate limit trong bộ nhớ theo IP socket; sau reverse proxy có thể dùng chung quota. Cần kho đếm chung/proxy tin cậy khi tăng quy mô.
- Dữ liệu v1 không migrate. Fixture hạn mơ hồ giữ thời gian trống để người dùng bổ sung như demo cũ; lịch gửi tới backend chỉ gồm mốc ISO hợp lệ.
- Chưa kiểm tra Safari iOS, rung phần cứng hoặc push khi đóng trang. Không có tích hợp tài khoản nguồn thật.
- Không sửa CI/CD, database hay infrastructure; không tạo issue, không merge.
- Đề xuất quy tắc sau lỗi selector: khi đổi tên trường dữ liệu, giữ nguyên chuỗi selector CSS và rà soát diff riêng cho các chuỗi đó.
- Chờ test local; KHÔNG merge.
