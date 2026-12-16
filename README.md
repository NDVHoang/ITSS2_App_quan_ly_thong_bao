# Nhịp học — bản MVP app mobile chạy qua URL

Ứng dụng React + TypeScript + Vite, giao diện tiếng Việt, dữ liệu giả lập và `localStorage`. Trên máy tính, trang web bọc ứng dụng trong khung điện thoại rộng 430 px. Trên điện thoại, ứng dụng chiếm toàn màn hình trình duyệt. Không cần cài app hoặc đăng nhập.

## Chạy trong workspace

Yêu cầu Node.js 20.19 trở lên và npm. Trong PowerShell có thể dùng `npm.cmd` thay cho `npm` nếu máy chặn script `npm.ps1`.

```sh
npm ci
npm run dev
```

Mở URL Vite in ra, mặc định `http://localhost:5173/`.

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
- Đặt lại demo xóa dữ liệu của lượt trải nghiệm trên trình duyệt hiện tại và trở lại S01. Không ảnh hưởng trình duyệt của người khác.

## Màn hình và điều hướng

| Màn hình | Đường dẫn hash | Hành vi |
| --- | --- | --- |
| S01 | `#/s01` | Chọn Teams, Gmail, Zalo, eHust; cấp quyền giả lập rồi tiếp tục; để sau dùng cả bốn nguồn; quay lại bỏ cấu hình chưa lưu. |
| S02 | `#/s02` | Thống kê, đề xuất chờ xác nhận, nhiệm vụ đã lưu và 3 thông báo mới nhất. |
| Thông báo | `#/notifications` | Danh sách thông báo, phân trang 10 tin, sắp xếp mới/cũ, lọc nguồn/loại/mức khẩn, tóm tắt và xem nội dung. |
| S03 | `#/s03/new/:id` hoặc `#/s03/edit/:id` | Cùng một biểu mẫu xác nhận/chỉnh sửa. Báo lỗi cạnh trường, giữ dữ liệu đang nhập, lưu hoặc hủy về đúng nơi mở. |
| S04 | `#/s04/:id` | Xem chi tiết, chỉnh sửa, đổi trạng thái hoàn thành tại chỗ và về danh sách. |

Thanh điều hướng dưới gồm Trang chủ, Thông báo và Nguồn tin. Bấm tin ở Trang chủ mở nội dung tại tab Thông báo; lời nhắc và nhiệm vụ ở S02.

## Dữ liệu và quy tắc mô phỏng

- Sau 15 giây ở S02, hệ thống nhận một tin Teams đổi phòng Công nghệ Web từ **D3-301** sang **D5-402**, giờ học giữ nguyên. Các từ khóa `đổi phòng`, `đổi giờ`, `hủy buổi học` xác định tin khẩn.
- Tin từ nguồn bị tắt không được nhận mới. Thông báo và nhiệm vụ đã nhận trước đó vẫn được giữ.
- Có một bài tập Công nghệ Web với hạn rõ ràng và một bài Tiếng Nhật với hạn “nộp trước buổi học sau”; bài thứ hai để trống hạn cho người dùng bổ sung.
- Mỗi thông báo sinh tối đa một đề xuất. Lưu hoặc bỏ đề xuất sẽ ghi nhận nó đã được xử lý, tránh sinh lại khi mở thiết lập hoặc tải lại.
- Mặc định nhắc trước 1 giờ, có thể chọn 1, 2, 8 hoặc 24 giờ. Giờ nhắc bằng hạn nộp trừ mốc đã chọn. Khi sửa hạn/mốc, lượt nhắc được cập nhật.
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

Ảnh giao diện được lưu tại `artifacts/screenshots/`. Báo cáo HTML mới nhất ở `playwright-report/index.html`. Kết quả bàn giao được ghi trong `artifacts/TEST_REPORT.md`.

## Đưa lên hosting tĩnh

