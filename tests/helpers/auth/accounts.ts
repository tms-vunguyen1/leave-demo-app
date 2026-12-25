import type { AccountRef, AuthRoleConfig } from '../../../config/loadProjectConfig';

/**
 * Pure account resolution (no I/O, no env reads except through the `env` argument).
 * Single source of truth for "which login does this worker use" — never pick with `%`:
 * a slot past the end of the list is an error, not a reason to share an account.
 */

export interface AccountSlice {
  /** 0-based job/slice number. */
  index: number;
  /** Number of slices (jobs) the account list is divided between. */
  total: number;
}

/**
 * role → the worker/child slots that run tests of that role, in the order they take accounts.
 * The parent preflight computes it from the real split and hands it to workers through
 * `ACCOUNT_SLOT_ASSIGNMENT`, so a role used by 1 of 4 workers needs 1 account, not 4.
 */
export type AccountAssignment = Record<string, number[]>;

export const ACCOUNT_ASSIGNMENT_ENV = 'ACCOUNT_SLOT_ASSIGNMENT';

export interface AccountPick extends AccountRef {
  roleKey: string;
}

export const ACCOUNT_REMEDY =
  'Add accounts under auth.roles in project.config.yaml (and their values in .env), run fewer workers, ' +
  'or set sharedAccount: true on the role if sharing one account is intended.';

/** Legacy single pair and `accounts: [...]` both become a list. Declaring both, or neither, is an error. */
export function normalizeRoleAccounts(roleKey: string, role: AuthRoleConfig): AccountRef[] {
  const hasPair = Boolean(role.usernameEnv || role.passwordEnv);
  const hasList = role.accounts !== undefined;

  if (hasPair && hasList) {
    throw new Error(
      `Role "${roleKey}" declares both usernameEnv/passwordEnv and accounts. Use accounts only (move the pair into the list).`
    );
  }
  if (hasList) {
    if (!Array.isArray(role.accounts) || role.accounts.length === 0) {
      throw new Error(`Role "${roleKey}" has an empty accounts list. ${ACCOUNT_REMEDY}`);
    }
    role.accounts.forEach((account, i) => assertAccountRef(roleKey, account, `accounts[${i}]`));
    return role.accounts.map(({ usernameEnv, passwordEnv }) => ({ usernameEnv, passwordEnv }));
  }
  assertAccountRef(roleKey, role, 'usernameEnv/passwordEnv');
  return [{ usernameEnv: role.usernameEnv as string, passwordEnv: role.passwordEnv as string }];
}

function assertAccountRef(roleKey: string, ref: Partial<AccountRef>, where: string): void {
  if (!ref?.usernameEnv || !ref?.passwordEnv) {
    throw new Error(`Role "${roleKey}" ${where} needs both usernameEnv and passwordEnv (env var names, not values).`);
  }
}

/** ACCOUNT_SLICE_INDEX / ACCOUNT_SLICE_TOTAL. Unset → one slice (index 0 of 1). */
export function readAccountSlice(env: NodeJS.ProcessEnv = process.env): AccountSlice {
  const rawTotal = env.ACCOUNT_SLICE_TOTAL?.trim();
  const rawIndex = env.ACCOUNT_SLICE_INDEX?.trim();
  const total = rawTotal ? parseNonNegativeInt('ACCOUNT_SLICE_TOTAL', rawTotal) : 1;
  if (total < 1) throw new Error('ACCOUNT_SLICE_TOTAL must be at least 1.');

  if (total > 1 && !rawIndex) {
    throw new Error(
      `ACCOUNT_SLICE_TOTAL=${total} but ACCOUNT_SLICE_INDEX is not set. Each job must say which slice it owns (0..${total - 1}).`
    );
  }
  const index = rawIndex ? parseNonNegativeInt('ACCOUNT_SLICE_INDEX', rawIndex) : 0;
  if (index >= total) {
    throw new Error(`ACCOUNT_SLICE_INDEX=${index} is outside 0..${total - 1} (ACCOUNT_SLICE_TOTAL=${total}).`);
  }
  return { index, total };
}

function parseNonNegativeInt(name: string, raw: string): number {
  if (!/^\d+$/.test(raw)) throw new Error(`${name} must be a non-negative integer, got "${raw}".`);
  return Number(raw);
}

/**
 * Contiguous split. When the count does not divide evenly the first `n % total` slices take one
 * extra account, so slices differ by at most one and never overlap. A slice can be empty when
 * there are fewer accounts than slices — the pre-check reports that, this function does not throw.
 */
export function sliceAccounts(accounts: AccountRef[], slice: AccountSlice): AccountRef[] {
  const base = Math.floor(accounts.length / slice.total);
  const extra = accounts.length % slice.total;
  const size = base + (slice.index < extra ? 1 : 0);
  const start = slice.index * base + Math.min(slice.index, extra);
  return accounts.slice(start, start + size);
}

export function readAccountAssignment(env: NodeJS.ProcessEnv = process.env): AccountAssignment {
  const raw = env[ACCOUNT_ASSIGNMENT_ENV];
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as AccountAssignment;
    if (parsed && typeof parsed === 'object' && Object.values(parsed).every((v) => Array.isArray(v))) return parsed;
  } catch {
    // fall through to the error below
  }
  throw new Error(`${ACCOUNT_ASSIGNMENT_ENV} is not valid JSON of the form {"<role>": [slot, ...]}.`);
}

/**
 * Position in the role's account list for a worker slot. Without an assignment (single run, or a
 * role the preflight did not see) the slot is the position. A role that has an assignment but not
 * this slot means a test used the role without its @role-<key> tag: stop instead of guessing.
 */
