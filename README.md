# Nhịp học — bản MVP app mobile chạy qua URL

Ứng dụng React + TypeScript + Vite, giao diện tiếng Việt, dữ liệu giả lập và `localStorage`. Trên máy tính, trang web bọc ứng dụng trong khung điện thoại rộng 430 px. Trên điện thoại, ứng dụng chiếm toàn màn hình trình duyệt. Không cần cài app hoặc đăng nhập.

## Demo bản tích hợp

1. Chọn **Để sau** để dùng dữ liệu mẫu. Mở bảng mô phỏng trong điện thoại, chọn **Gửi tin mâu thuẫn hạn nộp**. Bài Công nghệ Web cần đang chờ xác nhận hoặc chưa hoàn thành và nguồn Zalo phải bật.
2. Chọn **Đối chiếu** ở đầu Trang chủ. So sánh hai nguồn, giữ hạn cũ, chấp nhận hạn mới hoặc nhập hạn tự chọn. Quay lại hoặc nhấn Escape không làm mất đề xuất.
3. Trong **Thông báo**, lọc theo trạng thái đọc hoặc đánh dấu đã đọc cho toàn bộ kết quả lọc, kể cả các trang khác. Mở tin dài trên 200 ký tự để **Tóm tắt nhanh** ngay trên thiết bị. Tóm tắt theo khoảng thời gian vẫn ưu tiên API.
4. Trong **Chờ xác nhận**, chọn mức ưu tiên và giờ nhắc. Hạn như `20h thứ sáu tuần sau` tính theo giờ Việt Nam lúc nhận tin. Ngày thiếu năm chỉ hiện gợi ý, không tự lưu.

### Cách hiểu giờ trong tin nhắn

- `2h ngày mai` chưa rõ buổi. Chọn `02:00` hoặc `14:00` trong biểu mẫu xác nhận hoặc khi nhập hạn tự chọn. Nếu thiếu ngày, hãy nhập cả ngày và giờ. Ứng dụng không tự lưu giờ đoán.
- `2h chiều nay` là 14:00 hôm nay theo giờ Việt Nam. `Sau 2h` và `15 phút nữa` tính từ lúc nhận tin.
- `Lát nữa kiểm tra`, `tí nữa điểm danh` hoặc `lớp chuẩn bị bắt đầu` có thể cần chú ý ngay nhưng không tự sinh giờ hẹn. `Chuẩn bị tài liệu cho tuần sau` không mặc nhiên là tin khẩn.

### Khi gặp sự cố

- **Tin chỉ có ngày:** ứng dụng không dùng giờ do AI suy đoán khi đối chiếu. Chọn **Giữ hạn cũ** hoặc **Nhập hạn tự chọn**. Nếu tin ghi rõ hạn, hãy dùng dạng `Hạn nộp: 20:00 08/01/2030`.
- **Gửi tin chậm:** bấm **Đóng** hoặc Escape để tiếp tục dùng ứng dụng. Tin vẫn được xử lý. Nếu tắt nguồn trước khi có kết quả, ứng dụng bỏ qua tin đó.
- **Không lưu được nhiệm vụ:** bản nháp vẫn nằm trong biểu mẫu. Kiểm tra quyền lưu hoặc dung lượng trình duyệt rồi nhấn lưu lại trước khi rời trang. Nhiệm vụ đã hủy chỉ cho xem, đề xuất đã hủy không còn ở **Chờ xác nhận**.
- **Dữ liệu cũ:** lịch sử đối chiếu được nối lại khi đề xuất của Team A đã chuyển thành nhiệm vụ. Mốc **Từ lần mở trước** dùng cùng đồng hồ với thông báo, kể cả sau khi tua giờ.

Các báo cáo bên dưới là kết quả của bản Team B trước tích hợp.

## Bản hoàn thiện 7 task — 10/12/2026

Xem [báo cáo bàn giao và bằng chứng kiểm thử](artifacts/MVP_HANDOFF.md). Báo cáo cũ trong `artifacts/TEST_REPORT.md` là lịch sử của đợt phát triển trước.

Âm cảnh báo khẩn đã đổi thành một chuỗi 6 nhịp cao–thấp trong khoảng 1,3 giây. Xem [kịch bản kiểm thử âm cảnh báo](artifacts/URGENT_SOUND_TESTS.md) để chạy test tự động và nghiệm thu bằng tai trên thiết bị.

