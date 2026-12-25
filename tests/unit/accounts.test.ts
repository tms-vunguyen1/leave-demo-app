import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  accountIndexForSlot,
  normalizeRoleAccounts,
  pickAccount,
  readAccountAssignment,
  readAccountSlice,
  resolveForRunner,
  resolveRoleAccount,
  validateAuthRoles,
  sliceAccounts,
} from '../helpers/auth/accounts';

const acc = (n: number) => ({ usernameEnv: `U${n}`, passwordEnv: `P${n}` });
const list = (n: number) => Array.from({ length: n }, (_, i) => acc(i + 1));

describe('normalizeRoleAccounts', () => {
  it('turns the legacy pair into a one-account list', () => {
    assert.deepEqual(normalizeRoleAccounts('admin', { usernameEnv: 'A', passwordEnv: 'B' }), [
      { usernameEnv: 'A', passwordEnv: 'B' },
    ]);
  });
  it('reads accounts[] in declared order', () => {
    assert.deepEqual(normalizeRoleAccounts('qc', { accounts: list(2) }), list(2));
  });
  it('rejects 0 accounts', () => {
    assert.throws(() => normalizeRoleAccounts('qc', { accounts: [] }), /empty accounts list/);
  });
  it('rejects pair + accounts together', () => {
    assert.throws(
      () => normalizeRoleAccounts('qc', { usernameEnv: 'A', passwordEnv: 'B', accounts: list(1) }),
      /both usernameEnv\/passwordEnv and accounts/
    );
  });
  it('rejects a role with nothing or half a pair', () => {
    assert.throws(() => normalizeRoleAccounts('qc', {}), /needs both usernameEnv and passwordEnv/);
    assert.throws(() => normalizeRoleAccounts('qc', { usernameEnv: 'A' }), /needs both/);
  });
  it('rejects an incomplete entry inside accounts[]', () => {
    assert.throws(() => normalizeRoleAccounts('qc', { accounts: [{ usernameEnv: 'A' } as never] }), /accounts\[0\]/);
  });
});

describe('readAccountSlice', () => {
  it('defaults to one slice when unset', () => {
    assert.deepEqual(readAccountSlice({}), { index: 0, total: 1 });
  });
  it('reads index and total', () => {
    assert.deepEqual(readAccountSlice({ ACCOUNT_SLICE_INDEX: '1', ACCOUNT_SLICE_TOTAL: '3' }), { index: 1, total: 3 });
  });
  it('fails when TOTAL > 1 and INDEX is missing', () => {
    assert.throws(() => readAccountSlice({ ACCOUNT_SLICE_TOTAL: '2' }), /ACCOUNT_SLICE_INDEX is not set/);
  });
  it('fails on index outside range, non-numbers and TOTAL 0', () => {
    assert.throws(() => readAccountSlice({ ACCOUNT_SLICE_INDEX: '2', ACCOUNT_SLICE_TOTAL: '2' }), /outside 0\.\.1/);
    assert.throws(
      () => readAccountSlice({ ACCOUNT_SLICE_INDEX: 'x', ACCOUNT_SLICE_TOTAL: '2' }),
      /non-negative integer/
    );
    assert.throws(() => readAccountSlice({ ACCOUNT_SLICE_TOTAL: '0' }), /at least 1/);
  });
  it('lets INDEX alone through when TOTAL is unset (only slice 0 is valid)', () => {
    assert.deepEqual(readAccountSlice({ ACCOUNT_SLICE_INDEX: '0' }), { index: 0, total: 1 });
    assert.throws(() => readAccountSlice({ ACCOUNT_SLICE_INDEX: '1' }), /outside/);
  });
});

