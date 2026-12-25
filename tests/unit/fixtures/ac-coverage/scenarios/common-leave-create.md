## Feature: Common · Leave — Create request

## Page: /leaves/new

### Test Case: TC-LEAVE-001 [AC] Tạo đơn hợp lệ

**Covers:** AC-1
**Viewpoint:** VP-001 (Happy Path)

**Pre-condition:** Nhân viên đã đăng nhập.

**Steps:**
1. Nhập ngày bắt đầu và ngày kết thúc hợp lệ
2. Bấm Gửi đơn

**Expected Result:**
- Đơn được tạo

### Test Case: TC-LEAVE-002 [AC] Ngày kết thúc trước ngày bắt đầu

**Covers:** AC-2
**Viewpoint:** VP-019 (Validation)

**Pre-condition:** Nhân viên đã đăng nhập.

**Steps:**
1. Nhập ngày kết thúc trước ngày bắt đầu
2. Bấm Gửi đơn

**Expected Result:**
- Hiển thị lỗi ngày kết thúc

### Test Case: TC-LEAVE-003 [AC] Ngày kết thúc trước ngày bắt đầu (lặp)

**Covers:** AC-2
**Viewpoint:** VP-019 (Validation)

**Pre-condition:** Nhân viên đã đăng nhập.

**Steps:**
1. Nhập ngày kết thúc trước ngày bắt đầu
2. Bấm Gửi đơn

**Expected Result:**
- Hiển thị lỗi ngày kết thúc

### Test Case: TC-LEAVE-005 [AC] Tự động duyệt đơn dưới 1 ngày

**Covers:** AC-3
**Viewpoint:** VP-001 (Happy Path)

**Pre-condition:** Nhân viên đã đăng nhập.

**Steps:**
1. Tạo đơn nửa ngày

**Expected Result:**
- Đơn được duyệt ngay

### Test Case: TC-LEAVE-006 [AC] Lý do để trống

**Covers:** AC-5
**Viewpoint:** VP-019 (Validation)

**Pre-condition:** Nhân viên đã đăng nhập.

**Steps:**
1. Để trống Lý do
2. Bấm Gửi đơn

**Expected Result:**
- Hiển thị lỗi bắt buộc

### Test Case: TC-LEAVE-007 [AC] Trỏ tới AC không tồn tại

**Covers:** AC-9

**Pre-condition:** Nhân viên đã đăng nhập.

**Steps:**
1. Mở form

**Expected Result:**
- Form hiển thị

### Test Case: TC-LEAVE-008 [AC] Viewpoint không tồn tại

**Covers:** AC-1
**Viewpoint:** VP-999 (Happy Path)

**Pre-condition:** Nhân viên đã đăng nhập.

**Steps:**
1. Tạo đơn hợp lệ

**Expected Result:**
- Đơn được tạo

### Test Case: TC-LEAVE-009 [AC] Scenario cũ chưa có Covers

**Pre-condition:** Nhân viên đã đăng nhập.

**Steps:**
1. Mở form

**Expected Result:**
- Form hiển thị

### Test Case: TC-LEAVE-010 [Code-inferred] Chỉ đến từ viewpoint

**Covers:** —
**Viewpoint:** VP-003 (Happy Path)

**Pre-condition:** Nhân viên đã đăng nhập.

**Steps:**
1. Mở form

**Expected Result:**
- Màu sắc đúng thiết kế

## Page: /leaves

### Test Case: TC-LIST-001 [AC] Chỉ thấy đơn của mình

**Covers:** AC-4
**Viewpoint:** VP-001 (Happy Path)

**Pre-condition:** Nhân viên đã đăng nhập.

**Steps:**
1. Mở danh sách đơn

**Expected Result:**
- Chỉ có đơn của nhân viên đang đăng nhập
