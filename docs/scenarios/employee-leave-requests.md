<!-- Source: Redmine LEAVE-102, app repo web @ main/16bf7dd -->
## Feature: Role: employee · Leave — My requests

## Page: /requests

### Test Case: TC-LEAVE-102-001 [AC+Code-confirmed] Lọc danh sách theo trạng thái Chờ duyệt

**Pre-condition:** Đã đăng nhập bằng role `employee`; có một đơn "Chờ duyệt" và một đơn "Đã duyệt" (tạo qua API seed)

**Steps:**
1. Mở `/requests`
2. Chọn trạng thái "Chờ duyệt"
3. Bấm "Lọc"

**Expected Result:**
- Mọi dòng trong danh sách đều có trạng thái "Chờ duyệt"
- Đơn "Chờ duyệt" vừa tạo có trong danh sách; đơn "Đã duyệt" vừa tạo không có

---

### Test Case: TC-LEAVE-102-002 [AC+Code-confirmed] Lọc danh sách theo trạng thái Đã duyệt

**Pre-condition:** Đã đăng nhập bằng role `employee`; có một đơn "Chờ duyệt" và một đơn "Đã duyệt" (tạo qua API seed)

**Steps:**
1. Mở `/requests`
2. Chọn trạng thái "Đã duyệt"
3. Bấm "Lọc"

**Expected Result:**
- Mọi dòng trong danh sách đều có trạng thái "Đã duyệt"
- Đơn "Đã duyệt" vừa tạo có trong danh sách; đơn "Chờ duyệt" vừa tạo không có

---

### Test Case: TC-LEAVE-102-003 [AC+Code-confirmed] Tạo đơn nghỉ phép thành công

**Pre-condition:** Đã đăng nhập bằng role `employee`

**Steps:**
1. Mở `/requests/new`
2. Nhập Từ ngày: 2027-02-01, Đến ngày: 2027-02-02, Lý do: một chuỗi duy nhất
3. Bấm "Gửi đơn"

**Expected Result:**
- Quay về `/requests`
- Hiển thị "Đã gửi đơn thành công"
- Đơn với lý do vừa nhập có trạng thái "Chờ duyệt"

---

### Test Case: TC-LEAVE-102-004 [AC+Code-confirmed] Không tạo được đơn khi Đến ngày trước Từ ngày

**Pre-condition:** Đã đăng nhập bằng role `employee`

**Steps:**
1. Mở `/requests/new`
2. Nhập Từ ngày: 2027-02-05, Đến ngày: 2027-02-01, Lý do: "Kiểm tra ngày"
3. Bấm "Gửi đơn"

**Expected Result:**
- Vẫn ở màn hình tạo đơn
- Hiển thị "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu"

---

### Test Case: TC-LEAVE-102-005 [AC+Code-confirmed] In đơn nghỉ phép

**Pre-condition:** Đã đăng nhập bằng role `employee`; có ít nhất một đơn

**Steps:**
1. Mở trang chi tiết một đơn
2. Bấm "In đơn"
3. Kiểm tra bản xem trước khi in (hộp thoại in của trình duyệt)

**Expected Result:**
- Bản in có đủ thông tin đơn: nhân viên, từ ngày, đến ngày, số ngày, lý do, trạng thái
- Bản in không có header và các nút thao tác

> Hộp thoại in là cửa sổ của hệ điều hành, Playwright không điều khiển được. Case này kiểm tra thủ công (`@manual`).
