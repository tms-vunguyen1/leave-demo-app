# Spec: nhiều tài khoản cho cùng một role và chạy song song

## Giả định

1. Ứng dụng được kiểm thử có đăng nhập bằng form (`auth.strategy: ui-form`), và **một tài khoản không được dùng đồng thời ở hai nơi**. Giả định này xuất phát từ hai hiện tượng thường gặp, và chưa được kiểm chứng trên ứng dụng thật:
   - Đá session: đăng nhập lần hai bằng cùng tài khoản làm phiên đang chạy bị đăng xuất giữa chừng.
   - Dẫm lên dữ liệu: hai test cùng sửa dữ liệu gắn với một tài khoản nên kết quả phụ thuộc thứ tự chạy.

   Nếu ứng dụng thật cho phép nhiều phiên và dữ liệu không gắn với tài khoản thì nhu cầu giảm đi, nhưng việc tách tài khoản vẫn là cách an toàn nhất. Cần xác nhận khi chạy trên ứng dụng thật.

   **Đã xác nhận trên một ứng dụng demo nội bộ**: ứng dụng đó **không** đá phiên (đăng nhập lần hai không làm phiên cũ mất hiệu lực), nhưng dữ liệu gắn theo tài khoản. Trên ứng dụng đó lợi ích của việc tách tài khoản là cô lập dữ liệu; thiết kế giữ nguyên vì ứng dụng khác có thể đá phiên.
2. CI là GitHub Actions và job `test` dùng matrix.
3. Node 20, CodeceptJS 3.7.2 với Playwright, TypeScript, kiểm thử bằng Node test runner (`tests/unit/`).
4. Secret nằm trong `.env` khi chạy local và GitHub Secrets khi chạy CI; không dùng Vault.
5. `run-workers` đánh số `workerIndex` từ 1 và `run-multiple` đánh số `runId` từ 1 (đã đo trên CodeceptJS 3.7.2); slot là số thứ tự tính từ 0, tức `workerIndex - 1` hoặc `runId - 1` (`tests/helpers/auth/slot.ts`).

## 1. Mục tiêu

Khi nhiều worker hoặc job chạy đồng thời, mỗi nơi dùng một tài khoản riêng của role, không trùng trong cùng một đợt chạy. Người dùng của tính năng là QC chạy test local và pipeline CI.

Thành công nghĩa là:
- Khai báo được nhiều tài khoản cho một role mà không làm hỏng cấu hình cũ.
- Không đủ tài khoản thì dừng trước khi chạy, thông báo nêu rõ role, số đang có, số cần.
- Session được lưu và dùng lại theo từng tài khoản, hết hạn thì đăng nhập lại bằng đúng tài khoản đó.
- Dữ liệu test cô lập giữa các test case và được dọn theo vòng đời đã xác định.

### Ví dụ: role `qc` có 3 tài khoản

Mỗi worker có một số thứ tự (slot) cố định và lấy tài khoản có cùng số thứ tự. Slot tính từ 0 (xem giả định 5).

| Worker | Slot | Tài khoản |
|---|---|---|
| Worker 0 | 0 | QC 1 |
| Worker 1 | 1 | QC 2 |
| Worker 2 | 2 | QC 3 |
| Worker 3 | 3 | không có |

Chạy 4 worker mà role chỉ có 3 tài khoản thì worker 3 không có tài khoản. Hệ thống **dừng trước khi mở trình duyệt**, không cho worker 3 dùng chung tài khoản của worker khác, vì như vậy sẽ gặp lại lỗi đá session hoặc dẫm dữ liệu. Thông báo lỗi phải gồm bốn phần:

1. Role nào đang thiếu tài khoản.
2. Hiện có bao nhiêu tài khoản.
3. Cần bao nhiêu tài khoản.
4. Cách khắc phục: thêm tài khoản cho role trong `project.config.yaml` và `.env`, giảm số worker, hoặc đánh dấu role là `sharedAccount` nếu chấp nhận dùng chung có chủ đích.

Ngoài phạm vi: khóa ngoài giữa các pipeline khác nhau, Vault, đăng nhập lại giữa scenario, `run-workers` lồng trong `run-multiple`.

## 2. Lệnh

