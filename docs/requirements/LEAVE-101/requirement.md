# LEAVE-101: Đăng nhập và đăng xuất

> Ticket mô phỏng cho app demo trong `demo-app/` (không có trên Redmine thật).

## Description

Người dùng (Nhân viên, Quản lý) đăng nhập bằng email và mật khẩu tại `/login`. Sau khi đăng nhập, mỗi role được chuyển tới màn hình chính của mình. Người dùng có thể đăng xuất từ thanh header.

## Acceptance Criteria

1. Nhân viên đăng nhập đúng thì được chuyển tới `/requests`; header hiển thị tên người dùng.
2. Quản lý đăng nhập đúng thì được chuyển tới `/approvals`.
3. Nhập sai email hoặc mật khẩu thì vẫn ở màn hình đăng nhập và hiển thị thông báo "Email hoặc mật khẩu không đúng".
4. Bấm "Đăng xuất" thì quay về `/login`; truy cập lại `/requests` sẽ bị chuyển về `/login`.

## Attachments

Không có.

## History Notes

Không có thay đổi AC.
