# Báo cáo E2E — Test case fail

- **Thời điểm:** 2026-12-08T04:30:28.077Z
- **Nguồn:** allure-results

## Tổng quan

| Chỉ số | Số lượng |
|--------|----------|
| Tổng kết quả (Allure) | 10 |
| Passed | 8 |
| Failed | 0 |
| Broken | 2 |
| Skipped | 0 |

## Danh sách fail (ưu tiên xử lý)

| # | TC ID | Test case | Fail/Lần chạy | Category | fix-rerun |
|---|-------|-----------|---------------|----------|-----------|
| 1 | TC-LEAVE-102-003 | TC-LEAVE-102-003: Tạo đơn nghỉ phép thành công @employee-leave-requests @role-employee @TC-LEAVE-102-003 @smoke | 1/1 | `selector` | STOP nếu not found sau chờ đủ; ALLOW locator/wait một vòng |
| 2 | TC-LEAVE-103-001 | TC-LEAVE-103-001: Duyệt đơn nghỉ phép @manager-leave-approval @role-manager @TC-LEAVE-103-001 @smoke | 1/1 | `timeout` | STOP nếu not found sau chờ đủ; ALLOW locator/wait một vòng |

## Chi tiết theo Feature

### Role: employee · Leave — My requests

#### TC-LEAVE-102-003: Tạo đơn nghỉ phép thành công @employee-leave-requests @role-employee @TC-LEAVE-102-003 @smoke

- **TC ID:** `TC-LEAVE-102-003`
- **Trạng thái:** `broken`
- **Category (gợi ý):** `selector` — STOP nếu not found sau chờ đủ; ALLOW locator/wait một vòng
- **Profile/worker fail:** `pid-93119-worker-main @ Vus-macbook.local`
- **Test file (gợi ý):** `tests/e2e/features/employee-leave-requests/employee-leave-requests_test.ts`
- **Scenario:** [`docs/scenarios/employee-leave-requests.md`](docs/scenarios/employee-leave-requests.md)
- **Thời lượng:** 4.5s
- **Đính kèm:** Main session - Last Seen Screenshot: `allure-results/878bc1be-5a62-4726-9a2d-f74be220752b-attachment.png`

**Message:**
````
Element "[data-testid="flash-message"]" was not found by text|CSS|XPath
````

**Trace (rút gọn):**
````
Error: Element "[data-testid="flash-message"]" was not found by text|CSS|XPath
    at new ElementNotFound (node_modules/codeceptjs/lib/helper/errors/ElementNotFound.js:15:11)
    at assertElementExists (node_modules/codeceptjs/lib/helper/Playwright.js:3695:11)
    at Playwright.proceedSee (node_modules/codeceptjs/lib/helper/Playwright.js:3514:5)
````

### Role: manager · Leave — Approval

#### TC-LEAVE-103-001: Duyệt đơn nghỉ phép @manager-leave-approval @role-manager @TC-LEAVE-103-001 @smoke

- **TC ID:** `TC-LEAVE-103-001`
- **Trạng thái:** `broken`
- **Category (gợi ý):** `timeout` — STOP nếu not found sau chờ đủ; ALLOW locator/wait một vòng
- **Profile/worker fail:** `pid-93119-worker-main @ Vus-macbook.local`
- **Test file (gợi ý):** `tests/e2e/features/manager-leave-approval/manager-leave-approval_test.ts`
- **Scenario:** [`docs/scenarios/manager-leave-approval.md`](docs/scenarios/manager-leave-approval.md)
- **Thời lượng:** 8.0s
- **Đính kèm:** Main session - Last Seen Screenshot: `allure-results/360e052c-c544-4bbc-80a1-45b5ee90adde-attachment.png`

**Message:**
````
locator.waitFor: Timeout 5000ms exceeded.
Call log:
  - waiting for locator('[data-testid="toast"]').locator('text=Đã duyệt đơn').first() to be visible
````

**Trace (rút gọn):**
````
locator.waitFor: Timeout 5000ms exceeded.
Call log:
  - waiting for locator('[data-testid="toast"]').locator('text=Đã duyệt đơn').first() to be visible

    at Playwright.waitForText (node_modules/codeceptjs/lib/helper/Playwright.js:2770:14)
````

## Gợi ý bước tiếp theo (QC)

1. Sắp xếp theo **category**: `environment` → `test-data` → `auth` → `selector`/`timeout` → `assertion` (skill `fix-rerun-workflow`).
2. Case **assertion** / **environment** / **test-data**: không nhờ AI sửa expected — báo bug hoặc chỉnh env/data.
3. Mở Allure đầy đủ: `npm run allure:generate` → `npm run allure:open` (command **report**).
4. Sửa từng case: command **fix-rerun** + skill `fix-rerun-workflow`.