```text
Kiểm tra mã:       npm run validate:spec
Unit test:         npm run test:unit
Cấu hình:          npm run validate:config
Đồng bộ steps:     npm run generate:def   (kiểm tra: npm run check:def)
Chạy song song:    npm run test:parallel   (E2E_BATCH=parallel codeceptjs run-workers 4 --suites: đợt 1, không có test nối tiếp)
Chạy nối tiếp:     npm run test:serial     (E2E_BATCH=serial codeceptjs run: đợt 2, chỉ test nối tiếp, một worker)
Cả hai đợt:        npm run test:batches    (chạy cả hai, thoát mã khác 0 nếu một trong hai fail)
Chạy nhiều profile: npm run test:responsive | test:smoke | test:api   (run-multiple)
Dọn cache session: npm run auth:clear-cache
Dọn dữ liệu mồ côi: npm run test:cleanup-orphans
```

Biến môi trường mới:

- `ACCOUNT_SLICE_INDEX`, `ACCOUNT_SLICE_TOTAL`: lát tài khoản của job (CI đặt).
- `E2E_BATCH=parallel|serial`: chọn đợt chạy; không đặt nghĩa là chạy mọi test như trước.
- `TEST_RUN_ID`: mã dùng chung cho mọi worker của một lần chạy, dùng trong `{{testTag}}`; không đặt thì tự sinh (CI phải đặt khác nhau ở từng job).
- `ACCOUNT_SLOT_ASSIGNMENT`: do process cha đặt, nội bộ (bảng role → các slot), không tự đặt.
- Biến của repo trên GitHub: `E2E_TIMEOUT_MINUTES` (mặc định 30) cho job `test` của CI.

Cấu hình mới trong `project.config.yaml`: `auth.roles.<role>.accounts`, `sharedAccount`, `exclusive`; `auth.accountRules`; `e2e.serialTestCases`. Lệnh mới cho test: `await I.trackCreatedData(...)`, `await I.grabTestTag()`; placeholder `{{testTag}}` trong fixture.

## 3. Cấu trúc

```text
tests/helpers/auth/accounts.ts      bộ phân giải tài khoản (mới, hàm thuần)
tests/helpers/auth/slot.ts          phát hiện slot và số worker (mới)
tests/helpers/auth/roleSession.ts   dùng bộ phân giải, đăng nhập lại theo tài khoản
tests/helpers/auth/sessionCache.ts  khóa cache theo danh tính tài khoản
tests/helpers/auth/roleCredentials.ts  ủy quyền cho bộ phân giải
config/accountPreflight.ts          quét tag và kiểm tra đủ tài khoản; hook cho run-workers, run-multiple và codeceptjs run (mới)
config/serialBatch.ts               đợt chạy nối tiếp, ghép đợt vào grep, kiểm tra accountRules (mới)
config/tagMatch.ts                  so khớp tag nguyên vẹn dùng chung (mới)
tests/helpers/auth/currentTest.ts   tag của test đang chạy (mới)
tests/helpers/auth/accountUse.ts    ghi tài khoản đã dùng vào Allure (mới)
tests/helpers/test-data-seed/testTag.ts   {{testTag}} và mã lần chạy (mới)
scripts/stub-app/                   ứng dụng giả và bộ chạy run-checkpoint-b.sh để kiểm lại bằng trình duyệt thật (mới)
config/codeceptBootstrap.ts         gọi pre-check ở bootstrapAll
config/loadProjectConfig.ts         kiểu và đọc `accounts`, `sharedAccount`
tests/helpers/test-data-seed/       ledger ghi định danh tài khoản; trackCreatedData
tests/data/seed.fixtures.ts         placeholder {{testTag}}
.github/workflows/ci.yml            matrix slice, concurrency, secret
tests/unit/                         unit test cho từng module mới
```

## 4. Phong cách mã

Theo quy ước hiện có của repo: TypeScript, dấu nháy đơn, ESLint và Prettier chạy ở pre-commit, hàm thuần tách khỏi phần I/O, thông báo lỗi nói rõ nguyên nhân và hành động cần làm.

Hai ràng buộc áp dụng cho mọi phần của tính năng:

- Mọi chỗ đọc credential (phiên trình duyệt, client seed, file cache) đều đi qua một bộ phân giải duy nhất (`getRoleAccount` trong `tests/helpers/auth/roleCredentials.ts`), nhờ vậy các phần này không thể dùng hai tài khoản khác nhau.
- Mã, log, ledger và báo cáo chỉ ghi tên biến môi trường, không bao giờ ghi giá trị secret.

```ts
export interface AccountPick {
  roleKey: string;
  usernameEnv: string;
  passwordEnv: string;
}

/** Không dùng phép chia lấy dư: slot vượt quá danh sách là lỗi, không phải dùng chung. */
export function pickAccount(roleKey: string, accounts: AccountRef[], slot: number): AccountPick {
  const account = accounts[slot];
  if (!account) {
    throw new Error(
      `Role "${roleKey}" has ${accounts.length} account(s) but slot ${slot} needs one. ` +
        'Add accounts under auth.roles in project.config.yaml or mark the role sharedAccount.'
    );
  }
  return { roleKey, ...account };
}
```

