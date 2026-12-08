---
description: Convention and mapping when AI generates automation test code from test scenario. Applies when generating Page Object or test file for CodeceptJS.
paths:
  - "tests/e2e/**/*.ts"
---

# AI Automation Test Code Generation

When generating automation code from test scenario, follow these conventions.

## Project Structure

- **Page Object:** `tests/e2e/pages/<feature>.page.ts` - extend `BasePage`
- **Test file:** `tests/e2e/features/<feature>/<feature>_test.ts` — `<feature>` slug `kebab-case` (xem `docs/test-naming-convention.md`)
- **Import:** `import XxxPage from '../../pages/xxx.page'`

## Page Object Convention

```typescript
import { BasePage } from './base.page';

class XxxPage extends BasePage {
  // Locators: private, prefer #id, [name=], label[for=]
  private inputField = '#field_id';
  private submitButton = "//input[@type='submit']";

  constructor(I: CodeceptJS.I) {
    super(I, '/path/url');
  }

  async actionName(param: string) {
    this.I.waitForElement(this.inputField, 5);  // Dynamic content: add wait
    this.I.fillField(this.inputField, param);
  }
}
export default XxxPage;
```

- **Locators:** private, camelCase. Prefer: `[data-testid=]` > `#id` > `[name=]` > `label[for=]` > XPath. If the app uses `data-testid`, prefer it for stability when UI changes.
- **Methods:** camelCase, describe action (fillEmail, clickSubmit, selectOption)
- **Dynamic load:** Use `waitForElement` (5-10s) before interaction

## Action Mapping (Step → CodeceptJS)

| QC Description | Code |
|----------------|------|
| Open page | `page.goto()` |
| Enter text | `this.I.fillField(locator, value)` |
| Click | `this.I.click(locator)` |
| Select dropdown | `this.I.selectOption(locator, value)` |
| Select checkbox/radio | `this.I.checkOption(locator)` or `executeScript` for label |
| Select by text | `this.I.click("//label[contains(text(),'...')]")` |

## Assertion Mapping (Expected → Code)

| QC Description | Code |
|----------------|------|
| Display text | `I.see('text')` or `page.seeError('text')` |
| Correct URL | `I.seeCurrentUrlEquals('/path')` |
| Element visible | `I.seeElement(locator)` |
| Checkbox checked | `I.seeCheckboxIsChecked(locator)` |

## Test File Structure

```typescript
// Feature string must match `## Feature:` in scenario — see test-naming-convention.md
Feature('Role: qc · ModuleName — Screen or flow');
import XxxPage from '../../pages/xxx.page';

let page: XxxPage;

Before(async ({ I }) => {
  page = new XxxPage(I);
  // Pre-condition: logged-in user — role from project.config.yaml → auth.roles
  await I.ensureRoleSession('qc');
});

Scenario('TC-<ISSUE-KEY>-NNN: Test case name', async ({ I }) => {
  page.goto();
  page.action1('param');
  page.action2();
  I.see('Expected text');
}).tag('@qc-module-slug').tag('@role-qc').tag('@TC-<ISSUE-KEY>-NNN');
```

- **Naming / Allure:** Apply `test-naming-convention.md` — `Feature('Scope · Module — Screen')`, slug folder, `Scenario('TC-<ID>: …')`, tags `@<slug>` / `@role-<roleKey>` / `@TC-<ID>`.
- **Traceability:** Scenario ID in title (e.g. `TC-HAIJ-123-001: Login with invalid password`, `TC-AUTH-001: …`). Apply skill `test-management-sync` — also tag the full test case ID (e.g. `.tag('@TC-HAIJ-123-001')`) when `project.config.yaml` → `testManagement.linkTagToCaseId` is true.
- **Opt-out tags:** Use `.tag('@manual')` for captcha/OTP/manual-only steps, or `.tag('@skip')` to pause automation without deleting the scenario. The grep built in `config/e2eRunProfile.ts` excludes these (see `project.config.yaml` → `e2e.excludeTagsByDefault`) for **every** run command — `npm test`, `test:ci`, `test:tag`, `test:smoke`, `test:api`, `test:responsive`, `test:parallel` — so they never reach Allure. Matching is whole-tag (`@skip` does not exclude `@skipped`). Opt in by naming the tag (`npm run test:tag -- @manual`) or with `CODECEPT_INCLUDE_EXCLUDED_TAGS=1`.
- **Never use `Scenario.skip()` / `xScenario()` / `Feature.skip()` to park a test** — they still emit an Allure result with `status: "skipped"`, which pollutes the report and the pass rate. A tag emits nothing at all because the scenario is filtered out before the run. Park tests with `.tag('@skip')` only.

## Multi-screen Flow

When a scenario crosses more than one screen (e.g. login → dashboard → settings), instantiate one Page Object per screen in `Before()` and pass control from one to the next inside the Scenario body — do not merge unrelated screens into a single Page Object just because they appear in the same flow.

```typescript
Feature('Common · Checkout — Guest checkout flow');
import LoginPage from '../../pages/login.page';
import CartPage from '../../pages/cart.page';
import CheckoutPage from '../../pages/checkout.page';

