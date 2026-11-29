import { getAuthCookieName, getSessionValidateUrl, listCookieNames, resolveBrowserContext } from './browserContext';
import { getRoleCredentials } from './roleCredentials';
import {
  clearRoleSessionCache,
  getRoleStorageStatePath,
  isSessionCacheEnabled,
  readRoleStorageState,
  removeRoleStorageState,
} from './sessionCache';
import {
  applyStorageState,
  clearSeededSession,
  isStorageStateUsable,
  persistStorageState,
  trackSeededLocalStorage,
} from './storageState';
import { AuthStrategy, AuthStrategyContext, resolveAuthStrategyType } from './types';

/** Dedupe the login of one role while it is in flight inside this worker. */
const inFlightByRole = new Map<string, Promise<void>>();

/**
 * Both plausible causes — wrong credentials and a wrong `auth.cookieName` — otherwise produce the
 * same sentence, and a wrong cookie name fails every single scenario in `Before()`. Name what was
 * expected and what was actually found (names only, never cookie values).
 */
async function describeFailedLogin(roleKey: string, ctx: AuthStrategyContext): Promise<string> {
  const validateUrl = getSessionValidateUrl();
  const found = await listCookieNames(ctx);

  return [
    `Role "${roleKey}" is not authenticated after login`,
    ` (strategy: ${resolveAuthStrategyType()}; expected cookie "${getAuthCookieName()}"`,
    validateUrl ? `; session check: ${validateUrl}` : '',
    `; cookies found: ${found.length > 0 ? found.join(', ') : 'none'}).`,
    ' Check the role credentials in .env and auth.cookieName / auth.apiLoginPath / auth.validatePath',
    ' in project.config.yaml. This is an environment or credential problem — report it to QC',
    ' instead of changing the test (see the fix-rerun-workflow skill).',
  ].join('');
}

async function loginRole(roleKey: string, ctx: AuthStrategyContext, strategy: AuthStrategy): Promise<void> {
  const context = await resolveBrowserContext(ctx);
  // Previous role in this context: cookies and its seeded localStorage must be gone before login.
  await clearSeededSession(context);
  await strategy.clear();
  const { username, password } = getRoleCredentials(roleKey);
  await strategy.login(username, password);
  await strategy.setSession();
  // REST login returns the response on 401 instead of throwing. Do not cache that state.
  if (!(await strategy.isAuthenticated())) {
    throw new Error(await describeFailedLogin(roleKey, ctx));
  }
  // Record keys this login left behind so the next switch can drop them, and re-seed them
  // on a later goto after the previous role's removal script.
  await trackSeededLocalStorage(context);
}

/** Apply a cached state to THIS caller's context. Returns false when the app rejects it. */
async function applyCachedSession(roleKey: string, ctx: AuthStrategyContext, strategy: AuthStrategy): Promise<boolean> {
  const cachedState = readRoleStorageState(roleKey);
  if (!cachedState || !isStorageStateUsable(cachedState)) return false;

  await applyStorageState(await resolveBrowserContext(ctx), cachedState);
  return strategy.isAuthenticated();
}

async function establishRoleSession(roleKey: string, ctx: AuthStrategyContext, strategy: AuthStrategy): Promise<void> {
  if (resolveAuthStrategyType() === 'none') {
    // Public-only project (auth.strategy: none) — nothing to log in to, but still reject a role
    // key that does not exist so a typo does not lie dormant until the strategy changes.
    getRoleCredentials(roleKey, { strict: false });
    return;
  }

  if (!isSessionCacheEnabled()) {
    await loginRole(roleKey, ctx, strategy);
    return;
  }

  if (await applyCachedSession(roleKey, ctx, strategy)) return;

  // Cache missing, expired or rejected by the app — drop it and log in once more.
  removeRoleStorageState(roleKey);
  await loginRole(roleKey, ctx, strategy);
  await persistStorageState(await resolveBrowserContext(ctx), getRoleStorageStatePath(roleKey));
}

/**
 * Login once per role, then reuse the saved Playwright storageState in later scenarios
 * (one file per role under auth.sessionCacheDir — no repeated UI login for the same role).
 */
export async function ensureRoleSession(
  roleKey: string,
  ctx: AuthStrategyContext,
  strategy: AuthStrategy
): Promise<void> {
  const existing = inFlightByRole.get(roleKey);
  if (existing) {
    // That task only wired up the context of the caller that started it, so awaiting it is not
    // enough: wait for the login to finish, then set up this caller's own context from the cache.
    await existing.catch(() => undefined);
    await establishRoleSession(roleKey, ctx, strategy);
    return;
  }

  const task = establishRoleSession(roleKey, ctx, strategy);
  inFlightByRole.set(roleKey, task);
  try {
    await task;
  } finally {
    inFlightByRole.delete(roleKey);
  }
}

export { clearRoleSessionCache, getRoleStorageStatePath };
