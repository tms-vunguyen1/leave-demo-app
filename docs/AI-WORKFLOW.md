# AI Workflow for Automation Test

This document describes the workflow for applying AI to automation test implementation, helping to speed up test writing and reduce manual QC effort.

## 3-Step Overview

```mermaid
flowchart LR
    subgraph QC [QC]
        A[1. Write Test Scenario]
        D[3. Verify & Run Test]
    end
    
    subgraph AI [AI]
        B[2. AI reads & Generates Code]
    end
    
    A --> B
    B --> D
```

---

## Step 1: QC Writes Test Scenario

QC is responsible for writing test cases at **business logic** level:

- Clearly describe: Pre-condition, Steps, Expected result
- No need to care about selector, locator, framework
- Use [standard template](test-scenario-template.md) or [YAML format](scenario-template.yaml)

**Quick example:**
```markdown
## Feature: Authentication
## Page: /member/reg_login

### Test Case: Login with invalid password

**Pre-condition:** User has valid account

**Steps:**
1. Open login page
2. Enter username: user_name_744996
3. Enter wrong password: Le@1234567
4. Click Login button

**Expected Result:**
- Display error message: "パスワードは大文字と小文字を区別しますのでご注意ください。"
```

---

## Step 2: AI Generates Automation Code

### Optional: Playwright Codegen for selectors

When elements are hard to identify or for new pages:

1. Run `npx playwright codegen <WEBSITE_URL>` (e.g. `npx playwright codegen https://example.com`) to capture interactions in the browser.
2. Use the generated selectors or copy locators from the recorder.
3. Paste into scenario or page-snapshots, or give the path to the snapshot to AI.
4. AI refactors them into the Page Object and test file.

This helps get accurate selectors from real usage.

---

AI will:

1. Read test scenario
2. (Optional) Load HTML/DOM if QC provides
3. Mapping: Element → Selector, Step → Action, Expected → Assertion
4. Generate: Page Object + test file following project convention

**How to use Cursor AI:**

1. Open Cursor, ensure you're in project workspace
2. Paste test scenario into chat
3. (Optional) Paste HTML snippet or specify path to file in `docs/page-snapshots/`
4. Suggested prompt: *"I have the following test scenario. Please generate automation test code following the CodeceptJS + Playwright framework of this project."*

**Expected output:**
- New/updated Page Object (if page doesn't exist)
- Test file `*_test.ts`
- (Optional) Element → selector mapping explanation

---

## Step 3: QC Verify

QC performs:

1. **Review logic:** Read code, verify flow matches scenario
2. **Check selector:** Element → selector mapping correct (can use DevTools to compare)
3. **Verify assertion:** Expected result matches business requirement
4. **Run test:** `npm test` or `npm run test:tag @tagName`
5. **Confirm:** Pass/fail, fix if needed

### Verify Checklist

- [ ] Test logic matches scenario
- [ ] Selector maps correct element
- [ ] Assertion matches expected result
- [ ] Test runs and passes
- [ ] Appropriate tag added (@smoke, @login, ...)

---

## Cursor Commands (khi nào dùng)

| Command | Khi nào dùng |
|---------|----------------|
| **Generate** | Full flow: sinh spec → chạy test → nếu fail thì fix & rerun. Dùng khi có scenario và muốn một lệnh xử lý hết. |
| **Generate Spec** | Chỉ tạo/cập nhật Page Object + test file từ scenario. Không chạy test. |
| **Run Test** | Chỉ chạy test (file / tag / all). Đã có spec, cần verify. |
| **Fix Rerun** | Test vừa fail: phân tích log → sửa code → chạy lại (tối đa 2 chu kỳ fix+run). |

## Reference

| Document | Purpose |
|----------|---------|
| [test-scenario-template.md](test-scenario-template.md) | Template Markdown cho QC viết scenario |
| [scenario-template.yaml](scenario-template.yaml) | Template YAML (alternative) |
| [.cursor/rules/ai-automation-test.mdc](../.cursor/rules/ai-automation-test.mdc) | Convention for AI when generating code |
| [docs/page-snapshots/](page-snapshots/) | HTML snapshots of pages (optional) |
| [.cursor/docs/IMPROVEMENTS-PROPOSAL.md](../.cursor/docs/IMPROVEMENTS-PROPOSAL.md) | Đề xuất cải thiện rules/commands/skills |
| [OPTIMIZATION-RECOMMENDATIONS.md](OPTIMIZATION-RECOMMENDATIONS.md) | Further optimization ideas |

---

## Notes

- **Selector changes:** UI changes may break selectors; QC should verify carefully
- **Dynamic content:** Elements that load late need `waitForElement`; AI rule covers this
- **Multi-language:** App supports Japanese; use exact displayed text in assertions
