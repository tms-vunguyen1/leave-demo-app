# Agent E2E Testing với CodeceptJS

Dự án E2E testing sử dụng CodeceptJS + Playwright, hỗ trợ UI/API testing, chạy song song, đa trình duyệt và báo cáo Allure.

## Tính năng

- 🎭 Playwright làm engine test chính
- 🌐 Hỗ trợ test REST API
- 📱 Test responsive với nhiều kích thước viewport
- 🏃‍♂️ Chạy test song song
- 📊 Báo cáo Allure
- 🔄 Tự động retry khi test fail
- 📸 Chụp screenshot khi test fail
- 🎥 Ghi video + trace Playwright; mặc định chỉ giữ lại file của test lỗi (`project.config.yaml` → `e2e.retainArtifactsOnFailureOnly`)
- 🏷️ Scenario gắn tag `@manual` / `@skip` mặc định không được chạy và không hiện trong báo cáo Allure
- 🌍 Hỗ trợ nhiều môi trường
- 🔒 Có sẵn authentication helpers
- 🌱 Seed / cleanup dữ liệu test qua API (`TestDataSeedHelper`, `project.config.yaml` → `testDataSeed`)
- 📝 Hỗ trợ TypeScript
- 🧹 ESLint + Prettier đảm bảo chất lượng code

## Yêu cầu

- macOS hoặc Linux (bash)
- `curl`, `git`
- Homebrew (tùy chọn, macOS — dùng khi cài RTK)

## Cài đặt ban đầu

Chạy lần lượt các bước sau sau khi clone repo.

### 1. Clone repository

```bash
git clone git@github.com:TOMOSIA-VIETNAM/base_agent_automation_test.git
cd base_agent_automation_test
```

### 2. Cài nvm và Node.js 20

