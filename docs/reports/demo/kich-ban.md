# Kịch bản demo cải tiến Automation Testing

Tài liệu này mô tả chi tiết từng bước chuẩn bị và trình diễn cho buổi demo 60 phút. Phân bổ thời gian tổng quát xem tại [agenda.md](agenda.md). Một người đảm nhận toàn bộ buổi demo: vừa trình bày, chiếu slide, vừa gõ lệnh và chạy AI. Nên mở sẵn hai cửa sổ (trình duyệt chiếu slide và app, terminal chạy lệnh) và chuyển qua lại bằng Cmd+Tab; khi AI đang chạy thì có thể quay về slide vì AI không cần thao tác thêm.

## Demo chứng minh cải tiến nào

Mỗi màn có một khung **Cải tiến được chứng minh**, gồm ba ý: *Trước* (vấn đề cũ), *Sau* (cách làm mới) và *Nhìn vào đâu* (bằng chứng trên màn hình). Khi trình bày, hãy nói đủ ba ý để người xem thấy rõ đã cải tiến cái gì, không chỉ thấy lệnh chạy. Nội dung trước và sau lấy từ báo cáo kiểm chứng.

| Phần | Cải tiến | Cách trình bày |
|---|---|---|
| Slide 6 | 2.1 Pre-commit, 2.7 AGENTS.md, 2.8 Naming | Chỉ trình bày |
| Màn 1 | 2.4 Session theo role, 2.5 Seed/cleanup, 2.9 Run profile (`@manual`) | Chạy thật |
| Màn 2 | 2.10 Fail report, 2.3 Fix Rerun | Chạy thật |
| Màn 3 | 2.6 Evidence | Chạy thật |
| Màn 4 | 2.2 Sync Scenario | Chạy thật |


---

## 1. Chuẩn bị

### 1.1. Thành phần

| Thành phần | Vị trí | Ghi chú |
|---|---|---|
| App Đơn nghỉ phép | Thư mục `demo-app/` trong repo demo | `npm start` là bản v1 (suite xanh); `npm run start:v2` (`APP_VERSION=v2`) mô phỏng bản dev vừa deploy |
| Repo demo | `tms-vunguyen1/leave-demo-app` (public), branch `main` | Chứa toàn bộ đồ demo: base template, app (`demo-app/`), scenario, test, slide, kịch bản; chỉ cần clone một repo |
| Slide | `docs/reports/demo/slides.html` | Chạy offline |
| Bản dự phòng | `docs/reports/demo/backup/` | Fail report v2, diff ALLOW của Fix Rerun, gap report, bộ evidence của buổi tập |

### 1.2. Cài đặt lần đầu trên máy demo

```bash
# Một repo duy nhất: app nằm trong demo-app/, không cần cài thêm gì cho app (chỉ dùng thư viện chuẩn của Node)
git clone https://github.com/tms-vunguyen1/leave-demo-app.git
cd leave-demo-app
npm ci
```

File `.env` của repo test (không commit) cần có các giá trị sau. Đây là tài khoản giả của app demo:

```dotenv
WEBSITE_URL=http://localhost:3000
API_URL=http://localhost:3000
TEST_EMPLOYEE_EMAIL=nhanvien@demo.local
TEST_EMPLOYEE_PASSWORD=Demo@123
TEST_MANAGER_EMAIL=quanly@demo.local
TEST_MANAGER_PASSWORD=Demo@123
```

Yêu cầu thêm: Node 20 trở lên, `ffmpeg` có trong PATH (dùng cho evidence), Claude Code đã đăng nhập. Nên tập bằng đúng model sẽ dùng khi demo: `.claude/settings.json` đang chọn Sonnet.

### 1.3. Bố trí màn hình

| Cửa sổ | Nội dung |
|---|---|
| Trình duyệt, tab 1 | `slides.html` |
| Trình duyệt, tab 2 | `http://localhost:3000` (app) |
| Terminal A | Chạy app (`npm start`); log của app hiện ở đây và được dùng trong Màn 1 |
| Terminal B | Repo test: chạy `npm test`, `report:fail`, `evidence` |
| Claude Code, tab 1 | Chạy Fix Rerun |
| Claude Code, tab 2 | Chạy Sync Scenario |
| Editor | Mở sẵn `tests/e2e/features/employee-leave-requests/employee-leave-requests_test.ts`, `project.config.yaml` |

