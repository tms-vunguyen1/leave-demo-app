import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

import { loadProjectConfig } from '../../../config/loadProjectConfig';

import { getRoleAccount } from './roleCredentials';
import { resolveAuthStrategyType, StorageState } from './types';

/** Role keys come from project.config.yaml → auth.roles and are used as file names. */
const ROLE_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const STATE_SUFFIX = '.json';
const ACCOUNT_SEPARATOR = '@';
/** Session cookies carry no expiry, so a cached state is also retired on age. 0 disables it. */
const DEFAULT_TTL_MINUTES = 60;

export function isSessionCacheEnabled(): boolean {
  if (process.env.AUTH_SESSION_CACHE === 'false') return false;
  return loadProjectConfig().auth.sessionCache !== false;
}

/**
 * Config advice for the role session cache. Reads the effective values (`.env` over
 * project.config.yaml), so call `applyConfigToEnv()` first.
 */
export function getSessionCacheWarnings(): string[] {
  if (resolveAuthStrategyType() === 'none' || !isSessionCacheEnabled()) return [];
  if (process.env.AUTH_VALIDATE_PATH?.trim()) return [];
  return [
    'auth.validatePath is empty while auth.sessionCache is on — a session the server has already ' +
      'dropped (deploy, restart, logout elsewhere) is reused from cache until its TTL, and every ' +
      'scenario of that role fails. Set it to an endpoint that answers 2xx only while logged in (e.g. /api/me).',
  ];
}

/**
 * How long a cached role session may be reused, in ms (0 = no age limit).
 * `AUTH_SESSION_CACHE_TTL_MINUTES` overrides `auth.sessionCacheTtlMinutes`.
 */
export function getSessionCacheTtlMs(): number {
  // An empty `AUTH_SESSION_CACHE_TTL_MINUTES=` in .env must mean "unset", not "0 / no age limit" —
  // a bare uncommented line would otherwise silently switch the staleness check off.
  const override = process.env.AUTH_SESSION_CACHE_TTL_MINUTES?.trim();
  const minutes = override ? Number(override) : loadProjectConfig().auth.sessionCacheTtlMinutes;
  if (minutes === undefined || !Number.isFinite(minutes) || minutes < 0) {
    return DEFAULT_TTL_MINUTES * 60_000;
  }
  return minutes * 60_000;
}

function getSessionCacheDir(): string {
  const { auth } = loadProjectConfig();
  const cacheDir = process.env.AUTH_SESSION_CACHE_DIR || auth.sessionCacheDir || path.join('output', 'auth-storage');
  return path.resolve(process.cwd(), cacheDir);
}

/**
 * One file per role AND account: `<role>@<usernameEnv>.json`. `@` appears in neither a role key
 * nor an env var name, so the pair is unambiguous, and the account is named by its variable —
 * reordering `accounts` in project.config.yaml never points a worker at another account's cookies.
 */
export function getRoleStorageStatePath(
  roleKey: string,
  account: { usernameEnv: string } = getRoleAccount(roleKey)
): string {
  assertRoleKey(roleKey);
  return path.join(getSessionCacheDir(), `${roleKey}${ACCOUNT_SEPARATOR}${account.usernameEnv}${STATE_SUFFIX}`);
}

function assertRoleKey(roleKey: string): void {
  if (!ROLE_KEY_PATTERN.test(roleKey)) {
    throw new Error(
      `Invalid auth role key "${roleKey}". Use letters, digits, dot, dash or underscore — ` +
        'role keys must match auth.roles in project.config.yaml.'
    );
  }
}

/** Cache files of a role: every account (`<role>@<env>.json`) plus the pre-multi-account `<role>.json`. */
export function isRoleStateFile(roleKey: string, fileName: string): boolean {
  return (
    fileName === `${roleKey}${STATE_SUFFIX}` ||
    (fileName.startsWith(`${roleKey}${ACCOUNT_SEPARATOR}`) && fileName.endsWith(STATE_SUFFIX))
  );
}

function removeFile(filePath: string): void {
  try {
    fs.unlinkSync(filePath);
  } catch {
    // Already deleted (e.g. by a parallel worker) — nothing to do.
  }
}

export function readRoleStorageState(roleKey: string, account?: { usernameEnv: string }): StorageState | null {
  const filePath = getRoleStorageStatePath(roleKey, account);
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as StorageState;
  } catch {
    // Unreadable or half-written file (parallel workers) — treat as cache miss.
    return null;
  }
}

export function removeRoleStorageState(roleKey: string, account?: { usernameEnv: string }): void {
  removeFile(getRoleStorageStatePath(roleKey, account));
}

/**
 * Delete cached state for every account of one role, or for every role when no key is given.
 * Only `<role>.json` files are removed: a state file may be deleted at any time (the next
 * ensureRoleSession just logs in again), while deleting a `.tmp` file would break a write that
 * another worker has in flight. Interrupted writes are cleaned up by `npm run auth:clear-cache`.
 */
export function clearRoleSessionCache(roleKey?: string): void {
  if (roleKey) assertRoleKey(roleKey);
  const cacheDir = getSessionCacheDir();
  if (!fs.existsSync(cacheDir)) return;
  for (const entry of fs.readdirSync(cacheDir)) {
    const matches = roleKey ? isRoleStateFile(roleKey, entry) : entry.endsWith(STATE_SUFFIX);
    if (matches) removeFile(path.join(cacheDir, entry));
  }
}

/**
 * Write through a temp file + rename so readers never see a half-written state.
 * `run-workers` runs workers as worker_threads (one shared process.pid), so the temp name must be
 * unique per call, not per process.
 */
export async function writeStateFile(filePath: string, write: (tempPath: string) => Promise<void>): Promise<void> {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${crypto.randomBytes(8).toString('hex')}.tmp`;
  await write(tempPath);

  try {
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    removeFile(tempPath);
    throw error;
  }
}
