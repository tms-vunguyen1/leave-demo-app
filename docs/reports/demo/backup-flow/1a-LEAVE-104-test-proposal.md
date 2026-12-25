# Test proposal: LEAVE-104

## Phạm vi
| Màn hình/chức năng | Item AC đụng tới | Loại thành phần | Nguồn |
|---|---|---|---|
| /requests | Mã đơn (bấm để mở chi tiết) | Link | requirement |
| /requests/<mã đơn> | Tên nhân viên, Từ ngày, Đến ngày, Số ngày, Lý do, Trạng thái | Label/Text hiển thị (All items) | requirement |
| /requests/<mã đơn> | Quay lại | Link | requirement |
| /requests/<mã đơn> | Truy cập đơn của người khác + message "Bạn không có quyền truy cập trang này" | Permission, Message | requirement |

## TC đề xuất
| Duyệt | ID tạm | Màn hình/chức năng | Mô tả | Viewpoint | AC |
|---|---|---|---|---|---|
| [x] | P-001 | /requests | Bấm mã đơn thì mở đúng /requests/<mã đơn> của đơn đó (cập nhật theo Q-01) | VP-070 (Happy Path) | AC-1 |
| [x] | P-002 | /requests/<mã đơn> | Hiển thị đủ tên nhân viên, từ ngày, đến ngày, số ngày, lý do, trạng thái đúng dữ liệu của đơn | VP-001, VP-010, VP-014 (Happy Path) | AC-2 |
| [ ] | P-003 | /requests/<mã đơn> | Ngày hiển thị đúng format spec (chờ Q-02) | VP-007 (Happy Path) | AC-2 |
| [x] | P-004 | /requests/<mã đơn> | Dữ liệu null hoặc dài tối đa (vd lý do trống/rất dài) hiển thị đúng, không vỡ layout (@manual) | VP-015, VP-016 (Boundary) | AC-2 |
| [x] | P-005 | /requests/<mã đơn> | Bấm "Quay lại" thì về /requests (cập nhật theo Q-01) | VP-070 (Happy Path) | AC-3 |
| [x] | P-006 | /requests/<mã đơn> | Nhân viên mở đơn của người khác (đổi mã đơn trên URL) thì bị từ chối, không lộ dữ liệu đơn | VP-183, VP-184 (Permission) | AC-4 |
| [x] | P-007 | /requests/<mã đơn> | Message "Bạn không có quyền truy cập trang này" đúng nội dung, vị trí, loại lỗi | VP-156, VP-158 (Happy Path) | AC-4 |
| [ ] | P-008 | /requests/<mã đơn> | Bố cục, màu, font, căn lề trang chi tiết đúng thiết kế (@manual) | VP-002, VP-003, VP-011, VP-012 (Happy Path) | AC-2 |

## Điểm chưa rõ cần QC/BA xác nhận
- [x] Q-01: Requirement không nêu loại thành phần của "mã đơn" (link/button) và "Quay lại" (button/link); chưa có page-outline hay source để đối chiếu (VP-066, VP-070). Trả lời: "Mã đơn" là link, "Quay lại" là link.
- [ ] Q-02: Requirement không nêu format hiển thị của "từ ngày", "đến ngày" (VP-007). Trả lời: …
- [ ] Q-03: Xác nhận phạm vi màn hình/chức năng: /requests và /requests/<mã đơn>. Trả lời: …
- [ ] Q-04: Mở /requests/<mã đơn> với mã không tồn tại thì hiển thị gì? AC không nêu (VP-183). Trả lời: …
- [ ] Q-05: Quyền xem: manager/admin có được xem đơn của người khác không? AC-4 chỉ nói "nhân viên" (VP-181). Trả lời: …

## Đối chiếu P → TC
| ID tạm | TC |
|---|---|
| P-001 | TC-LEAVE-104-001 |
| P-002 | TC-LEAVE-104-002 |
| P-003 | |
| P-004 | TC-LEAVE-104-003 |
| P-005 | TC-LEAVE-104-004 |
| P-006 | TC-LEAVE-104-005 |
| P-007 | TC-LEAVE-104-006 |
| P-008 | |
