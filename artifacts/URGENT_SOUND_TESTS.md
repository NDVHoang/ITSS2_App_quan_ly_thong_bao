# Kịch bản kiểm thử âm cảnh báo khẩn — 10/12/2026

## Thay đổi

`src/sound.ts`: thay tiếng sine 880 Hz dài 0,23 giây bằng một chuỗi triangle khoảng 1,3 giây, gồm hai cụm ba nhịp. Cao độ lần lượt 880 → 1320 → 880 / 1320 → 880 → 1560 Hz. Các nhịp bắt đầu ở 0 / 0,20 / 0,40 / 0,72 / 0,92 / 1,12 giây, mỗi nhịp dài 0,16 giây. Biên độ đỉnh tăng từ 0,12 lên 0,28; attack/release ngắn giúp tránh tiếng click. Lập lịch bằng đồng hồ Web Audio, không dùng chuỗi `setTimeout`.

Toàn bộ sáu nhịp là **một lần cảnh báo**, dùng một oscillator cho một ID thông báo mới. Quy tắc nhận tin/chống phát lại, công tắc mặc định tắt và banner/rung giữ nguyên.

## Chuẩn bị kiểm thử bằng tai

1. Chạy `npm.cmd run dev`, mở URL Vite trên desktop hoặc điện thoại. Nếu trang đang mở từ trước, reload để dùng code mới.
2. Bấm **Để sau** hoặc **Tiếp tục**, bảo đảm Teams đang bật. Hạn chế để S02 chờ quá 15 giây giữa các bước: demo tự nhận thêm một tin khẩn đổi phòng; tin này có thể phát một chuỗi riêng nếu âm đang bật.
3. Bật âm lượng thiết bị, bảo đảm tab không bị mute, rồi vào **Nguồn tin → Âm báo tin khẩn**. Việc bật phải là thao tác bấm trực tiếp để trình duyệt cho phát âm thanh.
4. Dùng nút **Gửi thông báo khẩn cấp** ở bảng mô phỏng, hoặc mở nút nổi **Mô phỏng** trên điện thoại. Mỗi lần bấm tạo một ID mới.

## Các ca kiểm tra

| Mã | Thao tác | Kết quả mong đợi | Cách xác minh |
| --- | --- | --- | --- |
| SND-01 | Bật âm, gửi một tin khẩn | Một chuỗi 6 nhịp cao–thấp, hai cụm rõ, kết thúc khoảng 1,3 giây; banner khẩn hiện | Tự động render Web Audio + nghe trên thiết bị |
| SND-02 | Gửi tin khẩn khi công tắc âm tắt | Banner hiện, không phát âm | Test tích hợp tự động + nghe |
| SND-03 | Bật âm rồi gửi **Gửi thông báo** (tin thường) | Không phát âm cảnh báo | Test tích hợp tự động |
| SND-04 | Mở lại nguyên văn tin khẩn đã nhận, đóng rồi mở lại | Không có chuỗi mới cho ID đó | Test tích hợp tự động |
| SND-05 | Reload sau khi nhận tin khẩn | Lựa chọn âm vẫn bật, tin cũ không phát lại; trình duyệt có thể cần tắt/bật lại trước khi nhận tin mới | Test tích hợp tự động + thiết bị thật |
| SND-06 | Tắt Teams, bấm gửi tin khẩn mô phỏng từ Teams | Tin bị chặn, không phát âm | Test tích hợp tự động |
| SND-07 | Mô phỏng trình duyệt chặn Web Audio và không có rung | Cảnh báo âm bị chặn hiện; banner khẩn vẫn hoạt động; trang không lỗi | Test tích hợp tự động |
| SND-08 | Nhận tin khẩn A, chờ kết thúc rồi nhận tin khẩn B | Mỗi ID có đúng một chuỗi; oscillator/gain được ngắt kết nối sau khi kết thúc | Test tài nguyên tự động + nghe |
| SND-09 | Nghe ở mức âm lượng thiết bị không đổi, so với âm cũ | Nhịp nhanh và đổi cao độ dễ nhận biết hơn; không có tiếng click hoặc âm kéo dài sau chuỗi | Cần đánh giá bằng tai trên loa/tai nghe thật |

SND-09 là đánh giá cảm nhận: dữ liệu âm thanh render không thay thế việc nghe trên thiết bị thực tế, cũng không chứng minh mọi người dùng đều chú ý hơn. Không tự điều chỉnh âm lượng hệ thống hoặc vượt chế độ mute của trình duyệt.

## Kiểm thử tự động đã chạy

- `tests/urgent-sound.spec.ts`: render bằng `OfflineAudioContext` thật của Edge, đo năng lượng/cao độ của từng nhịp, khoảng lặng, biên độ đỉnh và kết thúc; kiểm tra một oscillator mỗi ID cùng việc dọn tài nguyên.
- `tests/mvp-workflows.spec.ts`: kiểm tra công tắc, tin thường/khẩn, mở lại/reload, nguồn tắt, âm bị chặn và thiếu rung. Mock được cập nhật để hỗ trợ lịch cao độ/envelope mới.

Chạy Vite trên cổng 4173, sau đó ở terminal khác:

```powershell
npm.cmd test -- tests/urgent-sound.spec.ts tests/mvp-workflows.spec.ts --grep 'Âm|Âm thanh' --reporter=list --output=test-results/sound
```

Kết quả lượt chạy này: **8/8 passed** trên hai project desktop/mobile. Trước push đã chạy thêm toàn bộ suite: **134/134 passed** (2,9 phút), không failed/skipped. `npm.cmd run build`, `npm.cmd run lint`, `npm.cmd run typecheck` đều thành công. Chưa thực hiện nghe loa/tai nghe hoặc rung trên thiết bị thật trong lượt này; các ca nghe được ghi riêng để nghiệm thu.
