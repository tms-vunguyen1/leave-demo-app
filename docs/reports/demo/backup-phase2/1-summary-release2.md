# Test run summary

Latest period: **Release 2** (`2026-12-25T09-48-27`)

- Scope: full
- Environment: unknown (http://localhost:3000)
- Test code commit: 02e12f3a
- App commit: web@d4ccdafb

## Periods

| Period | Scope | Pass | Fail | Skip | Not executed | Total | Execution coverage | Successful coverage |
|---|---|---|---|---|---|---|---|---|
| Release 1 | full | 10 | 0 | 0 | 1 | 11 | 90.91 % | 90.91 % |
| Release 2 | full | 8 | 2 | 0 | 1 | 11 | 90.91 % | 72.73 % |

_Execution coverage = (Pass + Fail) / Total TC. Successful coverage = Pass / Total TC. Total TC = every TC in docs/scenarios/._

_Skip = the TC was run, but the test stopped without a pass or fail verdict (for example, a precondition was not met)._

_Not executed = The TC was not run and has no test result. The reason is provided in the Note column of the Details sheet, such as no test code, @manual / @skip / @example tags, or exclusion from the current run (e.g. only @smoke tests were run)._

## Compare with the previous period

**Release 1** → **Release 2** — compared on 10 TC executed in both periods (1 of the earlier and 1 of the later period left out: not executed or only in one period).

> ⚠️ App commit differs: "web@abe93f18" and "web@d4ccdafb".

| | Pass | Fail | Skip |
|---|---|---|---|
| Release 1 | 10 | 0 | 0 |
| Release 2 | 8 (-2) | 2 (+2) | 0 (0) |

### Newly FAIL (2)

- `TC-LEAVE-102-003` — [AC+Code-confirmed] Tạo đơn nghỉ phép thành công _(employee-leave-requests)_
- `TC-LEAVE-103-001` — [AC+Code-confirmed] Duyệt đơn nghỉ phép _(manager-leave-approval)_

### FAIL → PASS (0)

_none_

### Still FAIL (0)

_none_

### FAIL in the latest period (2)

- `TC-LEAVE-102-003` — [AC+Code-confirmed] Tạo đơn nghỉ phép thành công _(employee-leave-requests)_
- `TC-LEAVE-103-001` — [AC+Code-confirmed] Duyệt đơn nghỉ phép _(manager-leave-approval)_