| Task | Chức năng và cách demo |
| --- | --- |
| 1 | Mở **Nguồn tin**: từng nguồn có công tắc, quyền mô phỏng, lần nhận cuối `HH:mm dd/MM` theo Việt Nam. Tắt Teams rồi gửi thử để thấy tin bị chặn. Bật lại chỉ thay đổi lần nhận cuối khi nhận tin mới; cấu hình không nạp lại fixtures. |
| 2 | Bật **Âm báo tin khẩn** trong Nguồn tin, gửi tin khẩn. Mỗi ID nhận mới chỉ thử phát một chuỗi âm cảnh báo. Tin thường, nguồn tắt, ID trùng và mở lại tin không phát. Reload giữ lựa chọn; nếu trình duyệt chặn âm, bật lại công tắc để cấp tương tác. Banner hoạt động độc lập với âm/rung. |
| 3 | Tab **Thông báo**: kết hợp nguồn/mức khẩn/loại, phân trang; mở tin tự đánh dấu đã đọc. Cờ đọc lưu theo ID; bộ lọc chỉ giữ khi màn hình còn mở, reset khi rời trang/reload. Nguyên văn giữ xuống dòng. |
| 4 | **Gửi thông báo tự nhập**: tiêu đề `Bài tập 03`, nội dung `Môn Toán: Giao bài ngày 01/01/2030. Hạn nộp 23:00 03/01/2030.` sẽ tạo đề xuất. Đổi đoạn hạn thành `nộp trước buổi học sau` hoặc bỏ giờ sẽ để trống hạn. API lỗi vẫn tạo đề xuất bằng quy tắc và lưu cảnh báo. Dùng năm/ngày còn ở tương lai khi tự demo. |
| 5 | Mở **Chờ xác nhận** → sửa tên/môn/hạn/mốc nhắc → lưu → xem chi tiết. Hủy hoặc rời form không tạo task. Hạn phải hợp lệ và sau giờ demo; lưu liên tiếp không tạo trùng. |
| 6 | Sau khi lưu task, gửi tin tự nhập, chọn **Liên kết nhiệm vụ (nếu biết)**, nội dung `Hạn nộp mới: 23:00 06/01/2030.`. Mở **Hạn cần đối chiếu** để giữ cũ/nhận mới. Đóng hoặc Escape giữ nguyên hạn và mục chờ. Không liên kết ID thì chỉ ghép môn khớp và mã bài cụ thể khớp duy nhất. Hạn thiếu giờ không thể chấp nhận trực tiếp, cần giữ cũ hoặc tự nhập. |
| 7 | Trong S03, bật **Nhắc lặp** (mặc định tắt), lưu. Mở `/?interview=1` rồi bấm **Tua đến giờ nhắc** hai lần: lượt đầu theo mốc chọn, lượt hai trước hạn 15 phút. Log được lưu theo task/phiên hạn/lượt; đổi hạn tạo phiên mới. Tắt lặp, hoàn thành, hủy hoặc quá hạn sẽ ngừng các lượt còn lại. |

### Lịch sử quyết định

Sau khi giữ hoặc đổi hạn ở task 6, mở **Chi tiết nhiệm vụ → Lịch sử quyết định → Xem hai tin đối chiếu**. Mỗi mục hiển thị lựa chọn, giờ xác nhận ICT, hạn trước đối chiếu, hạn đề xuất và hạn sau xác nhận. Quyết định gần nhất ở trên cùng. Nếu mất tin nguồn, ứng dụng vẫn hiển thị ID, hạn và trích đoạn đã lưu.

Xem [bằng chứng T15–T16 và cách chạy lại](artifacts/DECISION_HISTORY.md).

### Quản lý nhiệm vụ

Mở **Nhiệm vụ đã lưu** để xem hạn gần nhất và nhãn **Quá hạn**. Việc đã hủy vẫn xem được trong **Tất cả**. Khi tải lại, ứng dụng kiểm tra ngay các lượt đến giờ và bỏ qua lượt đã phát hoặc nhiệm vụ đã hết hạn.

Xem [kết quả T17–T20](artifacts/TASK_MANAGEMENT.md) và [nhật ký theo ID nhiệm vụ](artifacts/task-management.csv).

### Kiểm thử API và các luồng chính

[Báo cáo T21–T22](artifacts/API_WORKFLOWS.md) so sánh bản đến hết 14/12/2026 với bản đã bổ sung hồi quy cho quyết định đổi hạn. [Nhật ký từng ca](artifacts/t21-t22-results.csv) phân biệt lần chạy đầu, lần kiểm tra lặp và kết quả chốt.

### Chạy kiểm tra từ PowerShell

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

