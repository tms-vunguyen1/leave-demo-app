# Agents, Skills, Commands & Rules

Tài liệu mô tả cấu hình AI trong dự án: agent chuyên biệt, skill, command (slash command) và rule áp dụng khi sinh/chạy automation test.

## Tổng quan

```mermaid
flowchart TB
    subgraph Input [Đầu vào QC]
        CSV[CSV test case]
        Scenario[Markdown scenario]
        HTML[Page snapshot HTML]
    end

    subgraph Config [.claude/]
        CMD[Commands]
        AGT[Agents]
        SKL[Skills]
        RUL[Rules]
    end

    subgraph Output [Đầu ra]
        MD[docs/scenarios/*.md]
        PO[Page Object]
        TEST[*_test.ts]
        REPORT[Allure report]
    end

    CSV -->|generate-test-scenario| MD
    MD -->|generate-spec / generate| AGT
    HTML --> SKL
    AGT --> SKL
    RUL --> AGT
    SKL --> PO
    SKL --> TEST
    CMD -->|run-test| TEST
    TEST --> REPORT
```

| Thành phần | Thư mục | Vai trò |
|------------|---------|---------|
| **Agent** | `.claude/agents/` | Persona chuyên gia, quy trình xử lý phức tạp |
| **Skill** | `.claude/skills/`, `.agents/skills/` | Hướng dẫn chi tiết cho từng tác vụ cụ thể |
| **Command** | `.claude/commands/` | Workflow có cấu trúc, gọi từ Command Palette |
| **Rule** | `.claude/rules/` | Convention code, tự áp dụng theo glob file |

---

## Agents

Agent định nghĩa vai trò và quy trình cho AI khi xử lý tác vụ phức tạp.

### `automation-test-spec`

| | |
|---|---|
| **File** | `.claude/agents/automation-test-spec.md` |
| **Mục đích** | Chuyên gia QC Automation — phân tích scenario + HTML, sinh Page Object và test file CodeceptJS + Playwright |
| **Khi dùng** | Command `generate-spec`, `generate`; hoặc khi user cung cấp scenario (Pre-condition, Steps, Expected) |

**Quy trình chính:**

1. Phân tích scenario → map Step → action, Expected → assertion
2. Phân tích HTML (nếu có) → bảng element → selector (skill `html-to-selectors`)
3. Tạo/cập nhật Page Object trong `tests/e2e/pages/`
4. Tạo/cập nhật test file `tests/e2e/features/<feature>/<feature>_test.ts`
5. Pre-condition login → skill `auth-setup` (`loginViaAPI` + `setAuthCookies`)
6. Page mới → cập nhật `codecept.conf.ts` và `steps.d.ts`

**Tuân thủ:** `.claude/rules/ai-automation-test.mdc`, `.claude/rules/test-data-convention.mdc`

---

## Skills

Skill là file `SKILL.md` chứa hướng dẫn chi tiết. AI đọc và làm theo khi skill phù hợp với ngữ cảnh.

### Skills automation test (`.claude/skills/`)

| Skill | File | Khi dùng |
|-------|------|----------|
| **ai-test-generation** | `ai-test-generation/SKILL.md` | Sinh code test từ scenario; map action/assertion; tạo Page Object + test file |
| **csv-to-test-scenario** | `csv-to-test-scenario/SKILL.md` | Chuyển CSV export (TestRail, Excel…) sang markdown scenario theo template |
| **html-to-selectors** | `html-to-selectors/SKILL.md` | Parse HTML từ `docs/page-snapshots/` → bảng element → selector |
| **auth-setup** | `auth-setup/SKILL.md` | Pre-condition đăng nhập: `I.loginViaAPI()` + `I.setAuthCookies()` |

#### Chi tiết nhanh

**`ai-test-generation`**
- Input: scenario (bắt buộc), HTML (tùy chọn)
- Output: Page Object, `*_test.ts`, bảng mapping selector (tùy chọn)
- Convention: extend `BasePage`, tag scenario, `waitForElement` cho dynamic content

