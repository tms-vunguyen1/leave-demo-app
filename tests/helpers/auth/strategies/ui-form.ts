import { Cookie } from 'playwright';

import { AuthStrategy, AuthStrategyContext } from '../types';

type PlaywrightHelper = {
  browserContext?: {
    clearCookies: () => Promise<void>;
    cookies: () => Promise<Cookie[]>;
  };
  amOnPage: (url: string) => Promise<void>;
};

function getPlaywright(ctx: AuthStrategyContext): PlaywrightHelper | undefined {
  return ctx.helpers?.Playwright as PlaywrightHelper | undefined;
}

async function ensureBrowserContext(ctx: AuthStrategyContext): Promise<PlaywrightHelper['browserContext']> {
  const Playwright = getPlaywright(ctx);
  if (!Playwright) return undefined;
  if (!Playwright.browserContext) {
    const loginPath = process.env.AUTH_LOGIN_PATH || '/login';
    await Playwright.amOnPage(loginPath);
  }
  return Playwright.browserContext;
}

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
    await Playwright.page.waitForURL(/^(?!.*login).*$/, { timeout: 15000 });
  }

  async setSession(): Promise<void> {
    // UI login already sets browser session cookies.
  }

  async clear(): Promise<void> {
    const Playwright = getPlaywright(this.ctx);
    if (!Playwright?.browserContext) return;
    await Playwright.browserContext.clearCookies();
  }

  async isAuthenticated(): Promise<boolean> {
    const context = await ensureBrowserContext(this.ctx);
    if (!context) return false;
    const cookieName = process.env.AUTH_COOKIE_NAME || 'auth_token';
    const cookies = await context.cookies();
    return cookies.some((cookie: Cookie) => cookie.name === cookieName);
  }
}
