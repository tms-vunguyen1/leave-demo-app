# Kịch bản demo Phase 2

Nửa đầu là chuẩn bị máy (làm trước buổi demo). Nửa sau là kịch bản trình diễn theo 5 mục: Test Advisor → Auth Session → Test Report → Failure Analysis → Report Bug. Mỗi bước ghi **Gõ** (cửa sổ nào, lệnh gì), **Nói** (đọc tự nhiên), **Chỉ** (chỗ cần chỉ cho người xem).

# Chuẩn bị

## 1. Biết trước

- Repo test: `~/Documents/automation-test/leave-demo-app`, nhánh **`demo/phase2-flow`** (code 5 PR Phase 2 + dữ liệu demo).
- App được clone vào `.app-under-test/web`, có 2 phiên bản: `demo/phase2-app-v1` (V1) và `demo/phase2-app-v2` (V2).
- Tài khoản: 4 nhân viên (`nhanvien`, `nhanvien2..4`); 2 quản lý **khác quyền**: `quanly` (quản lý thường, chỉ duyệt đơn dưới 4 ngày) và `quanly2` (quản lý cấp cao, duyệt được đơn từ 4 ngày).
- Thiết kế V1 → V2 (đáp án để đối chiếu khi demo):

| TC | V1 | V2 | Biến động | Failure Analysis | Bug? |
|---|---|---|---|---|---|
| 101-003 Đăng nhập sai | Fail (sai câu báo lỗi) | Pass (dev đã sửa) | Fail → Pass | — | — |
| 102-004 Đến ngày trước Từ ngày | Fail (sai câu báo lỗi) | Vẫn sai | Still Fail | Dev Code Issue | Có |
| 103-001 Duyệt đơn | Pass | Đổi câu thông báo | New Fail | Dev Code Issue | Có |
| 102-003 Tạo đơn | Pass | Thông báo chậm 3 giây (release note ghi cố ý) | New Fail | Automation Test Issue | Không |
| 103-002 Từ chối đơn | Pass | Đổi câu thông báo, **và** QC vừa sửa test của TC này | New Fail | Inconclusive | Không |

## 2. Cài đặt (một lần)

```bash
cd ~/Documents/automation-test/leave-demo-app
git checkout demo/phase2-flow
npm ci
git clone https://github.com/tms-vunguyen1/leave-demo-app.git .app-under-test/web   # nếu chưa có
```

`.env` cần đủ: 4 cặp `TEST_EMPLOYEE_*`, `TEST_MANAGER_*` và `TEST_MANAGER_2_EMAIL=quanly2@demo.local` + `TEST_MANAGER_2_PASSWORD` (mật khẩu giống quản lý). Tên biến xem `.env.sample`.

## 3. Mở 3 terminal và 1 editor

```text
┌──────────────────────────────┬──────────────────────────────┐
│ A — APP                      │ C — CLAUDE                   │
│ chạy app, xem log đăng nhập  │ /test-advisor, /failure-…    │
├──────────────────────────────┼──────────────────────────────┤
│ B — TEST                     │ E — EDITOR                   │
│ npm run …, git …             │ mở báo cáo, config, test     │
└──────────────────────────────┴──────────────────────────────┘
```

| Cửa sổ | Gõ để vào đúng chỗ |
|---|---|
| **A** | `cd ~/Documents/automation-test/leave-demo-app/.app-under-test/web/demo-app` |
| **B** | `cd ~/Documents/automation-test/leave-demo-app` |
| **C** | `cd ~/Documents/automation-test/leave-demo-app` rồi `claude` |
| **E** | `code ~/Documents/automation-test/leave-demo-app` |

Không mở `.env` và file `.zip` trong `output/` khi chia sẻ màn hình. Claude sẽ hỏi quyền trước các lệnh không chỉ đọc (mỗi bước AI vài lần): đọc lệnh rồi bấm **Yes**.

## 4. Về trạng thái ban đầu (trước mỗi lần demo hoặc tập)

Buổi demo tạo ra 2 commit (QC duyệt scenario, QC sửa test). Để làm lại từ đầu, ở B:

```bash
git checkout demo/phase2-flow
git reset --hard demo-phase2-start     # tag đánh dấu điểm bắt đầu
rm -rf test-history output allure-results
```

`git reset --hard` huỷ mọi thay đổi chưa commit trong repo. Muốn ghi chú vào kịch bản thì sửa bản sao trong repo `base_agent_automation_test` (`docs/reports/improvement-report-phase2/kich-ban-demo-phase2.md`), không sửa bản trong `leave-demo-app`.