describe('sliceAccounts', () => {
  const names = (a: { usernameEnv: string }[]) => a.map((x) => x.usernameEnv);
  it('is the whole list for one slice', () => {
    assert.deepEqual(names(sliceAccounts(list(3), { index: 0, total: 1 })), ['U1', 'U2', 'U3']);
  });
  it('splits evenly', () => {
    assert.deepEqual(names(sliceAccounts(list(4), { index: 0, total: 2 })), ['U1', 'U2']);
    assert.deepEqual(names(sliceAccounts(list(4), { index: 1, total: 2 })), ['U3', 'U4']);
  });
  it('gives the extra accounts to the first slices when not divisible, with no overlap or loss', () => {
    const slices = [0, 1, 2].map((index) => names(sliceAccounts(list(7), { index, total: 3 })));
    assert.deepEqual(slices, [
      ['U1', 'U2', 'U3'],
      ['U4', 'U5'],
      ['U6', 'U7'],
    ]);
  });
  it('returns empty slices when accounts < slices', () => {
    assert.deepEqual(names(sliceAccounts(list(1), { index: 0, total: 3 })), ['U1']);
    assert.deepEqual(sliceAccounts(list(1), { index: 2, total: 3 }), []);
  });
  it('returns empty for 0 accounts', () => {
    assert.deepEqual(sliceAccounts([], { index: 0, total: 1 }), []);
  });
});

describe('pickAccount', () => {
  it('picks by slot', () => {
    assert.equal(pickAccount('qc', list(3), 2).usernameEnv, 'U3');
  });
  it('is exactly enough: 3 accounts, slots 0..2 work, slot 3 throws', () => {
    assert.doesNotThrow(() => pickAccount('qc', list(3), 2));
    assert.throws(() => pickAccount('qc', list(3), 3), /Role "qc" has 3 account\(s\).*needs 4/);
  });
  it('has surplus accounts untouched', () => {
    assert.equal(pickAccount('qc', list(5), 0).usernameEnv, 'U1');
  });
  it('throws for 0 accounts and never wraps around', () => {
    assert.throws(() => pickAccount('qc', [], 0), /has 0 account/);
  });
  it('error names role, have, need and the remedies', () => {
    assert.throws(
      () => pickAccount('qc', list(3), 3),
      (e: Error) =>
        ['qc', '3', '4', 'project.config.yaml', '.env', 'fewer workers', 'sharedAccount'].every((p) =>
          e.message.includes(p)
        )
    );
  });
});

describe('resolveRoleAccount', () => {
  it('legacy pair behaves as before: every worker and slice gets that one account', () => {
    const role = { usernameEnv: 'A', passwordEnv: 'B' };
    assert.equal(resolveRoleAccount('admin', role, 0).usernameEnv, 'A');
    assert.equal(resolveRoleAccount('admin', role, 3, { index: 2, total: 3 }).usernameEnv, 'A');
  });
  it('accounts[] without sharedAccount still fails past the end of the list', () => {
    assert.throws(() => resolveRoleAccount('qc', { accounts: list(1) }, 1), /has 1 account/);
  });
  it('sharedAccount always returns the first account, any slot or slice', () => {
    const role = { sharedAccount: true, accounts: list(3) };
    assert.equal(resolveRoleAccount('admin', role, 5, { index: 2, total: 3 }).usernameEnv, 'U1');
  });
  it('slot is relative to the slice', () => {
    const role = { accounts: list(4) };
    assert.equal(resolveRoleAccount('qc', role, 1, { index: 1, total: 2 }).usernameEnv, 'U4');
    assert.throws(() => resolveRoleAccount('qc', role, 2, { index: 1, total: 2 }), /has 2 account/);
  });
  it('returns the env names of the chosen account', () => {
    const a = resolveRoleAccount('qc', { accounts: [acc(1), acc(2)] }, 1);
    assert.deepEqual(a, { roleKey: 'qc', usernameEnv: 'U2', passwordEnv: 'P2' });
  });
});

