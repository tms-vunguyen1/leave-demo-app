/**
 * The Account of a bug report is the account the run used: the Allure parameter `account (<role>)` written for
 * each TC when a role has several accounts (auth.roles.<role>.accounts), else the role's only account.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.resolve(__dirname, '..', '..');

describe('bug report Account', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildDraft } = require(path.join(ROOT, 'scripts', 'bug-report.js'));
  const base = {
    fact: { id: 'TC-X-001', name: 'TC-X-001: approve', feature: 'Role: manager · Leave — Approval', run: {} },
    entry: { basis: {} },
    stamp: 's',
    tags: ['role-manager'],
  };
  const twoAccounts = {
    manager: {
      accounts: [
        { usernameEnv: 'T_MGR_1', passwordEnv: 'P1' },
        { usernameEnv: 'T_MGR_2', passwordEnv: 'P2' },
      ],
    },
  };
  const account = (extra: object): string => buildDraft({ ...base, ...extra }).fields.testData.account;

  it('uses the account the run recorded, not the first one', () => {
    process.env.T_MGR_1 = 'm1@x.test';
    process.env.T_MGR_2 = 'm2@x.test';
    assert.match(
      account({ roles: twoAccounts, accounts: { manager: 'T_MGR_2' } }),
      /^m2@x\.test \(account T_MGR_2 used/
    );
  });

  it('marks it unverified when several accounts exist and the run recorded none', () => {
    assert.match(account({ roles: twoAccounts }), /^\[Unverified: role "manager" has 2 accounts/);
  });

  it('a single declared account or the legacy pair still resolves from config', () => {
    process.env.T_MGR_1 = 'm1@x.test';
    const one = { manager: { accounts: [{ usernameEnv: 'T_MGR_1', passwordEnv: 'P1' }] } };
    assert.match(account({ roles: one }), /^m1@x\.test \(from the \.env/);
    assert.match(account({ roles: { manager: { usernameEnv: 'T_MGR_1' } } }), /^m1@x\.test \(from the \.env/);
  });
});
