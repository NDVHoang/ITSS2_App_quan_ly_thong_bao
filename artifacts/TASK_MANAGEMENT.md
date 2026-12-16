# Quản lý nhiệm vụ · T17–T20

Ngày 16/12/2026, cả 8 lượt kiểm tra T17–T20 đều đạt. Nhật ký của hai viewport trùng khớp ở cả 18 mốc kiểm tra với 5 nhiệm vụ mỗi mốc, tổng cộng 180 dòng dữ liệu. Không còn lỗi mở trong phạm vi đã kiểm tra.

Toàn dự án đạt 150/150 lượt Playwright và 16/16 kiểm thử backend. Lint, kiểm tra kiểu và build đều thành công.

Kiểm thử trên Microsoft Edge với desktop 1440 × 1000 và mobile 390 × 844. Mỗi ca mở một phiên độc lập, bắt đầu lúc **09:00 ngày 10/01/2030 ICT**. Các mốc dưới đây cùng ngày, theo giờ Việt Nam. Cách chia T17–T19 dựa trên nhóm yêu cầu nhắc lặp vì bảng tiến độ không tách từng mã.

## Danh sách ban đầu

| ID nhiệm vụ | Tên | Hạn | Mốc theo cấu hình | Trạng thái lúc 09:00 |
| --- | --- | --- | --- | --- |
| `task-past` | Nộp đề cương | 08:30 | 07:30, 08:15 | Quá hạn, bỏ qua cả hai lượt |
| `task-b` | Kiểm thử biểu mẫu | 11:00 | 10:00, 10:45 | Cần làm |
| `task-a` | Thiết kế biểu mẫu | 11:00 | 10:00, 10:45 | Cần làm |
| `task-late` | Viết báo cáo | 14:00 | 12:00 | Cần làm, tắt lặp |
| `task-done` | Đọc tài liệu | 10:15 | 09:15, 10:00 | Đã hoàn thành, bỏ qua cả hai lượt |

Danh sách đầu vào theo thứ tự `late, done, b, past, a`. Bảng trên thể hiện thứ tự sau khi hiển thị. Nhiệm vụ chưa hoàn thành xếp theo hạn tăng dần. Khi cùng hạn, B đứng trước A theo thứ tự lưu. Nhiệm vụ hoàn thành đứng cuối.

## Kết quả trước và sau

[Nhật ký CSV](task-management.csv) ghi từng ID tại từng lần kiểm tra, gồm giờ demo, trạng thái, hạn, phiên hạn, lịch dự kiến, số lượt và giờ phát thực tế. Mốc dự kiến tính theo cấu hình của phiên hiện tại. Số lượt thực tế cộng dồn cả các phiên trước. Một lượt được tính khi ứng dụng ghi nhận vào `reminderDeliveries`. Bài kiểm thử cũng kiểm tra lời nhắc trên màn hình.

| Ca | Trước | Sau | Desktop | Mobile | Vấn đề |
| --- | --- | --- | --- | --- | --- |
| T17 · Mốc nhắc | 09:59:59 chưa phát | A và B mỗi task phát 2 lượt lúc 10:00 và 10:45. Task muộn phát đúng 1 lượt lúc 12:00. Hết lời nhắc lúc 14:00. | Đạt | Đạt | Đã sửa nhãn lượt 2 từ 1 giờ thành 15 phút |
| T18 · Đổi hạn | A và B đều đã phát lượt 1 lúc 10:00 | Đổi B từ 11:00 sang 13:00, tắt lặp A. Sau F5, 10:45 không phát thêm. B phát lúc 12:00 và 12:45, tổng 3 lượt qua 2 phiên. A giữ 1 lượt. | Đạt | Đạt | Không còn lỗi mở |
| T19 · Hoàn thành và hủy | A và B đều đã phát lượt 1 lúc 10:00 | 10:10 hoàn thành B và hủy A. Sau F5 và qua 10:45, mỗi task vẫn chỉ có 1 lượt. Mốc kế tiếp là 12:00 của task muộn. | Đạt | Đạt | Đã sửa việc task hủy vẫn xuất hiện trong **Cần làm** |
| T20 · Sắp xếp và tải lại | 09:59:59 chưa đến mốc 10:00 | Tải lại lúc 10:00:05, A và B mỗi task phát 1 lượt, trễ 5 giây. F5 lần hai không phát trùng, thứ tự giữ nguyên. 10:45 phát lượt 2. Mở lại lúc 14:01 không phát bù task muộn. | Đạt | Đạt | Đã xử lý ngay khi tải trang và thêm nhãn **Quá hạn** |

Trong cả bốn ca, `task-past` và `task-done` đều có 0 lượt thực tế.

## Ảnh kiểm tra

| Nội dung | Desktop | Mobile |
| --- | --- | --- |
| Thứ tự, cặp cùng hạn, quá hạn và hoàn thành | [Danh sách](screenshots/desktop-tasks-order.png) | [Danh sách](screenshots/mobile-tasks-order.png) |
| Hai lời nhắc lúc 10:45 | [Lượt hai](screenshots/desktop-tasks-round-two.png) | [Lượt hai](screenshots/mobile-tasks-round-two.png) |

## Chạy lại

Sau khi cài phụ thuộc, chạy `npm.cmd run dev -- --port 4173` tại thư mục gốc. Trong cửa sổ PowerShell khác, chạy

```powershell
npm.cmd test -- tests/task-management.spec.ts
```

[Bộ kiểm thử](../tests/task-management.spec.ts) tự tạo dữ liệu cho từng phiên trình duyệt. Mở báo cáo Playwright để đọc tệp JSON đính kèm tại mỗi mốc kiểm tra. Ảnh được lưu trong `test-results`.
