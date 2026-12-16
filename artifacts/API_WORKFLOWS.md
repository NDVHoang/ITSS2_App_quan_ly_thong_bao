# T21–T22 · Kiểm thử tự động API và các luồng chính

Ngày chạy **16/12/2026** trên nhánh `phase2-team-b`. Báo cáo dùng T21 cho API và T22 cho frontend theo hai nhóm yêu cầu. [Nhật ký CSV](t21-t22-results.csv) được tổng hợp từ JSON của Vitest và Playwright, mỗi dòng là một lượt chạy.

## Bản kiểm thử và môi trường

- Mốc 14/12 là [7232a62](https://github.com/NDVHoang/ITSS2_App_quan_ly_thong_bao/commit/7232a62aa31c07a0f6e9a108fc97a60a44086569) ngày 10/12. Đây là commit cuối của nhánh trước 00:00 ngày 15/12 ICT. Bản này được giải nén bằng `git archive` và cài phụ thuộc riêng.
- Bản chốt [971e5b7](https://github.com/NDVHoang/ITSS2_App_quan_ly_thong_bao/commit/971e5b7b87d42c5169243038ddeff538cb0a1058) gồm lịch sử quyết định, quản lý nhiệm vụ và các test bổ sung. So với `3f10e95`, chỉ mã kiểm thử thay đổi.
- Windows NT 10.0.26300, ICT, Node.js 24.23.0, npm 11.12.1, Vite 6.4.6, Vitest 5.1.0, Playwright 1.65.0 và Edge 159.0.4402.55 chạy headless. Desktop 1440 × 1000 và mobile 390 × 844 có cảm ứng mô phỏng.
- T21 gọi Hono qua `app.request`, dùng cấu hình thử nghiệm và mock `askAI`. Các test tầng dưới mock SDK hoặc `fetch`. Đồng hồ HTTP cố định lúc 10:00 ngày 17/11/2026 ICT.
- T22 dùng dữ liệu demo cục bộ. Các bộ AI, thông báo, mô phỏng, nút ảo và hồi quy quyết định dùng [đồng hồ Playwright](../tests/demo-clock.ts) lúc 10:00 ngày 01/01/2030 ICT. Các ca AI dùng `page.route` để trả JSON, lỗi 502 hoặc ngắt kết nối có chủ đích. Các bộ hồi quy khác giữ đồng hồ riêng.

## Kết quả

| Đợt | Đạt | Lỗi | Bỏ qua | Ghi chú |
| --- | ---: | ---: | ---: | --- |
| T21 mốc 14/12 | 16 | 0 | 0 | 4 bộ Vitest |
| T22 mốc 14/12 | 134 | 0 | 0 | 67 ca × 2 viewport |
| T22 lần đầu với test nháp | 59 | 5 | 0 | 5 bộ liên quan, ghi nhận QA-01 đến QA-03 |
| T22 chạy lặp sau sửa | 24 | 0 | 0 | 4 ca × 2 viewport × 3 lần |
| T21 bản chốt | 24 | 0 | 0 | 16 ca HTTP, 4 ca dịch vụ AI, 3 ca hạn và 1 ca giao tiếp với mô hình |
| T22 bản chốt | 154 | 0 | 0 | 77 ca × 2 viewport, không có ca phải chạy lại để đạt |

Trong 154 lượt cuối, 64 lượt thuộc nhóm kiểm tra trực tiếp gồm AI (16), thông báo (4), mô phỏng (6), nút ảo (4) và luồng MVP (34). Các bộ khác gồm demo (24), logic nghiệp vụ (54), quản lý nhiệm vụ (8) và âm báo (4). Lint, typecheck và build frontend, backend đều đạt. Không còn issue trọng yếu mở.

**Chưa chạy** với dịch vụ AI thật, bản triển khai bên ngoài hoặc điện thoại vật lý. Các mục này nằm ngoài số lượt tự động trong bảng.

### T21 · API

- [POST /classify](../server/tests/api.test.ts) trả 200 cho đổi hạn có liên kết đúng ID và cho bài tập chưa rõ hạn. Ca hạn mơ hồ giữ chuỗi thời gian rỗng và trích đoạn gốc. ID do AI tự tạo được loại bỏ.
- Lần lượt bỏ `nguon`, `noi_dung`, `thoi_gian_hien_tai`, `lich_hien_co` đều trả 400 và không gọi AI. Kết quả sai cấu trúc hoặc lỗi dịch vụ trả 502. Nội dung lỗi nội bộ không xuất hiện trong phản hồi.
- `POST /summarize` trả 200 với kết quả đã khôi phục ID thiếu, bỏ ID lạ, sắp tin khẩn lên trước và đếm theo số tin đầu vào. Khoảng thời gian đảo ngược hoặc hơn 50 tin trả 400. Lỗi dịch vụ và phản hồi sai cấu trúc trả 502.

### T22 · Frontend

- [Hạn mơ hồ](../tests/mvp-workflows.spec.ts) dùng tin chỉ ghi ngày 08/01/2030 trong khi AI đề xuất 23:59. Nút chấp nhận bị khóa. Escape và F5 vẫn giữ mục chờ. Chọn giữ hạn rồi F5 giữ nguyên task và đúng một quyết định với hai ID tin.
- [Đổi hạn](../tests/mvp-workflows.spec.ts) dùng đề xuất 20:00 ngày 08/01/2030. Hạn chỉ đổi sau xác nhận lúc 10:01 ICT. Tin khác ID gửi lại cùng hạn không tạo đối chiếu hoặc quyết định thứ hai. Sau F5, S04 vẫn trỏ đúng nguồn ban đầu và nguồn được chấp nhận.
- Các luồng liên quan gồm trạng thái đã đọc, lọc, phân trang, tóm tắt và mở tin gốc, lỗi AI, gửi từ hai bảng mô phỏng, rung, lưu hoặc bỏ đề xuất và đặt lại dữ liệu demo.

## Vấn đề phát hiện trong lần chạy đầu

Các mã dưới đây là mã theo dõi trong báo cáo. Người phụ trách sửa test là Codex. Hạn xử lý của cả ba mục là trước khi chốt kết quả ngày 16/12/2026 ICT.

| Issue | Phạm vi thất bại | Nguyên nhân và cách sửa | Phụ trách | Hạn | Kiểm tra lại |
| --- | --- | --- | --- | --- | --- |
| QA-01 | Giữ hạn với tin thiếu giờ, cả hai viewport | Bộ chọn khớp cả lời giải thích và nút. Chọn chính xác nút theo vai trò và tên. | Codex | 16/12/2026 | Đã đóng, 6/6 |
| QA-02 | Hai tin mô phỏng liên tiếp, cả hai viewport | Tua một lần 10 giây khi React chưa đặt bộ đếm cho banner thứ hai. Kiểm tra từng banner và tua hai lần 5 giây. | Codex | 16/12/2026 | Đã đóng, 6/6 |
| QA-03 | Tin khẩn tự động, mobile | Test có thể tua giờ trước khi S02 sẵn sàng. Chờ Trang chủ có trạng thái hiện hành rồi mới tua 15 giây. | Codex | 16/12/2026 | Đã đóng, 6/6 |

Ca đổi hạn T22 cũng đạt 6/6 lần trong cùng đợt chạy lặp. Cả ba vấn đề được sửa trong mã kiểm thử.

## Lệnh chạy trong PowerShell

Để xác định và tách bản đến hết 14/12, chạy ở thư mục gốc với một thư mục đích trống.

```powershell
git rev-list -1 --before="2026-12-15 00:00:00 +0700" origin/phase2-team-b
New-Item -ItemType Directory -Path tmp/qa-7232a62
git archive --format=tar --output=tmp/qa-7232a62.tar 7232a62
tar.exe -xf tmp/qa-7232a62.tar -C tmp/qa-7232a62
```

Trong mỗi bản, cài phụ thuộc tại thư mục chứa `package.json` gốc. Với bản 14/12, chạy trong `tmp/qa-7232a62`, dùng cổng 4174 và đặt `DEMO_URL` tương ứng. Với bản chốt, dùng cổng 4173. Không cần khóa AI.

```powershell
npm.cmd ci --no-audit --no-fund
npm.cmd ci --prefix server --no-audit --no-fund
$env:VITE_API_BASE_URL = 'http://127.0.0.1:3000'
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4173 --strictPort
```

Mở một cửa sổ thứ hai tại thư mục gốc của bản cần kiểm thử. Đối với bản 14/12, đã chạy `npm.cmd test --prefix server -- --reporter=default --reporter=json --outputFile=../../qa-base-api.json` và `node node_modules/@playwright/test/cli.js test --workers=3 --reporter=list,json` với `PLAYWRIGHT_JSON_OUTPUT_NAME=../qa-base-ui.json`. Với bản chốt, các lệnh dưới đây chạy Playwright từ `tmp` để ảnh tự sinh nằm ngoài thư mục bằng chứng đã lưu.

```powershell
New-Item -ItemType Directory -Path tmp -Force | Out-Null
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd run build --prefix server
npm.cmd test --prefix server -- --reporter=default --reporter=json --outputFile=../tmp/qa-current-api.json
Set-Location tmp
$env:DEMO_URL = 'http://127.0.0.1:4173'
$env:PLAYWRIGHT_JSON_OUTPUT_NAME = 'tmp/qa-current-ui.json'
node ../node_modules/@playwright/test/cli.js test --config=../playwright.config.ts --workers=3 --reporter=list,json
```

Để chạy riêng nhóm liên quan hoặc kiểm tra độ ổn định, tiếp tục từ thư mục `tmp`. Lần chạy trước sửa sử dụng bản nháp, nên chạy lại trên commit đã sửa sẽ kiểm tra kết quả mới.

```powershell
$env:PLAYWRIGHT_JSON_OUTPUT_NAME = 'tmp/qa-focus.json'
node ../node_modules/@playwright/test/cli.js test --config=../playwright.config.ts --workers=3 --reporter=list,json tests/ai-controls.spec.ts tests/notifications.spec.ts tests/simulation.spec.ts tests/virtual-home.spec.ts tests/mvp-workflows.spec.ts
$env:PLAYWRIGHT_JSON_OUTPUT_NAME = 'tmp/qa-repeat.json'
node ../node_modules/@playwright/test/cli.js test --config=../playwright.config.ts --workers=3 --reporter=list,json -g 'T22|Panel ngoài điện thoại|Tin khẩn rung hai nhịp' --repeat-each=3
```