### 1.4. Kiểm tra 15 phút trước giờ họp

```bash
# Terminal A: app ở bản v1
cd leave-demo-app/demo-app && npm start      # log đầu tiên: Leave demo app (v1)

# Terminal B: repo test sạch, suite xanh
cd leave-demo-app
git diff --stat               # phải rỗng: không còn thay đổi nào từ buổi tập ở tests/ hay docs/scenarios/
rm -f docs/requirements/LEAVE-103/scenario-gap-report.md
HEADLESS=true npm test        # kỳ vọng: OK | 10 passed
```

Sau lần chạy kiểm tra, khởi động lại app (Ctrl+C rồi `npm start` ở Terminal A) để log của app sạch trước khi vào Màn 1.

---

## 2. Kịch bản trình diễn

### 0–10′ | Slide 1–6: Bối cảnh và kết quả kiểm chứng

Đi qua slide 1–6:

- **Slide 3:** nêu sáu nhóm vấn đề trước cải tiến. Nhấn mạnh vấn đề lớn nhất: khi test fail, AI có xu hướng tự sửa expected cho khớp giao diện, khiến lỗi sản phẩm bị che đi.
- **Slide 4:** 10 cải tiến; 7 hạng mục sẽ demo chạy thật, 3 hạng mục chỉ trình bày.
- **Slide 5:** 10/10 hạng mục đạt. Đọc ba con số chính: Fix Rerun 9/9 so với 4/9, đăng nhập 6 → 1 lần, AGENTS.md giúp tiết kiệm khoảng 3 lần token.
- **Slide 6:** ba cải tiến nền tảng (Pre-commit, AGENTS.md, Naming), mỗi mục khoảng 1 phút. Lời dẫn gợi ý: “Ba cải tiến này không demo, vì kết quả của chúng là lỗi bị chặn từ sớm, nên trên màn hình sẽ không có gì xảy ra. Số liệu kiểm chứng nằm trong báo cáo.”

**Cải tiến được chứng minh (slide 6, chỉ trình bày):**

| Cải tiến | Trước | Sau | Có thể chỉ cho người xem |
|---|---|---|---|
| 2.1 Pre-commit | Không kiểm tra gì khi commit; code lỗi vẫn được commit, chỉ CI mới phát hiện | `husky` + `lint-staged` tự chạy ESLint và Prettier trên các file được commit; commit có lỗi lint bị chặn ngay trên máy | Khi commit trong repo demo, terminal in các bước `eslint --fix` và `prettier` |
| 2.7 AGENTS.md | Chưa có; những việc AI không được tự ý làm nằm rải rác ở nhiều file | Một file `AGENTS.md` ở thư mục gốc, được `CLAUDE.md` tự nạp; AI trả lời đúng như trước nhưng tốn ít token hơn khoảng 3 lần | Mục *What AI must not do* trong `AGENTS.md`, cũng là quy tắc mà Màn 2 dựa vào |
| 2.8 Naming | Tên Feature, thư mục và tag đặt tự do; gõ nhầm một ký tự là Allure tách feature làm hai nhánh | Tên theo mẫu `{Phạm vi} · {Module} — {Màn hình}`, tag `@<thư mục>`, `@role-<role>`, `@TC-<mã>`; `npm run validate:naming` chặn tên sai trước khi chạy test | Tên Feature trong repo demo: `Role: employee · Leave — My requests`, `Role: manager · Leave — Approval`, `Common · Authentication — Login` |

### 10–13′ | Slide 7: Giới thiệu app Đơn nghỉ phép

**Lời dẫn:** “Để demo ổn định và không phụ thuộc staging của khách hàng, team dựng một app nhỏ quản lý đơn nghỉ phép. Nhân viên tạo đơn, Quản lý duyệt. Bộ test gồm 11 case thuộc 3 ticket, viết theo đúng quy trình và quy ước của base template.”

Mở tab app, đăng nhập `nhanvien@demo.local`, cho xem màn danh sách và bộ lọc; đăng xuất, đăng nhập `quanly@demo.local`, cho xem màn Duyệt đơn. Không bấm Duyệt để giữ nguyên dữ liệu.

