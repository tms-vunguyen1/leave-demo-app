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
8. [Model cho agent, command, skill](#model-cho-agent-command-skill)
9. [Cấu trúc thư mục](#cấu-trúc-thư-mục)
10. [Page Snapshot (HTML)](#page-snapshot-html)
11. [Roadmap](#roadmap)
12. [Lưu ý](#lưu-ý)
13. [Tham chiếu](#tham-chiếu)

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
    subgraph Advisor [Agent test-advisor — pipeline tự động]
        VPC[docs/test-viewpoint.md]
        PROPOSAL[docs/requirements/KEY/test-proposal.md]
        GEN[requirement-to-test-scenario]
        COV[docs/requirements/KEY/coverage-report.md]
    end
    VPC --> PROPOSAL
    REQ -->|skill test-proposal| PROPOSAL
    PROPOSAL -->|dòng đã tick| GEN
    DIFF --> GEN
    GEN --> MD
    MD -->|skill ac-coverage-report + npm run coverage:ac| COV

    subgraph Resync [Cập nhật khi spec đổi]
        EPIC[Epic / issue scope]
        EPIC -->|sync-scenario| GAP[scenario-gap-report / sync-gap-report]
        GAP -->|QC duyệt| AP[apply-scenario-sync]
        AP --> MD
    end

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
2. AI lấy requirement bằng `redmine-requirement-reader`, clone và diff FE bằng `pull-project-source`, rồi giao cho agent `test-advisor` chạy pipeline ở mục 1e: đề xuất kiểm thử, sinh scenario (AC-first, code chỉ để xác nhận), rà scenario và đo độ phủ AC.
3. Kết quả gồm `docs/requirements/<ISSUE-KEY>/requirement.md`, `test-proposal.md`, `coverage-report.md` và `docs/scenarios/<feature>.md`. Mỗi case trong scenario có confidence tag, và cuối file có section `## ⚠️ Implementation Mismatches` nếu requirement và code lệch nhau.
4. Command **dừng lại ở đây** để QC rà soát, không tự chạy tiếp Bước 3.

**1c. QC viết tay** (khi cả hai cách trên không áp dụng được)

- Dùng [template chuẩn](test-scenario-template.md), lưu vào `docs/scenarios/<feature>.md` hoặc paste trực tiếp vào chat khi chạy `Generate Spec`

**1d. Spec đổi / Redmine lỗi thời — Sync Scenario (theo epic hoặc từng issue)**

Dùng khi khách đổi spec mà ticket Redmine cũ không cập nhật, hoặc trước khi sửa lại bộ automation sau một epic.

1. (Tuỳ chọn) Ghi thay đổi offline: `docs/requirements/<ISSUE-KEY>/spec-delta.md` hoặc sửa tay `requirement.md` — xem [scenario-sync-gap-template.md](scenario-sync-gap-template.md).
2. Chạy command **Sync Scenario** với scope **epic** hoặc **issue key** + chọn **requirement authority** (`redmine-refresh` | `local-requirement` | `spec-delta` | `pasted`).
3. QC đọc gap report (ý nghĩa gap code / sync status: [scenario-sync-reference.md](scenario-sync-reference.md)):
   - Per issue: `docs/requirements/<ISSUE-KEY>/scenario-gap-report.md`
   - Epic: `docs/requirements/<EPIC-KEY>/sync-gap-report.md`
4. QC đánh dấu mục duyệt trong file gap → command **Apply Scenario Sync** (chỉ cập nhật `docs/scenarios/`).
5. **Review Scenario** → **Check Coverage** (scenario ↔ code) → mới **Generate Spec** / sửa test.

**Lưu ý:** `check-coverage` / agent `coverage-checker` **không** so requirement ↔ scenario — chỉ scenario ↔ `*_test.ts`. Bước 1d bổ sung lớp đối chiếu requirement trước khi đụng automation.

**1e. Test Advisor — phân tích requirement trước, đo độ phủ AC sau** (thiết kế: [specs/test-advisor.md](specs/test-advisor.md))

Đầu vào luôn là `docs/requirements/<KEY>/requirement.md`. Mỗi AC trong file mang một ID ổn định (`AC-1`, `AC-2`, …), không bao giờ đánh lại. `<KEY>` là issue key Redmine; với scenario viết tay hoặc từ CSV thì `<KEY>` là mã module, và QC tự tạo `requirement.md` theo cùng định dạng.

Agent `test-advisor` chạy toàn bộ luồng dưới đây mà không dừng chờ QC duyệt. Command **Generate Scenario from Requirement** (1b) gọi agent này sau khi lấy requirement và mã nguồn.

1. **Đề xuất kiểm thử** (skill `test-proposal`): đối chiếu các item mà AC đụng tới với bộ viewpoint dùng chung [test-viewpoint.md](test-viewpoint.md), rồi ghi `docs/requirements/<KEY>/test-proposal.md`. File gồm phạm vi, các TC đề xuất `P-xxx` và các điểm chưa rõ `Q-xx`. Nếu requirement không có AC tường minh, skill tách AC từ Description và gắn nhãn `[derived]`; AC này được tính vào tỷ lệ ngay, nhãn chỉ cho biết nguồn gốc. AI tự tick `[x]` mọi dòng không phụ thuộc câu hỏi còn mở; dòng phụ thuộc thì để `[ ]` kèm `(chờ Q-xx)`.
2. **Kiểm tra tất định:** `npm run validate:naming` kiểm `test-proposal.md` (AC và VP phải tồn tại, mỗi dòng chỉ một Viewpoint Type). Nếu có lỗi, AI tự sửa tối đa hai lần.
3. **Sinh scenario** (skill `requirement-to-test-scenario`): chỉ sinh TC cho các dòng đã tick, ghi hai dòng `**Covers:**` / `**Viewpoint:**` dưới tiêu đề TC và điền bảng `Đối chiếu P → TC`. Sau đó AI chạy lại `validate:naming` (tự sửa tối đa hai lần) và rà scenario theo checklist của `scenario-reviewer`.
4. **Đo độ phủ** (skill `ac-coverage-report`) → `docs/requirements/<KEY>/coverage-report.md`. Tỷ lệ AC đã bao phủ, AC chưa có TC, AC do AI tách từ mô tả, TC thiếu theo đề xuất và cặp TC nghi trùng đều do script `npm run coverage:ac -- <KEY>` tính, nên chạy lại cho cùng kết quả. AI chỉ bổ sung các mục gắn nhãn "đề xuất". Nếu còn TC thiếu theo đề xuất, AI bổ sung một lần vào scenario vừa sinh. Giai đoạn này chưa chặn CI theo tỷ lệ.
5. **Báo cáo cuối** gồm số liệu, các câu hỏi còn mở, các dòng đang chờ và các đề xuất của AI.

Trước khi làm gì, agent kiểm tra KEY đã có TC trong `docs/scenarios/` chưa rồi rẽ nhánh:

- **Chưa có TC:** chạy đủ luồng đề xuất → scenario → coverage như trên.
- **Đã có TC:** không cần có sẵn `test-proposal.md`. Agent gán AC-ID nếu requirement còn thiếu, thêm dòng `**Covers:**` cho TC cũ khi xác định rõ TC đó kiểm AC nào, rồi tạo (hoặc cập nhật) `test-proposal.md` với bảng đối chiếu điền sẵn các TC đã có, và khi chạy lại sau khi QC đã review `test-proposal.md` thì thêm (append) TC cho các hàng đã duyệt `[x]` mà chưa có TC (lần chạy tạo proposal không append), cuối cùng đo coverage. Chỉ có hai thay đổi agent được làm trên scenario có sẵn: thêm dòng `**Covers:**` và append TC mới ở cuối file (không sửa, xóa hay gộp TC cũ); mọi thay đổi đều được liệt kê trong báo cáo để QC kiểm tra. AC chưa có TC mà không có hàng đề xuất nào vẫn bổ sung qua **Sync Scenario** (luồng 1d).

Pipeline chỉ dừng sớm khi không có requirement, requirement không có cả AC lẫn Description, hoặc lỗi tất định vẫn còn sau số lần tự sửa. Command **Test Advisor** (`/test-advisor <KEY>`) chạy agent này khi `requirement.md` đã có sẵn; **Generate Scenario from Requirement** lấy requirement từ Redmine trước rồi mới chạy agent.

QC vẫn có thể can thiệp bằng tay vào `test-proposal.md` bất cứ lúc nào: bỏ tick một dòng để hoãn, gạch `~~P-xxx~~ (QC bỏ: <lý do>)` để bỏ hẳn, hoặc điền `Trả lời:` cho câu hỏi. Lần chạy sau giữ nguyên các chỉnh sửa này. Muốn chạy riêng từng bước thì dùng command **Test Advisor — Proposal** hoặc **Test Advisor — Coverage**. Với scenario viết tay hoặc từ CSV (1a, 1c), có thể chạy **Test Advisor — Coverage** ở cuối khi đã có `requirement.md`.

`npm run validate:naming` báo lỗi khi AC-ID trong `Covers` hoặc VP-ID trong `Viewpoint` không tồn tại. Nó chỉ cảnh báo khi TC thiếu `Covers`, khi KEY chưa có `requirement.md`, hoặc khi `requirement.md` chưa có AC-ID, nên scenario cũ và dự án không commit `docs/requirements/` vẫn qua CI.

### Bước 3: AI sinh Automation Code

Dùng chung cho cả 3 cách ở Bước 2 — chỉ cần `docs/scenarios/<feature>.md` đã có (đã được QC rà soát nếu sinh từ Redmine).

- Command **Review Scenario**: danh sách kiểm tra đánh giá scenario trước khi sinh code (khuyến nghị sau Redmine/CSV)
- Command **Generate Spec**: chỉ tạo/cập nhật Page Object + test file, không chạy test
- Command **Validate Spec**: kiểm tra ESLint + TypeScript trước khi chạy test
- Command **Check Coverage**: đối chiếu **scenario markdown** với test file (bước, assertion, traceability) — không thay thế Sync Scenario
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
- [ ] Đã gắn tag theo quy ước: `@<slug>`, `@role-<roleKey>` (khi test đăng nhập bằng role), `@TC-<ID>`, `@smoke` / `@regression`. Xem [test-naming-convention.md](test-naming-convention.md)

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
| **Mục đích** | So sánh **scenario markdown** với test file — độ phủ bước/assertion, test mồ côi, traceability (không so requirement ↔ scenario) |
| **Khi dùng** | Command `check-coverage`; sau `apply-scenario-sync` + `review-scenario`; sau `generate-spec`; trước khi merge PR |

**Đầu ra:** Kết luận (✅ / ⚠️ / ❌), bảng độ phủ, khoảng trống, test mồ côi, tóm tắt traceability TMS. Không tự sửa test trừ khi QC yêu cầu.

### `test-advisor`

| | |
|---|---|
| **File** | `.claude/agents/test-advisor.md` |
| **Mục đích** | Kiểm tra KEY đã có TC chưa rồi rẽ nhánh: chưa có thì điều phối requirement → đề xuất kiểm thử → scenario → độ phủ AC, đã có thì gán AC-ID còn thiếu, thêm `**Covers:**` cho TC cũ, tạo hoặc cập nhật `test-proposal.md` đối chiếu với TC đã có rồi đo độ phủ AC (skill `test-proposal`, `requirement-to-test-scenario`, `ac-coverage-report`), tự sửa lỗi tất định và chỉ dừng theo luật dừng. Agent không chứa định dạng hay thuật toán: định dạng nằm ở rule `requirement-scenario-convention.md`, cách làm nằm ở các skill |
| **Khi dùng** | Command `test-advisor` (khi `requirement.md` đã có trong repo) hoặc `generate-scenario-from-requirement` (lấy requirement từ Redmine trước), hoặc khi QC muốn chạy trọn luồng Test Advisor cho một KEY |

**Nguyên tắc:** mọi con số do script tính. AI chỉ phán đoán hai mục là TC thiếu Viewpoint Type và kết luận cặp TC trùng, và luôn gắn nhãn "đề xuất". Agent không dùng con số ví dụ của bộ viewpoint, không sửa scenario nào ngoài scenario vừa sinh trong lượt chạy (ngoại lệ duy nhất: thêm dòng `**Covers:**` còn thiếu cho TC cũ), và không đánh lại AC-ID hay P-xxx. Chỉnh sửa tay của QC trong `test-proposal.md` luôn được giữ.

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
| **test-proposal** | `test-proposal/SKILL.md` | Requirement + bộ viewpoint → `docs/requirements/<KEY>/test-proposal.md`: gán AC-ID, tách AC `[derived]`, phạm vi, dòng `P-xxx` tự tick, câu hỏi `Q-xx`; chạy lại thì cập nhật và giữ chỉnh sửa của QC |
| **ac-coverage-report** | `ac-coverage-report/SKILL.md` | Chạy `npm run coverage:ac -- <KEY> --json` một lần và ghi `coverage-report.md`; số liệu lấy nguyên từ script, AI chỉ thêm mục "đề xuất" |
| **sync-scenario** | `sync-scenario/SKILL.md` | So requirement (Redmine / local / spec-delta) với scenario hiện có → gap report; **không** sửa scenario đến khi QC duyệt; hỗ trợ scope epic |
| **git-workflow** | `git-workflow/SKILL.md` | Quy ước branch (`feature/<ISSUE-KEY>`) và commit (`feat(<ISSUE-KEY>): ...`) khi làm việc gắn issue Redmine |
| **setup-project** | `setup-project/SKILL.md` | Phỏng vấn QC để cấu hình base template cho từng dự án |
| **test-management-sync** | `test-management-sync/SKILL.md` | Quy ước liên kết test ↔ TestRail/Jira/Redmine qua case ID và tag |
| **fix-rerun-workflow** | `fix-rerun-workflow/SKILL.md` | Workflow phiên làm việc sau khi test E2E fail; gồm cả chính sách STOP/ALLOW (chỉ nạp khi gọi fix-rerun) |
| **evidence** | `evidence/SKILL.md` | Quay bằng chứng vận hành cho người xem (reviewer, khách hàng, UAT) từ chính các test E2E: mp4, screenshot, runbook cho từng TC bằng `npm run evidence -- @tag` |
| **fail-test-report** | `fail-test-report/SKILL.md` | Sau khi chạy nhiều test: gom các TC lỗi từ Allure hoặc file log vào `output/fail-reports/latest.md`, kèm loại lỗi dự đoán, đánh dấu test chập chờn (flaky) và link scenario |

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
- **Role:** `auth.roles` (tên role + `usernameEnv` / `passwordEnv`, hoặc `accounts: [...]` để mỗi worker/job một tài khoản; giá trị chỉ trong `.env`). Chạy song song kiểm tra đủ tài khoản trước khi mở trình duyệt; test dùng role phải gắn tag `@role-<roleKey>`. Test không chạy song song được tách sang đợt nối tiếp (`exclusive`, `auth.accountRules`, `e2e.serialTestCases`; lệnh `test:parallel`/`test:serial`). Xem `docs/specs/multi-account-parallel.md`
- **Cache session:** `auth.sessionCache` → lưu Playwright `storageState` tại `output/auth-storage/<role>@<tên biến username>.json` (mỗi role và tài khoản một file, gitignored); API `I.ensureRoleSession(roleKey)` / `I.loginAsRole(roleKey)`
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
- Sai cấu hình được bắt sớm bởi `npm run validate:config` (nằm trong `validate:spec`); sai quy ước đặt tên thì bị `npm run validate:naming` chặn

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

**`sync-scenario`**
- Đầu vào: epic hoặc issue key + **requirement authority** (QC chọn: Redmine refresh, `requirement.md` local, `spec-delta.md`, hoặc AC dán chat)
- Đầu ra: `docs/requirements/<ISSUE-KEY>/scenario-gap-report.md` hoặc `docs/requirements/<EPIC-KEY>/sync-gap-report.md` (template: [scenario-sync-gap-template.md](scenario-sync-gap-template.md))
- **Mã gap & sync status:** 10 gap code (`UNCOVERED_AC`, `CHANGED_BEHAVIOR`, `MISSING_REQUIREMENT`, …) và 4 giá trị sync status (`✅ in sync` · `⚠️ drift (non-blocking)` · `❌ drift (blocking automation)` · `⛔ not assessed`) — ý nghĩa, mức độ, hành động: [scenario-sync-reference.md](scenario-sync-reference.md)
- Không ghi `docs/scenarios/` hay test trong bước compare; cập nhật scenario qua command **Apply Scenario Sync** sau khi QC đánh dấu duyệt
- Chạy lại khi gap report đã có đánh dấu của QC: ghi ra file mới kèm ngày, **không** ghi đè quyết định cũ
- Nếu đề xuất xoá/đổi số `TC-…` mà `testManagement.linkTagToCaseId: true`: gap report liệt kê file test đang gắn `@TC-<ID>` để QC biết tag sẽ thành mồ côi
- Sau sync đã apply: **Review Scenario** → **Check Coverage** → **generate-spec**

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

**`fail-test-report`**
- Dùng sau `run-test` / `npm test` khi cần xem tất cả TC lỗi ở một chỗ, trước khi sửa hàng loạt bằng fix-rerun hoặc trước khi báo QC
- Chạy `npm run report:fail` (script `scripts/generate-fail-report.js`). Nếu không còn `allure-results` thì dùng `--log <file>`: script đọc đoạn `-- FAILURES:` trong log nên cần log của lần chạy `npm test --steps`. Khi có `--log` thì log được ưu tiên hơn `allure-results`
- Kết quả: `output/fail-reports/latest.md` và một bản lưu theo thời gian chạy (giữ 20 bản); `npm run clean` không xoá `output/fail-reports/`
- Một TC chạy nhiều lần (chạy nhiều cấu hình, chạy song song, chạy lại) được gộp thành một dòng `Fail/Lần chạy`; nếu có lần đạt thì gắn `⚠️ flaky`. Một dòng có nhiều loại lỗi thì lấy mức xử lý **nghiêm nhất**
- Script không sửa test, chỉ gợi ý nên dừng lại hay được sửa (STOP/ALLOW) theo cách phân loại của `fix-rerun-workflow`. Loại lỗi chỉ được đoán từ nội dung thông báo lỗi (trace chứa đường dẫn file, dễ làm đoán sai), nên AI phải kiểm tra lại trước khi kết luận
- Unit test của script: `tests/unit/fail-report.test.ts` (`npm run test:unit`)
- Có trong danh sách command: **fail-test-report**

**`evidence`**
- Dùng khi cần gửi bằng chứng cho người xem (reviewer, khách hàng, UAT), không phải để debug lỗi. Các bước lấy từ chính test E2E, không phải viết thêm script
- Chạy `npm run evidence -- @<tag>` (một tag, giống `test:tag`). Chỉ khi chạy lệnh này mới ghi hình; `npm test` và CI không đổi. Cần cài `ffmpeg` (thiếu thì lệnh dừng ngay và báo cách cài)
- Kết quả trong `output/evidence/` (không bị `npm run clean` xoá): `index.md` tổng hợp, và mỗi TC một thư mục `<slug>/<TC-ID>/` gồm `<TC-ID>.mp4`, các ảnh `NN-*.png`, `<TC-ID>-runbook.md`. Quay lại cùng một TC thì ghi đè. TC lỗi vẫn có bằng chứng, đánh dấu FAIL
- Mỗi lần gọi method của Page Object là một bước trong timeline. `I.say('...')` đặt tên bước thay cho tên tự sinh. Ảnh chụp ở cuối mỗi nhóm bước và sau mỗi `I.see*` / `I.waitFor*`
- Video có con trỏ chuột giả và vòng ripple khi click (có cả trong ảnh, hỗ trợ iframe). Trước mỗi bước `click`, `fillField`, `selectOption`, `checkOption`… con trỏ được rê tới phần tử và chờ lướt xong rồi mới thao tác; riêng ô nhập (`fillField`, `appendField`, `clearField`) còn được click vào trước khi gõ. `selectOption`, `attachFile`, `checkOption` chỉ rê tới, không click, vì click sẽ mở dropdown/hộp chọn file hoặc đảo trạng thái ô tick
- Che dữ liệu nhạy cảm: ô password luôn được làm mờ; thêm selector khác vào `project.config.yaml` → `evidence.maskSelectors` (làm mờ cả trong video lẫn ảnh). Ngôn ngữ phần chữ cố định của runbook: `evidence.language` (`vi` | `en`)
- Code: `config/evidence/` (plugin CodeceptJS, bật bằng `EVIDENCE=1`); `BasePage` bọc các method của Page Object chỉ khi bật. Unit test: `tests/unit/evidence.test.ts`
- Giới hạn: mốc thời gian tính từ lúc test bắt đầu nên có thể lệch vài trăm mili-giây so với video; nhãn của bước thô `I.*` có thể chứa tham số (URL, locator) nên chỉ quay trên dữ liệu giả — giá trị gõ vào ô nhập (`fillField`, `type`…) thì luôn bị bỏ khỏi nhãn
- Có trong danh sách command: **evidence**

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
    RD[generate-scenario-from-requirement] -.agent test-advisor: đề xuất → scenario → coverage.-> B
    TA[test-advisor] -.agent test-advisor: rẽ nhánh theo KEY đã có TC chưa.-> B
    TAP[test-advisor-proposal] -.chạy riêng.-> A
    R[review-scenario] --> TAC[test-advisor-coverage]
    TAC --> B
    SYN[sync-scenario] -.QC duyệt gap.-> APS[apply-scenario-sync]
    APS --> R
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
| **Test Advisor — Proposal** | `test-advisor-proposal.md` | Skill `test-proposal`: requirement + bộ viewpoint → `docs/requirements/<KEY>/test-proposal.md` (TC đề xuất tự tick, điểm chưa rõ); chạy lại thì cập nhật và giữ chỉnh sửa của QC | Chạy riêng bước đề xuất, ví dụ sau khi QC trả lời câu hỏi |
| **Generate Test Scenario** | `generate-test-scenario.md` | CSV → markdown scenario (`docs/scenarios/`) | Có file CSV test case export |
| **Generate Scenario from Requirement** | `generate-scenario-from-requirement.md` | Redmine issue + mã nguồn FE → agent `test-advisor` chạy trọn pipeline: `test-proposal.md` → scenario (`docs/scenarios/`) → `coverage-report.md`; dừng trước khi sinh code để QC rà soát | Có issue key Redmine, không cần CSV |
| **Sync Scenario** | `sync-scenario.md` | Requirement ↔ scenario hiện có → gap report (epic hoặc issue); không sửa scenario | Spec đổi, Redmine stale, trước khi cập nhật automation theo epic |
| **Apply Scenario Sync** | `apply-scenario-sync.md` | Áp thay đổi đã QC duyệt từ gap report vào `docs/scenarios/` | Sau khi QC duyệt file gap |
| **Review Scenario** | `review-scenario.md` | Danh sách kiểm tra đánh giá scenario trước khi sinh code | Sau sinh scenario (Redmine/CSV) hoặc trước generate-spec |
| **Test Advisor** | `test-advisor.md` | Agent `test-advisor`: tự nhận biết KEY đã có TC chưa; chưa có thì đề xuất → scenario → coverage, đã có thì gán Covers cho TC cũ, đối chiếu với đề xuất rồi đo coverage | Đã có `requirement.md` trong repo (Redmine lấy trước đó, CSV, viết tay) |
| **Test Advisor — Coverage** | `test-advisor-coverage.md` | Skill `ac-coverage-report` (`npm run coverage:ac` + mục "đề xuất") → `coverage-report.md` (tỷ lệ AC đã bao phủ, AC chưa có TC, TC thiếu, TC trùng) | Đo lại sau khi scenario đổi, hoặc cuối luồng CSV/viết tay khi đã có `requirement.md` |
| **Generate Spec** | `generate-spec.md` | Chỉ sinh Page Object + test file | Đã có scenario đã rà soát |
| **Validate Spec** | `validate-spec.md` | ESLint + `tsc --noEmit` trên `tests/` | Sau generate-spec, trước run-test |
| **Check Coverage** | `check-coverage.md` | Đối chiếu scenario với test file (bước, assertion, traceability) | Sau generate-spec, trước merge |
| **Run Test** | `run-test.md` | Chạy test (file / tag / all) | Đã có spec + coverage OK |
| **Fix Rerun** | `fix-rerun.md` + skill `fix-rerun-workflow` | Kích hoạt workflow sửa lỗi; các bước và chính sách STOP/ALLOW ở skill | Test vừa fail |
| **Generate** | `generate.md` | Luồng đầy đủ: generate-spec → validate-spec → check-coverage → run-test → fix-rerun nếu fail | Một lệnh xử lý hết từ scenario |
| **Report** | `report.md` | Generate + mở Allure report | Sau khi chạy test, cần xem báo cáo |
| **Fail Test Report** | `fail-test-report.md` + skill `fail-test-report` | Gom các TC lỗi vào một file markdown, kèm loại lỗi, đánh dấu flaky và link scenario | Sau khi chạy nhiều test, trước fix-rerun hoặc khi báo QC |
| **Evidence** | `evidence.md` + skill `evidence` | Quay mp4 + screenshot + runbook cho từng TC từ test E2E, để gửi reviewer / khách hàng / UAT | Cần bằng chứng cho PR, nghiệm thu hoặc bàn giao |
| **Create Branch** | `create-branch.md` | Tạo branch `feature/<ISSUE-KEY>` (hoặc `feature/<description>`) | Bắt đầu làm 1 issue/task |
| **Commit** | `commit.md` | Commit theo format `feat(<ISSUE-KEY>): ...` (hoặc Conventional Commits thông thường) | Sau khi có thay đổi cần commit |

### Chi tiết từng command

#### `init-project`
- Skill: `setup-project`
- Đầu vào: câu trả lời QC qua phỏng vấn theo nhóm (không cần file đính kèm)
- Đầu ra: `project.config.yaml`, `.env`, `.env.sample`, `tests/helpers/auth/`, `tests/data/test.data.ts`, section "Thông tin dự án" trong `docs/AI-CONFIG.md`, `README.md` — chỉ ghi sau khi QC xác nhận preview
- Chạy 1 lần sau khi clone base repo; có thể chạy lại để cấu hình lại

#### `sync-scenario`
- Skill: `sync-scenario`
- Template: `docs/scenario-sync-gap-template.md` · chú giải mã/trạng thái: `docs/scenario-sync-reference.md`
- Đầu vào: epic/issue key + requirement authority; danh sách issue con (nếu Redmine không liệt kê được epic)
- Đầu ra: gap report — **không** sửa scenario/test
- Tiếp theo: QC duyệt → **Apply Scenario Sync** → **Review Scenario** → **Check Coverage**

#### `apply-scenario-sync`
- Skill: `sync-scenario` (Phase B) + rule `requirement-scenario-convention.md`
- Đầu vào: đường dẫn gap report + mục QC đã duyệt (`[x]` hoặc `APPROVE:`)
- **Bảng quyết định (decision table)** theo mã gap: trong file command (`.claude/commands/apply-scenario-sync.md`); ý nghĩa & mức độ từng mã cho QC: [scenario-sync-reference.md](scenario-sync-reference.md)
- Đầu ra: `docs/scenarios/*.md` cập nhật; ghi chú ngắn trong gap report
- Không chạy test / không generate-spec tự động

#### `generate-scenario-from-requirement`
- Skills: `redmine-requirement-reader` → `pull-project-source`, sau đó agent `test-advisor` (skill `test-proposal` → `requirement-to-test-scenario` → `ac-coverage-report`)
- Đầu vào: Redmine issue key + repo key/URL app (chỉ cần URL lần đầu cho mỗi repo — cache tại `.app-under-test/<repo-key>/`)
- Đầu ra: `docs/requirements/<ISSUE-KEY>/requirement.md` và `coverage-report.md`; `test-proposal.md`; khi KEY chưa có TC thì có thêm `docs/scenarios/<feature>.md`. Khi KEY đã có TC, agent thêm dòng `**Covers:**` còn thiếu và append TC cho hàng đã duyệt chưa có TC vào scenario; AC không có hàng đề xuất được bổ sung qua **Sync Scenario**
- **Không** tự chạy tiếp `generate-spec`/`generate`; scenario đã được rà theo checklist của `scenario-reviewer` trong pipeline

#### `review-scenario`
- Agent: `scenario-reviewer`
- Đầu vào: `docs/scenarios/<feature>.md`
- Đầu ra: báo cáo review (kết luận, blocker, cảnh báo) — không sửa file trừ khi QC yêu cầu

#### `test-advisor-proposal`
- Skill: `test-proposal`; bộ viewpoint: `docs/test-viewpoint.md`
- Đầu vào: `<KEY>`, có thể kèm danh sách màn hình/chức năng và `repoKey` nếu cần đọc source để xác định loại thành phần
- Đầu ra: `docs/requirements/<KEY>/test-proposal.md`; AC-ID được gán hoặc tách (`[derived]`) trong `requirement.md`
- Không sửa `docs/scenarios/`. Nếu scenario đã được sinh, thay đổi phải đi qua **Sync Scenario**

#### `test-advisor`
- Agent: `test-advisor`, rẽ nhánh theo kết quả `npm run coverage:ac -- <KEY> --json`
- Đầu vào: `<KEY>` đã có `docs/requirements/<KEY>/requirement.md`; nếu chưa có thì command dừng và hướng QC sang **Generate Scenario from Requirement**
- Đầu ra: KEY chưa có TC → `test-proposal.md`, `docs/scenarios/<feature>.md`, `coverage-report.md`; KEY đã có TC → `test-proposal.md` (tạo mới nếu chưa có, bảng đối chiếu điền sẵn TC đã có) và `coverage-report.md`, kèm AC-ID được gán nếu còn thiếu và dòng `**Covers:**` thêm vào TC cũ
- Không sửa scenario có sẵn, trừ việc thêm dòng `**Covers:**` còn thiếu và append TC cho hàng đã duyệt chưa có TC; không sửa, xóa hay gộp TC cũ. AC không có hàng đề xuất được bổ sung qua **Sync Scenario**

#### `test-advisor-coverage`
- Skill: `ac-coverage-report` (chạy `npm run coverage:ac -- <KEY> --json` một lần)
- Đầu ra: `docs/requirements/<KEY>/coverage-report.md`. Khi không có `requirement.md` hoặc `requirement.md` chưa có AC-ID thì báo "không có nguồn AC"; khi mọi AC đều bị gạch thì báo "không có AC còn hiệu lực" — không bao giờ ra 0% hay 100%
- Không sửa TC; bước tiếp theo lấy nguyên văn `nextStep` trong JSON của `coverage:ac` (suy ra từ trạng thái)

#### `generate-test-scenario`
- Skill: `csv-to-test-scenario`
- Template: `docs/test-scenario-template.md`
- Ví dụ CSV: `docs/example.csv`, `docs/csv/sample-register.csv`
- Ví dụ scenario: `docs/test-naming-convention.md` §8
- Đầu ra: `docs/scenarios/<feature>.md` (thư mục được tạo khi có scenario đầu tiên — repo base chưa commit scenario mẫu)

#### `generate-spec`
- Agent: `automation-test-spec`
- Skills: `html-to-selectors`, `auth-setup`
- Không chạy test

#### `validate-spec`
- Chạy `npm run validate:spec` (= `lint` + `typecheck` + `validate:config` + `validate:naming` + `validate:ai-models`); `validate:naming` kiểm thêm `Covers` / `Viewpoint` của Test Advisor
- Sửa lỗi theo `.claude/rules/ai-automation-test.md` trước khi chạy E2E

#### `check-coverage`
- Agent: `coverage-checker`
- Skill: `test-management-sync` (traceability)
- Đầu vào: `docs/scenarios/<feature>.md` + `tests/e2e/features/<feature>/<feature>_test.ts`
- Đầu ra: báo cáo độ phủ (kết luận, khoảng trống, test mồ côi)
- **Phạm vi:** scenario ↔ automation only. Requirement ↔ scenario: **Sync Scenario** trước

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

#### `fail-test-report`
- Skill: `fail-test-report`
- Chạy `npm run report:fail` rồi đọc `output/fail-reports/latest.md`; khi trả lời thì bổ sung thông tin của scenario tương ứng
- Không sửa test; với mỗi TC lỗi thì gợi ý chạy **fix-rerun**, nói rõ case nào nghi là flaky

#### `evidence`
- Skill: `evidence`
- Kiểm tra đã cài `ffmpeg`, chạy `npm run evidence -- @<tag>`, rồi báo đường dẫn chính xác của `output/evidence/index.md` cùng mp4 + runbook của từng TC, nói rõ TC nào FAIL
- Không sửa test, không commit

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
| **Requirement + Source Scenario Convention** | `.claude/rules/requirement-scenario-convention.md` | `docs/scenarios/**/*.md`, `docs/requirements/**/requirement.md`, `test-proposal.md`, `coverage-report.md`, gap report, `spec-delta.md` | Format `docs/requirements/<ISSUE-KEY>/requirement.md`; comment traceability + `TC-<ISSUE-KEY>-NNN` + confidence tag mỗi Test Case + mismatch gom vào section riêng cuối file; quy tắc git/Redmine chỉ đọc |
| **Test naming (Allure)** | `.claude/rules/test-naming-convention.md` | `docs/scenarios/**/*.md`, `tests/e2e/**/*.ts` | Tên thư mục feature, tên `Feature` theo role và chức năng, tên Scenario bắt đầu bằng `TC-<ID>:`, tag `@<slug>` / `@role-*`. Chi tiết: [docs/test-naming-convention.md](test-naming-convention.md) |

### `ai-automation-test.md` — điểm chính

- **Page Object:** `tests/e2e/pages/<feature>.page.ts`, extend `BasePage`
- **Test file:** `tests/e2e/features/<feature>/<feature>_test.ts`
- **Locator:** private, camelCase; ưu tiên `data-testid` > `#id` > `[name]` > `label[for]` > XPath
- **Dynamic content:** `waitForElement` 5–10s trước khi tương tác
- **Assertion:** dùng đúng text hiển thị (kể cả tiếng Nhật)
- **Page mới:** cập nhật `codecept.conf.ts` + `steps.d.ts`

### `requirement-scenario-convention.md` — điểm chính

- Rule áp dụng cho cả gap report và spec delta (`docs/requirements/**/*gap-report*.md`, `docs/requirements/**/spec-delta.md`): bước compare chỉ ghi gap report, không sửa `docs/scenarios/`; scenario chỉ đổi qua **Apply Scenario Sync** với mục QC đã duyệt (`[x]` hoặc `APPROVE:`) — mã gap: [scenario-sync-reference.md](scenario-sync-reference.md)
- `docs/requirements/<ISSUE-KEY>/requirement.md`: tên thư mục = issue key, tên file luôn là `requirement.md`, thứ tự section cố định, không tự chế AC
- `docs/scenarios/*.md` (nguồn Redmine): sinh **AC-first** (Phase 1 viết từ requirement, chưa đọc code) rồi mới đọc code để xác nhận (Phase 1.5) — code không bao giờ đổi lại Steps/Expected Result, chỉ nâng confidence tag
- Mỗi Test Case gắn đúng 1 confidence tag trong `[...]` sau ID: `[AC]`, `[AC — needs source confirmation]`, `[AC+Code-confirmed]`, `[Code-inferred]` (Phase 2)
- AC trong `requirement.md` mang ID ổn định `AC-n`, không đánh lại; AC bị bỏ được gạch kèm lý do; AC `[derived]` (do skill `test-proposal` tách) được tính ngay, nhãn chỉ để biết nguồn gốc; QC thấy sai thì gạch
- Dưới tiêu đề mỗi Test Case: `**Covers:** AC-n` (bắt buộc với TC sinh từ AC, `—` nếu không) và `**Viewpoint:** VP-xxx (<Type>)` (tuỳ chọn, bắt buộc với Phase 2 — thay cho category bracket cũ)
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

## Model cho agent, command, skill

Mỗi agent, command và skill trong `.claude/` đều khai báo `model:` trong frontmatter. Chỉ dùng **`haiku`** hoặc **`sonnet`**, không để trống, không dùng `inherit`, để mỗi lần gọi trực tiếp đều chạy đúng model đã chọn thay vì model của phiên (có thể là model đắt hơn). Các lượt gõ tay và skill do AI tự nạp vẫn chạy theo model của phiên, nên `.claude/settings.json` đặt `"model": "sonnet"` làm model mặc định của phiên cho repo này (ghi đè settings cá nhân; ai cần vẫn đổi được bằng `/model` hoặc `--model`). Rule không khai báo model vì Claude Code chỉ đọc trường `paths` của rule.

Cách Claude Code áp dụng `model:` (theo [tài liệu skills](https://code.claude.com/docs/en/skills.md), [sub-agents](https://code.claude.com/docs/en/sub-agents.md) và đã chạy thử trên Claude Code 2.1.333):

- **Command / skill:** chỉ có tác dụng trong **đúng lượt QC gõ `/tên`**; lượt sau phiên quay lại model cũ. Khi AI tự nạp skill giữa chừng, phiên giữ nguyên model đang chạy. Vì vậy model của skill là model dùng khi QC gõ trực tiếp `/tên-skill`.
- **Agent:** có tác dụng khi agent được gọi qua Agent tool (chạy như subagent).
- Cách áp dụng trên giống nhau ở giao diện tương tác, chế độ `claude -p`, plan mode và auto mode (đã chạy thử cả bốn). Theo tài liệu, nếu tổ chức giới hạn model (`availableModels`) mà model khai báo bị chặn, Claude Code bỏ qua `model:` và chạy bằng model của phiên.
- **Lưu ý khi resume:** nếu `claude --resume` một phiên mà lượt cuối là command/skill `haiku`, **mọi lượt sau trong phiên resume đều chạy `haiku`**; thanh trạng thái hiện Haiku. Cách xử lý: resume kèm `--model sonnet` (ví dụ `claude --resume <id> --model sonnet`). Tránh gõ `/model sonnet` để sửa, vì lệnh này lưu sonnet thành model mặc định trong settings cá nhân, ảnh hưởng cả các repo khác.

| Model | Dùng cho | Danh sách |
|-------|----------|-----------|
| **haiku** | Chỉ chạy lệnh/script rồi báo kết quả, hoặc làm theo quy ước có sẵn | Command: `run-test`, `report`, `commit`, `create-branch`, `evidence` · Skill: `clean-html-snapshot`, `html-to-outline`, `git-workflow`, `evidence` |
| **sonnet** | Sinh/sửa code hoặc scenario, phân tích, đối chiếu, phỏng vấn QC | Toàn bộ 4 agent và các command, skill còn lại |

Nguyên tắc khi thêm hoặc đổi file:

- Chọn `haiku` chỉ khi việc đó là chạy lệnh/script rồi báo kết quả, hoặc làm theo quy ước có sẵn; còn lại dùng `sonnet`.
- **Command chạy agent trực tiếp trong lượt của nó** (`generate-spec`, `check-coverage`, `review-scenario`, `generate`, `generate-scenario-from-requirement`) nên phải có model bằng hoặc cao hơn agent nó gọi.
- `npm run validate:ai-models` (nằm trong `validate:spec`) chặn file thiếu `model:`, dùng giá trị khác `haiku`/`sonnet`, hoặc command yếu hơn agent nó chạy. Chỉ cách viết tường minh mới được tính: chữ `agent` đứng trước tên đặt trong backtick.

Skill bên thứ ba trong `.agents/skills/` (caveman) do `skills-lock.json` quản lý nên không nằm trong phạm vi này.

---

## Cấu trúc thư mục

```
.claude/
├── agents/
│   ├── automation-test-spec.md
│   ├── scenario-reviewer.md
│   ├── coverage-checker.md
│   └── test-advisor.md                       # Test Advisor: điều phối pipeline đề xuất → scenario → coverage
├── commands/
│   ├── init-project.md
│   ├── review-scenario.md
│   ├── check-coverage.md
│   ├── validate-spec.md
│   ├── generate.md                           # Luồng đầy đủ
│   ├── generate-spec.md                      # Chỉ sinh code
│   ├── generate-test-scenario.md             # CSV → scenario
│   ├── generate-scenario-from-requirement.md # Redmine + mã nguồn FE → scenario
│   ├── sync-scenario.md                    # Requirement ↔ scenario → gap report
│   ├── apply-scenario-sync.md              # QC duyệt → cập nhật scenario
│   ├── test-advisor-proposal.md              # Skill test-proposal → test-proposal.md
│   ├── test-advisor.md                       # Điểm vào: rẽ nhánh theo KEY đã có TC chưa (agent test-advisor)
│   ├── test-advisor-coverage.md              # Skill ac-coverage-report → coverage-report.md
│   ├── run-test.md                           # Chạy test
│   ├── fix-rerun.md                          # Sửa + chạy lại
│   ├── report.md                             # Báo cáo Allure
│   ├── fail-test-report.md                   # Tóm tắt các TC lỗi (markdown)
│   ├── evidence.md                           # Bằng chứng mp4 + ảnh + runbook cho người xem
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
    ├── test-proposal/
    ├── ac-coverage-report/
    ├── sync-scenario/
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
├── helpers/coverage/acCoverage.ts # Tính độ phủ AC cho Test Advisor (npm run coverage:ac)
├── visual/baselines/              # Baseline ảnh chụp màn hình đã duyệt
├── e2e/pages/sample-register.page.ts
└── e2e/features/sample-register/

docs/
├── AI-CONFIG.md
├── test-scenario-template.md
├── requirements/                  # requirement.md, test-proposal.md, coverage-report.md, scenario-gap-report, spec-delta (epic: sync-gap-report)
├── test-viewpoint.md              # Bộ Test Viewpoint dùng chung (Test Advisor) — không sửa theo dự án
├── scenario-sync-gap-template.md  # Cấu trúc báo cáo Sync Scenario
├── scenario-sync-reference.md     # Chú giải gap code / sync status / authority (Sync Scenario)
├── scenarios/                     # Scenario markdown đã sinh (chưa có trong repo base); mẫu: test-naming-convention.md §8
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
| **2 — Cổng chất lượng** | ✅ Hoàn thành | scenario-reviewer, coverage-checker, **sync-scenario** (requirement ↔ scenario), phân loại lỗi fix-rerun, CI chặn bằng `validate:spec` + `check:def`; scenario gắn `@manual` / `@skip` / `@example` mặc định không chạy ở mọi lệnh test |
| **3 — Mở rộng quy mô** | ✅ Hoàn thành | Manifest đa repo, chiến lược auth (SSO), `auth.roles` + cache session theo role (`storageState`), bộ nạp cấu hình |
| **4 — Mở rộng tính năng** | ✅ Hoàn thành | Visual helper (`@visual`), skill sync TMS, test case Phase 2 trong scenario |
| **5 — Trưởng thành** | ⏳ Kế hoạch | So sánh pixel Percy/Applitools, TMS API sync tự động, registry framework Angular/Svelte |

**CI:** `.github/workflows/ci.yml` gồm job `validate` (lint + tsc) và job `test` (smoke / `test:ci`). Mọi lệnh chạy test đều tự bỏ qua scenario gắn `@manual` / `@skip` / `@example`; phần xử lý nằm ở `config/e2eRunProfile.ts`. Video và trace Playwright luôn được ghi, nhưng mặc định chỉ giữ lại file của test lỗi (`project.config.yaml` → `e2e.retainArtifactsOnFailureOnly`).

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
| [test-viewpoint.md](test-viewpoint.md) | Bộ Test Viewpoint dùng chung (sáu Viewpoint Type) cho Test Advisor; con số trong đó chỉ là ví dụ |
| [specs/test-advisor.md](specs/test-advisor.md) | Thiết kế Test Advisor và lý do của định dạng `test-proposal.md`, `Covers` / `Viewpoint`, báo cáo coverage; bản định dạng áp dụng nằm ở rule `requirement-scenario-convention.md` |
| [scenario-sync-gap-template.md](scenario-sync-gap-template.md) | Template (cấu trúc) gap report Sync Scenario |
| [scenario-sync-reference.md](scenario-sync-reference.md) | Chú giải mã & trạng thái Sync Scenario: gap code, sync status (report-level), requirement authority, match quality, Gap ID, format dòng duyệt |
| `docs/scenarios/` | Scenario markdown đã sinh (CSV / Redmine / viết tay) — tạo khi có scenario đầu tiên |
| [requirements/](requirements/) | Ví dụ tóm tắt requirement sinh từ Redmine |
| [page-snapshots/](page-snapshots/) | HTML snapshot để map selector |
| [page-outlines/](page-outlines/) | Outline YAML tự sinh + cache từ page-snapshots/ (html-to-outline) |
| [README.md](../README.md) | Cài đặt dự án và chạy test |