`typecheck` kiểm tra cả frontend và backend; chạy `npm.cmd ci` trong `server/` trước lần kiểm tra đầu. Để kiểm thử mọi nhánh AI bằng mock mà không cần key, chạy frontend ở terminal thứ nhất:

```powershell
$env:VITE_API_BASE_URL = 'http://127.0.0.1:3000'
npm.cmd run dev -- --port 4173
```

Ở terminal thứ hai chạy `npm.cmd test`. Playwright chặn request AI bằng route mock trong các ca cần phản hồi AI, không cần backend đang chạy. Những request không được mock sẽ dùng đường dự phòng khi không có backend. Có thể cài Edge nếu máy chưa có bằng `npx.cmd playwright install msedge`. Backend có bộ test riêng: chạy `npm.cmd test` và `npm.cmd run build` từ thư mục `server/`.

## Chạy trong workspace

Yêu cầu Node.js 20.19 trở lên và npm. Trong PowerShell có thể dùng `npm.cmd` thay cho `npm` nếu máy chặn script `npm.ps1`.

```sh
npm ci
npm run dev
```

Mở URL Vite in ra, mặc định `http://localhost:5173/`. Để dùng AI thật, chạy `npm run dev` trong `server/` ở terminal khác và cho phép origin `http://localhost:5173` trong cấu hình backend. Vite dev mặc định gọi `http://localhost:3000` khi chưa đặt `VITE_API_BASE_URL`. Đặt biến này thành chuỗi rỗng nếu chỉ muốn xử lý cục bộ.

Build và xem bản tĩnh:

```sh
npm run build
npm run preview -- --port 4173
```

## Link và chế độ phỏng vấn

- Người tham gia: mở URL gốc của bản triển khai.
- Người phỏng vấn: thêm `?interview=1` trước phần `#` của URL, ví dụ `http://localhost:4173/?interview=1`.
- Bảng điều khiển phỏng vấn nằm dưới nội dung của app: **Tua đến giờ nhắc** và **Đặt lại demo**. Bảng này không có ở link mặc định.
- Tua thời gian đến lượt nhắc gần nhất của nhiệm vụ chưa hoàn thành. Đồng hồ mô phỏng cũng được lưu khi tải lại trang.
- Đặt lại demo yêu cầu xác nhận trước khi xóa dữ liệu của lượt trải nghiệm trên trình duyệt hiện tại và trở lại S01. Không ảnh hưởng trình duyệt của người khác.

## Màn hình và điều hướng

| Màn hình | Đường dẫn hash | Hành vi |
| --- | --- | --- |
| S01 | `#/s01` | Chọn Teams, Gmail, Zalo, eHust; nguồn và âm báo tự lưu; cấp quyền mô phỏng hoặc tiếp tục để cấp giả lập cho nguồn chọn; để sau dùng cả bốn nguồn. |
| S02 | `#/s02` | Thống kê, đề xuất chờ xác nhận, nhiệm vụ đã lưu và 3 thông báo mới nhất. |
| Thông báo | `#/notifications` | Danh sách thông báo, phân trang 10 tin, sắp xếp mới/cũ, lọc nguồn/loại/mức khẩn/trạng thái đọc, tóm tắt và xem nội dung. |
| S03 | `#/s03/new/:id` hoặc `#/s03/edit/:id` | Cùng một biểu mẫu xác nhận/chỉnh sửa. Báo lỗi cạnh trường, giữ dữ liệu đang nhập, lưu hoặc hủy về đúng nơi mở. |
| S04 | `#/s04/:id` | Xem chi tiết, chỉnh sửa, đổi trạng thái hoàn thành tại chỗ và về danh sách. |

Thanh điều hướng dưới gồm Trang chủ, Thông báo và Nguồn tin. Bấm tin ở Trang chủ mở nội dung tại tab Thông báo; lời nhắc và nhiệm vụ ở S02.

## Dữ liệu và quy tắc mô phỏng

