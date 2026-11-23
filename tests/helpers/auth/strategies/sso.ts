import { AuthStrategy, AuthStrategyContext } from '../types';

/**
 * SSO / OAuth template — customize per project's Identity Provider.
 *
 * Required env (add to .env after Init Project with auth.strategy: sso):
 *   SSO_LOGIN_URL          — IdP login entry URL (or app SSO redirect URL)
 *   SSO_SUCCESS_URL_PATTERN — regex for post-login URL (default: current host, not /login)
 *
 * Optional env (IdP form-based login step):
 *   SSO_EMAIL_FIELD, SSO_PASSWORD_FIELD, SSO_SUBMIT_BUTTON
 *
 * Optional: SSO_USE_STORAGE_STATE=true + SSO_STORAGE_STATE_PATH=.auth/sso-state.json
 * for Playwright storageState reuse (implement in setSession after first manual login).
 */
export class SsoAuthStrategy implements AuthStrategy {
  constructor(private readonly ctx: AuthStrategyContext) {}

  async login(email: string, password: string): Promise<void> {
    const loginUrl = process.env.SSO_LOGIN_URL;
    if (!loginUrl) {
      throw new Error(
        'SSO_LOGIN_URL is not set. Add it to .env after Init Project (auth.strategy: sso), ' +
          'or implement a custom flow in tests/helpers/auth/strategies/sso.ts.'
      );
    }

    const Playwright = this.ctx.helpers.Playwright as {
      page: {
        goto: (url: string) => Promise<void>;
        fill: (selector: string, value: string) => Promise<void>;
        click: (selector: string) => Promise<void>;
        waitForURL: (pattern: RegExp | string, options?: { timeout?: number }) => Promise<void>;
      };
    };

    const emailField = process.env.SSO_EMAIL_FIELD || '#email';
    const passwordField = process.env.SSO_PASSWORD_FIELD || '#password';
    const submitButton = process.env.SSO_SUBMIT_BUTTON || 'button[type="submit"]';
    const successPattern = process.env.SSO_SUCCESS_URL_PATTERN || '^(?!.*/login).*$';

    await Playwright.page.goto(loginUrl);

    if (email && password) {
      try {
        await Playwright.page.fill(emailField, email);
        await Playwright.page.fill(passwordField, password);
        await Playwright.page.click(submitButton);
      } catch {
        // Some IdPs use redirect-only OAuth with no credential form — continue to waitForURL.
      }
    }

    await Playwright.page.waitForURL(new RegExp(successPattern), { timeout: 30000 });
  }

  async setSession(): Promise<void> {
    // Optional: load Playwright storageState from SSO_STORAGE_STATE_PATH for faster reruns.
    // Implement after first successful SSO login is captured manually.
  }

  async clear(): Promise<void> {
    const Playwright = this.ctx.helpers.Playwright as {
      _getContext: () => Promise<{ clearCookies: () => Promise<void> }>;
    };
    const context = await Playwright._getContext();
    await context.clearCookies();
  }

  async isAuthenticated(): Promise<boolean> {
    const cookieName = process.env.AUTH_COOKIE_NAME || 'auth_token';
    const Playwright = this.ctx.helpers.Playwright as {
      _getContext: () => Promise<{ cookies: () => Promise<Array<{ name: string }>> }>;
    };
    const context = await Playwright._getContext();
    const cookies = await context.cookies();
    return cookies.some((c) => c.name === cookieName);
  }
}