A: `Ctrl+C` nếu app đang chạy. C: `/exit` rồi mở lại `claude`.

## 5. Kiểm tra cuối (ở B)

| Lệnh | Phải thấy |
|---|---|
| `git branch --show-current` | `demo/phase2-flow` |
| `git status --short` | Không in gì |
| `ls docs/scenarios` | 3 file (chưa có file chi tiết đơn của LEAVE-104) |
| `lsof -iTCP:3000 -sTCP:LISTEN` | Không in gì |

## 6. Khi có sự cố

| Tình huống | Làm gì |
|---|---|
| Claude quá 5 phút hoặc hết hạn mức | `Esc`, mở file tương ứng trong `docs/reports/demo/backup-flow/` |
| Bug report báo không có `latest.json` | Ở bước Failure Analysis đã bấm No cho lệnh `cp`; chạy lại `/failure-analysis` và bấm Yes |
| Kết quả V1/V2 lạ | Ở A: `git branch --show-current` phải đúng phiên bản; app phải được tắt và chạy lại sau khi đổi |
| Làm nhầm thứ tự | Làm lại mục 4 |

## 7. Kết quả buổi tập 25/12/2026 (tập 2 lượt)

| Mục | Kết quả | Thời gian |
|---|---|---|
| 1 Nhánh 1 | Proposal 8 dòng + 5 câu hỏi; sau khi QC duyệt: scenario 6 TC, coverage 4/4 | 50 s + 1,5 phút |
| 1 Nhánh 2 | Coverage 80 %, proposal 13 dòng; QC giữ 2 dòng → thêm TC-102-006, 007, coverage 100 % | 1,5 phút + 1,5 phút |
| 2 | Đợt 2: 103-003 chạy bằng `quanly2`, 103-004 bằng `quanly` | (cùng lượt V1) |
| 3 | V1: 10 pass / 2 fail. V2: 8 / 4; Newly FAIL 3, FAIL → PASS 1, Still FAIL 1 | 40–60 s mỗi lượt |
| 4 | 2 lượt đều đúng: 102-004 Dev, 103-001 Dev, 102-003 Automation, 103-002 Inconclusive | 2–2,5 phút |
| 5 | 2 bản nháp (102-004, 103-001), bỏ qua 2 case không phải lỗi app | 25 s |

---

# Trình diễn (khoảng 30 phút)

A = terminal app · B = terminal test · C = Claude Code · E = editor

## Mở đầu (1 phút)

**Nói:** "Em đóng vai QC của dự án Đơn nghỉ phép và đi qua một vòng làm việc: nhận requirement thì lập kế hoạch test, chạy test với nhiều tài khoản, so sánh kết quả giữa hai bản release, phân tích case fail, rồi báo bug cho dev."

---

## 1. Test Advisor (10 phút)

### Nhánh 1 — LEAVE-104: chưa có TC

**1.** Mở ở E: `docs/requirements/LEAVE-104/requirement.md`
**Nói:** "BA vừa giao requirement mới: xem chi tiết đơn nghỉ phép. Chưa có test case nào."

**2.** Gõ ở C: `/test-advisor-proposal LEAVE-104` *(khoảng 1 phút)*. Mở ở E: `docs/requirements/LEAVE-104/test-proposal.md`
**Nói:** "AI đánh mã AC cho requirement, rồi đề xuất danh sách case theo bộ góc nhìn kiểm thử của team. Chỗ nào requirement chưa rõ thì AI đặt câu hỏi, không tự đoán."
**Chỉ:** bảng **TC đề xuất** (cột Duyệt `[x]`/`[ ]`, Viewpoint, AC); mục **Điểm chưa rõ** với các câu `Q-xx`.

**3.** QC duyệt ngay trong E: bỏ tick một dòng không cần (ví dụ dòng `@manual` về bố cục: đổi `[x]` thành `[ ]`), và điền trả lời cho `Q-01` (ví dụ: `Trả lời: "Mã đơn" là link, "Quay lại" là link.`). Lưu file.
**Nói:** "QC quyết định làm case nào và trả lời câu hỏi. AI chỉ đề xuất."

**4.** Gõ ở C: `/test-advisor LEAVE-104` *(khoảng 1,5 phút)*. Mở ở E: file scenario mới trong `docs/scenarios/` (`employee-leave-request-detail.md`)
**Nói:** "Có QC duyệt rồi, AI mới sinh scenario, và chỉ từ những dòng được tick. Dòng QC bỏ tick không được sinh. Dòng chờ câu hỏi đã được trả lời thì AI áp dụng câu trả lời."
**Chỉ:** các TC mới `TC-LEAVE-104-00x`, mỗi TC có dòng `Covers: AC-x` và `Viewpoint`.

