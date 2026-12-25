import { loadProjectConfig } from '../../../config/loadProjectConfig';
import { seedFixtures } from '../../data/seed.fixtures';
import { credentialsOf, getRoleAccount } from '../auth/roleCredentials';
import { readRoleStorageState } from '../auth/sessionCache';
import { isStorageStateUsable } from '../auth/storageState';

import { getTestDataSeedConfig, isTestDataSeedEnabled, TEST_DATA_SEED_DISABLED_MESSAGE } from './config';
import { addPendingRecord, removePendingRecord } from './ledger';
import {
  buildCookieHeader,
  buildPathWithId,
  createInterpolationContext,
  getByJsonPath,
  interpolateValue,
} from './paths';
import {
  HttpMethod,
  SeedResult,
  SeedAccount,
  SeedScope,
  TestDataSeedConfig,
  TestDataSeedEntityConfig,
  TrackedSeedRecord,
} from './types';

export interface HttpRequestResult {
  status: number;
  body: unknown;
  headers: Headers;
}

export type SeedRequestExecutor = (
  method: HttpMethod,
  path: string,
  body?: unknown,
  headers?: Record<string, string>
) => Promise<HttpRequestResult>;

interface RoleAuthState {
  bearerToken: string;
  cookieHeader: string;
}

interface AuthContext {
  role: string;
  /** The login behind `auth`; empty when `apiAuth.mode` is "none". */
  account?: SeedAccount;
  auth: RoleAuthState;
}

/** Tokens and logins are per role AND account: two workers' accounts of one role must not share a token. */
function authKey(role: string, account: SeedAccount): string {
  return `${role}@${account.usernameEnv}`;
}

function toSeedAccount(account: SeedAccount): SeedAccount {
  return { usernameEnv: account.usernameEnv, passwordEnv: account.passwordEnv };
}

const EMPTY_AUTH: RoleAuthState = { bearerToken: '', cookieHeader: '' };
const DEFAULT_TIMEOUT_MS = 15_000;
/** Retrying these is safe; a timed-out POST/PATCH may already have created a record. */
const IDEMPOTENT_METHODS: HttpMethod[] = ['GET', 'PUT', 'DELETE'];

