# Bàn giao 7 task MVP — 10/12/2026

Cập nhật âm cảnh báo sau lượt kiểm thử tổng thể: một chuỗi 6 nhịp cao–thấp khoảng 1,3 giây. Xem [kịch bản và kết quả kiểm tra âm mới](URGENT_SOUND_TESTS.md); lượt kiểm tra riêng 8/8 đã qua. Trước khi push nhánh `phase-2-team-b`, đã chạy lại toàn bộ suite với âm mới: **134/134 passed** (2,9 phút), cùng lint/typecheck/build và **16/16** test backend.

## Căn cứ và khảo sát trước triển khai

Đánh giá dựa trên mã nguồn và các lệnh thực sự chạy trong lần làm việc này. Không dùng số tiến độ hay lời mô tả sửa lỗi trong sheet để xác nhận hoàn thành. Workspace ban đầu sạch; không tìm thấy `AGENTS.md` trong repository hoặc các thư mục cha được kiểm tra.

Đã đọc metadata và vùng `A1:AH40` của tab `MVP(Phase2)開発進捗管理シート[B]` cùng `A1:Y40` của tab `MVP開発進捗管理シートCheckList[B]` ở [sheet tham khảo](https://docs.google.com/spreadsheets/d/1LJd1MG3s0BgIkN27aOvZrDHy7-jbzLnv9x0osfe8OP8/edit#gid=813031373). Checklist B chứa kiểm tra quản lý tiến độ, không phải nội dung T01–T19 được dẫn chiếu trong mô tả task. Các test mới bên dưới được xây từ yêu cầu người dùng; không tự gắn mã T của sheet. Không ghi lên sheet, deploy hoặc gửi thông báo ra dịch vụ ngoài.

### Cấu trúc và cách chạy thực tế

```text
index.html → src/main.tsx (React StrictMode, điều hướng bằng hash)
  S01 nguồn → S02 tổng quan → S03 xác nhận/sửa → S04 chi tiết
  /notifications: danh sách, lọc, phân trang, tóm tắt, nguyên văn
  SimulationControl.tsx: bảng mô phỏng nổi + bảng bên ngoài dùng chung state
  api.ts → POST /classify, /summarize nếu VITE_API_BASE_URL có cấu hình
  model.ts → receive → suggestions → saveTask → tasks → fireReminders
  localStorage nhip-hoc-mvp-v2: lưu toàn bộ state, cờ đọc, cấu hình, đồng hồ
server/src/index.ts → Hono routes → Zod → AI SDK → provider OpenAI-compatible
```

Frontend dùng React 19, TypeScript strict, Vite 6, Lucide và CSS sẵn có; không thay công nghệ/thiết kế. Backend Hono + Zod + AI SDK là tùy chọn, không có database. `npm.cmd ci`, `npm.cmd run dev` ở gốc; backend chạy riêng theo `server/README.md`. Entry backend là `server/src/index.ts`; `server/index.ts` không phải entry của script hiện dùng.

Thông báo chứa ID, tiêu đề/nguyên văn, nguồn, giờ nhận ISO, loại, mức khẩn và `da_doc`. Đề xuất liên kết `thong_bao_goc_id`; task mở rộng đề xuất với trạng thái/lịch nhắc. Trước sửa: nguồn và task được lưu v2, phân loại AI lỗi chỉ phân loại khẩn bằng regex, mẫu bài tập có metadata viết sẵn, AI sửa hạn ngay, mỗi task nhắc một lượt và chưa chặn quá hạn. Chưa có âm báo. Mở tin chưa tự ghi đã đọc. Có Playwright root và Vitest backend; chưa có lệnh lint/typecheck độc lập.

Nguồn/quyền, fixtures và nút gửi mẫu đều mô phỏng. Chỉ tin tự nhập/tóm tắt có thể gọi API AI thật khi cấu hình. Key chỉ ở backend. Tin tự nhập/mô phỏng dùng UUID; fixtures có ID ổn định. Dữ liệu v1 không migrate. Bản v2 cũ được bổ sung mặc định cho trường mới, chuyển dấu nhắc cũ và giữ dữ liệu hiện có.

### Đánh giá ban đầu

| Task | Có trước sửa | Phần thiếu được xác định | Điểm sửa/kiểm chứng |
| --- | --- | --- | --- |
| 1 | Công tắc, chặn nguồn, lịch sử lưu v2 | Quyền từng nguồn, lần nhận cuối; mở lại thiết lập có thể nạp lại fixtures | `model.ts`, `main.tsx`, CSS; nguồn tắt/bật/reload |
| 2 | Banner, rung, regex khẩn, cảnh báo AI lỗi | Âm báo, chống phát lại | `sound.ts`, `main.tsx`, `api.ts`; đếm lần phát/mock chặn âm |
| 3 | Lọc, phân trang, nút đánh dấu đọc | Mở tin chưa cập nhật badge; nguyên văn xuống dòng | `main.tsx`, CSS; tin dài/25 tin/lọc/reload |
| 4 | Đề xuất mẫu, AI lịch có giờ | Bài tập khi fallback, hạn mơ hồ, đoạn hạn và phân biệt ngày giao | `extraction.ts`, `dates.ts`, `api.ts`, schema/prompt backend |
| 5 | Form tên/môn/hạn/mốc nhắc, báo lỗi | Guard lưu trùng ở model, bảo vệ state mới khi giữ form lâu | `saveTask`, `updateTask`, TaskForm; submit liên tiếp/hủy |
| 6 | Ghép lịch AI, ghi lịch sử | Ghi đè hạn ngay, thiếu mục chờ và lựa chọn | `receiveClassified`, `resolveConflict`, ConflictDialog |
| 7 | Một lượt, dấu nhắc và đồng hồ demo | Lượt hai, phiên hạn, dừng quá hạn | `reminderSchedule`, `pendingReminders`, `fireReminders` |

Thứ tự triển khai đã theo phụ thuộc: thời gian/trích xuất → nhận/lưu/đối chiếu task → lịch nhắc → UI và âm báo/đã đọc → kiểm tra logic, tích hợp, giao diện.

## Quy tắc sau triển khai

- **Nguồn:** lần nhận cuối lấy max `thoi_gian_nhan` trong lịch sử theo nguồn, định dạng Việt Nam `HH:mm dd/MM`. Tắt/bật không xóa lịch sử hoặc thay giờ. Thay cấu hình sau onboarding không nạp lại fixtures. Tắt mọi nguồn có hướng dẫn chọn nguồn. Quyền vẫn là mô phỏng; tiếp tục thiết lập cấp mô phỏng cho nguồn chọn.
- **Âm:** mặc định tắt; thao tác bật tạo/resume Web Audio ngay trong tương tác. Ghi ID đã xử lý ở state và guard trong phiên; chỉ tin khẩn mới được nhận thử phát một chuỗi âm cảnh báo. Reload khởi tạo guard từ mọi ID đã lưu, không phát lại. Lỗi autoplay/rung không làm mất banner. “Bị lọc” nghĩa là nguồn tắt/ID đã nhận, không phải bộ lọc xem danh sách. Fixtures khởi tạo không coi là lượt giao tin mới.
- **Đọc/lọc:** mở nguyên văn tự đặt `da_doc` theo ID; lưu qua reload, badge/cờ đọc cập nhật. Bộ lọc nguồn/mức khẩn/loại kết hợp, đổi lọc về trang đầu. Giữ quy tắc đơn giản của code cũ: bộ lọc trong phiên màn hình; rời trang/reload reset. Không giới hạn nội dung nguyên văn theo chiều dài thẻ tóm tắt, giữ xuống dòng và chống tràn ngang.
- **Trích xuất:** xét tiêu đề + nội dung + thời điểm nhận. Đầu ra gồm ID nguồn, tiêu đề, môn nếu có, `deadlineExcerpt`, `thoi_gian` ISO hoặc rỗng và mã bài nếu rõ. Quy tắc dự phòng cần dấu hiệu bài tập và yêu cầu làm/nộp. Chỉ xét ngày trong ngữ cảnh hạn nộp, không lấy ngày giao. Hỗ trợ ISO có giờ, `dd/MM/yyyy`/`dd-MM-yyyy` kèm `HH:mm`/`Hhmm`/`Hh`, hôm nay/mai có giờ neo theo lúc nhận. Thiếu ngày/năm/giờ hoặc định dạng chưa hiểu thì để rỗng. AI không được dùng ngày bịa để lấp hạn bài tập mà bản gốc chưa đủ căn cứ. Phản hồi AI lỗi/thiếu/sai/độ tin cậy thấp dùng fallback có cảnh báo lưu cùng tin.
- **Lưu:** model và form đều xác thực tên/hạn; ISO chuẩn hóa sau xác nhận. Guard đề xuất còn tồn tại + nguồn chưa consumed + chưa có task cùng nguồn ngăn lưu liên tiếp. Hủy/rời form không gọi tạo task. Edit chỉ sao chép các trường cho phép; giữ trạng thái hoàn thành/log nhắc đã thay đổi lúc form đang mở.
- **Đối chiếu:** ID liên kết rõ ưu tiên; khi thiếu ID chỉ ghép môn chuẩn hóa + mã bài rõ ràng và duy nhất. AI suy ra ID vẫn phải qua điều kiện môn/mã trước khi đề nghị sửa hạn. Hai mã bài khác nhau trong một tin không được ghép tự động. So sánh epoch chung UTC; biểu diễn khác múi giờ nhưng cùng thời điểm không phải mâu thuẫn. Tin lặp nội dung/hạn cùng phiên không mở lại mục đã quyết định. Hạn chưa rõ tạo mục chờ với nút nhận mới bị khóa. Đóng/Escape chỉ đóng hộp thoại. Giữ cũ giữ nguyên lịch; nhận mới lưu lịch sử, nguồn hạn đã chấp nhận và tạo phiên nhắc mới. Mục chờ cũ không ghi đè task đã bị sửa sau đó.
- **Nhắc:** `repeatReminder` mặc định false. Lượt 1 theo mốc 1/2/8/24 giờ; lượt 2 hạn trừ 15 phút nếu sau lượt 1 và trước hạn. Log gồm task (chứa log), key epoch/phiên hạn, số lượt, giờ dự kiến và thực phát. Đổi hạn tăng phiên, lịch cũ hết hiệu lực; cùng thời điểm với offset khác không tạo phiên mới. Đổi mốc nhắc không phát lại lượt đã gửi. Tắt lặp loại lượt 2; hoàn thành/hủy/đến hạn dừng. Mở lại task đã hoàn thành không khôi phục lượt còn lại của phiên đã dừng. Reload giữ log. Lần tick sau mở tab có thể xử lý các lượt đã tới nếu hạn chưa qua; không push khi đóng trình duyệt.

## Bằng chứng kiểm tra

Các lệnh dưới đây đã thực sự chạy thành công trong workspace này (Node 24.14.1/npm 11.11.0, Windows/Edge headless):

| Kiểm tra | Kết quả thực tế |
| --- | --- |
| `npm.cmd ci` tại gốc và `server/` | Thành công; dependency được cài, audit không báo lỗ hổng trong kết quả cài |
| `npm.cmd run lint` | Thành công; đã thêm ESLint và cấu hình TypeScript cho repository |
| `npm.cmd run typecheck` | Thành công; kiểm tra frontend và backend |
| `npm.cmd run build` tại gốc | Thành công; TypeScript strict + Vite, output `dist/` |
| `npm.cmd run build` tại `server/` | Thành công |
| `npm.cmd test` tại `server/` | **16/16 passed**, 4 file, 547 ms trong lượt trước push |
| `npm.cmd test` tại gốc trên Vite có API base dành cho mock | **134/134 passed**, 2,9 phút, không failed/skipped; 67 ca × 2 project, gồm âm cảnh báo mới |
| Test bản build với API base không cấu hình, preview cổng 4174 | **8/8 passed**, 12,2 giây; 4 luồng × desktop/mobile |
| Chạy lại `tests/ai-controls.spec.ts` sau chỉnh nhãn thông tin hạn | **16/16 passed**, 23,7 giây; gồm kiểm tra nhãn hạn không dùng nhãn phòng học |
| `git diff --check` | Thành công, không lỗi whitespace |

Lượt full 134 ca trước push bao gồm sửa CSS ẩn metadata, bảo vệ bản nháp cũ, nhãn đúng loại thay đổi khi mở tin và âm cảnh báo sáu nhịp. Bản production được kiểm tra với cấu hình không có API để xác minh fallback chạy được.

Trong quá trình kiểm tra có các lượt chưa qua: kỳ vọng test cũ còn yêu cầu ghi đè hạn ngay/nhấn nút đọc riêng; kiểm tra hình học dùng tọa độ cũ trước thao tác cuộn; và ca xem nhãn chưa chờ banner thứ hai hoàn tất. Đã cập nhật kỳ vọng theo yêu cầu, đo lại sau cuộn và chờ từng banner rồi chạy lại qua. Không bỏ test hay giảm assertion để che lỗi. Ảnh đã phát hiện CSS cũ ẩn trường nguồn, lỗi này được sửa ở code và thêm assertion hiển thị.

Lệnh production smoke đã dùng (sau khi `npm.cmd run preview -- --port 4174` chạy ở terminal khác):

```powershell
$env:DEMO_URL = 'http://127.0.0.1:4174'
npm.cmd test -- tests/mvp-workflows.spec.ts --grep 'Nguồn: giờ|Mâu thuẫn qua tin tự nhập|Đồng hồ demo:|Hủy/rời form' --reporter=list --output=test-results-production
Remove-Item Env:DEMO_URL
```

HTML của lượt full nằm ở `playwright-report/index.html` (thư mục sinh tự động, không commit). Ảnh kiểm chứng mới được giữ riêng; ảnh của báo cáo lịch sử không bị thay bằng ảnh mới.

Các bộ kiểm thử có thể chạy lại:

| Phạm vi | File |
| --- | --- |
| Thời gian, trích hạn rõ/mơ hồ/2 ngày/ngày sai, ID, lưu trùng, ghép hạn, lịch nhắc, migration | `tests/domain.spec.ts` |
| 7 task qua giao diện, reload, lỗi AI, âm bị chặn, tin dài, múi giờ khác, API chậm | `tests/mvp-workflows.spec.ts` |
| Hồi quy màn hình, banner, rung, điều khiển mô phỏng, tóm tắt và phân trang | Các spec có sẵn trong `tests/` đã cập nhật kỳ vọng theo yêu cầu mới |
| AI HTTP/SDK/schema, API validation, hợp đồng hạn trống và thời điểm nhận | `server/tests/*.test.ts` |

Test root chạy Edge headless với desktop 1440×1000 và mobile 390×844. Ca logic không dùng browser được chạy ở cả hai project theo cấu hình có sẵn; số lượt chạy bao gồm phần lặp đó. Ca AI dùng Playwright route mock và backend mock SDK/HTTP, không gọi provider thật. Web Audio được mock để đếm tiếng và chủ động gây lỗi, rung giả lập ở các test tương ứng.

Đã xem ảnh nguồn và hộp thoại đối chiếu, phát hiện/sửa CSS cũ ẩn metadata nguồn; bổ sung assertion `toBeVisible` cho quyền/lần nhận cuối. Đây là rà soát ảnh bằng mắt, không phải một vòng thao tác thủ công đầy đủ trên điện thoại thật.

Ảnh mới tại `artifacts/screenshots/*-mvp-*.png`: nguồn trước/sau tắt + reload/sau nhận mới, nguyên văn dài, đối chiếu hạn. Các ảnh này dùng đồng hồ test cố định tháng 01/2030 để không phụ thuộc ngày chạy.

## Trạng thái 7 task và phần còn thiếu

| Task | Trạng thái triển khai | Bằng chứng | Chưa kiểm chứng/giới hạn |
| --- | --- | --- | --- |
| 1 | Đã triển khai | Domain nguồn/ID + UI nguồn, hiển thị thật, reload; ảnh nguồn | Không có kết nối tài khoản thật, đúng phạm vi |
| 2 | Đã triển khai | UI đếm tiếng, chặn âm/rung, nguồn tắt, mở/reload; hồi quy rung | Chưa nghe loa hoặc thử motor rung trên thiết bị thật; autoplay phụ thuộc trình duyệt |
| 3 | Đã triển khai | UI tin dài 25 tin, kết hợp lọc, trang đầu, nguyên văn, cờ đọc/reload + spec phân trang | Mobile là viewport giả lập Edge, chưa phải thiết bị thật |
| 4 | Đã triển khai | Bộ ca deadline + 4 nhánh AI lỗi/thiếu/ngày sai/mơ hồ + schema server | Chưa gọi AI provider thật; parser cố ý để trống biểu đạt chưa hỗ trợ |
| 5 | Đã triển khai | Guard model, submit hai lần cùng lượt, hủy/rời trang, sửa/validation/detail/reload | LocalStorage chỉ một trình duyệt; chưa đồng bộ nhiều tab/thiết bị |
| 6 | Đã triển khai | Model ghép/ID/tin lặp/cùng epoch; UI đóng/giữ/nhận/thiếu giờ và reload | Không fuzzy match; tin thiếu định danh cần chọn liên kết rõ |
| 7 | Đã triển khai | Lịch 2 lượt, stop/expire, đổi hạn sau lượt đầu, log/reload, bản nháp cũ; UI đồng hồ | Chỉ trong tab mở; không có scheduler nền khi đóng browser |

Các task được đánh giá theo phạm vi MVP và test cụ thể, không có xác nhận kiểm thử thiết bị thật hoặc độ chính xác của provider AI thật.

## Chạy và demo

```powershell
# Từ gốc repository
npm.cmd ci
npm.cmd run dev
```

Mở URL Vite, chọn **Để sau** hoặc thiết lập nguồn rồi **Tiếp tục**. Cách demo từng task nằm trong bảng ở đầu [README](../README.md). `/?interview=1` hiển thị đồng hồ đã lưu và nút tua lượt nhắc; **Đặt lại demo** xóa lượt demo của trình duyệt hiện tại. Ngày giờ người dùng nhập luôn được hiểu là Việt Nam.

Để chạy toàn bộ kiểm thử AI mock, đặt `VITE_API_BASE_URL=http://127.0.0.1:3000` rồi chạy Vite trên cổng 4173, sau đó `npm.cmd test` từ terminal khác. Không cần key/backend cho mock. Cài dependency backend (`npm.cmd ci` trong `server/`) trước `npm.cmd run typecheck`; chạy lint/build/typecheck ở gốc và test/build riêng trong server.

Không cấu hình API vẫn chạy được luồng dự phòng. Nếu cần AI thật, điền biến theo `server/.env.example`, chạy backend và cấu hình frontend theo `server/README.md`; không đặt key trong `VITE_*`. Chưa cấu hình key trong lượt bàn giao này.

## Giới hạn MVP

Mô phỏng bốn nguồn/quyền, lưu cục bộ không đồng bộ hay khóa nhiều tab; localStorage hết dung lượng/bị chặn có cảnh báo và không đảm bảo giữ sau reload. Không nhắc nền khi tab đóng; tab bị treo/ẩn có thể được trình duyệt giảm tần suất, tick kế tiếp chỉ phát nếu chưa quá hạn. Không xác nhận tiếng/rung trên thiết bị thật. Biểu đạt hạn chưa đủ căn cứ luôn yêu cầu người dùng xác nhận. AI thật, nhà cung cấp và deploy chưa kiểm chứng trong lần này. Không có thao tác thay đổi sheet hoặc phát thông báo ngoài ứng dụng.
