# Test run summary

Latest period: **V2** (`2026-12-25T14-09-38`)

- Scope: full
- Environment: unknown (http://localhost:3100)
- Test code commit: c11c35db
- App commit: web@d93d886f

## Periods

| Period | Scope | Pass | Fail | Skip | Not executed | Total | Execution coverage | Successful coverage |
|---|---|---|---|---|---|---|---|---|
| V1 | full | 10 | 2 | 0 | 9 | 21 | 57.14 % | 47.62 % |
| V2 | full | 8 | 4 | 0 | 9 | 21 | 57.14 % | 38.10 % |

_Execution coverage = (Pass + Fail) / Total TC. Successful coverage = Pass / Total TC. Total TC = every TC in docs/scenarios/._

_Skip = the TC was run, but the test stopped without a pass or fail verdict (for example, a precondition was not met)._

_Not executed = The TC was not run and has no test result. The reason is provided in the Note column of the Details sheet, such as no test code, @manual / @skip / @example tags, or exclusion from the current run (e.g. only @smoke tests were run)._

## Compare with the previous period

**V1** → **V2** — compared on 12 TC executed in both periods (9 of the earlier and 9 of the later period left out: not executed or only in one period).

> ⚠️ Test-code commit differs: 7907bf49 and c11c35db.
> ⚠️ App commit differs: "web@b1c7c1b9" and "web@d93d886f".

| | Pass | Fail | Skip |
|---|---|---|---|
| V1 | 10 | 2 | 0 |
| V2 | 8 (-2) | 4 (+2) | 0 (0) |

### Newly FAIL (3)

- `TC-LEAVE-102-003` — [AC+Code-confirmed] Tạo đơn nghỉ phép thành công _(employee-leave-requests)_
- `TC-LEAVE-103-001` — [AC+Code-confirmed] Duyệt đơn nghỉ phép _(manager-leave-approval)_
- `TC-LEAVE-103-002` — [AC+Code-confirmed] Từ chối đơn nghỉ phép _(manager-leave-approval)_

### FAIL → PASS (1)

- `TC-LEAVE-101-003` — [AC+Code-confirmed] Đăng nhập sai mật khẩu _(common-auth-login)_

### Still FAIL (1)

- `TC-LEAVE-102-004` — [AC+Code-confirmed] Không tạo được đơn khi Đến ngày trước Từ ngày _(employee-leave-requests)_

### FAIL in the latest period (4)

- `TC-LEAVE-102-003` — [AC+Code-confirmed] Tạo đơn nghỉ phép thành công _(employee-leave-requests)_
- `TC-LEAVE-102-004` — [AC+Code-confirmed] Không tạo được đơn khi Đến ngày trước Từ ngày _(employee-leave-requests)_
- `TC-LEAVE-103-001` — [AC+Code-confirmed] Duyệt đơn nghỉ phép _(manager-leave-approval)_
- `TC-LEAVE-103-002` — [AC+Code-confirmed] Từ chối đơn nghỉ phép _(manager-leave-approval)_