**`csv-to-test-scenario`**
- Map cột CSV: `Test Case ID`, `Scenario Name`, `Preconditions`, `Test Steps`, `Assertions/Validation`
- Output lưu tại `docs/scenarios/<feature>.md`
- Giữ nguyên tiếng Nhật; không sinh selector hay code automation

**`html-to-selectors`**
- Thứ tự ưu tiên selector: `[data-testid]` > `#id` > `[name]` > `label[for]` > XPath
- Đánh dấu `⚠️` khi chỉ còn XPath

**`auth-setup`**
- Dùng `testUsers` từ `tests/data/test.data.ts`
- Không dùng khi scenario test luồng login UI hoặc login thất bại

### Skills caveman (`.agents/skills/`)

Bộ skill từ [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman), quản lý qua `skills-lock.json`. Tối ưu token khi làm việc lâu với AI.

| Skill | Mục đích | Trigger |
|-------|----------|---------|
| **caveman** | Giao tiếp ngắn gọn (~75% ít token hơn), giữ độ chính xác kỹ thuật | `caveman mode`, `/caveman` |
| **cavecrew** | Hướng dẫn delegate subagent (investigator/builder/reviewer) với output nén | `use cavecrew`, `delegate to subagent` |
| **caveman-commit** | Sinh commit message Conventional Commits ngắn gọn | `write a commit`, `/caveman-commit` |
| **caveman-review** | Review PR/diff — mỗi comment một dòng: vị trí, vấn đề, fix | `review this PR`, `/caveman-review` |
| **caveman-compress** | Nén file memory (CLAUDE.md, todos) sang caveman format | `/caveman-compress FILEPATH` |
| **caveman-help** | Bảng tra cứu nhanh tất cả caveman commands/skills | `/caveman-help` |
| **caveman-stats** | Hiển thị token usage thực tế của session | `/caveman-stats` |

---

## Commands

Command là file markdown trong `.claude/commands/`, gọi từ **Command Palette** trong Cursor/Claude Code.

### Luồng automation test

```mermaid
flowchart LR
    A[generate-test-scenario] --> B[generate-spec]
    B --> C[run-test]
    C -->|fail| D[fix-rerun]
    C -->|pass| E[report]
    G[generate] --> B
    G --> C
    G --> D
```

| Command | File | Mô tả | Khi dùng |
|---------|------|-------|----------|
| **Generate Test Scenario** | `generate-test-scenario.md` | CSV → markdown scenario (`docs/scenarios/`) | Có file CSV test case export |
| **Generate Spec** | `generate-spec.md` | Chỉ sinh Page Object + test file | Đã có scenario, chưa cần chạy test |
| **Run Test** | `run-test.md` | Chạy test (file / tag / all) | Đã có spec, cần verify pass/fail |
| **Fix Rerun** | `fix-rerun.md` | Phân tích log fail → sửa code → chạy lại (tối đa 2 chu kỳ fix) | Test vừa fail |
| **Generate** | `generate.md` | Full flow: generate-spec → run-test → fix-rerun nếu fail | Một lệnh xử lý hết từ scenario |
| **Report** | `report.md` | Generate + mở Allure report | Sau khi chạy test, cần xem báo cáo |

### Chi tiết từng command

#### `generate-test-scenario`
- Skill: `csv-to-test-scenario`
- Template: `docs/test-scenario-template.md`
- Ví dụ CSV: `docs/example.csv`, `docs/csv/register.csv`
- Output: `docs/scenarios/<feature>.md`

#### `generate-spec`
- Agent: `automation-test-spec`
- Skills: `ai-test-generation`, `html-to-selectors`, `auth-setup`
- Không chạy test

#### `run-test`
- Chạy `bash enviroment.sh` trước (setup Node 20 + Playwright)
- Lệnh chạy:
  - File: `npx codeceptjs run tests/e2e/features/<feature>/<feature>_test.ts`
  - Tag: `npm run test:tag @<tag>`
  - All: `npm test`

#### `fix-rerun`
- Phân tích: selector sai, timeout, assertion, thiếu step
- Sửa theo `ai-automation-test.mdc`
- Tối đa 3 lần chạy (1 lần đầu + 2 chu kỳ fix)