Khai báo cấu hình:

```yaml
roles:
  qc:
    accounts:
      - { usernameEnv: QC_1_EMAIL, passwordEnv: QC_1_PASSWORD }
      - { usernameEnv: QC_2_EMAIL, passwordEnv: QC_2_PASSWORD }
  admin:
    sharedAccount: true
    usernameEnv: TEST_ADMIN_EMAIL     # cặp đơn cũ vẫn hợp lệ
    passwordEnv: TEST_ADMIN_PASSWORD
```

## 5. Chiến lược kiểm thử

- **Unit test** (`tests/unit/`, Node test runner, không cần trình duyệt) cho: bộ phân giải, chia lát, phát hiện slot, quét tag và pre-check, đặt tên và xóa cache, ledger có và không có trường tài khoản, `{{testTag}}`.
- **Ca biên bắt buộc:** 0 tài khoản, đúng bằng số worker, thừa tài khoản, số tài khoản không chia hết cho `ACCOUNT_SLICE_TOTAL`, `TOTAL > 1` thiếu `INDEX`, role `sharedAccount`, cấu hình cũ một cặp biến.
- **Chạy thật trên ứng dụng giả cục bộ** (`scripts/stub-app/server.js`: `/login`, `/api/me`, cho biết tài khoản nào đang giữ phiên) bằng `scripts/stub-app/checkpoint-b/run-checkpoint-b.sh`, để kiểm lại bằng trình duyệt thật các tiêu chí ở mục 6. Ứng dụng giả không thay thế ứng dụng thật, vì vậy cần chạy lại trên một ứng dụng thật khi có môi trường.
- Không khẳng định hoàn thành khi chưa có đầu ra của lần chạy thật.

## 6. Tiêu chí thành công

1. Role `qc` có 3 tài khoản chạy `test:parallel` với 3 worker: ba worker dùng ba tài khoản khác nhau, ghi lại được và không trùng.
2. Cùng cấu hình với 4 worker: dừng trước khi mở trình duyệt, thông báo có đủ tên role, số đang có (3), số cần (4) và cách khắc phục.
3. Role được dùng, không `sharedAccount`, thiếu tài khoản thì dừng; role không được dùng thì không bị kiểm tra.
4. Xóa cookie của một tài khoản giữa hai scenario: scenario sau đăng nhập lại bằng chính tài khoản đó.
5. `test:responsive` (ba child cùng lúc) dùng ba tài khoản khác nhau.
6. Đổi thứ tự danh sách `accounts` không làm nạp nhầm cookie của tài khoản khác.
7. Seed và browser của cùng một worker dùng cùng một tài khoản; cleanup và `test:cleanup-orphans` xóa bằng đúng tài khoản đã tạo bản ghi.
8. Cấu hình cũ một cặp biến chạy y như trước.
9. `ci.yml` có hàng đợi `concurrency` với `queue: max`, nhóm không chứa branch hay số PR, và truyền `ACCOUNT_SLICE_INDEX/TOTAL` cùng secret từng tài khoản.
10. `npm run validate:spec`, `npm run test:unit`, `npm run check:def` đạt.

## 7. Giới hạn đã biết

**Về cách kiểm tra và tag**
- Role chỉ được tính khi test gắn tag `@role-<roleKey>`; test dùng role mà không gắn tag bị bộ phân giải dừng lúc chạy thay vì đoán tài khoản. Test dạng `Common · …` dùng `testUsers.<role>` với role nhiều tài khoản cũng cần tag này (quy ước đặt tên hiện chỉ yêu cầu với Feature dạng `Role: …`, và `validate:naming` chưa kiểm).
- `serialTestCases` và rule `tc` dựa vào tag `@TC-<ID>`, chỉ có khi `testManagement.linkTagToCaseId: true`; khi tắt, `validate:config` cảnh báo. Rule `folder` dựa vào tag `@<slug>` trùng tên thư mục.
- Khi `testDataSeed` bật, role dùng để seed được tính cho mọi worker có test chạy, vì không biết trước test nào seed bằng role nào. Role seed chỉ có một tài khoản thì khai `sharedAccount: true`.
- Số tài khoản cần của một role bằng số worker thật sự chạy test của role đó, không phải số thứ tự worker cao nhất.
- Trên `codeceptjs run` thường, bước kiểm tra chạy sau hook `bootstrap`, nên `bootstrapEntities` đã được seed trước khi nó dừng lần chạy (vẫn thoát mã 1, không mở trình duyệt, `teardown` dọn dữ liệu).
- Một `--grep` gõ tay thay thế cả bộ lọc đợt chạy (giống bộ lọc tag hiện có).

