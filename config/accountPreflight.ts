import fs from 'node:fs';
import { isMainThread } from 'node:worker_threads';

import {
  ACCOUNT_ASSIGNMENT_ENV,
  ACCOUNT_REMEDY,
  AccountAssignment,
  AccountSlice,
  normalizeRoleAccounts,
  readAccountSlice,
  sharesOneAccount,
  sliceAccounts,
} from '../tests/helpers/auth/accounts';
import { isSessionCacheEnabled } from '../tests/helpers/auth/sessionCache';
import { detectWorkerCount, optionValue, positionalsAfter } from '../tests/helpers/auth/slot';
import { resolveAuthStrategyType } from '../tests/helpers/auth/types';
import { ensureRunId } from '../tests/helpers/test-data-seed/testTag';
import { TestDataSeedConfig } from '../tests/helpers/test-data-seed/types';

import { buildDefaultScenarioGrep } from './e2eRunProfile';
import { AccountRuleConfig, AuthRoleConfig, loadProjectConfig, ProjectConfig } from './loadProjectConfig';
import { findAccountRule, isSerialTest, readBatch } from './serialBatch';
import { escapeRegExp } from './tagMatch';

/**
 * Stop a parallel run before any browser opens when a role does not have enough accounts.
 *
 * Pure core (`accountDemand`, `checkAccountDemand`) + two adapters that feed it the *real* split
 * CodeceptJS will use, instead of guessing: `run-workers` groups (hooked on `Workers.bootstrapAll`)
 * and `run-multiple` runs (called from `bootstrapAll`). Which roles a test uses is read from its
 * existing `@role-<roleKey>` tag; only tests that pass the run's grep count.
 */

export interface PreflightTest {
  fullTitle: string;
  tags: string[];
}

/** One worker/child: its 0-based slot and the tests CodeceptJS assigned to it. */
export interface SlotUnit {
  slot: number;
  tests: PreflightTest[];
  /** Grep this worker/child runs with; tests not matching are never executed. */
  grep?: RegExp | string;
  invert?: boolean;
}

export type PreflightMode = 'parallel' | 'plain';

export interface PreflightResult {
  errors: string[];
  warnings: string[];
}

const ROLE_TAG = /^@role-(.+)$/;

export function rolesOfTags(tags: string[]): string[] {
  return tags.map((tag) => ROLE_TAG.exec(tag)?.[1]).filter((role): role is string => Boolean(role));
}

/** Mirrors mocha: grep is tested against the full title; `invert` flips it. No grep → everything runs. */
export function isRunnable(test: PreflightTest, grep?: RegExp | string, invert = false): boolean {
  if (!grep) return true;
  const pattern = typeof grep === 'string' ? new RegExp(escapeRegExp(grep)) : grep;
  pattern.lastIndex = 0;
  return pattern.test(test.fullTitle) !== invert;
}

/**
 * role → the distinct slots that run a test of that role (sorted). A role needs one account per
 * such slot, not one per worker: a role used by a single suite needs 1 account whatever its slot.
 */
export function accountDemand(
  units: SlotUnit[],
  alwaysRoles: string[] = [],
  rules: AccountRuleConfig[] = []
): Map<string, number[]> {
  const slots = new Map<string, Set<number>>();
  const add = (role: string, slot: number) => slots.set(role, (slots.get(role) ?? new Set()).add(slot));

  for (const unit of units) {
    for (const test of unit.tests.filter((t) => isRunnable(t, unit.grep, unit.invert))) {
      // A test may also seed data as a role its tag does not name, so the seed roles are needed by every
      // slot that runs anything at all. A (test, role) pair that an account rule pins uses the named
      // account, not the worker's own, so it adds no slot demand.
      for (const role of new Set([...rolesOfTags(test.tags), ...alwaysRoles])) {
        if (!findAccountRule(role, test.tags, rules)) add(role, unit.slot);
      }
    }
  }
  return new Map([...slots].map(([role, set]) => [role, [...set].sort((a, b) => a - b)]));
}

