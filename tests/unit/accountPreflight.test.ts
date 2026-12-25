import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, mock } from 'node:test';

import {
  accountDemand,
  assertAccountDemand,
  checkAccountDemand,
  isPlainRun,
  isRunnable,
  runAccountPreflight,
  rolesOfTags,
  seedRolesOf,
  SlotUnit,
  toAssignment,
  validatePathWarning,
} from '../../config/accountPreflight';

const acc = (n: number) => ({ usernameEnv: `U${n}`, passwordEnv: `P${n}` });
const list = (n: number) => Array.from({ length: n }, (_, i) => acc(i + 1));
const test = (fullTitle: string, ...tags: string[]) => ({ fullTitle, tags });
const envFor = (n: number): NodeJS.ProcessEnv =>
  Object.fromEntries(
    list(n).flatMap((a) => [
      [a.usernameEnv, `login-${a.usernameEnv}`], // distinct per account: equal logins are an error
      [a.passwordEnv, 'x'],
    ])
  );

describe('rolesOfTags / isRunnable', () => {
  it('reads @role-<key> tags only', () => {
    assert.deepEqual(rolesOfTags(['@smoke', '@role-qc', '@role-admin-2']), ['qc', 'admin-2']);
  });
  it('applies grep to the full title and invert flips it', () => {
    const t = test('f: TC-1 x @manual', '@manual');
    assert.equal(isRunnable(t), true);
    assert.equal(isRunnable(t, /^(?!.*@manual)/), false);
    assert.equal(isRunnable(t, '@manual'), true);
    assert.equal(isRunnable(t, '@manual', true), false);
  });
});

describe('accountDemand', () => {
  const units: SlotUnit[] = [
    { slot: 0, tests: [test('a @role-qc', '@role-qc')] },
    { slot: 1, tests: [test('b @role-qc', '@role-qc'), test('c @role-admin', '@role-admin')] },
    { slot: 3, tests: [test('d @role-qc @manual', '@role-qc', '@manual')], grep: /^(?!.*@manual)/ },
  ];
  it('lists the distinct slots that run each role', () => {
    assert.deepEqual(
      [...accountDemand(units)],
      [
        ['qc', [0, 1]],
        ['admin', [1]],
      ]
    );
  });
  it('a role used by one worker needs one account, wherever that worker sits', () => {
    const demand = accountDemand([
      { slot: 0, tests: [test('a @role-qc', '@role-qc')] },
      { slot: 3, tests: [test('z @role-admin', '@role-admin')] },
    ]);
    assert.deepEqual(toAssignment(demand), { qc: [0], admin: [3] });
    const r = checkAccountDemand({
      demand,
      roles: { qc: { accounts: [acc(1)] }, admin: { accounts: [acc(2)] } },
      env: envFor(9),
    });
    assert.deepEqual(r.errors, []);
  });
  it('ignores tests the grep removes, and roles nobody uses', () => {
    assert.equal(accountDemand([{ slot: 5, tests: [test('x @smoke', '@smoke')] }]).size, 0);
  });
});

describe('seed roles', () => {
  const seed = (over: object) =>
    ({
      enabled: true,
      autoCleanup: true,
      bootstrapEntities: [],
      apiAuth: { mode: 'login-token', loginRole: 'qc' },
      entities: { a: { authRole: 'admin' }, b: {} },
      ...over,
    }) as never;
  it('collects loginRole and entity authRole, nothing when seeding is off or auth is none', () => {
    assert.deepEqual(seedRolesOf(seed({})).sort(), ['admin', 'qc']);
    assert.deepEqual(seedRolesOf(seed({ enabled: false })), []);
    assert.deepEqual(seedRolesOf(seed({ apiAuth: { mode: 'none' } })), []);
  });
  it('are demanded by every slot that runs something, whatever the tests are tagged', () => {
    const units: SlotUnit[] = [
      { slot: 1, tests: [test('a @role-qc', '@role-qc')] },
      { slot: 2, tests: [test('b @manual', '@manual')], grep: /^(?!.*@manual)/ },
      { slot: 3, tests: [test('c')] },
    ];
    assert.deepEqual(
      [...accountDemand(units, ['admin'])],
      [
        ['qc', [1]],
        ['admin', [1, 3]],
      ]
    );
  });
  it('a one-account seed role then needs sharedAccount, with a clear message', () => {
    const demand = accountDemand(
      [
        { slot: 0, tests: [test('a')] },
        { slot: 1, tests: [test('b')] },
      ],
      ['admin']
    );
    const r = checkAccountDemand({ demand, roles: { admin: { accounts: list(1) } }, env: envFor(1) });
    assert.match(r.errors[0], /"admin" has 1 account\(s\) but this run needs 2.*sharedAccount/);
  });
});

