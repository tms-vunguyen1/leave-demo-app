import assert from 'assert';

import QuickResumePage from '../../pages/quickResume.page';
import RegisterPage from '../../pages/register.page';

Feature('Quick Resume');

let page: QuickResumePage;

async function registerAndOpenQuickResume(I: CodeceptJS.I) {
  const registerPage = new RegisterPage(I);
  const email = `qa.${Date.now()}@tomosia.com`;
  const password = 'Le1234567';
  const submitButton = "//button[contains(normalize-space(.), '同意して会員登録する（無料）')]";

  registerPage.goto();
  registerPage.waitForLoad();
  registerPage.fillEmail(email);
  registerPage.fillPassword(password);
  registerPage.checkPrivacyAgree();

  if (await registerPage.hasElement(submitButton)) {
    registerPage.clickRegister();
  }

  try {
    await I.waitForText('登録が完了しました', 60);
  } catch {
    // Some environments redirect quickly and skip the finish message.
  }
  await I.wait(5);

  let currentUrl = await registerPage.getCurrentUrl();
  if (currentUrl.includes('/id/members/registerfinish/finish')) {
    await I.amOnPage('/members/resume/quick_resume/');
    await I.wait(5);
    currentUrl = await registerPage.getCurrentUrl();
  }

  assert.ok(currentUrl.includes('/members/resume/quick_resume'));
  page = new QuickResumePage(I);
  page.waitForLoad();
}

Before(async ({ I }) => {
  await registerAndOpenQuickResume(I);
});

Scenario('TC-001: Hiển thị visa field khi user có visa', async () => {
  page.selectVisaStatus('日本の就労ビザがある');

  page.seeVisaTypeField();
  page.seeVisaPeriodField();
}).tag('@quick-resume');

Scenario('TC-002: Ẩn visa field khi user không có visa', async () => {
  page.selectVisaStatus('日本の就労ビザがない');

  page.dontSeeVisaTypeField();
  page.dontSeeVisaPeriodField();
}).tag('@quick-resume');

Scenario('TC-003: Hiển thị visa detail khi user có Japanese nationality / Permanent residence', async () => {
  page.selectVisaStatus('日本国籍 / 永住権あり');

  page.seeVisaTypeField();
  page.dontSeeVisaPeriodField();
}).tag('@quick-resume');

Scenario('TC-004: Default visa type = empty', async () => {
  page.selectVisaStatus('日本の就労ビザがある');

  assert.strictEqual(await page.getVisaTypeValue(), '');
  assert.strictEqual(await page.getVisaTypeSelectedText(), '選択してください');
}).tag('@quick-resume');

Scenario('TC-005: Select visa type', async ({ I }) => {
  page.selectVisaStatus('日本の就労ビザがある');
  page.selectVisaType('高度専門職1号');

  await I.wait(5);
  page.seeAutoSaveNotice();
}).tag('@quick-resume');

Scenario('TC-006: Select visa type require', async () => {
  page.selectVisaStatus('日本の就労ビザがある');
  page.clickSaveStep2();

  assert.strictEqual(await page.getVisaTypeBackgroundColor(), 'rgb(255, 192, 203)');
}).tag('@quick-resume');

Scenario('TC-007: Validate visa period required', async () => {
  page.selectVisaStatus('日本の就労ビザがある');
  page.clickSaveStep2();

  assert.strictEqual(await page.getVisaPeriodBackgroundColor(), 'rgb(255, 192, 203)');
}).tag('@quick-resume');

Scenario('TC-008: Check visa type year', async () => {
  page.selectVisaStatus('日本の就労ビザがある');

  const yearOptions = (await page.getVisaPeriodYearOptions()).filter((value) => value);
  const currentYear = new Date().getFullYear();
  const expectedYears = Array.from({ length: 6 }, (_, index) => String(currentYear + index));

  assert.deepStrictEqual(yearOptions, expectedYears);
}).tag('@quick-resume');

Scenario(
  'TC-009: Khi chọn quốc tịch Nhật, visa status tự động bị khóa và set = Japanese nationality / Permanent residence',
  async () => {
    page.selectNationality('日本');

    assert.strictEqual(await page.isVisaStatusDisabled(), true);
    assert.strictEqual(await page.getVisaStatusValue(), '3');
    assert.strictEqual(await page.getVisaStatusSelectedText(), '日本国籍 / 永住権あり');
  }
).tag('@quick-resume');

Scenario('TC-010: Switch visa status từ has a visa sang no visa', async ({ I }) => {
  page.selectNationality('ベトナム');
  page.selectVisaStatus('日本の就労ビザがある');
  page.selectVisaType('高度専門職1号');
  page.selectVisaPeriod('2027', '1', '2');

  await I.wait(5);
  page.selectVisaStatus('日本の就労ビザがない');

  page.dontSeeVisaTypeField();
  page.dontSeeVisaPeriodField();

  await I.wait(5);
  page.seeAutoSaveNotice();
}).tag('@quick-resume');

Scenario('TC-011: Switch visa status từ no visa sang has a visa', async ({ I }) => {
  page.selectNationality('ベトナム');
  page.selectVisaStatus('日本の就労ビザがない');

  await I.wait(5);
  page.selectVisaStatus('日本の就労ビザがある');

  page.seeVisaTypeField();
  page.seeVisaPeriodField();

  await I.wait(5);
  page.seeAutoSaveNotice();
}).tag('@quick-resume');

Scenario('TC-012: Verify user create step 1 profile with Has a valid visa', async () => {
  page.fillFirstName('Le');
  page.fillLastName('Le');
  page.selectFemaleGender();
  page.selectBirthDate('1993', '1', '1');
  page.selectNationality('中国');
  page.selectVisaStatus('日本の就労ビザがある');
  page.selectVisaType('高度専門職1号');
  page.selectVisaPeriod('2027', '1', '2');
  page.selectCurrentLocation('アジア', 'ベトナム', 'Lai Chau');
  page.fillAddress('Viet Nam');
  page.selectEnglishLevel('ネイティヴレベル');
  page.selectJapaneseLevel('ネイティヴレベル');
  page.selectNewGraduateExperience();
  page.fillSchoolName('Le Test University');
  page.selectEducationLevel('大学(文系）');
  page.selectDesiredSalaryCurrency('日本・円');
  page.selectDesiredSalary('1500000');
  page.fillAppeal('Automation test appeal for quick resume.');
  page.selectDesiredStartDate('2027', '1');
  page.openJobSelector();
  page.selectProjectManagerJob();
  page.confirmSelectedJobs();

  page.seeSelectedJobInSummary('IT関連（オープン・WEB系） - プロジェクトマネージャー');

  page.clickSaveStep2();
  page.seeStep2Active();
}).tag('@quick-resume');
