# Quy trình AI cho Automation Test

Tài liệu mô tả quy trình áp dụng AI vào việc triển khai automation test, giúp tăng tốc viết test và giảm công sức QC thủ công.

## Tổng quan 3 bước

```mermaid
flowchart LR
    subgraph QC [QC]
        A[1. Viết Test Scenario]
        D[3. Verify & Chạy Test]
    end
    
    subgraph AI [AI]
        B[2. AI đọc & Sinh Code]
    end
    
    A --> B
    B --> D
```

---

## Bước 1: QC viết Test Scenario

QC chịu trách nhiệm viết test case ở mức **nghiệp vụ (business logic)**:

- Mô tả rõ: Pre-condition, Steps, Expected result
- Không cần quan tâm selector, locator hay framework
- Dùng [template chuẩn](test-scenario-template.md) hoặc [định dạng YAML](scenario-template.yaml)

**Ví dụ nhanh:**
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

## Bước 2: AI sinh Automation Code

### Tùy chọn: Playwright Codegen để lấy selector

Khi khó xác định element hoặc với trang mới:

1. Chạy `npx playwright codegen <WEBSITE_URL>` (ví dụ `npx playwright codegen https://example.com`) để ghi lại thao tác trên trình duyệt.
2. Dùng selector được sinh ra hoặc copy locator từ recorder.
3. Dán vào scenario hoặc page-snapshots, hoặc cung cấp đường dẫn snapshot cho AI.
4. AI refactor thành Page Object và test file.

Cách này giúp có selector chính xác từ thao tác thực tế.

---

AI sẽ:

1. Đọc test scenario
2. (Tùy chọn) Load HTML/DOM nếu QC cung cấp
3. Mapping: Element → Selector, Step → Action, Expected → Assertion
4. Sinh: Page Object + test file theo convention dự án

**Cách dùng Cursor AI:**

1. Mở Cursor, đảm bảo đang ở workspace dự án
2. Dán test scenario vào chat
3. (Tùy chọn) Dán đoạn HTML hoặc chỉ đường dẫn file trong `docs/page-snapshots/`
4. Prompt gợi ý: *"Tôi có test scenario sau. Hãy sinh automation test code theo framework CodeceptJS + Playwright của dự án này."*

**Đầu ra mong đợi:**
- Page Object mới/cập nhật (nếu trang chưa tồn tại)
- Test file `*_test.ts`
- (Tùy chọn) Giải thích bảng mapping element → selector

---

## Bước 3: QC Verify

QC thực hiện:

1. **Review logic:** Đọc code, xác nhận luồng khớp scenario
2. **Kiểm tra selector:** Mapping element → selector đúng (có thể dùng DevTools để so sánh)
3. **Xác minh assertion:** Kết quả mong đợi khớp yêu cầu nghiệp vụ
4. **Chạy test:** `npm test` hoặc `npm run test:tag @tagName`
5. **Xác nhận:** Pass/fail, sửa nếu cần

### Checklist Verify

- [ ] Logic test khớp scenario
- [ ] Selector map đúng element
- [ ] Assertion khớp expected result
- [ ] Test chạy và pass
- [ ] Đã thêm tag phù hợp (@smoke, @login, ...)

---

## Cursor Commands (khi nào dùng)

| Command | Khi nào dùng |
|---------|----------------|
| **Generate** | Full flow: sinh spec → chạy test → nếu fail thì fix & rerun. Dùng khi có scenario và muốn một lệnh xử lý hết. |
| **Generate Spec** | Chỉ tạo/cập nhật Page Object + test file từ scenario. Không chạy test. |
| **Run Test** | Chỉ chạy test (file / tag / all). Đã có spec, cần verify. |
| **Fix Rerun** | Test vừa fail: phân tích log → sửa code → chạy lại (tối đa 2 chu kỳ fix+run). |

## Tham chiếu

| Tài liệu | Mục đích |
|----------|---------|
| [test-scenario-template.md](test-scenario-template.md) | Template Markdown cho QC viết scenario |
| [scenario-template.yaml](scenario-template.yaml) | Template YAML (phương án thay thế) |
| [.claude/rules/ai-automation-test.mdc](../.claude/rules/ai-automation-test.mdc) | Convention cho AI khi sinh code |
| [AI-CONFIG.md](AI-CONFIG.md) | Agents, skills, commands, rules trong dự án |
| [page-snapshots/](page-snapshots/) | HTML snapshot của trang (tùy chọn) |

---

## Lưu ý

- **Thay đổi selector:** UI đổi có thể làm hỏng selector; QC cần verify kỹ
- **Nội dung động:** Element load chậm cần `waitForElement`; rule AI đã cover trường hợp này
- **Đa ngôn ngữ:** App hỗ trợ tiếng Nhật; dùng đúng text hiển thị trong assertion