describe('checkAccountDemand', () => {
  const run = (
    roles: Record<string, never> | Record<string, object>,
    demand: [string, number][],
    env = envFor(9),
    slice?: { index: number; total: number }
  ) =>
    checkAccountDemand({
      demand: new Map(demand.map(([r, n]) => [r, Array.from({ length: n }, (_, i) => i)])),
      roles: roles as never,
      env,
      slice,
    });

  it('passes when accounts equal workers', () => {
    const r = run({ qc: { accounts: list(3) } }, [['qc', 3]]);
    assert.deepEqual(r, { errors: [], warnings: [] });
  });
  it('passes with surplus accounts', () => {
    assert.deepEqual(run({ qc: { accounts: list(5) } }, [['qc', 3]]).errors, []);
  });
  it('stops with role, have, need and remedy when short (3 accounts, 4 workers)', () => {
    const { errors } = run({ qc: { accounts: list(3) } }, [['qc', 4]]);
    assert.equal(errors.length, 1);
    for (const part of ['"qc"', '3 account(s)', 'needs 4', 'project.config.yaml', 'fewer workers', 'sharedAccount']) {
      assert.ok(errors[0].includes(part), part);
    }
  });
  it('does not check roles that are not demanded', () => {
    assert.deepEqual(run({ qc: { accounts: list(1) }, admin: { accounts: list(1) } }, [['admin', 1]]).errors, []);
  });
  it('counts the slice, not the whole list', () => {
    const { errors } = run({ qc: { accounts: list(4) } }, [['qc', 3]], envFor(9), { index: 0, total: 2 });
    assert.match(errors[0], /2 account\(s\) in slice 1\/2 \(4 declared in total\).*needs 3/);
  });
  it('an uneven slice gives the first slices one more', () => {
    assert.deepEqual(run({ qc: { accounts: list(5) } }, [['qc', 3]], envFor(9), { index: 0, total: 2 }).errors, []);
    assert.equal(run({ qc: { accounts: list(5) } }, [['qc', 3]], envFor(9), { index: 1, total: 2 }).errors.length, 1);
  });
  it('sharedAccount never stops but warns when several workers use it', () => {
    const r = run({ admin: { sharedAccount: true, accounts: list(1) } }, [['admin', 4]]);
    assert.deepEqual(r.errors, []);
    assert.match(r.warnings[0], /4 workers.*share one account \(sharedAccount: true\)/);
  });
  it('legacy single pair keeps running with a warning', () => {
    const r = run({ qc: { usernameEnv: 'U1', passwordEnv: 'P1' } }, [['qc', 4]]);
    assert.deepEqual(r.errors, []);
    assert.match(r.warnings[0], /single usernameEnv\/passwordEnv pair/);
  });
  it('legacy single pair with one worker is silent', () => {
    assert.deepEqual(run({ qc: { usernameEnv: 'U1', passwordEnv: 'P1' } }, [['qc', 1]]), { errors: [], warnings: [] });
  });
  it('names the env vars that are not set, never their values', () => {
    const { errors } = run({ qc: { accounts: list(2) } }, [['qc', 2]], { U1: 'x', P1: 'hunter2', U2: 'x' });
    assert.match(errors[0], /set P2 in \.env/);
    assert.ok(!errors[0].includes('hunter2'));
  });
  it('only checks env of the accounts this run uses', () => {
    assert.deepEqual(run({ qc: { accounts: list(3) } }, [['qc', 1]], { U1: 'x', P1: 'x' }).errors, []);
  });
  it('warns about a role tag with no role in the config, reports a broken declaration as an error', () => {
    assert.match(run({}, [['ghost', 1]]).warnings[0], /@role-ghost/);
    assert.match(run({ qc: { accounts: [] } }, [['qc', 1]]).errors[0], /empty accounts list/);
  });
});

