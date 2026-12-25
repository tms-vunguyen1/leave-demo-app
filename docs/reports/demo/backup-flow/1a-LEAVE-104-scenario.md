<!-- Source: Redmine LEAVE-104, app web @ demo-app/ (v1) -->
<!-- Source diff: not resolved — requirement-only, all cases unconfirmed -->
## Feature: Role: employee · Leave — Request detail

## Page: /requests/<mã đơn>

### Test Case: TC-LEAVE-104-001 [AC] Bấm mã đơn ở danh sách thì mở trang chi tiết của đơn đó

**Covers:** AC-1
**Viewpoint:** VP-070 (Happy Path)

**Pre-condition:** Đã đăng nhập bằng role `employee`; có ít nhất một đơn của chính nhân viên này (tạo qua API seed)

**Steps:**
1. Mở `/requests`
2. Bấm vào mã đơn (link) của đơn vừa tạo

**Expected Result:**
- Mở trang chi tiết `/requests/<mã đơn>` đúng mã đơn đã bấm

---

### Test Case: TC-LEAVE-104-002 [AC] Trang chi tiết hiển thị đủ thông tin đơn

**Covers:** AC-2
**Viewpoint:** VP-001, VP-010, VP-014 (Happy Path)

**Pre-condition:** Đã đăng nhập bằng role `employee`; có một đơn của chính nhân viên này với dữ liệu đã biết (tạo qua API seed)

**Steps:**
1. Mở `/requests/<mã đơn>` của đơn vừa tạo

**Expected Result:**
- Hiển thị đủ: tên nhân viên, từ ngày, đến ngày, số ngày, lý do, trạng thái
- Giá trị của từng mục đúng với dữ liệu của đơn đã tạo

---

### Test Case: TC-LEAVE-104-003 [AC] Dữ liệu null hoặc dài tối đa hiển thị đúng, không vỡ layout

**Covers:** AC-2
**Viewpoint:** VP-015, VP-016 (Boundary)

> ℹ️ Manual-only viewpoint — tag @manual when automating.

**Pre-condition:** Đã đăng nhập bằng role `employee`; có một đơn của chính nhân viên này có lý do để trống, và một đơn có lý do dài tối đa (tạo qua API seed)

**Steps:**
1. Mở `/requests/<mã đơn>` của đơn có lý do để trống
2. Mở `/requests/<mã đơn>` của đơn có lý do dài tối đa

**Expected Result:**
- Dữ liệu null hiển thị đúng spec (để trống hoặc "-"), không lỗi
- Dữ liệu dài tối đa hiển thị đủ, không vỡ layout

---

### Test Case: TC-LEAVE-104-004 [AC] Bấm "Quay lại" thì về danh sách đơn

**Covers:** AC-3
**Viewpoint:** VP-070 (Happy Path)

**Pre-condition:** Đã đăng nhập bằng role `employee`; có một đơn của chính nhân viên này (tạo qua API seed)

**Steps:**
1. Mở `/requests/<mã đơn>` của đơn vừa tạo
2. Bấm "Quay lại" (link)

**Expected Result:**
- Về trang danh sách `/requests`

---

### Test Case: TC-LEAVE-104-005 [AC] Mở đơn của người khác bị từ chối, không lộ dữ liệu

**Covers:** AC-4
**Viewpoint:** VP-183, VP-184 (Permission)

**Pre-condition:** Đã đăng nhập bằng role `employee`; có một đơn thuộc nhân viên khác (tạo qua API seed)

**Steps:**
1. Mở trực tiếp `/requests/<mã đơn của nhân viên khác>` trên URL

**Expected Result:**
- Không hiển thị dữ liệu của đơn (tên nhân viên, từ ngày, đến ngày, số ngày, lý do, trạng thái)
- Hiển thị thông báo không có quyền truy cập

---

### Test Case: TC-LEAVE-104-006 [AC] Thông báo không có quyền hiển thị đúng nội dung và loại lỗi

**Covers:** AC-4
**Viewpoint:** VP-156, VP-158 (Happy Path)

**Pre-condition:** Đã đăng nhập bằng role `employee`; có một đơn thuộc nhân viên khác (tạo qua API seed)

**Steps:**
1. Mở trực tiếp `/requests/<mã đơn của nhân viên khác>` trên URL

**Expected Result:**
- Hiển thị "Bạn không có quyền truy cập trang này"
- Thông báo hiển thị đúng vị trí và đúng loại (lỗi)
