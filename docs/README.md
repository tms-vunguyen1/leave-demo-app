# Page Snapshots

Thư mục lưu HTML/DOM snapshot của các trang để AI map chính xác element → selector khi sinh automation code.

## Cách sử dụng

1. **Export HTML từ DevTools:**
   - Mở trang cần test trên trình duyệt
   - F12 → Elements → Chuột phải vào form/container chính
   - Copy → Copy outerHTML

2. **Lưu file:** `docs/page-snapshots/<tên-trang>.html`

3. **Khi gửi prompt cho AI:** Chỉ đường dẫn file hoặc dán nội dung vào chat

## Quy tắc đặt tên file

- `login.html` — Trang đăng nhập
- `quick-resume.html` — Trang quick resume
- `profile.html` — Trang hồ sơ
- ...

## Lưu ý

- Chỉ lưu HTML cần thiết (form, phần chính), tránh file quá lớn
- Cập nhật snapshot khi UI thay đổi
- Tùy chọn: Không bắt buộc nếu QC mô tả element rõ ràng trong scenario
