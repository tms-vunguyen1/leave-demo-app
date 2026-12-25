# Kịch bản demo Automation Testing Phase 2

**Thời lượng:** khoảng 25 phút
**Dự án demo:** Đơn nghỉ phép (`leave-demo-app`), branch `demo/phase2`
**Kịch bản Phase 1:** [kich-ban.md](kich-ban.md)

Tài liệu này hướng dẫn từng bước demo 5 hạng mục của Phase 2. Mọi thao tác đều là lệnh gõ tay như QC làm hằng ngày (`git`, `npm`, Claude Code); không có script hay lệnh tắt. Mỗi phần được trình bày theo cấu trúc giống kịch bản Phase 1:

**Mục tiêu:** Nội dung cần chứng minh.

**Cải tiến được chứng minh:** *Trước* (vấn đề cũ), *Sau* (cách làm mới), *Nhìn vào đâu* (bằng chứng trên màn hình).

**Lời dẫn:** Nội dung người trình bày có thể sử dụng.

**Thao tác:** Các lệnh gõ trong terminal hoặc Claude Code.

**Kết quả cần đạt:** Những điểm cần chỉ ra.

**Phương án dự phòng:** File trong `docs/reports/demo/backup-phase2/`, lấy từ buổi tập ngày 25/12/2026.

Mọi lệnh và thời lượng dưới đây đã được tập thật trên máy demo.

## 1. Thông tin chung

### 1.1. Branch demo