/** role → the accounts (usernameEnv) that `auth.accountRules` pin for runnable tests of this run. */
export function accountPins(
  units: SlotUnit[],
  alwaysRoles: string[] = [],
  rules: AccountRuleConfig[] = []
): Map<string, string[]> {
  const pins = new Map<string, Set<string>>();
  for (const unit of units) {
    for (const test of unit.tests.filter((t) => isRunnable(t, unit.grep, unit.invert))) {
      for (const role of new Set([...rolesOfTags(test.tags), ...alwaysRoles])) {
        const rule = findAccountRule(role, test.tags, rules);
        if (rule) pins.set(role, (pins.get(role) ?? new Set()).add(rule.account));
      }
    }
  }
  return new Map([...pins].map(([role, set]) => [role, [...set].sort()]));
}

/**
 * Serial tests (exclusive role, account rule, serialTestCases) must never run at the same time as
 * another worker, nor twice at once. When more than one worker/child runs tests, any runnable serial
 * test is an error: it would run concurrently (and a pinned one on the same account in every child).
 * Returns the TC ids (or titles) in the way.
 */
export function serialTestsInParallel(units: SlotUnit[], config: ProjectConfig): string[] {
  const active = units.filter((unit) => unit.tests.some((t) => isRunnable(t, unit.grep, unit.invert)));
  if (active.length < 2) return [];
  const found = new Set<string>();
  for (const unit of active) {
    for (const test of unit.tests) {
      if (!isRunnable(test, unit.grep, unit.invert) || !isSerialTest(test.tags, config)) continue;
      found.add(test.tags.find((tag) => /^@TC-/.test(tag))?.slice(1) ?? test.fullTitle);
    }
  }
  return [...found].sort();
}

/** TC ids listed in `e2e.serialTestCases` that no runnable test of this run carries (typo, or no @TC tag). */
export function unmatchedSerialCases(units: SlotUnit[], config: ProjectConfig): string[] {
  const seen = new Set(
    units.flatMap((unit) =>
      unit.tests
        .filter((t) => isRunnable(t, unit.grep, unit.invert))
        .flatMap((t) => t.tags.map((tag) => tag.replace(/^@/, '')))
    )
  );
  return (config.e2e?.serialTestCases ?? []).filter((id) => !seen.has(id));
}

/** Roles the seed client logs in as: `apiAuth.loginRole` and every entity's `authRole`. */
export function seedRolesOf(seed: TestDataSeedConfig): string[] {
  if (!seed.enabled || seed.apiAuth.mode === 'none') return [];
  const roles = new Set<string>();
  if (seed.apiAuth.loginRole) roles.add(seed.apiAuth.loginRole);
  for (const entity of Object.values(seed.entities)) {
    if (entity.authRole) roles.add(entity.authRole);
  }
  return [...roles];
}

export function toAssignment(demand: Map<string, number[]>): AccountAssignment {
  return Object.fromEntries(demand);
}