describe('assertAccountDemand', () => {
  it('logs warnings and throws every error together', () => {
    const logged: string[] = [];
    assert.throws(
      () => assertAccountDemand({ errors: ['a', 'b'], warnings: ['w'] }, (l) => logged.push(l)),
      /Account check failed[\s\S]*- a\n- b/
    );
    assert.deepEqual(logged, ['[accounts] warning: w']);
  });
  it('does not throw without errors', () => {
    assert.doesNotThrow(() => assertAccountDemand({ errors: [], warnings: [] }, () => {}));
  });
});

describe('same login in two accounts', () => {
  const run = (roles: object, demand: [string, number[]][], env: NodeJS.ProcessEnv) =>
    checkAccountDemand({ demand: new Map(demand), roles: roles as never, env });
  it('stops when two accounts of one role share a login, without printing it', () => {
    const { errors } = run({ qc: { accounts: list(2) } }, [['qc', [0, 1]]], {
      U1: 'Same@Example.com',
      P1: 'a',
      U2: ' same@example.com ',
      P2: 'b',
    });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /qc\/U1 and qc\/U2 have the same login/);
    assert.ok(!/example\.com/i.test(errors[0]));
  });
  it('stops across two roles', () => {
    const { errors } = run(
      { qc: { accounts: [acc(1)] }, admin: { accounts: [acc(2)] } },
      [
        ['qc', [0]],
        ['admin', [0]],
      ],
      {
        U1: 'x',
        P1: 'a',
        U2: 'x',
        P2: 'b',
      }
    );
    assert.match(errors[0], /qc\/U1 and admin\/U2/);
  });
  it('does not flag one shared account used by many workers, nor accounts the run does not use', () => {
    assert.deepEqual(
      run({ qc: { sharedAccount: true, accounts: list(2) } }, [['qc', [0, 1, 2]]], envFor(2)).errors,
      []
    );
    const env = { U1: 'a', P1: 'p', U2: 'a', P2: 'p', U3: 'c', P3: 'p' };
    assert.deepEqual(run({ qc: { accounts: list(3) } }, [['qc', [0]]], env).errors, []);
    assert.equal(run({ qc: { accounts: list(3) } }, [['qc', [0, 1]]], env).errors.length, 1);
  });
  it('does not flag a pinned account that is also the slot account of the same run', () => {
    const check = (pinned: string, env: NodeJS.ProcessEnv) =>
      checkAccountDemand({
        demand: new Map([['qc', [0]]]),
        roles: { qc: { accounts: list(2) } } as never,
        env,
        pins: new Map([['qc', [pinned]]]),
      }).errors;
    assert.deepEqual(check('U1', envFor(2)), []);
    // a pinned account with another variable name but the same login is still a duplicate
    assert.equal(check('U2', { U1: 'x', P1: 'a', U2: 'x', P2: 'b' }).length, 1);
  });
});