Script tự cài [nvm](https://github.com/nvm-sh/nvm) (nếu chưa có), sau đó cài Node 20 và đặt làm mặc định.

```bash
bash install-nvm-node.sh
```

Sau lần cài đầu, mở terminal mới hoặc chạy `source ~/.zshrc` (hoặc `~/.bashrc`).

### 3. Cài dependencies

```bash
npm install
```

Lệnh này cũng kích hoạt git hook `pre-commit` (husky). Clone mới mà chưa chạy `npm install` thì hook không chạy — xem [Kiểm tra trước khi commit](#kiểm-tra-trước-khi-commit).

### 4. Cài Playwright browsers

Script load nvm, chọn Node 20 và cài Playwright kèm system dependencies.

```bash
bash enviroment.sh
```

### 5. Cài RTK (tùy chọn)

[RTK](https://github.com/rtk-ai/rtk) hỗ trợ workflow AI trong dự án. macOS dùng Homebrew nếu có; Linux/macOS không có brew dùng script chính thức.

```bash
bash install-rtk.sh
```

Nếu lệnh `rtk` chưa nhận sau khi cài, chạy `source ~/.zshrc` hoặc mở terminal mới.

### 6. Cấu hình môi trường

Cách khuyến nghị: mở Claude Code, chạy lệnh **Init Project** (`.claude/commands/init-project.md`) — trả lời vài câu hỏi nhóm sẵn (định danh dự án, URL, auth flow...), AI sẽ tự điền `project.config.yaml`, `.env`, wire auth helper, dọn boilerplate placeholder, sau khi bạn xác nhận preview.

Cách thủ công (nếu không dùng Claude Code):

```bash
cp .env.sample .env
```

Chỉnh sửa `.env` theo môi trường test:

```env
WEBSITE_URL=https://example.com
API_URL=https://api.localhost.com
HEADLESS=true
BASIC_AUTH_USERNAME=
BASIC_AUTH_PASSWORD=
TEST_USER_EMAIL=
TEST_USER_PASSWORD=
TEST_USER_USERNAME=
```

**Role đăng nhập:** khai báo trong [`project.config.yaml`](project.config.yaml) → `auth.roles` (chỉ ghi tên biến môi trường, mật khẩu để trong `.env`). Trong test, gọi `await I.ensureRoleSession('qc')` trong `Before()`: mỗi role chỉ đăng nhập một lần, phiên đăng nhập được lưu lại ở `output/auth-storage/` cho các test sau dùng. Muốn xóa phiên đã lưu: `npm run auth:clear-cache`.

**Nhiều tài khoản cho một role (chạy song song):** khai `accounts: [{ usernameEnv, passwordEnv }, ...]` thay cho cặp biến đơn. Mỗi worker của `test:parallel` (hoặc mỗi child của `test:responsive`) dùng một tài khoản riêng của role; phiên lưu ở `output/auth-storage/<role>@<tên biến>.json`. Trước khi mở trình duyệt, lần chạy kiểm tra đủ tài khoản và dừng nếu thiếu (nêu role, số đang có, số cần), nếu hai tài khoản trùng đăng nhập, hoặc nếu thiếu giá trị biến trong `.env`. Role vẫn khai một cặp biến như trước thì dùng chung một tài khoản cho mọi worker (có cảnh báo). Muốn chủ động dùng chung một tài khoản, khai `sharedAccount: true`. Test cần biết role dùng tài khoản nào phải gắn tag `@role-<roleKey>`. Chi tiết: `docs/specs/multi-account-parallel.md`.

### 7. Sinh step definitions

```bash
npm run generate:def
```

### 8. Cấu hình Redmine MCP (tùy chọn — `Generate Scenario from Requirement` / `Sync Scenario`)

Command **Generate Scenario from Requirement** và **Sync Scenario** (khi chọn `redmine-refresh`) cần Redmine MCP trong `.mcp.json` + credential `.env`:

```env
REDMINE_URL=https://redmine.example.com/
REDMINE_API_KEY=
```

Không có credential, Claude Code vẫn mở project được nhưng MCP server `redmine` sẽ không kết nối — chỉ ảnh hưởng các command gọi Redmine. Với spec đổi offline, dùng **Sync Scenario** với `local-requirement` hoặc `spec-delta` (`docs/requirements/<KEY>/spec-delta.md`) mà không cần Redmine.

### Tóm tắt nhanh

```bash
git clone git@github.com:TOMOSIA-VIETNAM/base_agent_automation_test.git
cd base_agent_automation_test
bash install-nvm-node.sh
npm install
bash enviroment.sh
bash install-rtk.sh          # tùy chọn
cp .env.sample .env
npm run generate:def
```

### Script cài đặt

| Script | Mô tả |
|--------|--------|
| `install-nvm-node.sh` | Cài nvm + Node.js 20 |
| `enviroment.sh` | Load nvm, dùng Node 20, cài Playwright `--with-deps` |
| `install-rtk.sh` | Cài RTK (brew trên macOS hoặc curl script) |

**Yêu cầu runtime:** Node.js **20** (khớp CI và `enviroment.sh`).

## Cấu trúc dự án

```
├── config/                 # File cấu hình
├── docs/                   # Tài liệu
│   ├── AI-CONFIG.md       # Tài liệu tổng hợp: workflow + agents/skills/commands/rules
│   ├── test-scenario-template.md  # Template viết scenario
│   ├── scenario-sync-gap-template.md  # Cấu trúc gap report (Sync Scenario)
│   ├── scenario-sync-reference.md     # Chú giải gap code / sync status (Sync Scenario)
│   └── page-snapshots/    # HTML snapshot (tùy chọn)
├── tests/
│   ├── api/               # API tests
│   ├── e2e/
│   │   ├── features/      # Test scenarios
│   │   ├── pages/         # Page objects
│   └── helpers/           # Custom helpers
├── output/                # Artifact sau khi chạy test
├── install-nvm-node.sh    # Cài nvm + Node 20
├── install-rtk.sh         # Cài RTK (tùy chọn)
├── enviroment.sh          # Cài Playwright browsers
└── codecept.conf.ts       # Cấu hình CodeceptJS
```

## Chạy test

### Chạy tất cả test

```bash
npm test
```

### Chạy test headless

```bash
npm run test:headless
```

### Chạy test với UI

```bash
npm run test:ui
```

### Chạy test song song

```bash
npm run test:parallel
```

Test không được chạy song song (đổi dữ liệu dùng chung, sửa chính tài khoản, cần một tài khoản cụ thể) được tách sang **đợt chạy nối tiếp** mà không cần tag mới: khai role `exclusive: true`, hoặc liệt kê mã TC trong `e2e.serialTestCases`, hoặc ghim tài khoản bằng `auth.accountRules` (chọn theo `tc`, `folder` hoặc `role`, và nêu `account` là tên biến username của một tài khoản của role). Khi đó `npm run test:parallel` (đợt 1) bỏ các test này ra, `npm run test:serial` (đợt 2) chỉ chạy chúng với một worker, và `npm run test:batches` chạy lần lượt cả hai. Test khớp một rule dùng đúng tài khoản được chỉ định. Kiểm tra đủ tài khoản được tính riêng cho từng đợt. Chưa khai gì thì đợt 2 rỗng và `test:parallel` chạy như trước. Một lần chạy song song không tách đợt (ví dụ `test:responsive` với nhiều child) mà có test nối tiếp trong số test sẽ chạy thì bị dừng ngay từ đầu, kèm thông báo nêu mã TC và lệnh cần dùng.

Mỗi worker cần một tài khoản riêng của role mà test của nó dùng (xem mục "Nhiều tài khoản cho một role"). Trên CI, mỗi job của ma trận `test` nhận một lát tài khoản (`ACCOUNT_SLICE_INDEX`/`ACCOUNT_SLICE_TOTAL`, xem `.github/workflows/ci.yml`); các job dùng cùng bộ tài khoản chạy lần lượt, kể cả giữa các nhánh và pull request.

### Chạy test responsive (nhiều viewport)

Chạy scenario gắn tag `@responsive` lần lượt ở 3 kích thước viewport (desktop 1920x1080, tablet 768x1024, mobile 375x667) — cấu hình tại `codecept.conf.ts` → `multiple.responsive`.

```bash
npm run test:responsive
```

### Chạy theo tag

Muốn chỉ chạy các scenario có một tag nào đó, ghi tag sau dấu `--`:

```bash
npm run test:tag -- @smoke
npm run test:tag -- @TC-AUTH-001
```

Lệnh này chỉ nhận **một** tag. Muốn kết hợp nhiều tag thì gọi thẳng `npx codeceptjs run --grep "<biểu thức>"`.

### Scenario không chạy mặc định (`@manual`, `@skip`, `@example`)

Scenario gắn một trong ba tag dưới đây sẽ **không được chạy** ở bất kỳ lệnh nào (`npm test`, `test:ci`, `test:tag`, `test:smoke`, `test:api`, `test:responsive`, `test:parallel`) và cũng **không xuất hiện** trong báo cáo Allure:

| Tag | Dùng khi |
|-----|----------|
| `@manual` | Scenario có bước phải làm tay (captcha, OTP, …) |
| `@skip` | Muốn tạm dừng một test |
| `@example` | Scenario mẫu có sẵn trong template |

Hệ thống so đúng nguyên tên tag: `@skip` không ảnh hưởng tới `@skipped`, `@manual` không ảnh hưởng tới `@manual-review`.

Lưu ý: scenario gắn cả `@regression @manual` vẫn bị bỏ qua khi chạy `npm run test:tag -- @regression`. Khi thật sự muốn chạy những scenario này:

```bash
npm run test:tag -- @manual          # chạy riêng các scenario gắn @manual
npm run test:including-excluded      # chạy toàn bộ, kể cả scenario đang bị bỏ qua

# với lệnh smoke / api / responsive thì thêm biến môi trường
CODECEPT_INCLUDE_EXCLUDED_TAGS=1 npm run test:smoke
```

**Muốn tạm dừng một test:** gắn `.tag('@skip')`. Đừng dùng `Scenario.skip()` hay `xScenario()`, vì hai cách này vẫn để lại một dòng "skipped" trong báo cáo Allure; còn gắn tag thì test bị loại ngay từ đầu nên báo cáo không có dòng nào.

**Đổi danh sách tag bị bỏ qua:** sửa `project.config.yaml` → `e2e.excludeTagsByDefault`. Để danh sách rỗng (`excludeTagsByDefault: []`) nghĩa là không bỏ qua tag nào; xoá hẳn dòng này thì hệ thống dùng lại ba tag mặc định ở trên.

### Chỉ chạy smoke test

```bash
npm run test:smoke
```

### Chỉ chạy API test

```bash
npm run test:api
```

## Báo cáo

### Sinh báo cáo Allure

```bash
npm run allure:generate
```

### Xem báo cáo Allure

```bash
npm run allure:open
```

### Tóm tắt các TC bị lỗi (markdown)

```bash
npm run report:fail                                  # đọc kết quả trong ./allure-results của lần chạy gần nhất
npm run report:fail -- --log ./output/last-run.log   # khi không còn allure-results thì đọc từ file log đã lưu
```

Báo cáo được ghi vào `output/fail-reports/latest.md`, kèm một bản lưu theo thời gian chạy (giữ 20 bản gần nhất). Mỗi TC bị lỗi là một dòng trong bảng, gồm:

- loại lỗi dự đoán, và gợi ý nên dừng lại báo QC hay được phép tự sửa (theo quy trình `fix-rerun-workflow`);
- số lần lỗi trên tổng số lần chạy, để nhận ra test lúc đạt lúc lỗi (flaky) khi chạy song song;
- link tới scenario và đường dẫn screenshot / video / trace.

`npm run clean` không xoá thư mục `output/fail-reports/`.

### Bằng chứng vận hành cho người xem (mp4 + screenshot + runbook)

Dành cho reviewer, khách hàng, UAT — khác với video/trace khi test lỗi (dành cho người debug). Các bước lấy từ chính test E2E, không phải viết thêm script.

```bash
brew install ffmpeg                  # một lần (Debian/Ubuntu: apt-get install ffmpeg)
npm run evidence -- @TC-AUTH-001     # một TC; hoặc một nhóm: -- @smoke
```

Chỉ lệnh này mới ghi hình; `npm test` và CI không đổi. Kết quả nằm trong `output/evidence/` (không bị `npm run clean` xoá, không được commit):

- `index.md`: bảng tổng hợp TC, kết quả PASS/FAIL, thời lượng, link tới video và runbook;
- `<slug>/<TC-ID>/`: `<TC-ID>.mp4`, các ảnh `NN-*.png` và `<TC-ID>-runbook.md` (timeline `mm:ss` → bước → ảnh, lệnh quay lại, lỗi nếu TC fail).

Quay lại cùng một TC thì ghi đè bản cũ. Mỗi lần gọi method của Page Object là một bước; muốn đặt tên bước dễ đọc hơn cho khách hàng, thêm `I.say('Đăng nhập bằng tài khoản admin')` vào test. Cấu hình ở `project.config.yaml` → `evidence` (ngôn ngữ runbook, selector cần làm mờ như API key hay e-mail, số ảnh tối đa mỗi TC). **Chỉ quay trên môi trường dữ liệu giả.**

## Viết test

### Ví dụ UI test

File: `tests/e2e/features/common-auth-login/common-auth-login_test.ts`

```typescript
import { testUsers } from '../../../data/test.data';
import LoginPage from '../../pages/login.page';

Feature('Common · Authentication — Login');

let loginPage: LoginPage;

Before(({ I }) => {
  loginPage = new LoginPage(I);
});

Scenario('TC-AUTH-001: Login with valid credentials', async ({ I }) => {
  loginPage.goto();
  loginPage.login(testUsers.qc.email, testUsers.qc.password);

  I.see('Welcome back!');
  I.seeCurrentUrlEquals('/dashboard');
}).tag('@common-auth-login').tag('@TC-AUTH-001').tag('@smoke');
```

### Ví dụ API test

Không có thư mục riêng cho API test — đặt cùng chỗ với test UI (`tests/e2e/features/<feature>/<feature>_test.ts`) và gắn `.tag('@api')`. File nằm ngoài `tests/e2e/features/**/*_test.ts` sẽ không được `codecept.conf.ts` quét, tức là **không bao giờ chạy**.

File: `tests/e2e/features/api-auth/api-auth_test.ts`

```typescript
import { testUsers } from '../../../data/test.data';

Feature('API · Authentication — Token endpoints');

Scenario('TC-API-AUTH-001: Login with valid credentials', async ({ I }) => {
  const response = await I.sendPostRequest('/api/auth/login', {
    email: testUsers.qc.email,
    password: testUsers.qc.password,
  });

  I.assertEqual(response.status, 200);
  I.assertHasProperty(response.data, 'token');
}).tag('@api-auth').tag('@api').tag('@TC-API-AUTH-001');
```

## Thực hành tốt

1. Dùng Page Object cho UI elements và thao tác
2. Giữ test atomic và độc lập
3. Đặt tên Feature, mã test case và tên Scenario theo [docs/test-naming-convention.md](docs/test-naming-convention.md) để báo cáo Allure gom test theo role
4. Gắn tag: `@<slug>`, `@role-*`, `@TC-*`, `@smoke`, `@api`, ...
5. Dùng custom helpers cho thao tác dùng chung
6. Xử lý authentication đúng cách — trong `Before()`, ưu tiên `await I.ensureRoleSession('admin-staff')` (role khai báo trong `project.config.yaml` → `auth.roles`, mật khẩu trong `.env`); helper cache Playwright `storageState` tại `output/auth-storage/` để không login lại mỗi case
7. Tạo và dọn dữ liệu test qua API khi có endpoint — bật `testDataSeed` trong `project.config.yaml`, khai báo `entities`, payload mặc định trong `tests/data/seed.fixtures.ts`; trong test gọi `await I.seedTestData('order')` thay vì setup bằng UI (skill `test-data-seed`). Dữ liệu dùng chung cho cả lần chạy: `bootstrapEntities` + `config/codeceptBootstrap.ts` (chỉ tạo một lần, kể cả khi chạy song song). Scope dọn dữ liệu: `scenario` (mặc định) · `suite` · `run`; test lấy id dữ liệu dùng chung bằng `await I.grabBootstrapSeededId('order')`. Nếu lần chạy bị ngắt giữa chừng, dọn phần còn sót bằng `npm run test:cleanup-orphans`.

## Kiểm tra trước khi commit

Hook `pre-commit` (husky + lint-staged) chạy tự động khi `git commit`; cấu hình ở [.lintstagedrc.cjs](.lintstagedrc.cjs):

| Bước | Phạm vi | Khi có lỗi |
|--------|--------|--------|
| `eslint --fix --max-warnings=0` | file `*.ts` đã stage, **trừ** `steps.d.ts` | Sửa được thì tự sửa; còn lỗi thì **chặn commit** |
| `prettier --write` | file `*.{ts,js}` và `*.json` đã stage | Format lại và đưa vào commit |
| `tsc --noEmit` | toàn bộ project, chỉ chạy khi có file `*.ts` đã stage | Có lỗi kiểu dữ liệu thì **chặn commit** |

ESLint chỉ chạy trên file `*.ts`, giống `npm run lint` (`eslint . --ext .ts`). File `.js` không nằm trong `tsconfig.json` nên chạy ESLint sẽ báo lỗi `parserOptions.project`. `steps.d.ts` là file sinh tự động, đã có `npm run check:def` kiểm riêng. Hai loại file này vẫn được Prettier format như bình thường.

Bước `tsc` kiểm tra toàn bộ project (khoảng 3–4 giây). Trước khi chạy, lint-staged tạm ẩn phần chưa stage của những file stage một phần. Tuy vậy, file chỉ có thay đổi chưa stage vẫn được `tsc` đọc, dẫn đến hai trường hợp: file đó có lỗi kiểu dữ liệu thì commit bị chặn (cần sửa hoặc `git stash` trước), còn nếu file được commit phụ thuộc vào phần chưa stage của file đó thì lỗi có thể lọt qua hook. Vì vậy CI (`npm run validate:spec`) vẫn là bước chặn cuối cùng, kể cả với commit bỏ qua hook bằng `--no-verify`.

Chạy tay khi cần:

```bash
npm run validate:spec   # lint + typecheck + validate:config + validate:naming + validate:ai-models (giống CI)
npm run lint:fix        # tự sửa lỗi lint
npm run format          # format toàn bộ ts/js/json
```

Bỏ qua hook (chỉ khi thật sự cần — CI vẫn kiểm tra lại):

```bash
git commit --no-verify -m "..."
```

## Quy trình test hỗ trợ AI

Luồng chính: requirement → scenario → automation. Khi **spec đổi** (Redmine cũ không cập nhật), thêm nhánh **Sync Scenario** trước khi sửa code.

| Bước | Command / skill (Claude Code) | Đầu ra |
|------|-------------------------------|--------|
| 1. Scenario | CSV, Redmine (`Generate Scenario from Requirement`), hoặc viết tay | `docs/scenarios/*.md` |
| 1b. Spec đổi | **Sync Scenario** (theo epic/issue) → QC duyệt gap → **Apply Scenario Sync** | `docs/requirements/*/scenario-gap-report.md` → cập nhật scenario |
| 2. Cổng chất lượng | **Review Scenario** → **Check Coverage** (scenario ↔ test, không so requirement) | Báo cáo review + coverage |
| 3. Automation | **Generate Spec** / **Generate** → **Validate Spec** → **Run Test** | Page Object + `*_test.ts` |
| 4. QC verify | Đọc code, selector, **Fix Rerun** nếu fail | Allure |

**Thứ tự sau spec đổi:** Sync Scenario → (Apply nếu duyệt) → Review Scenario → Check Coverage → Generate Spec hoặc sửa test thủ công. Chạy lại Sync Scenario không ghi đè gap report đã có đánh dấu duyệt.

**Đọc gap report:** ý nghĩa từng gap code, sync status và requirement authority ở [docs/scenario-sync-reference.md](docs/scenario-sync-reference.md).

Chi tiết: [docs/AI-CONFIG.md — Quy trình sử dụng](docs/AI-CONFIG.md#quy-trình-sử-dụng) · template gap: [docs/scenario-sync-gap-template.md](docs/scenario-sync-gap-template.md)

**AI agent (Claude Code, Cursor, …):** đọc nhanh [AGENTS.md](AGENTS.md) — tóm tắt cấu trúc repo, lệnh npm, quy ước test và luồng làm việc.

**Chi tiết đầy đủ:** [docs/AI-CONFIG.md](docs/AI-CONFIG.md) — workflow + agents/skills/commands/rules. Template scenario: [docs/test-scenario-template.md](docs/test-scenario-template.md).

## Lưu ý

- **Visual regression (`@visual`, `page.captureVisualCheckpoint()`) hiện chỉ là heuristic tạm thời**: so sánh kích thước file (byte) giữa ảnh mới và baseline, lệch >15% mới báo fail — không phải so sánh pixel thật. Không phát hiện được các thay đổi layout giữ nguyên dung lượng ảnh, và có thể báo fail giả khi nội dung text đổi. Xem `tests/helpers/visual.helper.ts`. So sánh pixel thật (Percy/Applitools) nằm ở roadmap Phase 5 trong `docs/AI-CONFIG.md`, chưa triển khai.

## License

TOMOSIA VIET NAM
