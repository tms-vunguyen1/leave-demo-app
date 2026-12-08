# Tham chiếu mã và trạng thái — Sync Scenario

Tài liệu này giải thích các mã (code), trạng thái (status) và thông tin được hiển thị trong Gap Report do skill [`sync-scenario`](../.claude/skills/sync-scenario/SKILL.md) tạo ra.

Gap Report được lưu tại một trong hai vị trí:

- **Theo từng issue (Per issue):** `docs/requirements/<ISSUE-KEY>/scenario-gap-report.md`
- **Theo epic:** `docs/requirements/<EPIC-KEY>/sync-gap-report.md`

Cấu trúc của báo cáo được định nghĩa trong [scenario-sync-gap-template.md](scenario-sync-gap-template.md).  
Quy trình sử dụng được mô tả tại [AI-CONFIG.md — bước 1d](AI-CONFIG.md#quy-trình-sử-dụng).

> **Bảo trì tài liệu:** Đây là tài liệu giải thích dành cho người đọc. Khi thêm, thay đổi hoặc xóa một mã, cần cập nhật đồng thời cả 3 nơi:
> 1. File tài liệu này.
> 2. Bảng phân loại trong `.claude/skills/sync-scenario/SKILL.md` (A4).
> 3. Bảng quyết định Apply (decision table) trong `.claude/commands/apply-scenario-sync.md`.
>
> Apply sử dụng gap code để xác định cách xử lý, vì vậy nội dung ở cả 3 nơi phải thống nhất.

---

## 1. Gap code (mã loại lệch)

Mỗi dòng gap trong báo cáo chỉ có **một gap code**. Mã này cho biết loại vấn đề mà Sync Scenario phát hiện.

Hai cột trong bảng cần được hiểu riêng:

- **Mức độ:** Cho biết vấn đề có ngăn việc sử dụng scenario để tạo hoặc cập nhật automation hay không. Mức độ này được dùng để xác định **sync status** ở cấp báo cáo (xem mục 2).
- **Apply thực thi:** Cho biết command **Apply Scenario Sync** có thể tự động sửa file `docs/scenarios/*.md` cho loại vấn đề đó hay không.

### 1.1. Danh sách gap code

| Mã | Ý nghĩa | Mức độ | Hành động điển hình (QC quyết định) | Apply thực thi |
|---|---|---|---|---|
| `UNCOVERED_AC` | AC mới hoặc AC đã thay đổi nhưng chưa có test case nào cover nội dung đó. | ❌ Blocking | Thêm test case mới hoặc mở rộng Steps/Expected của case hiện có. | ✅ |
| `CHANGED_BEHAVIOR` | Test case vẫn giữ ID cũ nhưng Steps/Expected không còn khớp với AC hiện hành. | ❌ Blocking | Cập nhật nội dung test case. | ✅ |
| `ORPHAN_SCENARIO_CASE` | Test case không còn AC nào tương ứng. Trường hợp này có thể bao gồm case `[Code-inferred]` được tạo ở Phase 2. | ⚠️ Non-blocking | QC quyết định xóa, viết lại hoặc gắn `@manual`. Apply chỉ xoá khi QC ghi rõ, không tự quyết. | ✅ |
| `STALE_SOURCE_COMMENT` | Comment/History trên Redmine cho biết AC đã thay đổi nhưng scenario chưa được cập nhật. | ⚠️ Non-blocking | Chỉ cập nhật sau khi QC xác nhận AC nào là nội dung mới. | ✅ |
| `IMPLEMENTATION_MISMATCH` | Mục `## ⚠️ Implementation Mismatches` trong scenario vẫn còn mục chưa được chốt. | ⚠️ Non-blocking | QC/Dev kiểm tra và thống nhất cách xử lý. Sync không tự xử lý mục này. | ❌ |
| `MISSING_SCENARIO` | Có requirement nhưng chưa có file scenario tương ứng. | ❌ Blocking | Chạy command **Generate Scenario from Requirement** hoặc tạo scenario thủ công theo template. | ❌ Apply từ chối, kể cả khi QC đã tick duyệt. |
| `MISSING_REQUIREMENT` | Không có đủ dữ liệu requirement để so sánh: thiếu `requirement.md`, hoặc file có tồn tại nhưng không có mục `## Acceptance Criteria`. Với authority `spec-delta`, chỉ dùng mã này khi `spec-delta.md` cũng **không tự đủ** để xác định AC hiệu lực. Nếu delta tự đủ thì chính delta là AC hiệu lực. | ⛔ Không đánh giá | QC bổ sung requirement bằng `redmine-refresh`, chỉnh sửa thủ công hoặc `pasted`, sau đó chạy lại Sync. | ❌ Không bao giờ là mục Apply. |
| `ORPHAN_FILE` | File scenario khai báo thuộc issue này nhưng không chứa ID có dạng `TC-<ISSUE-KEY>-*`. | ❌ Blocking | QC sửa liên kết trong `<!-- Source: … -->` hoặc dãy TC ID. | ✅ Chỉ khi QC ghi rõ file scenario chuẩn. |
| `AMBIGUOUS_LINK` | Có nhiều file scenario cùng được liên kết với một issue. | ❌ Blocking | QC chọn file scenario chuẩn trước khi Apply. | ✅ Chỉ khi QC ghi rõ file scenario chuẩn. |
| `AUTHORITY_CONFLICT` | Nội dung trong `requirement.md`, `spec-delta.md` và scenario không thống nhất, đồng thời chưa có ghi chú của QC xác định nguồn nào là đúng. | ❌ Blocking | QC xác định bên nào là nguồn đúng trước khi Apply. | ✅ Chỉ khi QC ghi rõ nguồn căn cứ. |

### 1.2. Hiểu cột “Apply thực thi”

Command **Apply Scenario Sync** chỉ có nhiệm vụ cập nhật file scenario trong `docs/scenarios/*.md`, dựa trên nội dung đã được QC duyệt. Command không thay QC quyết định requirement nào đúng.

Ý nghĩa các giá trị trong cột Apply:

- **`✅`** — Apply có thể sửa scenario theo nội dung QC đã duyệt.
- **`✅ Chỉ khi QC ghi rõ…`** — Apply chỉ thực hiện khi ghi chú của QC đã xác định rõ file scenario chuẩn hoặc nguồn requirement căn cứ. Nếu thông tin này chưa rõ, Apply sẽ từ chối.
- **`❌`** — Không thuộc phạm vi xử lý của Apply:
  - `IMPLEMENTATION_MISMATCH`: QC/Dev cần review và thống nhất cách xử lý.
  - `MISSING_SCENARIO`: cần chạy **Generate Scenario from Requirement** vì Apply chỉ sửa file scenario đã tồn tại.
  - `MISSING_REQUIREMENT`: QC cần bổ sung requirement rồi chạy lại **Sync Scenario**.

Các mục bị Apply từ chối phải được ghi rõ lý do trong mục `## Sync applied` của báo cáo, không được âm thầm bỏ qua.

Bảng quyết định (decision table) được định nghĩa tại [`.claude/commands/apply-scenario-sync.md`](../.claude/commands/apply-scenario-sync.md).

### 1.3. Vì sao mỗi dòng gap chỉ có một mã?

Một vấn đề có thể phù hợp với nhiều gap code cùng lúc.

Ví dụ: Expected của một test case không còn khớp với AC vừa được viết lại. Vấn đề này có thể đồng thời liên quan đến `CHANGED_BEHAVIOR` và `STALE_SOURCE_COMMENT`.

Tuy nhiên, mỗi dòng gap chỉ được gán **một mã chính** để Apply xác định một hành động cụ thể. AI chọn mã khớp đầu tiên theo thứ tự ưu tiên sau:

```text
AUTHORITY_CONFLICT
→ MISSING_SCENARIO
→ AMBIGUOUS_LINK
→ ORPHAN_FILE
→ CHANGED_BEHAVIOR
→ UNCOVERED_AC
→ ORPHAN_SCENARIO_CASE
→ STALE_SOURCE_COMMENT
→ IMPLEMENTATION_MISMATCH
```

Nếu có các mã khác cũng phù hợp, AI chỉ đề cập chúng trong đoạn trích Req/AC (cột `Req / AC excerpt` của báo cáo), không dùng chúng làm mã chính của dòng gap.

Thứ tự ưu tiên được sắp xếp theo nguyên tắc:

1. Xác định nguồn requirement nào là căn cứ chính xác.
2. Giải quyết vấn đề liên kết ở cấp file scenario.
3. Sau đó mới xử lý nội dung của từng test case.

**Ngoại lệ — `MISSING_REQUIREMENT`:** Mã này không nằm trong thứ tự ưu tiên trên. Khi issue có mã `MISSING_REQUIREMENT`, AI bỏ qua bước so khớp A3/A4. Nếu vẫn thực hiện so khớp khi chưa có requirement hợp lệ, các test case có thể bị đánh dấu nhầm thành `ORPHAN_SCENARIO_CASE`.

---

## 2. Sync status (trạng thái của báo cáo)

**Sync status** (trường `## Sync status` trong gap report) cho biết mức đồng bộ giữa requirement và scenario ở **cấp báo cáo**.

Giá trị sync status được xác định dựa trên **các gap code** trong báo cáo, không phải nhận định cảm tính.

`⛔ not assessed` không mô tả “đang lệch” hay “đang khớp”, mà mô tả **chưa đủ AC để kết luận** sau lần Sync đó.

### 2.1. Bốn giá trị sync status

| Sync status | Điều kiện | Ý nghĩa đối với automation |
|---|---|---|
| `✅ in sync` | Báo cáo không có dòng gap nào. | Scenario đang khớp với requirement và có thể sử dụng ngay. |
| `⚠️ drift (non-blocking)` | Chỉ có các mã `ORPHAN_SCENARIO_CASE`, `STALE_SOURCE_COMMENT`, `IMPLEMENTATION_MISMATCH`. | Scenario vẫn mô tả đúng hành vi đã thống nhất. Có thể tạo hoặc sửa test, nhưng vẫn còn vấn đề cần dọn dẹp hoặc xác nhận. |
| `❌ drift (blocking automation)` | Có ít nhất một mã trong nhóm `UNCOVERED_AC`, `CHANGED_BEHAVIOR`, `MISSING_SCENARIO`, `ORPHAN_FILE`, `AMBIGUOUS_LINK`, `AUTHORITY_CONFLICT`. | Không nên tạo hoặc sửa test từ scenario này vì có nguy cơ đưa hành vi sai vào automation. Cần xử lý gap trước. |
| `⛔ not assessed` | Có mã `MISSING_REQUIREMENT`. | Chưa đánh giá được mức đồng bộ/lệch. Thiếu requirement/AC hợp lệ nên Sync **không** đối chiếu scenario với AC cho issue này. **Không** dùng `✅` / `⚠️` / `❌` thay cho `⛔`. Bổ sung requirement rồi chạy lại Sync. |

### 2.2. Sync status cho báo cáo Epic

Một báo cáo Epic có thể tổng hợp kết quả từ nhiều issue.

**Sync status** của báo cáo Epic = mức nghiêm trọng nhất trong các issue **đã** được đánh giá (đã có AC và qua A3/A4). Issue `⛔ not assessed` **không** được **tính vào sync status chung của epic** như đã đồng bộ hay lệch — chỉ liệt kê riêng để QC biết lần chạy chưa hoàn tất.

---

## 3. Requirement authority — Nguồn requirement dùng để so sánh

Requirement authority xác định **AI sẽ lấy nguồn AC nào làm căn cứ để so sánh với scenario**.

QC chọn một mode cho mỗi lần chạy Sync Scenario. Mode đã chọn luôn được ghi trong header của báo cáo.

| Mode | Nguồn dùng để so sánh | Khi nào sử dụng |
|---|---|---|
| `redmine-refresh` | File `requirement.md` vừa được pull mới từ Redmine bằng skill `redmine-requirement-reader`. | Khi Redmine là nguồn requirement chính thức và cần sử dụng nội dung mới nhất từ ticket. |
| `local-requirement` | File `requirement.md` hiện có trên máy, có thể bao gồm nội dung QC vừa chỉnh sửa thủ công. | Khi requirement được thay đổi offline hoặc nội dung trên Redmine đã lỗi thời. |
| `spec-delta` | AC hiệu lực được tạo từ `requirement.md` và `spec-delta.md` theo quy tắc merge trong `SKILL.md`. Nếu thiếu `requirement.md` nhưng delta tự đủ thì dùng delta làm AC hiệu lực. | Khi khách hàng chỉ cung cấp change log hoặc danh sách nội dung thay đổi. |
| `pasted` | Block AC do QC dán trực tiếp trong chat. | Khi cần rà soát nhanh và chưa kịp ghi requirement vào file. |

---

## 4. Match quality — Mức độ khớp giữa AC và test case

Match quality thể hiện mức độ test case kiểm thử nội dung của Acceptance Criteria. Giá trị này được dùng trong bảng mapping ở bước A3.

**Match quality không phải gap code**. Nó chỉ mô tả mức độ khớp giữa AC và test case.

| Giá trị | Ý nghĩa |
|---|---|
| `full` | Test case cover đầy đủ nội dung của AC. |
| `partial` | Test case chỉ cover một phần nội dung của AC. Chỉ tạo `UNCOVERED_AC` khi phần chưa được cover là nội dung thực sự còn thiếu. |
| `none` | Không có test case nào khớp với AC. Trường hợp này tạo gap `UNCOVERED_AC`. |

Một AC có thể được map với nhiều test case; một test case cũng có thể cover nhiều AC. Đây là cách mapping hợp lệ.

---

## 5. Gap ID

Mỗi gap có một ID riêng để QC có thể duyệt hoặc từ chối đề xuất tương ứng.

Gap ID phải **duy nhất trong phạm vi một báo cáo**, vì Apply dùng ID này để xác định chính xác mục QC đã duyệt.

| Loại báo cáo | Format | Lý do |
|---|---|---|
| Theo issue | `GAP-001`, `GAP-002`, … | Báo cáo chỉ chứa một issue nên có thể đánh số tuần tự. |
| Epic (tổng hợp) | `GAP-<ISSUE-KEY>-001` | Báo cáo chứa nhiều issue. Nếu chỉ dùng `GAP-001`, ID có thể bị trùng giữa các mục con và Apply không phân biệt được. |

### 5.1. Bản sao theo từng issue con trong báo cáo Epic

Báo cáo của từng issue con có thể được copy vào `docs/requirements/<CHILD-ISSUE-KEY>/scenario-gap-report.md`.

Các bản copy này chỉ dùng để **đọc và tham khảo**:

- Giữ nguyên ID theo format `GAP-<CHILD-ISSUE-KEY>-NNN`.
- QC chỉ đánh dấu quyết định trong file báo cáo Epic `sync-gap-report.md`.
- Mọi `[x]` hoặc `APPROVE:`: ghi trong bản sao theo issue con không có hiệu lực với Apply — Apply chỉ đọc quyết định trong `sync-gap-report.md` của epic.

---

## 6. QC approval — Dòng duyệt và quyết định của QC

Mục `## Proposed changes` liệt kê các thay đổi được đề xuất cho scenario. Mỗi dòng bắt buộc có đủ 3 trường, phân tách bằng ký tự `|`:

```markdown
- [ ] <GAP-ID> | <GAP_CODE> | <mô tả thay đổi>
```

Trong đó:

- `<GAP-ID>`: ID của gap.
- `<GAP_CODE>`: Mã loại vấn đề. Trường này bắt buộc vì Apply dựa vào mã để chọn cách xử lý.
- `<mô tả thay đổi>`: Nội dung thay đổi được đề xuất.

### 6.1. Cách QC duyệt hoặc từ chối

QC có thể ghi quyết định theo một trong hai cách:

**Cách 1 — Đánh dấu trực tiếp trên dòng đề xuất**

- `[x]`: QC duyệt đề xuất.
- `[ ]`: Chưa duyệt đề xuất.

**Cách 2 — Ghi quyết định trong mục `## QC decisions`**

```markdown
## QC decisions
- APPROVE: GAP-001, GAP-003
- REJECT: GAP-002
```

Trong đó:

- `APPROVE`: Danh sách Gap ID được QC duyệt.
- `REJECT`: Danh sách Gap ID bị QC từ chối.

Chỉ các mục được đánh dấu `[x]` hoặc nằm trong danh sách `APPROVE` mới được Apply xem xét thực hiện. Tuy nhiên, Apply vẫn phải kiểm tra điều kiện xử lý theo gap code. Ví dụ, `MISSING_SCENARIO` và `MISSING_REQUIREMENT` luôn bị Apply từ chối, kể cả khi QC đã tick duyệt.

### 6.2. Một Gap ID có cả quyết định duyệt và từ chối

Nếu một Gap ID vừa được đánh dấu `[x]`, vừa xuất hiện trong danh sách `REJECT`, Apply sẽ **bỏ qua mục đó và yêu cầu QC xác nhận lại**.

Apply không tự chọn một trong hai quyết định để tránh thực hiện sai ý QC.

### 6.3. Khi chạy Apply nhiều lần trên cùng báo cáo

Khi Apply được chạy lần thứ hai trên cùng một báo cáo:

- Gap đã được Apply thành công và được ghi nhận trong `## Sync applied` sẽ bị bỏ qua, không thực hiện lại.
- Gap trước đó chỉ bị từ chối vẫn còn hiệu lực. QC có thể sửa ghi chú hoặc bổ sung thông tin cần thiết rồi chạy Apply lại.

### 6.4. Khi chạy Sync lại trên báo cáo đã có quyết định QC

Nếu báo cáo đã có dấu duyệt, Sync Scenario **không ghi đè quyết định cũ**.

Thay vào đó, Sync tạo một file báo cáo mới có thêm ngày vào tên:

- Theo issue: `scenario-gap-report-<YYYY-MM-DD>.md`
- Epic: `sync-gap-report-<YYYY-MM-DD>.md`

Nếu tên file theo ngày đã tồn tại, thêm hậu tố `-2`, `-3`, … để tạo tên file mới.

### 6.5. Ảnh hưởng đến tag khi xóa hoặc đổi TC ID

Nếu một gap đề xuất xóa hoặc thay đổi số `TC-…`, đồng thời cấu hình sau đang bật:

`project.config.yaml` → `testManagement.linkTagToCaseId: true`

Báo cáo sẽ liệt kê các file trong `tests/e2e/**` đang gắn tag `@TC-<ID>` có thể trở thành tag mồ côi sau thay đổi.

Thông tin này chỉ được liệt kê trong báo cáo để QC biết ảnh hưởng. **Apply không sửa các file test.**

---

## Tài liệu liên quan

- **Skill:** [`sync-scenario`](../.claude/skills/sync-scenario/SKILL.md) — bảng vận hành và quy tắc merge `spec-delta`.
- **Command:** [Sync Scenario](../.claude/commands/sync-scenario.md) · [Apply Scenario Sync](../.claude/commands/apply-scenario-sync.md).
- **Template báo cáo:** [scenario-sync-gap-template.md](scenario-sync-gap-template.md).
- **Rule:** `.claude/rules/requirement-scenario-convention.md`.
