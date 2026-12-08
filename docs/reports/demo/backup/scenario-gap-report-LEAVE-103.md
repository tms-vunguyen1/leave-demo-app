# Scenario sync gap report

_Gap code, sync status & authority: [docs/scenario-sync-reference.md](../../scenario-sync-reference.md)_

| Field | Value |
|-------|--------|
| Scope | `LEAVE-103` |
| Requirement authority | `spec-delta` (`requirement.md` + `spec-delta.md`, khách hàng gửi 08/12/2026) |
| Generated | `2026-12-08` |
| Scenario file(s) | `docs/scenarios/manager-leave-approval.md` |

## Sync status

`❌ drift (blocking automation)`

_Lý do: có `CHANGED_BEHAVIOR` và `UNCOVERED_AC` — sinh/sửa test từ scenario hiện tại sẽ mã hoá hành vi cũ ("mọi đơn một cấp")._

## Summary

| Gap code | Count |
|----------|------:|
| UNCOVERED_AC | 3 |
| ORPHAN_SCENARIO_CASE | 0 |
| CHANGED_BEHAVIOR | 1 |
| STALE_SOURCE_COMMENT | 0 |
| MISSING_SCENARIO | 0 |
| MISSING_REQUIREMENT | 0 |
| ORPHAN_FILE | 0 |
| AMBIGUOUS_LINK | 0 |
| IMPLEMENTATION_MISMATCH | 0 |
| AUTHORITY_CONFLICT | 0 |

## Effective AC (requirement.md ⊕ spec-delta.md)

| # | AC hiệu lực | Nguồn |
|---|-------------|-------|
| 1 | `/approvals` hiển thị mọi đơn "Chờ duyệt" | requirement.md (không đổi) |
| 2 | Duyệt → "Đã duyệt đơn", đơn rời danh sách chờ, trạng thái "Đã duyệt" | requirement.md (không đổi — xem Notes) |
| 3 | Từ chối → "Đã từ chối đơn", đơn rời danh sách, trạng thái "Từ chối" | requirement.md (delta xác nhận giữ nguyên) |
| 4a | Đơn ≥ 4 ngày: Quản lý duyệt → "Chờ giám đốc duyệt"; Giám đốc duyệt → "Đã duyệt" | spec-delta (thay thế AC4 cũ "mọi đơn một cấp") |
| 4b | Đơn ≤ 3 ngày: một cấp, Quản lý duyệt → "Đã duyệt" | spec-delta |
| 5 | Quản lý duyệt đơn 2 cấp → thông báo "Đã chuyển đơn cho giám đốc duyệt" | spec-delta (mới) |

## Per-issue detail

### `LEAVE-103` — Quản lý duyệt đơn nghỉ phép

**Requirement:** `docs/requirements/LEAVE-103/requirement.md` + `spec-delta.md`  
**Scenario:** `docs/scenarios/manager-leave-approval.md`

Ánh xạ AC ↔ case:

| Req item | Case khớp nhất | Match quality |
|----------|----------------|---------------|
| AC1 | TC-LEAVE-103-001/002 (bước mở `/approvals`) | partial (không gap — chỉ ngầm, không đổi bởi delta) |
| AC2 | TC-LEAVE-103-001 | partial — thiếu kiểm tra trạng thái "Đã duyệt"; nay còn mơ hồ vì không nêu số ngày |
| AC3 | TC-LEAVE-103-002 | full (không đổi) |
| AC4a | — | none |
| AC4b | TC-LEAVE-103-001 (sau khi sửa) | partial |
| AC5 | — | none |

| Gap ID | Req / AC excerpt | Scenario `TC-…` | Gap type | Proposed change |
|--------|------------------|-----------------|----------|-----------------|
| GAP-001 | AC4b: đơn ≤ 3 ngày vẫn một cấp, Quản lý duyệt = "Đã duyệt" (AC4 cũ "mọi đơn một cấp" bị thay) | TC-LEAVE-103-001 | CHANGED_BEHAVIOR | Pre-condition: nêu rõ đơn "Chờ duyệt" **từ 3 ngày trở xuống** (hiện không nêu số ngày → với đơn ≥ 4 ngày kết quả khác). Expected thêm: trạng thái đơn chuyển sang "Đã duyệt". Mô tả case: "Duyệt đơn nghỉ phép ≤ 3 ngày (một cấp)". Giữ ID. |
| GAP-002 | AC4a: đơn ≥ 4 ngày, Quản lý duyệt xong → "Chờ giám đốc duyệt" | — | UNCOVERED_AC | Thêm `TC-LEAVE-103-003`: role `manager`, seed đơn "Chờ duyệt" **≥ 4 ngày**; mở `/approvals`, bấm "Duyệt". Expected: đơn rời danh sách chờ duyệt của Quản lý; trạng thái đơn = "Chờ giám đốc duyệt" (không phải "Đã duyệt"). |
| GAP-003 | AC5: thông báo "Đã chuyển đơn cho giám đốc duyệt" | — | UNCOVERED_AC | Mở rộng Expected của `TC-LEAVE-103-003` (GAP-002): hiển thị thông báo "Đã chuyển đơn cho giám đốc duyệt" (và **không** hiện "Đã duyệt đơn"). Phụ thuộc GAP-002 — không tạo case riêng. |
| GAP-004 | AC4a: Giám đốc duyệt xong mới thành "Đã duyệt" | — | UNCOVERED_AC | Thêm `TC-LEAVE-103-004`: đơn ≥ 4 ngày đã ở "Chờ giám đốc duyệt"; Giám đốc duyệt. Expected: trạng thái "Đã duyệt". **Chặn bởi câu hỏi mở Q1–Q3 (Notes)** — QC cần trả lời trước khi APPROVE; nếu chưa rõ, REJECT và để lại cho lần sync sau. |

