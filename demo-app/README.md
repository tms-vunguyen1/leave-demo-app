# Leave Demo App: Quản lý đơn nghỉ phép

Đây là ứng dụng mẫu dùng làm đối tượng kiểm thử cho buổi demo cải tiến Automation Testing (nằm trong thư mục `demo-app/`, cùng repo với bộ test). Ứng dụng chỉ dùng thư viện chuẩn của Node và lưu dữ liệu trong bộ nhớ, nên mỗi lần khởi động lại, dữ liệu trở về trạng thái ban đầu.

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
| `employee` (Nhân viên 2–4) | `nhanvien2@demo.local` … `nhanvien4@demo.local` | Giống nhân viên (bật sẵn, đổi số lượng bằng `DEMO_EXTRA_EMPLOYEES`) |
| `manager` (Quản lý thường) | `quanly@demo.local` | `Demo@123` (đổi bằng `DEMO_MANAGER_PASSWORD`); chỉ duyệt được đơn dưới 4 ngày |
| `manager` (Quản lý cấp cao) | `quanly2@demo.local` | Giống quản lý; duyệt được cả đơn từ 4 ngày trở lên |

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

## Cờ demo (mặc định tắt)

| Biến môi trường | Tác dụng |
|---|---|
| `DEMO_EXTRA_EMPLOYEES=N` | Thêm N nhân viên `nhanvien2@demo.local` … `nhanvien<N+1>@demo.local` (cùng mật khẩu nhân viên), để mỗi worker song song có một tài khoản riêng |
| `SESSION_TTL_SEC=N` | Session hết hạn N giây sau khi đăng nhập (`/api/me` trả 401), dùng để làm session trong cache bị cũ |
| `SINGLE_SESSION=1` | Lần đăng nhập mới kết thúc các session trước đó của cùng người dùng, nên hai worker dùng chung một tài khoản sẽ đá nhau ra |

## Phiên bản

Nhánh `demo/phase2-app-v1`: bản release 1 dùng cho demo Phase 2.
