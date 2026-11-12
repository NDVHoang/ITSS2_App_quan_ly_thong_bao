# Kết quả kiểm thử MVP Nhịp học

Ngày: 12/11/2026. Stack: React 19, TypeScript, Vite 6. Trình duyệt: Microsoft Edge, chạy Playwright headless bằng các context riêng tư mới.

Bản giao diện cuối là app mobile bọc trong web: khung điện thoại 430 px trên desktop; toàn màn hình ở mobile. Cuộn diễn ra trong app; thanh đầu và điều hướng dưới giữ nguyên vị trí.

## Kiểm tra build

`npm run build` chạy kiểm tra TypeScript và tạo thành công thư mục `dist/`. Font được đóng gói cục bộ. Không có dịch vụ API, database hoặc quyền thông báo thật.

## Bộ kiểm thử tự động

16 kiểm thử: 8 nhóm chạy trên desktop 1440×1000 và mobile 390×844.

| Nhóm | Kiểm tra | Desktop | Mobile |
| --- | --- | --- | --- |
| T1 | Tin Teams tự tới sau 4 giây ở S02; mở phòng cũ/mới D3-301 → D5-402; nguồn, thời gian; đánh dấu đọc; tải lại giữ trạng thái; lọc tin khẩn/tin thường | Đạt | Đạt |
| Nguồn | Tắt Teams chặn tin mới; mở lại S01 phản ánh cấu hình đã lưu; quay lại bỏ thay đổi; bật lại Teams nhận được tin | Đạt | Đạt |
| T2 | Đề xuất điền sẵn; đổi hạn và mốc nhắc; lưu mới về S02; mở S04; hủy giữ dữ liệu cũ; chỉnh sửa lưu về S04; reload; tua nhắc; hoàn thành và đồng bộ S02 | Đạt | Đạt |
| Dữ liệu nhập | Hạn mơ hồ để trống; thiếu tên/hạn báo lỗi tại chỗ; giữ yêu cầu đã nhập; từ chối hạn quá khứ; hủy/quay lại giữ đề xuất; bỏ đề xuất không sinh lại | Đạt | Đạt |
| Danh sách/reset | Bổ sung hạn cho tin mơ hồ; hai nhiệm vụ sắp theo hạn gần nhất; hoàn thành nhanh ở S02; reload; đặt lại sạch dữ liệu và chạy lại cảnh báo | Đạt | Đạt |
| Thiết lập | Để sau dùng nguồn mặc định; tiếp tục yêu cầu quyền mô phỏng; tắt toàn bộ nguồn không nhận tin; mặc định không có điều khiển phỏng vấn | Đạt | Đạt |
| Quy tắc dữ liệu | Nhận từ khóa đổi phòng/đổi giờ/hủy; mỗi tin một đề xuất; thời điểm trước và đúng giờ nhắc; không nhắc lặp; không nhắc việc hoàn thành | Đạt | Đạt |
| Vỏ app/thời gian | Desktop vẫn là app 430 px; mobile toàn chiều rộng; đồng hồ chạy tới giờ nhắc tự phát cảnh báo; hoàn thành loại khỏi nhắc; không tràn ngang app hoặc trang | Đạt | Đạt |

## Kiểm tra thị giác

Ảnh chụp S01, S02, S03 và S04 ở cả hai kích thước nằm trong `artifacts/screenshots/`. Đã kiểm tra bố cục app, khung desktop, nội dung phòng mới, biểu mẫu, nút hành động và trạng thái nhiệm vụ. Các nội dung dài cuộn trong app.

## Giới hạn

- Mobile được kiểm tra bằng viewport và thao tác chạm mô phỏng của Edge, không phải thiết bị Android/iOS vật lý.
- Quyền đọc, phân loại dữ liệu mẫu và lời nhắc là mô phỏng trong trình duyệt. Không phát push khi đóng trang.
- Dữ liệu giữa các thiết bị độc lập. Không có đăng nhập hoặc đồng bộ máy chủ.
- Kết quả xác minh URL đã xuất bản được bàn giao riêng sau khi triển khai.
