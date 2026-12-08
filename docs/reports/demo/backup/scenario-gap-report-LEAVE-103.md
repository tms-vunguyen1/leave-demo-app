# Scenario sync gap report

_Gap code, sync status & authority: [docs/scenario-sync-reference.md](../../scenario-sync-reference.md)_

| Field | Value |
|-------|--------|
| Scope | `LEAVE-103` |
| Requirement authority | `pasted` (thay đổi khách hàng đã chốt, QC dán trong chat; `requirement.md` trên đĩa không được cập nhật) |
| Generated | 2026-12-08 |
| Scenario file(s) | `docs/scenarios/manager-leave-approval.md` |

## Sync status

`❌ drift (blocking automation)`

_Gap ID: báo cáo theo từng issue nên dùng `GAP-001`, `GAP-002`, …_

## Summary

| Gap code | Count |
|----------|------:|
| UNCOVERED_AC | 2 |
| ORPHAN_SCENARIO_CASE | 0 |
| CHANGED_BEHAVIOR | 1 |
| STALE_SOURCE_COMMENT | 0 |
| MISSING_SCENARIO | 0 |
| MISSING_REQUIREMENT | 0 |
| ORPHAN_FILE | 0 |
| AMBIGUOUS_LINK | 0 |
| IMPLEMENTATION_MISMATCH | 0 |
| AUTHORITY_CONFLICT | 0 |

## Per-issue detail

### `LEAVE-103` — Quản lý duyệt đơn nghỉ phép

**Requirement:** `docs/requirements/LEAVE-103/requirement.md` (AC 2 và AC 4 đã bị thay thế bởi nội dung QC dán)
**Scenario:** `docs/scenarios/manager-leave-approval.md`

Bảng đối chiếu (AC hiệu lực = AC 1, 3 trong `requirement.md` + thay đổi đã chốt):

| Req item | Test case | Match quality |
|----------|-----------|---------------|
| Đơn <= 3 ngày: Quản lý duyệt thì thành "Đã duyệt" | TC-LEAVE-103-001 | partial (case chưa nêu số ngày nghỉ, chưa kiểm tra trạng thái "Đã duyệt") |
| Đơn >= 4 ngày: Quản lý duyệt thì chuyển "Chờ giám đốc duyệt", thông báo "Đã chuyển đơn cho giám đốc duyệt" | không có | none |
| Đơn >= 4 ngày: Giám đốc duyệt thì thành "Đã duyệt" | không có | none |
| Từ chối giữ nguyên | TC-LEAVE-103-002 | full |

| Gap ID | Req / AC excerpt | Scenario `TC-…` | Gap type | Proposed change |
|--------|------------------|-----------------|----------|-----------------|
| GAP-001 | Đơn từ 3 ngày trở xuống: Quản lý duyệt là "Đã duyệt" (giữ nguyên luồng một cấp) | TC-LEAVE-103-001 | CHANGED_BEHAVIOR | Pre-condition ghi rõ đơn nghỉ đúng 3 ngày (biên trên của luồng một cấp). Expected bổ sung đơn chuyển sang trạng thái "Đã duyệt". Giữ thông báo "Đã duyệt đơn" (xem câu hỏi mở 1). |
| GAP-002 | Đơn từ 4 ngày trở lên: Quản lý duyệt xong chuyển "Chờ giám đốc duyệt"; thông báo "Đã chuyển đơn cho giám đốc duyệt" | (chưa có) | UNCOVERED_AC | Thêm TC-LEAVE-103-003 (role `manager`, đơn nghỉ đúng 4 ngày): bấm "Duyệt" thì hiển thị "Đã chuyển đơn cho giám đốc duyệt", đơn biến mất khỏi danh sách chờ duyệt của Quản lý, trạng thái đơn là "Chờ giám đốc duyệt" (không phải "Đã duyệt"). |
| GAP-003 | Giám đốc duyệt xong mới thành "Đã duyệt" | (chưa có) | UNCOVERED_AC | Thêm TC-LEAVE-103-004: đơn 4 ngày đang "Chờ giám đốc duyệt", Giám đốc duyệt thì đơn thành "Đã duyệt". Chưa viết Pre-condition/Steps được vì còn thiếu thông tin (xem câu hỏi mở 2). |

