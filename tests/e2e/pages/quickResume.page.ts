import { BasePage } from './base.page';

class QuickResumePage extends BasePage {
  private nationalitySelect = '#js_nationality_country_id';
  private visaStatusSelect = '#apply-visa-status-select';
  private visaTypeField = '.js-visa-type';
  private visaTypeSelect = '#apply-visa-type-select';
  private visaPeriodField = '.js-visa-preiod';
  private visaPeriodYearSelect = '#apply-visa-period-year';
  private visaPeriodMonthSelect = '#apply-visa-period-month';
  private visaPeriodDaySelect = '#apply-visa-period-day';
  private firstNameInput = '#member_firstname';
  private lastNameInput = '#member_surname';
  private genderFemaleRadio = '#member_gender_2';
  private birthYearSelect = '#js_birth01';
  private birthMonthSelect = '#js_birth02';
  private birthDaySelect = '#js_birth03';
  private areaSelect = '#js_area_id';
  private countrySelect = '#js_country_id';
  private citySelect = '#js_city_id';
  private addressInput = '#member_address_ja';
  private englishLevelSelect = '#member_english_level';
  private japaneseLevelSelect = '#member_japanese_level';
  private newGraduateExperienceRadio = "//input[@name='member_resume[has_intern_experience]' and @value='1']";
  private schoolNameInput = '#js_school_name';
  private educationLevelSelect = '#js_education_level';
  private desiredSalaryCurrencySelect = '#member_resume_desired_salary_currency_id';
  private desiredSalarySelect = '#member_resume_desired_salary';
  private appealTextarea = '#member_resume_appeal';
  private desiredStartYearSelect = '[name="member_resume[desired_start_date(1i)]"]';
  private desiredStartMonthSelect = '[name="member_resume[desired_start_date(2i)]"]';
  private addJobButton = '#js_add_select_job';
  private jobModal = '#js_leanmodal_job';
  private openWebPmCheckbox = '#job301';
  private addSelectedJobsButton = "//input[@value='＋チェックした職種を追加']";
  private selectedJobsList = '#js_select_job ul';
  private step2ActiveItem = '.quick_resume--step-item.is-quick-resume-active[data-step="2"]';
  private saveStep2Button =
    "//input[@type='button' and @data-action='next' and @data-step='1' and @value='内容を保存してStep2へ進む']";
  private autoSaveNotice = '#auto-save-notice';

  constructor(I: CodeceptJS.I) {
    super(I, '/members/resume/quick_resume');
  }

  selectNationality(country: string) {
    this.I.waitForElement(this.nationalitySelect, 10);
    this.I.selectOption(this.nationalitySelect, country);
  }

  selectVisaStatus(status: string) {
    this.I.waitForElement(this.visaStatusSelect, 10);
    this.I.selectOption(this.visaStatusSelect, status);
  }

  selectVisaType(visaType: string) {
    this.I.waitForElement(this.visaTypeSelect, 10);
    this.I.selectOption(this.visaTypeSelect, visaType);
  }

  selectVisaPeriod(year: string, month: string, day: string) {
    this.I.waitForElement(this.visaPeriodYearSelect, 10);
    this.I.selectOption(this.visaPeriodYearSelect, year);
    this.I.selectOption(this.visaPeriodMonthSelect, month);
    this.I.selectOption(this.visaPeriodDaySelect, day);
  }

  async getVisaStatusValue() {
    return this.I.grabValueFrom(this.visaStatusSelect);
  }

  async getVisaStatusSelectedText() {
    return this.getSelectedOptionText(this.visaStatusSelect);
  }

  async getVisaTypeValue() {
    return this.I.grabValueFrom(this.visaTypeSelect);
  }

  async getVisaTypeSelectedText() {
    return this.getSelectedOptionText(this.visaTypeSelect);
  }

  async getVisaPeriodYearOptions() {
    return this.I.executeScript((selector) => {
      const element = document.querySelector(selector) as HTMLSelectElement | null;
      if (!element) {
        throw new Error(`Select not found: ${selector}`);
      }

      return Array.from(element.options).map((option) => option.value);
    }, this.visaPeriodYearSelect);
  }

  async isVisaStatusDisabled() {
    return (await this.I.grabAttributeFrom(this.visaStatusSelect, 'disabled')) !== null;
  }

  async getVisaTypeBackgroundColor() {
    return this.getBackgroundColor(this.visaTypeSelect);
  }

  async getVisaPeriodBackgroundColor() {
    return this.getBackgroundColor(this.visaPeriodYearSelect);
  }

  seeVisaTypeField() {
    this.I.seeElement(this.visaTypeField);
  }

