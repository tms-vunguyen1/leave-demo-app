# Quy ước đặt tên test case và Feature (để báo cáo Allure gọn gàng)

Tài liệu này quy định cách đặt **mã test case**, **tên Feature**, **tên Scenario** và **tag**, áp dụng xuyên suốt từ lúc viết scenario, sinh code cho tới khi xem báo cáo Allure.

Mục đích: trên báo cáo Allure (tab **Suites**), các test được gom theo **role** rồi theo **chức năng**, không bị trộn lẫn giữa các role. Mục 6 giải thích vì sao dùng tab Suites mà không dùng tab Behaviors.

**Ba chỗ phải khớp nhau giữa file scenario và file test:**

| Nội dung | Trong file scenario | Trong file test | Yêu cầu |
|----------|---------------------|-----------------|---------|
| Tên Feature | dòng `## Feature:` trong `docs/scenarios/<feature>.md` | `Feature('…')` trong `*_test.ts` | Giống hệt từng ký tự |
| Mã test case | dòng `### Test Case: TC-…` | `Scenario('TC-…: …')` | Cùng mã |
| Tên thư mục feature | `docs/scenarios/<slug>.md` | `tests/e2e/features/<slug>/<slug>_test.ts` | Cùng tên |

Xem thêm: [test-scenario-template.md](test-scenario-template.md), skill `test-management-sync`, rule `.claude/rules/test-naming-convention.md` (bản dành cho AI).

---

## 1. Tên thư mục feature (slug)

"Slug" là tên thư mục của một feature, dùng chung cho file scenario và thư mục test.

- Viết thường, không dấu, các từ nối bằng gạch ngang (ví dụ `admin-orders`).
- **Luôn bắt đầu bằng phạm vi** (role nào dùng): `{phạm vi}-{module}`. Phạm vi là `common`, `api`, hoặc tên role. Kể cả màn hình không cần đăng nhập cũng phải có tiền tố, ví dụ `common-auth-login`. Thiếu tiền tố thì `npm run validate:naming` báo lỗi, vì tên thư mục sẽ không khớp với phần phạm vi trong tên Feature.
- **Tên role** (key trong `project.config.yaml` → `auth.roles`) cũng phải viết thường, nối bằng gạch ngang: `admin-staff`, không phải `adminStaff`. Lý do: tên role được dùng nguyên văn ở ba chỗ (tiền tố slug, tag `@role-<roleKey>`, chữ `Role: <roleKey>` trong tên Feature). `npm run validate:naming` báo lỗi nếu tên role sai định dạng.

| Phạm vi | Dùng khi | Ví dụ slug |
|---------|----------|------------|
| `common` | Không cần đăng nhập, hoặc chức năng dùng chung cho mọi role | `common-auth-login` |
| `<roleKey>` | Test phải đăng nhập bằng một role cố định (khai báo trong `auth.roles`) | `admin-orders`, `qc-dashboard` |
| `api` | Test API. File **vẫn đặt trong `tests/e2e/features/`** và gắn `.tag('@api')`. `codecept.conf.ts` chỉ chạy file trong `tests/e2e/features/**/*_test.ts`, đặt chỗ khác sẽ **không bao giờ được chạy** | `api-auth` |

**Ví dụ đường dẫn:**

- `docs/scenarios/admin-orders.md`
- `tests/e2e/features/admin-orders/admin-orders_test.ts`

Mỗi file test chỉ có **một** `Feature('…')`. Các `Scenario()` trong file đều thuộc Feature đó.

---

## 2. Tên Feature (hiển thị ở tab Suites của Allure)

Tên Feature là tên nhóm trên Allure: chuỗi trong `Feature()` của CodeceptJS trở thành một nhánh trong cây ở tab **Suites**. Mọi scenario và file test trong dự án đặt tên Feature theo **cùng một mẫu**.

### Mẫu

```text
{Phạm vi} · {Module} — {Màn hình hoặc luồng}
```

| Phần | Cách viết | Ví dụ |
|------|-----------|-------|
| Phạm vi | `Common`, `API`, hoặc `Role: <roleKey>` (tên role **trùng** key trong `auth.roles`) | `Role: admin`, `Common`, `API` |
| Module | Tên nghiệp vụ, viết hoa chữ cái đầu mỗi từ, 1–4 từ | `Orders`, `Authentication`, `Member Profile` |
| Màn hình / luồng | Ngắn gọn, cụ thể | `List and filter`, `Login` |

**Dấu phân cách:** giữa phạm vi và module là dấu chấm giữa `·`; trước phần màn hình/luồng là gạch dài `—`. **Không** dùng `|`, `/`, `:` (trừ chữ `Role:`).

