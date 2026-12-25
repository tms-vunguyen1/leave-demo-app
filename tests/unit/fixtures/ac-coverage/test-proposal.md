# Test proposal: LEAVE

## Phạm vi
| Màn hình/chức năng | Item AC đụng tới | Loại thành phần | Nguồn |
|---|---|---|---|
| /leaves/new | Ngày bắt đầu | Textbox (date) | requirement |

## TC đề xuất
| Duyệt | ID tạm | Màn hình/chức năng | Mô tả | Viewpoint | AC |
|---|---|---|---|---|---|
| [x] | P-001 | /leaves/new | Tạo đơn hợp lệ | VP-001 (Happy Path) | AC-1 |
| [x] | P-002 | /leaves/new | Ngày kết thúc trước ngày bắt đầu | VP-019 (Validation) | AC-2 |
| [x] | P-003 | /leaves | Chỉ thấy đơn của mình | VP-001 (Happy Path) | AC-4 |
| [x] | P-004 | /leaves/new | Đơn mới ở trạng thái Chờ duyệt | VP-001 (Happy Path) | AC-6 |
| [X] | P-005 | /leaves/new | Tạo đơn với khoảng ngày dài | VP-001 (Happy Path) | AC-1 |
| [ ] | P-006 | /leaves/new | Hiển thị trạng thái trên danh sách | VP-001 (Happy Path) | AC-6 |
| [x] | ~~P-007~~ | | (bỏ: AC-3 đã bị gỡ) | | |

## Điểm chưa rõ cần QC/BA xác nhận
- [ ] Q-01: Requirement không nêu số ngày nghỉ tối đa của một đơn. Trả lời: …

## Đối chiếu P → TC
| ID tạm | TC |
|---|---|
| P-001 | TC-LEAVE-001 |
| P-002 | TC-LEAVE-002, TC-LEAVE-003 |
| P-003 | TC-LIST-001 |
| P-004 | |
| P-005 | TC-LEAVE-099 |
