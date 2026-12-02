# AI Automation Test — Tài liệu tổng hợp

Tài liệu duy nhất mô tả toàn bộ workflow AI trong dự án: quy trình sử dụng (dành cho QC), và cấu hình kỹ thuật (agent, skill, command, rule). Thay cho `AI-WORKFLOW.md` và `scenario-template.yaml` (đã gỡ bỏ — xem [Thay đổi so với trước](#thay-đổi-so-với-trước) ở cuối).

## Mục lục

1. [Thông tin dự án](#thông-tin-dự-án)
2. [Tổng quan kiến trúc](#tổng-quan-kiến-trúc)
3. [Quy trình sử dụng](#quy-trình-sử-dụng)
4. [Agents](#agents)
5. [Skills](#skills)
6. [Commands](#commands)
7. [Rules](#rules)
8. [Cấu trúc thư mục](#cấu-trúc-thư-mục)
9. [Page Snapshot (HTML)](#page-snapshot-html)
10. [Roadmap](#roadmap)
11. [Lưu ý](#lưu-ý)
12. [Tham chiếu](#tham-chiếu)

---

## Thông tin dự án

> Cập nhật khi chạy **Init Project**. Giá trị mẫu — thay bằng thông tin dự án thật.

| Trường | Giá trị |
|-------|---------|
| **Dự án** | Automation Testing Base Template |
| **Tiền tố Redmine** | _(chưa cấu hình)_ |
| **App repo mặc định** | `web` (`appsUnderTest.default`) |
| **Chiến lược auth** | `api-cookie` |
| **Role / session cache** | `auth.roles` → `I.ensureRoleSession()`; cache tại `output/auth-storage/` |
| **Ngôn ngữ UI** | `ja` |
| **Manifest** | [`project.config.yaml`](../project.config.yaml) |
| **Bộ nạp cấu hình** | [`config/loadProjectConfig.ts`](../config/loadProjectConfig.ts) |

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
        FE[App repo + branch]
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
    FE -->|pull-project-source| DIFF[git diff có phạm vi]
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
| **Agent** | `.claude/agents/` | Vai trò chuyên gia, quy trình xử lý phức tạp |
| **Skill** | `.claude/skills/`, `.agents/skills/` | Hướng dẫn chi tiết cho từng tác vụ cụ thể |
| **Command** | `.claude/commands/` | Workflow có cấu trúc, gọi từ Command Palette (Claude Code) |
| **Rule** | `.claude/rules/` | Quy ước code, tự áp dụng theo pattern glob file |

---

## Quy trình sử dụng

### Bước 1: Init Project (một lần đầu)

Chạy trước khi làm bất kỳ scenario/test nào — sau khi clone base repo, hoặc khi cần đổi auth flow/môi trường.

1. Chạy command **Init Project** (`.claude/commands/init-project.md`)
2. Trả lời phỏng vấn theo nhóm (định danh dự án, môi trường/URL, auth flow, quy ước, tùy chọn quy trình làm việc, Redmine/MCP) — skill `setup-project` tự bỏ qua câu hỏi nào đã xác định được từ `project.config.yaml`/`.env`/config hiện có
3. Xác nhận preview thay đổi trước khi AI ghi file (`project.config.yaml`, `.env`, `.env.sample`, `tests/helpers/auth/`, `tests/data/test.data.ts`, section "Thông tin dự án" trong tài liệu này)
4. Có thể chạy lại bất cứ lúc nào để cấu hình lại — không bắt buộc chạy lại cho mỗi scenario

### Bước 2: Có Test Scenario

**1a. Từ CSV/Excel export** (cách cũ, vẫn dùng khi QC đã có sẵn CSV)

1. Chuẩn bị CSV theo cột: `Test Case ID`, `Scenario Name`, `Preconditions`, `Test Steps`, `Assertions/Validation`, ... (xem `docs/example.csv`, `docs/csv/sample-register.csv`)
2. Chạy command **Generate Test Scenario** → sinh `docs/scenarios/<feature>.md`

**1b. Từ Redmine requirement + mã nguồn FE** (khi có issue key, không cần CSV)

1. Chạy command **Generate Scenario from Requirement** với issue key (ví dụ `HAIJ-123`) + repo key/URL app (chỉ cần URL lần đầu cho mỗi repo — cache tại `.app-under-test/<repo-key>/`)
2. AI chạy tuần tự 3 skill: `redmine-requirement-reader` (lấy requirement) → `pull-project-source` (clone/diff FE) → `requirement-to-test-scenario` (draft AC-first từ requirement, code chỉ để xác nhận sau)
3. Kết quả: `docs/requirements/<ISSUE-KEY>/requirement.md` + `docs/scenarios/<feature>.md` (mỗi case có confidence tag), kèm section `## ⚠️ Implementation Mismatches` cuối file nếu requirement và code lệch nhau
4. Command **dừng lại ở đây** để QC rà soát — không tự chạy tiếp Bước 3

**1c. QC viết tay** (khi cả hai cách trên không áp dụng được)

- Dùng [template chuẩn](test-scenario-template.md), lưu vào `docs/scenarios/<feature>.md` hoặc paste trực tiếp vào chat khi chạy `Generate Spec`

### Bước 3: AI sinh Automation Code

Dùng chung cho cả 3 cách ở Bước 2 — chỉ cần `docs/scenarios/<feature>.md` đã có (đã được QC rà soát nếu sinh từ Redmine).

- Command **Review Scenario**: danh sách kiểm tra đánh giá scenario trước khi sinh code (khuyến nghị sau Redmine/CSV)
- Command **Generate Spec**: chỉ tạo/cập nhật Page Object + test file, không chạy test
- Command **Validate Spec**: kiểm tra ESLint + TypeScript trước khi chạy test
- Command **Check Coverage**: đối chiếu scenario với test file (bước, assertion, traceability)
- Command **Generate**: luồng đầy đủ — Generate Spec → Validate Spec → Check Coverage → Run Test → Fix Rerun nếu fail

**Tùy chọn: lấy selector chính xác bằng Playwright Codegen**

Khi khó xác định element hoặc trang mới:

1. `npx playwright codegen <WEBSITE_URL>` để ghi lại thao tác trên trình duyệt
2. Copy selector/locator từ recorder
3. Dán vào scenario, hoặc lưu HTML vào `docs/page-snapshots/` (xem [Page Snapshot](#page-snapshot-html)) rồi chỉ đường dẫn cho AI
4. AI dùng skill `html-to-selectors` (bước 0 tự gọi `html-to-outline` để rút gọn HTML thành outline YAML trước khi phân tích) để map element → selector, sau đó agent `automation-test-spec` sinh Page Object + test file

**Đầu ra mong đợi:**
- Page Object mới/cập nhật (`tests/e2e/pages/`)
- Test file `*_test.ts` (`tests/e2e/features/<feature>/`)
- (Tùy chọn) Bảng mapping element → selector

### Bước 4: QC Verify

1. **Rà soát logic:** đọc code, xác nhận luồng khớp scenario (và khớp requirement gốc nếu sinh từ Redmine — đặc biệt phần có cảnh báo mismatch)
2. **Kiểm tra selector:** mapping element → selector đúng (DevTools để so sánh)
3. **Xác minh assertion:** kết quả mong đợi khớp yêu cầu nghiệp vụ
4. **Chạy test:** command **Run Test** (`npm test` hoặc `npm run test:tag @tagName`)
5. Fail → command **Fix Rerun**; **Report** để xem Allure

**Danh sách kiểm tra:**
- [ ] Logic test khớp scenario (và requirement gốc nếu có)
- [ ] Mọi cảnh báo `⚠️ Implementation mismatch` đã được xác nhận với dev/PM
- [ ] Selector map đúng element
- [ ] Assertion khớp kết quả mong đợi
- [ ] Test chạy và pass
- [ ] Đã thêm tag phù hợp (@smoke, @login, ...)

---

## Agents

### `automation-test-spec`

| | |
|---|---|
| **File** | `.claude/agents/automation-test-spec.md` |
| **Mục đích** | Chuyên gia QC Automation — phân tích scenario + HTML, sinh Page Object và test file CodeceptJS + Playwright |
| **Khi dùng** | Command `generate-spec`, `generate`; hoặc khi user cung cấp scenario (Điều kiện tiên quyết, Steps, Expected) |

**Quy trình chính:**

1. Phân tích scenario → map Step → action, Expected → assertion
2. Phân tích HTML (nếu có) → bảng element → selector (skill `html-to-selectors`)
3. Tạo/cập nhật Page Object trong `tests/e2e/pages/`
4. Tạo/cập nhật test file `tests/e2e/features/<feature>/<feature>_test.ts`
5. Điều kiện tiên quyết đăng nhập → skill `auth-setup` (`I.ensureRoleSession('<role>')` theo `auth.roles`)
6. Page mới → cập nhật `codecept.conf.ts` và `steps.d.ts`

**Tuân thủ:** `.claude/rules/ai-automation-test.md`, `.claude/rules/test-data-convention.md`

Agent này chỉ nằm ở Bước 3 (sinh code) — không quan tâm scenario đến từ CSV, Redmine, hay viết tay, vì đầu vào luôn là `docs/scenarios/*.md` cùng một cấu trúc.

### `scenario-reviewer`

| | |
|---|---|
| **File** | `.claude/agents/scenario-reviewer.md` |
| **Mục đích** | Đánh giá scenario markdown — độ đầy đủ, traceability, mức sẵn sàng cho automation |
| **Khi dùng** | Command `review-scenario`; sau khi sinh scenario từ Redmine/CSV; trước `generate-spec` |

**Đầu ra:** Kết luận (✅ / ⚠️ / ❌), blocker, cảnh báo, tóm tắt checklist, bước tiếp theo đề xuất. Không tự sửa scenario trừ khi QC yêu cầu.

### `coverage-checker`

| | |
|---|---|
| **File** | `.claude/agents/coverage-checker.md` |
| **Mục đích** | So sánh scenario markdown với test file — độ phủ bước/assertion, test mồ côi, traceability |
| **Khi dùng** | Command `check-coverage`; sau `generate-spec`; trước khi merge PR |

**Đầu ra:** Kết luận (✅ / ⚠️ / ❌), bảng độ phủ, khoảng trống, test mồ côi, tóm tắt traceability TMS. Không tự sửa test trừ khi QC yêu cầu.

## Skills

### Skills automation test (`.claude/skills/`)

| Skill | File | Khi dùng |
|-------|------|----------|
| **csv-to-test-scenario** | `csv-to-test-scenario/SKILL.md` | Chuyển CSV export sang markdown scenario theo template |
| **html-to-selectors** | `html-to-selectors/SKILL.md` | Parse outline (từ `html-to-outline`) của HTML `docs/page-snapshots/` → bảng element → selector |
| **html-to-outline** | `html-to-outline/SKILL.md` | Rút gọn HTML snapshot thành outline YAML chỉ gồm element tương tác/label/table + attribute cần cho selector (dùng `scripts/html-to-outline.js`); phần tử ẩn được gắn `hidden: true`, không xoá |
| **clean-html-snapshot** | `clean-html-snapshot/SKILL.md` | Lược bớt script/style/comment/head/svg internals khỏi HTML snapshot trước khi commit (dùng `scripts/clean-html-snapshot.js`) — không dùng bởi `html-to-selectors` nữa |
| **auth-setup** | `auth-setup/SKILL.md` | Pre-login: `I.ensureRoleSession()` + cache `storageState` theo role |
| **test-data-seed** | `test-data-seed/SKILL.md` | Seed/cleanup fixture qua API: `testDataSeed` trong manifest, `I.seedTestData()` |
| **redmine-requirement-reader** | `redmine-requirement-reader/SKILL.md` | Lấy issue Redmine (Title/Description/AC/Attachment/Comment/History) qua MCP, tóm tắt thành yêu cầu nghiệp vụ |
| **pull-project-source** | `pull-project-source/SKILL.md` | Clone/pull app repo đang test, checkout branch theo issue, nhận diện framework, git diff có phạm vi (hỗ trợ đa repo qua `appsUnderTest.repos`) |
| **requirement-to-test-scenario** | `requirement-to-test-scenario/SKILL.md` | Sinh Test Scenario AC-first từ Requirement, sau đó mới đọc mã nguồn FE để xác nhận (không dùng HTML); mỗi case có confidence tag, mismatch gom section riêng cuối file |
| **git-workflow** | `git-workflow/SKILL.md` | Quy ước branch (`feature/<ISSUE-KEY>`) và commit (`feat(<ISSUE-KEY>): ...`) khi làm việc gắn issue Redmine |
| **setup-project** | `setup-project/SKILL.md` | Phỏng vấn QC để cấu hình base template cho từng dự án |
| **test-management-sync** | `test-management-sync/SKILL.md` | Quy ước liên kết test ↔ TestRail/Jira/Redmine qua case ID và tag |
| **fix-rerun-workflow** | `fix-rerun-workflow/SKILL.md` | Workflow phiên làm việc sau khi test E2E fail; gồm cả chính sách STOP/ALLOW (chỉ nạp khi gọi fix-rerun) |

#### Chi tiết nhanh

**`csv-to-test-scenario`**
- Ánh xạ cột CSV: `Test Case ID`, `Scenario Name`, `Preconditions`, `Test Steps`, `Assertions/Validation`
- Đầu ra lưu tại `docs/scenarios/<feature>.md`
- Giữ nguyên tiếng Nhật; không sinh selector hay code automation

**`html-to-selectors`**
- Bước 0: gọi `html-to-outline` để có outline YAML (thay vì đọc HTML trực tiếp)
- Mỗi node outline map thẳng 1 dòng bảng: `tag/id/name/testid` đã có sẵn, `label` đã xác nhận
- Thứ tự ưu tiên selector: `[data-testid]` > `#id` > `[name]` > `label[for]` > XPath — `data-testid` hiếm gặp thực tế, chỉ là điểm cộng, không đợi; `#id`/`[name]` mới là lựa chọn phổ biến
- Đánh dấu `⚠️` khi chỉ còn XPath; node có `hidden: true` → ghi chú "cần mở modal/tab trước" trong cột Notes

**`html-to-outline`**
- Dùng `scripts/html-to-outline.js` (cheerio + yaml) — chạy thẳng trên HTML gốc hoặc đã qua `clean-html-snapshot`, không bắt buộc phải clean trước
- Chỉ giữ: input/select/textarea/button/a, heading/label rời, table (tối đa 20 rows) — cùng attribute cần cho selector (`id/name/data-testid/type/required/.../label`)
- Bỏ hẳn `class`, `style` (không ẩn), `data-v-*`, div/span layout thuần (flatten, không giữ shell rỗng)
- Phần tử ẩn (`display:none`/`[hidden]`/`[aria-hidden="true"]`, kể cả kế thừa từ ancestor) → gắn `hidden: true`, **không xoá** — tránh mất field trong modal/tab đóng
- **Lưu + cache:** input từ `docs/page-snapshots/<page>.html` → tự lưu outline tại `docs/page-outlines/<page>.yaml` (commit song song, versioned); nếu file yaml đã có và mới hơn html nguồn → trả thẳng cache, không parse lại; input ad-hoc (path khác, stdin/snippet) chỉ in ra stdout, không lưu file

**`clean-html-snapshot`**
- Dùng `scripts/clean-html-snapshot.js` (cheerio) — `npm run clean:html -- <file>` hoặc pipe qua stdin cho snippet dán trực tiếp
- Chỉ dùng khi cần lưu gọn HTML snapshot để commit; không còn là bước 0 của `html-to-selectors`
- Loại bỏ: `<script>`, `<style>`, comment, `<head>/<meta>/<link>`, nội dung con của `<svg>` — **không xoá phần tử ẩn nữa** (bug cũ: xoá nguyên subtree hidden làm mất field, đã fix — giờ giữ nguyên, việc đánh dấu hidden chuyển sang `html-to-outline`)
- Giữ nguyên cấu trúc/attribute còn lại và text (kể cả tiếng Nhật) — bảo toàn, không rút gọn thêm

**`auth-setup`**
- Đọc chiến lược từ `project.config.yaml` → `auth.strategy` (đồng bộ sang `AUTH_STRATEGY` trong `.env`)
- **Role:** `auth.roles` (tên role + `usernameEnv` / `passwordEnv`; giá trị chỉ trong `.env`)
- **Cache session:** `auth.sessionCache` → lưu Playwright `storageState` tại `output/auth-storage/<role>.json` (gitignored); API `I.ensureRoleSession(roleKey)` / `I.loginAsRole(roleKey)`
- **Phát hiện session đã chết:** `auth.sessionCacheTtlMinutes` (mặc định 60) loại cache theo tuổi; `auth.validatePath` (ví dụ `/api/me`) để chính app xác nhận — chi tiết trong skill `auth-setup`
- **Tái sử dụng session:** cookie + `localStorage` được nạp vào context mà CodeceptJS đã tạo cho test (không restart browser → giữ `emulate`/windowSize, basicAuth, trace, video); state hết hạn/hỏng hoặc `isAuthenticated()` false → xóa và login lại đúng 1 lần; đổi role trong cùng worker thì clear cookie + xóa key `localStorage` của role cũ trước (không trộn session)
- Các chiến lược: `api-cookie` (mặc định), `ui-form`, `sso` (template sẵn, QC tùy chỉnh theo IdP), `none`
- Triển khai: `tests/helpers/auth/strategies/`, `roleSession.ts`, `roleCredentials.ts`, `tests/helpers/auth.helper.ts`
- Không dùng `ensureRoleSession` khi scenario test luồng login UI hoặc login thất bại
- Xóa cache: `npm run auth:clear-cache` (tất cả role) hoặc `npm run auth:clear-cache -- <role>` (một role)

**`test-data-seed`**
- Khai báo `project.config.yaml` → `testDataSeed.entities` (POST create, DELETE `{id}`, `idJsonPath`)
- Payload mặc định: `tests/data/seed.fixtures.ts`; trong test: `I.seedTestData('<entity>', overrides)`
- Helper: `TestDataSeedHelper` (gọi thẳng REST helper, không qua `APIHelper` — xem `codeceptExecutor.ts`); bootstrap/teardown: `config/codeceptBootstrap.ts`, `bootstrapEntities`
- Bật: `testDataSeed.enabled: true` hoặc `TEST_DATA_SEED_ENABLED=true` (tắt mà vẫn gọi seed → báo lỗi, không gọi API)
- Scope dọn dữ liệu: `scenario` (mặc định, sau mỗi case) · `suite` (sau mỗi file) · `run` (cuối lần chạy)
- Dữ liệu `bootstrapEntities` chỉ tạo một lần cho cả lần chạy, kể cả `test:parallel` / `test:responsive`; test lấy id bằng `await I.grabBootstrapSeededId('<entity>')` (mọi method `I.*` đều trả promise)
- Cleanup là best-effort: lỗi xóa chỉ ghi cảnh báo, không làm fail case đã pass
- Ctrl-C / CI timeout: dọn dữ liệu scenario, `bootstrapEntities` và cả dữ liệu worker seed (chạy song song) trong 8s rồi thoát; phần còn sót nằm ở `.test-data-seed-pending/`, xóa bằng `npm run test:cleanup-orphans` (lệnh này tự bỏ qua run đang chạy; `-- --force` để ép)
- Id dữ liệu dùng chung được ghi vào `allure-results/environment.properties` (`testDataSeed.<entity>=<id>`) để xem được trong report
- Sai cấu hình được bắt sớm bởi `npm run validate:config` (nằm trong `validate:spec`)

**`redmine-requirement-reader`**
- Gọi `mcp__redmine__getIssue` (dự phòng `search`); lấy Title/Description/AC/Attachment/History
- Đầu ra lưu tại `docs/requirements/<ISSUE-KEY>/requirement.md`
- Không tự tải attachment trừ khi thật cần; luôn ghi rõ AC là tường minh hay suy ra từ mô tả

**`pull-project-source`**
- Đọc `project.config.yaml` → `appsUnderTest.default`, `appsUnderTest.repos.<key>` (url, diffBaseBranch, pathFilters)
- Clone/pull app repo vào cache `.app-under-test/<repo-key>/` — mỗi repo một thư mục (sẵn sàng đa repo)
- RTK tùy chọn — dự phòng sang `git` thuần khi chưa cài `rtk`
- Route → file: grep bảng route (Vue Router/React Router) hoặc quy ước file-based (Nuxt/Next.js) — không đoán path
- Diff có phạm vi: `git diff origin/<diffBaseBranch>...<branch> --stat`, chỉ lọc theo `pathFilters` của repo key đó
- Không đọc toàn bộ diff/repo/`node_modules`/`dist`/`build`; báo `diffResolved: false` nếu không xác định được branch

**`requirement-to-test-scenario`**
- Đầu vào: tóm tắt Requirement + source diff/danh sách file thay đổi/bản đồ route
- Phase 1: luồng chính (happy-path) + validation trong diff/schema
- Phase 2: negative, permission, boundary, UI có điều kiện — chỉ khi AC hoặc source hỗ trợ rõ
- Kiểm tra cả validation tập trung (import schema/composable), không chỉ attribute inline trong template
- Đầu ra: scenario theo `docs/test-scenario-template.md`, lưu `docs/scenarios/<feature>.md`
- Cảnh báo `⚠️ Implementation mismatch` khi requirement và code mâu thuẫn (không tự chọn bên nào)

**`git-workflow`**
- Có Redmine ID (nhập trực tiếp hoặc phát hiện từ branch `feature/<ISSUE-KEY>`) → branch `feature/<ISSUE-KEY>`, commit `feat(<ISSUE-KEY>): <subject>`
- Không có Redmine ID → branch `feature/<description>`, commit Conventional Commits không scope (`feat`/`fix`/`refactor`/`docs`/`test`/`chore`)
- Không tự bịa Redmine ID; luôn stage file theo tên cụ thể, không `git add -A`/`.`

**`fix-rerun`**
- Dùng khi command `fix-rerun` hoặc bước retry của `generate` sau fail E2E
- Skill: phân loại → gate → sửa → chạy lại → báo cáo
- Cổng STOP/ALLOW, phân loại lỗi, giới hạn số vòng: mục **Policy** trong `SKILL.md` (không lặp lại trong command)
  - **STOP:** sai môi trường, thiếu/sai dữ liệu, sai role sau login đúng, element không xuất hiện sau chờ đủ, **mọi** lệch assertion text/URL/visibility
  - **ALLOW (4 nhóm):** locator cùng element, một vòng tăng wait, login/role theo scenario, thứ tự bước so với `docs/scenarios/*.md`
  - **Thứ tự phân loại:** `environment` → `test-data` → `auth` trước khi sửa selector; tối đa 2 chu kỳ fix+run
- Để ở skill thay vì rule: rule tự nạp mỗi khi đụng `tests/e2e/**`, kể cả lúc viết test mới; skill chỉ nạp khi gọi fix-rerun

**`setup-project`**
- Bước 0 quét `project.config.yaml`/`.env`/`.env.sample`/`test.data.ts`/`auth/`/`config/loadProjectConfig.ts` để không hỏi lại trường đã rõ
- Phỏng vấn theo nhóm (định danh, môi trường, auth flow, quy ước, tùy chọn quy trình làm việc, Redmine/MCP) qua `AskUserQuestion`, tối đa 4 câu/lần
- Luôn preview thay đổi và chờ QC xác nhận trước khi ghi file — không tự ghi thẳng
- Ghi `project.config.yaml` (an toàn khi commit) + đồng bộ khóa auth sang `.env`
- Dọn placeholder mẫu boilerplate khi QC xác nhận không cần
- Ghi memory phần tùy chọn/quy trình QC hay dùng (không lưu giá trị `.env`/code)

**`test-management-sync`**
- Đọc `project.config.yaml` → `testManagement` (provider, caseIdPattern, tagPrefix)
- Quy ước: tag `@C12345` hoặc `@TC-12345` trong Feature; comment `// TMS: C12345` trong test file
- Sau khi sinh test: liệt kê case ID đã liên kết; gợi ý cập nhật TMS thủ công (chưa có API sync tự động)

### Skills caveman (`.agents/skills/`)

Bộ skill từ [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman), quản lý qua `skills-lock.json`. Tối ưu token khi làm việc lâu với AI.

| Skill | Mục đích | Kích hoạt |
|-------|----------|---------|
| **caveman** | Giao tiếp ngắn gọn (~75% ít token hơn), giữ độ chính xác kỹ thuật | `caveman mode`, `/caveman` |
| **cavecrew** | Hướng dẫn ủy quyền subagent (investigator/builder/reviewer) với đầu ra nén | `use cavecrew`, `delegate to subagent` |
| **caveman-commit** | Sinh commit message Conventional Commits ngắn gọn | `write a commit`, `/caveman-commit` |
| **caveman-review** | Review PR/diff — mỗi comment một dòng: vị trí, vấn đề, cách sửa | `review this PR`, `/caveman-review` |
| **caveman-compress** | Nén file memory (CLAUDE.md, todos) sang định dạng caveman | `/caveman-compress FILEPATH` |
| **caveman-help** | Bảng tra cứu nhanh tất cả lệnh/skill caveman | `/caveman-help` |
| **caveman-stats** | Hiển thị mức dùng token thực tế của session | `/caveman-stats` |

---

## Commands

Command là file markdown trong `.claude/commands/`, gọi từ **Command Palette** trong Claude Code.

```mermaid
flowchart LR
    IP[init-project] -.1 lần đầu.-> A
    RD[generate-scenario-from-requirement] -.QC review.-> R[review-scenario]
    R --> B[generate-spec]
    A[generate-test-scenario] --> R
    B --> V[validate-spec]
    V --> CO[check-coverage]
    CO --> C[run-test]
    C -->|fail| D[fix-rerun]
    C -->|pass| E[report]
    G[generate] --> B
    G --> V
    G --> CO
    G --> C
    G --> D
```

| Command | File | Mô tả | Khi dùng |
|---------|------|-------|----------|
| **Init Project** | `init-project.md` | Phỏng vấn QC → cấu hình `project.config.yaml`, `.env`, auth flow, test data cho dự án cụ thể | Sau khi clone base repo, trước khi viết scenario/test đầu tiên |
| **Generate Test Scenario** | `generate-test-scenario.md` | CSV → markdown scenario (`docs/scenarios/`) | Có file CSV test case export |
| **Generate Scenario from Requirement** | `generate-scenario-from-requirement.md` | Redmine issue + mã nguồn FE → markdown scenario (`docs/scenarios/`), dừng lại để QC rà soát | Có issue key Redmine, không cần CSV |
| **Review Scenario** | `review-scenario.md` | Danh sách kiểm tra đánh giá scenario trước khi sinh code | Sau sinh scenario (Redmine/CSV) hoặc trước generate-spec |
| **Generate Spec** | `generate-spec.md` | Chỉ sinh Page Object + test file | Đã có scenario đã rà soát |
| **Validate Spec** | `validate-spec.md` | ESLint + `tsc --noEmit` trên `tests/` | Sau generate-spec, trước run-test |
| **Check Coverage** | `check-coverage.md` | Đối chiếu scenario với test file (bước, assertion, traceability) | Sau generate-spec, trước merge |
| **Run Test** | `run-test.md` | Chạy test (file / tag / all) | Đã có spec + coverage OK |
| **Fix Rerun** | `fix-rerun.md` + skill `fix-rerun-workflow` | Kích hoạt workflow sửa lỗi; các bước và chính sách STOP/ALLOW ở skill | Test vừa fail |
| **Generate** | `generate.md` | Luồng đầy đủ: generate-spec → validate-spec → check-coverage → run-test → fix-rerun nếu fail | Một lệnh xử lý hết từ scenario |
| **Report** | `report.md` | Generate + mở Allure report | Sau khi chạy test, cần xem báo cáo |
| **Create Branch** | `create-branch.md` | Tạo branch `feature/<ISSUE-KEY>` (hoặc `feature/<description>`) | Bắt đầu làm 1 issue/task |
| **Commit** | `commit.md` | Commit theo format `feat(<ISSUE-KEY>): ...` (hoặc Conventional Commits thông thường) | Sau khi có thay đổi cần commit |

### Chi tiết từng command

#### `init-project`
- Skill: `setup-project`
- Đầu vào: câu trả lời QC qua phỏng vấn theo nhóm (không cần file đính kèm)
- Đầu ra: `project.config.yaml`, `.env`, `.env.sample`, `tests/helpers/auth/`, `tests/data/test.data.ts`, section "Thông tin dự án" trong `docs/AI-CONFIG.md`, `README.md` — chỉ ghi sau khi QC xác nhận preview
- Chạy 1 lần sau khi clone base repo; có thể chạy lại để cấu hình lại

#### `generate-scenario-from-requirement`
- Skills: `redmine-requirement-reader` → `pull-project-source` → `requirement-to-test-scenario`
- Đầu vào: Redmine issue key + repo key/URL app (chỉ cần URL lần đầu cho mỗi repo — cache tại `.app-under-test/<repo-key>/`)
- Đầu ra: `docs/requirements/<ISSUE-KEY>/requirement.md` + `docs/scenarios/<feature>.md`
- **Không** tự chạy tiếp `generate-spec`/`generate` — gợi ý **Review Scenario** trước

#### `review-scenario`
- Agent: `scenario-reviewer`
- Đầu vào: `docs/scenarios/<feature>.md`
- Đầu ra: báo cáo review (kết luận, blocker, cảnh báo) — không sửa file trừ khi QC yêu cầu

#### `generate-test-scenario`
- Skill: `csv-to-test-scenario`
- Template: `docs/test-scenario-template.md`
- Ví dụ CSV: `docs/example.csv`, `docs/csv/sample-register.csv`
- Ví dụ scenario: `docs/scenarios/sample-register.md`
- Đầu ra: `docs/scenarios/<feature>.md`

#### `generate-spec`
- Agent: `automation-test-spec`
- Skills: `html-to-selectors`, `auth-setup`
- Không chạy test

#### `validate-spec`
- Chạy `npm run validate:spec` (= `npm run lint` + `npm run typecheck`)
- Sửa lỗi theo `.claude/rules/ai-automation-test.md` trước khi chạy E2E

#### `check-coverage`
- Agent: `coverage-checker`
- Skill: `test-management-sync` (traceability)
- Đầu vào: `docs/scenarios/<feature>.md` + `tests/e2e/features/<feature>/<feature>_test.ts`
- Đầu ra: báo cáo độ phủ (kết luận, khoảng trống, test mồ côi)

#### `run-test`
- Chạy `bash enviroment.sh` trước (thiết lập Node 20 + Playwright)
- Lệnh chạy:
  - File: `npx codeceptjs run tests/e2e/features/<feature>/<feature>_test.ts`
  - Tag: `npm run test:tag @<tag>`
  - All: `npm test`

#### `fix-rerun`
- Command: chỉ là trigger phiên làm việc — bảo đảm có log fail, nạp skill
- Skill: `fix-rerun-workflow/SKILL.md` (các bước workflow + STOP/ALLOW, phân loại lỗi, báo cáo QC, tối đa 3 lần chạy)
- Code style khi ALLOW: `ai-automation-test.md`

#### `generate`
- Gộp `generate-spec` → `validate-spec` → `check-coverage` → `run-test` → `fix-rerun` (nếu fail)
- Dùng khi muốn chạy đầu cuối từ scenario đến test pass

#### `report`
- Kiểm tra `./allure-results/` không rỗng
- `npm run allure:generate` → `npm run allure:open`

#### `create-branch`
- Skill: `git-workflow`
- Có issue key → `git checkout -b feature/<ISSUE-KEY>`; không có → hỏi description → `feature/<description>`
- Luôn `git status` trước, không chuyển branch nếu có thay đổi chưa commit chưa xác nhận

#### `commit`
- Skill: `git-workflow`
- Redmine ID: nhập trực tiếp → phát hiện từ branch hiện tại → không có
- Thêm file vào staging theo tên cụ thể; commit qua heredoc, không `--no-verify`/`--amend`

---

## Rules

Rule (`.claude/rules/*.md`) là quy ước Claude Code tự nạp khi AI đọc/sửa file khớp `paths` trong frontmatter.

| Rule | File | Paths | Nội dung chính |
|------|------|-------|----------------|
| **AI Automation Test** | `.claude/rules/ai-automation-test.md` | `tests/e2e/**/*.ts` | Cấu trúc Page Object, test file; map action/assertion; locator priority; tag; đa ngôn ngữ (JP) |
| **Test Data Convention** | `.claude/rules/test-data-convention.md` | `tests/**/*.ts` | Dữ liệu test tập trung tại `tests/data/test.data.ts`; biến môi trường; không hardcode credential |
| **Requirement + Source Scenario Convention** | `.claude/rules/requirement-scenario-convention.md` | `docs/scenarios/**/*.md`, `docs/requirements/**/requirement.md` | Format `docs/requirements/<ISSUE-KEY>/requirement.md`; comment traceability + `TC-<ISSUE-KEY>-NNN` + confidence tag mỗi Test Case + mismatch gom vào section riêng cuối file; quy tắc git/Redmine chỉ đọc |

### `ai-automation-test.md` — điểm chính

- **Page Object:** `tests/e2e/pages/<feature>.page.ts`, extend `BasePage`
- **Test file:** `tests/e2e/features/<feature>/<feature>_test.ts`
- **Locator:** private, camelCase; ưu tiên `data-testid` > `#id` > `[name]` > `label[for]` > XPath
- **Dynamic content:** `waitForElement` 5–10s trước khi tương tác
- **Assertion:** dùng đúng text hiển thị (kể cả tiếng Nhật)
- **Page mới:** cập nhật `codecept.conf.ts` + `steps.d.ts`

### `requirement-scenario-convention.md` — điểm chính

- `docs/requirements/<ISSUE-KEY>/requirement.md`: tên thư mục = issue key, tên file luôn là `requirement.md`, thứ tự section cố định, không tự chế AC
- `docs/scenarios/*.md` (nguồn Redmine): sinh **AC-first** (Phase 1 viết từ requirement, chưa đọc code) rồi mới đọc code để xác nhận (Phase 1.5) — code không bao giờ đổi lại Steps/Expected Result, chỉ nâng confidence tag
- Mỗi Test Case gắn đúng 1 confidence tag trong `[...]` sau ID: `[AC]`, `[AC — needs source confirmation]`, `[AC+Code-confirmed]`, `[Code-inferred]` (Phase 2)
- Dòng đầu `<!-- Source: Redmine ... -->`, ID `TC-<ISSUE-KEY>-NNN`
- Mismatch: gom vào 1 section `## ⚠️ Implementation Mismatches` cuối file — `- TC-<ISSUE-KEY>-NNN: requirement nói X, source (<file>) là Y`; không nhét inline dưới Test Case, không đổi Expected Result theo code
- Diff chưa giải quyết: đánh dấu `<!-- Source diff: not resolved ... -->`, mọi Test Case giữ tag `[AC]`
- Git: chỉ clone/checkout vào `.app-under-test/<repo-key>/`; đọc `appsUnderTest.repos` từ `project.config.yaml`; diff luôn `--stat` trước, lọc theo `pathFilters`; RTK tùy chọn (dự phòng `git` thuần)
- Redmine: chỉ dùng tool chỉ đọc (`getIssue`, `search`, `getWikiPage(s)`), không tự tải attachment trừ khi thật cần

### `test-data-convention.md` — điểm chính

- Role khai báo `project.config.yaml` → `auth.roles`; `test.data.ts` build qua `buildTestUsersFromRoles()`
- Import: `import { testUsers } from '../../data/test.data'`
- Account chuẩn: `testUsers.<role>` (ví dụ `testUsers.qc`), `testUsers.qcUsername`
- Giá trị credential: chỉ `.env`; không lưu selector, URL, expected text trong test data

---

## Cấu trúc thư mục

```
.claude/
├── agents/
│   ├── automation-test-spec.md
│   ├── scenario-reviewer.md
│   └── coverage-checker.md
├── commands/
│   ├── init-project.md
│   ├── review-scenario.md
│   ├── check-coverage.md
│   ├── validate-spec.md
│   ├── generate.md                           # Luồng đầy đủ
│   ├── generate-spec.md                      # Chỉ sinh code
│   ├── generate-test-scenario.md             # CSV → scenario
│   ├── generate-scenario-from-requirement.md # Redmine + mã nguồn FE → scenario
│   ├── run-test.md                           # Chạy test
│   ├── fix-rerun.md                          # Sửa + chạy lại
│   ├── report.md                             # Báo cáo Allure
│   ├── create-branch.md                      # Tạo branch feature/<ISSUE-KEY>
│   └── commit.md                             # Commit feat(<ISSUE-KEY>): ...
├── rules/
│   ├── ai-automation-test.md                 # Quy ước code E2E
│   ├── requirement-scenario-convention.md    # Quy ước scenario/requirement từ Redmine
│   └── test-data-convention.md               # Quy ước dữ liệu test
└── skills/
    ├── setup-project/
    ├── auth-setup/
    ├── csv-to-test-scenario/
    ├── html-to-selectors/
    ├── html-to-outline/
    ├── clean-html-snapshot/
    ├── redmine-requirement-reader/
    ├── pull-project-source/
    ├── requirement-to-test-scenario/
    ├── test-management-sync/
    ├── fix-rerun/
    └── git-workflow/

project.config.yaml                # Manifest dự án (an toàn khi commit, không secret)

config/
└── loadProjectConfig.ts           # Bộ nạp runtime + đồng bộ mặc định auth → env

.agents/
└── skills/                        # Skill Caveman (tối ưu token, tùy chọn)
    ├── caveman/
    ├── cavecrew/
    └── ...

tests/
├── helpers/auth/
│   ├── roleSession.ts             # Login 1 lần/role rồi tái sử dụng session
│   ├── sessionCache.ts            # Đọc/ghi/xóa file storageState theo role (ghi atomic)
│   ├── storageState.ts            # Nạp & lưu cookie + localStorage vào context hiện tại
│   ├── browserContext.ts          # Resolve BrowserContext + primitive cookie auth
│   ├── roleCredentials.ts         # auth.roles → env / testUsers
│   └── strategies/                # api-cookie | ui-form | sso | none
├── helpers/auth.helper.ts         # ensureRoleSession, login, clearAuth
├── helpers/visual.helper.ts       # Checkpoint visual (tag `@visual`)
├── visual/baselines/              # Baseline ảnh chụp màn hình đã duyệt
├── e2e/pages/sample-register.page.ts
└── e2e/features/sample-register/

docs/
├── AI-CONFIG.md
├── test-scenario-template.md
├── requirements/
├── scenarios/                     # Ví dụ chuẩn: sample-register.md
├── page-snapshots/
├── page-outlines/                 # Outline YAML tự sinh từ page-snapshots/ (html-to-outline), commit song song
└── csv/sample-register.csv

.mcp.json                          # Redmine MCP (chỉ biến môi trường)
.app-under-test/                   # Cache clone app repo (gitignored, 1 thư mục/repo-key)
```

---

## Page Snapshot (HTML)

`docs/page-snapshots/` lưu HTML/DOM snapshot của các trang để AI map chính xác element → selector khi sinh automation code (skill `html-to-selectors`). Tùy chọn — không bắt buộc nếu QC mô tả element rõ ràng trong scenario, hoặc nếu `requirement-to-test-scenario` đã đọc được đủ thông tin từ mã nguồn FE.

Mỗi lần `html-to-outline` chạy trên 1 file dưới `docs/page-snapshots/<page>.html`, nó tự lưu outline YAML tại `docs/page-outlines/<page>.yaml` — commit file này song song với snapshot. Lần sau chạy lại cùng trang: nếu `.html` chưa đổi (theo mtime), script trả thẳng cache, không parse lại. Chỉ cần re-snapshot (ghi đè `.html`) khi UI đổi để buộc tính lại.

**Cách lấy HTML:**

1. Mở trang cần test trên trình duyệt → F12 → Elements → chuột phải vào form/container chính → Copy → Copy outerHTML
2. Lưu file: `docs/page-snapshots/<tên-trang>.html` (ví dụ: `login.html`, `quick-resume.html`)
3. (Khuyến nghị) Chạy `npm run clean:html -- docs/page-snapshots/<tên-trang>.html` (hoặc skill `clean-html-snapshot`) để lược bớt script/style/comment, giảm dung lượng file commit (không xoá phần tử ẩn)
4. Khi gửi prompt cho AI: chỉ đường dẫn file hoặc dán nội dung vào chat

**Lưu ý:** chỉ lưu HTML cần thiết (form, phần chính), tránh file quá lớn; skill `html-to-selectors` tự gọi `html-to-outline` (bước 0) để rút gọn thành outline trước khi phân tích — chạy trực tiếp trên HTML gốc, không cần `clean:html` trước; `clean:html` chỉ nên chạy thủ công nếu muốn file commit trong git nhẹ hơn; cập nhật snapshot khi UI thay đổi.

---

## Roadmap

| Phase | Trạng thái | Hạng mục |
|-------|------------|----------|
| **1 — Nền tảng** | ✅ Hoàn thành | Pipeline hội tụ scenario, init-project, ví dụ chuẩn, validate-spec, `.app-under-test/` |
| **2 — Cổng chất lượng** | ✅ Hoàn thành | scenario-reviewer, coverage-checker, phân loại lỗi fix-rerun, CI validate + loại trừ `@example` |
| **3 — Mở rộng quy mô** | ✅ Hoàn thành | Manifest đa repo, chiến lược auth (SSO), `auth.roles` + cache session theo role (`storageState`), bộ nạp cấu hình |
| **4 — Mở rộng tính năng** | ✅ Hoàn thành | Visual helper (`@visual`), skill sync TMS, test case Phase 2 trong scenario |
| **5 — Trưởng thành** | ⏳ Kế hoạch | So sánh pixel Percy/Applitools, TMS API sync tự động, registry framework Angular/Svelte |

**CI:** `.github/workflows/ci.yml` — job `validate` (lint+tsc) + job `test` (smoke / test:ci loại trừ `@example`).

---

## Lưu ý

- **Thay đổi selector:** UI đổi có thể làm hỏng selector; QC cần verify kỹ
- **Nội dung động:** Element load chậm cần `waitForElement`; rule AI đã cover trường hợp này
- **Đa ngôn ngữ:** App hỗ trợ tiếng Nhật; dùng đúng text hiển thị trong assertion
- **Lệch requirement-so-với-code:** chỉ là cảnh báo heuristic (so khớp text, không phải AST) — luôn cần người xác nhận, không phải kết luận cuối cùng
- **`.mcp.json` (Redmine):** thành viên nhóm chưa có `REDMINE_API_KEY` vẫn mở project bình thường, chỉ không dùng được command `Generate Scenario from Requirement`

---

## Tham chiếu

| Tài liệu | Mô tả |
|----------|--------|
| [test-scenario-template.md](test-scenario-template.md) | Template viết scenario |
| [scenarios/](scenarios/) | Ví dụ scenario đã sinh (CSV và Redmine) |
| [requirements/](requirements/) | Ví dụ tóm tắt requirement sinh từ Redmine |
| [page-snapshots/](page-snapshots/) | HTML snapshot để map selector |
| [page-outlines/](page-outlines/) | Outline YAML tự sinh + cache từ page-snapshots/ (html-to-outline) |
| [README.md](../README.md) | Cài đặt dự án và chạy test |