Lưu ý khi gõ tay: `·` không phải dấu chấm thường hay dấu `•`, `—` không phải dấu `-` hay `–`. Nhìn gần giống nhưng Allure coi là hai tên khác nhau và tách thành hai nhóm. Cách an toàn nhất là copy từ ví dụ bên dưới.

### Ví dụ đúng

```text
Common · Authentication — Login
Role: admin · Orders — List and filter
Role: qc · Dashboard — Summary widgets
API · Authentication — Token endpoints
```

### Ví dụ sai (làm báo cáo Allure lộn xộn)

- `Authentication`, `Login`, `Admin Dashboard`: không có phạm vi nên không gom được theo role.
- `Checkout Flow`, `FeatureName`: đặt tùy ý, không khớp với file scenario.
- Mỗi file một kiểu đặt tên khác nhau trong cùng dự án.

### Trong file scenario

Dòng `## Feature:` **copy nguyên văn** tên Feature trong code:

```markdown
## Feature: Role: admin · Orders — List and filter
```

---

## 3. Mã test case (TC ID)

### Mẫu theo nguồn của scenario

| Nguồn | Mẫu | Ví dụ |
|-------|-----|-------|
| File CSV hoặc viết tay | `TC-<MODULE>-<NNN>` | `TC-AUTH-001`, `TC-ORD-012` |
| Ticket Redmine | `TC-<ISSUE-KEY>-<NNN>` | `TC-HAIJ-123-001` |
| Dự án có khai báo `testManagement.caseIdPrefix` (không gắn ticket) | `TC-<PREFIX>-<MODULE>-<NNN>` | `TC-HAIJ-AUTH-001` |

- `<MODULE>`: 2–12 ký tự, chỉ gồm chữ in hoa và gạch ngang, nên đặt theo slug (AUTH, ORD, ADMIN-ORD).
- `<NNN>`: 3 chữ số, đánh tăng dần **trong từng file** scenario (`001`, `002`, …).
- **Không** dùng lẫn mã không có module (`TC-001`) với mã có module (`TC-AUTH-001`) trong cùng dự án.

Với scenario sinh từ Redmine, nhãn độ tin cậy đặt **sau** mã và **trước** phần mô tả. Khi sinh code, giữ nguyên phần `TC-…`:

```markdown
### Test Case: TC-HAIJ-123-001 [AC+Code-confirmed] Hiển thị danh sách đơn hàng
```

---

## 4. Tên Scenario (trong code và trên Allure)

### Mẫu

```text
TC-<ID>: <Mô tả ngắn hành vi được test>
```

- Mã TC **giống** trong file scenario (khi đưa vào code thì bỏ nhãn độ tin cậy).
- Sau mã **luôn có** dấu hai chấm và một khoảng trắng: `: `.
- Mô tả theo dạng động từ + đối tượng, cùng ngôn ngữ với file scenario (thường là tiếng Anh hoặc tiếng Nhật theo ngôn ngữ app; dùng nội bộ thì tiếng Việt cũng được).

```typescript
Scenario('TC-AUTH-001: Login fails with invalid password', async ({ I }) => {
  // ...
});
```

```typescript
Scenario('TC-HAIJ-123-002: Admin cannot delete shipped order', async ({ I }) => {
  // ...
});
```

Khi mọi test đều bắt đầu bằng mã `TC-…`, danh sách trên Allure tự sắp theo mã. Tránh đặt tên không có mã (ví dụ `Login with valid credentials`).

---

## 5. Tag (dùng để lọc khi chạy và lọc trên Allure)

Thứ tự gắn tag nên theo:

```typescript
}).tag('@<slug>').tag('@role-<roleKey>').tag('@TC-<full-id>').tag('@smoke');
```

| Tag | Bắt buộc? | Ví dụ |
|-----|-----------|-------|
| Tên thư mục feature | Có | `@admin-orders` (trùng tên thư mục) |
| Role | Có, khi Feature bắt đầu bằng `Role: …` | `@role-admin` |
| Mã test case | Khi `project.config.yaml` bật `linkTagToCaseId: true` | `@TC-AUTH-001` |
| Nhóm chạy | Tùy nhu cầu CI | `@smoke`, `@regression`, `@api`, `@responsive` |

**Không** gắn tag role chung chung như `@admin` (dễ nhầm với tên module). Dùng `@role-admin` cho role và `@admin-orders` cho feature.

---

## 6. Cách các tên này hiện lên Allure

