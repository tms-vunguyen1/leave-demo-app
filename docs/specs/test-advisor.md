# Spec: Test Advisor và bộ Test Viewpoint

## 1. Mục tiêu

Dùng AI hỗ trợ phân tích requirement, xác định phạm vi kiểm thử và đề xuất Test Case (TC), đồng thời đo được tỷ lệ Acceptance Criteria (AC) đã có TC bằng một con số tất định, không phải ước đoán của AI.

Người dùng là QC. Thành công nghĩa là:

- Trước khi viết test, QC nhận được một đề xuất kiểm thử gồm danh sách TC đề xuất (ID tạm, màn hình/chức năng, mô tả, viewpoint, AC tương ứng) và danh sách điểm chưa rõ cần QC/BA xác nhận.
- Sau khi có TC, QC nhận được báo cáo coverage nêu rõ AC chưa có TC, TC thiếu, TC nghi trùng và tỷ lệ AC đã được bao phủ.
- Tỷ lệ coverage, danh sách AC chưa có TC và danh sách TC thiếu theo đề xuất đều do script tính, nên chạy lại nhiều lần cho cùng một kết quả.

Ngoài phạm vi:

- Quét viewpoint trên toàn bộ màn hình. Advisor chỉ áp viewpoint cho các item mà AC đụng tới.
- Chặn CI theo ngưỡng tỷ lệ coverage. Test Advisor chỉ báo cáo.
- So scenario với code test. Việc này vẫn thuộc agent `coverage-checker` (command `check-coverage`).

## 2. Workflow

Agent `test-advisor` chạy trọn luồng mà không dừng chờ QC duyệt. Command `generate-scenario-from-requirement` gọi agent sau khi lấy requirement và mã nguồn.

```text
requirement.md
  → skill test-proposal            → test-proposal.md (AI tự tick)
  → validate:naming                → lỗi đề xuất? tự sửa, tối đa 2 lần
  → không có dòng [x] nào? không sinh scenario, chuyển thẳng sang báo cáo cuối
  → requirement-to-test-scenario (chỉ dòng [x])  → docs/scenarios/<slug>.md + bảng đối chiếu P → TC
  → validate:naming                → lỗi Covers/Viewpoint? tự sửa, tối đa 2 lần
  → checklist scenario-reviewer (chỉ báo cáo)
  → skill ac-coverage-report       → coverage-report.md
  → còn "TC thiếu (a)"? bổ sung một lần vào scenario vừa sinh, đo lại
  → báo cáo cuối: số liệu, câu hỏi Q còn mở, dòng đang chờ, đề xuất của AI
  → Generate Spec → Validate Spec → Check Coverage → Run Test → …
```

**Rẽ nhánh.** Bước đầu tiên, agent chạy `coverage:ac --json` để biết KEY đã có TC chưa. Sơ đồ trên là nhánh **chưa có TC**. Nhánh **đã có TC** không cần có sẵn `test-proposal.md`: skill `test-proposal` gán AC-ID nếu requirement còn thiếu, thêm dòng `**Covers:**` cho TC cũ khi xác định rõ AC, tạo hoặc cập nhật đề xuất với bảng đối chiếu điền sẵn TC đã có, rồi `ac-coverage-report` đo coverage. Thêm `**Covers:**` là thay đổi duy nhất trên scenario có sẵn và được liệt kê trong báo cáo. AC chưa có TC và "TC thiếu (a)" được chuyển sang `sync-scenario`, vì thêm TC vào scenario có sẵn thuộc luồng Sync.

Dòng "Bước tiếp" của `coverage:ac` và `coverage-report.md` được suy ra từ trạng thái (`nextStep` trong JSON): thiếu requirement hoặc AC-ID, chưa có TC, hoặc còn TC chưa có Covers khi chưa có `test-proposal.md` → `test-advisor`; còn TC chưa có Covers sau khi `test-advisor` đã chạy (đã có `test-proposal.md`) → QC tự ghi Covers; còn hàng đề xuất đã duyệt chưa có TC → QC review `test-proposal.md` rồi chạy lại `test-advisor` (nhánh B mới thêm TC); còn AC chưa có TC mà không có hàng đề xuất → `sync-scenario`; đủ TC mà chưa có code test → `generate-spec`; đã có code test → `check-coverage`.