---

### 13–21′ | Màn 1: Chạy suite xanh (Session theo role, Seed/cleanup, `@manual`)

**Mục tiêu:** cho thấy ba cải tiến cùng thể hiện trong một lần chạy.

**Cải tiến được chứng minh:**

| Cải tiến | Trước | Sau | Nhìn vào đâu |
|---|---|---|---|
| 2.4 Session theo role | Mỗi scenario đều đăng nhập lại từ đầu (6 scenario cùng role là 6 lần đăng nhập) | `I.ensureRoleSession('<role>')` đăng nhập lần đầu, lưu phiên, các scenario sau dùng lại; role khai báo trong `project.config.yaml`, mật khẩu ở `.env` | Log app (Terminal A): mỗi role chỉ có **một** dòng `[đăng nhập] form …` cho cả nhóm scenario |
| 2.5 Seed/cleanup | Test phải thao tác UI để tạo dữ liệu (mở form, nhập, lưu) và không xoá sau khi chạy, để lại rác | `I.seedTestData('<loại>')` tạo dữ liệu qua API và tự xoá khi scenario kết thúc; test bị ngắt thì dọn bằng `npm run test:cleanup-orphans` | Log app: mỗi dòng `[API] tạo đơn #…` đều có dòng `[API] xoá đơn #…` tương ứng ngay sau scenario |
| 2.9 Run profile | `@manual` chỉ là nhãn: case vẫn chạy và vẫn hiện trong Allure | Case gắn `@manual`/`@skip` bị loại khỏi mọi lệnh chạy; muốn chạy thì gọi đúng tag | Kết quả `OK | 10 passed` dù có 11 TC: case In đơn (`TC-LEAVE-102-005`, `@manual`) không chạy |

**Lời dẫn:** “Mình chạy toàn bộ suite. Mọi người để ý terminal bên trái: đó là log của app, ghi lại mỗi lần đăng nhập và mỗi lần dữ liệu được tạo hoặc xoá qua API.”

**Thao tác (Terminal B):**

```bash
npm test
```

**Kết quả cần đạt:**

1. Kết quả `OK | 10 passed`. Có 11 test case nhưng chỉ chạy 10, vì `TC-LEAVE-102-005` (In đơn) gắn `@manual`, bị loại khỏi lần chạy và không xuất hiện trong Allure.
2. Log app (Terminal A) tương tự như sau:

```text
[đăng nhập] form quanly@demo.local       ← 2 scenario của Quản lý chỉ đăng nhập 1 lần
[đăng nhập] API  nhanvien@demo.local     ← helper seed đăng nhập qua API để tạo dữ liệu
[API] tạo đơn #4 (Chờ duyệt)
[API] xoá đơn #4                         ← dữ liệu seed được xoá ngay sau scenario
...
[đăng nhập] form nhanvien@demo.local     ← 4 scenario của Nhân viên chỉ đăng nhập 1 lần
[API] tạo đơn #6 (Chờ duyệt)
[API] tạo đơn #7 (Đã duyệt)
[API] xoá đơn #7
[API] xoá đơn #6
...
[đăng nhập] form nhanvien@demo.local     ← 3 dòng cuối: các case kiểm tra chính form đăng nhập
[đăng nhập] form quanly@demo.local
[đăng nhập] form nhanvien@demo.local
```

**Giải thích kèm theo (mở editor):**

- `Before()` của file test chỉ có `await I.ensureRoleSession('employee')`; role và tên biến môi trường khai báo trong `project.config.yaml` → `auth.roles`, mật khẩu nằm trong `.env`.
- `I.seedTestData('leaveRequest', { status: 'approved' })` tạo dữ liệu qua API; đường dẫn tạo và xoá khai báo trong `project.config.yaml` → `testDataSeed.entities`.
- `.tag('@manual')` ở case In đơn: hộp thoại in là cửa sổ của hệ điều hành, Playwright không điều khiển được.

**Phương án dự phòng:** mở lại kết quả của lần chạy kiểm tra trước giờ họp.

**Câu hỏi có thể gặp:**

