import { Cookie } from 'playwright';

import { clearSessionCookies, hasValidSession, resolveBrowserContext } from '../browserContext';
import { AuthStrategy, AuthStrategyContext } from '../types';

function resolveSiteUrl(): URL | null {
  try {
    return new URL(process.env.WEBSITE_URL || 'http://localhost:3000');
  } catch {
    // malformed WEBSITE_URL — fall back to localhost
    return null;
  }
}

function defaultCookieDomain(): string {
  return resolveSiteUrl()?.hostname ?? 'localhost';
}

function siteIsPlainHttp(): boolean {
  return (resolveSiteUrl()?.protocol ?? 'http:') === 'http:';
}

/**
 * Parse one `Set-Cookie` header into a Playwright cookie, keeping the attributes the app sent.
 * Hardcoding them breaks any app that scopes its session cookie (`Path=/app`), relies on
 * `SameSite=None` for cross-site API calls, or sets a real lifetime the cache must honour.
 */
export function parseSetCookie(header: string, fallbackDomain: string): Cookie | null {
  const [pair, ...attributes] = header.split(';');
  const separator = pair.indexOf('=');
  if (separator <= 0) return null;

  const cookie: Cookie = {
    name: pair.slice(0, separator).trim(),
    value: pair.slice(separator + 1).trim(),
    domain: fallbackDomain,
    path: '/',
    expires: -1,
    httpOnly: false,
    secure: false,
    sameSite: 'Lax',
  };

  let maxAgeSeen = false;
  for (const attribute of attributes) {
    const index = attribute.indexOf('=');
    const key = (index === -1 ? attribute : attribute.slice(0, index)).trim().toLowerCase();
    const value = index === -1 ? '' : attribute.slice(index + 1).trim();

    switch (key) {
      case 'domain':
        if (value) cookie.domain = value;
        break;
      case 'path':
        if (value) cookie.path = value;
        break;
      case 'httponly':
        cookie.httpOnly = true;
        break;
      case 'secure':
        cookie.secure = true;
        break;
      case 'samesite': {
        const normalized = value.toLowerCase();
        cookie.sameSite = normalized === 'none' ? 'None' : normalized === 'strict' ? 'Strict' : 'Lax';
        break;
      }
      case 'max-age': {
        // Max-Age wins over Expires (RFC 6265 §5.3).
        const seconds = Number(value);
        if (Number.isFinite(seconds)) {
          cookie.expires = Math.floor(Date.now() / 1000) + seconds;
          maxAgeSeen = true;
        }
        break;
      }
      case 'expires': {
        if (maxAgeSeen) break;
        const timestamp = Date.parse(value);
        if (!Number.isNaN(timestamp)) cookie.expires = Math.floor(timestamp / 1000);
        break;
      }
      default:
        break;
    }
  }

  if (cookie.secure && siteIsPlainHttp()) {
    // The browser drops a Secure cookie on a plain-http origin, so the app would see no session
    // at all. Keeping the test runnable on an http environment beats mirroring the flag exactly.
    cookie.secure = false;
    // SameSite=None is only accepted together with Secure.
    if (cookie.sameSite === 'None') cookie.sameSite = 'Lax';
  }

  return cookie;
}

export class ApiCookieAuthStrategy implements AuthStrategy {
  private cookies: Cookie[] = [];

  constructor(private readonly ctx: AuthStrategyContext) {}

  async login(email: string, password: string): Promise<void> {
    // Instance lives for the worker. A failed login with no Set-Cookie must not keep the previous role.
    this.cookies = [];
    const REST = this.ctx.helpers.REST as {
      sendPostRequest: (path: string, body: object) => Promise<{ headers: Record<string, string | string[]> }>;
    };
    const loginPath = process.env.AUTH_API_LOGIN_PATH || '/api/auth/login';

    const response = await REST.sendPostRequest(loginPath, { email, password });
    const header = response.headers['set-cookie'];
    if (!header) return;

    const headers = Array.isArray(header) ? header : [header];
    const fallbackDomain = process.env.DOMAIN || defaultCookieDomain();

    this.cookies = headers
      .map((value) => parseSetCookie(value, fallbackDomain))
      .filter((cookie): cookie is Cookie => cookie !== null)
      // An explicit DOMAIN override wins over whatever the app sent.
      .map((cookie) => (process.env.DOMAIN ? { ...cookie, domain: process.env.DOMAIN as string } : cookie));
  }

  async setSession(): Promise<void> {
    if (this.cookies.length === 0) return;
    const context = await resolveBrowserContext(this.ctx);
    await context.addCookies(this.cookies);
  }

  async clear(): Promise<void> {
    this.cookies = [];
    await clearSessionCookies(this.ctx);
  }

  async isAuthenticated(): Promise<boolean> {
    return hasValidSession(this.ctx);
  }
}