**Luật dừng.** Pipeline chỉ dừng sớm khi: không có `requirement.md`; requirement không có cả AC lẫn Description; hoặc lỗi tất định vẫn còn sau số lần tự sửa. Câu hỏi Q còn mở, AC `[derived]`, đề xuất (b) hay cặp nghi trùng không làm pipeline dừng mà được đưa vào báo cáo cuối.

Hệ quả của việc rẽ nhánh: khi QC trả lời câu hỏi rồi chạy lại, dòng vừa được tick không tự thành TC mà xuất hiện trong mục "TC thiếu (a)" của báo cáo, làm danh sách việc cho `sync-scenario`.

Command `test-advisor-proposal` và `test-advisor-coverage` vẫn dùng được để chạy riêng từng bước. Với luồng CSV hoặc viết tay, chỉ thêm bước coverage ở cuối khi đã có `requirement.md`. Khi chưa có `test-proposal.md`, skill `requirement-to-test-scenario` vẫn chạy như trước để tương thích ngược, nhưng báo cảnh báo "scenario chưa qua Test Advisor".

## 3. Định dạng dữ liệu

> Bản định dạng mà agent và skill áp dụng nằm ở `.claude/rules/requirement-scenario-convention.md` (AC-ID, `test-proposal.md`, `coverage-report.md`). Mục 3 và mục 4 giải thích lý do thiết kế. Khi cần đổi định dạng, sửa rule trước rồi mới cập nhật phần giải thích ở đây.

### 3.1. Bộ Test Viewpoint — `docs/test-viewpoint.md`

- Giữ nguyên cột `VP ID | Category | Level 1 | Level 2 | Checkpoint | Viewpoint Type`, ID và nội dung. Đây là bộ dùng chung cho mọi dự án dựng từ base template này, nên không sửa riêng theo dự án.
- Giữ cả **sáu Viewpoint Type**: Happy Path, Validation, Permission, Boundary, Error Handling và Non-functional.
- Các con số trong tệp (20 record/page, 20 MB, 100.000 record, zoom 50%–200%) **chỉ là ví dụ**. Agent bắt buộc lấy giá trị thật từ requirement; nếu requirement không nêu, điểm đó được đưa vào danh sách điểm chưa rõ và agent không được dùng con số ví dụ.
- VP thuộc nhóm hiển thị (Layout, màu sắc, font, canh lề) và Non-functional vẫn được đề xuất thành TC nhưng TC đó mang tag `@manual`.

### 3.2. AC trong `requirement.md`

Nguồn AC luôn là tệp `docs/requirements/<KEY>/requirement.md`. Với requirement lấy từ Redmine, `<KEY>` là issue key; với scenario viết tay hoặc lấy từ CSV, `<KEY>` là mã module và QC tự tạo tệp theo cùng định dạng.

Mục `## Acceptance Criteria` giữ nguyên vị trí theo `requirement-scenario-convention.md`, nhưng mỗi AC có một ID ổn định:

```markdown
## Acceptance Criteria

- AC-1: Nhân viên tạo được đơn nghỉ phép với ngày bắt đầu và ngày kết thúc.
- AC-2 [derived]: Ngày kết thúc không được trước ngày bắt đầu.
- ~~AC-3~~ (removed in comment #4): Đơn được tự động duyệt khi nghỉ dưới 1 ngày.
```

- ID có dạng `AC-<n>`, đánh số tăng dần và **không bao giờ đánh lại**. AC bị bỏ được gạch đi kèm lý do và không dùng lại số đó.
- **Phân vai gán ID**, để không mâu thuẫn với quy tắc "không bịa AC" hiện có của `redmine-requirement-reader` và `requirement-scenario-convention.md`:
  - `redmine-requirement-reader` chỉ gán ID cho **AC tường minh** trong Redmine. Khi Redmine không có trường AC riêng, skill vẫn ghi đúng dòng `No explicit AC field — derived from Description` như convention hiện tại và không tự tách AC.
  - Skill `test-proposal` tách AC từ Description, ghi **bên dưới** dòng đánh dấu đó và gắn nhãn `[derived]`. AC `[derived]` được tính vào tỷ lệ ngay; nhãn chỉ để biết AC do AI tách ra. Nếu phải chờ QC duyệt, requirement không có mục AC sẽ luôn ra "không có AC", báo cáo vô dụng và vẫn còn một cổng duyệt tay. QC thấy AC nào sai thì gạch AC đó.
  - Với tệp do QC tự viết chưa có ID, `test-advisor-proposal` gán ID và báo cho QC biết.