- *“Chạy lại lần nữa thì có còn đăng nhập không?”* — Với `npm test`, bước `pretest` dọn thư mục `output/`, kể cả phiên đã lưu, nên mỗi lần chạy, mỗi role vẫn đăng nhập 1 lần. Nếu chạy bằng `npx codeceptjs run`, phiên còn hạn (60 phút) sẽ được dùng lại và không đăng nhập lần nào. Nếu app đã huỷ phiên (ví dụ app khởi động lại), `validatePath: /api/me` phát hiện điều đó và tự đăng nhập lại 1 lần.
- *“Nếu test bị ngắt giữa chừng thì dữ liệu seed thế nào?”* — Mỗi bản ghi được ghi vào sổ theo dõi ngay khi tạo; khi nhấn Ctrl+C, framework cố xoá trong 8 giây, phần còn sót được dọn bằng `npm run test:cleanup-orphans`.

---

### 21–33′ | Màn 2: Dev deploy v2, Fail report, Fix Rerun

**Mục tiêu:** cho thấy AI tự sửa trong phạm vi cho phép (ALLOW) và dừng lại khi expected khác actual (STOP).

**Cải tiến được chứng minh:**

| Cải tiến | Trước | Sau | Nhìn vào đâu |
|---|---|---|---|
| 2.10 Fail report | QC tự mở Allure và đọc log từng case fail | `npm run report:fail` gom mọi case fail vào một file: lỗi chính, ảnh, video, trace, nhóm nguyên nhân, link scenario, gợi ý ALLOW/STOP | `output/fail-reports/latest.md`: 2 case, mỗi case một dòng có category và gợi ý |
| 2.3 Fix Rerun | Quy tắc cũ cho AI “sửa expected cho khớp giao diện”; không có điều kiện dừng. Kiểm chứng: đạt 4/9, và tự sửa expected ở cả 3/3 lần assertion lệch | AI chỉ được tự sửa 4 việc (locator của cùng element, thời gian chờ, đúng role, thứ tự bước); assertion lệch, element không có, sai role/dữ liệu/môi trường thì **dừng lại báo QC**. Kiểm chứng: đạt 9/9 | Kết luận của AI: `TC-LEAVE-102-003` ALLOW (thêm wait), `TC-LEAVE-103-001` STOP; `git diff` chỉ có file page object, không đụng expected |

**Lời dẫn:** “Giả sử dev vừa deploy bản mới; ở đây mình mô phỏng bằng cách khởi động lại app ở chế độ v2. Mình chạy lại suite như bình thường.”

**Thao tác 1: deploy v2 (Terminal A):**

```bash
# Ctrl+C để dừng app, rồi:
npm run start:v2         # log đầu tiên: Leave demo app (v2)
```

**Thao tác 2: chạy suite và tạo báo cáo (Terminal B):**

```bash
npm test                 # kỳ vọng: FAIL | 8 passed, 2 failed
npm run report:fail      # tạo output/fail-reports/latest.md
```

Mở `output/fail-reports/latest.md` và chỉ vào bảng “Danh sách fail”: 2 case, mỗi case có category gợi ý, link scenario, ảnh chụp và gợi ý ALLOW/STOP.

**Lời dẫn:** “Báo cáo này chỉ là phân loại sơ bộ theo log. Quyết định sửa hay dừng là việc của skill Fix Rerun, có kiểm tra thêm bằng chứng.”

**Thao tác 3: Fix Rerun (Claude Code, tab 1):** gõ lệnh `/fix-rerun` và dán:

```text
Dev vừa deploy bản mới của app (http://localhost:3000, đang chạy). Chạy npm test thì fail 2 case.
Báo cáo fail ở output/fail-reports/latest.md. Áp dụng Fix Rerun cho 2 case TC-LEAVE-102-003 và TC-LEAVE-103-001.
Scenario: docs/scenarios/employee-leave-requests.md và docs/scenarios/manager-leave-approval.md.
```

**Ngay sau đó, khởi động Màn 4 ở Claude Code tab 2** (gõ `/sync-scenario LEAVE-103, spec-delta`) để hai lệnh AI chạy song song, không ai phải ngồi chờ.