describe('account assignment (role → slots in account order)', () => {
  it('reads it from ACCOUNT_SLOT_ASSIGNMENT, empty when unset, error when malformed', () => {
    assert.deepEqual(readAccountAssignment({}), {});
    assert.deepEqual(readAccountAssignment({ ACCOUNT_SLOT_ASSIGNMENT: '{"qc":[0,3]}' }), { qc: [0, 3] });
    assert.throws(() => readAccountAssignment({ ACCOUNT_SLOT_ASSIGNMENT: 'nope' }), /not valid JSON/);
    assert.throws(() => readAccountAssignment({ ACCOUNT_SLOT_ASSIGNMENT: '{"qc":1}' }), /not valid JSON/);
  });
  it('slot position in the role list is the account index; unknown role falls back to the slot', () => {
    assert.equal(accountIndexForSlot('qc', 3, { qc: [0, 3] }), 1);
    assert.equal(accountIndexForSlot('qc', 2, {}), 2);
    assert.equal(accountIndexForSlot('qc', 2, { admin: [0] }), 2);
  });
  it('stops when a role has a plan but not this slot (untagged test)', () => {
    assert.throws(() => accountIndexForSlot('qc', 2, { qc: [0, 3] }), /@role-qc/);
  });
  it('resolveRoleAccount gives worker slot 3 the first account of a role only slot 3 uses', () => {
    assert.equal(resolveRoleAccount('admin', { accounts: list(1) }, 3, undefined, { admin: [3] }).usernameEnv, 'U1');
  });
});

describe('validateAuthRoles (shape only, never values)', () => {
  it('accepts accounts[], the legacy pair and a sharedAccount role', () => {
    const r = validateAuthRoles({
      qc: { accounts: list(2) },
      admin: { usernameEnv: 'ADM_E', passwordEnv: 'ADM_P' },
      ops: { sharedAccount: true, accounts: [acc(7)] },
    });
    assert.deepEqual(r, { errors: [], warnings: [] });
  });
  it('reports malformed declarations as errors', () => {
    const { errors } = validateAuthRoles({
      a: {},
      b: { accounts: [] },
      c: { usernameEnv: 'X', passwordEnv: 'Y', accounts: list(1) },
    });
    assert.equal(errors.length, 3);
  });
  it('rejects invalid env var names', () => {
    const { errors } = validateAuthRoles({ qc: { accounts: [{ usernameEnv: 'bad name', passwordEnv: 'P1' }] } });
    assert.match(errors[0], /"bad name" is not a valid environment variable name/);
  });
  it('rejects the same variable used by two accounts of one role', () => {
    const { errors } = validateAuthRoles({ qc: { accounts: [acc(1), { usernameEnv: 'U1', passwordEnv: 'P2' }] } });
    assert.match(errors[0], /U1 is used by more than one account/);
  });
  it('only warns when a variable is shared between roles or extra shared accounts are ignored', () => {
    const r = validateAuthRoles({
      a: { accounts: [acc(1)] },
      b: { accounts: [acc(1)] },
      c: { sharedAccount: true, accounts: list(3) },
    });
    assert.deepEqual(r.errors, []);
    assert.ok(r.warnings.some((w) => /roles "a" and "b"/.test(w)));
    assert.ok(r.warnings.some((w) => /ignored/.test(w)));
  });
});

describe('resolveForRunner', () => {
  const role = { accounts: list(3) };
  const one = { index: 0, total: 1 };
  it('a worker takes the account at its position in the role plan', () => {
    assert.equal(resolveForRunner('qc', role, { kind: 'workers', slot: 3 }, one, { qc: [1, 3] }).usernameEnv, 'U2');
  });
  it('the parent process (kind single) ignores the plan and takes the first account', () => {
    assert.equal(resolveForRunner('qc', role, { kind: 'single', slot: 0 }, one, { qc: [1, 2, 3] }).usernameEnv, 'U1');
  });
  it('a run-multiple child uses the plan too', () => {
    assert.equal(
      resolveForRunner('qc', role, { kind: 'multiple-child', slot: 2 }, one, { qc: [0, 1, 2] }).usernameEnv,
      'U3'
    );
  });
});