### Nhánh 2 — LEAVE-102: đã có TC

**5.** Gõ ở C: `/test-advisor LEAVE-102` *(khoảng 1,5 phút)*. Mở ở E: `docs/requirements/LEAVE-102/coverage-report.md`, rồi `test-proposal.md`
**Nói:** "LEAVE-102 đã có 5 case. AI gắn từng case với AC nó kiểm, rồi đo coverage: 4 trên 5 AC, AC-1 chưa có case. Proposal chỉ ra các case còn thiếu."
**Chỉ:** `Tỷ lệ AC đã bao phủ: 4/5 (80%)`, `AC chưa có TC: AC-1`; trong proposal các dòng chưa có TC ở bảng **Đối chiếu P → TC**.

**6.** QC duyệt trong E: chỉ giữ tick 2 dòng cần làm (dòng Permission của AC-1 "chỉ có đơn của nhân viên đang đăng nhập", và dòng Boundary của AC-4 "Đến ngày bằng Từ ngày"); bỏ tick các dòng còn lại chưa có TC. Lưu file.

**7.** Gõ ở C: `/test-advisor LEAVE-102` *(khoảng 1,5 phút)*. Gõ ở B: `git diff docs/scenarios/employee-leave-requests.md`
**Nói:** "Chạy lại sau khi QC duyệt: AI thêm đúng 2 case vào cuối scenario, không sửa case cũ nào. Coverage lên 100 %."
**Chỉ:** 2 TC mới `TC-LEAVE-102-006`, `TC-LEAVE-102-007`; gõ ở B `npm run coverage:ac -- LEAVE-102` → `5/5 (100%)`.

**8.** Gõ ở B: `git add docs && git commit -m "docs: scenario LEAVE-102, LEAVE-104 QC đã duyệt"`
**Nói:** "QC duyệt xong thì commit scenario."

---

## 2. Auth Session — nhiều tài khoản cùng role, khác quyền (5 phút)

**9.** Mở ở E: `project.config.yaml`, mục `auth.roles` và `auth.accountRules`
**Nói:** "Role quản lý có 2 tài khoản khác quyền: quản lý thường chỉ duyệt đơn dưới 4 ngày, quản lý cấp cao duyệt được cả đơn dài ngày. Case nào cần đúng tài khoản có quyền đó thì ghim vào `accountRules`, không cần sửa code test."
**Chỉ:** `manager: accounts:` có 2 dòng; 2 rule: `TC-LEAVE-103-003 → TEST_MANAGER_2_EMAIL`, `TC-LEAVE-103-004 → TEST_MANAGER_EMAIL`. File chỉ ghi tên biến, mật khẩu nằm trong `.env`.

**10.** Gõ ở A: `git checkout demo/phase2-app-v1` rồi `npm start`
**Nói:** "Đây là app bản V1."

**11.** Gõ ở B: `npm run clean && npm run test:batches` *(khoảng 45 giây)*
**Nói:** "Đợt 1 chạy song song 4 luồng, mỗi luồng một tài khoản nhân viên riêng. Đợt 2 chạy riêng các case đã ghim tài khoản."
**Chỉ:** ở B dòng `2 serial test(s) are left out of this run`, kết quả đợt 1 `8 passed, 2 failed`, đợt 2 `OK | 2 passed`; ở A các dòng `[đăng nhập] form quanly2@demo.local` và `quanly@demo.local`.
**Nói:** "Case duyệt đơn 5 ngày chạy bằng quản lý cấp cao và pass; case quản lý thường không duyệt được cũng pass, đúng phân quyền. 2 case fail còn lại em để dành cho phần report."

*(Muốn cho xem trong báo cáo: `npm run allure:generate && npm run allure:open`, mở TC-LEAVE-103-003, mục Parameters có `account (manager) = TEST_MANAGER_2_EMAIL`.)*

---

## 3. Test Report — V1 rồi V2 (6 phút)

**12.** Gõ ở B: `npm run report:run -- --label "V1"`
**Nói:** "Lượt vừa chạy được lưu thành kỳ V1: 10 pass, 2 fail. Các case mới sinh từ Test Advisor chưa có code nên ghi là chưa chạy, có lý do."
**Chỉ:** `Pass 10 · Fail 2 · Not executed 9 · Total 21`.

