# Báo cáo Kiểm thử MVP Phase 2 — Team A (100% Frontend-only)

Ngày cập nhật: 15/12/2026. Nhánh `phase2-team-a`. Toàn bộ logic phân loại, trích xuất hạn nộp, phát hiện mâu thuẫn deadline, nhắc lặp tối đa 2 lần, âm báo Web Audio, tóm tắt thông báo dài (`Smart Summary`) và lưu trữ `StorageService` chạy 100% trên trình duyệt, không phụ thuộc thư mục `server/`.

## 1. Bộ Unit Test Frontend (Vitest — `src/__tests__/`)

Cấu hình tại `vitest.config.ts` và script `"test:unit": "vitest run"` trong `package.json`:

- `src/__tests__/deadlineParser.test.ts` — **21 test cases**:
  - 10 thông báo hạn rõ tiếng Việt (`DD/MM`, `DD/MM/YYYY`, `23:59 hôm nay`, `ngày mai`, `thứ 5 tuần này`, `thứ 6 tuần sau`, `gia hạn`, phân biệt ngày giao bài vs hạn nộp).
  - 5 thông báo hạn mơ hồ (`nộp vào tuần sau`, `trước buổi học sau`, chỉ có ngày/thứ thiếu giờ, chỉ có ngày giao bài) — xác nhận `isAmbiguous: true`, `extractedDueDate: null` (tuyệt đối không tự đoán giờ).
  - 5 thông báo thường không có deadline (`isAssignment: false`).
  - 1 case kiểm tra bộ từ khóa khẩn mở rộng (`đổi phòng`, `đổi lớp`, `đổi giờ`, `hủy học`, `nghỉ học đột xuất`, `thi đột xuất`) và ca học sát giờ `< 2 giờ` (`13:40` cho ca `14:00`).
- `src/__tests__/conflict.test.ts` — **4 test cases**:
  - Kiểm chứng không báo nhầm giữa `Lab 1` vs `Lab 2`, `Bài tập 01` vs `02`, `BT1` vs `BT2`, `Chương 3` vs `Chương 4`.
  - Phát hiện lệch hạn `> 1 giờ` giữa 2 nguồn (Teams vs Zalo), chặn tự ghi đè `task.thoi_gian`.
  - Bỏ qua chênh lệch `<= 1 giờ`.
  - Kiểm chứng đủ 3 chế độ giải quyết (`kept_old`, `used_new`, `custom`), reset `notifiedFor`/`reminderStage` và ghi `conflictHistory`.
- `src/__tests__/summarizer.test.ts` — **4 test cases**:
  - Preset summary cho 2 fixture dài (`web-assignment`, `unclear-assignment`, `> 250` ký tự).
  - Tóm tắt tự động tin bài tập dài `< 100` từ, `< 50ms`, giữ nguyên mốc giờ/môn và trích `actionItems`.
  - Fallback «Tin tham khảo — không yêu cầu nộp bài» cho tin dài không có hành động.
  - `summarizeBatchLocal` chạy cục bộ `< 50ms`.
- `src/__tests__/storageAndReminders.test.ts` — **5 test cases**:
  - `formatCountdown` («còn 25 phút», «còn 3 giờ», «còn 1 ngày 2 giờ», «Quá hạn»).
  - Nhắc lặp tối đa 2 lần (Lần 1 đúng mốc chọn, Lần 2 trước hạn 15 phút, không có lần 3), ngừng ngay khi hoàn thành / hủy / quá hạn.
  - `hydrateStore` chuyển đổi mượt dữ liệu Phase 1 sang schema Phase 2 trong `< 100ms`.
  - `StorageService.save` tự dọn tin thường `> 30 ngày` khi gặp `QuotaExceededError` rồi lưu lại thành công.
  - `formatDeadlineDelta` và `highlightDeadlineSegments` cho `ConflictDiffViewer`.

## 2. Bộ Playwright E2E (`tests/` — Desktop 1440×1000 & Mobile 390×844)

- Đã thay bỏ `waitForTimeout(4500)` trong `tests/demo.spec.ts` bằng `expect(...).toBeVisible()` / `toHaveURL(...)`.
- Đã cập nhật `tests/virtual-home.spec.ts` (7 nút trong hộp thoại mô phỏng gồm nút «Gửi tin mâu thuẫn deadline»).
- Đã cập nhật `tests/ai-controls.spec.ts` sang kiểm thử 100% phân loại & tóm tắt cục bộ trên Frontend (xác nhận không gọi `/classify` hay `/summarize` ra backend).
- Đã bổ sung `tests/phase2-team-a.spec.ts` kiểm thử đầy đủ 5 nhóm luồng Phase 2 Team A:
  1. **Task 1 & 2**: Toggle nguồn S01, «Chưa có thông báo» / `HH:mm DD/MM`, bật/tắt âm báo không lỗi console, giữ nguyên sau F5.
  2. **Task 3**: Lọc đa chiều (`Nguồn` + `Trạng thái đọc`), Empty State + «Xóa bộ lọc», «Đánh dấu tất cả đã đọc» và badge chưa đọc đồng bộ sau F5.
  3. **Task 5, 6 & 9**: Highlight hạn mơ hồ cam tại S03, mức ưu tiên, 1-click «Gửi tin mâu thuẫn deadline», `ConflictDiffViewer` (trục thời gian + bôi vàng `<mark>`), đóng mở lại từ badge đỏ, giải quyết và xem lịch sử tại `S04 Detail` sau F5.
  4. **Task 7**: Đếm ngược hạn nộp, nhắc lặp tối đa 2 lần qua `?interview=1` (`Tua đến giờ nhắc` lần 1 → lần 2 → hết lượt), hoàn thành task ngừng nhắc ngay.
  5. **Task 8**: Widget «Tóm tắt nhanh · Smart Summary» hiện cho tin dài `> 200` ký tự, lưu cache qua F5 và ẩn với tin ngắn.

## 3. Lệnh thực thi xác nhận trên máy

*(Ghi chú môi trường: công cụ terminal trong sandbox hiện tại gặp lỗi `powershell: executable file not found in %PATH%` nên chưa thể chạy trực tiếp lệnh npm/Playwright từ phiên này. Vui lòng chạy các lệnh sau tại thư mục `ITSS2_App_quan_ly_thong_bao` để cài `vitest` và xác nhận 100% pass)*:

```powershell
# 1. Cài vitest (nếu chưa có trong node_modules)
npm install

# 2. Chạy toàn bộ Unit Test Frontend (34 test cases)
npm run test:unit

# 3. Build TypeScript strict + Vite production bundle
npm run build

# 4. Chạy preview và toàn bộ Playwright E2E (Desktop 1440x1000 & Mobile 390x844)
Start-Process powershell -ArgumentList "npm run preview -- --port 4173"
npm test
```
