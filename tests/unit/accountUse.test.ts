import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';

import { recordAccountUse, resetAccountUse, setAccountUseReporter } from '../helpers/auth/accountUse';
import { setCurrentTestTags } from '../helpers/auth/currentTest';
import { getRoleAccount } from '../helpers/auth/roleCredentials';

afterEach(() => {
  setAccountUseReporter(undefined);
  setCurrentTestTags(undefined);
  resetAccountUse();
});

describe('account use in the Allure report', () => {
  it('reports one parameter per role and account, with the env var NAME as value, once per test', () => {
    const calls: [string, string][] = [];
    setAccountUseReporter((n, v) => calls.push([n, v]));
    recordAccountUse('qc', 'QC_2_EMAIL');
    recordAccountUse('qc', 'QC_2_EMAIL');
    recordAccountUse('admin', 'ADM_EMAIL');
    assert.deepEqual(calls, [
      ['account (qc)', 'QC_2_EMAIL'],
      ['account (admin)', 'ADM_EMAIL'],
    ]);
    resetAccountUse(); // next test
    recordAccountUse('qc', 'QC_2_EMAIL');
    assert.equal(calls.length, 3);
  });

  it('getRoleAccount reports only while a test runs, with names only', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acct-use-'));
    const yamlPath = path.join(dir, 'project.config.yaml');
    fs.writeFileSync(
      yamlPath,
      'auth:\n  roles:\n    qc:\n      accounts:\n        - { usernameEnv: AU_1_E, passwordEnv: AU_1_P }\n'
    );
    const saved = { cfg: process.env.PROJECT_CONFIG_PATH, e: process.env.AU_1_E, p: process.env.AU_1_P };
    Object.assign(process.env, { PROJECT_CONFIG_PATH: yamlPath, AU_1_E: 'secret-login@x', AU_1_P: 'secret-password' });
    const calls: [string, string][] = [];
    setAccountUseReporter((n, v) => calls.push([n, v]));
    try {
      getRoleAccount('qc'); // outside a test (parent, preflight, bootstrap)
      assert.deepEqual(calls, []);
      setCurrentTestTags(['@role-qc']);
      getRoleAccount('qc');
      getRoleAccount('qc');
      assert.deepEqual(calls, [['account (qc)', 'AU_1_E']]);
      assert.ok(!JSON.stringify(calls).includes('secret'), 'no login or password value is reported');
    } finally {
      for (const [k, v] of Object.entries({ PROJECT_CONFIG_PATH: saved.cfg, AU_1_E: saved.e, AU_1_P: saved.p })) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it('a reporter that fails never fails the caller; the default one tolerates Allure being off', () => {
    assert.doesNotThrow(() => recordAccountUse('qc', 'X_E')); // default reporter, no allure plugin in a unit test
    setAccountUseReporter(() => {
      throw new Error('allure is down');
    });
    assert.doesNotThrow(() => recordAccountUse('qc', 'Y_E'));
  });
});
