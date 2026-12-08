import { BasePage } from './base.page';

class LoginPage extends BasePage {
  private emailInput = '#email';
  private passwordInput = '#password';
  private submitButton = 'button[type="submit"]';
  private errorMessage = '[data-testid="login-error"]';

  constructor(I: CodeceptJS.I) {
    super(I, '/login');
  }

  login(email: string, password: string) {
    this.I.waitForElement(this.emailInput, 5);
    this.I.fillField(this.emailInput, email);
    this.I.fillField(this.passwordInput, secret(password));
    this.I.click(this.submitButton);
  }

  seeErrorMessage(text: string) {
    this.I.see(text, this.errorMessage);
  }
}

export default LoginPage;
