import { AccountRef, AuthRoleConfig, loadProjectConfig } from '../../../config/loadProjectConfig';
import { findAccountRule } from '../../../config/serialBatch';

import { AccountPick, readAccountAssignment, readAccountSlice, resolveForRunner } from './accounts';
import { recordAccountUse } from './accountUse';
import { getCurrentTestTags, isInTest } from './currentTest';
import { detectSlot } from './slot';

export interface RoleCredentials {
  username: string;
  password: string;
}

export function listConfiguredAuthRoles(): string[] {
  const roles = loadProjectConfig().auth.roles ?? {};
  return Object.keys(roles);
}

export function getAuthRoleDefinition(roleKey: string): AuthRoleConfig {
  const roles = loadProjectConfig().auth.roles ?? {};
  const role = roles[roleKey];
  if (!role) {
    throw new Error(
      `Unknown auth role "${roleKey}". Add it under auth.roles in project.config.yaml (usernameEnv + passwordEnv, or accounts: [...]).`
    );
  }
  return role;
}

/**
 * The login (env var names) this process uses for a role: this worker's slot, this job's slice
 * and the preflight's role → slots plan. Browser session, seed client and cache file all start here,
 * so they cannot end up on different accounts. `record: false` resolves without reporting the
 * account in the running test's Allure result (for a lookup the test does not log in with).
 */
export function getRoleAccount(
  roleKey: string,
  role: AuthRoleConfig = getAuthRoleDefinition(roleKey),
  options: { record?: boolean } = {}
): AccountPick {
  // A test matched by auth.accountRules uses the account the rule names, wherever it runs.
  const pinned = findAccountRule(roleKey, getCurrentTestTags(), loadProjectConfig().auth.accountRules)?.account;
  const account = resolveForRunner(roleKey, role, detectSlot(), readAccountSlice(), readAccountAssignment(), pinned);
  if (options.record !== false && isInTest()) recordAccountUse(roleKey, account.usernameEnv);
  return account;
}

/** Env values of an already-resolved account. `strict` demands both to be set. */
export function credentialsOf(roleKey: string, account: AccountRef, strict = true): RoleCredentials {
  const username = process.env[account.usernameEnv] ?? '';
  const password = process.env[account.passwordEnv] ?? '';

  if (strict && (!username || !password)) {
    throw new Error(
      `Missing credentials for role "${roleKey}". Set ${account.usernameEnv} and ${account.passwordEnv} in .env (passwords never go in project.config.yaml).`
    );
  }
  return { username, password };
}

export function getRoleCredentials(roleKey: string, options?: { strict?: boolean }): RoleCredentials {
  const strict = options?.strict !== false;
  // An unknown role is a typo, not a lack of accounts: it throws even in lenient mode.
  const role = getAuthRoleDefinition(roleKey);
  // Lenient callers (e.g. the `none` strategy, which only validates the role key) must not fail on
  // account problems: whether a run has enough accounts is the pre-check's job, and the shape of
  // the declaration is validate:config's.
  let account: AccountPick;
  try {
    account = getRoleAccount(roleKey, role);
  } catch (error) {
    if (strict) throw error;
    return { username: '', password: '' };
  }
  return credentialsOf(roleKey, account, strict);
}

export interface TestUser {
  email: string;
  loginId: string;
  password: string;
}

/**
 * Build testUsers entries from project.config.yaml auth.roles (env-backed, no secrets in YAML).
 *
 * Each entry is a getter, resolved when a test reads `testUsers.<role>`, not when the module is
 * imported: importing stays safe in every process (parent, worker, no accounts yet), while a test
 * that reads a role the preflight did not plan for this worker (missing `@role-<key>` tag) gets
 * that error right there, instead of the placeholder login `xxx` failing mid-run as if it were a
 * credential or product bug. Missing env VALUES still fall back to `xxx` as before.
 */
export function buildTestUsersFromRoles(): Record<string, TestUser> {
  const users: Record<string, TestUser> = {};
  const roles = loadProjectConfig().auth.roles ?? {};

  for (const roleKey of Object.keys(roles)) {
    Object.defineProperty(users, roleKey, {
      enumerable: true,
      configurable: true,
      get(): TestUser {
        const { username, password } = credentialsOf(roleKey, getRoleAccount(roleKey, roles[roleKey]), false);
        const login = username || 'xxx';
        return { email: login, loginId: login, password: password || 'xxx' };
      },
    });
  }
  return users;
}
