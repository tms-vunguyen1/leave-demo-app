import { BrowserContext, Page } from 'playwright';

import { AuthStrategyContext } from './types';

type PlaywrightHelperLike = {
  /** Set by the CodeceptJS Playwright helper in `_before` for every test. */
  browserContext?: BrowserContext;
  page?: Page;
  amOnPage?: (url: string) => Promise<void>;
};

function readContext(Playwright: PlaywrightHelperLike): BrowserContext | undefined {
  if (Playwright.browserContext) return Playwright.browserContext;
  try {
    // `Playwright._getContext()` returns the Page (or frame/locator), never the BrowserContext —
    // cookie and storageState APIs live on `page.context()`.
    return Playwright.page?.context();
  } catch {
    return undefined;
  }
}

function readPlaywrightHelper(ctx: AuthStrategyContext): PlaywrightHelperLike | undefined {
  return ctx.helpers?.Playwright as PlaywrightHelperLike | undefined;
}

/**
 * Resolve the active Playwright BrowserContext for cookie / storageState operations.
 * Opens the login page first when no context exists yet (hook running before any navigation).
 */
export async function resolveBrowserContext(ctx: AuthStrategyContext): Promise<BrowserContext> {
  const Playwright = readPlaywrightHelper(ctx);
  if (!Playwright) {
    throw new Error(
      'Playwright helper is not enabled — auth session handling requires the Playwright helper in codecept.conf.ts.'
    );
  }

  const current = readContext(Playwright);
  if (current) return current;

  if (typeof Playwright.amOnPage === 'function') {
    await Playwright.amOnPage(process.env.AUTH_LOGIN_PATH || '/login');
  }

  const afterOpen = readContext(Playwright);
  if (afterOpen) return afterOpen;

  throw new Error(
    'Playwright browser context is not available — cannot read or write the authenticated session. ' +
      'Make sure the scenario runs with the Playwright helper started (not an API-only suite).'
  );
}

/** Cookie that marks an authenticated session (project.config.yaml → auth.cookieName). */
export function getAuthCookieName(): string {
  return process.env.AUTH_COOKIE_NAME || 'auth_token';
}

/**
 * Endpoint that answers 2xx only for a live session (project.config.yaml → auth.validatePath,
 * e.g. `/api/me`). Optional: without it a dead-but-present cookie cannot be told from a live one.
 */
export function getSessionValidateUrl(): string | undefined {
  const raw = process.env.AUTH_VALIDATE_PATH?.trim();
  if (!raw) return undefined;
  if (/^https?:\/\//i.test(raw)) return raw;

  const base = (process.env.WEBSITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  return `${base}${raw.startsWith('/') ? '' : '/'}${raw}`;
}

/** Cookie names present in the active context — for diagnostics only, never the values. */
export async function listCookieNames(ctx: AuthStrategyContext): Promise<string[]> {
  const Playwright = readPlaywrightHelper(ctx);
  if (!Playwright) return [];

  try {
    const context = await resolveBrowserContext(ctx);
    return (await context.cookies()).map((cookie) => cookie.name);
  } catch {
    return [];
  }
}

/** Shared `AuthStrategy.isAuthenticated()` implementation for cookie-based sessions. */
export async function hasAuthCookie(ctx: AuthStrategyContext): Promise<boolean> {
  const Playwright = readPlaywrightHelper(ctx);
  if (!Playwright) {
    return false;
  }

  const context = await resolveBrowserContext(ctx);
  const cookies = await context.cookies();
  const cookieName = getAuthCookieName();
  return cookies.some((cookie) => cookie.name === cookieName);
}

/**
 * Ask the app whether the session is live. `null` means "cannot tell": no endpoint configured,
 * or the request itself failed (an environment problem the scenario will surface anyway).
 * Redirects are not followed — an app that answers a logged-out request with a 302 to /login
 * must not read as authenticated.
 */
export async function probeSessionEndpoint(ctx: AuthStrategyContext): Promise<boolean | null> {
  const url = getSessionValidateUrl();
  if (!url) return null;

  const Playwright = readPlaywrightHelper(ctx);
  if (!Playwright) return null;

  try {
    const context = await resolveBrowserContext(ctx);
    const response = await context.request.get(url, {
      failOnStatusCode: false,
      maxRedirects: 0,
      timeout: 15000,
    });
    const status = response.status();
    return status >= 200 && status < 300;
  } catch {
    return null;
  }
}

/**
 * Session check used by every cookie-based strategy. The configured validate endpoint is
 * authoritative when there is one, because a cookie can outlive the session it points at
 * (server restart, revoked token, idle timeout). Otherwise falls back to cookie presence.
 */
export async function hasValidSession(ctx: AuthStrategyContext): Promise<boolean> {
  const probed = await probeSessionEndpoint(ctx);
  if (probed !== null) return probed;
  return hasAuthCookie(ctx);
}

/** Shared `AuthStrategy.clear()` implementation: drop every cookie of the active context. */
export async function clearSessionCookies(ctx: AuthStrategyContext): Promise<void> {
  const Playwright = readPlaywrightHelper(ctx);
  if (!Playwright) {
    return;
  }

  const context = await resolveBrowserContext(ctx);
  await context.clearCookies();
}