- Khi `redmine-requirement-reader` lấy lại một issue đã có `requirement.md` (ví dụ trong luồng `sync-scenario`), skill phải **giữ nguyên AC-ID đã có**: AC trùng nội dung giữ ID cũ, AC mới nhận số tiếp theo, AC biến mất bị gạch kèm lý do.

### 3.3. Đề xuất kiểm thử — `docs/requirements/<KEY>/test-proposal.md`

Mẫu tệp, hình dạng bảng mà script đọc và quy tắc ID nằm ở `.claude/rules/requirement-scenario-convention.md`, mục `test-proposal.md`. Tệp gồm bốn mục: `## Phạm vi`, `## TC đề xuất` (dòng `P-xxx` có ô duyệt), `## Điểm chưa rõ cần QC/BA xác nhận` (`Q-xx`) và `## Đối chiếu P → TC`.

Quy tắc:

- **Phạm vi** chỉ gồm các item hoặc chức năng mà AC đụng tới. Thành phần ngoài phạm vi nhưng có rủi ro hồi quy được ghi thành một điểm chưa rõ để QC quyết định, không được đề xuất thành TC.
- **Danh sách màn hình/chức năng** do QC cung cấp; nếu không có, AI rút ra từ requirement và ghi một câu hỏi xác nhận phạm vi. Câu hỏi này không giữ các dòng lại; QC thu hẹp phạm vi bằng cách bỏ tick hoặc gạch dòng.
- **Loại thành phần** dùng để khớp với cột Category của VP, lấy theo thứ tự: requirement, `docs/page-outlines/*.yaml` nếu có, source code qua `pull-project-source` nếu đã cấu hình. Nếu cả ba nguồn đều không có thì ghi thành điểm chưa rõ, agent không được đoán.
- **Mỗi dòng P-xxx** ứng với một AC và một tình huống; một dòng có thể gom nhiều VP cùng loại (ví dụ "để trống" gom VP Bắt buộc và VP Space) để tránh nổ số lượng TC. Dòng sinh ra từ viewpoint mà không gắn AC nào ghi `—` ở cột AC.
- **Bảng đối chiếu** do `requirement-to-test-scenario` điền khi sinh scenario. Scenario không có dòng `Proposal`.
- **Ý nghĩa dấu tick.** `[x]` là đã duyệt: chỉ dòng `[x]` chưa bị gạch mới được sinh thành TC và được tính ở mục "TC thiếu (a)". Lần đầu, AI tick mọi dòng không phụ thuộc câu hỏi còn mở; dòng phụ thuộc giữ `[ ]` và ghi `(chờ Q-xx)`. QC có thể bỏ tick để hoãn, hoặc gạch `~~P-xxx~~ (QC bỏ: <lý do>)` để bỏ hẳn. Ô `[x]` của câu hỏi nghĩa là câu trả lời đã được áp vào các dòng.

### 3.4. Metadata của TC trong scenario

Ngay dưới tiêu đề `### Test Case`, mỗi TC có thêm hai dòng:

```markdown
### Test Case: TC-LEAVE-002 [AC+Code-confirmed] Ngày kết thúc trước ngày bắt đầu

**Covers:** AC-2
**Viewpoint:** VP-0xx (Validation)

**Pre-condition:** …
```

