import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it, mock } from 'node:test';

import {
  accountDemand,
  accountPins,
  checkAccountDemand,
  runAccountPreflight,
  serialTestsInParallel,
  SlotUnit,
  unmatchedSerialCases,
} from '../../config/accountPreflight';
import { buildDefaultScenarioGrep, buildIncludeTagGrep, resolveDefaultScenarioGrep } from '../../config/e2eRunProfile';
import { loadProjectConfig } from '../../config/loadProjectConfig';
import {
  applyBatch,
  findAccountRule,
  isSerialTest,
  readBatch,
  ruleMatches,
  serialTags,
  validateBatchConfig,
} from '../../config/serialBatch';
import { pinAccount, resolveRoleAccount } from '../helpers/auth/accounts';
import { setCurrentTestTags } from '../helpers/auth/currentTest';
import { getRoleAccount } from '../helpers/auth/roleCredentials';

import type { AccountRuleConfig, ProjectConfig } from '../../config/loadProjectConfig';

// A path with no manifest gives the built-in defaults.
const DEFAULT_CONFIG = loadProjectConfig('/nonexistent/project.config.yaml');

const acc = (n: number) => ({ usernameEnv: `U${n}`, passwordEnv: `P${n}` });
const list = (n: number) => Array.from({ length: n }, (_, i) => acc(i + 1));

function cfg(over: {
  roles?: ProjectConfig['auth']['roles'];
  rules?: AccountRuleConfig[];
  serial?: string[];
}): ProjectConfig {
  return {
    ...DEFAULT_CONFIG,
    auth: { ...DEFAULT_CONFIG.auth, roles: over.roles ?? {}, accountRules: over.rules },
    e2e: { ...DEFAULT_CONFIG.e2e, serialTestCases: over.serial },
  };
}

/** What mocha matches the grep against: "<Feature>: <title> <tags…>". */
const title = (name: string, ...tags: string[]) => `Feature: ${name} ${tags.join(' ')}`;

afterEach(() => setCurrentTestTags(undefined));

describe('serial batch: which tests', () => {
  const config = cfg({
    roles: { qc: { accounts: list(2) }, boss: { usernameEnv: 'B', passwordEnv: 'BP', exclusive: true } },
    rules: [
      { match: { tc: ['TC-A-001'] }, role: 'qc', account: 'U2' },
      { match: { folder: 'billing' }, role: 'qc', account: 'U1' },
    ],
    serial: ['TC-S-009'],
  });

  it('collects tags from exclusive roles, rules (tc, folder, role) and serialTestCases', () => {
    assert.deepEqual(serialTags(config).sort(), ['@TC-A-001', '@TC-S-009', '@billing', '@role-boss']);
    assert.deepEqual(serialTags(cfg({ rules: [{ match: { role: 'qc' }, role: 'qc', account: 'U1' }] })), ['@role-qc']);
    assert.deepEqual(serialTags(cfg({})), []);
  });

  it('recognises a serial test by the tags it already has', () => {
    assert.equal(isSerialTest(['@TC-S-009', '@smoke'], config), true);
    assert.equal(isSerialTest(['@role-boss'], config), true);
    assert.equal(isSerialTest(['@billing', '@role-qc'], config), true);
    assert.equal(isSerialTest(['@TC-A-002', '@role-qc'], config), false);
  });
});