## Automation impact

`testManagement.linkTagToCaseId: true`. Phạm vi đề xuất **không xoá, không đánh lại số** TC nào, nên không có tag `@TC-…` bị mồ côi. Chỉ ghi lại các file sẽ phải cập nhật sau khi scenario được duyệt:

| Gap ID | Affected TC | Test file |
|--------|-------------|-----------|
| GAP-001 | TC-LEAVE-103-001 (sửa pre-condition/seed + assert) | `tests/e2e/features/manager-leave-approval/manager-leave-approval_test.ts` |
| GAP-002, GAP-003 | TC-LEAVE-103-003, -004 (mới) | cùng file trên |

## Proposed changes (QC approve before Apply)

- [ ] GAP-001 | CHANGED_BEHAVIOR | Sửa TC-LEAVE-103-001: Pre-condition đơn nghỉ đúng 3 ngày; Expected thêm trạng thái đơn "Đã duyệt".
- [ ] GAP-002 | UNCOVERED_AC | Thêm TC-LEAVE-103-003: Quản lý duyệt đơn 4 ngày thì thông báo "Đã chuyển đơn cho giám đốc duyệt" và trạng thái "Chờ giám đốc duyệt".
- [ ] GAP-003 | UNCOVERED_AC | Thêm TC-LEAVE-103-004: Giám đốc duyệt đơn "Chờ giám đốc duyệt" thì thành "Đã duyệt" (cần QC trả lời câu hỏi mở 2 trước khi Apply).

## QC decisions

- APPROVE:
- REJECT:

## Notes

- **Câu hỏi mở cho QC/khách hàng (cần trả lời trước khi Apply):**
  1. Đơn từ 3 ngày trở xuống: thông báo khi Quản lý duyệt vẫn là "Đã duyệt đơn" đúng không? Nội dung đã chốt chỉ nêu thông báo mới cho đơn cần 2 cấp.
  2. Giám đốc duyệt ở đâu: cùng màn hình `/approvals` hay màn hình khác? Thông báo khi Giám đốc duyệt là gì? Giám đốc có thể "Từ chối" không? Hiện `project.config.yaml` → `auth.roles` chỉ có `employee` và `manager`, chưa có role giám đốc (cần thêm role và biến môi trường tương ứng trước khi viết test, nằm ngoài phạm vi Sync).
  3. "Từ 4 ngày" được tính theo ngày lịch hay ngày làm việc, và tính cả ngày đầu/cuối hay không? Ảnh hưởng đến dữ liệu seed ở biên 3/4 ngày.
  4. Đơn 4 ngày trở lên sau khi Quản lý duyệt có hiển thị ở danh sách "Chờ duyệt" của Quản lý không? Đề xuất của GAP-002 giả định là không, cần xác nhận.
- **Từ chối giữ nguyên:** TC-LEAVE-103-002 không đổi. Chưa có case riêng cho đơn 4 ngày trở lên bị Quản lý từ chối; QC cho biết có cần thêm không.
- **Nguồn đã cũ:** `requirement.md` còn AC 2 (Duyệt thì "Đã duyệt" cho mọi đơn) và AC 4 ("Mọi đơn chỉ cần một cấp duyệt"), mâu thuẫn với thay đổi đã chốt, và comment `<!-- Source: Redmine LEAVE-103 -->` trong scenario cũng chưa phản ánh. Run này dùng `pasted` nên không sửa `requirement.md`; nên ghi thay đổi vào `docs/requirements/LEAVE-103/spec-delta.md` hoặc cập nhật `requirement.md` để lần sync sau không bị lệch. Do QC đã ghi rõ "đã chốt", nội dung dán được coi là nguồn đúng và không ghi `AUTHORITY_CONFLICT`.
- Open `## ⚠️ Implementation Mismatches` trong scenario: không có.

---

**Footer:** Scenario files were **NOT** modified in this run.
**Next:** Apply Scenario Sync (approved only) → Review Scenario → Check Coverage → Generate Spec.
