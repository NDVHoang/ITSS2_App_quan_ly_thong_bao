# Kiểm thử AI backend và trang Thông báo

Ngày cập nhật: 17/11/2026. Nhánh `feat/ai-backend-and-demo-controls`, base `origin/main` tại `9a43fe3`. PR #6 được chuyển Ready for review theo yêu cầu; chưa merge.

## Thay đổi mới

- Trang chủ hiện 3 thông báo mới nhất, bấm tin mở trang Thông báo; footer có 3 tab.
- Trang Thông báo phân trang 10 tin sau khi lọc nguồn/loại/mức khẩn và sắp xếp mới/cũ; đổi bộ lọc về trang 1, có trạng thái rỗng.
- Tóm tắt vẫn xét toàn bộ thông báo trong mốc đã chọn; mở được tin gốc.
- Cảnh báo AI lỗi hoặc chưa đủ chắc chắn được lưu trên thẻ và nội dung tin; không còn fallback âm thầm.
- Tăng tương phản, giảm khoảng cách dòng/header; nút mô phỏng absolute, không dành riêng một hàng phía trên footer.

## Kết quả thực tế

- `npm run build`: thành công, TypeScript strict + Vite 6.4.6, 1587 modules.
- `cd server; npm run build`: thành công.
- `cd server; npm test`: **13/13 passed**, 3 files, Vitest 5.1.0 (2.33 giây).
- `npm test -- --workers=2`: **54/54 passed (2.4 phút)**, không failed/skipped.
- Sau chỉnh CSS tránh nút nổi đè nút phân trang: build lại thành công; `npx playwright test tests/notifications.spec.ts --workers=2`: **4/4 passed (12.5 giây)**.
- `git diff --check`: không có lỗi whitespace.
- Detector Impeccable: 4 cảnh báo thẩm mỹ về viền nhấn màu; giữ lại để thể hiện tin khẩn và cảnh báo AI theo yêu cầu, không phải lỗi chức năng.
- Không đổi dependency; npm ci root/server đã pass ở lần bàn giao trước trên cùng lockfile (audit 0 vulnerabilities).

Lượt full đầu của lần cập nhật này: 48 passed, 6 failed. Đã sửa test thời gian chờ hai banner (chờ từng banner render rồi tiến 5 giây), và bổ sung tên truy cập cho ô chọn bộ lọc. Không bỏ test hay assertion.

## Phạm vi

27 test case × desktop 1440×1000 và mobile 390×844, Microsoft Edge headless, mỗi test có context/localStorage riêng. Chạy trên Vite cổng 4173; các ca AI dùng Playwright route mock, không dùng thông báo thật hay gọi model thật trong suite.

- 17 case demo/mô phỏng trước đó: nguồn, lưu/sửa/bỏ nhiệm vụ, nhắc hạn, rung giả lập, reset, banner, keyboard/focus và bố cục.
- 8 case AI: model v2, phân loại/chờ xác nhận, thay đổi/hủy lịch/lịch sử, fallback và cảnh báo, tóm tắt/loading/mở gốc/ba mốc/mốc trống/đủ tiêu đề khi API lỗi.
- 2 case trang Thông báo: preview 3 tin, điều hướng/đánh dấu đọc/tải lại, 24 tin chia 3 trang, thứ tự mới/cũ, lọc kết hợp, trạng thái rỗng và phục hồi.
- 13 server tests mock SDK/HTTP: config, health/CORS, input/body/rate limit, schema sai, lỗi AI, summary thiếu ID, giới hạn 50, json_schema → json_object và retry.

## Ảnh

Theo quy ước `artifacts/screenshots/`, các ảnh cũ được cập nhật. Ảnh mới:

- [Desktop trang chủ](screenshots/desktop-home-preview.png), [mobile trang chủ](screenshots/mobile-home-preview.png).
- [Desktop Thông báo](screenshots/desktop-notifications-page.png), [mobile Thông báo](screenshots/mobile-notifications-page.png).
- [Desktop phân trang](screenshots/desktop-notifications-pagination.png), [mobile phân trang](screenshots/mobile-notifications-pagination.png).
- Ảnh AI banner và tóm tắt desktop/mobile tiếp tục được cập nhật bởi suite.

Đã xem ảnh desktop trang Thông báo và mobile phân trang. Phát hiện nút nổi chạm nút Sau; đã chừa 52px bên phải hàng phân trang và thêm assertion hai nút không đè nhau. Ảnh xác nhận sau sửa đã được xem.

## Giới hạn

- Chưa deploy Render; cấu hình theo `server/README.md`. Frontend cần VITE_API_BASE_URL, backend cần MODEL/LLM_API_KEY/LLM_BASE_URL/ALLOWED_ORIGINS.
- Đã smoke thử `/summarize` riêng với 2 thông báo giả: API trả thành công, AI gộp thành một dòng. Chưa xác nhận mọi trường hợp với provider thật; suite vẫn dùng mock.
- Phân trang/lọc chạy trên dữ liệu localStorage; backend không lưu thông báo. V1 không migrate; fixture hạn mơ hồ vẫn để người dùng bổ sung.
- Rate limit là bộ nhớ một tiến trình theo socket IP; sau proxy có thể chung quota.
- Chưa kiểm tra Safari iOS/rung phần cứng/push khi đóng trang. Không sửa CI/CD, database hoặc infra, không tạo issue và không merge.

## Cập nhật thu gọn footer

- Bỏ dòng thương hiệu cuối nội dung và padding-bottom 60px dư; giữ thanh điều hướng và nút mô phỏng absolute.
- `npm run build`: pass.
- `npx playwright test tests/notifications.spec.ts tests/virtual-home.spec.ts --workers=2`: **8/8 passed (18.9 giây)**, desktop/mobile.
- Đã cập nhật ảnh trang chủ, trang Thông báo, phân trang và nút/bảng mô phỏng cho cả hai viewport.
- Không chạy lại toàn bộ suite hoặc backend cho sửa đổi 2 dòng UI này; kết quả full 54/54 và server 13/13 ở mục trước là lần kiểm tra trước sửa footer.