- Sau 15 giây ở S02, hệ thống nhận một tin Teams đổi phòng Công nghệ Web từ **D3-301** sang **D5-402**, giờ học giữ nguyên. Các từ khóa `đổi phòng`, `đổi giờ`, `hủy buổi học` xác định tin khẩn.
- Tin từ nguồn bị tắt không được nhận mới. Thông báo và nhiệm vụ đã nhận trước đó vẫn được giữ.
- Có một bài tập Công nghệ Web với hạn rõ ràng và một bài Tiếng Nhật với hạn “nộp trước buổi học sau”; bài thứ hai để trống hạn cho người dùng bổ sung.
- Mỗi thông báo sinh tối đa một đề xuất. Lưu hoặc bỏ đề xuất sẽ ghi nhận nó đã được xử lý, tránh sinh lại khi mở thiết lập hoặc tải lại.
- Mặc định nhắc trước 1 giờ, có thể chọn 30 phút, 1, 2, 8 hoặc 24 giờ. Giờ nhắc bằng hạn nộp trừ mốc đã chọn. Nhắc lặp mặc định tắt; khi bật có tối đa hai lượt mỗi phiên hạn, lượt hai ở hạn trừ 15 phút nếu muộn hơn lượt đầu. Sửa hạn tạo phiên mới; sửa mốc nhắc giữ dấu các lượt đã phát.
- Các ngày giờ dùng giờ Việt Nam, UTC+7, không phụ thuộc múi giờ của máy phỏng vấn.
- Hạn nộp phải hợp lệ và sau thời gian hiện tại của demo. Nếu giờ nhắc đã qua nhưng hạn nộp còn ở tương lai, lời nhắc xuất hiện sau khi lưu.
- Nhiệm vụ chưa hoàn thành được xếp theo hạn gần nhất; nhiệm vụ hoàn thành nằm sau và không được phát lời nhắc.
- Không kết nối tài khoản, không xin quyền hệ điều hành, không gửi thông báo thật. Lời nhắc chạy trong trang đang mở; mở lại trang sẽ kiểm tra các lượt đã đến giờ. Không có push notification khi trình duyệt đóng.
- Font được đóng gói trong bản build, không tải Google Fonts lúc sử dụng.
- Dữ liệu mỗi trình duyệt độc lập; không đồng bộ giữa thiết bị. Các thay đổi đã lưu giữ được sau khi tải lại; bản nháp chưa lưu được bỏ khi hủy.

## Kiểm thử

Chạy máy chủ preview ở cổng 4173 trong một terminal, rồi ở terminal khác:

```sh
npm test
```

Playwright sử dụng Microsoft Edge headless, mỗi bài kiểm thử mở một browser context mới không chia sẻ cookie hoặc `localStorage`. Hai cấu hình: máy tính 1440×1000 và điện thoại 390×844. Có kiểm tra chiều rộng app, tràn ngang, điều hướng, nhập liệu, lọc nguồn, lưu/tải lại, lời nhắc bằng đồng hồ và bằng thao tác tua.

Kiểm tra bản đã triển khai trong PowerShell:

```powershell
$env:DEMO_URL = 'https://URL-CUA-BAN'
npm.cmd test
Remove-Item Env:DEMO_URL
```

Ảnh giao diện được lưu tại `artifacts/screenshots/`. Báo cáo HTML mới nhất ở `playwright-report/index.html`. Các báo cáo trong `artifacts/` ghi nhận những lần chạy trước tích hợp.

## Đưa lên hosting tĩnh

`npm run build` tạo thư mục `dist/`, chứa HTML, CSS, JavaScript và font. Upload **nội dung bên trong `dist/`** tới hosting tĩnh bất kỳ. API AI là tùy chọn, không cần database; các tuyến dùng hash nên không cần cấu hình rewrite. Bản ZIP bàn giao cũng chứa nội dung này ở gốc, có thể giải nén rồi upload trực tiếp.

Với hosting có pipeline: build command là `npm ci && npm run build`, output directory là `dist`. Các lệnh này là cho cấu hình hosting; trong PowerShell, chạy từng lệnh riêng. Không dùng cách mở `index.html` trực tiếp qua `file://`; hãy mở URL HTTP/HTTPS.

## Hai câu giao nhiệm vụ cho người tham gia

1. “Bạn sắp đến lớp Công nghệ Web. Hãy cho biết bạn sẽ đến phòng nào.”
2. “Bạn vừa nhận yêu cầu nộp một bài tập. Hãy lưu lại việc cần làm và chọn thời điểm bạn muốn được nhắc.”

## Mã nguồn chính

- `src/main.tsx`: bốn màn hình, điều hướng, thao tác và vỏ app mobile.
- `src/model.ts`: dữ liệu mẫu, lọc nguồn, phân loại khẩn, đối chiếu hạn và bộ nhắc.
- `src/storage.ts`: kiểm tra, khôi phục và lưu dữ liệu trình duyệt.
- `src/extraction.ts`, `src/dates.ts`, `src/deadlineDiff.ts`: trích hạn tiếng Việt, xử lý thời gian và so sánh hạn.
- `src/summarizer.ts`: tóm tắt trên thiết bị khi xem tin dài hoặc khi API không khả dụng.
- `src/style.css`: giao diện các màn hình của app.
- `src/app-frame.css`: khung điện thoại, phần web bọc ngoài và chế độ toàn màn hình trên điện thoại.
- `tests/demo.spec.ts`: kiểm thử chức năng, điều hướng và dữ liệu.

