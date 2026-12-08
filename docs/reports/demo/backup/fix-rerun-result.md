## Kết quả Fix Rerun

Sau khi sửa, chạy `npm test` còn 9 pass, 1 fail. Một case đã sửa được, một case phải dừng để báo QC.

### TC-LEAVE-102-003: đã sửa và pass
- **Phân loại:** `timeout` (ALLOW nhóm 2).
- **Bằng chứng:** trace cho thấy trang sau khi chuyển hướng có `<div id="flash-slot">` rỗng, thông báo được dựng bằng JS về sau. Bước kiểm tra cũ dùng `I.see` ngay, không có wait.
- **Thay đổi:** `tests/e2e/pages/leave-requests.page.ts`, hàm `seeFlashMessage` đổi sang `I.waitForText(text, 5, flashMessage)`. Locator và chuỗi kỳ vọng "Đã gửi đơn thành công" giữ nguyên.
- **Kết quả:** `npm run validate:spec` OK, chạy lại `npm test` thì case này pass.

### TC-LEAVE-103-001: STOP, báo QC
- **Phân loại:** `assertion` (lệch nội dung text), không sửa code.
- **Kỳ vọng:** scenario và requirement LEAVE-103 (dòng 12) đều ghi thông báo "**Đã duyệt đơn**".
- **Thực tế:** trace ghi nhận `<div data-testid="toast">Duyệt đơn thành công</div>`. Locator `toast` vẫn đúng và wait 5 giây đã đủ, chỉ có nội dung text khác.
- **Đối chiếu:** TC-LEAVE-103-002 (từ chối) vẫn pass cùng locator, nên chỉ thông báo của nhánh duyệt bị đổi.
- **Gợi ý cho QC:**
  1. Xác nhận với dev: nếu đây là bug so với requirement thì tạo bug ticket.
  2. Nếu thay đổi là chủ ý thì cập nhật requirement và scenario qua **review-scenario** hoặc sửa tay, sau đó cập nhật `seeToast('…')` trong test.

Mình đã dùng 1 trong 2 vòng fix+rerun. Mình chưa commit gì.
