import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';

import { buildTestUsersFromRoles, getRoleCredentials } from '../helpers/auth/roleCredentials';

const KEYS = ['ACCOUNT_SLICE_INDEX', 'ACCOUNT_SLICE_TOTAL', 'TEST_USER_EMAIL', 'TEST_USER_PASSWORD'];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe('getRoleCredentials lenient path (testUsers built at import time)', () => {
  it('does not throw when ACCOUNT_SLICE_TOTAL > 1 and INDEX is missing', () => {
    process.env.ACCOUNT_SLICE_TOTAL = '2';
    delete process.env.ACCOUNT_SLICE_INDEX;
    assert.doesNotThrow(() => buildTestUsersFromRoles());
  });
  it('does not throw for a role whose slice is empty', () => {
    process.env.ACCOUNT_SLICE_TOTAL = '3';
    process.env.ACCOUNT_SLICE_INDEX = '2';
    assert.deepEqual(getRoleCredentials('qc', { strict: false }), { username: '', password: '' });
  });
  it('still throws in strict mode', () => {
    process.env.ACCOUNT_SLICE_TOTAL = '2';
    delete process.env.ACCOUNT_SLICE_INDEX;
    assert.throws(() => getRoleCredentials('qc'), /ACCOUNT_SLICE_INDEX/);
  });
  it('legacy single pair still reads its env values with no slice variables', () => {
    delete process.env.ACCOUNT_SLICE_TOTAL;
    delete process.env.ACCOUNT_SLICE_INDEX;
    process.env.TEST_USER_EMAIL = 'a@example.test';
    process.env.TEST_USER_PASSWORD = 'pw';
    assert.deepEqual(getRoleCredentials('qc'), { username: 'a@example.test', password: 'pw' });
  });
  it('an unknown role still throws in lenient mode (a typo is not a missing account)', () => {
    assert.throws(() => getRoleCredentials('nope', { strict: false }), /Unknown auth role "nope"/);
  });
});

describe('testUsers resolves when read, per worker', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'testusers-'));
  const yamlPath = path.join(dir, 'project.config.yaml');
  fs.writeFileSync(
    yamlPath,
    [
      'auth:',
      '  roles:',
      '    qc:',
      '      accounts:',
      '        - { usernameEnv: TU_1_EMAIL, passwordEnv: TU_1_PASSWORD }',
      '        - { usernameEnv: TU_2_EMAIL, passwordEnv: TU_2_PASSWORD }',
      '',
    ].join('\n')
  );
  const savedArgv = [...process.argv];
  const env = [
    'PROJECT_CONFIG_PATH',
    'ACCOUNT_SLOT_ASSIGNMENT',
    'TU_1_EMAIL',
    'TU_1_PASSWORD',
    'TU_2_EMAIL',
    'TU_2_PASSWORD',
  ];
  const savedEnv = Object.fromEntries(env.map((k) => [k, process.env[k]]));
  const asChild = (runId: number, plan?: object) => {
    process.argv = [...savedArgv, '--child', `${runId}.qc:chromium`];
    process.env.PROJECT_CONFIG_PATH = yamlPath;
    process.env.TU_1_EMAIL = 'one@x';
    process.env.TU_1_PASSWORD = 'p1';
    process.env.TU_2_EMAIL = 'two@x';
    process.env.TU_2_PASSWORD = 'p2';
    if (plan) process.env.ACCOUNT_SLOT_ASSIGNMENT = JSON.stringify(plan);
    else delete process.env.ACCOUNT_SLOT_ASSIGNMENT;
  };
  afterEach(() => {
    process.argv = [...savedArgv];
    for (const k of env) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  });

  it('importing/building never reads credentials, even with no plan for this worker', () => {
    asChild(3, { qc: [0, 1] }); // slot 2 is not in the plan
    assert.doesNotThrow(() => buildTestUsersFromRoles());
  });
  it('reads the account of this worker slot', () => {
    asChild(2, { qc: [0, 1] });
    assert.equal(buildTestUsersFromRoles().qc.email, 'two@x');
    asChild(1, { qc: [0, 1] });
    assert.equal(buildTestUsersFromRoles().qc.email, 'one@x');
  });
  it('a worker the plan did not include gets the tag error, not the placeholder login', () => {
    asChild(3, { qc: [0, 1] });
    assert.throws(() => buildTestUsersFromRoles().qc.email, /@role-qc/);
  });
  it('missing env values still fall back to the placeholder', () => {
    asChild(1, { qc: [0, 1] });
    delete process.env.TU_1_PASSWORD;
    assert.equal(buildTestUsersFromRoles().qc.password, 'xxx');
  });

  it('importing test.data in a worker the plan does not cover does not throw; only reading the role does', () => {
    // A real import in a fresh process: run-multiple child 3, plan only for slots 0 and 1.
    const script = [
      "const { testUsers } = require('./tests/data/test.data');",
      'const keys = Object.keys(testUsers);',
      "let readError = '';",
      'try { void testUsers.qc.email; } catch (e) { readError = e.message; }',
      'console.log(JSON.stringify({ keys, readError }));',
    ].join('\n');
    const out = execFileSync(
      process.execPath,
      ['-r', 'ts-node/register/transpile-only', '-e', script, '--', '--child', '3.qc:chromium'],
      {
        cwd: path.resolve(__dirname, '..', '..'),
        env: {
          ...process.env,
          PROJECT_CONFIG_PATH: yamlPath,
          ACCOUNT_SLOT_ASSIGNMENT: JSON.stringify({ qc: [0, 1] }),
        },
        encoding: 'utf8',
      }
    );
    const { keys, readError } = JSON.parse(out.trim().split('\n').pop() as string);
    assert.deepEqual(keys.sort(), ['qc', 'qcUsername']);
    assert.match(readError, /@role-qc/);
  });
});