- `**Covers:**` **bắt buộc** với TC sinh từ AC; liệt kê một hoặc nhiều AC. TC không xuất phát từ AC (ví dụ `[Code-inferred]` hoặc TC chỉ đến từ viewpoint) ghi `**Covers:** —` và không được tính vào tử số của tỷ lệ.
- `**Viewpoint:**` là **tuỳ chọn**; dòng này phục vụ báo cáo theo viewpoint, còn tỷ lệ coverage chỉ dựa trên AC.
- Scenario cũ chưa có hai dòng này chỉ bị báo cảnh báo, không chặn CI. Khi KEY đã có TC, Test Advisor tự thêm `**Covers:**` cho TC cũ đã xác định rõ AC và liệt kê trong báo cáo để QC kiểm tra hoặc hoàn tác; TC chưa rõ AC được để nguyên cho QC tự ghi.

## 4. Báo cáo coverage — `docs/requirements/<KEY>/coverage-report.md`

**Cách xác định TC thuộc một KEY.** Tên tệp scenario theo dạng `{scope}-{module}`, không theo KEY, nên script không tìm theo tên tệp. Script quét toàn bộ `docs/scenarios/*.md` và coi một TC thuộc `<KEY>` khi:

- Phần nằm giữa `TC-` và `-NNN` trong ID của TC trùng khớp chính xác với `<KEY>` (không so tiền tố, nên KEY `HAIJ` không nhận `TC-HAIJ-123-001`). Quy tắc này áp dụng cho cả TC sinh từ Redmine (`TC-HAIJ-123-001`) lẫn TC viết tay hoặc từ CSV (`TC-LEAVE-001`, khi đó KEY chính là mã module); hoặc
- TC đó xuất hiện trong bảng đối chiếu P → TC của `test-proposal.md`.

`AC-n` trong `Covers` của một TC luôn được hiểu theo `requirement.md` của KEY mà TC đó thuộc về.

**"Màn hình"** trong bảng dưới là giá trị `## Page:` của tệp scenario chứa TC.

| Mục | Định nghĩa | Thực hiện |
|---|---|---|
| AC chưa có TC | AC còn hiệu lực (không bị gạch; AC `[derived]` cũng tính) mà không TC nào có `Covers` trỏ tới | Script |
| Tỷ lệ AC đã bao phủ | Số AC còn hiệu lực có ít nhất một TC chia cho tổng số AC còn hiệu lực | Script |
| TC thiếu (a) | Dòng P-xxx đã được duyệt nhưng không có TC trong bảng đối chiếu, hoặc TC đối chiếu không tồn tại trong scenario | Script |
| TC thiếu (b) | AC đã có TC nhưng thiếu một Viewpoint Type đáng lẽ áp được (ví dụ AC có field nhập liệu nhưng chỉ có Happy Path) | AI, gắn nhãn "đề xuất" |
| TC trùng | Script lọc các cặp **ứng viên** có cùng `Covers`, cùng `Viewpoint` và cùng màn hình; AI so Steps và Expected Result để kết luận "trùng" hay "khác dữ liệu". Khi TC không có dòng `Viewpoint` (dòng này tuỳ chọn), khóa so khớp chỉ còn `Covers` và màn hình | Script lọc, AI xác nhận |
| AC do AI tách từ mô tả | AC mang nhãn `[derived]`; vẫn được tính, nhưng được liệt kê thành một dòng riêng để QC kiểm tra | Script |

- Báo cáo không bao giờ tự xoá hoặc sửa TC.
- Báo cáo kết thúc bằng dòng "Bước tiếp", chép nguyên văn `nextStep` trong JSON của `coverage:ac` (suy ra từ trạng thái, xem mục 2).
- Nếu không có `requirement.md`, hoặc `requirement.md` chưa có AC-ID nào (chưa qua Test Advisor), thì không tính tỷ lệ và báo rõ "không có nguồn AC", không trả về 0% hay 100%.
- Nếu mẫu số bằng 0 (mọi AC đều bị gạch) thì báo "không có AC còn hiệu lực", không trả về 0% hay 100%.

## 5. Đóng gói

