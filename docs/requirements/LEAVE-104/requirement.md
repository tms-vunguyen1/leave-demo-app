# LEAVE-104: Xem chi tiết đơn nghỉ phép

> Ticket mô phỏng cho app demo trong `demo-app/` (không có trên Redmine thật).

## Description

Nhân viên mở một đơn trong danh sách "Đơn của tôi" để xem đầy đủ thông tin của đơn đó.

## Acceptance Criteria

1. Ở `/requests`, bấm vào mã đơn thì mở trang chi tiết `/requests/<mã đơn>`.
2. Trang chi tiết hiển thị: tên nhân viên, từ ngày, đến ngày, số ngày, lý do, trạng thái.
3. Bấm "Quay lại" thì về danh sách `/requests`.
4. Nhân viên mở đơn của người khác thì hiển thị "Bạn không có quyền truy cập trang này".

## Attachments

Không có.

## History Notes

Không có thay đổi AC.