Branch `demo/phase2` là code của 5 pull request Phase 2 (#17–#21) gộp lại, cùng bộ test của app Đơn nghỉ phép. Các PR chưa merge vào `main`, nên branch này chỉ dùng cho demo. Branch `main` của repo vẫn là framework sau Phase 1, dùng làm đối chứng "trước cải tiến" ở phần 4.

| Hạng mục Plan | Pull request | Phần demo |
|---|---|---|
| 1. Execution & Reporting | #17 | Phần 1 |
| 3. Failure Analysis | #18 | Phần 2 |
| 4. Bug Report | #19 | Phần 3 |
| 5. Account & Session | #21 | Phần 4 |
| 2. Test Advisor | #20 | Phần 5 |

### 1.2. App đang test

Giống dự án thật, source app được clone vào `.app-under-test/web/` (quy ước của framework, skill `pull-project-source`). Framework đọc commit của bản clone này để biết đang test phiên bản app nào, và AI đọc source app ở đây khi phân tích lỗi. "Dev deploy release 2" chỉ là `git checkout` sang bản mới rồi chạy lại app.

| | Release 1 (`demo-v1`) | Release 2 (`demo/release-v2`) |
|---|---|---|
| Tạo đơn thành công | "Đã gửi đơn thành công" hiện ngay | Nội dung giữ nguyên, hiện trễ tối đa 3 giây (release note ghi đây là thiết kế mới) |
| Quản lý duyệt đơn | "Đã duyệt đơn" | "Duyệt đơn thành công" (release note không nhắc) |

Hai biến khi chạy app là cờ của app demo, mặc định tắt:

- `DEMO_EXTRA_EMPLOYEES=3`: thêm 3 tài khoản nhân viên (`nhanvien2`…`nhanvien4`), để mỗi worker chạy song song có tài khoản riêng.
- `SINGLE_SESSION=1`: mỗi tài khoản chỉ được một phiên đăng nhập; đăng nhập mới sẽ đá phiên cũ, như nhiều hệ thống thật.

## 2. Chuẩn bị trước buổi demo

### 2.1. Cài đặt (một lần)

```bash
cd leave-demo-app
git checkout demo/phase2
npm ci
git clone https://github.com/tms-vunguyen1/leave-demo-app.git .app-under-test/web
```

Trong `.env` (không commit), ngoài các biến như Phase 1, thêm 3 cặp tài khoản nhân viên. Tên biến có sẵn trong `.env.sample`; email là `nhanvien2@demo.local` … `nhanvien4@demo.local`, mật khẩu giống tài khoản nhân viên (xem `demo-app/README.md`).

### 2.2. Bố trí màn hình

| Cửa sổ | Thư mục | Dùng cho |
|---|---|---|
| Terminal A (app) | `leave-demo-app/.app-under-test/web/demo-app` | Chạy app. Log của app hiện ở đây, mỗi lần đăng nhập in một dòng `[đăng nhập] … <email>` |
| Terminal B (test) | `leave-demo-app` | Chạy test, báo cáo |
| Terminal C (AI) | `leave-demo-app`, chạy `claude` | Failure Analysis, Bug Report, Test Advisor |
| Editor | `leave-demo-app` | Mở báo cáo, `project.config.yaml` |

Chữ terminal để cỡ lớn. Không mở `.env` và file trace `.zip` trong `output/` khi chia sẻ màn hình (trace giữ nguyên mật khẩu đã gõ).

### 2.3. Trạng thái sạch trước khi bắt đầu (và giữa các lần tập)

Terminal B:

```bash
git checkout demo/phase2
git checkout . && git clean -fd        # bỏ test-history và file AI sinh ra ở lần tập trước
rm -rf output allure-results
```

Mở Claude Code một lần ở terminal C để chấp nhận hộp thoại "trust this folder". Claude sẽ hỏi quyền trước mỗi lệnh không chỉ đọc (khoảng 3–6 lần mỗi bước AI). Mỗi lần đọc lệnh rồi chọn **Yes**, hoặc "Yes, and don't ask again" cho lệnh `npm run …` lặp lại. Đây cũng là ý để nói: mọi lệnh AI chạy đều qua tay QC.

---

## 3. Kịch bản trình diễn

### 0–1 phút | Mở đầu

**Lời dẫn:** "Sau Phase 1, mỗi lần chạy test QC có Allure và `report:fail`. Phase 2 trả lời bốn câu hỏi còn thiếu: lần này khác lần trước thế nào, fail do app hay do test, bug viết thế nào cho đủ, và chạy song song nhiều tài khoản có an toàn không. Cuối cùng là AI giúp lập kế hoạch coverage từ requirement."

### 1–6 phút | Phần 1: Chạy release 1, dev deploy release 2, so sánh hai kỳ

**Mục tiêu:** Mỗi lần chạy được ghi thành một kỳ có lịch sử; so hai kỳ chỉ ra ngay TC nào mới fail và phiên bản app đã đổi.

**Cải tiến được chứng minh:**

- *Trước:* Allure chỉ xem từng lần chạy; không lưu lịch sử, không so sánh.
- *Sau:* `npm run report:run` ghi kỳ vào `test-history/`, sinh `summary.md` và `summary.xlsx` (4 sheet), tự so với kỳ trước.
- *Nhìn vào đâu:* mục **Compare with the previous period** trong `test-history/summary.md`.

**Thao tác:**

Terminal A (release 1):

```bash
git checkout demo-v1
DEMO_EXTRA_EMPLOYEES=3 npm start
```

Terminal B:

```bash
npm run clean && npm run test:batches        # khoảng 30 giây: OK | 10 passed
npm run report:run -- --label "Release 1"
```

**Lời dẫn:** "Dev vừa deploy release 2."

Terminal A: `Ctrl+C`, rồi

```bash
git checkout demo/release-v2
DEMO_EXTRA_EMPLOYEES=3 npm start
```

Terminal B:

```bash
npm run clean && npm run test:batches        # khoảng 45 giây: FAIL | 8 passed, 2 failed
npm run report:run -- --label "Release 2"
```

Mở `test-history/summary.md` trong editor (hoặc `open test-history/summary.xlsx`).

**Kết quả cần đạt:**

- `report:run` in `Pass 8 · Fail 2 · Skip 0 · Not executed 1 · Total 11`. TC `@manual` được tính là *Not executed* có lý do.
- Cảnh báo `⚠️ App commit differs: "web@abe93f18" and "web@d4ccdafb"`: công cụ tự biết hai kỳ chạy trên hai phiên bản app.
- Bảng số lượng `8 (-2)` pass, `2 (+2)` fail.
- **Newly FAIL (2):** `TC-LEAVE-102-003` (tạo đơn), `TC-LEAVE-103-001` (duyệt đơn).
- Phần **Periods** của mỗi kỳ ghi phạm vi chạy, môi trường, commit của test code và của app.

**Phương án dự phòng:** `backup-phase2/1-summary-release2.md`.

### 6–10 phút | Phần 2: Fail do app hay do test?

**Mục tiêu:** Với từng TC fail, AI kết luận lỗi do app (Dev Code Issue), do test (Automation Test Issue) hay chưa đủ căn cứ (Inconclusive), kèm bằng chứng; AI không tự sửa gì.

**Cải tiến được chứng minh:**

- *Trước:* `report:fail` gán nhóm theo message lỗi; hai TC này chỉ là `selector` và `timeout`, không biết nguyên nhân.
- *Sau:* lệnh `/failure-analysis` thu thập requirement, scenario, test code, source app, diff so với lần PASS gần nhất (chính kỳ Release 1 vừa ghi), rồi kết luận theo bộ quy tắc.
- *Nhìn vào đâu:* tổng kết của AI và `output/failure-analysis/latest.md`.

**Thao tác:**

Terminal B (cho thấy công cụ cũ):

```bash
npm run report:fail
```

Mở `output/fail-reports/latest.md`, chỉ cột **Category**.

Terminal C, gõ `claude`, rồi:

```text
/failure-analysis
```

Mất khoảng 1,5 phút. Trong lúc chờ, giải thích bảng quy tắc trong `.claude/skills/failure-analysis/SKILL.md`.

**Kết quả cần đạt:**

- `Dev Code Issue 1 · Automation Test Issue 1 · Inconclusive 0`.
- **TC-LEAVE-103-001 → Dev Code Issue:** requirement AC2, scenario và test đều là "Đã duyệt đơn"; app release 2 hiện "Duyệt đơn thành công" (`server.js`). Test không đổi so với lần PASS gần nhất, chỉ app đổi. Đề xuất: tạo bug.
- **TC-LEAVE-102-003 → Automation Test Issue:** release note ghi thông báo hiện trễ 3 giây là thiết kế mới; hàm `seeFlashMessage` kiểm tra ngay, không chờ. Đề xuất: thêm chờ (`I.waitForText`), giữ nguyên expected.
- Terminal B: `git status` chỉ có `test-history/`; AI không sửa scenario, test hay app.

Nếu AI ra Inconclusive: "Inconclusive kèm câu hỏi cho QC là hành vi đúng khi thông tin có hai cách hiểu cùng hợp lý", rồi đọc câu hỏi AI đưa ra. Ở đợt nghiệm thu, 5 tình huống × 3 lần đều đúng (15/15).

**Phương án dự phòng:** `backup-phase2/2-fail-report-cu.md`, `backup-phase2/2-failure-analysis.md`.

### 10–12 phút | Phần 3: Bug report chỉ cho lỗi của app

**Mục tiêu:** Bug report được sinh từ kết luận của phần 2, chỉ cho TC là lỗi của app, đủ thông tin để dev tái hiện.

**Cải tiến được chứng minh:**

- *Trước:* QC tự viết bug, tự gom ảnh, log.
- *Sau:* `/bug-report` dựng bản nháp theo mẫu, lấy bước tái hiện từ scenario, gắn evidence, ghi đúng tài khoản đã chạy.
- *Nhìn vào đâu:* `output/bug-reports/<thời điểm>/TC-LEAVE-103-001.md`.

**Thao tác:** Terminal C:

```text
/bug-report
```

Khoảng 30 giây. Mở file bug vừa sinh.

**Kết quả cần đạt:**

- Chỉ có **một** bản nháp, cho `TC-LEAVE-103-001`; `TC-LEAVE-102-003` bị bỏ qua vì là lỗi test (đi theo Fix Rerun).
- Đủ các mục: Title, Environment, Related TC / Requirement, Preconditions, Test Data, Steps to Reproduce, Expected, Actual, Evidence (ảnh, video, trace).
- **Account** là tài khoản đã dùng khi chạy (`TEST_MANAGER_EMAIL`).
- Severity / Priority để `[QC to decide]`; có cảnh báo trace chưa che giá trị đã gõ.

Mở xong kết quả phần 2 và 3 trước khi sang phần 4: phần 4 có bước checkout `main`, và lệnh `npm run clean` của `main` xoá cả thư mục kết quả AI.

**Phương án dự phòng:** `backup-phase2/3-bug-TC-LEAVE-103-001.md`.

### 12–18 phút | Phần 4: Chạy song song nhiều tài khoản

**Mục tiêu:** Mỗi worker chạy song song dùng một tài khoản riêng, kể cả khi hệ thống chỉ cho một phiên mỗi tài khoản; thiếu tài khoản thì dừng ngay từ đầu.

**Cải tiến được chứng minh:**

- *Trước (branch `main`):* mỗi role một tài khoản dùng chung cho mọi worker; hệ thống một phiên thì các worker đá phiên của nhau.
- *Sau:* `auth.roles.<role>.accounts` khai nhiều tài khoản; mỗi worker nhận một tài khoản, session lưu theo tài khoản, Allure ghi tài khoản của từng TC.
- *Nhìn vào đâu:* kết quả chạy, các dòng `[đăng nhập]` ở terminal A, tham số `account (employee)` trong Allure.

**Lời dẫn:** "Giả sử hệ thống chỉ cho mỗi tài khoản một phiên đăng nhập. Chạy 4 worker song song, trước và sau cải tiến."

Terminal A: `Ctrl+C`, rồi

```bash
git checkout demo-v1
DEMO_EXTRA_EMPLOYEES=3 SINGLE_SESSION=1 npm start
```

**4a. Trước — branch `main`.** Terminal B:

```bash
git checkout main
npm run clean && npm run test:parallel       # khoảng 40 giây
```

**Kết quả cần đạt:** `FAIL | 8 passed, 2 failed`. Ở terminal A, mọi dòng đăng nhập nhân viên đều là `nhanvien@demo.local`: 4 worker dùng chung một tài khoản và đá phiên của nhau.

**4b. Sau — branch `demo/phase2`.** Terminal A: `Ctrl+C` rồi chạy lại đúng lệnh trên (phím mũi tên lên) để log bắt đầu lại. Terminal B:

```bash
git checkout demo/phase2
npm run clean && npm run test:parallel       # khoảng 30 giây
```

Mở `project.config.yaml`, chỉ `auth.roles.employee.accounts`: 4 tài khoản, chỉ ghi tên biến môi trường, không có giá trị.

**Kết quả cần đạt:** `OK | 10 passed`. Ở terminal A, các worker đăng nhập bằng `nhanvien2`, `nhanvien3`… Muốn cho xem trong báo cáo: `npm run allure:generate && npm run allure:open`, mở một TC, mục Parameters có `account (employee)` = tên biến tài khoản đã dùng.

**4c. Thiếu tài khoản.** Trong `project.config.yaml`, thêm `#` vào đầu 3 dòng `TEST_EMPLOYEE_2_EMAIL`, `TEST_EMPLOYEE_3_EMAIL`, `TEST_EMPLOYEE_4_EMAIL`, lưu file. Terminal B:

```bash
npm run test:parallel                        # dừng sau vài giây
git checkout project.config.yaml             # trả lại 4 tài khoản
```

**Kết quả cần đạt:** `Error: Account check failed - this run cannot start: Role "employee" has 1 account(s) but this run needs 3…`. Lần chạy dừng **trước khi mở trình duyệt**, nêu rõ role và số tài khoản thiếu.

**Nói thêm (không cần chạy):** session được lưu theo từng tài khoản và dùng lại ở lần chạy sau; session hết hạn thì tự đăng nhập lại đúng tài khoản đó; dữ liệu seed qua API được dọn sau mỗi lượt.

**Phương án dự phòng:** `backup-phase2/4a-main-test-parallel.log`, `backup-phase2/4b-phase2-test-parallel.log`.

### 18–24 phút | Phần 5: Test Advisor lập kế hoạch coverage

**Mục tiêu:** Từ requirement, AI đề xuất TC theo bộ Test Viewpoint, gán AC cho TC đã có; coverage theo AC là số liệu tính được, không phải AI ước lượng.

**Cải tiến được chứng minh:**

- *Trước:* không đo được scenario phủ bao nhiêu phần requirement; thiếu TC nào phụ thuộc kinh nghiệm từng người.
- *Sau:* `/test-advisor-proposal` đề xuất TC (kèm Viewpoint và AC) và câu hỏi cho QC/BA; `npm run coverage:ac` tính tỷ lệ AC đã có TC; `/test-advisor-coverage` diễn giải chỗ còn thiếu.
- *Nhìn vào đâu:* `docs/requirements/LEAVE-102/test-proposal.md`, kết quả `coverage:ac`, `coverage-report.md`.

App không cần chạy ở phần này (terminal A: `Ctrl+C`).

**Thao tác:**

Terminal B (trước khi có Advisor):

```bash
npm run coverage:ac -- LEAVE-102
```

**Kết quả cần đạt:** "requirement.md chưa có AC-ID … Không tính tỷ lệ"; cả 5 TC chưa gắn AC.

Terminal C:

```text
/test-advisor-proposal LEAVE-102
```

Khoảng 1,5 phút. Mở `docs/requirements/LEAVE-102/test-proposal.md`.

**Kết quả cần đạt:**

- Requirement được gán AC-1 … AC-5.
- Khoảng 20 dòng đề xuất `P-xxx`, mỗi dòng có Viewpoint (`VP-xxx` và loại: Happy Path, Validation, Permission, Boundary, Error Handling) và AC. Dòng `[ ]` là đang chờ câu hỏi.
- Câu hỏi `Q-xx` cho QC/BA ở những chỗ requirement chưa rõ (format ngày, trường bắt buộc, giá trị mặc định của bộ lọc…). AI hỏi thay vì đoán.
- Scenario chỉ được thêm dòng `**Covers:**` cho TC đã có (Terminal B: `git diff docs/scenarios`); AI báo rõ để QC giữ hoặc bỏ.

Terminal B:

```bash
npm run coverage:ac -- LEAVE-102
```

**Kết quả cần đạt:** ở buổi tập là `4/5 (80%)`, AC-1 chưa có TC, các dòng đề xuất đã duyệt mà chưa có TC, cặp nghi trùng `TC-LEAVE-102-001 ↔ TC-LEAVE-102-002`. Con số phụ thuộc AC mà AI vừa gán ở bước trước, nên có thể lệch một chút giữa các lần chạy.

Terminal C:

```text
/test-advisor-coverage LEAVE-102
```

Khoảng 40 giây. Mở `docs/requirements/LEAVE-102/coverage-report.md`.

**Kết quả cần đạt:** phần số liệu giống hệt `coverage:ac`; phần "Thiếu Viewpoint Type" nêu ví dụ AC-4 ("Đến ngày sau hoặc bằng Từ ngày") mới có Validation, thiếu **Boundary** (Đến ngày = Từ ngày); cặp 001 ↔ 002 được kết luận *khác dữ liệu*, giữ cả hai. Các mục phán đoán đều gắn nhãn "đề xuất".

**Phương án dự phòng:** `backup-phase2/5-test-proposal.md`, `backup-phase2/5-coverage-report.md`.

### 24–25 phút | Kết

**Lời dẫn:** "Cả 5 hạng mục đã được nghiệm thu: mỗi bài lặp 3 lần, có đối chứng với `main`, đáp án viết trước khi chạy AI. Các lỗi tìm được trong lúc nghiệm thu đã sửa trên đúng PR. Bước tiếp theo là review, merge 5 PR, và chạy lại trên môi trường thật của dự án."

---

## 4. Khi có sự cố

| Tình huống | Xử lý |
|---|---|
| App không lên (cổng 3000 bận) | `lsof -iTCP:3000 -sTCP:LISTEN` tìm tiến trình đang giữ cổng, tắt nó, chạy lại `npm start` |
| Phần 1 không ra đúng 2 TC fail | Terminal A: `git log -1 --oneline` phải là commit release 2 (`d4ccdaf`); máy chậm gây timeout thì dùng bản dự phòng |
| Claude báo hết hạn mức hoặc chạy quá 5 phút | `Esc`, mở file dự phòng của phần đó và giải thích trên file |
| Chạy nhầm thứ tự | Làm lại mục 2.3 rồi bắt đầu lại từ phần 1 (mất khoảng 2 phút) |

## 5. Nhật ký tập

| Ngày | Nội dung | Kết quả |
|---|---|---|
| 25/12/2026 | Tập đủ 5 phần trên branch `demo/phase2` | Phần 1: Release 1 `10 passed`, Release 2 `8 passed, 2 failed`, Newly FAIL đúng 2 TC, có "App commit differs". Phần 2 (92 giây): 103-001 Dev, 102-003 Automation. Phần 3 (23 giây): một bug cho 103-001. Phần 4: `main` 8/2, mọi nhân viên đăng nhập `nhanvien@`; `demo/phase2` 10/10, mỗi worker một tài khoản; thiếu tài khoản dừng trước khi mở trình duyệt. Phần 5: proposal 77 giây, coverage 4/5 (80 %), coverage report 37 giây |