## Automation impact

`testManagement.linkTagToCaseId: true`. Đề xuất **không xoá/đánh số lại** `TC-…` nào → không có tag `@TC-…` mồ côi.
Test hiện có sẽ cần cập nhật sau Apply (không sửa ở bước này):

| Gap ID | Affected TC | Test file |
|--------|-------------|-----------|
| GAP-001 | TC-LEAVE-103-001 (đổi Pre-condition/seed số ngày + assert trạng thái) | `tests/e2e/features/manager-leave-approval/manager-leave-approval_test.ts` |
| GAP-002/003/004 | TC-LEAVE-103-003/004 mới (chưa có test) | — |

## Proposed changes (QC approve before Apply)

- [ ] GAP-001 | CHANGED_BEHAVIOR | TC-LEAVE-103-001: Pre-condition đơn ≤ 3 ngày; Expected thêm trạng thái "Đã duyệt"
- [ ] GAP-002 | UNCOVERED_AC | Thêm TC-LEAVE-103-003: Quản lý duyệt đơn ≥ 4 ngày → trạng thái "Chờ giám đốc duyệt"
- [ ] GAP-003 | UNCOVERED_AC | Thêm vào Expected của TC-LEAVE-103-003 thông báo "Đã chuyển đơn cho giám đốc duyệt" (cần GAP-002)
- [ ] GAP-004 | UNCOVERED_AC | Thêm TC-LEAVE-103-004: Giám đốc duyệt đơn ≥ 4 ngày → "Đã duyệt" (cần trả lời Q1–Q3)

## QC decisions

_(QC điền sau khi review — hoặc tick `[x]` trên từng dòng Proposed changes)_

- APPROVE:
- REJECT:

## Notes

- **History / AC bị thay thế:** AC4 cũ "Mọi đơn chỉ cần một cấp duyệt" bị thay bởi AC4a/4b. `requirement.md` (Redmine) chưa cập nhật — History Notes ghi "Không có thay đổi AC". Nên cập nhật ticket để tránh lệch lần sau.
- **AC2 vs AC4a (không nâng thành AUTHORITY_CONFLICT):** AC2 nói chung "Duyệt → 'Đã duyệt đơn', trạng thái 'Đã duyệt'", nhưng với đơn ≥ 4 ngày AC4a/AC5 cho kết quả khác (thông báo + trạng thái khác). Coi AC2 được hẹp lại cho đơn ≤ 3 ngày theo ý định của delta; QC xác nhận nếu không đúng.
- **Câu hỏi mở cho QC / khách hàng:**
  - Q1: Cách tính "ngày" — ngày lịch hay ngày làm việc? Đơn đúng 3 / 4 ngày là biên → nên có case biên (3 ngày = 1 cấp, 4 ngày = 2 cấp)?
  - Q2: Giám đốc duyệt ở đâu (cùng `/approvals` hay màn khác) và thông báo hiển thị khi Giám đốc duyệt/từ chối là gì? Delta không nêu.
  - Q3: `project.config.yaml` → `auth.roles` hiện chỉ có `employee`, `manager` — chưa có role giám đốc; cần thêm (env + tài khoản test) trước khi tự động hoá GAP-004.
  - Q4: Giám đốc từ chối đơn 2 cấp — AC3 "giữ nguyên" có áp dụng cho cấp giám đốc không?
- Header scenario ghi `(v1)` — sau Apply nên cập nhật để phản ánh v2 (QC quyết định; không đổi trong comment nếu không được yêu cầu).
- Open `## ⚠️ Implementation Mismatches` trong scenario: không có.
- AC1 chỉ được kiểm ngầm qua bước mở `/approvals`; không thuộc delta nên không đưa vào gap.

---

**Footer:** Scenario files were **NOT** modified in the Sync Scenario run.  
**Next:** Apply Scenario Sync (approved only) → Review Scenario → Check Coverage → Generate Spec.
