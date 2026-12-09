# Agenda demo 10 cải tiến Automation Test

**Thời lượng:** 60 phút
**Hình thức:** Demo nội bộ, mục tiêu là báo cáo kết quả, buổi họp không cần ra quyết định
**Thành phần:** DM, leader, dev phụ trách cải tiến, QC
**Dự án minh họa:** Đơn nghỉ phép (`leave-demo-app`), app nhỏ do team tự xây dựng để demo ổn định

## 1. Mục tiêu buổi demo

Báo cáo kết quả triển khai 10 cải tiến Automation Test đã được Leader duyệt, đồng thời minh họa khả năng hoạt động thực tế của các cải tiến trên một dự án có bộ automation test ổn định.

Các kết quả chính cần thể hiện:

- Nâng cao độ an toàn khi sử dụng AI: AI có thể tự xử lý lỗi trong phạm vi cho phép và chủ động dừng khi phát hiện khác biệt liên quan đến nghiệp vụ.
- Nâng cao chất lượng code: Kiểm soát lỗi trước khi commit.
- Chuẩn hóa tài liệu và test: Thống nhất Scenario, Test Case ID, Feature naming và tag.
- Tối ưu quá trình thực thi: Tái sử dụng authentication session, tự động chuẩn bị và dọn dẹp dữ liệu test.
- Kiểm soát thay đổi requirement: Phát hiện sai lệch giữa requirement và scenario, đảm bảo QC review trước khi cập nhật.
- Tối ưu việc quản lý test: Phân loại test execution profile, tổng hợp kết quả fail và lưu trữ evidence tự động.

## 2. Bối cảnh dự án demo

Team sử dụng `leave-demo-app`, ứng dụng quản lý đơn nghỉ phép với 2 vai trò chính: Nhân viên tạo đơn, Quản lý duyệt hoặc từ chối.

