# AI Automation Test — Tài liệu tổng hợp

Tài liệu duy nhất mô tả toàn bộ workflow AI trong dự án: quy trình sử dụng (QC-facing), và cấu hình kỹ thuật (agent, skill, command, rule). Thay cho `AI-WORKFLOW.md` và `scenario-template.yaml` (đã gỡ bỏ — xem [Thay đổi so với trước](#thay-đổi-so-với-trước) ở cuối).

## Mục lục

1. [Tổng quan kiến trúc](#tổng-quan-kiến-trúc)
2. [Quy trình sử dụng](#quy-trình-sử-dụng)
3. [Agents](#agents)
4. [Skills](#skills)
5. [Commands](#commands)
6. [Rules](#rules)
7. [Cấu trúc thư mục](#cấu-trúc-thư-mục)
8. [Page Snapshot (HTML)](#page-snapshot-html)
9. [Lưu ý](#lưu-ý)
10. [Tham chiếu](#tham-chiếu)

---

## Tổng quan kiến trúc

Có **2 lối vào** để có Test Scenario, cả hai đều hội tụ về cùng một artifact (`docs/scenarios/*.md`) nên phần sinh code/chạy test/report phía sau dùng chung, không đổi:

```mermaid
flowchart TB
    subgraph Input_A [Lối vào A — có CSV]
        CSV[CSV test case export]
    end

    subgraph Input_B [Lối vào B — có Redmine issue]
        RD[Redmine issue key]
        FE[FE repo + branch]
    end

    subgraph Config [.claude/]
        CMD[Commands]
        AGT[Agents]
        SKL[Skills]
        RUL[Rules]
    end

    subgraph Output [Đầu ra chung]
        MD[docs/scenarios/*.md]
        PO[Page Object]
        TEST[*_test.ts]
        REPORT[Allure report]
    end

    CSV -->|generate-test-scenario| MD
    RD -->|redmine-requirement-reader| REQ[docs/requirements/ISSUE-KEY/requirement.md]
    FE -->|pull-project-source| DIFF[scoped git diff]
    REQ --> GEN[requirement-to-test-scenario]
    DIFF --> GEN
    GEN --> MD

    HTML[Page snapshot HTML — tùy chọn] --> SKL
    MD -->|generate-spec / generate| AGT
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
| **Command** | `.claude/commands/` | Workflow có cấu trúc, gọi từ Command Palette (Claude Code) |
| **Rule** | `.claude/rules/` | Convention code, tự áp dụng theo glob file |

---

## Quy trình sử dụng

### Bước 1: Setup Project (một lần đầu)

Chạy trước khi làm bất kỳ scenario/test nào — sau khi clone base repo, hoặc khi cần đổi auth flow/môi trường.

1. Chạy command **Setup Project**
2. Trả lời interview theo nhóm (định danh dự án, môi trường/URL, auth flow, quy ước, workflow preference, Redmine/MCP) — skill `setup-project` tự bỏ qua câu hỏi nào đã xác định được từ `.env`/config hiện có
3. Xác nhận preview thay đổi trước khi AI ghi file (`.env`, `.env.sample`, `tests/helpers/auth.helper.ts`, `tests/data/test.data.ts`, `config/environments/*.config.ts`, section "Thông tin dự án" trong tài liệu này)
4. Re-run được bất cứ lúc nào để reconfigure — không bắt buộc chạy lại cho mỗi scenario

### Bước 2: Có Test Scenario

**1a. Từ CSV/Excel export** (cách cũ, vẫn dùng khi QC đã có sẵn CSV)

1. Chuẩn bị CSV theo cột: `Test Case ID`, `Scenario Name`, `Preconditions`, `Test Steps`, `Assertions/Validation`, ... (xem `docs/example.csv`, `docs/csv/register.csv`)
2. Chạy command **Generate Test Scenario** → sinh `docs/scenarios/<feature>.md`

**1b. Từ Redmine requirement + FE source** (khi có issue key, không cần CSV)

1. Chạy command **Generate Scenario from Requirement** với issue key (ví dụ `HAIJ-123`) + repo URL FE (chỉ cần lần đầu, sau đó cache tại `.fe-source/`)
2. AI chạy tuần tự 3 skill: `redmine-requirement-reader` (lấy requirement) → `pull-project-source` (clone/diff FE) → `requirement-to-test-scenario` (merge, sinh scenario)
3. Kết quả: `docs/requirements/<ISSUE-KEY>/requirement.md` + `docs/scenarios/<feature>.md`, kèm cảnh báo `⚠️ Implementation mismatch` nếu requirement và code lệch nhau
4. Command **dừng lại ở đây** để QC review — không tự chạy tiếp Bước 3

**1c. QC viết tay** (khi cả hai cách trên không áp dụng được)

- Dùng [template chuẩn](test-scenario-template.md), lưu vào `docs/scenarios/<feature>.md` hoặc paste trực tiếp vào chat khi chạy `Generate Spec`

### Bước 3: AI sinh Automation Code

Dùng chung cho cả 3 cách ở Bước 2 — chỉ cần `docs/scenarios/<feature>.md` đã có (đã được QC review nếu sinh từ Redmine).

- Command **Generate Spec**: chỉ tạo/cập nhật Page Object + test file, không chạy test
- Command **Generate**: full flow — Generate Spec → Run Test → Fix Rerun nếu fail

**Tùy chọn: lấy selector chính xác bằng Playwright Codegen**

Khi khó xác định element hoặc trang mới:

1. `npx playwright codegen <WEBSITE_URL>` để ghi lại thao tác trên trình duyệt
2. Copy selector/locator từ recorder
3. Dán vào scenario, hoặc lưu HTML vào `docs/page-snapshots/` (xem [Page Snapshot](#page-snapshot-html)) rồi chỉ đường dẫn cho AI
4. AI dùng skill `html-to-selectors` (tự động dọn dẹp HTML trước khi phân tích) để map element → selector, sau đó agent `automation-test-spec` sinh Page Object + test file

**Đầu ra mong đợi:**
- Page Object mới/cập nhật (`tests/e2e/pages/`)
- Test file `*_test.ts` (`tests/e2e/features/<feature>/`)
- (Tùy chọn) Bảng mapping element → selector

### Bước 4: QC Verify

1. **Review logic:** đọc code, xác nhận luồng khớp scenario (và khớp requirement gốc nếu sinh từ Redmine — đặc biệt phần có cảnh báo mismatch)
2. **Kiểm tra selector:** mapping element → selector đúng (DevTools để so sánh)
3. **Xác minh assertion:** kết quả mong đợi khớp yêu cầu nghiệp vụ
4. **Chạy test:** command **Run Test** (`npm test` hoặc `npm run test:tag @tagName`)
5. Fail → command **Fix Rerun**; **Report** để xem Allure

**Checklist:**
- [ ] Logic test khớp scenario (và requirement gốc nếu có)
- [ ] Mọi cảnh báo `⚠️ Implementation mismatch` đã được xác nhận với dev/PM
- [ ] Selector map đúng element
- [ ] Assertion khớp expected result
- [ ] Test chạy và pass
- [ ] Đã thêm tag phù hợp (@smoke, @login, ...)

---

## Agents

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

Agent này chỉ nằm ở Bước 3 (sinh code) — không quan tâm scenario đến từ CSV, Redmine, hay viết tay, vì đầu vào luôn là `docs/scenarios/*.md` cùng một shape.

---

## Skills

### Skills automation test (`.claude/skills/`)

| Skill | File | Khi dùng |
|-------|------|----------|
| **csv-to-test-scenario** | `csv-to-test-scenario/SKILL.md` | Chuyển CSV export sang markdown scenario theo template |
| **html-to-selectors** | `html-to-selectors/SKILL.md` | Parse HTML từ `docs/page-snapshots/` → bảng element → selector |
| **clean-html-snapshot** | `clean-html-snapshot/SKILL.md` | Lược bớt script/style/comment/head/phần tử ẩn/svg internals khỏi HTML snapshot (dùng `scripts/clean-html-snapshot.js`), tự động chạy ở bước 0 của `html-to-selectors` |
| **auth-setup** | `auth-setup/SKILL.md` | Pre-condition đăng nhập: `I.loginViaAPI()` + `I.setAuthCookies()` |
| **redmine-requirement-reader** | `redmine-requirement-reader/SKILL.md` | Lấy issue Redmine (Title/Description/AC/Attachment/Comment/History) qua MCP, tóm tắt thành Business Requirement |
| **pull-project-source** | `pull-project-source/SKILL.md` | Clone/pull FE repo, checkout branch theo issue, detect framework, map route→file, tạo scoped `git diff` (token-cheap) |
| **requirement-to-test-scenario** | `requirement-to-test-scenario/SKILL.md` | Sinh Test Scenario từ Requirement + FE source code (không phải HTML); kèm cảnh báo mismatch requirement-vs-code |
| **git-workflow** | `git-workflow/SKILL.md` | Convention branch (`feature/<ISSUE-KEY>`) và commit (`feat(<ISSUE-KEY>): ...`) khi làm việc gắn với issue Redmine |
| **setup-project** | `setup-project/SKILL.md` | Interview QC để cấu hình base template cho 1 dự án cụ thể: `.env`, auth flow, test data, dọn boilerplate placeholder, ghi nhớ preference |

#### Chi tiết nhanh

**`csv-to-test-scenario`**
- Map cột CSV: `Test Case ID`, `Scenario Name`, `Preconditions`, `Test Steps`, `Assertions/Validation`
- Output lưu tại `docs/scenarios/<feature>.md`
- Giữ nguyên tiếng Nhật; không sinh selector hay code automation

**`html-to-selectors`**
- Bước 0: tự động gọi `clean-html-snapshot` để dọn HTML trước khi phân tích
- Thứ tự ưu tiên selector: `[data-testid]` > `#id` > `[name]` > `label[for]` > XPath — `data-testid` hiếm gặp thực tế, chỉ là bonus, không đợi; `#id`/`[name]` mới là lựa chọn phổ biến
- Đánh dấu `⚠️` khi chỉ còn XPath

**`clean-html-snapshot`**
- Dùng `scripts/clean-html-snapshot.js` (cheerio) — `npm run clean:html -- <file>` hoặc pipe qua stdin cho snippet dán trực tiếp
- Loại bỏ: `<script>`, `<style>`, comment, `<head>/<meta>/<link>`, nội dung con của `<svg>`, phần tử ẩn (`display:none`, `[hidden]`, `[aria-hidden="true"]`)
- Giữ nguyên toàn bộ cấu trúc/attribute còn lại và text (kể cả tiếng Nhật) — conservative, không rút gọn thêm

**`auth-setup`**
- Dùng `testUsers` từ `tests/data/test.data.ts`
- Không dùng khi scenario test luồng login UI hoặc login thất bại

**`redmine-requirement-reader`**
- Gọi `mcp__redmine__getIssue` (fallback `search`); lấy Title/Description/AC/Attachment/History
- Output lưu tại `docs/requirements/<ISSUE-KEY>/requirement.md`
- Không tự tải attachment trừ khi thật cần; luôn ghi rõ AC là explicit hay implicit

**`pull-project-source`**
- Clone/pull FE repo vào cache `.fe-source/<repo-name>/` (không đụng working dir của repo QA)
- Route → file: grep route table (Vue Router/React Router) hoặc file-based convention (Nuxt/Next.js) — không đoán path
- Diff scoped: `git diff origin/main...<branch> --stat`, chỉ lọc `src/pages|views|router|components|app`
- Không đọc full diff/toàn bộ repo/`node_modules`/`dist`/`build`; báo `diffResolved: false` nếu không xác định được branch

**`requirement-to-test-scenario`**
- Input: Requirement summary + source diff/changed files/route map
- Kiểm tra cả validation tập trung (schema/composable import), không chỉ attribute inline trong template
- Output: scenario theo `docs/test-scenario-template.md`, lưu `docs/scenarios/<feature>.md`
- Cảnh báo `⚠️ Implementation mismatch` khi requirement và code mâu thuẫn (không tự chọn bên nào)
- Chỉ sinh happy-path + validation rõ trong diff; chưa mở rộng edge case (Phase 2)

**`git-workflow`**
- Có Redmine ID (input trực tiếp hoặc detect từ branch `feature/<ISSUE-KEY>`) → branch `feature/<ISSUE-KEY>`, commit `feat(<ISSUE-KEY>): <subject>`
- Không có Redmine ID → branch `feature/<description>`, commit Conventional Commit không scope (`feat`/`fix`/`refactor`/`docs`/`test`/`chore`)
- Không tự bịa Redmine ID; luôn stage file theo tên cụ thể, không `git add -A`/`.`

**`setup-project`**
- Bước 0 quét `.env`/`.env.sample`/`test.data.ts`/`auth.helper.ts`/`config/environments/*` để không hỏi lại field đã rõ
- Interview theo nhóm (định danh, môi trường, auth flow, quy ước, workflow preference, Redmine/MCP) qua `AskUserQuestion`, tối đa 4 câu/lần
- Luôn preview thay đổi và chờ QC confirm trước khi ghi file — không tự ghi thẳng
- Dọn boilerplate placeholder (`config/environments/*.config.ts`, `users`/`testData` generic trong `test.data.ts`) khi QC xác nhận không cần
- Ghi memory phần preference/workflow QC hay dùng (không lưu lại giá trị `.env`/code)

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

Command là file markdown trong `.claude/commands/`, gọi từ **Command Palette** trong Claude Code.

```mermaid
flowchart LR
    S[setup-project] -.1 lần đầu.-> A
    RD[generate-scenario-from-requirement] -.QC review.-> B[generate-spec]
    A[generate-test-scenario] --> B
    B --> C[run-test]
    C -->|fail| D[fix-rerun]
    C -->|pass| E[report]
    G[generate] --> B
    G --> C
    G --> D
```

| Command | File | Mô tả | Khi dùng |
|---------|------|-------|----------|
| **Setup Project** | `setup-project.md` | Interview QC → cấu hình `.env`, auth flow, test data cho dự án cụ thể | Sau khi clone base repo, trước khi viết scenario/test đầu tiên |
| **Generate Test Scenario** | `generate-test-scenario.md` | CSV → markdown scenario (`docs/scenarios/`) | Có file CSV test case export |
| **Generate Scenario from Requirement** | `generate-scenario-from-requirement.md` | Redmine issue + FE source → markdown scenario (`docs/scenarios/`), dừng lại để QC review | Có issue key Redmine, không cần CSV |
| **Generate Spec** | `generate-spec.md` | Chỉ sinh Page Object + test file | Đã có scenario, chưa cần chạy test |
| **Run Test** | `run-test.md` | Chạy test (file / tag / all) | Đã có spec, cần verify pass/fail |
| **Fix Rerun** | `fix-rerun.md` | Phân tích log fail → sửa code → chạy lại (tối đa 2 chu kỳ fix) | Test vừa fail |
| **Generate** | `generate.md` | Full flow: generate-spec → run-test → fix-rerun nếu fail | Một lệnh xử lý hết từ scenario |
| **Report** | `report.md` | Generate + mở Allure report | Sau khi chạy test, cần xem báo cáo |
| **Create Branch** | `create-branch.md` | Tạo branch `feature/<ISSUE-KEY>` (hoặc `feature/<description>`) | Bắt đầu làm 1 issue/task |
| **Commit** | `commit.md` | Commit theo format `feat(<ISSUE-KEY>): ...` (hoặc Conventional Commit thường) | Sau khi có thay đổi cần commit |

### Chi tiết từng command

#### `setup-project`
- Skill: `setup-project`
- Input: câu trả lời QC qua interview theo nhóm (không cần file đính kèm)
- Output: `.env`, `.env.sample`, `tests/helpers/auth.helper.ts`, `tests/data/test.data.ts`, `config/environments/*.config.ts`, section "Thông tin dự án" trong `docs/AI-CONFIG.md`, `README.md` — chỉ ghi sau khi QC confirm preview
- Chạy 1 lần sau khi clone base repo; re-run được để reconfigure

#### `generate-scenario-from-requirement`
- Skills: `redmine-requirement-reader` → `pull-project-source` → `requirement-to-test-scenario`
- Input: Redmine issue key + FE repo URL (chỉ cần URL lần đầu, sau đó cache tại `.fe-source/`)
- Output: `docs/requirements/<ISSUE-KEY>/requirement.md` + `docs/scenarios/<feature>.md`
- **Không** tự chạy tiếp `generate-spec`/`generate` — dừng lại để QC review trước khi sinh automation code

#### `generate-test-scenario`
- Skill: `csv-to-test-scenario`
- Template: `docs/test-scenario-template.md`
- Ví dụ CSV: `docs/example.csv`, `docs/csv/register.csv`
- Output: `docs/scenarios/<feature>.md`

#### `generate-spec`
- Agent: `automation-test-spec`
- Skills: `html-to-selectors`, `auth-setup`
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

#### `create-branch`
- Skill: `git-workflow`
- Có issue key → `git checkout -b feature/<ISSUE-KEY>`; không có → hỏi description → `feature/<description>`
- Luôn `git status` trước, không switch branch nếu có uncommitted changes chưa xác nhận

#### `commit`
- Skill: `git-workflow`
- Redmine ID: input trực tiếp → detect từ branch hiện tại → không có
- Stage file theo tên cụ thể; commit qua heredoc, không `--no-verify`/`--amend`

---

## Rules

Rule (`.mdc`) là convention áp dụng tự động khi AI làm việc với file khớp `globs`.

| Rule | File | Globs | Nội dung chính |
|------|------|-------|----------------|
| **AI Automation Test** | `.claude/rules/ai-automation-test.mdc` | `tests/e2e/**/*.ts` | Cấu trúc Page Object, test file; map action/assertion; locator priority; tag; đa ngôn ngữ (JP) |
| **Test Data Convention** | `.claude/rules/test-data-convention.mdc` | `tests/**/*.ts` | Dữ liệu test tập trung tại `tests/data/test.data.ts`; env vars; không hardcode credential |
| **Requirement + Source Scenario Convention** | `.claude/rules/requirement-scenario-convention.mdc` | `docs/scenarios/**/*.md`, `docs/requirements/**/requirement.md` | Format `docs/requirements/<ISSUE-KEY>/requirement.md`; traceability comment + `TC-<ISSUE-KEY>-NNN` + mismatch callout trong scenario; quy tắc git/Redmine access read-only |

### `ai-automation-test.mdc` — điểm chính

- **Page Object:** `tests/e2e/pages/<feature>.page.ts`, extend `BasePage`
- **Test file:** `tests/e2e/features/<feature>/<feature>_test.ts`
- **Locator:** private, camelCase; ưu tiên `data-testid` > `#id` > `[name]` > `label[for]` > XPath
- **Dynamic content:** `waitForElement` 5–10s trước khi tương tác
- **Assertion:** dùng đúng text hiển thị (kể cả tiếng Nhật)
- **Page mới:** cập nhật `codecept.conf.ts` + `steps.d.ts`

### `requirement-scenario-convention.mdc` — điểm chính

- `docs/requirements/<ISSUE-KEY>/requirement.md`: tên folder = issue key, tên file luôn là `requirement.md`, thứ tự section cố định, không tự chế AC
- `docs/scenarios/*.md` (nguồn Redmine): dòng đầu `<!-- Source: Redmine ... -->`, ID `TC-<ISSUE-KEY>-NNN`
- Mismatch: `> ⚠️ Implementation mismatch: ...` ngay dưới Test Case liên quan, không gộp vào Expected Result
- Diff chưa resolve: đánh dấu `<!-- Source diff: not resolved ... -->`
- Git: chỉ clone/checkout vào `.fe-source/`, diff luôn `--stat` trước, filter theo `src/pages|views|router|components|app`
- Redmine: chỉ dùng tool read-only (`getIssue`, `search`, `getWikiPage(s)`), không tự tải attachment trừ khi thật cần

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
│   └── automation-test-spec.md               # Agent sinh test spec
├── commands/
│   ├── setup-project.md                      # Interview cấu hình dự án
│   ├── generate.md                           # Full flow
│   ├── generate-spec.md                      # Chỉ sinh code
│   ├── generate-test-scenario.md             # CSV → scenario
│   ├── generate-scenario-from-requirement.md # Redmine + FE source → scenario
│   ├── run-test.md                           # Chạy test
│   ├── fix-rerun.md                          # Sửa + chạy lại
│   ├── report.md                             # Allure report
│   ├── create-branch.md                      # Tạo branch feature/<ISSUE-KEY>
│   └── commit.md                             # Commit feat(<ISSUE-KEY>): ...
├── rules/
│   ├── ai-automation-test.mdc                # Convention E2E code
│   ├── requirement-scenario-convention.mdc   # Convention scenario/requirement từ Redmine
│   └── test-data-convention.mdc              # Convention test data
└── skills/
    ├── setup-project/
    ├── auth-setup/
    ├── csv-to-test-scenario/
    ├── html-to-selectors/
    ├── clean-html-snapshot/
    ├── redmine-requirement-reader/
    ├── pull-project-source/
    ├── requirement-to-test-scenario/
    └── git-workflow/

.agents/
└── skills/                        # Caveman skills (token optimization)
    ├── caveman/
    ├── cavecrew/
    ├── caveman-commit/
    ├── caveman-compress/
    ├── caveman-help/
    ├── caveman-review/
    └── caveman-stats/

docs/
├── AI-CONFIG.md                   # Tài liệu này — nguồn duy nhất
├── test-scenario-template.md      # Template scenario
├── requirements/                  # Sinh bởi redmine-requirement-reader (<ISSUE-KEY>/requirement.md)
├── scenarios/                     # Sinh bởi cả 2 lối vào (CSV / Redmine) hoặc viết tay
├── page-snapshots/                # HTML snapshot (tùy chọn)
├── csv/, example.csv              # Ví dụ CSV input

.mcp.json                          # Khai báo Redmine MCP server (env-var only, không chứa key thật)
.fe-source/                        # Cache clone FE repo (gitignored, do pull-project-source quản lý)
```

---

## Page Snapshot (HTML)

`docs/page-snapshots/` lưu HTML/DOM snapshot của các trang để AI map chính xác element → selector khi sinh automation code (skill `html-to-selectors`). Tùy chọn — không bắt buộc nếu QC mô tả element rõ ràng trong scenario, hoặc nếu `requirement-to-test-scenario` đã đọc được đủ thông tin từ FE source.

**Cách lấy HTML:**

1. Mở trang cần test trên trình duyệt → F12 → Elements → chuột phải vào form/container chính → Copy → Copy outerHTML
2. Lưu file: `docs/page-snapshots/<tên-trang>.html` (ví dụ: `login.html`, `quick-resume.html`)
3. (Khuyến nghị) Chạy `npm run clean:html -- docs/page-snapshots/<tên-trang>.html` (hoặc skill `clean-html-snapshot`) để lược bớt script/style/comment/phần tử ẩn, giảm dung lượng trước khi commit
4. Khi gửi prompt cho AI: chỉ đường dẫn file hoặc dán nội dung vào chat

**Lưu ý:** chỉ lưu HTML cần thiết (form, phần chính), tránh file quá lớn; skill `html-to-selectors` đã tự động dọn dẹp HTML (bước 0) trước khi phân tích, nhưng nên chạy `clean:html` thủ công trước khi commit để file trong git nhẹ hơn; cập nhật snapshot khi UI thay đổi.

---

## Lưu ý

- **Thay đổi selector:** UI đổi có thể làm hỏng selector; QC cần verify kỹ
- **Nội dung động:** Element load chậm cần `waitForElement`; rule AI đã cover trường hợp này
- **Đa ngôn ngữ:** App hỗ trợ tiếng Nhật; dùng đúng text hiển thị trong assertion
- **Mismatch requirement-vs-code:** chỉ là cảnh báo heuristic (text match, không phải AST) — luôn cần người xác nhận, không phải kết luận cuối cùng
- **`.mcp.json` (Redmine):** teammate chưa có `REDMINE_API_KEY` vẫn mở project bình thường, chỉ không dùng được command `Generate Scenario from Requirement`

---

## Tham chiếu

| Tài liệu | Mô tả |
|----------|--------|
| [test-scenario-template.md](test-scenario-template.md) | Template viết scenario |
| [scenarios/](scenarios/) | Ví dụ scenario đã sinh (CSV và Redmine) |
| [requirements/](requirements/) | Ví dụ requirement summary sinh từ Redmine |
| [page-snapshots/](page-snapshots/) | HTML snapshot cho selector mapping |
| [roadmap.md](roadmap.md) | Tầm nhìn/roadmap ban đầu của hệ thống AI Agent (Phase 1–3, còn phần chưa triển khai) |
| [README.md](../README.md) | Cài đặt dự án và chạy test |