  dontSeeVisaTypeField() {
    this.I.dontSeeElement(this.visaTypeField);
  }

  seeVisaPeriodField() {
    this.I.seeElement(this.visaPeriodField);
  }

  dontSeeVisaPeriodField() {
    this.I.dontSeeElement(this.visaPeriodField);
  }

  fillFirstName(firstName: string) {
    this.fillInput(this.firstNameInput, firstName);
  }

  fillLastName(lastName: string) {
    this.fillInput(this.lastNameInput, lastName);
  }

  selectFemaleGender() {
    this.I.waitForElement(this.genderFemaleRadio, 10);
    this.I.click(this.genderFemaleRadio);
  }

  selectBirthDate(year: string, month: string, day: string) {
    this.I.waitForElement(this.birthYearSelect, 10);
    this.I.selectOption(this.birthYearSelect, year);
    this.I.selectOption(this.birthMonthSelect, month);
    this.I.selectOption(this.birthDaySelect, day);
  }

  selectCurrentLocation(area: string, country: string, city: string) {
    this.I.waitForElement(this.areaSelect, 10);
    this.I.selectOption(this.areaSelect, area);
    this.I.wait(1);
    this.I.selectOption(this.countrySelect, country);
    this.I.wait(1);
    this.I.selectOption(this.citySelect, city);
  }

  fillAddress(address: string) {
    this.fillInput(this.addressInput, address);
  }

  selectEnglishLevel(level: string) {
    this.I.waitForElement(this.englishLevelSelect, 10);
    this.I.selectOption(this.englishLevelSelect, level);
  }

  selectJapaneseLevel(level: string) {
    this.I.waitForElement(this.japaneseLevelSelect, 10);
    this.I.selectOption(this.japaneseLevelSelect, level);
  }

  selectNewGraduateExperience() {
    this.I.waitForElement(this.newGraduateExperienceRadio, 10);
    this.I.click(this.newGraduateExperienceRadio);
  }

  fillSchoolName(schoolName: string) {
    this.fillInput(this.schoolNameInput, schoolName);
  }

  selectEducationLevel(level: string) {
    this.I.waitForElement(this.educationLevelSelect, 10);
    this.I.selectOption(this.educationLevelSelect, level);
  }

  selectDesiredSalaryCurrency(currency: string) {
    this.I.waitForElement(this.desiredSalaryCurrencySelect, 10);
    this.I.selectOption(this.desiredSalaryCurrencySelect, currency);
    this.I.wait(1);
  }

  selectDesiredSalary(salary: string) {
    this.I.waitForElement(this.desiredSalarySelect, 10);
    this.I.selectOption(this.desiredSalarySelect, salary);
  }

  fillAppeal(appeal: string) {
    this.fillInput(this.appealTextarea, appeal);
  }

  selectDesiredStartDate(year: string, month: string) {
    this.I.waitForElement(this.desiredStartYearSelect, 10);
    this.I.selectOption(this.desiredStartYearSelect, year);
    this.I.selectOption(this.desiredStartMonthSelect, month);
  }

  openJobSelector() {
    this.clickElement(this.addJobButton);
    this.I.waitForElement(this.jobModal, 10);
  }

  selectProjectManagerJob() {
    this.I.waitForElement(this.openWebPmCheckbox, 10);
    this.I.click(this.openWebPmCheckbox);
  }

  confirmSelectedJobs() {
    this.I.click(this.addSelectedJobsButton);
  }

  seeSelectedJobInSummary(text: string) {
    this.I.see(text, this.selectedJobsList);
  }

  seeStep2Active() {
    this.I.seeElement(this.step2ActiveItem);
  }

  clickSaveStep2() {
    this.I.click(this.saveStep2Button);
  }

  seeAutoSaveNotice() {
    this.I.see('✓ 自動保存されました', this.autoSaveNotice);
  }

  async getSelectedOptionText(selector: string) {
    return this.I.executeScript((fieldSelector) => {
      const element = document.querySelector(fieldSelector) as HTMLSelectElement | null;
      if (!element) {
        throw new Error(`Select not found: ${fieldSelector}`);
      }

      const selectedOption = element.options[element.selectedIndex];
      return selectedOption ? selectedOption.textContent?.trim() || '' : '';
    }, selector);
  }

  async getBackgroundColor(selector: string) {
    return this.I.executeScript((fieldSelector) => {
      const element = document.querySelector(fieldSelector);
      if (!element) {
        throw new Error(`Element not found: ${fieldSelector}`);
      }

      return window.getComputedStyle(element).backgroundColor;
    }, selector);
  }
}

export default QuickResumePage;