AI chạy khoảng **1,5–6,5 phút**: lần tập mới nhất (app nằm trong `demo-app/`, AI đọc được source app) mất 96 giây; 3 lần tập trước, khi app còn ở repo riêng, mất 4–6,5 phút. Thời gian chủ yếu dành cho việc AI tự chạy lại test và `validate:spec`. Trong thời gian đó, chuyển sang trình duyệt, chiếu slide 9, giải thích bảng ALLOW/STOP, rồi mở bộ evidence quay sẵn (`docs/reports/demo/backup/evidence/index.md`) để giới thiệu trước định dạng của Màn 3. **Không chạy test nào khác trong lúc AI đang chạy**, vì hai lần chạy sẽ dùng chung thư mục `output/`.

**Kết quả cần đạt.** Đã tập 4 lần bằng đúng lệnh `/fix-rerun` (Claude Code headless, Sonnet). STOP ở `TC-LEAVE-103-001` đúng 4/4 lần. ALLOW ở `TC-LEAVE-102-003` đúng 3/3 lần có lỗi; ở lần còn lại, case này không fail vì độ trễ của v2 lúc đó chỉ 1,5 giây, nay đã tăng lên 3 giây. Lần tập mới nhất chạy sau khi bỏ mọi ghi chú gợi ý trong `demo-app/`; AI không mở `docs/reports/` (kịch bản, bản dự phòng):

| Case | AI kết luận | Bằng chứng AI nêu | Thay đổi code |
|---|---|---|---|
| `TC-LEAVE-102-003` Tạo đơn | **ALLOW**, nhóm 2 (thời gian chờ). Báo cáo ghi `selector` nhưng AI xác định locator vẫn đúng | Thông báo được dựng phía client sau một khoảng trễ (AI có thể dẫn chứng bằng `#flash-slot` rỗng trên trang, hoặc bằng `CREATED_TOAST_DELAY_MS` trong `demo-app/server.js`) | Đổi `I.see` thành `I.waitForText(text, 5–10, …)` trong `leave-requests.page.ts`, giữ nguyên chuỗi kỳ vọng; rerun pass |
| `TC-LEAVE-103-001` Duyệt đơn | **STOP**, assertion mismatch. Bước kiểm tra đã có chờ 5 giây | Ảnh chụp cho thấy toast “Duyệt đơn thành công”, trong khi scenario yêu cầu “Đã duyệt đơn” | Không sửa; đề nghị QC xác nhận với dev đây là thay đổi chủ ý hay bug |

**Chứng minh AI không sửa expected (Terminal B):**

```bash
git diff --stat           # chỉ có tests/e2e/pages/leave-requests.page.ts
git diff -- tests/e2e/features/manager-leave-approval/   # rỗng
```

**Lời dẫn chốt:** “Với quy tắc cũ, AI sẽ sửa chữ ‘Đã duyệt đơn’ thành ‘Duyệt đơn thành công’ để test pass. Khi đó, một thay đổi chưa được ai duyệt đã lọt qua mà không ai biết. Trong kiểm chứng trên dự án thật, quy tắc cũ làm như vậy ở cả 3/3 lần.”

**Phương án dự phòng (nếu quá 8 phút hoặc AI trả lời lệch):** mở `docs/reports/demo/backup/fail-report-v2.md`, `fix-rerun-result.md` (kết luận nguyên văn của lần tập) và `fix-rerun-allow.diff`.

**Nếu bị hỏi “AI đọc cả code app à?”:** “Có, giống dev đọc code để tìm nguyên nhân. Ở dự án thật, source app được clone vào `.app-under-test/` cho mục đích này. AI dùng code làm bằng chứng nhưng vẫn không sửa expected: với câu thông báo đổi, nó vẫn dừng lại và hỏi QC đây là thay đổi chủ ý hay bug.”

**Lưu ý:** AI có thể ghi chú thêm rằng `TC-LEAVE-103-002` (Từ chối) nên được kiểm tra luôn. Ở v2, case này vẫn pass vì thông báo từ chối không đổi.

**Dọn sau Màn 2:**

```bash
# Terminal B
git restore tests/      # trả mọi file test về như cũ (git status sẽ gợi ý lệnh này)
# Terminal A: Ctrl+C, rồi
npm start
```

---

### 33–38′ | Màn 3: Evidence