**Về dữ liệu và phiên**
- Dữ liệu tạo qua giao diện chỉ được dọn khi test gọi `trackCreatedData` hoặc tự có bước xóa. Bản ghi bị xóa bằng tài khoản **của worker** cho `authRole` của entity (mặc định `apiAuth.loginRole`); ứng dụng chỉ cho chủ bản ghi xóa thì test phải truyền `authRole`.
- Session hết hạn giữa scenario làm scenario đó fail; dữ liệu seed vẫn được dọn vì cleanup bằng API độc lập với session trình duyệt.
- `test:cleanup-orphans` ở job khác chỉ xóa được bản ghi nếu job đó có secret của tài khoản đã tạo ra nó (mọi job của CI nhận mọi secret, theo lựa chọn).
- Allure ghi nguyên văn đối số của bước, nên test gõ thông tin đăng nhập vào ô nhập (`I.fillField`) để lộ giá trị trong tên bước; dùng `secret(...)` của CodeceptJS để che. Tham số `account` mới chỉ chứa tên biến.

**Về CI và môi trường**
- `concurrency` của GitHub không chặn được lần chạy local hay repo khác dùng cùng tài khoản; dành riêng vài tài khoản cho local. Chạy local không đặt biến lát sẽ dùng lát 0 và có thể đụng CI.
- Chia lát đều có thể lãng phí tài khoản khi hai job cần số worker khác nhau.
- CI chạy `test:ci` (một process, tuần tự) nên test nối tiếp không cần bước riêng; chỉ cần mỗi rule `auth.accountRules` nêu tài khoản thuộc lát của job chạy test đó (job `ci` giữ lát 1/2), nếu không job dừng trước khi chạy test nào. Khi một job chạy nhiều worker thì dùng `npm run test:parallel` rồi `npm run test:serial`.
- Pull request làm đổi kích thước ma trận (thêm một suite) cũng làm đổi `ACCOUNT_SLICE_TOTAL`, nên các lát của nó không còn khớp với `main`. Ví dụ với 6 tài khoản: trên `main`, `smoke` dùng tài khoản 1 đến 3; trên PR có thêm suite, `ci` dùng tài khoản 3 và 4. Hai job nằm ở hai nhóm `concurrency` khác nhau nên có thể chạy cùng lúc và cùng dùng tài khoản 3. Chỉ xảy ra khi PR như vậy còn mở.
- `queue: max` tối đa 100 job chờ và không dùng chung với `cancel-in-progress: true`. Job `test` có giới hạn thời gian mới (mặc định 30 phút, `E2E_TIMEOUT_MINUTES`).
- Repo của tổ chức không tạo lần chạy workflow nào (kể cả cho PR); workflow mới chỉ được kiểm chứng trên Actions của một repo cá nhân khác.

**Về ứng dụng**
- Ứng dụng demo nội bộ dùng để thử không đá phiên (đăng nhập lần hai không làm phiên cũ mất hiệu lực); lợi ích ở đó là cô lập dữ liệu. Thiết kế giữ nguyên vì ứng dụng khác có thể đá phiên.

## 8. Quyết định bổ sung

Các quyết định này theo nguyên tắc: chọn phương án an toàn nhất khi chưa biết ứng dụng thật hoạt động ra sao. Nếu sau này xác nhận ứng dụng linh hoạt hơn thì nới lỏng, không làm ngược lại. Cột cuối nêu phương án thay thế nếu quyết định không được chấp nhận.