export function checkAccountDemand(options: {
  demand: Map<string, number[]>;
  roles: Record<string, AuthRoleConfig>;
  slice?: AccountSlice;
  env?: NodeJS.ProcessEnv;
  /**
   * `parallel` (run-workers, run-multiple): the checks for roles declared with `accounts:` and pinned accounts
   * (enough accounts, values set, no equal logins) plus the sharing warnings. `plain` (one process, slot 0):
   * only that a role declared with `accounts:` has an account at slot 0 of this slice (nothing can collide
   * in one process). On both lanes a role with the legacy single pair is never checked for values nor for
   * equal logins: it ran that way before accounts existed.
   */
  mode?: PreflightMode;
  /** Accounts that `auth.accountRules` pin (see `accountPins`); checked next to the slot-based demand. */
  pins?: Map<string, string[]>;
}): PreflightResult {
  const {
    demand,
    roles,
    slice = { index: 0, total: 1 },
    env = process.env,
    mode = 'parallel',
    pins = new Map(),
  } = options;
  const plain = mode === 'plain';
  const result: PreflightResult = { errors: [], warnings: [] };
  const inUse: { roleKey: string; usernameEnv: string }[] = [];

  for (const [roleKey, slots] of demand) {
    const need = slots.length;
    const role = roles[roleKey];
    if (!role) {
      if (plain) continue;
      result.warnings.push(
        `Tests are tagged @role-${roleKey} but auth.roles in project.config.yaml has no "${roleKey}" role.`
      );
      continue;
    }

    let all;
    try {
      all = normalizeRoleAccounts(roleKey, role);
    } catch (error) {
      result.errors.push((error as Error).message);
      continue;
    }

    const sharing = sharesOneAccount(role);
    const usable = sharing ? all.slice(0, 1) : sliceAccounts(all, slice);

    if (sharing && need > 1 && !plain) {
      result.warnings.push(
        `Role "${roleKey}" is used by ${need} workers but all of them share one account` +
          (role.sharedAccount
            ? ' (sharedAccount: true).'
            : ' (single usernameEnv/passwordEnv pair); sessions and data of that account can collide.') +
          ' Declare accounts: [...] under the role to give each worker its own.'
      );
    }

    if (!sharing && usable.length < need) {
      const where =
        slice.total > 1 ? ` in slice ${slice.index + 1}/${slice.total} (${all.length} declared in total)` : '';
      result.errors.push(
        `Role "${roleKey}" has ${usable.length} account(s)${where} but this run needs ${need}. ${ACCOUNT_REMEDY}`
      );
      continue;
    }

    // A legacy usernameEnv/passwordEnv pair is never checked for values and never joins the duplicate-login
    // set, on any lane: that is how it behaved before accounts existed (it only gets the sharing warning).
    if (role.accounts === undefined) continue;
    const missing = usable
      .slice(0, sharing ? 1 : need)
      .flatMap((account) => [account.usernameEnv, account.passwordEnv])
      .filter((name) => !env[name]);
    if (missing.length > 0) {
      result.errors.push(`Role "${roleKey}": set ${[...new Set(missing)].join(', ')} in .env (or CI secrets).`);
    } else {
      for (const account of usable.slice(0, sharing ? 1 : need))
        inUse.push({ roleKey, usernameEnv: account.usernameEnv });
    }
  }

  for (const [roleKey, names] of pins) {
    const role = roles[roleKey];
    if (!role) continue; // an unknown role is reported (or ignored on the plain lane) by the demand loop
    let all;
    try {
      all = normalizeRoleAccounts(roleKey, role);
    } catch {
      continue; // the demand loop (or validate:config) already reports a broken declaration
    }
    const inSlice = sharesOneAccount(role) ? all : sliceAccounts(all, slice);
    for (const name of names) {
      const account = all.find((item) => item.usernameEnv === name);
      if (!account) {
        result.errors.push(
          `auth.accountRules pins account "${name}" for role "${roleKey}", which is not one of its accounts (${all.map((a) => a.usernameEnv).join(', ')}).`
        );
      } else if (!inSlice.some((item) => item.usernameEnv === name)) {
        result.errors.push(
          `auth.accountRules pins account "${name}" for role "${roleKey}", but it is not in this job's slice ${slice.index + 1}/${slice.total}. ` +
            'Run those tests in a job whose slice contains it, or pick another account.'
        );
      } else if (role.accounts !== undefined) {
        const missing = [account.usernameEnv, account.passwordEnv].filter((variable) => !env[variable]);
        if (missing.length > 0)
          result.errors.push(`Role "${roleKey}": set ${missing.join(', ')} in .env (or CI secrets).`);
        else if (!inUse.some((item) => item.roleKey === roleKey && item.usernameEnv === account.usernameEnv))
          inUse.push({ roleKey, usernameEnv: account.usernameEnv });
      }
    }
  }

  // Two accounts that resolve to the same login would kick each other's sessions out and trample
  // each other's data — the very thing separate accounts exist to avoid. Names only in the message.
  const firstWithLogin = new Map<string, { roleKey: string; usernameEnv: string }>();
  for (const account of plain ? [] : inUse) {
    const login = (env[account.usernameEnv] ?? '').trim().toLowerCase();
    const first = firstWithLogin.get(login);
    if (!first) {
      firstWithLogin.set(login, account);
      continue;
    }
    result.errors.push(
      `Accounts ${first.roleKey}/${first.usernameEnv} and ${account.roleKey}/${account.usernameEnv} have the same login. ` +
        'Give each account its own login in .env (or CI secrets), or mark the role sharedAccount if sharing is intended.'
    );
  }
  return result;
}