#### `generate`
- Gộp `generate-spec` → `run-test` → `fix-rerun` (nếu fail)
- Dùng khi muốn end-to-end từ scenario đến test pass

#### `report`
- Kiểm tra `./allure-results/` không rỗng
- `npm run allure:generate` → `npm run allure:open`

---

## Rules

Rule (`.mdc`) là convention áp dụng tự động khi AI làm việc với file khớp `globs`.

| Rule | File | Globs | Nội dung chính |
|------|------|-------|----------------|
| **AI Automation Test** | `.claude/rules/ai-automation-test.mdc` | `tests/e2e/**/*.ts` | Cấu trúc Page Object, test file; map action/assertion; locator priority; tag; đa ngôn ngữ (JP) |
| **Test Data Convention** | `.claude/rules/test-data-convention.mdc` | `tests/**/*.ts` | Dữ liệu test tập trung tại `tests/data/test.data.ts`; env vars; không hardcode credential |

### `ai-automation-test.mdc` — điểm chính

- **Page Object:** `tests/e2e/pages/<feature>.page.ts`, extend `BasePage`
- **Test file:** `tests/e2e/features/<feature>/<feature>_test.ts`
- **Locator:** private, camelCase; ưu tiên `data-testid` > `#id` > `[name]` > `label[for]` > XPath
- **Dynamic content:** `waitForElement` 5–10s trước khi tương tác
- **Assertion:** dùng đúng text hiển thị (kể cả tiếng Nhật)
- **Page mới:** cập nhật `codecept.conf.ts` + `steps.d.ts`

### `test-data-convention.mdc` — điểm chính

- Import: `import { testUsers } from '../../data/test.data'`
- Account chuẩn: `testUsers.qc`, `testUsers.qcUsername`
- Pattern: `process.env.X || 'fallback'`
- Không lưu selector, URL, expected text trong test data

---

## Cấu trúc thư mục

```
.claude/
├── agents/
│   └── automation-test-spec.md    # Agent sinh test spec
├── commands/
│   ├── generate.md                # Full flow
│   ├── generate-spec.md           # Chỉ sinh code
│   ├── generate-test-scenario.md  # CSV → scenario
│   ├── run-test.md                # Chạy test
│   ├── fix-rerun.md               # Sửa + chạy lại
│   └── report.md                  # Allure report
├── rules/
│   ├── ai-automation-test.mdc     # Convention E2E code
│   └── test-data-convention.mdc   # Convention test data
└── skills/
    ├── ai-test-generation/
    ├── auth-setup/
    ├── csv-to-test-scenario/
    └── html-to-selectors/

.agents/
└── skills/                        # Caveman skills (token optimization)
    ├── caveman/
    ├── cavecrew/
    ├── caveman-commit/
    ├── caveman-compress/
    ├── caveman-help/
    ├── caveman-review/
    └── caveman-stats/
```

---

## Workflow gợi ý

### Từ CSV đến test chạy pass

1. `Generate Test Scenario` — chuyển `docs/csv/*.csv` → `docs/scenarios/*.md`
2. (Tùy chọn) Thêm HTML snapshot vào `docs/page-snapshots/`
3. `Generate` hoặc `Generate Spec` — sinh Page Object + test
4. `Run Test` — verify
5. Nếu fail → `Fix Rerun`
6. `Report` — xem Allure

### Chỉ cập nhật code test

1. Sửa scenario hoặc paste vào chat
2. `Generate Spec`
3. `Run Test`

---

## Tham chiếu liên quan

| Tài liệu | Mô tả |
|----------|--------|
| [AI-WORKFLOW.md](AI-WORKFLOW.md) | Workflow 3 bước QC ↔ AI |
| [test-scenario-template.md](test-scenario-template.md) | Template viết scenario |
| [scenario-template.yaml](scenario-template.yaml) | Template YAML (alternative) |
| [page-snapshots/](page-snapshots/) | HTML snapshot cho selector mapping |
| [README.md](../README.md) | Cài đặt dự án và chạy test |