describe('serial batch: grep', () => {
  const config = cfg({
    roles: { boss: { usernameEnv: 'B', passwordEnv: 'BP', exclusive: true } },
    serial: ['TC-S-009'],
  });
  const base = buildDefaultScenarioGrep(config); // drops @manual/@skip/@example
  const titles = {
    plain: title('plain', '@role-qc', '@TC-1'),
    serialCase: title('serial case', '@TC-S-009'),
    exclusiveRole: title('exclusive', '@role-boss'),
    manual: title('manual', '@manual'),
    manualSerial: title('manual serial', '@TC-S-009', '@manual'),
    lookalike: title('lookalike', '@TC-S-0091'), // must not match @TC-S-009
  };
  const batch1 = applyBatch(base, 'parallel', config) as RegExp;
  const batch2 = applyBatch(base, 'serial', config) as RegExp;

  it('splits what is allowed to run into two batches with no overlap and nothing lost', () => {
    const allowed = Object.entries(titles)
      .filter(([, t]) => base.test(t))
      .map(([k]) => k);
    const in1 = Object.entries(titles)
      .filter(([, t]) => batch1.test(t))
      .map(([k]) => k);
    const in2 = Object.entries(titles)
      .filter(([, t]) => batch2.test(t))
      .map(([k]) => k);
    assert.deepEqual(in1.sort(), ['lookalike', 'plain']);
    assert.deepEqual(in2.sort(), ['exclusiveRole', 'serialCase']);
    assert.deepEqual([...in1, ...in2].sort(), allowed.sort());
    assert.equal(in1.filter((k) => in2.includes(k)).length, 0);
  });

  it('keeps the opt-out tags out of both batches', () => {
    assert.equal(batch1.test(titles.manual) || batch2.test(titles.manual) || batch2.test(titles.manualSerial), false);
  });

  it('with nothing serial configured: parallel is the original grep, serial matches nothing', () => {
    const empty = cfg({});
    assert.equal(applyBatch(base, 'parallel', empty), base);
    assert.equal((applyBatch(base, 'serial', empty) as RegExp).test(titles.plain), false);
    assert.equal(applyBatch(base, undefined, config), base);
  });

  it('composes with a profile grep (buildIncludeTagGrep) and with no base grep', () => {
    const smoke = buildIncludeTagGrep('@smoke', config);
    const smokeSerial = title('s', '@smoke', '@TC-S-009');
    const smokePlain = title('p', '@smoke');
    assert.equal((applyBatch(smoke, 'parallel', config) as RegExp).test(smokeSerial), false);
    assert.equal((applyBatch(smoke, 'parallel', config) as RegExp).test(smokePlain), true);
    assert.equal((applyBatch(smoke, 'serial', config) as RegExp).test(smokePlain), false);
    assert.equal((applyBatch(undefined, 'serial', config) as RegExp).test(titles.serialCase), true);
  });

  it('E2E_BATCH accepts parallel and serial only', () => {
    assert.equal(readBatch({}), undefined);
    assert.equal(readBatch({ E2E_BATCH: 'serial' }), 'serial');
    assert.throws(() => readBatch({ E2E_BATCH: 'both' }), /parallel.*serial/);
  });
});