/**
 * Without `auth.validatePath` a cached session the server already dropped is reused until its TTL,
 * and more accounts or workers mean more chances of that (sessions kicked by another login).
 * Consequence: every scenario of that role fails until the session ages out — not wrong data — so
 * this warns instead of stopping (the app may simply have no such endpoint).
 */
export function validatePathWarning(options: {
  parallelWorkers: number;
  accountsInUse: number;
  validatePath?: string;
  sessionCacheOn: boolean;
  strategy: string;
}): string | undefined {
  const { parallelWorkers, accountsInUse, validatePath, sessionCacheOn, strategy } = options;
  if (strategy === 'none' || !sessionCacheOn || validatePath?.trim()) return undefined;
  if (parallelWorkers < 2 && accountsInUse < 2) return undefined;
  return (
    `auth.validatePath is empty with ${parallelWorkers} worker(s) and ${accountsInUse} worker slot(s) using accounts: ` +
    'a session the server already dropped (another login of the same account, a restart) is reused from the cache, ' +
    'and every scenario of that account fails until the cache ages out. ' +
    'Set it to an endpoint that answers 2xx only while logged in (e.g. /api/me).'
  );
}

export function assertAccountDemand(result: PreflightResult, log: (line: string) => void = console.warn): void {
  for (const warning of result.warnings) log(`[accounts] warning: ${warning}`);
  if (result.errors.length > 0) {
    throw new Error(`Account check failed - this run cannot start:\n- ${result.errors.join('\n- ')}`);
  }
}

/** Preflight for a set of slot units, reading roles and slice from the project and process. */
export function runAccountPreflight(units: SlotUnit[], mode: PreflightMode = 'parallel'): void {
  const config = loadProjectConfig();
  const roles = config.auth.roles ?? {};
  const rules = config.auth.accountRules ?? [];
  const seedRoles = seedRolesOf(config.testDataSeed);
  const demand = accountDemand(units, seedRoles, rules);
  const pins = accountPins(units, seedRoles, rules);
  const result = checkAccountDemand({ demand, roles, slice: readAccountSlice(), mode, pins });
  if (mode === 'parallel') {
    const inTheWay = serialTestsInParallel(units, config);
    if (inTheWay.length > 0) {
      result.errors.push(
        `These tests must not run in parallel (exclusive role, auth.accountRules or e2e.serialTestCases), but this run starts several workers that run tests at once: ${inTheWay.join(', ')}. ` +
          'Run the others with `npm run test:parallel` (E2E_BATCH=parallel leaves these out) and these with `npm run test:serial`.'
      );
    }
  }
  if (readBatch() === 'parallel') {
    const base = buildDefaultScenarioGrep(config);
    const leftOut = new Set(
      units
        .flatMap((unit) => unit.tests)
        .filter((test) => isSerialTest(test.tags, config) && base.test(test.fullTitle))
        .map((test) => test.fullTitle)
    ).size;
    if (leftOut > 0) {
      result.warnings.push(
        `${leftOut} serial test(s) are left out of this run (E2E_BATCH=parallel); \`npm run test:serial\` runs them.`
      );
    }
  }
  if (readBatch() === 'serial') {
    for (const id of unmatchedSerialCases(units, config)) {
      result.warnings.push(
        `e2e.serialTestCases lists ${id}, but no runnable test of this run carries the tag @${id} (typo, or testManagement.linkTagToCaseId is off).`
      );
    }
  }
  // A plain run says nothing new here: `validate:config` already warns about an empty validatePath.
  const validatePathNote =
    mode === 'plain'
      ? undefined
      : validatePathWarning({
          parallelWorkers: units.filter((unit) => unit.tests.some((t) => isRunnable(t, unit.grep, unit.invert))).length,
          accountsInUse: [...demand.values()].reduce((sum, slots) => sum + slots.length, 0),
          validatePath: process.env.AUTH_VALIDATE_PATH,
          sessionCacheOn: isSessionCacheEnabled(),
          strategy: resolveAuthStrategyType(),
        });
  if (validatePathNote) result.warnings.push(validatePathNote);
  assertAccountDemand(result);
  // Set before workers/children are created: worker threads and forks inherit process.env.
  ensureRunId(); // one TEST_RUN_ID for the whole run, so every worker's {{testTag}} shares it
  process.env[ACCOUNT_ASSIGNMENT_ENV] = JSON.stringify(toAssignment(demand));
}