export function accountIndexForSlot(roleKey: string, slot: number, assignment: AccountAssignment = {}): number {
  const slots = assignment[roleKey];
  if (!slots) return slot;
  const position = slots.indexOf(slot);
  if (position === -1) {
    throw new Error(
      `Worker slot ${slot} was not given an account for role "${roleKey}" (it was only planned for slots ${slots.join(', ')}). ` +
        `Tag every test that logs in as this role with @role-${roleKey}.`
    );
  }
  return position;
}

/** Account for `slot` (0-based worker number inside the slice). Out of range throws — no wrap-around. */
export function pickAccount(roleKey: string, accounts: AccountRef[], slot: number): AccountPick {
  const account = accounts[slot];
  if (!account) {
    throw new Error(
      `Role "${roleKey}" has ${accounts.length} account(s) for this run but worker slot ${slot} needs ${slot + 1}. ${ACCOUNT_REMEDY}`
    );
  }
  return { roleKey, usernameEnv: account.usernameEnv, passwordEnv: account.passwordEnv };
}

/**
 * Resolve for the process that is actually running. A plain `single` process is either a real
 * single run or the PARENT of run-workers/run-multiple (which seeds run-scope data): neither is a
 * worker, so it takes the first account of the slice and ignores the worker assignment.
 */
export function resolveForRunner(
  roleKey: string,
  role: AuthRoleConfig,
  runner: { kind: 'single' | 'workers' | 'multiple-child'; slot: number },
  slice: AccountSlice,
  assignment: AccountAssignment,
  pinned?: string
): AccountPick {
  const isWorker = runner.kind !== 'single';
  return resolveRoleAccount(roleKey, role, runner.slot, slice, isWorker ? assignment : {}, pinned);
}

/**
 * A role whose workers all use the first declared account: `sharedAccount: true`, or the legacy
 * single usernameEnv/passwordEnv pair (existing configs keep running as before; the pre-check warns).
 */
export function sharesOneAccount(role: AuthRoleConfig): boolean {
  return Boolean(role.sharedAccount) || role.accounts === undefined;
}

/**
 * An account an `auth.accountRules` entry names (by its usernameEnv). It must be declared for the role
 * and, unless the role shares one account, belong to this job's slice: another job may be using a
 * neighbouring slice's accounts at the same time.
 */
export function pinAccount(
  roleKey: string,
  role: AuthRoleConfig,
  usernameEnv: string,
  slice: AccountSlice = { index: 0, total: 1 }
): AccountPick {
  const all = normalizeRoleAccounts(roleKey, role);
  const account = all.find((item) => item.usernameEnv === usernameEnv);
  if (!account) {
    throw new Error(
      `auth.accountRules names account "${usernameEnv}" for role "${roleKey}", which is not one of its accounts (${all.map((a) => a.usernameEnv).join(', ')}).`
    );
  }
  if (!sharesOneAccount(role) && !sliceAccounts(all, slice).some((item) => item.usernameEnv === usernameEnv)) {
    throw new Error(
      `auth.accountRules names account "${usernameEnv}" for role "${roleKey}", but it is not in this job's slice ` +
        `${slice.index + 1}/${slice.total}. Run this test in a job whose slice contains it, or pick another account.`
    );
  }
  return { roleKey, usernameEnv: account.usernameEnv, passwordEnv: account.passwordEnv };
}

/**
 * Resolve the login of a role for one worker: normalise → slice → pick.
 * Roles that share one account always use the first declared account, whatever the slot or slice.
 */
export function resolveRoleAccount(
  roleKey: string,
  role: AuthRoleConfig,
  slot: number,
  slice: AccountSlice = { index: 0, total: 1 },
  assignment: AccountAssignment = {},
  pinned?: string
): AccountPick {
  if (pinned) return pinAccount(roleKey, role, pinned, slice);
  const all = normalizeRoleAccounts(roleKey, role);
  if (sharesOneAccount(role)) return pickAccount(roleKey, all, 0);
  return pickAccount(roleKey, sliceAccounts(all, slice), accountIndexForSlot(roleKey, slot, assignment));
}

const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Shape of `auth.roles` only (env var NAMES, never values — the validate job has no secrets).
 * Errors: malformed declaration, invalid env var name, the same variable used by two accounts of one role.
 * Warnings: a variable shared between roles, extra accounts a sharedAccount role never uses.
 */
export function validateAuthRoles(roles: Record<string, AuthRoleConfig> = {}): {
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const usedBy = new Map<string, string>();

  for (const [roleKey, role] of Object.entries(roles)) {
    let accounts: AccountRef[];
    try {
      accounts = normalizeRoleAccounts(roleKey, role);
    } catch (error) {
      errors.push((error as Error).message);
      continue;
    }

    const seenInRole = new Set<string>();
    accounts.forEach((account, i) => {
      for (const name of [account.usernameEnv, account.passwordEnv]) {
        if (!ENV_NAME.test(name)) {
          errors.push(`Role "${roleKey}" account ${i + 1}: "${name}" is not a valid environment variable name.`);
          continue;
        }
        if (seenInRole.has(name)) {
          errors.push(`Role "${roleKey}": environment variable ${name} is used by more than one account of the role.`);
        }
        seenInRole.add(name);
        const other = usedBy.get(name);
        if (other && other !== roleKey) {
          warnings.push(`Environment variable ${name} is used by roles "${other}" and "${roleKey}".`);
        }
        usedBy.set(name, roleKey);
      }
    });

    if (role.sharedAccount && accounts.length > 1) {
      warnings.push(
        `Role "${roleKey}" is sharedAccount: only its first account is used, the other ${accounts.length - 1} are ignored.`
      );
    }
  }
  return { errors, warnings };
}