describe('account rules', () => {
  const rules: AccountRuleConfig[] = [
    { match: { tc: ['TC-A-001', 'TC-A-002'] }, role: 'qc', account: 'U2' },
    { match: { folder: 'billing' }, role: 'qc', account: 'U3' },
    { match: { role: 'admin' }, role: 'admin', account: 'A2' },
  ];
  it("match by tc, folder or role, and only for the rule's own role", () => {
    assert.equal(findAccountRule('qc', ['@TC-A-002'], rules)?.account, 'U2');
    assert.equal(findAccountRule('qc', ['@billing'], rules)?.account, 'U3');
    assert.equal(findAccountRule('admin', ['@role-admin'], rules)?.account, 'A2');
    assert.equal(findAccountRule('qc', ['@role-admin'], rules), undefined);
    assert.equal(findAccountRule('qc', ['@TC-A-003'], rules), undefined);
    assert.equal(ruleMatches(rules[0], ['TC-A-001']), true); // tags given without "@" still match
  });

  it('pinAccount returns the named account; unknown or out-of-slice accounts throw', () => {
    const role = { accounts: list(4) };
    assert.equal(pinAccount('qc', role, 'U2').usernameEnv, 'U2');
    assert.throws(() => pinAccount('qc', role, 'U9'), /not one of its accounts/);
    assert.throws(() => pinAccount('qc', role, 'U4', { index: 0, total: 2 }), /not in this job's slice 1\/2/);
    assert.equal(pinAccount('qc', role, 'U4', { index: 1, total: 2 }).usernameEnv, 'U4');
    assert.equal(
      pinAccount('qc', { sharedAccount: true, accounts: list(2) }, 'U2', { index: 1, total: 2 }).usernameEnv,
      'U2'
    );
  });

  it('a pinned test ignores its slot and the worker plan', () => {
    const role = { accounts: list(3) };
    assert.equal(resolveRoleAccount('qc', role, 2, undefined, { qc: [0, 2] }, 'U1').usernameEnv, 'U1');
    assert.equal(resolveRoleAccount('qc', role, 2, undefined, { qc: [0, 2] }).usernameEnv, 'U2');
  });
});

describe('preflight with pins', () => {
  const rules: AccountRuleConfig[] = [{ match: { tc: ['TC-P-001'] }, role: 'qc', account: 'U3' }];
  const t = (name: string, ...tags: string[]) => ({ fullTitle: title(name, ...tags), tags });
  const units: SlotUnit[] = [{ slot: 0, tests: [t('pinned', '@role-qc', '@TC-P-001'), t('free', '@role-qc')] }];
  const env = Object.fromEntries(
    list(3).flatMap((a) => [
      [a.usernameEnv, `login-${a.usernameEnv}`],
      [a.passwordEnv, 'x'],
    ])
  );

  it('a pinned test adds a pin, not slot demand', () => {
    assert.deepEqual([...accountDemand(units, [], rules)], [['qc', [0]]]); // from the free test
    assert.deepEqual([...accountPins(units, [], rules)], [['qc', ['U3']]]);
    const onlyPinned: SlotUnit[] = [{ slot: 0, tests: [t('pinned', '@role-qc', '@TC-P-001')] }];
    assert.equal(accountDemand(onlyPinned, [], rules).size, 0);
  });

  it('checks the pinned account: declared, in the slice, values set, not equal to another login', () => {
    const roles = { qc: { accounts: list(3) } } as never;
    const check = (pins: [string, string[]][], slice?: { index: number; total: number }, e = env) =>
      checkAccountDemand({ demand: new Map(), roles, pins: new Map(pins), env: e, slice });
    assert.deepEqual(check([['qc', ['U3']]]).errors, []);
    assert.match(check([['qc', ['U9']]]).errors[0], /pins account "U9".*not one of its accounts/);
    assert.match(check([['qc', ['U3']]], { index: 0, total: 2 }).errors[0], /not in this job's slice 1\/2/);
    assert.match(check([['qc', ['U3']]], undefined, { U3: 'x' }).errors[0], /set P3/);
  });

  it('a pinned account equal to the worker account is a duplicate login, not silently shared', () => {
    const roles = { qc: { accounts: list(3) } } as never;
    const e = { ...env, U3: env.U1 };
    const r = checkAccountDemand({ demand: new Map([['qc', [0]]]), roles, pins: new Map([['qc', ['U3']]]), env: e });
    assert.match(r.errors[0], /same login/);
  });
});

describe('validate: accountRules and serialTestCases', () => {
  const roles = { qc: { accounts: list(2) }, legacy: { usernameEnv: 'L', passwordEnv: 'LP' } };
  const run = (rules: unknown, serial?: unknown) =>
    validateBatchConfig({
      ...cfg({ roles }),
      auth: { ...DEFAULT_CONFIG.auth, roles, accountRules: rules as never },
      e2e: { serialTestCases: serial as never },
    } as ProjectConfig);

  it('accepts a good setup', () => {
    assert.deepEqual(
      run(
        [
          { match: { tc: ['TC-A-001'] }, role: 'qc', account: 'U2' },
          { match: { folder: 'x' }, role: 'legacy', account: 'L' },
        ],
        ['TC-S-1']
      ).errors,
      []
    );
  });
  it('rejects bad shapes with a message that names the entry', () => {
    assert.match(run('nope').errors[0], /must be a list/);
    assert.match(
      run([{ match: {}, role: 'qc', account: 'U1' }]).errors[0],
      /exactly one of tc, folder, role \(found none\)/
    );
    assert.match(
      run([{ match: { tc: ['TC-A-1'], folder: 'x' }, role: 'qc', account: 'U1' }]).errors[0],
      /found tc, folder/
    );
    assert.match(run([{ match: { tc: ['@TC-A-1'] }, role: 'qc', account: 'U1' }]).errors.join(), /no "@"/);
    assert.match(
      run([{ match: { tc: ['TC-A-1'] }, role: 'ghost', account: 'U1' }]).errors.join(),
      /role "ghost" is not under auth.roles/
    );
    assert.match(
      run([{ match: { tc: ['TC-A-1'] }, role: 'qc', account: 'U9' }]).errors.join(),
      /"U9" is not an account of role "qc" \(its usernameEnv values: U1, U2\)/
    );
    assert.match(run(undefined, ['@TC-S-1']).errors[0], /serialTestCases/);
  });
});

describe('wiring: E2E_BATCH reaches the grep the config uses', () => {
  const config = cfg({ serial: ['TC-S-009'] });
  const saved = process.env.E2E_BATCH;
  afterEach(() => {
    if (saved === undefined) delete process.env.E2E_BATCH;
    else process.env.E2E_BATCH = saved;
  });

  it('resolveDefaultScenarioGrep and buildIncludeTagGrep honour it; without it they are unchanged', () => {
    const serialTitle = title('s', '@TC-S-009', '@smoke');
    const plainTitle = title('p', '@smoke');
    delete process.env.E2E_BATCH;
    assert.equal((resolveDefaultScenarioGrep(config) as RegExp).test(serialTitle), true);
    process.env.E2E_BATCH = 'parallel';
    assert.equal((resolveDefaultScenarioGrep(config) as RegExp).test(serialTitle), false);
    assert.equal((resolveDefaultScenarioGrep(config) as RegExp).test(plainTitle), true);
    assert.equal(buildIncludeTagGrep('@smoke', config).test(serialTitle), false);
    process.env.E2E_BATCH = 'serial';
    assert.equal((resolveDefaultScenarioGrep(config) as RegExp).test(serialTitle), true);
    assert.equal((resolveDefaultScenarioGrep(config) as RegExp).test(plainTitle), false);
    assert.equal(buildIncludeTagGrep('@smoke', config).test(serialTitle), true);
  });
});

describe('wiring: getRoleAccount honours a rule for the running test', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-'));
  const yamlPath = path.join(dir, 'project.config.yaml');
  fs.writeFileSync(
    yamlPath,
    [
      'auth:',
      '  roles:',
      '    qc:',
      '      accounts:',
      '        - { usernameEnv: RL_1_E, passwordEnv: RL_1_P }',
      '        - { usernameEnv: RL_2_E, passwordEnv: RL_2_P }',
      '  accountRules:',
      '    - { match: { tc: [TC-R-001] }, role: qc, account: RL_2_E }',
      '',
    ].join('\n')
  );
  const saved = process.env.PROJECT_CONFIG_PATH;
  afterEach(() => {
    if (saved === undefined) delete process.env.PROJECT_CONFIG_PATH;
    else process.env.PROJECT_CONFIG_PATH = saved;
  });

  it('the matched test gets the named account; any other test, and code outside a test, the slot account', () => {
    process.env.PROJECT_CONFIG_PATH = yamlPath;
    assert.equal(getRoleAccount('qc').usernameEnv, 'RL_1_E'); // no test running
    setCurrentTestTags(['@role-qc', '@TC-R-001']);
    assert.equal(getRoleAccount('qc').usernameEnv, 'RL_2_E');
    setCurrentTestTags(['@role-qc', '@TC-R-002']);
    assert.equal(getRoleAccount('qc').usernameEnv, 'RL_1_E');
  });
});

describe('serial tests must not run in several workers at once', () => {
  const config = cfg({
    serial: ['TC-S-009'],
    rules: [{ match: { tc: ['TC-P-001'] }, role: 'qc', account: 'U3' }],
    roles: { qc: { accounts: list(3) } },
  });
  const t = (name: string, ...tags: string[]) => ({ fullTitle: title(name, ...tags), tags });
  const serialTest = t('serial', '@TC-S-009', '@smoke');
  const pinnedTest = t('pinned', '@role-qc', '@TC-P-001');
  const plainTest = t('plain', '@role-qc');

  it('is silent with one active worker or when nothing serial runs', () => {
    assert.deepEqual(serialTestsInParallel([{ slot: 0, tests: [serialTest, plainTest] }], config), []);
    assert.deepEqual(
      serialTestsInParallel(
        [
          { slot: 0, tests: [plainTest] },
          { slot: 1, tests: [plainTest] },
        ],
        config
      ),
      []
    );
    assert.deepEqual(
      serialTestsInParallel(
        [
          { slot: 0, tests: [serialTest] },
          { slot: 1, tests: [] },
        ],
        config
      ),
      []
    );
  });

  it('names the serial and the pinned tests when several workers run tests', () => {
    const units: SlotUnit[] = [
      { slot: 0, tests: [serialTest, plainTest] },
      { slot: 1, tests: [pinnedTest] },
      { slot: 2, tests: [pinnedTest] },
    ];
    assert.deepEqual(serialTestsInParallel(units, config), ['TC-P-001', 'TC-S-009']);
  });

  it("ignores serial tests that the run's grep removes (E2E_BATCH=parallel)", () => {
    const grep = /^(?!.*@TC-S-009)(?!.*@TC-P-001)/;
    const units: SlotUnit[] = [
      { slot: 0, tests: [serialTest, plainTest], grep },
      { slot: 1, tests: [pinnedTest, plainTest], grep },
    ];
    assert.deepEqual(serialTestsInParallel(units, config), []);
  });

  it('stops a parallel preflight, but not a plain one, with a message that says what to run instead', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serial-guard-'));
    const yamlPath = path.join(dir, 'project.config.yaml');
    fs.writeFileSync(
      yamlPath,
      'auth:\n  roles:\n    qc: { usernameEnv: SG_E, passwordEnv: SG_P }\ne2e:\n  serialTestCases: [TC-S-009]\n'
    );
    const saved = {
      cfg: process.env.PROJECT_CONFIG_PATH,
      e: process.env.SG_E,
      p: process.env.SG_P,
      b: process.env.E2E_BATCH,
    };
    Object.assign(process.env, { PROJECT_CONFIG_PATH: yamlPath, SG_E: 'a@x', SG_P: 'p' });
    delete process.env.E2E_BATCH;
    const warn = mock.method(console, 'warn', () => undefined);
    const units: SlotUnit[] = [
      { slot: 0, tests: [serialTest] },
      { slot: 1, tests: [plainTest] },
    ];
    try {
      assert.throws(
        () => runAccountPreflight(units, 'parallel'),
        /TC-S-009.*npm run test:parallel.*npm run test:serial/s
      );
      assert.doesNotThrow(() => runAccountPreflight(units, 'plain'));
    } finally {
      warn.mock.restore();
      for (const [k, v] of Object.entries({
        PROJECT_CONFIG_PATH: saved.cfg,
        SG_E: saved.e,
        SG_P: saved.p,
        E2E_BATCH: saved.b,
      })) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it('lists serialTestCases ids that no runnable test carries', () => {
    const c = cfg({ serial: ['TC-S-009', 'TC-TYPO-1'] });
    assert.deepEqual(unmatchedSerialCases([{ slot: 0, tests: [serialTest] }], c), ['TC-TYPO-1']);
  });
});

describe('validate: linkTagToCaseId', () => {
  it('warns when TC-based serial settings are used while @TC tags are off', () => {
    const base = cfg({ serial: ['TC-S-1'] });
    const off = { ...base, testManagement: { ...base.testManagement, linkTagToCaseId: false } };
    assert.match(validateBatchConfig(off).warnings[0], /linkTagToCaseId is false/);
    assert.deepEqual(
      validateBatchConfig({ ...base, testManagement: { ...base.testManagement, linkTagToCaseId: true } }).warnings,
      []
    );
    assert.deepEqual(
      validateBatchConfig({ ...cfg({}), testManagement: { ...base.testManagement, linkTagToCaseId: false } }).warnings,
      []
    );
  });
});