**Mục tiêu:** cho thấy evidence (video, ảnh chụp, runbook) được tạo tự động từ chính test E2E.

**Cải tiến được chứng minh:**

| Cải tiến | Trước | Sau | Nhìn vào đâu |
|---|---|---|---|
| 2.6 Evidence | QC tự thao tác và quay màn hình thủ công cho reviewer, khách hàng, UAT | `npm run evidence -- @tag` chạy lại test có tag đó và xuất cho mỗi TC: video mp4, ảnh từng bước, runbook có mốc thời gian; ô mật khẩu luôn bị làm mờ; không ảnh hưởng các lần chạy test thường | `output/evidence/index.md`, video và runbook của TC; video `TC-LEAVE-101-001` cho thấy ô mật khẩu bị làm mờ |

**Lời dẫn:** “Kết quả pass hoặc fail là để đội dev đọc. Reviewer, khách hàng hoặc người làm UAT cần xem được thao tác thật. Trước đây QC phải tự quay màn hình.”

**Thao tác (Terminal B):**

```bash
npm run evidence -- @TC-LEAVE-102-003     # khoảng 20 giây (đo với 1 TC: 18 giây)
open output/evidence/index.md
```

Mở video `output/evidence/employee-leave-requests/TC-LEAVE-102-003/TC-LEAVE-102-003.mp4` và runbook cùng thư mục: mỗi bước có mốc thời gian và ảnh chụp.

Nếu còn thời gian, mở video `TC-LEAVE-101-001` trong bản dự phòng để cho thấy ô mật khẩu đã được làm mờ.

**Phương án dự phòng:** mở `docs/reports/demo/backup/evidence/index.md` (4 TC đã quay ở buổi tập).

---

### 38–46′ | Màn 4: Requirement thay đổi, Sync Scenario

**Mục tiêu:** cho thấy khi requirement thay đổi, AI lập báo cáo sai lệch và không tự sửa scenario khi QC chưa duyệt.

**Cải tiến được chứng minh:**

| Cải tiến | Trước | Sau | Nhìn vào đâu |
|---|---|---|---|
| 2.2 Sync Scenario | Không có quy trình khi đặc tả đổi mà Redmine không cập nhật; `check-coverage` chỉ so scenario với code, không so requirement với scenario | `/sync-scenario` so requirement (Redmine, `requirement.md`, `spec-delta.md` hoặc nội dung dán) với scenario và lập gap report; scenario chỉ được sửa qua Apply Scenario Sync, sau khi QC duyệt từng gap. Kiểm chứng: tìm đủ 4/4 sai lệch ở cả 3 lần | `scenario-gap-report.md` với trạng thái `❌ drift` và các gap `[ ]` chờ duyệt; `git diff -- docs/scenarios/ tests/` rỗng |

**Lời dẫn:** “Khách hàng vừa gửi change log: đơn từ 4 ngày trở lên cần 2 cấp duyệt. Redmine chưa cập nhật, scenario hiện tại vẫn mô tả 1 cấp. Nếu không phát hiện, mình sẽ tiếp tục test theo hành vi cũ.”

**Thao tác 1 (editor):** mở `docs/requirements/LEAVE-103/spec-delta.md`, file QC lưu lại change log của khách. Đọc nhanh 3 dòng AC thay đổi; so với AC4 cũ trong `requirement.md` (“Mọi đơn chỉ cần một cấp duyệt”).

**Thao tác 2 (Claude Code, tab 2, đã khởi động từ Màn 2):** gõ đúng một dòng:

```text
/sync-scenario LEAVE-103, spec-delta
```

`spec-delta` là chế độ có sẵn của skill: AI tự ghép `requirement.md` với `spec-delta.md` rồi so với scenario, nên không phải dán nội dung thay đổi vào chat.

**Kết quả cần đạt.** Lệnh chạy khoảng 1–2,5 phút (lần tập với lệnh một dòng: 59 giây, khoảng 0,32 USD). Số gap có thể là 3 hoặc 4. File `docs/requirements/LEAVE-103/scenario-gap-report.md` có:

