/**
 * Regression cover for the api-cookie strategy, which is the template's default:
 * session cookies use the Playwright browser context (not `Playwright._getContext()`,
 * a page/frame scope with no cookie API), and cookie values that contain "="
 * (e.g. base64 JWT padding) are parsed without truncation.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import container from 'codeceptjs/lib/container';

import { testUsers } from '../data/test.data';
import { getSessionCacheWarnings } from '../helpers/auth/sessionCache';
import { ApiCookieAuthStrategy } from '../helpers/auth/strategies/api-cookie';
import { SsoAuthStrategy } from '../helpers/auth/strategies/sso';
import AuthHelper from '../helpers/auth.helper';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJxYyJ9.c2lnbmF0dXJlPT0=';

function fakePlaywright() {
  const added: Array<{ name: string; value: string }> = [];
  return {
    added,
    helper: {
      browserContext: {
        addCookies: async (cookies: Array<{ name: string; value: string }>) => {
          added.push(...cookies);
        },
        clearCookies: async () => undefined,
        cookies: async () => added,
      },
      // Must never be needed: browserContext is already there.
      amOnPage: async () => {
        throw new Error('amOnPage must not be called when a browser context already exists');
      },
      // The old implementation used this; a page has no cookie API.
      _getContext: async () => ({ noCookieApi: true }),
    },
  };
}

function fakeRest(setCookie: string[]) {
  return {
    sendPostRequest: async () => ({ headers: { 'set-cookie': setCookie } }),
  };
}

describe('SsoAuthStrategy', () => {
  it('reads cookies from the browser context, not the DOM scope', async () => {
    const pw = fakePlaywright();
    pw.added.push({ name: 'auth_token', value: 'abc' });
    const strategy = new SsoAuthStrategy({ helpers: { Playwright: pw.helper } } as never);

    assert.equal(await strategy.isAuthenticated(), true);
    await strategy.clear();
  });

  it('reports "not authenticated" instead of throwing when no browser is open', async () => {
    const strategy = new SsoAuthStrategy({ helpers: {} } as never);
    assert.equal(await strategy.isAuthenticated(), false);
    await strategy.clear();
  });
});

describe('ApiCookieAuthStrategy', () => {
  it('keeps a cookie value that contains "=" intact', async () => {
    const pw = fakePlaywright();
    const strategy = new ApiCookieAuthStrategy({
      helpers: { Playwright: pw.helper, REST: fakeRest([`auth_token=${JWT}; Path=/; HttpOnly`]) },
    } as never);

    await strategy.login('qc@example.com', 'qc-pass');
    await strategy.setSession();

    assert.equal(pw.added.length, 1);
    assert.equal(pw.added[0].name, 'auth_token');
    assert.equal(pw.added[0].value, JWT, 'base64 padding must not be truncated');
  });

  it('adds cookies through the browser context, not the DOM scope', async () => {
    const pw = fakePlaywright();
    const strategy = new ApiCookieAuthStrategy({
      helpers: { Playwright: pw.helper, REST: fakeRest(['auth_token=abc; Path=/']) },
    } as never);

    await strategy.login('qc@example.com', 'qc-pass');
    await strategy.setSession();

    assert.deepEqual(
      pw.added.map((cookie) => cookie.name),
      ['auth_token']
    );
    assert.equal(await strategy.isAuthenticated(), true);
  });

  it('handles several Set-Cookie values and skips malformed ones', async () => {
    const pw = fakePlaywright();
    const strategy = new ApiCookieAuthStrategy({
      helpers: {
        Playwright: pw.helper,
        REST: fakeRest(['auth_token=abc; Path=/', 'csrf=xyz; Path=/', 'garbage']),
      },
    } as never);

    await strategy.login('qc@example.com', 'qc-pass');
    await strategy.setSession();

    assert.deepEqual(
      pw.added.map((cookie) => `${cookie.name}=${cookie.value}`),
      ['auth_token=abc', 'csrf=xyz']
    );
  });
});

describe('AuthHelper transport', () => {
  it('resolves Playwright when it is used, not when it is constructed', async () => {
    // Same trap as the seed helper: capturing this.helpers in _init() or a field initializer
    // yields an empty container, and the ui-form strategy then fails on `Playwright.page`.
    const steps: string[] = [];
    const fakePlaywright = {
      page: {
        goto: async (url: string) => void steps.push(`goto ${new URL(url).pathname}`),
        fill: async (selector: string) => void steps.push(`fill ${selector}`),
        click: async (selector: string) => void steps.push(`click ${selector}`),
        waitForURL: async () => void steps.push('waitForURL'),
      },
    };

    const previousStrategy = process.env.AUTH_STRATEGY;
    const previousUrl = process.env.WEBSITE_URL;
    process.env.AUTH_STRATEGY = 'ui-form';
    process.env.WEBSITE_URL = 'http://127.0.0.1:1';

    // Constructed while the container still lacks Playwright, then the container is replaced —
    // exactly the real startup order (_init runs inside createHelpers, before the assignment).
    container.clear({});
    const helper = new AuthHelper({});
    container.clear({ Playwright: fakePlaywright });

    try {
      await helper.login('qc@example.com', 'qc-pass');
    } finally {
      if (previousStrategy === undefined) delete process.env.AUTH_STRATEGY;
      else process.env.AUTH_STRATEGY = previousStrategy;
      if (previousUrl === undefined) delete process.env.WEBSITE_URL;
      else process.env.WEBSITE_URL = previousUrl;
    }

    assert.ok(steps.includes('goto /login'), `expected a UI login, saw: ${JSON.stringify(steps)}`);
    assert.ok(steps.includes('waitForURL'), JSON.stringify(steps));
    container.clear({});
  });
});

describe('testUsers', () => {
  // Compile-time guard as well: `npm run typecheck` fails if testUsers.<role> loses its type
  // (the documented auth-setup usage is testUsers.qc.email / .password).
  it('exposes each auth.roles entry next to the extra fixtures', () => {
    const { email, password } = testUsers.qc;
    assert.equal(typeof email, 'string');
    assert.equal(typeof password, 'string');
    assert.equal(typeof testUsers.qcUsername, 'string');
  });
});

describe('getSessionCacheWarnings', () => {
  const KEYS = ['AUTH_STRATEGY', 'AUTH_VALIDATE_PATH', 'AUTH_SESSION_CACHE'] as const;
  const withEnv = (env: Partial<Record<(typeof KEYS)[number], string>>, fn: () => void) => {
    const saved = KEYS.map((key) => [key, process.env[key]] as const);
    for (const key of KEYS) delete process.env[key];
    Object.assign(process.env, env);
    try {
      fn();
    } finally {
      for (const [key, value] of saved) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  };

  it('warns when the session cache is on and validatePath is empty', () => {
    withEnv({ AUTH_STRATEGY: 'ui-form' }, () => assert.equal(getSessionCacheWarnings().length, 1));
  });

  it('is quiet once validatePath is set, the cache is off, or there is no login', () => {
    withEnv({ AUTH_STRATEGY: 'ui-form', AUTH_VALIDATE_PATH: '/api/me' }, () =>
      assert.deepEqual(getSessionCacheWarnings(), [])
    );
    withEnv({ AUTH_STRATEGY: 'ui-form', AUTH_SESSION_CACHE: 'false' }, () =>
      assert.deepEqual(getSessionCacheWarnings(), [])
    );
    withEnv({ AUTH_STRATEGY: 'none' }, () => assert.deepEqual(getSessionCacheWarnings(), []));
  });
});
