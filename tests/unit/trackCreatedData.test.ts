import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, describe, it, mock } from 'node:test';

import * as roleCredentials from '../helpers/auth/roleCredentials';
import { TestDataSeedClient } from '../helpers/test-data-seed/client';
import { clearAllPendingRecords, readAllPendingRecords } from '../helpers/test-data-seed/ledger';
import { createInterpolationContext, interpolateValue } from '../helpers/test-data-seed/paths';
import { buildTestTag, ensureRunId, setCurrentTestCase, testCaseIdOf } from '../helpers/test-data-seed/testTag';
import { HttpMethod, TestDataSeedConfig } from '../helpers/test-data-seed/types';
import TestDataSeedHelper from '../helpers/test-data-seed.helper';

const LEDGER_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'track-ledger-'));
process.env.TEST_DATA_SEED_LEDGER_DIR = LEDGER_DIR;
after(() => fs.rmSync(LEDGER_DIR, { recursive: true, force: true }));

const saved = { TEST_RUN_ID: process.env.TEST_RUN_ID, argv: [...process.argv] };
afterEach(() => {
  setCurrentTestCase(undefined);
  if (saved.TEST_RUN_ID === undefined) delete process.env.TEST_RUN_ID;
  else process.env.TEST_RUN_ID = saved.TEST_RUN_ID;
  process.argv = [...saved.argv];
  mock.restoreAll();
  clearAllPendingRecords();
});

describe('{{testTag}}', () => {
  it('reads the TC id from the tag, else from the title, else none', () => {
    assert.equal(testCaseIdOf({ tags: ['@smoke', '@TC-LEAVE-102-001'] }), 'TC-LEAVE-102-001');
    assert.equal(testCaseIdOf({ title: 'TC-X-1: do it @TC-X-1 @smoke' }), 'TC-X-1');
    assert.equal(testCaseIdOf({ tags: ['@smoke'], title: 'TC-X-2: no TC tag @smoke' }), 'TC-X-2');
    assert.equal(testCaseIdOf({ tags: ['@smoke'], title: 'plain' }), undefined);
  });

  it('is <runId>-w<slot>-<TC-ID>', () => {
    process.env.TEST_RUN_ID = 'run42';
    setCurrentTestCase('TC-LEAVE-102-001');
    assert.equal(buildTestTag(), 'run42-w0-TC-LEAVE-102-001');
  });

  it('uses the worker slot, so two workers never share a tag', () => {
    process.env.TEST_RUN_ID = 'run42';
    setCurrentTestCase('TC-A-1');
    process.argv = [...saved.argv, '--child', '3.responsive:chromium'];
    assert.equal(buildTestTag(), 'run42-w2-TC-A-1');
  });

  it('falls back to no-tc without a TC id and keeps only safe characters', () => {
    process.env.TEST_RUN_ID = 'ci run/7';
    assert.equal(buildTestTag(), 'ci-run-7-w0-no-tc');
  });

  it('one run id per process, published in TEST_RUN_ID for children to inherit', () => {
    delete process.env.TEST_RUN_ID;
    const first = ensureRunId();
    assert.equal(process.env.TEST_RUN_ID, first);
    assert.equal(ensureRunId(), first);
  });

  it('fills every field of one payload with the same tag', () => {
    process.env.TEST_RUN_ID = 'r1';
    setCurrentTestCase('TC-B-2');
    const payload = interpolateValue(
      { name: 'N {{testTag}}', sku: 's-{{testTag}}', status: 'draft' },
      createInterpolationContext()
    );
    assert.deepEqual(payload, { name: 'N r1-w0-TC-B-2', sku: 's-r1-w0-TC-B-2', status: 'draft' });
  });

  it('grabTestTag returns the same value the placeholder uses, and changes with the slot', async () => {
    process.env.TEST_RUN_ID = 'r9';
    setCurrentTestCase('TC-GRAB-1');
    const grab = TestDataSeedHelper.prototype.grabTestTag;
    const inPayload = interpolateValue('{{testTag}}', createInterpolationContext());
    assert.equal(await grab.call({}), inPayload);
    assert.equal(await grab.call({}), 'r9-w0-TC-GRAB-1');
    process.argv = [...saved.argv, '--child', '2.responsive:chromium'];
    assert.equal(await grab.call({}), 'r9-w1-TC-GRAB-1');
  });

  it('the helper hook sets the TC id before each test', () => {
    process.env.TEST_RUN_ID = 'r1';
    const fakeThis = { getClient: () => ({ clearTracked: () => undefined }) };
    TestDataSeedHelper.prototype._before.call(fakeThis, { tags: ['@TC-HOOK-1'] });
    assert.equal(buildTestTag(), 'r1-w0-TC-HOOK-1');
  });
});

