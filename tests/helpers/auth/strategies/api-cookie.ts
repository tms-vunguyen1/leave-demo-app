import { Cookie } from 'playwright';

import { AuthStrategy, AuthStrategyContext } from '../types';

export class ApiCookieAuthStrategy implements AuthStrategy {
  private cookies: Cookie[] = [];

  constructor(private readonly ctx: AuthStrategyContext) {}

  async login(email: string, password: string): Promise<void> {
    const REST = this.ctx.helpers.REST as {
      sendPostRequest: (path: string, body: object) => Promise<{ headers: Record<string, string | string[]> }>;
    };
    const loginPath = process.env.AUTH_API_LOGIN_PATH || '/api/auth/login';

    const response = await REST.sendPostRequest(loginPath, { email, password });
    const cookies = response.headers['set-cookie'];

    if (cookies) {
      const cookieList = Array.isArray(cookies) ? cookies : [cookies];
      this.cookies = cookieList.map((cookie: string) => {
        const [name, value] = cookie.split(';')[0].split('=');
        return {
          name,
          value,
          domain: process.env.DOMAIN || 'localhost',
          path: '/',
          expires: -1,
          httpOnly: false,
          secure: false,
          sameSite: 'Lax' as const,
        };
      });
    }
  }

  async setSession(): Promise<void> {
    const Playwright = this.ctx.helpers.Playwright as {
      _getContext: () => Promise<{ addCookies: (cookies: Cookie[]) => Promise<void> }>;
    };
    const context = await Playwright._getContext();

    for (const cookie of this.cookies) {
      await context.addCookies([cookie]);
    }
  }

  async clear(): Promise<void> {
    const Playwright = this.ctx.helpers.Playwright as {
      _getContext: () => Promise<{ clearCookies: () => Promise<void> }>;
    };
    const context = await Playwright._getContext();
    await context.clearCookies();
    this.cookies = [];
  }

  async isAuthenticated(): Promise<boolean> {
    const Playwright = this.ctx.helpers.Playwright as {
      _getContext: () => Promise<{ cookies: () => Promise<Cookie[]> }>;
    };
    const cookieName = process.env.AUTH_COOKIE_NAME || 'auth_token';
    const context = await Playwright._getContext();
    const cookies = await context.cookies();
    return cookies.some((cookie: Cookie) => cookie.name === cookieName);
  }
}