function resolveTimeoutMs(): number {
  const raw = Number(process.env.TEST_DATA_SEED_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TIMEOUT_MS;
}

/** Single decision for both the `Content-Type` header and the request body: they must agree. */
function sendsBody(method: HttpMethod, body: unknown): boolean {
  return body !== undefined && method !== 'GET';
}

export class TestDataSeedClient {
  /** One login per role+account per process — a seed/cleanup burst must not re-login per record. */
  private readonly authByRole = new Map<string, RoleAuthState>();
  private readonly loginInFlight = new Map<string, Promise<RoleAuthState>>();
  /** Browser-session cookies the API already rejected (401): never offered again, a real login follows. */
  private readonly rejectedSharedCookies = new Set<string>();
  private readonly tracked: TrackedSeedRecord[] = [];
  private readonly apiBase: string;
  private readonly executor?: SeedRequestExecutor;

  constructor(
    private readonly seedConfig: TestDataSeedConfig,
    options?: { executor?: SeedRequestExecutor; apiBaseUrl?: string }
  ) {
    this.apiBase = (options?.apiBaseUrl ?? process.env.API_URL ?? 'http://localhost:3001').replace(/\/$/, '');
    this.executor = options?.executor;
  }

  getTrackedRecords(): TrackedSeedRecord[] {
    return [...this.tracked];
  }

  /** Register an already-created record so a later cleanup pass deletes it. */
  track(record: TrackedSeedRecord): void {
    this.tracked.push({ ...record });
    // Only put it in the crash ledger if a later pass could actually delete it, otherwise
    // `npm run test:cleanup-orphans` would report the same undeletable record forever.
    if (this.seedConfig.entities[record.entityKey]?.delete) {
      addPendingRecord(record);
    }
  }

  /**
   * Register a record that was NOT created by `seedEntity` (typically created through the UI) so the
   * normal cleanup deletes it. It is deleted by the account this worker uses for `authRole`
   * (default: the entity's `authRole`, else `apiAuth.loginRole`); pass the role that owns the record
   * when the API only lets the owner delete it. Records of scope `suite`/`run` are shared by several
   * tests: treat them as read-only.
   */
  trackCreated(entityKey: string, id: string, options?: { scope?: SeedScope; authRole?: string }): TrackedSeedRecord {
    this.requireEnabled();
    const entity = this.requireEntity(entityKey);
    const auth = this.seedConfig.apiAuth;
    const authRole = options?.authRole ?? entity.authRole;
    const role = authRole ?? auth.loginRole;
    const account = auth.mode === 'none' || !role ? undefined : toSeedAccount(getRoleAccount(role));

    const record: TrackedSeedRecord = {
      entityKey,
      id: String(id),
      scope: options?.scope ?? 'scenario',
      authRole,
      account,
    };
    this.track(record);
    return record;
  }

  clearTracked(scope?: SeedScope): void {
    if (!scope) {
      this.tracked.length = 0;
      return;
    }
    for (let i = this.tracked.length - 1; i >= 0; i -= 1) {
      if (this.tracked[i].scope === scope) {
        this.tracked.splice(i, 1);
      }
    }
  }

  /**
   * The identity for one request, carried as a value rather than kept on the instance:
   * concurrent seeds for different roles must never read each other's token.
   */
  private async resolveAuthContext(roleKey?: string, recorded?: SeedAccount): Promise<AuthContext> {
    const auth = this.seedConfig.apiAuth;
    if (auth.mode === 'none') {
      return { role: '', auth: EMPTY_AUTH };
    }

    const role = roleKey ?? auth.loginRole;
    if (!role) {
      throw new Error('testDataSeed: apiAuth.loginRole is required unless apiAuth.mode is "none".');
    }
    // A record carries the account that created it; otherwise this process's own account for the role.
    const account = toSeedAccount(recorded ?? getRoleAccount(role));
    return { role, account, auth: await this.resolveRoleAuth(role, account) };
  }

  private async resolveRoleAuth(role: string, account: SeedAccount): Promise<RoleAuthState> {
    const key = authKey(role, account);
    const cached = this.authByRole.get(key);
    if (cached) {
      return cached;
    }

    const inFlight = this.loginInFlight.get(key);
    if (inFlight) {
      return inFlight;
    }

    const pending = this.login(role, account)
      .then((state) => {
        this.authByRole.set(key, state);
        return state;
      })
      .finally(() => {
        this.loginInFlight.delete(key);
      });

    this.loginInFlight.set(key, pending);
    return pending;
  }

  /**
   * login-cookie: the cookie of this worker's browser session for the same role and account
   * (`output/auth-storage/<role>@<ENV>.json`, written by ensureRoleSession), or '' when there is none.
   * Reusing it instead of a second login matters on apps that keep one session per account: a separate
   * seed login would end the browser's session (and the browser's next login would end the seed's).
   */
  private sharedBrowserCookie(role: string, account: SeedAccount): string {
    const state = readRoleStorageState(role, account);
    if (!state || !isStorageStateUsable(state)) return '';
    const host = new URL(this.apiBase).hostname;
    const now = Date.now() / 1000;
    const header = (state.cookies ?? [])
      .filter((c) => host.endsWith(String(c.domain ?? '').replace(/^\./, '')))
      .filter((c) => typeof c.expires !== 'number' || c.expires <= 0 || c.expires > now)
      .map((c) => `${c.name}=${c.value}`)
      .join('; ');
    return header && !this.rejectedSharedCookies.has(header) ? header : '';
  }

  private async login(role: string, account: SeedAccount): Promise<RoleAuthState> {
    const auth = this.seedConfig.apiAuth;
    if (auth.mode === 'login-cookie') {
      const shared = this.sharedBrowserCookie(role, account);
      if (shared) return { bearerToken: '', cookieHeader: shared };
    }
    const { username, password } = credentialsOf(role, account);
    const emailField = auth.loginBody?.emailField ?? 'email';
    const passwordField = auth.loginBody?.passwordField ?? 'password';
    const loginPath = process.env.AUTH_API_LOGIN_PATH || loadProjectConfig().auth.apiLoginPath;

    const loginBody = {
      [emailField]: username,
      [passwordField]: password,
    };

    // Login itself is unauthenticated — send it with empty auth state.
    const response = await this.request('POST', loginPath, loginBody, EMPTY_AUTH);

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`testDataSeed: login as role "${role}" failed (${response.status}) POST ${loginPath}.`);
    }

    if (auth.mode === 'login-token') {
      const tokenPath = auth.tokenJsonPath ?? 'token';
      const token = getByJsonPath(response.body, tokenPath);
      if (typeof token !== 'string' || !token) {
        throw new Error(
          `testDataSeed: could not read bearer token at "${tokenPath}" from login response (status ${response.status}).`
        );
      }
      return { bearerToken: token, cookieHeader: '' };
    }

    const cookieHeader = buildCookieHeader(response.headers);
    if (!cookieHeader) {
      throw new Error(`testDataSeed: login-cookie mode but no Set-Cookie header (status ${response.status}).`);
    }
    return { bearerToken: '', cookieHeader };
  }

  async seedEntity(
    entityKey: string,
    overrides: Record<string, unknown> = {},
    options?: { track?: boolean; scope?: SeedScope; authRole?: string }
  ): Promise<SeedResult> {
    this.requireEnabled();
    const entity = this.requireEntity(entityKey);
    const authRole = options?.authRole ?? entity.authRole;
    const authContext = await this.resolveAuthContext(authRole);

    const fixtureKey = entity.fixtureKey ?? entityKey;
    const template = seedFixtures[fixtureKey] ?? {};
    const payload = {
      ...((interpolateValue(template, createInterpolationContext()) as Record<string, unknown>) ?? {}),
      ...overrides,
    };

    const response = await this.requestWithAuthRetry(entity.create.method, entity.create.path, authContext, payload);
    if (response.status < 200 || response.status >= 300) {
      throw new Error(
        `testDataSeed: create "${entityKey}" failed (${response.status}) ${entity.create.method} ${entity.create.path}`
      );
    }

    const id = this.readCreatedId(entityKey, entity, response);

    if (options?.track !== false) {
      this.track({ entityKey, id, scope: options?.scope ?? 'scenario', authRole, account: authContext.account });
    }

    return { id, responseBody: response.body, account: authContext.account };
  }

  private readCreatedId(entityKey: string, entity: TestDataSeedEntityConfig, response: HttpRequestResult): string {
    if (entity.idJsonPath) {
      const value = getByJsonPath(response.body, entity.idJsonPath);
      if (value !== undefined && value !== null && String(value)) {
        return String(value);
      }
    }

    if (entity.idHeader) {
      const headerValue = response.headers.get(entity.idHeader);
      // e.g. Location: /api/products/42 → "42"
      const fromHeader = headerValue?.split('?')[0].split('/').filter(Boolean).pop();
      if (fromHeader) {
        return fromHeader;
      }
    }

    const where = [
      entity.idJsonPath ? `body path "${entity.idJsonPath}"` : null,
      entity.idHeader ? `header "${entity.idHeader}"` : null,
    ]
      .filter(Boolean)
      .join(' or ');
    throw new Error(
      `testDataSeed: create "${entityKey}" succeeded but no id found at ${where || '(no id source configured)'}.`
    );
  }

  async deleteEntity(entityKey: string, id: string, authRole?: string, account?: SeedAccount): Promise<void> {
    this.requireEnabled();
    const entity = this.requireEntity(entityKey);

    if (!entity.delete) {
      throw new Error(
        `testDataSeed: entity "${entityKey}" has no delete endpoint in project.config.yaml — cannot remove id="${id}".`
      );
    }

    const authContext = await this.resolveAuthContext(authRole ?? entity.authRole, account);

    const path = buildPathWithId(entity.delete.path, id);
    const response = await this.requestWithAuthRetry(entity.delete.method, path, authContext);

    // Already gone — cleanup is idempotent.
    if (response.status === 404) {
      return;
    }

    if (response.status < 200 || response.status >= 300) {
      throw new Error(
        `testDataSeed: delete "${entityKey}" id="${id}" failed (${response.status}) ${entity.delete.method} ${path}`
      );
    }
  }

  /**
   * Best-effort teardown: a failed delete is logged and the remaining records are still
   * attempted, so cleanup never turns a passed test into a failed one.
   */
  async cleanupTracked(scope?: SeedScope): Promise<void> {
    const records = scope ? this.tracked.filter((item) => item.scope === scope) : [...this.tracked];
    this.clearTracked(scope);

    const undeletable = new Set<string>();

    // Reverse order: children created last are removed before their parents.
    for (let i = records.length - 1; i >= 0; i -= 1) {
      const record = records[i];

      // One notice per entity, not one per record.
      if (!this.seedConfig.entities[record.entityKey]?.delete) {
        if (!undeletable.has(record.entityKey)) {
          undeletable.add(record.entityKey);
          // eslint-disable-next-line no-console
          console.warn(
            `[testDataSeed] "${record.entityKey}" has no delete endpoint — its records are left on the environment.`
          );
        }
        continue;
      }

      try {
        await this.deleteEntity(record.entityKey, record.id, record.authRole, record.account);
        removePendingRecord(record);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        // eslint-disable-next-line no-console
        console.warn(`[testDataSeed] cleanup warning: ${message}`);
      }
    }
  }

  private requireEnabled(): void {
    if (!isTestDataSeedEnabled(this.seedConfig)) {
      throw new Error(TEST_DATA_SEED_DISABLED_MESSAGE);
    }
  }

  private requireEntity(entityKey: string): TestDataSeedEntityConfig {
    const entity = this.seedConfig.entities[entityKey];
    if (!entity) {
      const known = Object.keys(this.seedConfig.entities).join(', ') || '(none)';
      throw new Error(
        `testDataSeed: unknown entity "${entityKey}". Declare it under testDataSeed.entities in project.config.yaml. Configured entities: ${known}`
      );
    }
    return entity;
  }

  /**
   * A cached token can expire mid-run. On the first 401/403, drop it, log in again and retry once.
   */
  private async requestWithAuthRetry(
    method: HttpMethod,
    path: string,
    context: AuthContext,
    body?: unknown
  ): Promise<HttpRequestResult> {
    const response = await this.request(method, path, body, context.auth);

    const canRetry = (response.status === 401 || response.status === 403) && context.account !== undefined;
    if (!canRetry) {
      return response;
    }

    // Only invalidate the token this request actually used — another role may have
    // refreshed the cache in the meantime.
    const key = authKey(context.role, context.account as SeedAccount);
    if (this.authByRole.get(key) === context.auth) {
      this.authByRole.delete(key);
    }
    if (context.auth.cookieHeader) this.rejectedSharedCookies.add(context.auth.cookieHeader);
    const refreshed = await this.resolveRoleAuth(context.role, context.account as SeedAccount);
    return this.request(method, path, body, refreshed);
  }

  private async request(
    method: HttpMethod,
    path: string,
    body: unknown,
    auth: RoleAuthState
  ): Promise<HttpRequestResult> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    // Only when a body is actually sent. A bodyless DELETE/GET that still declares
    // `Content-Type: application/json` is rejected by strict servers (Fastify answers
    // 400 FST_ERR_CTP_EMPTY_JSON_BODY), which would make every cleanup fail.
    if (sendsBody(method, body)) {
      headers['Content-Type'] = 'application/json';
    }

    if (auth.bearerToken) {
      headers.Authorization = `Bearer ${auth.bearerToken}`;
    }
    if (auth.cookieHeader) {
      headers.Cookie = auth.cookieHeader;
    }

    if (this.executor) {
      // Timeouts/retries are the REST helper's responsibility on this path.
      return this.executor(method, path, body, headers);
    }

    const url = path.startsWith('http') ? path : `${this.apiBase}${path.startsWith('/') ? '' : '/'}${path}`;

    try {
      return await this.fetchOnce(method, url, headers, body);
    } catch (error) {
      if (!IDEMPOTENT_METHODS.includes(method)) {
        throw this.describeNetworkError(error, method, url);
      }
      // One retry for a transient network error / timeout.
      try {
        return await this.fetchOnce(method, url, headers, body);
      } catch (retryError) {
        throw this.describeNetworkError(retryError, method, url);
      }
    }
  }

  private async fetchOnce(
    method: HttpMethod,
    url: string,
    headers: Record<string, string>,
    body?: unknown
  ): Promise<HttpRequestResult> {
    const controller = new AbortController();
    const timeoutMs = resolveTimeoutMs();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const init: RequestInit = { method, headers, signal: controller.signal };
      if (sendsBody(method, body)) {
        init.body = JSON.stringify(body);
      }

      const response = await fetch(url, init);
      let parsed: unknown = null;
      const text = await response.text();
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = text;
        }
      }

      return { status: response.status, body: parsed, headers: response.headers };
    } finally {
      clearTimeout(timer);
    }
  }

  private describeNetworkError(error: unknown, method: HttpMethod, url: string): Error {
    const aborted = (error as { name?: string })?.name === 'AbortError';
    const detail = aborted
      ? `timed out after ${resolveTimeoutMs()}ms (TEST_DATA_SEED_TIMEOUT_MS)`
      : `failed: ${error instanceof Error ? error.message : String(error)}`;
    return new Error(`testDataSeed: ${method} ${url} ${detail}`);
  }
}

export function createTestDataSeedClient(options?: { executor?: SeedRequestExecutor }): TestDataSeedClient {
  return new TestDataSeedClient(getTestDataSeedConfig(), options);
}
