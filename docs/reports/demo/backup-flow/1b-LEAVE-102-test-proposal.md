# Test proposal: LEAVE-102

> Scenario đã được sinh — QC review xong, chạy lại test-advisor để thêm TC cho hàng đã duyệt; thay đổi khác của đề xuất: chạy sync-scenario.

## Phạm vi
| Màn hình/chức năng | Item AC đụng tới | Loại thành phần | Nguồn |
|---|---|---|---|
| /requests | Danh sách đơn (mã, từ ngày, đến ngày, số ngày, lý do, trạng thái) | Search (kết quả dạng bảng) | requirement |
| /requests | Bộ lọc trạng thái + nút "Lọc" | Pull down, Button | requirement |
| /requests/new | Từ ngày, Đến ngày | Calendar | requirement |
| /requests/new | Lý do | Textbox | requirement |
| /requests/new | Nút "Gửi đơn", thông báo thành công/lỗi | Button, Message | requirement |
| trang chi tiết đơn | Nút "In đơn", bản in | Button | requirement |

## TC đề xuất
| Duyệt | ID tạm | Màn hình/chức năng | Mô tả | Viewpoint | AC |
|---|---|---|---|---|---|
| [ ] | P-001 | /requests | Danh sách hiển thị đủ các cột: mã, từ ngày, đến ngày, số ngày, lý do, trạng thái | VP-001, VP-014 (Happy Path) | AC-1 |
| [x] | P-002 | /requests | Danh sách chỉ có đơn của nhân viên đang đăng nhập, không có đơn của nhân viên khác | VP-181 (Permission) | AC-1 |
| [x] | P-003 | /requests | Lọc theo trạng thái Chờ duyệt và Đã duyệt: danh sách chỉ còn đơn ở trạng thái đó | VP-087 (Happy Path) | AC-2 |
| [ ] | P-004 | /requests | Lọc theo trạng thái Từ chối: danh sách chỉ còn đơn Từ chối | VP-087 (Happy Path) | AC-2 |
| [ ] | P-005 | /requests | Chọn "Tất cả" rồi bấm "Lọc": hiển thị mọi đơn của nhân viên | VP-086 (Happy Path) | AC-2 |
| [ ] | P-006 | /requests | Bộ lọc có đủ 4 option Tất cả, Chờ duyệt, Đã duyệt, Từ chối đúng thứ tự | VP-045, VP-046 (Happy Path) | AC-2 |
| [ ] | P-007 | /requests | Lọc ra trạng thái không có đơn nào thì hiển thị thông báo không có dữ liệu (chờ Q-01) | VP-094 (Error Handling) | AC-2 |
| [x] | P-008 | /requests/new | Tạo đơn hợp lệ: quay về danh sách, hiển thị "Đã gửi đơn thành công", đơn mới trạng thái "Chờ duyệt" | VP-066, VP-158, VP-173 (Happy Path) | AC-3 |
| [ ] | P-009 | /requests/new | Để trống Từ ngày, Đến ngày hoặc Lý do rồi bấm "Gửi đơn" (chờ Q-02) | VP-019, VP-020 (Validation) | AC-3 |
| [ ] | P-010 | /requests/new | Bấm "Gửi đơn" liên tục chỉ tạo 1 đơn | VP-068 (Error Handling) | AC-3 |
| [x] | P-011 | /requests/new | Đến ngày trước Từ ngày: không tạo đơn, hiển thị "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu" | VP-160 (Validation) | AC-4 |
| [x] | P-012 | /requests/new | Đến ngày bằng Từ ngày (biên "sau hoặc bằng"): tạo đơn được, không có lỗi | VP-061 (Boundary) | AC-4 |
| [x] | P-013 | trang chi tiết đơn | Bấm "In đơn": bản in đủ thông tin đơn, không có header và các nút thao tác (@manual) | VP-001 (Happy Path) | AC-5 |

## Điểm chưa rõ cần QC/BA xác nhận
- [ ] Q-01: Requirement không nêu thông báo khi bộ lọc không có đơn nào (VP-094). Trả lời: …
- [ ] Q-02: Requirement không nêu Từ ngày, Đến ngày, Lý do có bắt buộc không, và độ dài tối đa của Lý do (VP-019, VP-020 Validation; VP-023, VP-024 Boundary). Trả lời: …
- [ ] Q-03: Xác nhận phạm vi màn hình/chức năng ở bảng Phạm vi (không có outline/nguồn để xác định loại thành phần của Từ ngày/Đến ngày: Calendar hay Textbox). Trả lời: …
- [ ] Q-04: Ngoài AC: nhân viên mở trang chi tiết đơn của người khác (đổi ID trên URL) có bị từ chối không (VP-184 Permission)? Trả lời: …

## Đối chiếu P → TC
| ID tạm | TC |
|---|---|
| P-001 | |
| P-002 | TC-LEAVE-102-006 |
| P-003 | TC-LEAVE-102-001, TC-LEAVE-102-002 |
| P-004 | |
| P-005 | |
| P-006 | |
| P-007 | |
| P-008 | TC-LEAVE-102-003 |
| P-009 | |
| P-010 | |
| P-011 | TC-LEAVE-102-004 |
| P-012 | TC-LEAVE-102-007 |
| P-013 | TC-LEAVE-102-005 |
