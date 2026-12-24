<!-- Source: Redmine LEAVE-101, app web @ demo-app/ (v1) -->
## Feature: Common · Authentication — Login

## Page: /login

### Test Case: TC-LEAVE-101-001 [AC+Code-confirmed] Nhân viên đăng nhập thành công

**Pre-condition:** Có tài khoản role `employee` hợp lệ

**Steps:**
1. Mở `/login`
2. Nhập Email và Mật khẩu của role `employee`
3. Bấm "Đăng nhập"

**Expected Result:**
- Chuyển tới `/requests`
- Header hiển thị tên của tài khoản vừa đăng nhập (ví dụ `nhanvien@demo.local` → "Nguyễn Văn An")

---

### Test Case: TC-LEAVE-101-002 [AC+Code-confirmed] Quản lý đăng nhập thành công

**Pre-condition:** Có tài khoản role `manager` hợp lệ

**Steps:**
1. Mở `/login`
2. Nhập Email và Mật khẩu của role `manager`
3. Bấm "Đăng nhập"

**Expected Result:**
- Chuyển tới `/approvals`

---

### Test Case: TC-LEAVE-101-003 [AC+Code-confirmed] Đăng nhập sai mật khẩu

**Pre-condition:** Có tài khoản role `employee` hợp lệ

**Steps:**
1. Mở `/login`
2. Nhập Email của role `employee` và mật khẩu sai
3. Bấm "Đăng nhập"

**Expected Result:**
- Vẫn ở `/login`
- Hiển thị "Email hoặc mật khẩu không đúng"

---

### Test Case: TC-LEAVE-101-004 [AC+Code-confirmed] Đăng xuất

**Pre-condition:** Đã đăng nhập bằng role `employee`

**Steps:**
1. Bấm "Đăng xuất" trên header
2. Mở `/requests`

**Expected Result:**
- Sau bước 1, chuyển tới `/login`
- Sau bước 2, bị chuyển về `/login`
