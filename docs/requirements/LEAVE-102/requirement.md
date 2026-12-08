# LEAVE-102: Nhân viên tạo và xem đơn nghỉ phép

> Ticket mô phỏng cho app demo trong `demo-app/` (không có trên Redmine thật).

## Description

Nhân viên xem danh sách đơn nghỉ phép của mình tại `/requests`, lọc theo trạng thái, và tạo đơn mới tại `/requests/new`. Mỗi đơn có thể mở trang chi tiết để in.

## Acceptance Criteria

1. Danh sách chỉ hiển thị đơn của nhân viên đang đăng nhập, gồm: mã, từ ngày, đến ngày, số ngày, lý do, trạng thái.
2. Bộ lọc trạng thái gồm: Tất cả, Chờ duyệt, Đã duyệt, Từ chối. Chọn một trạng thái và bấm "Lọc" thì danh sách chỉ còn các đơn ở trạng thái đó.
3. Tạo đơn: nhập Từ ngày, Đến ngày, Lý do rồi bấm "Gửi đơn". Thành công thì quay về danh sách, hiển thị "Đã gửi đơn thành công", và đơn mới có trạng thái "Chờ duyệt".
4. Nếu Đến ngày trước Từ ngày thì không tạo đơn và hiển thị "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu".
5. Trang chi tiết có nút "In đơn"; bản in không chứa header và các nút thao tác.

## Attachments

Không có.

## History Notes

Không có thay đổi AC.
