import { AccountPick } from './accounts';
import { getAuthCookieName, getSessionValidateUrl, listCookieNames, resolveBrowserContext } from './browserContext';
import { credentialsOf, getRoleAccount, getRoleCredentials, listConfiguredAuthRoles } from './roleCredentials';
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

/** Dedupe the login of one role+account while it is in flight inside this worker. */
const inFlightByAccount = new Map<string, Promise<void>>();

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

async function loginRole(
  roleKey: string,
  account: AccountPick,
  ctx: AuthStrategyContext,
  strategy: AuthStrategy
): Promise<void> {
  const context = await resolveBrowserContext(ctx);
  // Previous role in this context: cookies and its seeded localStorage must be gone before login.
  await clearSeededSession(context);
  await strategy.clear();
  const { username, password } = credentialsOf(roleKey, account);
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
async function applyCachedSession(
  roleKey: string,
  account: AccountPick,
  ctx: AuthStrategyContext,
  strategy: AuthStrategy
): Promise<boolean> {
  const cachedState = readRoleStorageState(roleKey, account);
  if (!cachedState || !isStorageStateUsable(cachedState)) return false;

  await applyStorageState(await resolveBrowserContext(ctx), cachedState);
  return strategy.isAuthenticated();
}

async function establishRoleSession(
  roleKey: string,
  account: AccountPick,
  ctx: AuthStrategyContext,
  strategy: AuthStrategy
): Promise<void> {
  if (!isSessionCacheEnabled()) {
    await loginRole(roleKey, account, ctx, strategy);
    return;
  }

  if (await applyCachedSession(roleKey, account, ctx, strategy)) return;

  // Cache missing, expired or rejected by the app — drop it and log in once more, as the SAME account.
  removeRoleStorageState(roleKey, account);
  await loginRole(roleKey, account, ctx, strategy);
  await persistStorageState(await resolveBrowserContext(ctx), getRoleStorageStatePath(roleKey, account));
}

/**
 * Login once per role, then reuse the saved Playwright storageState in later scenarios
 * (one file per role and account under auth.sessionCacheDir — no repeated UI login for the same role).
 * The account is resolved once here and used for the cache file, the login and the in-flight key.
 */
export async function ensureRoleSession(
  roleKey: string,
  ctx: AuthStrategyContext,
  strategy: AuthStrategy
): Promise<void> {
  if (resolveAuthStrategyType() === 'none') {
    // Public-only project (auth.strategy: none) — nothing to log in to, but still reject a role
    // key that does not exist so a typo does not lie dormant until the strategy changes.
    getRoleCredentials(roleKey, { strict: false });
    return;
  }

  const account = getRoleAccount(roleKey);
  // Key by role AND account: another role, or another account of this role, may log in at the same time.
  const inFlightKey = `${roleKey}@${account.usernameEnv}`;
  const existing = inFlightByAccount.get(inFlightKey);
  if (existing) {
    // That task only wired up the context of the caller that started it, so awaiting it is not
    // enough: wait for the login to finish, then set up this caller's own context from the cache.
    await existing.catch(() => undefined);
    await establishRoleSession(roleKey, account, ctx, strategy);
    return;
  }

  const task = establishRoleSession(roleKey, account, ctx, strategy);
  inFlightByAccount.set(inFlightKey, task);
  try {
    await task;
  } finally {
    inFlightByAccount.delete(inFlightKey);
  }
}

/**
 * Drop the cached state of THIS worker's account (one role, or every role when none is given).
 * Used from inside a test: `clearRoleSessionCache` removes every account of a role, which would
 * also log out the other workers' sessions of that role.
 */
export function clearCurrentAccountSessionCache(roleKey?: string): void {
  if (roleKey) {
    removeRoleStorageState(roleKey, getRoleAccount(roleKey));
    return;
  }
  for (const role of listConfiguredAuthRoles()) {
    try {
      removeRoleStorageState(role, getRoleAccount(role, undefined, { record: false }));
    } catch {
      // This worker has no account for that role (it never runs its tests) — nothing of ours to drop.
    }
  }
}

export { clearRoleSessionCache, getRoleStorageStatePath };
