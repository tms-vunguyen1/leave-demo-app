<!-- Source: Redmine LEAVE-103, app repo web @ main/16bf7dd -->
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