describe('validatePathWarning', () => {
  const base = { parallelWorkers: 3, accountsInUse: 3, validatePath: '', sessionCacheOn: true, strategy: 'ui-form' };
  it('warns with the consequence when workers or accounts are many and validatePath is empty', () => {
    assert.match(
      validatePathWarning(base) ?? '',
      /empty with 3 worker\(s\) and 3 worker slot\(s\) using accounts.*fails until the cache ages out/
    );
  });
  it('is silent for a single worker and account, with validatePath set, cache off or no auth', () => {
    assert.equal(validatePathWarning({ ...base, parallelWorkers: 1, accountsInUse: 1 }), undefined);
    assert.equal(validatePathWarning({ ...base, validatePath: '/api/me' }), undefined);
    assert.equal(validatePathWarning({ ...base, sessionCacheOn: false }), undefined);
    assert.equal(validatePathWarning({ ...base, strategy: 'none' }), undefined);
  });
  it('still warns for one worker when several accounts are in use', () => {
    assert.ok(validatePathWarning({ ...base, parallelWorkers: 1, accountsInUse: 2 }));
  });
});

describe('isPlainRun', () => {
  it('is true only for a plain `run` in the main thread', () => {
    assert.equal(isPlainRun(['node', 'codeceptjs', 'run', '--steps']), true);
    assert.equal(isPlainRun(['node', 'codeceptjs', 'run', '--child', '1.smoke:chromium']), false);
    assert.equal(isPlainRun(['node', 'codeceptjs', 'run-workers', '4']), false);
    assert.equal(isPlainRun(['node', 'codeceptjs', 'run-multiple', 'smoke']), false);
    assert.equal(isPlainRun(['node', 'codeceptjs', 'dry-run']), false);
    assert.equal(isPlainRun(['node', 'ts-node', 'scripts/run-tag.ts']), false);
  });
});

describe('plain lane (one process, slot 0): legacy configs behave as before', () => {
  const run = (
    roles: object,
    demand: [string, number[]][],
    env: NodeJS.ProcessEnv,
    slice?: { index: number; total: number }
  ) => checkAccountDemand({ demand: new Map(demand), roles: roles as never, env, slice, mode: 'plain' });
  const legacy = (n: number) => ({ usernameEnv: `U${n}`, passwordEnv: `P${n}` });

  it('does not stop two legacy roles that resolve to the same login, on either lane', () => {
    const env = { U1: 'same@x', P1: 'a', U2: 'same@x', P2: 'b' };
    const roles = { qc: legacy(1), admin: legacy(2) } as never;
    const demand = new Map([
      ['qc', [0]],
      ['admin', [0]],
    ]);
    assert.deepEqual(
      run(
        { qc: legacy(1), admin: legacy(2) },
        [
          ['qc', [0]],
          ['admin', [0]],
        ],
        env
      ),
      { errors: [], warnings: [] }
    );
    assert.deepEqual(checkAccountDemand({ demand, roles, env }).errors, []); // parallel lane
  });

  it('still stops two `accounts:` roles that resolve to the same login on a parallel run (not on a plain one)', () => {
    const env = { U1: 'same@x', P1: 'a', U2: 'same@x', P2: 'b' };
    const roles = { qc: { accounts: [acc(1)] }, admin: { accounts: [acc(2)] } } as never;
    const demand = new Map([
      ['qc', [0]],
      ['admin', [0]],
    ]);
    assert.equal(checkAccountDemand({ demand, roles, env }).errors.length, 1);
    assert.deepEqual(checkAccountDemand({ demand, roles, env, mode: 'plain' }).errors, []);
  });

  it('never asks for the values of a legacy role (e.g. an unused seed role), on either lane', () => {
    const roles = { admin: legacy(2) } as never;
    const demand = new Map([['admin', [0]]]);
    assert.deepEqual(checkAccountDemand({ demand, roles, env: {} }).errors, []);
  });

  it('does not demand the values of a legacy role (e.g. the seed role) that were never required', () => {
    assert.deepEqual(run({ admin: legacy(2) }, [['admin', [0]]], {}), { errors: [], warnings: [] });
  });

  it('does not warn about unknown roles or a shared account', () => {
    assert.deepEqual(run({}, [['ghost', [0]]], {}), { errors: [], warnings: [] });
  });

  it('still stops an `accounts:` role that has no account at slot 0 of this slice', () => {
    const { errors } = run({ qc: { accounts: [acc(1)] } }, [['qc', [0]]], envFor(1), { index: 1, total: 2 });
    assert.match(errors[0], /"qc" has 0 account\(s\) in slice 2\/2/);
  });

  it('still checks the values of an `accounts:` role', () => {
    const { errors } = run({ qc: { accounts: list(1) } }, [['qc', [0]]], {});
    assert.match(errors[0], /set U1, P1/);
  });
});

