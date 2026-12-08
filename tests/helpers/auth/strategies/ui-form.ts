import { clearSessionCookies, hasValidSession } from '../browserContext';
import { AuthStrategy, AuthStrategyContext } from '../types';

export class UiFormAuthStrategy implements AuthStrategy {
  constructor(private readonly ctx: AuthStrategyContext) {}

  async login(email: string, password: string): Promise<void> {
    const Playwright = this.ctx.helpers.Playwright as {
      page: {
        goto: (url: string) => Promise<void>;
        fill: (selector: string, value: string) => Promise<void>;
        click: (selector: string) => Promise<void>;
        waitForURL: (pattern: RegExp | string, options?: { timeout?: number }) => Promise<void>;
      };
    };

    const baseUrl = process.env.WEBSITE_URL || 'http://localhost:3000';
    const loginPath = process.env.AUTH_LOGIN_PATH || '/login';
    const emailField = process.env.AUTH_EMAIL_FIELD || '#email';
    const passwordField = process.env.AUTH_PASSWORD_FIELD || '[name="password"]';
    const submitButton = process.env.AUTH_SUBMIT_BUTTON || 'button[type="submit"]';

    await Playwright.page.goto(`${baseUrl.replace(/\/$/, '')}${loginPath}`);
    await Playwright.page.fill(emailField, email);
    await Playwright.page.fill(passwordField, password);
    await Playwright.page.click(submitButton);
    await Playwright.page
      .waitForURL(/^(?!.*login).*$/, { timeout: 15000 })
      // Still on the login page (e.g. wrong credentials): isAuthenticated() reports it.
      .catch(() => undefined);
  }

  async setSession(): Promise<void> {
    // UI login already sets browser session cookies.
  }

  async clear(): Promise<void> {
    await clearSessionCookies(this.ctx);
  }

  async isAuthenticated(): Promise<boolean> {
    return hasValidSession(this.ctx);
  }
}
