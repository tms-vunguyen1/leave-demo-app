# Runbook bằng chứng — TC-LEAVE-102-001

TC-LEAVE-102-001: Lọc danh sách theo trạng thái Chờ duyệt

| | |
|---|---|
| Kết quả | **PASS** |
| Chức năng | employee-leave-requests |
| Tag | @employee-leave-requests @role-employee @TC-LEAVE-102-001 @smoke |
| Thời lượng test | 00:09 |
| Video | [TC-LEAVE-102-001.mp4](./TC-LEAVE-102-001.mp4) |

## Các bước

| # | Thời điểm | Bước | Ảnh chụp |
|---|---|---|---|
| 1 | 00:00 | Ensure role session "employee" | [01-ensure-role-session-employee.png](./01-ensure-role-session-employee.png)<br>[02-ensure-role-session-employee.png](./02-ensure-role-session-employee.png) |
| 2 | 00:02 | Goto | [03-goto.png](./03-goto.png) |
| 3 | 00:03 | Filter by status | [04-filter-by-status.png](./04-filter-by-status.png)<br>[05-filter-by-status.png](./05-filter-by-status.png) |
| 4 | 00:05 | Wait in url "status=pending", 5 | [06-wait-in-url-status-pending-5.png](./06-wait-in-url-status-pending-5.png) |
| 5 | 00:06 | Grab statuses | [07-grab-statuses.png](./07-grab-statuses.png) |
| 6 | 00:06 | Assert length above than ["Chờ duyệt","Chờ duyệt"], | [08-assert-length-above-than-cho-duyet-cho-d.png](./08-assert-length-above-than-cho-duyet-cho-d.png) |
| 7 | 00:07 | See request | [09-see-request.png](./09-see-request.png)<br>[10-see-request.png](./10-see-request.png)<br>[11-see-request.png](./11-see-request.png) |
| 8 | 00:08 | Dont see request | [12-dont-see-request.png](./12-dont-see-request.png) |

## Cách quay lại

```bash
npm run evidence -- @TC-LEAVE-102-001
```

## Lưu ý

Mốc thời gian tính từ lúc test bắt đầu, có thể lệch vài trăm mili-giây so với video. Chỉ quay trên môi trường dữ liệu giả.