function config(over: Partial<TestDataSeedConfig> = {}): TestDataSeedConfig {
  return {
    enabled: true,
    autoCleanup: true,
    apiAuth: {
      mode: 'login-token',
      loginRole: 'qc',
      tokenJsonPath: 'token',
      loginBody: { emailField: 'email', passwordField: 'password' },
    },
    bootstrapEntities: [],
    entities: {
      product: {
        idJsonPath: 'id',
        create: { method: 'POST', path: '/p' },
        delete: { method: 'DELETE', path: '/p/{id}' },
      },
      noDelete: { idJsonPath: 'id', create: { method: 'POST', path: '/n' } },
      owned: {
        idJsonPath: 'id',
        authRole: 'admin',
        create: { method: 'POST', path: '/o' },
        delete: { method: 'DELETE', path: '/o/{id}' },
      },
    },
    ...over,
  };
}

function recorder() {
  const deletes: { path: string; auth?: string }[] = [];
  const executor = async (method: HttpMethod, p: string, body?: unknown, headers?: Record<string, string>) => {
    if (p === '/api/auth/login')
      return { status: 200, body: { token: `tok-${(body as { email: string }).email}` }, headers: new Headers() };
    if (method === 'DELETE') deletes.push({ path: p, auth: headers?.Authorization });
    return { status: 204, body: null, headers: new Headers() };
  };
  return { executor, deletes };
}

function asAccount(map: Record<string, { usernameEnv: string; passwordEnv: string }>) {
  mock.method(roleCredentials, 'getRoleAccount', (role: string) => ({ roleKey: role, ...map[role] }));
  mock.method(roleCredentials, 'credentialsOf', (_r: string, a: { usernameEnv: string }) => ({
    username: a.usernameEnv,
    password: 'pw',
  }));
}

describe('trackCreatedData (records created outside seedTestData)', () => {
  const qc2 = { usernameEnv: 'QC_2_EMAIL', passwordEnv: 'QC_2_PASSWORD' };
  const adm = { usernameEnv: 'ADM_EMAIL', passwordEnv: 'ADM_PASSWORD' };

  it('tracks the record with this worker account, puts it in the ledger and deletes it at cleanup', async () => {
    asAccount({ qc: qc2, admin: adm });
    const { executor, deletes } = recorder();
    const client = new TestDataSeedClient(config(), { executor });

    const record = client.trackCreated('product', '77');
    assert.deepEqual(record, { entityKey: 'product', id: '77', scope: 'scenario', authRole: undefined, account: qc2 });
    assert.deepEqual(
      readAllPendingRecords().map((r) => r.id),
      ['77']
    );

    await client.cleanupTracked('scenario');
    assert.deepEqual(deletes, [{ path: '/p/77', auth: 'Bearer tok-QC_2_EMAIL' }]);
    assert.deepEqual(readAllPendingRecords(), []);
  });

  it('survives a crash: the ledger entry names the account, so another process deletes it with that account', async () => {
    asAccount({ qc: qc2, admin: adm });
    new TestDataSeedClient(config(), { executor: recorder().executor }).trackCreated('product', '78');
    const [orphan] = readAllPendingRecords();
    assert.deepEqual(orphan.account, qc2);

    // The cleaning process resolves to a different account.
    mock.restoreAll();
    asAccount({ qc: { usernameEnv: 'QC_1_EMAIL', passwordEnv: 'QC_1_PASSWORD' }, admin: adm });
    const { executor, deletes } = recorder();
    await new TestDataSeedClient(config(), { executor }).deleteEntity(
      orphan.entityKey,
      orphan.id,
      orphan.authRole,
      orphan.account
    );
    assert.equal(deletes[0].auth, 'Bearer tok-QC_2_EMAIL');
  });

  it("honours authRole (option or the entity's) and scope", () => {
    asAccount({ qc: qc2, admin: adm });
    const client = new TestDataSeedClient(config(), { executor: recorder().executor });
    assert.deepEqual(client.trackCreated('owned', '1').account, adm);
    assert.deepEqual(client.trackCreated('product', '2', { authRole: 'admin', scope: 'suite' }), {
      entityKey: 'product',
      id: '2',
      scope: 'suite',
      authRole: 'admin',
      account: adm,
    });
  });

  it('records no account when the seed API needs no login', () => {
    const client = new TestDataSeedClient(config({ apiAuth: { mode: 'none' } }), { executor: recorder().executor });
    assert.equal(client.trackCreated('product', '3').account, undefined);
  });

  it('rejects an unknown entity and a disabled seed; an entity without delete is tracked but not ledgered', () => {
    asAccount({ qc: qc2, admin: adm });
    const client = new TestDataSeedClient(config(), { executor: recorder().executor });
    assert.throws(() => client.trackCreated('ghost', '1'), /unknown entity "ghost"/);
    assert.throws(() => new TestDataSeedClient(config({ enabled: false })).trackCreated('product', '1'), /disabled/);
    client.trackCreated('noDelete', '9');
    assert.equal(client.getTrackedRecords().length, 1);
    assert.deepEqual(readAllPendingRecords(), []);
  });
});