| Nội dung | Thông tin |
|---|---|
| Màn hình đăng nhập | `/login` – ticket `LEAVE-101` |
| Danh sách và tạo đơn (Nhân viên) | `/requests`, `/requests/new` – ticket `LEAVE-102` |
| Duyệt đơn (Quản lý) | `/approvals` – ticket `LEAVE-103` |
| Tài khoản | `nhanvien@demo.local` (Nhân viên), `quanly@demo.local` (Quản lý) |
| Repo | `tms-vunguyen1/leave-demo-app` (public), branch `main`: base template đã có 10 cải tiến (tách từ PR #4), app trong `demo-app/`, scenario, test, slide và kịch bản |
| Phiên bản app | `npm start` là bản v1; `npm run start:v2` mô phỏng bản dev vừa deploy |
| Slide | `docs/reports/demo/slides.html` (mở bằng trình duyệt, phím ← → để chuyển slide, phím F để bật toàn màn hình) |

Bộ test gồm 11 test case thuộc 3 ticket.
Trên bản v1: suite chạy xanh ổn định (`OK | 10 passed`, case `@manual` không chạy).
Trên bản v2: gây đúng 2 case fail, dùng để minh hoạ Fail report và Fix Rerun.

## 3. Nội dung demo

Các cải tiến được chia thành hai nhóm trình bày: chạy trực tiếp trên môi trường demo và trình bày kết quả kiểm chứng trên slide.

| # | Cải tiến | Cách trình bày | Nội dung cần chứng minh |
|---|---|---|---|
| 1 | Fix Rerun | Demo 2 | AI tự bổ sung thời gian chờ khi thông báo hiển thị trễ (ALLOW); dừng xử lý, không tự sửa expected khi nội dung thông báo thay đổi (STOP). |
| 2 | Pre-commit | Slide 6 | Pre-commit hook phát hiện lỗi lint và ngăn commit không đạt yêu cầu. |
| 3 | AGENTS.md | Slide 6 | File hướng dẫn chung giúp AI agent nắm được cấu trúc và quy ước repository, giảm khoảng 3 lần token so với cách cung cấp hướng dẫn trước đây. |
| 4 | Auth session | Demo 1 | Tái sử dụng authentication session theo role, hạn chế đăng nhập lặp lại trong cùng lần chạy. |
| 5 | Seed / cleanup | Demo 1 | Tự động tạo dữ liệu qua API trước scenario và dọn dẹp sau khi hoàn thành. |
| 6 | Sync Scenario | Demo 4 | Phát hiện sai lệch giữa requirement mới và scenario hiện tại, tạo Gap Report nhưng không tự sửa scenario. |
| 7 | Feature naming | Slide 6 | Chuẩn hóa Feature name, Test Case ID và tag; kiểm tra bằng `validate:naming`. |
| 8 | Test execution profile | Demo 1 | Case được đánh dấu `@manual` không chạy trong lần thực thi thông thường. |
| 9 | Fail report | Demo 2 | Tổng hợp test case fail và gợi ý hướng xử lý ALLOW/STOP. |
| 10 | Evidence | Demo 3 | Tự động tạo video, ảnh chụp từng bước và runbook từ quá trình chạy E2E; thông tin mật khẩu được làm mờ. |

Tổng quan: 10/10 cải tiến đã hoàn thành theo kết quả kiểm chứng; 7 cải tiến được minh họa trực tiếp, 3 cải tiến được trình bày bằng kết quả trên slide. Bảng so sánh trước và sau của từng cải tiến nằm trong [kich-ban.md](kich-ban.md), mục *Cải tiến được chứng minh* của mỗi phần.

## 4. Kế hoạch thời gian

| Thời gian | Nội dung | Minh họa chính | Kết quả mong đợi |
|---|---|---|---|
| 0–10 phút | Giới thiệu bối cảnh, 10 cải tiến và kết quả kiểm chứng | Slide 1–6 | Người xem nắm được vấn đề ban đầu, giải pháp và kết quả nổi bật của 10 cải tiến. |
| 10–13 phút | Giới thiệu ứng dụng Đơn nghỉ phép | Slide 7, mở app trên trình duyệt | Nắm được 3 màn hình nghiệp vụ, 2 role và phạm vi 11 test case. |
| 13–21 phút | Demo 1 – Kiểm chứng bộ test trên v1: Auth session, Seed/cleanup và Test execution profile | `npm test` | `OK | 10 passed`; session được tái sử dụng theo role; dữ liệu seed được tạo và dọn dẹp; case `@manual` không được thực thi. |
| 21–33 phút | Demo 2 – Kiểm chứng khả năng xử lý lỗi: Deploy v2, Fail Report và Fix Rerun | Slide 8–9, `npm run start:v2`, `npm test`, `npm run report:fail`, `/fix-rerun` | 2 case fail; AI tự sửa 1 case (ALLOW), dừng 1 case (STOP). |
| 33–38 phút | Demo 3 – Evidence: Ghi nhận kết quả kiểm thử | `HEADLESS=true npm run evidence -- @TC-LEAVE-102-003` | Tạo video MP4, ảnh chụp từng bước và runbook. |
| 38–46 phút | Demo 4 – Sync Scenario: Kiểm tra ảnh hưởng khi requirement thay đổi | `spec-delta.md`, `/sync-scenario LEAVE-103, spec-delta` (đã khởi động song song từ Demo 2) | Tạo Gap Report với trạng thái ❌ drift; scenario và test không bị tự động chỉnh sửa. |
| 46–60 phút | Tổng kết, hiện trạng và Q&A | Slide 10–11 | Tổng kết kết quả, phạm vi áp dụng, các nội dung còn lại và giải đáp câu hỏi. |

Lưu ý: Trong phần 46–60 phút, dự kiến dành 4 phút dự phòng cho các thao tác kéo dài hơn dự kiến.

## 5. Các Test Case sử dụng trong demo

| Test Case ID | Nội dung | Phần sử dụng |
|---|---|---|
| `TC-LEAVE-101-001` … `004` | Kiểm tra đăng nhập UI: Nhân viên, Quản lý đăng nhập thành công; đăng nhập sai mật khẩu; đăng xuất. | Demo 1 – Đối chiếu với cơ chế sử dụng session theo role. |
| `TC-LEAVE-102-001`, `TC-LEAVE-102-002` | Lọc danh sách đơn theo trạng thái; sử dụng dữ liệu được seed qua API. | Demo 1 – Auth session, Seed/cleanup. |
| `TC-LEAVE-102-003` | Nhân viên tạo đơn thành công | Demo 2 – ALLOW; Demo 3 – Evidence. |
| `TC-LEAVE-102-005` | In đơn, gắn `@manual` | Demo 1 – Kiểm tra case không được chạy. |
| `TC-LEAVE-103-001` | Quản lý duyệt đơn | Demo 2 – STOP; Demo 4 – Sync Scenario. |

## 6. Phân công trong buổi demo

| Vai trò | Trách nhiệm |
|---|---|
| Dev phụ trách cải tiến | Đảm nhận trình bày, điều khiển slide, thao tác trên ứng dụng, terminal và chạy AI theo kịch bản. Chuẩn bị sẵn trình duyệt và terminal, chuyển đổi bằng Cmd + Tab. Trong thời gian AI chạy Fix Rerun (dự kiến 1,5–6,5 phút), tiếp tục trình bày slide để tận dụng thời gian. |
| Môi trường demo | Ứng dụng chạy local tại `http://localhost:3000`; repository đã cài dependencies; Claude Code đã đăng nhập; terminal và các công cụ cần thiết sẵn sàng. |

## 7. Nội dung không thực hiện trực tiếp trong buổi demo

Để đảm bảo thời lượng và tập trung vào kết quả chính, các nội dung sau không thực hiện trực tiếp:

- Không demo thao tác Pre-commit, AGENTS.md và Feature naming; sử dụng slide và kết quả kiểm chứng đã chuẩn bị.
- Không tự sửa expected trong test chỉ để test chuyển sang pass.
- Không thực hiện Apply Scenario Sync khi QC chưa review và duyệt các gap.
- Không chạy thêm test trong khi AI đang thực hiện Fix Rerun vì các lần chạy sử dụng chung thư mục `output/`.
- Không commit các thay đổi được AI tạo ra trong buổi demo; hoàn tác bằng `git restore tests/` sau Demo 2.

## 8. Tài liệu và môi trường cần chuẩn bị

Chi tiết câu lệnh, file cần mở và phương án dự phòng được mô tả trong [kich-ban.md](kich-ban.md).

Các nội dung cần kiểm tra trước buổi demo:

- Đã clone `https://github.com/tms-vunguyen1/leave-demo-app.git` (branch `main`) và chạy `npm ci`; `git status --short` rỗng.
- App chạy bản v1 (`cd demo-app && npm start`).
- File `.env` ở thư mục gốc có `WEBSITE_URL`, `API_URL` và tài khoản của hai role.
- `ffmpeg` có trong PATH; Claude Code đã đăng nhập và dùng Sonnet.
- Suite chạy xanh (`OK | 10 passed`) ở lần kiểm tra 15 phút trước giờ họp; khởi động lại app sau lần kiểm tra để log sạch.
- Bản dự phòng sẵn sàng trong `docs/reports/demo/backup/`: fail report v2, kết luận và diff của Fix Rerun, gap report, bộ evidence.