describe('runAccountPreflight on the plain lane says nothing about validatePath', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plain-lane-'));
  const yamlPath = path.join(dir, 'project.config.yaml');
  fs.writeFileSync(
    yamlPath,
    'auth:\n  strategy: ui-form\n  sessionCache: true\n  roles:\n    qc: { usernameEnv: PL_1_E, passwordEnv: PL_1_P }\n    admin: { usernameEnv: PL_2_E, passwordEnv: PL_2_P }\n'
  );
  const units: SlotUnit[] = [{ slot: 0, tests: [test('a', '@role-qc', '@role-admin')] }];

  function warningsFor(mode: 'plain' | 'parallel'): string[] {
    const saved = {
      cfg: process.env.PROJECT_CONFIG_PATH,
      vp: process.env.AUTH_VALIDATE_PATH,
      e1: process.env.PL_1_E,
      p1: process.env.PL_1_P,
      e2: process.env.PL_2_E,
      p2: process.env.PL_2_P,
    };
    Object.assign(process.env, {
      PROJECT_CONFIG_PATH: yamlPath,
      PL_1_E: 'a@x',
      PL_1_P: 'p',
      PL_2_E: 'b@x',
      PL_2_P: 'p',
    });
    delete process.env.AUTH_VALIDATE_PATH;
    const warn = mock.method(console, 'warn', () => undefined);
    try {
      runAccountPreflight(units, mode);
      return warn.mock.calls.map((c) => String(c.arguments[0]));
    } finally {
      warn.mock.restore();
      for (const [k, v] of Object.entries({
        PROJECT_CONFIG_PATH: saved.cfg,
        AUTH_VALIDATE_PATH: saved.vp,
        PL_1_E: saved.e1,
        PL_1_P: saved.p1,
        PL_2_E: saved.e2,
        PL_2_P: saved.p2,
      })) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  }

  it('does not stop two legacy roles with the same login, on the plain lane or on a parallel run', () => {
    const saved = {
      cfg: process.env.PROJECT_CONFIG_PATH,
      e1: process.env.PL_1_E,
      e2: process.env.PL_2_E,
      p1: process.env.PL_1_P,
      p2: process.env.PL_2_P,
    };
    Object.assign(process.env, {
      PROJECT_CONFIG_PATH: yamlPath,
      PL_1_E: 'same@x',
      PL_1_P: 'p',
      PL_2_E: 'same@x',
      PL_2_P: 'p',
    });
    const warn = mock.method(console, 'warn', () => undefined);
    try {
      assert.doesNotThrow(() => runAccountPreflight(units, 'plain'));
      assert.doesNotThrow(() => runAccountPreflight(units, 'parallel')); // legacy pairs are never checked for equal logins
    } finally {
      warn.mock.restore();
      for (const [k, v] of Object.entries({
        PROJECT_CONFIG_PATH: saved.cfg,
        PL_1_E: saved.e1,
        PL_2_E: saved.e2,
        PL_1_P: saved.p1,
        PL_2_P: saved.p2,
      })) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it('is silent on the plain lane and warns on a parallel run with the same two roles', () => {
    assert.deepEqual(warningsFor('plain'), []);
    assert.match(warningsFor('parallel').join('\n'), /auth\.validatePath is empty/);
  });
});
