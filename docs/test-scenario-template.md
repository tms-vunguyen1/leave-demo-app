# Template Test Scenario (cho QC)

QC viết test case theo format dưới. AI sẽ dùng template này để sinh code CodeceptJS + Playwright.

**Cách dùng:** Copy nội dung dưới, sửa theo feature/test thực tế. Lưu vào `docs/scenarios/<feature>.md` hoặc paste vào chat khi dùng command Generate Spec.

---

## Feature: [Tên Feature, giống hệt `Feature('…')` trong file test. Ví dụ: `Common · Authentication — Login` hoặc `Role: admin · Orders — List and filter`. Cách đặt tên: docs/test-naming-convention.md]

## Page: [URL hoặc path, ví dụ: /member/reg_login]

### Test Case: [Mã TC] [Tên test case]

> Mã TC: `TC-<ISSUE-KEY>-NNN` khi scenario sinh từ Redmine (ví dụ `TC-HAIJ-123-001`), `TC-NNN` khi viết tay/từ CSV. `NNN` 3 chữ số, đánh số tuần tự trong từng file.

**Pre-condition:** [Điều kiện trước khi chạy, ví dụ: User đã có tài khoản hợp lệ]

**Steps:**
1. [Hành động 1, ví dụ: Open login page]
2. [Hành động 2, ví dụ: Enter username: user_name_744996]
3. [Hành động 3, ví dụ: Enter password: ****]
4. [Hành động 4, ví dụ: Click Login button]

**Expected Result:**
- [Kết quả mong đợi 1, ví dụ: Display error message: "パスワードは..."]
- [Kết quả mong đợi 2 nếu có]

---

## Ví dụ (Authentication)

## Feature: Common · Authentication — Login
## Page: /member/reg_login

### Test Case: TC-AUTH-001 Login with invalid password

**Pre-condition:** User has valid account

**Steps:**
1. Open login page
2. Enter username: user_name_744996
3. Enter wrong password: Le@1234567
4. Click Login button

**Expected Result:**
- Display error message: "パスワードは大文字と小文字を区別しますのでご注意ください。"

---

**Tham chiếu thêm:**
- Đặt tên TC / Feature / tag cho Allure: [test-naming-convention.md](test-naming-convention.md)
- Ví dụ CSV đầu vào: `docs/csv/sample-register.csv` — chạy **Generate Test Scenario** (CSV) để sinh `docs/scenarios/<feature>.md` tương ứng
- Convention sinh code: `.claude/rules/ai-automation-test.md`
- Tài liệu tổng hợp workflow: `docs/AI-CONFIG.md`