| Thành phần | Đường dẫn | Vai trò |
|---|---|---|
| Rule | `.claude/rules/requirement-scenario-convention.md` | Nơi duy nhất giữ định dạng AC-ID, `test-proposal.md`, `coverage-report.md` và ý nghĩa dấu tick |
| Skill | `.claude/skills/test-proposal/SKILL.md` (`model: sonnet`) | Requirement + bộ viewpoint → `test-proposal.md` |
| Skill | `.claude/skills/ac-coverage-report/SKILL.md` (`model: sonnet`) | Chạy `coverage:ac --json` một lần và ghi `coverage-report.md` |
| Agent | `.claude/agents/test-advisor.md` (`model: sonnet`) | Rẽ nhánh theo việc KEY đã có TC chưa, điều phối pipeline ở mục 2 và áp luật dừng |
| Command | `.claude/commands/generate-scenario-from-requirement.md` (`model: sonnet`) | Điểm vào tự động chính: lấy requirement, mã nguồn, rồi gọi agent |
| Command | `.claude/commands/test-advisor.md` (`model: sonnet`) | Điểm vào khi `requirement.md` đã có trong repo: gọi agent, agent tự rẽ nhánh theo việc KEY đã có TC hay chưa |
| Command | `.claude/commands/test-advisor-proposal.md`, `test-advisor-coverage.md` (`model: sonnet`) | Chạy riêng từng skill |
| Hàm thuần | `tests/helpers/coverage/acCoverage.ts` | Parse `requirement.md`, `test-proposal.md`, scenario và `docs/test-viewpoint.md`; tính các mục do script làm. |
| CLI | `config/acCoverageCli.ts`, `npm run coverage:ac -- <KEY>` | In JSON cho agent và tóm tắt cho người đọc |
| Kiểm tra | `validate:naming` mở rộng | AC-ID trong `Covers` phải tồn tại; VP-ID trong `Viewpoint` phải tồn tại; TC thiếu `Covers` thì cảnh báo. Với `test-proposal.md`: AC và VP của mỗi dòng phải tồn tại, ô Viewpoint phải có nhãn loại và mọi VP phải đúng loại đó (lỗi); dòng trỏ tới AC đã gạch, hoặc dòng `[x]` còn chờ câu hỏi chưa có câu trả lời, chỉ bị cảnh báo. Khi không có `requirement.md` tương ứng với KEY của TC, hoặc `requirement.md` chưa có AC-ID nào (chưa qua Test Advisor), chỉ **cảnh báo** "không có nguồn AC", không báo lỗi, để dự án không commit `docs/requirements/` và luồng cũ không bị chặn CI qua `validate:spec` |

## 6. Chạy lại và thay đổi requirement

- Chạy lại skill `test-proposal` **cập nhật** `test-proposal.md` cũ chứ không ghi đè. Chỉnh sửa tay của QC luôn được giữ: P-xxx đã có giữ nguyên ID, dấu tick, nội dung và dòng đối chiếu; dòng QC bỏ tick vẫn ở trạng thái hoãn; dòng QC gạch vẫn bị gạch. Đề xuất mới được thêm tiếp số và tick theo quy tắc lần đầu; đề xuất không còn phù hợp bị gạch kèm lý do.
- Câu trả lời của QC cho điểm chưa rõ được giữ nguyên trong tệp và dùng làm input. Câu hỏi có câu trả lời mà ô còn `[ ]` được xem là mới: dòng đang chờ câu hỏi đó được cập nhật, ghi chú `(cập nhật theo Q-xx)` và được tick, rồi câu hỏi được tick `[x]` để đánh dấu đã áp.
- Khi requirement đổi mà scenario chưa được sinh, chỉ cần chạy lại pipeline. Khi scenario đã được sinh, mọi thay đổi scenario vẫn đi qua `sync-scenario` → Apply Scenario Sync. Pipeline chỉ cập nhật đề xuất, ghi báo cáo coverage và nhắc chạy `sync-scenario`, **không tự sửa scenario có sẵn**, ngoại trừ thêm dòng `**Covers:**` còn thiếu cho TC cũ đã xác định rõ AC (nhánh đã có TC).
- Ngôn ngữ của `test-proposal.md` và `coverage-report.md` theo ngôn ngữ đã thống nhất của dự án, mặc định là tiếng Việt như bộ viewpoint. ID, đường dẫn và thuật ngữ kỹ thuật giữ nguyên.

## 7. Lệnh

```text
npm run coverage:ac -- <KEY>            # tóm tắt cho người đọc
npm run coverage:ac -- <KEY> --json     # JSON cho agent
```

## 8. Chiến lược kiểm thử

