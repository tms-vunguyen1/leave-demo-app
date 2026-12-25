<!-- Source: Redmine LEAVE-103, app web @ demo-app/ (v1) -->
## Feature: Role: manager · Leave — Approval

## Page: /approvals

### Test Case: TC-LEAVE-103-001 [AC+Code-confirmed] Duyệt đơn nghỉ phép

**Pre-condition:** Đã đăng nhập bằng role `manager`; nhân viên có một đơn "Chờ duyệt" (tạo qua API seed)

**Steps:**
1. Mở `/approvals`
2. Bấm "Duyệt" ở đơn vừa tạo

**Expected Result:**
- Hiển thị thông báo "Đã duyệt đơn"
- Đơn biến mất khỏi danh sách chờ duyệt

---

### Test Case: TC-LEAVE-103-002 [AC+Code-confirmed] Từ chối đơn nghỉ phép

**Pre-condition:** Đã đăng nhập bằng role `manager`; nhân viên có một đơn "Chờ duyệt" (tạo qua API seed)

**Steps:**
1. Mở `/approvals`
2. Bấm "Từ chối" ở đơn vừa tạo

**Expected Result:**
- Hiển thị thông báo "Đã từ chối đơn"
- Đơn biến mất khỏi danh sách chờ duyệt

---

### Test Case: TC-LEAVE-103-003 [AC] Quản lý cấp cao duyệt đơn 5 ngày

**Pre-condition:** Đã đăng nhập bằng tài khoản quản lý cấp cao (`manager`, tài khoản `TEST_MANAGER_2_EMAIL`); nhân viên có một đơn 5 ngày "Chờ duyệt" (tạo qua API seed)

**Steps:**
1. Mở `/approvals`
2. Bấm "Duyệt" ở đơn 5 ngày vừa tạo

**Expected Result:**
- Đơn biến mất khỏi danh sách chờ duyệt

---

### Test Case: TC-LEAVE-103-004 [AC] Quản lý thường không duyệt được đơn 5 ngày

**Pre-condition:** Đã đăng nhập bằng tài khoản quản lý thường (`manager`, tài khoản `TEST_MANAGER_EMAIL`); nhân viên có một đơn 5 ngày "Chờ duyệt" (tạo qua API seed)

**Steps:**
1. Mở `/approvals`

**Expected Result:**
- Nút "Duyệt" của đơn 5 ngày bị khoá
- Hiển thị "Cần quản lý cấp cao duyệt" ở đơn đó
