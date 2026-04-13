import assert from 'assert';

import RegisterPage from '../../pages/register.page';

Feature('Register');

let page: RegisterPage;

Before(({ I }) => {
  page = new RegisterPage(I);
});

Scenario('TC-001: User can register and is redirected to Quick Resume', async ({ I }) => {
  const email = `qa.${Date.now()}@tomosia.com`;
  const password = 'Le1234567';

  page.goto();
  page.waitForLoad();
  page.fillEmail(email);
  page.fillPassword(password);
  page.checkPrivacyAgree();
  const submitButton = "//button[contains(normalize-space(.), '同意して会員登録する（無料）')]";
  if (await page.hasElement(submitButton)) {
    page.clickRegister();
  }

  I.wait(5);
  let currentUrl = await page.getCurrentUrl();
  if (currentUrl.includes('/id/members/registerfinish/finish')) {
    const nextHref = await I.executeScript(() => {
      const link = Array.from(document.querySelectorAll('a')).find((element) =>
        (element.textContent || '').includes('ここをクリックしてください')
      );
      return link?.getAttribute('href') || '';
    });
    assert.ok(nextHref);
    await I.amOnPage(nextHref);
    I.wait(5);
    currentUrl = await page.getCurrentUrl();
  }

  assert.ok(currentUrl.includes('/members/resume/quick_resume/'));
  I.see('Step 1');
  I.see('プロフィールの登録');
}).tag('@register');
