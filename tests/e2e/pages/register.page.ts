import { BasePage } from './base.page';

class RegisterPage extends BasePage {
  private emailInput = '#js_email';
  private passwordInput = '#js_password_one';
  private privacyAgreeCheckbox = '#login_privacyagree';
  private submitButton = "//button[contains(normalize-space(.), '同意して会員登録する（無料）')]";

  constructor(I: CodeceptJS.I) {
    super(I, '/member/reg_login?org_method_name=register');
  }

  fillEmail(email: string) {
    this.fillInput(this.emailInput, email);
  }

  fillPassword(password: string) {
    this.fillInput(this.passwordInput, password);
  }

  checkPrivacyAgree() {
    this.I.waitForElement(this.privacyAgreeCheckbox, 10);
    this.I.executeScript((selector) => {
      const checkbox = document.querySelector(selector);
      if (!checkbox) {
        throw new Error(`Checkbox not found: ${selector}`);
      }
      (checkbox as HTMLInputElement).click();
    }, this.privacyAgreeCheckbox);
  }

  clickRegister() {
    this.I.click(this.submitButton);
  }
}

export default RegisterPage;
