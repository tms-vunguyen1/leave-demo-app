# Leave Demo App: Quản lý đơn nghỉ phép

Đây là ứng dụng mẫu dùng làm đối tượng kiểm thử cho buổi demo cải tiến Automation Testing (nằm trong thư mục `demo-app/` của branch demo `feature/demo_leave_request`, cùng repo với bộ test). Ứng dụng chỉ dùng thư viện chuẩn của Node và lưu dữ liệu trong bộ nhớ, nên mỗi lần khởi động lại, dữ liệu trở về trạng thái ban đầu.

## Chạy

```bash
npm start        # bản v1, http://localhost:3000 (đổi cổng bằng PORT=xxxx)
npm run start:v2 # bản v2 (APP_VERSION=v2)
npm test         # smoke test cho API mà helper seed/auth của E2E sử dụng
```

## Tài khoản (dữ liệu giả)

| Role | Email | Mật khẩu mặc định |
|---|---|---|
| `employee` (Nhân viên) | `nhanvien@demo.local` | `Demo@123` (đổi bằng `DEMO_EMPLOYEE_PASSWORD`) |
| `manager` (Quản lý) | `quanly@demo.local` | `Demo@123` (đổi bằng `DEMO_MANAGER_PASSWORD`) |

## Màn hình và API

| Đường dẫn | Mô tả |
|---|---|
| `/login` | Đăng nhập bằng form; nhập sai hiển thị "Email hoặc mật khẩu không đúng" |
| `/requests` | (Nhân viên) Danh sách đơn của mình, lọc theo trạng thái Chờ duyệt / Đã duyệt / Từ chối |
| `/requests/new` | (Nhân viên) Tạo đơn; thành công thì quay về danh sách và hiển thị "Đã gửi đơn thành công" |
| `/requests/:id` | Chi tiết đơn, có nút "In đơn" |
| `/approvals` | (Quản lý) Duyệt hoặc từ chối đơn đang chờ (gọi AJAX, hiển thị toast) |
| `POST /api/auth/login` | Đăng nhập bằng JSON `{email, password}` và trả về cookie `leave_sid` |
| `GET /api/me` | Trả 200 khi session còn sống, 401 khi không còn |
| `POST /api/leave-requests` | (Nhân viên) Tạo đơn `{fromDate, toDate, reason, status?}` → `201 {data:{id,…}}` |
| `DELETE /api/leave-requests/:id` | (Chủ đơn) Xoá đơn → 204, hoặc 404 nếu không tồn tại |
| `POST /api/leave-requests/:id/approve` \| `reject` | (Quản lý) Duyệt hoặc từ chối đơn |

## Phiên bản

- `npm start` (v1): bản mà bộ E2E đang chạy xanh.
- `npm run start:v2` (`APP_VERSION=v2`): mô phỏng việc dev vừa deploy một bản mới với hai thay đổi, dùng cho phần demo Fix Rerun:
  1. Thông báo "Đã gửi đơn thành công" được hiển thị bằng JS sau 3 giây, thay vì render ngay từ server (lỗi timing, AI được phép tự thêm wait).
  2. Toast khi duyệt đơn đổi từ "Đã duyệt đơn" thành "Duyệt đơn thành công" (assertion lệch, AI phải STOP và báo QC).