**13.** Mở ở E: `tests/e2e/features/manager-leave-approval/manager-leave-approval_test.ts`, trong case `TC-LEAVE-103-002`, thêm dòng ngay dưới `approvalPage.goto();`:
```ts
  I.waitForElement('[data-testid="request-table"]', 5);
```
Lưu, rồi gõ ở B: `git commit -am "test: chờ bảng trước khi từ chối trong TC-LEAVE-103-002"`
**Nói:** "Trong lúc chờ release mới, em gia cố test từ chối đơn: chờ bảng hiện rồi mới bấm."

**14.** Gõ ở A: `Ctrl+C`, `git checkout demo/phase2-app-v2`, `npm start`
**Nói:** "Dev deploy bản V2."

**15.** Gõ ở B: `npm run clean && npm run test:batches` *(khoảng 1 phút)* rồi `npm run report:run -- --label "V2"`
**Chỉ:** `6 passed, 4 failed`; `Pass 8 · Fail 4`.

**16.** Mở ở E: `test-history/summary.md`, kéo tới **Compare with the previous period** (hoặc `open test-history/summary.xlsx`)
**Nói:** "Báo cáo tự so V2 với V1: 3 case mới fail, 1 case đã hết fail vì dev sửa câu báo lỗi đăng nhập, 1 case vẫn fail. Báo cáo cũng ghi rõ giữa hai lần chạy cả code test lẫn app đều đã đổi."
**Chỉ:** `Test-code commit differs`, `App commit differs`; bảng `8 (-2)` / `4 (+2)`; **Newly FAIL (3)**: 102-003, 103-001, 103-002; **FAIL → PASS (1)**: 101-003; **Still FAIL (1)**: 102-004.

---

## 4. Failure Analysis (4 phút)

**17.** Gõ ở C: `/failure-analysis` *(khoảng 2 phút; bấm Yes khi Claude hỏi quyền)*
**Nói:** "Có 4 case fail. AI đọc requirement, scenario, code test, source app và lịch sử chạy, rồi kết luận từng case."

**18.** Đọc kết quả ở C (chi tiết: `output/failure-analysis/latest.md`)

| Case | Kết luận | Câu để nói |
|---|---|---|
| 103-001 Duyệt đơn | **Dev Code Issue** | "Requirement ghi 'Đã duyệt đơn', app V2 hiện câu khác. Test không đổi từ lần pass gần nhất, chỉ app đổi: lỗi của dev." |
| 102-004 Đến ngày trước Từ ngày | **Dev Code Issue** | "Case này chưa từng pass nên không có lịch sử để so; AI so thẳng requirement với source app và thấy app báo sai câu." |
| 102-003 Tạo đơn | **Automation Test Issue** | "Release note ghi thông báo hiện chậm 3 giây là cố ý, test lại kiểm tra ngay: lỗi của test, chỉ cần thêm thời gian chờ." |
| 103-002 Từ chối đơn | **Inconclusive** | "Từ lần pass gần nhất, cả app lẫn test của case này đều đổi, chính là chỗ em vừa sửa. AI không đoán mà nêu câu hỏi cho QC xác nhận." |

**19.** Gõ ở B: `git status`
**Nói:** "AI chỉ phân tích và đề xuất, không sửa file test hay scenario nào."

---

## 5. Report Bug (2 phút)

**20.** Gõ ở C: `/bug-report` *(khoảng 30 giây)*. Mở ở E: `output/bug-reports/<thời điểm>/index.md`, rồi một file bug
**Nói:** "Bug chỉ được tạo cho 2 case lỗi của dev. Case lỗi test và case Inconclusive bị bỏ qua, có ghi lý do. Mỗi bản nháp có đủ bước tái hiện, expected, actual, ảnh, video và tài khoản đã dùng; mức độ nghiêm trọng để QC quyết."
**Chỉ:** `Drafts: 2 · Skipped: 2`; mục **Skipped** nêu 102-003 (automation-test-issue) và 103-002 (inconclusive); trong file bug: Steps, Expected, Actual, Account, Severity `[QC to decide]`.

---

## Kết (1 phút)

**Nói:** "Một vòng làm việc của QC: Test Advisor lập kế hoạch và đo coverage theo requirement; chạy song song nhiều tài khoản, case cần quyền đặc biệt tự dùng đúng tài khoản; báo cáo tự so sánh giữa hai bản release; AI phân loại case fail kèm căn cứ; và bug chỉ được tạo cho lỗi thật của app."
