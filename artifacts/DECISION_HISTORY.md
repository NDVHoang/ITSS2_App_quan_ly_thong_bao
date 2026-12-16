# Lịch sử quyết định tại S04

Phạm vi T15–T16 được kiểm tra theo yêu cầu **Lịch sử quyết định** của nhóm B. Bảng tiến độ dẫn chung hai mã này, không có kịch bản riêng cho từng mã.

Kết quả ngày 16/12/2026 trên nhánh `phase2-team-b` đạt 8/8 lượt kiểm tra mới (4 ca × 2 cấu hình), 142/142 lượt Playwright toàn dự án và 16/16 bài kiểm tra backend. Lint, kiểm tra kiểu và build đều thành công.

## Hai lần đối chiếu trên cùng nhiệm vụ

Playwright tạo nhiệm vụ `task-web-assignment` từ tin Teams `web-assignment`. Đồng hồ được cố định ngày 01/01/2030 và các ID tin mới được đặt cố định trong bài test. Tất cả thời điểm dưới đây dùng giờ ICT (UTC+7).

| Xác nhận | ID tin làm căn cứ | ID tin đề xuất | Hạn trước | Hạn đề xuất | Lựa chọn | Hạn sau |
| --- | --- | --- | --- | --- | --- | --- |
| 10:00 | `web-assignment` | `custom-deadline-1` | 23:59 03/01/2030 | 23:00 06/01/2030 | Đổi | 23:00 06/01/2030 |
| 10:01 | `custom-deadline-1` | `custom-deadline-2` | 23:00 06/01/2030 | 17:00 08/01/2030 | Giữ | 23:00 06/01/2030 |

Sau khi tải lại S04, hạn nộp vẫn là **23:00 06/01/2030**. Hai quyết định hiển thị theo thứ tự mới nhất trước. Tin Gmail đã được chấp nhận ở lượt đầu trở thành căn cứ của lượt sau. Mở từng mục để kiểm tra nội dung hai tin, ID và hạn hai bên.

| Trường hợp | Máy tính 1440 × 1000 | Di động 390 × 844 |
| --- | --- | --- |
| Đổi hạn từ Teams sang Gmail | [Ảnh](screenshots/desktop-decision-accepted.png) | [Ảnh](screenshots/mobile-decision-accepted.png) |
| Giữ hạn Gmail khi nhận đề xuất từ Zalo | [Ảnh](screenshots/desktop-decision-kept.png) | [Ảnh](screenshots/mobile-decision-kept.png) |
| Xóa tin Gmail rồi tải lại | [Ảnh](screenshots/desktop-decision-missing.png) | [Ảnh](screenshots/mobile-decision-missing.png) |
| Dữ liệu v2 cũ thiếu trường `conflicts` | [Ảnh](screenshots/desktop-decision-empty.png) | [Ảnh](screenshots/mobile-decision-empty.png) |

## Kiểm tra dữ liệu

- Khi xóa `custom-deadline-1` khỏi danh sách tin rồi tải lại, cả hai lượt đều báo **Không mở được tin nguồn** ở đúng phía. ID, trích đoạn, thời điểm, hạn và lựa chọn vẫn còn. Tin bên kia vẫn đọc được.
- Dữ liệu v2 cũ thiếu lịch sử hiển thị **Chưa có quyết định nào** và giữ hạn gốc. Mục đã xử lý từ bản cũ nhưng thiếu thời điểm xác nhận cũng được bỏ qua.
- Mỗi lần đối chiếu dùng một bản ghi trong `conflicts`, lưu cùng `tasks` trong khóa `nhip-hoc-mvp-v2`. Chỉ mục đang chờ mới nhận lựa chọn. Thao tác lặp, đóng hộp thoại và các mục tự đóng khi chấp nhận hạn khác đều không sinh thêm quyết định.
- Khi lưu một đề xuất đã đối chiếu, lịch sử đi theo ID nhiệm vụ mới.

## Chạy lại

Sau khi cài phụ thuộc theo [README](../README.md), mở một cửa sổ PowerShell tại thư mục dự án và chạy

```powershell
$env:VITE_API_BASE_URL = 'http://127.0.0.1:3000'
npm.cmd run dev -- --port 4173
```

Trong cửa sổ thứ hai, chạy

```powershell
npm.cmd test -- -g "T15|Lịch sử chỉ ghi|Quyết định trên đề xuất"
```

Các ca trình duyệt trong [mvp-workflows.spec.ts](../tests/mvp-workflows.spec.ts) lưu ảnh vào `test-results`. Các ca kiểm tra dữ liệu nằm trong [domain.spec.ts](../tests/domain.spec.ts). Trình duyệt dùng Microsoft Edge ở hai kích thước màn hình. Tin tự nhập trong bài kiểm tra dùng phân loại dự phòng.
