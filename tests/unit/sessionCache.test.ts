import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { resolveRoleAccount } from '../helpers/auth/accounts';
import { credentialsOf } from '../helpers/auth/roleCredentials';
import { clearCurrentAccountSessionCache } from '../helpers/auth/roleSession';
import {
  clearRoleSessionCache,
  getRoleStorageStatePath,
  isRoleStateFile,
  readRoleStorageState,
  removeRoleStorageState,
} from '../helpers/auth/sessionCache';

let dir: string;
const saved = process.env.AUTH_SESSION_CACHE_DIR;
const touch = (name: string, body = '{}') => fs.writeFileSync(path.join(dir, name), body);
const names = () => fs.readdirSync(dir).sort();

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'session-cache-'));
  process.env.AUTH_SESSION_CACHE_DIR = dir;
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  if (saved === undefined) delete process.env.AUTH_SESSION_CACHE_DIR;
  else process.env.AUTH_SESSION_CACHE_DIR = saved;
});

describe('session cache is keyed by role and account', () => {
  it('names the file <role>@<usernameEnv>.json, so the account follows its variable, not its position', () => {
    assert.equal(path.basename(getRoleStorageStatePath('qc', { usernameEnv: 'QC_2_EMAIL' })), 'qc@QC_2_EMAIL.json');
    assert.notEqual(
      getRoleStorageStatePath('qc', { usernameEnv: 'QC_1_EMAIL' }),
      getRoleStorageStatePath('qc', { usernameEnv: 'QC_2_EMAIL' })
    );
  });
  it('reads back only the file of that account', () => {
    touch('qc@QC_1_EMAIL.json', '{"cookies":[{"name":"one"}]}');
    touch('qc@QC_2_EMAIL.json', '{"cookies":[{"name":"two"}]}');
    assert.deepEqual(readRoleStorageState('qc', { usernameEnv: 'QC_2_EMAIL' }), { cookies: [{ name: 'two' }] });
    assert.equal(readRoleStorageState('qc', { usernameEnv: 'QC_3_EMAIL' }), null);
  });
  it('removes the state of one account only', () => {
    touch('qc@QC_1_EMAIL.json');
    touch('qc@QC_2_EMAIL.json');
    removeRoleStorageState('qc', { usernameEnv: 'QC_1_EMAIL' });
    assert.deepEqual(names(), ['qc@QC_2_EMAIL.json']);
  });
  it('rejects a role key that could escape the cache directory', () => {
    assert.throws(() => getRoleStorageStatePath('../x', { usernameEnv: 'A' }), /Invalid auth role key/);
    assert.throws(() => clearRoleSessionCache('a@b'), /Invalid auth role key/);
  });
});

describe('reordering accounts', () => {
  const A = { usernameEnv: 'QC_A_EMAIL', passwordEnv: 'QC_A_PASSWORD' };
  const B = { usernameEnv: 'QC_B_EMAIL', passwordEnv: 'QC_B_PASSWORD' };
  it('keeps an account on its own cache file wherever it sits in the list', () => {
    const before = resolveRoleAccount('qc', { accounts: [A, B] }, 0); // A first
    const after = resolveRoleAccount('qc', { accounts: [B, A] }, 1); // A second
    assert.equal(after.usernameEnv, before.usernameEnv);
    assert.equal(getRoleStorageStatePath('qc', after), getRoleStorageStatePath('qc', before));
  });
});

describe('clearRoleSessionCache', () => {
  beforeEach(() => {
    for (const f of [
      'qc.json',
      'qc@QC_1_EMAIL.json',
      'qc@QC_2_EMAIL.json',
      'qc2@X.json',
      'qc2.json',
      'admin@A.json',
      'qc@QC_1_EMAIL.json.abc.tmp',
    ])
      touch(f);
  });
  it('a role clears every account of that role and its legacy file, not other roles', () => {
    clearRoleSessionCache('qc');
    assert.deepEqual(names(), ['admin@A.json', 'qc2.json', 'qc2@X.json', 'qc@QC_1_EMAIL.json.abc.tmp']);
  });
  it('no argument clears every state file but leaves in-flight .tmp writes alone', () => {
    clearRoleSessionCache();
    assert.deepEqual(names(), ['qc@QC_1_EMAIL.json.abc.tmp']);
  });
  it('isRoleStateFile does not confuse qc with qc2', () => {
    assert.equal(isRoleStateFile('qc', 'qc2@X.json'), false);
    assert.equal(isRoleStateFile('qc', 'qc@X.json'), true);
    assert.equal(isRoleStateFile('qc', 'qc.json'), true);
  });
});

describe('clearCurrentAccountSessionCache (the in-test helper)', () => {
  it("drops only this worker's account, not other accounts of the same role", () => {
    // Single run on the repo config: role "qc" resolves to its first account, TEST_USER_EMAIL.
    touch('qc@TEST_USER_EMAIL.json');
    touch('qc@SOMEONE_ELSE_EMAIL.json');
    clearCurrentAccountSessionCache('qc');
    assert.deepEqual(names(), ['qc@SOMEONE_ELSE_EMAIL.json']);
  });
  it('without a role it tolerates roles this worker has no account for', () => {
    touch('qc@TEST_USER_EMAIL.json');
    assert.doesNotThrow(() => clearCurrentAccountSessionCache());
    assert.deepEqual(names(), []);
  });
});

describe('credentialsOf', () => {
  it('reads the env values of the given account and names the missing variable', () => {
    process.env.T5_USER = 'u';
    delete process.env.T5_PASS;
    assert.deepEqual(credentialsOf('qc', { usernameEnv: 'T5_USER', passwordEnv: 'T5_PASS' }, false), {
      username: 'u',
      password: '',
    });
    assert.throws(
      () => credentialsOf('qc', { usernameEnv: 'T5_USER', passwordEnv: 'T5_PASS' }),
      /Set T5_USER and T5_PASS/
    );
    delete process.env.T5_USER;
  });
});
