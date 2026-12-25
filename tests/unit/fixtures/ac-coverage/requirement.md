# Requirement: LEAVE — Tạo đơn nghỉ phép (fixture)

## Description

Nhân viên tạo đơn nghỉ phép tại `/leaves/new` và xem danh sách đơn tại `/leaves`.

## Acceptance Criteria

- AC-1: Nhân viên tạo được đơn nghỉ phép với ngày bắt đầu và ngày kết thúc.
- AC-2: Ngày kết thúc không được trước ngày bắt đầu.
- ~~AC-3~~ (removed in comment #4): Đơn được tự động duyệt khi nghỉ dưới 1 ngày.
- AC-4: Danh sách chỉ hiển thị đơn của nhân viên đang đăng nhập.
- AC-5 [derived]: Lý do nghỉ là trường bắt buộc.
- AC-6: Đơn mới có trạng thái "Chờ duyệt".

## Attachments

- (none)

## History Notes

- AC-3 removed in comment #4.