let loginPage: LoginPage;
let cartPage: CartPage;
let checkoutPage: CheckoutPage;

Before(({ I }) => {
  loginPage = new LoginPage(I);
  cartPage = new CartPage(I);
  checkoutPage = new CheckoutPage(I);
});

Scenario('TC-HAIJ-124-001: Guest completes checkout after login', async ({ I }) => {
  loginPage.goto();
  loginPage.login('user@example.com', 'password123');
  I.seeCurrentUrlEquals('/dashboard'); // assert the transition before moving to the next screen

  cartPage.goto();
  cartPage.addItem('SKU-001');
  cartPage.proceedToCheckout();
  I.seeCurrentUrlEquals('/checkout');

  checkoutPage.submitOrder();
  I.see('Order confirmed');
}).tag('@common-checkout').tag('@TC-HAIJ-124-001');
```

- **One Page Object per screen**, named after the variable that best matches it (`loginPage`, `cartPage`, not `page1`/`page2`).
- **Assert the transition** (`seeCurrentUrlEquals`, a heading unique to the next screen) right after the action that navigates — this pinpoints which screen broke when the test fails, instead of failing deep into the flow with no context.
- Each new Page Object still follows **New Page** below (register in `codecept.conf.ts` + regenerate `steps.d.ts`) — for a 5-screen flow that is 5 registrations; run `npm run check:def` after adding all of them in one pass.
- If two screens truly share one concern (e.g. a shared header/nav present on every page), extract that into its own small Page Object (or a mixin method on `BasePage`) rather than duplicating locators across every screen's Page Object.

## Visual regression

When scenario says "verify UI", "check layout", or "visual check":

1. Tag scenario: `.tag('@visual')`
2. Call `page.captureVisualCheckpoint('feature-step-name')` or `I.captureVisualCheckpoint('name')`
3. First run: save approved baseline to `tests/visual/baselines/<name>.png`
4. Set `VISUAL_COMPARE=true` in `.env` for size-based diff guard (full pixel diff: integrate Percy/Applitools later)

```typescript
Scenario('TC-HAIJ-125-001: Dashboard layout', async () => {
  page.goto();
  await page.captureVisualCheckpoint('dashboard-default');
}).tag('@visual');
```

## Responsive / viewport testing

When scenario says "check responsive", "verify on mobile/tablet", or tests the same page across screen sizes:

1. Tag scenario: `.tag('@responsive')`
2. Write the scenario once — assertions should hold at every viewport (e.g. "menu accessible", not "menu shows 5 items inline", if desktop/mobile render it differently)
3. Run across viewports: `npm run test:responsive` (executes `codecept.conf.ts` → `multiple.responsive`, which reruns `@responsive` scenarios at desktop `1920x1080`, tablet `768x1024`, mobile `375x667`)
4. Add/adjust viewports in `codecept.conf.ts` → `multiple.responsive.browsers` rather than hardcoding `I.resizeWindow()` per test

```typescript
Scenario('TC-HAIJ-126-001: Navigation menu is reachable at any screen size', async ({ I }) => {
  page.goto();
  I.seeElement('[data-testid="nav-toggle"], nav'); // adapt to whichever the current viewport renders
}).tag('@responsive');
```

- Each viewport run is a full separate CodeceptJS process (see `output/<suite>_<hash>/`), so keep `@responsive` scenarios focused — this is not a substitute for the full regression suite at every size.

## New Page

When creating a new page, update:
1. `codecept.conf.ts` → `include: { xxxPage: './tests/e2e/pages/xxx.page.ts' }`
2. Run `npm run generate:def` to regenerate `steps.d.ts` (do not hand-edit it — `npm run check:def` fails CI if it drifts from what `generate:def` produces)

## Multi-language

App supports Japanese. Use exact displayed text in assertions (e.g. `'ログインできませんでした'`).