| # | Điểm cần xác nhận | Quyết định | Phương án thay thế |
|---|---|---|---|
| 1 | Ứng dụng có đá phiên khi đăng nhập hai nơi không | Giả định **có** (trường hợp xấu nhất). Thiết kế giữ nguyên: mỗi worker một tài khoản riêng. Việc seed bằng API mặc định dùng cùng tài khoản của worker; nếu thử trên ứng dụng giả lập hoặc ứng dụng thật thấy seed đá phiên trình duyệt thì chuyển sang tài khoản seed riêng | Nếu ứng dụng cho nhiều phiên và dữ liệu không gắn với tài khoản thì cho phép `sharedAccount` rộng hơn |
| 2 | Quan hệ giữa các role (nhân viên và quản lý) | Tài khoản cùng số thứ tự của các role tạo thành một **bộ**: nhân viên số 2 đi với quản lý số 2. Môi trường test phải tạo sẵn quan hệ theo từng bộ. Test phụ thuộc quan hệ mà môi trường chưa có đủ bộ thì khai role đó `exclusive: true` trong cấu hình. Role phụ thuộc quan hệ không được khai `sharedAccount` | Nếu môi trường không tạo được bộ, mọi test có quan hệ giữa role chạy ở đợt tuần tự (role `exclusive`) |
| 3 | Đợt chạy thứ hai (tuần tự) | **Có, không dùng tag mới.** Test vào đợt 2 khi thuộc một trong ba nhóm khai trong cấu hình: role `exclusive: true`; khớp một rule trong `auth.accountRules` (theo `tc`, `folder` hoặc `role`); hoặc có mã TC nằm trong `e2e.serialTestCases`. Nhận diện bằng tag `@role-*` và `@TC-*` đã có. Đợt 1 loại các test này, đợt 2 chạy với một worker. Bước kiểm tra đủ tài khoản tính riêng cho từng đợt | Bỏ đợt 2, các test này tự chịu rủi ro hoặc bị loại khỏi lần chạy tự động |
| 3b | Chỉ định tài khoản cụ thể | `auth.accountRules: [{ match: { tc: [..] \| folder: .. \| role: .. }, role, account }]`. Test khớp rule dùng đúng tài khoản đó và chạy ở đợt 2. Không thêm tag | Không đồng ý thì chỉ dùng slot theo worker |
| 4 | Đường dẫn kiểm tra còn đăng nhập (`validatePath`) | Khi có nhiều tài khoản hoặc nhiều worker mà `validatePath` trống: **cảnh báo rõ ở bước kiểm tra trước chạy**, không chặn lần chạy, vì ứng dụng có thể chưa có endpoint như vậy. Hậu quả của việc thiếu là test fail cho đến khi hết thời hạn phiên, không phải sai dữ liệu | Nếu muốn nghiêm hơn thì đổi cảnh báo thành dừng |

Cấu hình cũ: role còn dùng một cặp biến cũ (`usernameEnv`/`passwordEnv`) được hiểu như `sharedAccount`, nên cấu hình cũ chạy như trước; khi nhiều worker cùng dùng role đó thì bước kiểm tra in cảnh báo. Muốn mỗi worker một tài khoản thì khai `accounts`.

Các quyết định nhỏ kèm theo:
- Hai tài khoản trùng giá trị (trong cùng role hoặc giữa hai role): dừng ở bước kiểm tra trước chạy, không in giá trị ra. Áp dụng cho role khai `accounts` và tài khoản được ghim; role còn dùng cặp biến đơn cũ không bao giờ bị kiểm tra giá trị hay trùng đăng nhập (để cấu hình cũ chạy y như trước).
- Hai kiểu chạy song song lồng nhau (`run-workers` bên trong `run-multiple`): phát hiện và dừng với thông báo rõ.
- Dữ liệu seed ở cấp toàn lần chạy (tạo ở process cha): dùng tài khoản đầu tiên của phần được chia cho job đó.
- Test sửa chính tài khoản (đổi mật khẩu, khóa, đăng xuất): dùng tài khoản tạo mới cho từng test nếu có API tạo tài khoản; không có thì khai role `exclusive` hoặc liệt kê mã TC trong `e2e.serialTestCases`.
- Test đếm tổng trên danh sách chung: lọc theo nhãn riêng của test; không tránh được thì liệt kê mã TC trong `e2e.serialTestCases`.
- Báo cáo Allure ghi tên biến tài khoản mà mỗi test đã dùng (không ghi giá trị).
- Bản ghi không xóa được: ghi nhãn duy nhất và cảnh báo; việc dọn định kỳ hoặc đặt lại môi trường nằm ngoài phạm vi.

### Tiêu chí thành công bổ sung

11. Hai tài khoản trùng giá trị thì lần chạy dừng ở bước kiểm tra trước chạy.
12. Khi `validatePath` trống mà có nhiều tài khoản hoặc worker thì có cảnh báo nêu rõ hậu quả.
13. Test thuộc role `exclusive`, khớp `accountRules` hoặc nằm trong `e2e.serialTestCases` không chạy ở đợt song song và chạy ở đợt hai với một worker; không cần tag mới nào.
14. Mỗi test trong báo cáo Allure cho biết tên biến tài khoản đã dùng.