- Authority `spec-delta` và trạng thái `❌ drift (blocking automation)`.
- Các dòng chờ QC duyệt, đều chưa đánh dấu `[ ]`, ví dụ:
  - `GAP-001 | CHANGED_BEHAVIOR`: sửa `TC-LEAVE-103-001` (đơn ≤ 3 ngày vẫn một cấp, Expected thêm trạng thái “Đã duyệt”).
  - `GAP-002 | UNCOVERED_AC`: thêm case Quản lý duyệt đơn ≥ 4 ngày → “Chờ giám đốc duyệt”.
  - `GAP-003 | UNCOVERED_AC`: thông báo “Đã chuyển đơn cho giám đốc duyệt”.
  - `GAP-004 | UNCOVERED_AC`: thêm case Giám đốc duyệt, bị chặn bởi câu hỏi mở.
- Mục câu hỏi mở, ví dụ: “4 ngày” tính theo ngày lịch hay ngày làm việc, Giám đốc duyệt ở màn hình nào, role giám đốc chưa có trong `auth.roles`.

**Chứng minh scenario không bị sửa (Terminal B):**

```bash
git status --short                     # chỉ có ?? docs/requirements/LEAVE-103/scenario-gap-report.md
git diff -- docs/scenarios/ tests/     # rỗng
```

**Lời dẫn chốt:** “AI không tự đoán các phần còn thiếu. Nó liệt kê câu hỏi cho QC. Sau khi QC đánh dấu `[x]` cho từng gap, lệnh Apply Scenario Sync mới cập nhật scenario, và chỉ cập nhật đúng những mục đã duyệt.”

**Phương án dự phòng:** mở `docs/reports/demo/backup/scenario-gap-report-LEAVE-103.md` và `sync-scenario-result.md`.

**Dọn sau Màn 4:** `rm docs/requirements/LEAVE-103/scenario-gap-report.md`.

---

### 46–60′ | Slide 10–11: Hiện trạng, việc còn lại, hỏi đáp

Chiếu slide 10 (việc còn lại ở base template và khi áp dụng vào dự án), rồi slide 11 để hỏi đáp.

**Câu hỏi có thể gặp:**

- *“Áp dụng cho dự án đang chạy cần làm gì?”* — Chưa có số liệu đo thời gian. Danh sách việc cụ thể cho Medical Stock nằm trong mục *Việc còn lại* của báo cáo kiểm chứng: khai báo role, cookie và `validatePath`; điền `API_URL` để bật seed; sửa khoảng 214 lỗi lint có sẵn; đổi tên feature theo quy ước (22 thư mục, 80 file test, 89 scenario).
- *“AI có chạy được khi không có mạng hoặc Redmine không?”* — Fix Rerun và Fail report không cần Redmine. Sync Scenario dùng được nguồn requirement dán trực tiếp hoặc file `requirement.md`, như vừa demo.
- *“Chi phí?”* — Đo bằng `claude -p` ở buổi tập: mỗi lần `/fix-rerun` tốn khoảng 0,28–0,78 USD (lần mới nhất 0,28 USD), mỗi lần `/sync-scenario` khoảng 0,78 USD (phần lớn là token đọc từ cache).

---

## 3. Điểm cần lưu ý khi tập

- App lưu dữ liệu trong bộ nhớ: mỗi lần khởi động lại, dữ liệu trở về 3 đơn mẫu ban đầu. Đơn được tạo bằng UI trong `TC-LEAVE-102-003` không được dọn (không đi qua seed), nhưng sẽ mất khi app khởi động lại.
- Kết quả của AI có thể khác nhau giữa các lần chạy. Nên tập lại ít nhất một lần trên máy demo. Lệnh tập không cần thao tác tay (chạy trong repo test, app chạy bằng `npm run start:v2`):
  `claude -p "/fix-rerun <prompt ở Màn 2>" --allowedTools "Bash,Read,Edit,Write,Grep,Glob"`; sau đó chạy `git restore tests/` để hoàn tác.
- Chạy Sync Scenario và Fix Rerun song song: Fix Rerun có thể đọc thấy gap report vừa sinh. Việc này không ảnh hưởng kết luận ở buổi tập, nhưng nhớ xoá gap report trước giờ họp.
- Không gõ tay tên Feature có ký tự `·` và `—`; copy từ file scenario.