Mọi con số của script được kiểm chứng tất định. Fixture đặt tại `tests/unit/fixtures/ac-coverage/`, gồm `requirement.md`, `test-proposal.md` và một scenario được cố ý cài các lỗi sau:

- `requirement.md` có sáu AC: AC-1 đến AC-6, trong đó AC-3 bị gạch và AC-5 mang nhãn `[derived]`. Như vậy mẫu số là **5** (AC-1, AC-2, AC-4, AC-5, AC-6), và AC-5 phải hiện ở dòng "AC do AI tách từ mô tả".
- AC-6 không có TC nào, nên tỷ lệ phải đúng **4/5 = 80%** và AC-6 phải nằm trong mục "AC chưa có TC".
- Một dòng P-xxx đã duyệt không có TC, nên phải xuất hiện ở mục "TC thiếu (a)".
- Hai TC cùng `Covers`, cùng `Viewpoint` và cùng màn hình, nên phải nằm trong danh sách ứng viên trùng.
- Một TC ghi `Covers: AC-9` (AC không tồn tại) và một TC có VP-ID sai, nên `validate:naming` phải báo lỗi.
- Một fixture phụ có mọi AC đều bị gạch, nên báo cáo phải ghi "không có AC còn hiệu lực" thay vì một tỷ lệ phần trăm.

Unit test so khớp đúng từng con số và từng ID.

## 9. Ranh giới

**Luôn làm**
- Để script tính mọi con số; AI chỉ phán đoán các mục được ghi "AI" ở mục 4 và luôn gắn nhãn "đề xuất".
- Giữ tương thích ngược: scenario cũ và luồng không có `test-proposal.md` vẫn chạy được, chỉ bị cảnh báo.
- Tôn trọng chỉnh sửa tay của QC trong `test-proposal.md` ở mọi lần chạy lại.

**Hỏi trước**
- Thêm cột vào `docs/test-viewpoint.md` hoặc sửa nội dung VP.
- Chặn CI theo ngưỡng coverage.

**Không bao giờ**
- Dùng con số ví dụ của bộ viewpoint thay cho giá trị trong requirement.
- Sửa scenario có sẵn từ pipeline hoặc từ báo cáo coverage. Pipeline chỉ được ghi vào scenario do chính lượt chạy đó sinh ra; ngoại lệ duy nhất là thêm dòng `**Covers:**` còn thiếu cho TC cũ ở nhánh đã có TC, và mọi dòng thêm vào đều được liệt kê trong báo cáo.
- Xoá hoặc gộp TC, kể cả khi đã xác nhận trùng.
- Đánh số lại AC-ID hoặc P-xxx đã có.
- Bịa AC không có căn cứ trong requirement.

## 10. Giới hạn đã biết

- Mục "TC thiếu (b)" và kết luận "trùng" là phán đoán của AI, nên có thể sai; báo cáo luôn ghi nhãn "đề xuất" và QC là người quyết định.
- Tỷ lệ coverage chỉ cho biết mỗi AC có ít nhất một TC, không cho biết TC đó đủ sâu. Độ sâu được phản ánh một phần qua mục "TC thiếu (b)".
- Chất lượng phát hiện loại thành phần phụ thuộc nguồn có sẵn; khi chỉ có requirement, nhiều item sẽ rơi vào danh sách điểm chưa rõ.
- Scenario cũ không có `Covers` sẽ làm tỷ lệ thấp hơn thực tế cho đến khi QC bổ sung.
- AI tự duyệt các dòng đề xuất và AC `[derived]` được tính ngay, nên một dòng hay một AC do AI hiểu sai có thể lọt vào scenario và tỷ lệ cho đến khi QC bỏ tick hoặc gạch. Báo cáo cuối liệt kê AC `[derived]` để QC kiểm tra.
- Bỏ tick hoặc gạch một dòng đã có TC không xoá TC đó khỏi scenario; TC vẫn được tính vào tỷ lệ cho đến khi QC bỏ nó qua `sync-scenario`.
- Sau lần chạy đầu, KEY đã có scenario nên pipeline không tự sinh TC cho dòng mới được tick; các dòng này hiện ở mục "TC thiếu (a)" và đi qua `sync-scenario`.
