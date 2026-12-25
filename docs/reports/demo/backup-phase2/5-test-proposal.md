# Test proposal: LEAVE-102

> Scenario đã được sinh — QC review xong, chạy lại test-advisor để thêm TC cho hàng đã duyệt; thay đổi khác của đề xuất: chạy sync-scenario.

## Phạm vi
| Màn hình/chức năng | Item AC đụng tới | Loại thành phần | Nguồn |
|---|---|---|---|
| /requests | Danh sách đơn (mã, từ ngày, đến ngày, số ngày, lý do, trạng thái) | Table (Search result) | source (demo-app/server.js) |
| /requests | Bộ lọc trạng thái | Pull down | source (demo-app/server.js) |
| /requests | Nút "Lọc" | Button | source (demo-app/server.js) |
| /requests/new | Từ ngày, Đến ngày | Calendar / Textbox (date) | source (demo-app/server.js) |
| /requests/new | Lý do | Text area | source (demo-app/server.js) |
| /requests/new | Nút "Gửi đơn", thông báo thành công/lỗi | Button, Message | source (demo-app/server.js) |
| /requests/:id | Nút "In đơn", bản in | Button | source (demo-app/server.js) |

## TC đề xuất
| Duyệt | ID tạm | Màn hình/chức năng | Mô tả | Viewpoint | AC |
|---|---|---|---|---|---|
| [x] | P-001 | /requests | Danh sách hiển thị đủ các cột: mã, từ ngày, đến ngày, số ngày, lý do, trạng thái | VP-001, VP-093 (Happy Path) | AC-1 |
| [x] | P-002 | /requests | Danh sách chỉ có đơn của nhân viên đang đăng nhập, không có đơn của người khác | VP-181 (Permission) | AC-1 |
| [ ] | P-003 | /requests | Cột "số ngày" hiển thị đúng với khoảng từ ngày – đến ngày (chờ Q-02) | VP-014 (Happy Path) | AC-1 |
| [x] | P-004 | /requests | Bộ lọc có đủ 4 option Tất cả, Chờ duyệt, Đã duyệt, Từ chối theo đúng thứ tự | VP-045, VP-046 (Happy Path) | AC-2 |
| [x] | P-005 | /requests | Giá trị mặc định của bộ lọc là "Tất cả" | VP-047 (Happy Path) | AC-2 |
| [x] | P-006 | /requests | Lọc theo "Chờ duyệt" thì chỉ còn đơn Chờ duyệt | VP-087 (Happy Path) | AC-2 |
| [x] | P-007 | /requests | Lọc theo "Đã duyệt" thì chỉ còn đơn Đã duyệt | VP-087 (Happy Path) | AC-2 |
| [x] | P-008 | /requests | Lọc theo "Từ chối" thì chỉ còn đơn Từ chối | VP-087 (Happy Path) | AC-2 |
| [x] | P-009 | /requests | Chọn "Tất cả" rồi bấm "Lọc" thì hiển thị mọi đơn của nhân viên | VP-086 (Happy Path) | AC-2 |
| [ ] | P-010 | /requests | Lọc theo trạng thái không có đơn nào thì hiển thị thông báo không có dữ liệu (chờ Q-03) | VP-094 (Error Handling) | AC-2 |
| [x] | P-011 | /requests/new | Tạo đơn hợp lệ: quay về danh sách, hiển thị "Đã gửi đơn thành công", đơn mới có trạng thái "Chờ duyệt" | VP-066, VP-156, VP-173 (Happy Path) | AC-3 |
| [x] | P-012 | /requests/new | Click "Gửi đơn" nhiều lần liên tục chỉ tạo 1 đơn | VP-068 (Error Handling) | AC-3 |
| [ ] | P-013 | /requests/new | Lý do dài đúng maxlength lưu đủ; dài maxlength + 1 xử lý theo spec (chờ Q-06) | VP-023, VP-024 (Boundary) | AC-3 |
| [x] | P-014 | /requests/new | Đến ngày trước Từ ngày thì không tạo đơn, vẫn ở màn hình tạo đơn | VP-160, VP-065 (Validation) | AC-4 |
| [x] | P-015 | /requests/new | Thông báo lỗi "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu" đúng nội dung, đúng loại (lỗi) | VP-156, VP-158 (Happy Path) | AC-4 |
| [x] | P-016 | /requests/new | Đến ngày bằng Từ ngày (nghỉ 1 ngày) được chấp nhận, tạo đơn thành công | VP-160 (Validation) | AC-4 |
| [x] | P-017 | /requests/:id | Trang chi tiết có nút "In đơn" | VP-001 (Happy Path) | AC-5 |
| [x] | P-018 | /requests/:id | Bản in có đủ thông tin đơn, không chứa header và các nút thao tác (@manual) | VP-001 (Happy Path) | AC-5 |

## Điểm chưa rõ cần QC/BA xác nhận
- [ ] Q-01: Xác nhận phạm vi màn hình/chức năng: /requests, /requests/new, /requests/:id (trang chi tiết). Trả lời: …
- [ ] Q-02: Requirement không nêu cách tính "số ngày" (đếm cả ngày kết thúc? có loại trừ cuối tuần/ngày lễ?) (VP-014 Happy Path). Trả lời: …
- [ ] Q-03: Requirement không nêu nội dung thông báo khi bộ lọc không có đơn nào (VP-094 Error Handling). Trả lời: …
- [ ] Q-04: Requirement không nêu hành vi khi nhân viên mở trang chi tiết (`/requests/:id`) của đơn thuộc người khác (VP-184 Permission). Source trả 403 — có cần thêm TC? Trả lời: …
- [ ] Q-05: Requirement không nêu validation khi để trống Từ ngày/Đến ngày/Lý do hoặc Lý do chỉ có space (VP-019, VP-020 Validation); source có thông báo riêng cho từng trường hợp. Có cần thêm TC và thông báo đúng là gì? Trả lời: …
- [ ] Q-06: Requirement không nêu độ dài tối đa của Lý do (VP-023, VP-024 Boundary). Trả lời: …

## Đối chiếu P → TC
| ID tạm | TC |
|---|---|
| P-001 | |
| P-002 | |
| P-003 | |
| P-004 | |
| P-005 | |
| P-006 | TC-LEAVE-102-001 |
| P-007 | TC-LEAVE-102-002 |
| P-008 | |
| P-009 | |
| P-010 | |
| P-011 | TC-LEAVE-102-003 |
| P-012 | |
| P-013 | |
| P-014 | TC-LEAVE-102-004 |
| P-015 | TC-LEAVE-102-004 |
| P-016 | |
| P-017 | TC-LEAVE-102-005 |
| P-018 | TC-LEAVE-102-005 |