`npm run build` tạo thư mục `dist/`, chứa HTML, CSS, JavaScript và font. Upload **nội dung bên trong `dist/`** tới hosting tĩnh bất kỳ. API AI là tùy chọn, không cần database; các tuyến dùng hash nên không cần cấu hình rewrite. Bản ZIP bàn giao cũng chứa nội dung này ở gốc, có thể giải nén rồi upload trực tiếp.

Với hosting có pipeline: build command là `npm ci && npm run build`, output directory là `dist`. Các lệnh này là cho cấu hình hosting; trong PowerShell, chạy từng lệnh riêng. Không dùng cách mở `index.html` trực tiếp qua `file://`; hãy mở URL HTTP/HTTPS.

## Chạy nhanh 5 kịch bản demo Team A

1. Chọn **Để sau**, chờ tin Teams đổi phòng trong Trang chủ và mở tin để xem phòng mới.
2. Mở **Chờ xác nhận**: lưu bài Công nghệ Web với hạn có sẵn; mở bài Tiếng Nhật để kiểm tra hạn trống. Dùng **Gửi tin mâu thuẫn deadline** để đối chiếu hạn Web từ Teams và Zalo.
3. Mở tin Bài tập 03 trong tab **Thông báo**, chọn **Tóm tắt nhanh**, rồi dùng **Đặt lại demo** trước lượt tiếp theo.

## Hai câu giao nhiệm vụ cho người tham gia

1. “Bạn sắp đến lớp Công nghệ Web. Hãy cho biết bạn sẽ đến phòng nào.”
2. “Bạn vừa nhận yêu cầu nộp một bài tập. Hãy lưu lại việc cần làm và chọn thời điểm bạn muốn được nhắc.”

## Mã nguồn chính

- `src/main.tsx`: bốn màn hình, điều hướng, thao tác và vỏ app mobile.
- `src/model.ts`: dữ liệu mẫu, lọc nguồn, phân loại khẩn, lưu trữ và bộ nhắc.
- `src/style.css`: giao diện các màn hình của app.
- `src/app-frame.css`: khung điện thoại, phần web bọc ngoài và chế độ toàn màn hình trên điện thoại.
- `tests/demo.spec.ts`: kiểm thử chức năng, điều hướng và dữ liệu.

Tài liệu giải pháp 3 trang đính kèm là cơ sở cho hai nhóm chức năng; sơ đồ đính kèm là cơ sở cho điều hướng. Quyền đọc thông báo Android được thay bằng mô phỏng trên web theo yêu cầu MVP.

## Backend AI và điều khiển demo

Bản Team A phân loại và tóm tắt ngay trên trình duyệt, không gọi API. API Hono vẫn có thể chạy độc lập; xem [server/README.md](server/README.md). Không đặt API key trong biến `VITE_*`.

Hai bảng mô phỏng dùng chung biểu mẫu **Gửi thông báo tự nhập**. Chỉ chọn nguồn đang bật. Bài tập mới vào **Chờ xác nhận** (mặc định đóng), người dùng kiểm tra rồi lưu. Nếu hai nguồn báo hạn khác nhau quá một giờ cho cùng bài, người dùng chọn hạn trước khi cập nhật; quyết định được lưu trong lịch sử. Banner nền tối hiện khoảng 5 giây trước khi tin vào dòng thời gian. Nút **Tóm tắt** hỗ trợ hôm nay, từ lần mở trước và 7 ngày qua.

Dữ liệu dùng key localStorage v2; dữ liệu v1 không migrate. Backend không lưu hay log nội dung thông báo. Chưa kết nối tài khoản nguồn thật hoặc push notification khi đóng trình duyệt.

Trang chủ chỉ hiện 3 tin mới nhất, có nút **Xem tất cả**. Trang Thông báo phân trang 10 tin sau khi lọc/sắp xếp; đổi bộ lọc về trang 1. Tóm tắt xử lý toàn bộ tin trong mốc đã chọn, không giới hạn ở trang đang xem. Nút mô phỏng nổi dùng absolute, không giữ một hàng riêng trên footer.
