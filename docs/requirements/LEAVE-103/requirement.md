# LEAVE-103: Quản lý duyệt đơn nghỉ phép

> Ticket mô phỏng cho app demo trong `demo-app/` (không có trên Redmine thật).

## Description

Quản lý xem các đơn đang "Chờ duyệt" tại `/approvals` và quyết định Duyệt hoặc Từ chối từng đơn. Thao tác thực hiện ngay trên danh sách, không tải lại trang.

## Acceptance Criteria

1. `/approvals` hiển thị tất cả đơn đang ở trạng thái "Chờ duyệt".
2. Bấm "Duyệt" thì hiển thị thông báo "Đã duyệt đơn", đơn biến mất khỏi danh sách chờ duyệt và chuyển sang trạng thái "Đã duyệt".
3. Bấm "Từ chối" thì hiển thị thông báo "Đã từ chối đơn", đơn biến mất khỏi danh sách chờ duyệt và chuyển sang trạng thái "Từ chối".
4. Mọi đơn chỉ cần một cấp duyệt (Quản lý).
5. Đơn từ 4 ngày trở lên chỉ quản lý cấp cao mới duyệt được. Với quản lý thường, nút "Duyệt" của đơn đó bị khoá và hiển thị "Cần quản lý cấp cao duyệt"; nút "Từ chối" vẫn dùng được.

## Attachments

Không có.

## History Notes

Thêm AC5 (quyền duyệt đơn dài ngày).