Tài liệu giải pháp 3 trang đính kèm là cơ sở cho hai nhóm chức năng; sơ đồ đính kèm là cơ sở cho điều hướng. Quyền đọc thông báo Android được thay bằng mô phỏng trên web theo yêu cầu MVP.

## Backend AI và điều khiển demo

Xem [server/README.md](server/README.md) để chạy API Hono hoặc deploy Render. Bản production chỉ gọi backend khi đặt `VITE_API_BASE_URL` trước khi build. Không đặt API key trong biến `VITE_*`. Khi API bị tắt hoặc gặp lỗi: phân loại dùng regex và tóm tắt nhanh liệt kê đủ tiêu đề.

Hai bảng mô phỏng dùng chung biểu mẫu **Gửi thông báo tự nhập**. Chỉ chọn nguồn đang bật. Lịch mới vào **Chờ xác nhận** (mặc định đóng), người dùng kiểm tra rồi lưu. Thay đổi hạn đã ghép tạo mục đối chiếu, chỉ cập nhật khi chấp nhận; đổi phòng/hủy có ID vẫn cập nhật và giữ lịch sử. Banner mô phỏng thông báo điện thoại nổi ở đầu màn hình trong khoảng 5 giây, không đẩy nội dung xuống. Tin thường và tin khẩn dùng chung kiểu hiển thị. Chạm banner để mở tin, hoặc nhấn **Đóng thông báo** để đưa tin vào danh sách mà không đánh dấu đã đọc. Nhãn khẩn chỉ hiện trong ứng dụng. Nút **Tóm tắt** hỗ trợ hôm nay, từ lần mở trước và 7 ngày qua.

Dữ liệu dùng key localStorage v2; dữ liệu v1 không migrate. Backend không lưu hay log nội dung thông báo. Chưa kết nối tài khoản nguồn thật hoặc push notification khi đóng trình duyệt.

Trang chủ chỉ hiện 3 tin mới nhất, có nút **Xem tất cả**. Trang Thông báo phân trang 10 tin sau khi lọc/sắp xếp; đổi bộ lọc về trang 1. Tóm tắt xử lý toàn bộ tin trong mốc đã chọn, không giới hạn ở trang đang xem. Phân loại phải dùng dự phòng sẽ có cảnh báo lưu cùng thông báo. Nút mô phỏng nổi dùng absolute, không giữ một hàng riêng trên footer.


## Chế độ Demo Realtime giữa 2 thiết bị (Supabase Postgres Changes)

Phục vụ thuyết trình cuối kỳ ITSS2 với 2 thiết bị thật (điện thoại Sender + laptop Receiver) trên 2 mạng khác nhau, không ảnh hưởng người dùng mở URL mặc định.

### Biến môi trường frontend

Thêm vào `.env` (local) hoặc Environment Variables trên Vercel (không dùng `service_role` hay secret key trong biến `VITE_*`):

```sh
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

### Database Migration & Rollback (DB dùng chung)

- Migration chỉ tạo các đối tượng mới có prefix `nhiphoc_` (`public.nhiphoc_rooms`, `public.nhiphoc_messages`, 4 hàm RPC `nhiphoc_*` và thêm 2 bảng này vào publication `supabase_realtime`): [supabase/migrations/20261223213000_nhiphoc_realtime.sql](supabase/migrations/20261223213000_nhiphoc_realtime.sql).
- Script rollback riêng chỉ xóa các đối tượng `nhiphoc_*`: [supabase/rollback/nhiphoc_realtime_rollback.sql](supabase/rollback/nhiphoc_realtime_rollback.sql).

### Đường dẫn & Ghép nối

- **Receiver (máy trình chiếu):** mở `/?realtime=1#/s01` → tạo phòng demo → bật nguồn & **Âm báo tin khẩn** → hoàn tất thiết lập vào S02. Chế độ này bắt đầu phiên sạch (không nạp 4 tin mẫu ban đầu, tắt tin đổi phòng tự động sau 15 giây, dùng key `localStorage` tách biệt) và vẫn giữ bảng mô phỏng cục bộ làm phương án B.
- **Sender (điện thoại điều khiển):** mở `/#/sender` (hoặc mở link ghép nối do Receiver tạo) → nhập mã phòng → gửi yêu cầu → chờ Receiver bấm **Duyệt Sender** → bấm 5 nút mẫu kịch bản hoặc gửi tin tự nhập.