// ---------------------------------------------------------------------------------------------
// Adapters (touch CodeceptJS internals; verified by live runs (scripts/stub-app/checkpoint-b/run-checkpoint-b.sh), not by unit tests)
// ---------------------------------------------------------------------------------------------

interface MochaLike {
  options: { grep?: RegExp | string; invert?: boolean };
  suite: { eachTest(fn: (test: { uid: string; fullTitle(): string; tags?: string[] }) => void): void };
}

/** Hook `run-workers`: check the real worker groups right before `bootstrapAll` seeds anything. */
export function installWorkersPreflight(): void {
  if (!isMainThread) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Workers = require('codeceptjs/lib/workers');
  if (Workers.prototype.__accountPreflight) return;
  const original = Workers.prototype.bootstrapAll;

  Workers.prototype.bootstrapAll = async function patchedBootstrapAll(this: {
    testGroups: string[][];
    workers: unknown[];
  }) {
    detectWorkerCount(process.argv); // run-workers combined with profiles throws the nested-run error
    if (this.workers.length !== this.testGroups.length) {
      throw new Error(
        'Nested parallel runs are not supported: run-workers was given profiles. ' +
          'Use run-workers or run-multiple, not both — the number of accounts needed cannot be known.'
      );
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mocha = require('codeceptjs').container.mocha() as MochaLike;
    const byUid = new Map<string, PreflightTest>();
    mocha.suite.eachTest((test) => byUid.set(test.uid, { fullTitle: test.fullTitle(), tags: test.tags ?? [] }));

    const units: SlotUnit[] = this.testGroups.map((uids, group) => ({
      slot: group, // run-workers: workerIndex = group + 1, slot = workerIndex - 1
      tests: uids.map((uid) => byUid.get(uid)).filter((test): test is PreflightTest => Boolean(test)),
      grep: mocha.options.grep,
      invert: mocha.options.invert,
    }));
    runAccountPreflight(units);
    return original.call(this);
  };
  Workers.prototype.__accountPreflight = true;
}

/**
 * Hook `run-multiple`: each child is one slot (runId - 1) running its profile's grep over all tests.
 * Called from `bootstrapAll`, which runs once in the parent; a no-op for every other command.
 */
export function runMultiplePreflight(argv: string[] = process.argv): void {
  const start = argv.indexOf('run-multiple');
  if (start === -1) return;

  /* eslint-disable @typescript-eslint/no-require-imports */
  const { codecept: Codecept, container } = require('codeceptjs');
  const mainConfig = require('codeceptjs/lib/config');
  const { getTestRoot } = require('codeceptjs/lib/command/utils');
  const { createRuns } = require('codeceptjs/lib/command/run-multiple/collection');
  /* eslint-enable @typescript-eslint/no-require-imports */

  const configFile: string | undefined = optionValue(argv, '--config') ?? optionValue(argv, '-c');
  const config = mainConfig.load(configFile || '.');
  const selected: string[] = argv.includes('--all') ? ['all'] : (positionalsAfter(argv, 'run-multiple') ?? []);
  const runs: { getConfig(): { grep?: RegExp | string } }[] = createRuns(selected, config);

  const codecept = new Codecept(config, {});
  codecept.init(getTestRoot(configFile));
  codecept.loadTests();
  const mocha = container.mocha() as MochaLike & { files: string[]; loadFiles(): void };
  mocha.files = codecept.testFiles;
  mocha.loadFiles();
  const tests: PreflightTest[] = [];
  mocha.suite.eachTest((test) => tests.push({ fullTitle: test.fullTitle(), tags: test.tags ?? [] }));

  // run-multiple forks `run … --grep <profile grep>` after the shared options, so the profile wins.
  const cliGrep = optionValue(argv, '--grep') ?? optionValue(argv, '-g');
  const invert = argv.includes('--invert') || argv.includes('-i');
  runAccountPreflight(
    runs.map((run, index) => ({
      slot: index, // run-multiple: runId = index + 1, slot = runId - 1
      tests,
      grep: run.getConfig().grep ?? cliGrep ?? config.grep,
      invert,
    }))
  );
}

/** `codeceptjs run …` in the main thread, not a `run-multiple` child (`--child`) and not `run-workers`. */
export function isPlainRun(argv: string[] = process.argv): boolean {
  return argv.includes('run') && !argv.includes('--child') && isMainThread;
}

/**
 * Hook a plain `codeceptjs run` (e.g. `npm run test:ci`): it is slot 0 of its slice, but until now
 * nothing checked that the slice has an account, that logins differ or that env values are set, so a
 * slice with no account failed at the first login with the browser already open. `all.before` fires
 * after the test files are listed and before any browser starts. The tests are read with a separate
 * Mocha that unloads its files again, so the real run still loads them itself; `.feature` files are parsed
 * with CodeceptJS's own Gherkin parser.
 */
export function installPlainRunPreflight(argv: string[] = process.argv): void {
  if (!isPlainRun(argv)) return;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { event, container } = require('codeceptjs');
  const Mocha = require('mocha');
  const gherkinParser = require('codeceptjs/lib/mocha/gherkin');
  /* eslint-enable @typescript-eslint/no-require-imports */

  event.dispatcher.once(event.all.before, (codecept: { testFiles: string[] }) => {
    // Plain Mocha with CodeceptJS's UI, NOT MochaFactory.create(): the factory keeps the mocha it made in a
    // module-level variable that the real run's loadFiles reads, so a second one would make the real run
    // believe its files are already loaded and find no tests.
    const reader = new Mocha();
    reader.ui(require.resolve('codeceptjs/lib/mocha/ui'));
    const isFeature = (file: string) => /\.feature$/.test(file);
    reader.files = codecept.testFiles.filter((file) => !isFeature(file));
    // Gherkin features are parsed the way the real factory does it (it cannot be used, see above).
    for (const file of codecept.testFiles.filter(isFeature)) {
      reader.suite.addSuite(gherkinParser(fs.readFileSync(file, 'utf8'), file));
    }
    reader.loadFiles();
    const tests: PreflightTest[] = [];
    reader.suite.eachTest((test: { fullTitle(): string; tags?: string[] }) =>
      tests.push({ fullTitle: test.fullTitle(), tags: test.tags ?? [] })
    );
    reader.unloadFiles();

    const mocha = container.mocha() as MochaLike & { files: string[] };
    try {
      runAccountPreflight([{ slot: 0, tests, grep: mocha.options.grep, invert: mocha.options.invert }], 'plain');
    } catch (error) {
      // event.emit() swallows whatever a handler throws and the run would carry on, so stop it here:
      // say why, run no test (mocha.files is read right after this event) and fail the process.
      // The `teardown` hook still runs and removes whatever `bootstrap` already seeded.
      console.error(`\nError: ${(error as Error).message}\n`);
      mocha.files = [];
      process.exitCode = 1;
    }
  });
}