| Trong CodeceptJS | Thành phần trên Allure | Xem ở đâu |
|------------------|------------------------|-----------|
| `Feature('Role: admin · Orders — List')` | Tên nhóm (label `parentSuite` / `suite` / `subSuite`) | tab **Suites** |
| `Scenario('TC-ORD-001: …')` | Tên test case | mọi tab |
| Tag `@role-admin`, `@admin-orders` | Tag | ô lọc trên báo cáo; `--grep` khi chạy |

Ở tab **Suites**, các Feature bắt đầu bằng `API ·`, `Common ·`, `Role: admin ·`, `Role: qc ·` nằm cạnh nhau theo từng phạm vi, thay vì xen kẽ lung tung. QC dùng tab này để xem kết quả theo role.

> **Tab Behaviors hiện chưa gom theo Feature.** Thư viện `allure-codeceptjs` (dựa trên `allure-mocha`) chỉ chuyển tên `Feature()` thành nhóm ở tab Suites. Tab Behaviors lại dựng cây từ các label `epic` / `feature` / `story`, mà dự án chưa gán label nào trong số đó, nên ở Behaviors các test nằm thành một danh sách phẳng. Muốn tab Behaviors cũng gom theo role thì cần viết thêm code gán label cho Allure; việc đó nằm ngoài quy ước đặt tên này.

---

## 7. Checklist cho QC (trước khi merge / trước khi xuất báo cáo)

**`npm run validate:naming` tự kiểm các mục sau** (sai là CI báo đỏ):

- [x] Mỗi file `*_test.ts` có đúng **một** `Feature('…')`, và giống hệt từng ký tự với dòng `## Feature:` trong file scenario
- [x] Tên Feature có đủ phạm vi, đúng dấu phân cách (`·` và `—`) và đúng thứ tự
- [x] Role trong `Role: …` có khai báo trong `auth.roles`; mọi tên role trong `auth.roles` viết thường, nối bằng gạch ngang
- [x] Tên thư mục và tên file scenario đều có tiền tố phạm vi (`common-` / `api-` / `<roleKey>-`)
- [x] Tên file test trùng tên thư mục (`<slug>/<slug>_test.ts`)
- [x] Mọi `Scenario('…')` bắt đầu bằng `TC-…: `, mã đúng mẫu
- [x] Không trùng mã TC, trong cùng một file **và** giữa các file trong `docs/scenarios/`
- [x] Có `.tag('@<slug>')`, và có thêm `.tag('@role-<roleKey>')` khi Feature là `Role: …`

**QC vẫn phải tự kiểm** (script không kiểm được):

- [ ] Role đăng nhập trong Pre-condition (`I.ensureRoleSession('…')`) đúng là role ghi trong tên Feature. Script chỉ đọc tag `@role-*`, không đọc phần `Before()`.
- [ ] Tiền tố của tên thư mục khớp phạm vi trong tên Feature (`admin-orders` đi với `Role: admin`). Script chỉ kiểm có tiền tố, không so hai bên với nhau.
- [ ] Tên module và màn hình đúng nghiệp vụ, thống nhất giữa các feature.
- [ ] Sau khi đổi tên: chạy `npm run validate:spec`, chạy test, rồi `npm run allure:generate` để xem lại báo cáo.

---

## 8. Ví dụ đầy đủ

**File:** `docs/scenarios/common-auth-login.md`

```markdown
## Feature: Common · Authentication — Login

## Page: /member/reg_login

### Test Case: TC-AUTH-001 Login with invalid password

**Pre-condition:** User has valid account

**Steps:**
1. Open login page
...
```

**File:** `tests/e2e/features/common-auth-login/common-auth-login_test.ts`

```typescript
Feature('Common · Authentication — Login');

import LoginPage from '../../pages/login.page';

let loginPage: LoginPage;

Before(async ({ I }) => {
  loginPage = new LoginPage(I);
});

Scenario('TC-AUTH-001: Login with invalid password', async ({ I }) => {
  loginPage.goto();
  // ...
}).tag('@common-auth-login').tag('@TC-AUTH-001');
```

**File:** `docs/scenarios/admin-orders.md` (feature dành cho một role)

```markdown
## Feature: Role: admin · Orders — List and filter

### Test Case: TC-ORD-001 Filter orders by status
...
```

```typescript
Feature('Role: admin · Orders — List and filter');

Before(async ({ I }) => {
  await I.ensureRoleSession('admin');
});

Scenario('TC-ORD-001: Filter orders by status', async ({ I }) => {
  // ...
}).tag('@admin-orders').tag('@role-admin').tag('@TC-ORD-001');
```
