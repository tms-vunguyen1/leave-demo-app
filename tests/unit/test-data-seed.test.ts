import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it, mock } from 'node:test';

import container from 'codeceptjs/lib/container';
import RESTHelper from 'codeceptjs/lib/helper/REST';

import APIHelper from '../helpers/api.helper';
import * as roleCredentials from '../helpers/auth/roleCredentials';
import { publishSeededFixturesToAllure } from '../helpers/test-data-seed/allureEnvironment';
import { TestDataSeedClient } from '../helpers/test-data-seed/client';
import { createCodeceptSeedExecutor } from '../helpers/test-data-seed/codeceptExecutor';
import {
  clearAllPendingRecords,
  readAllPendingRecords,
  readPendingLedgerFiles,
} from '../helpers/test-data-seed/ledger';
import { buildCookieHeader, interpolateValue } from '../helpers/test-data-seed/paths';
import { HttpMethod, TestDataSeedConfig } from '../helpers/test-data-seed/types';
import { validateTestDataSeedConfig } from '../helpers/test-data-seed/validation';

// Keep the crash ledger out of the real orphan list while self-testing.
const LEDGER_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-ledger-'));
process.env.TEST_DATA_SEED_LEDGER_DIR = LEDGER_DIR;
process.env.TEST_USER_EMAIL = process.env.TEST_USER_EMAIL || 'qc@example.com';
process.env.TEST_USER_PASSWORD = process.env.TEST_USER_PASSWORD || 'qc-pass';

after(() => fs.rmSync(LEDGER_DIR, { recursive: true, force: true }));

interface RecordedCall {
  method: string;
  path: string;
  body?: Record<string, unknown>;
  headers?: Record<string, string>;
}

function makeConfig(overrides: Partial<TestDataSeedConfig> = {}): TestDataSeedConfig {
  return {
    enabled: true,
    autoCleanup: true,
    apiAuth: {
      mode: 'login-token',
      loginRole: 'qc',
      tokenJsonPath: 'data.token',
      loginBody: { emailField: 'email', passwordField: 'password' },
    },
    bootstrapEntities: [],
    entities: {
      product: {
        fixtureKey: 'product',
        idJsonPath: 'data.id',
        create: { method: 'POST', path: '/api/products' },
        delete: { method: 'DELETE', path: '/api/products/{id}' },
      },
      patched: {
        fixtureKey: 'product',
        idJsonPath: 'data.id',
        create: { method: 'PATCH', path: '/api/patched' },
        delete: { method: 'DELETE', path: '/api/patched/{id}' },
      },
      headerId: {
        fixtureKey: 'product',
        idHeader: 'location',
        create: { method: 'POST', path: '/api/header-id' },
        delete: { method: 'DELETE', path: '/api/header-id/{id}' },
      },
      noDelete: {
        fixtureKey: 'product',
        idJsonPath: 'data.id',
        create: { method: 'POST', path: '/api/no-delete' },
      },
    },
    ...overrides,
  };
}

function stubExecutor(options: { deleteStatus?: (id: string) => number; createStatus?: () => number } = {}) {
  const calls: RecordedCall[] = [];
  let seq = 0;

  const executor = async (method: HttpMethod, path: string, body?: unknown, headers?: Record<string, string>) => {
    calls.push({ method, path, body: body as Record<string, unknown>, headers });

    if (path === '/api/auth/login') {
      return { status: 200, body: { data: { token: 'tok' } }, headers: new Headers() };
    }
    if (method === 'DELETE') {
      const id = path.split('/').pop() as string;
      return { status: options.deleteStatus ? options.deleteStatus(id) : 204, body: null, headers: new Headers() };
    }
    if (path === '/api/header-id') {
      const headerMap = new Headers();
      headerMap.set('location', '/api/header-id/77');
      return { status: 201, body: null, headers: headerMap };
    }
    return {
      status: options.createStatus ? options.createStatus() : 201,
      body: { data: { id: `id-${++seq}` } },
      headers: new Headers(),
    };
  };

  return { calls, executor, logins: () => calls.filter((call) => call.path === '/api/auth/login') };
}

describe('TestDataSeedClient', () => {
  it('refuses to seed while testDataSeed is disabled', async () => {
    const { executor, calls } = stubExecutor();
    const client = new TestDataSeedClient(makeConfig({ enabled: false }), { executor });

    await assert.rejects(() => client.seedEntity('product'), /testDataSeed is disabled/);
    assert.equal(calls.length, 0, 'no HTTP call must be made while disabled');
  });

  it('logs in once per role for a burst of seeds and deletes', async () => {
    const stub = stubExecutor();
    const client = new TestDataSeedClient(makeConfig(), { executor: stub.executor });

    await client.seedEntity('product');
    await client.seedEntity('product');
    await client.cleanupTracked();

    assert.equal(stub.logins().length, 1);
  });

  it('shares a single in-flight login between concurrent seeds', async () => {
    const stub = stubExecutor();
    const client = new TestDataSeedClient(makeConfig(), { executor: stub.executor });

    await Promise.all([client.seedEntity('product'), client.seedEntity('product')]);

    assert.equal(stub.logins().length, 1);
  });

  it('re-logs in once and retries after a 401', async () => {
    const calls: RecordedCall[] = [];
    let firstDelete = true;
    const executor = async (method: HttpMethod, path: string, body?: unknown) => {
      calls.push({ method, path, body: body as Record<string, unknown> });
      if (path === '/api/auth/login') return { status: 200, body: { data: { token: 'tok' } }, headers: new Headers() };
      if (method === 'DELETE' && firstDelete) {
        firstDelete = false;
        return { status: 401, body: null, headers: new Headers() };
      }
      if (method === 'DELETE') return { status: 204, body: null, headers: new Headers() };
      return { status: 201, body: { data: { id: 'id-1' } }, headers: new Headers() };
    };

    const client = new TestDataSeedClient(makeConfig(), { executor });
    await client.seedEntity('product');
    await client.deleteEntity('product', 'id-1');

    assert.equal(
      calls.filter((call) => call.path === '/api/auth/login').length,
      2,
      'expired token triggers one re-login'
    );
    assert.equal(calls.filter((call) => call.method === 'DELETE').length, 2, 'delete is retried once');
  });

  /** project.config.yaml ships a single example role; these two tests need two. */
  function withTwoRoles() {
    mock.method(roleCredentials, 'getRoleAccount', (role: string) => ({
      roleKey: role,
      usernameEnv: `${role.toUpperCase()}_USER`,
      passwordEnv: `${role.toUpperCase()}_PASS`,
    }));
    mock.method(roleCredentials, 'credentialsOf', (role: string) => ({
      username: `${role}@example.com`,
      password: `${role}-pass`,
    }));
  }

  after(() => mock.restoreAll());

  it("keeps each role's token separate when two roles seed concurrently", async () => {
    withTwoRoles();
    const calls: RecordedCall[] = [];
    const executor = async (method: HttpMethod, path: string, body?: unknown, headers?: Record<string, string>) => {
      calls.push({ method, path, headers });
      if (path === '/api/auth/login') {
        const role = (body as { email: string }).email === 'admin@example.com' ? 'admin' : 'qc';
        // qc logs in slower, so the two seeds interleave.
        await new Promise((resolve) => setTimeout(resolve, role === 'admin' ? 5 : 40));
        return { status: 200, body: { data: { token: `tok-${role}` } }, headers: new Headers() };
      }
      return { status: 201, body: { data: { id: 'id-1' } }, headers: new Headers() };
    };

    const config = makeConfig();
    config.entities.product.authRole = 'qc';
    config.entities.patched.authRole = 'admin';
    const client = new TestDataSeedClient(config, { executor });

    await Promise.all([client.seedEntity('product'), client.seedEntity('patched')]);

    assert.equal(calls.find((call) => call.path === '/api/products')?.headers?.Authorization, 'Bearer tok-qc');
    assert.equal(calls.find((call) => call.path === '/api/patched')?.headers?.Authorization, 'Bearer tok-admin');
  });

  it('retries a 401 with the role that made the request, not whoever logged in last', async () => {
    withTwoRoles();
    const calls: RecordedCall[] = [];
    let productAttempts = 0;
    const executor = async (method: HttpMethod, path: string, body?: unknown, headers?: Record<string, string>) => {
      calls.push({ method, path, headers });
      if (path === '/api/auth/login') {
        const role = (body as { email: string }).email === 'admin@example.com' ? 'admin' : 'qc';
        return { status: 200, body: { data: { token: `tok-${role}` } }, headers: new Headers() };
      }
      if (path === '/api/products') {
        productAttempts += 1;
        if (productAttempts === 1) {
          // Expired token; while this is in flight the other role seeds too.
          await new Promise((resolve) => setTimeout(resolve, 30));
          return { status: 401, body: null, headers: new Headers() };
        }
      }
      return { status: 201, body: { data: { id: 'id-1' } }, headers: new Headers() };
    };

    const config = makeConfig();
    config.entities.product.authRole = 'qc';
    config.entities.patched.authRole = 'admin';
    const client = new TestDataSeedClient(config, { executor });

    await Promise.all([
      client.seedEntity('product'),
      new Promise((resolve) => setTimeout(resolve, 10)).then(() => client.seedEntity('patched')),
    ]);

    const productCalls = calls.filter((call) => call.path === '/api/products');
    assert.equal(productCalls.length, 2, 'the 401 is retried once');
    assert.equal(productCalls[1].headers?.Authorization, 'Bearer tok-qc', 'the retry keeps the original role');
  });

  it('sends PATCH as PATCH through the CodeceptJS executor', async () => {
    const seen: string[] = [];
    const rest = {
      sendGetRequest: async () => ({ status: 200 }),
      sendPostRequest: async () => {
        seen.push('POST');
        return { status: 201, data: { data: { id: 'x' } } };
      },
      sendPutRequest: async () => {
        seen.push('PUT');
        return { status: 200, data: { data: { id: 'x' } } };
      },
      sendPatchRequest: async () => {
        seen.push('PATCH');
        return { status: 200, data: { data: { id: 'x' } } };
      },
      sendDeleteRequest: async () => {
        seen.push('DELETE');
        return { status: 204 };
      },
    };

    const config = makeConfig();
    config.apiAuth = { mode: 'none' };
    const client = new TestDataSeedClient(config, { executor: createCodeceptSeedExecutor(rest) });
    await client.seedEntity('patched');

    assert.deepEqual(seen, ['PATCH']);
  });

  it('sends the session cookie on every request in login-cookie mode', async () => {
    const calls: RecordedCall[] = [];
    const executor = async (method: HttpMethod, path: string, body?: unknown, headers?: Record<string, string>) => {
      calls.push({ method, path, headers });
      if (path === '/api/auth/login') {
        const headerMap = new Headers();
        headerMap.append('set-cookie', 'session=abc; Path=/; Expires=Wed, 21 Oct 2026 07:28:00 GMT; HttpOnly');
        headerMap.append('set-cookie', 'csrf=zzz; Path=/');
        return { status: 200, body: {}, headers: headerMap };
      }
      return { status: 201, body: { data: { id: 'id-1' } }, headers: new Headers() };
    };

    const config = makeConfig();
    config.apiAuth = { mode: 'login-cookie', loginRole: 'qc' };
    const client = new TestDataSeedClient(config, { executor });
    await client.seedEntity('product');

    const create = calls.find((call) => call.path === '/api/products');
    assert.equal(create?.headers?.Cookie, 'session=abc; csrf=zzz');
  });

  it('reads the created id from a response header when the body has none', async () => {
    const stub = stubExecutor();
    const client = new TestDataSeedClient(makeConfig(), { executor: stub.executor });

    const { id } = await client.seedEntity('headerId');

    assert.equal(id, '77');
  });

  it('deletes each record as the role that created it', async () => {
    const stub = stubExecutor();
    const config = makeConfig();
    config.entities.product.authRole = 'qc';
    const client = new TestDataSeedClient(config, { executor: stub.executor });

    await client.seedEntity('product');
    assert.equal(client.getTrackedRecords()[0].authRole, 'qc');

    await client.cleanupTracked();
    const del = stub.calls.find((call) => call.method === 'DELETE');
    assert.equal(del?.headers?.Authorization, 'Bearer tok');
  });

  it('reports a clear error for an entity without a delete endpoint', async () => {
    const stub = stubExecutor();
    const client = new TestDataSeedClient(makeConfig(), { executor: stub.executor });

    await assert.rejects(() => client.deleteEntity('noDelete', '1'), /has no delete endpoint/);
  });

  it('keeps cleaning after a failed delete and empties the tracking list', async () => {
    const stub = stubExecutor({ deleteStatus: (id) => (id === 'id-2' ? 500 : id === 'id-3' ? 404 : 204) });
    const client = new TestDataSeedClient(makeConfig(), { executor: stub.executor });

    await client.seedEntity('product');
    await client.seedEntity('product');
    await client.seedEntity('product');
    await client.cleanupTracked();

    assert.equal(stub.calls.filter((call) => call.method === 'DELETE').length, 3);
    assert.equal(client.getTrackedRecords().length, 0);
  });

  it('cleans one scope without touching the others', async () => {
    const stub = stubExecutor();
    const client = new TestDataSeedClient(makeConfig(), { executor: stub.executor });

    await client.seedEntity('product', {}, { scope: 'scenario' });
    await client.seedEntity('product', {}, { scope: 'suite' });
    await client.seedEntity('product', {}, { scope: 'run' });
    await client.cleanupTracked('scenario');

    assert.deepEqual(
      client.getTrackedRecords().map((record) => record.scope),
      ['suite', 'run']
    );
  });
});

describe('seed account identity (several accounts per role)', () => {
  const acct = (n: number) => ({ usernameEnv: `QC_${n}_EMAIL`, passwordEnv: `QC_${n}_PASSWORD` });
  /** The process resolves to `current`; credentials are derived from whatever account is asked for. */
  function withCurrentAccount(current: { usernameEnv: string; passwordEnv: string }) {
    mock.method(roleCredentials, 'getRoleAccount', (role: string) => ({ roleKey: role, ...current }));
    mock.method(roleCredentials, 'credentialsOf', (_role: string, a: { usernameEnv: string }) => ({
      username: `user-of-${a.usernameEnv}`,
      password: `pw-of-${a.usernameEnv}`,
    }));
  }
  function recordingExecutor() {
    const loginsBy: string[] = [];
    const deletes: { path: string; auth?: string }[] = [];
    const executor = async (method: HttpMethod, path: string, body?: unknown, headers?: Record<string, string>) => {
      if (path === '/api/auth/login') {
        const user = (body as { email: string }).email;
        loginsBy.push(user);
        return { status: 200, body: { data: { token: `tok-${user}` } }, headers: new Headers() };
      }
      if (method === 'DELETE') {
        deletes.push({ path, auth: headers?.Authorization });
        return { status: 204, body: null, headers: new Headers() };
      }
      return { status: 201, body: { data: { id: 'id-1' } }, headers: new Headers() };
    };
    return { executor, loginsBy, deletes };
  }
  after(() => mock.restoreAll());

  it('stores the creating account (names only) on the tracked record and the ledger', async () => {
    mock.restoreAll();
    withCurrentAccount(acct(2));
    const { executor } = recordingExecutor();
    const client = new TestDataSeedClient(makeConfig(), { executor });
    const { account } = await client.seedEntity('product');
    assert.deepEqual(account, acct(2));
    assert.deepEqual(client.getTrackedRecords()[0].account, acct(2));
    const onDisk = JSON.stringify(readAllPendingRecords());
    assert.ok(onDisk.includes('QC_2_EMAIL'));
    assert.ok(!onDisk.includes('pw-of-'), 'no secret value reaches the ledger');
    clearAllPendingRecords();
  });

  it('cleanup deletes with the account that created the record, not the cleaning process account', async () => {
    mock.restoreAll();
    withCurrentAccount(acct(2));
    const seeding = recordingExecutor();
    const seeder = new TestDataSeedClient(makeConfig(), { executor: seeding.executor });
    await seeder.seedEntity('product');
    const [record] = seeder.getTrackedRecords();

    // A different process (parent on Ctrl-C, test:cleanup-orphans) resolves to account 1.
    mock.restoreAll();
    withCurrentAccount(acct(1));
    const cleaning = recordingExecutor();
    const cleaner = new TestDataSeedClient(makeConfig(), { executor: cleaning.executor });
    await cleaner.deleteEntity(record.entityKey, record.id, record.authRole, record.account);

    assert.deepEqual(cleaning.loginsBy, ['user-of-QC_2_EMAIL']);
    assert.equal(cleaning.deletes[0].auth, 'Bearer tok-user-of-QC_2_EMAIL');
    clearAllPendingRecords();
  });

  it('a record without an account (older ledger) falls back to the current process account', async () => {
    mock.restoreAll();
    withCurrentAccount(acct(1));
    const { executor, loginsBy } = recordingExecutor();
    const client = new TestDataSeedClient(makeConfig(), { executor });
    await client.deleteEntity('product', 'old-id', 'qc', undefined);
    assert.deepEqual(loginsBy, ['user-of-QC_1_EMAIL']);
  });

  it('keeps tokens of two accounts of one role apart', async () => {
    mock.restoreAll();
    const client = (n: number) => {
      withCurrentAccount(acct(n));
      const rec = recordingExecutor();
      return { rec, client: new TestDataSeedClient(makeConfig(), { executor: rec.executor }) };
    };
    const a = client(1);
    await a.client.seedEntity('product');
    const b = client(2);
    await b.client.seedEntity('product');
    assert.deepEqual(a.rec.loginsBy, ['user-of-QC_1_EMAIL']);
    assert.deepEqual(b.rec.loginsBy, ['user-of-QC_2_EMAIL']);
    clearAllPendingRecords();
  });

  it('reads a ledger record that has no account field (format before accounts)', () => {
    const dir = process.env.TEST_DATA_SEED_LEDGER_DIR as string;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, '999999-0.json'),
      JSON.stringify({
        owner: { pid: 999999, threadId: 0, startedAt: '' },
        records: [{ entityKey: 'product', id: '9', scope: 'scenario', authRole: 'qc' }],
      })
    );
    const [record] = readAllPendingRecords();
    assert.equal(record.account, undefined);
    assert.equal(record.id, '9');
    clearAllPendingRecords();
  });
});

describe('payload interpolation', () => {
  it('resolves each placeholder once per payload', () => {
    const out = interpolateValue({
      a: 'x-{{timestamp}}',
      b: 'y-{{timestamp}}',
      u1: '{{uuid}}',
      u2: '{{uuid}}',
    }) as Record<string, string>;

    assert.equal(out.a.slice(2), out.b.slice(2));
    assert.equal(out.u1, out.u2);
  });
});

describe('Set-Cookie parsing', () => {
  it('does not split on the comma inside Expires', () => {
    const headers = new Headers();
    headers.append('set-cookie', 'session=abc; Expires=Wed, 21 Oct 2026 07:28:00 GMT; Path=/');

    assert.equal(buildCookieHeader(headers), 'session=abc');
  });
});

describe('config validation', () => {
  it('passes a well-formed config', () => {
    const { errors } = validateTestDataSeedConfig(makeConfig(), ['qc']);
    assert.deepEqual(errors, []);
  });

  it('is a no-op while disabled', () => {
    const { errors, warnings } = validateTestDataSeedConfig(makeConfig({ enabled: false, entities: {} }), []);
    assert.deepEqual(errors, []);
    assert.deepEqual(warnings, []);
  });

  it('validates when TEST_DATA_SEED_ENABLED=true overrides enabled: false', () => {
    const previous = process.env.TEST_DATA_SEED_ENABLED;
    process.env.TEST_DATA_SEED_ENABLED = 'true';
    try {
      const { errors } = validateTestDataSeedConfig(makeConfig({ enabled: false, bootstrapEntities: ['ghost'] }), [
        'qc',
      ]);
      assert.ok(
        errors.some((error) => error.includes('ghost')),
        errors.join(' | ')
      );
    } finally {
      if (previous === undefined) {
        delete process.env.TEST_DATA_SEED_ENABLED;
      } else {
        process.env.TEST_DATA_SEED_ENABLED = previous;
      }
    }
  });

  it('rejects a delete path without the {id} placeholder', () => {
    const config = makeConfig();
    config.entities.product.delete = { method: 'DELETE', path: '/api/products' };

    const { errors } = validateTestDataSeedConfig(config, ['qc']);
    assert.ok(
      errors.some((error) => error.includes('{id}')),
      errors.join(' | ')
    );
  });

  it('rejects an entity with no id source', () => {
    const config = makeConfig();
    delete config.entities.product.idJsonPath;

    const { errors } = validateTestDataSeedConfig(config, ['qc']);
    assert.ok(
      errors.some((error) => error.includes('idJsonPath')),
      errors.join(' | ')
    );
  });

  it('rejects an unknown role and an unknown bootstrap entity', () => {
    const config = makeConfig({ bootstrapEntities: ['ghost'] });
    config.entities.product.authRole = 'nobody';

    const { errors } = validateTestDataSeedConfig(config, ['qc']);
    assert.ok(
      errors.some((error) => error.includes('nobody')),
      errors.join(' | ')
    );
    assert.ok(
      errors.some((error) => error.includes('ghost')),
      errors.join(' | ')
    );
  });

  it('warns when fixtureKey has no entry in seed.fixtures.ts', () => {
    const config = makeConfig();
    config.entities.product.fixtureKey = 'not-a-fixture';

    const { errors, warnings } = validateTestDataSeedConfig(config, ['qc'], ['product', 'order']);
    assert.deepEqual(errors, [], 'a missing fixture is a warning, not a hard failure');
    assert.ok(
      warnings.some((warning) => warning.includes('not-a-fixture')),
      warnings.join(' | ')
    );
  });

  it('warns when autoCleanup is on but an entity cannot be deleted', () => {
    const { warnings } = validateTestDataSeedConfig(makeConfig(), ['qc']);
    assert.ok(
      warnings.some((warning) => warning.includes('noDelete')),
      warnings.join(' | ')
    );
  });
});

describe('APIHelper auth isolation', () => {
  const sent: Array<Record<string, string>> = [];

  before(() => {
    container.append({
      helpers: {
        REST: {
          sendPostRequest: async (_url: string, _payload: object, headers: Record<string, string>) => {
            sent.push(headers);
            return { status: 201, data: { data: { id: 'id-1' } } };
          },
        },
      },
    });
  });

  it('keeps an explicit Authorization, and signs the rest with its own token', async () => {
    sent.length = 0;
    const apiHelper = new APIHelper({});
    // An unrelated @api step logged in as someone else earlier in the run.
    apiHelper.setToken('token-of-another-role');

    await apiHelper.sendPost('/api/products', {}, { Authorization: 'Bearer per-request' });
    assert.equal(sent.at(-1)?.Authorization, 'Bearer per-request', 'a caller identity must not be overwritten');

    await apiHelper.sendPost('/api/products', {});
    assert.equal(sent.at(-1)?.Authorization, 'Bearer token-of-another-role', 'otherwise the @api token applies');
  });

  it('is not on the seed path at all, so a seed never signs as an @api step', async () => {
    sent.length = 0;
    const apiHelper = new APIHelper({});
    apiHelper.setToken('token-of-another-role');

    // apiAuth.mode: none — the seed asks for no identity, and must get none. Were seeding routed
    // through APIHelper, its helper-wide token would be attached for the whole process.
    const config = makeConfig();
    config.apiAuth = { mode: 'none' };
    const rest = container.helpers('REST') as Parameters<typeof createCodeceptSeedExecutor>[0];
    const client = new TestDataSeedClient(config, { executor: createCodeceptSeedExecutor(rest) });
    await client.seedEntity('product');

    assert.equal(sent.at(-1)?.Authorization, undefined, 'an unauthenticated seed must stay unauthenticated');
    assert.equal(apiHelper.getToken(), 'token-of-another-role', 'and the @api token is left as it was');
  });
});

describe('crash ledger', () => {
  const isSameRecord = (entityKey: string, id: string) => (record: { entityKey: string; id: string }) =>
    record.entityKey === entityKey && record.id === id;

  it('records a seeded id and drops it again once deleted', async () => {
    clearAllPendingRecords();
    const stub = stubExecutor();
    const client = new TestDataSeedClient(makeConfig(), { executor: stub.executor });

    const { id } = await client.seedEntity('product');
    assert.ok(
      readAllPendingRecords().some(isSameRecord('product', id)),
      'a seeded record must be recoverable after a crash'
    );

    await client.cleanupTracked();
    assert.equal(
      readAllPendingRecords().some(isSameRecord('product', id)),
      false,
      'a deleted record must not be reported as an orphan'
    );
  });

  it('does not ledger a record that has no delete endpoint', async () => {
    clearAllPendingRecords();
    const stub = stubExecutor();
    const client = new TestDataSeedClient(makeConfig(), { executor: stub.executor });

    const { id } = await client.seedEntity('noDelete');

    assert.equal(
      readAllPendingRecords().some(isSameRecord('noDelete', id)),
      false,
      'an undeletable record would be reported as an orphan on every cleanup run, forever'
    );
    clearAllPendingRecords();
  });

  it('warns once per entity, not once per record, when cleanup cannot delete', async () => {
    const stub = stubExecutor();
    const client = new TestDataSeedClient(makeConfig(), { executor: stub.executor });
    await client.seedEntity('noDelete');
    await client.seedEntity('noDelete');
    await client.seedEntity('noDelete');

    const warnings: string[] = [];
    const original = console.warn;
    console.warn = (message: string) => warnings.push(message);
    try {
      await client.cleanupTracked();
    } finally {
      console.warn = original;
    }

    assert.equal(warnings.length, 1, warnings.join(' | '));
    assert.equal(stub.calls.filter((call) => call.method === 'DELETE').length, 0);
  });

  it('marks a dead run as orphaned and a live one as still running', async () => {
    clearAllPendingRecords();
    const dir = process.env.TEST_DATA_SEED_LEDGER_DIR as string;
    fs.mkdirSync(dir, { recursive: true });

    const write = (name: string, pid: number) =>
      fs.writeFileSync(
        path.join(dir, name),
        JSON.stringify({
          owner: { pid, threadId: 0, startedAt: new Date().toISOString() },
          records: [{ entityKey: 'product', id: `from-${pid}`, scope: 'scenario' }],
        }),
        'utf8'
      );

    // A pid that cannot exist, and this very process, which certainly does.
    write('dead.json', 999_999_999);
    write('alive.json', process.pid);

    const ledgers = readPendingLedgerFiles();
    const dead = ledgers.find((entry) => entry.owner.pid === 999_999_999);
    const alive = ledgers.find((entry) => entry.owner.pid === process.pid);

    assert.equal(dead?.ownerAlive, false, 'a finished run must be cleanable');
    assert.equal(alive?.ownerAlive, true, 'a run in progress must not be cleaned from under it');
    clearAllPendingRecords();
  });

  it('keeps a record that could not be deleted', async () => {
    clearAllPendingRecords();
    const stub = stubExecutor({ deleteStatus: () => 500 });
    const client = new TestDataSeedClient(makeConfig(), { executor: stub.executor });

    const { id } = await client.seedEntity('product');
    await client.cleanupTracked();

    assert.ok(
      readAllPendingRecords().some(isSameRecord('product', id)),
      'a failed delete stays in the ledger for npm run test:cleanup-orphans'
    );
    clearAllPendingRecords();
  });
});

describe('request timeout', () => {
  let server: http.Server;
  let baseUrl = '';

  before(async () => {
    server = http.createServer((_req, res) => {
      // Never responds — exercises the timeout path.
      void res;
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(() => server.close());

  it('aborts a hanging request instead of blocking the run', async () => {
    process.env.TEST_DATA_SEED_TIMEOUT_MS = '300';
    const config = makeConfig();
    config.apiAuth = { mode: 'none' };
    const client = new TestDataSeedClient(config, { apiBaseUrl: baseUrl });

    await assert.rejects(() => client.seedEntity('product'), /timed out after 300ms/);
    delete process.env.TEST_DATA_SEED_TIMEOUT_MS;
  });
});

describe('Allure environment', () => {
  const resultsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-allure-'));
  const file = path.join(resultsDir, 'environment.properties');
  const previous = process.env.ALLURE_RESULTS_DIR;

  before(() => {
    process.env.ALLURE_RESULTS_DIR = resultsDir;
  });

  after(() => {
    if (previous === undefined) {
      delete process.env.ALLURE_RESULTS_DIR;
    } else {
      process.env.ALLURE_RESULTS_DIR = previous;
    }
    fs.rmSync(resultsDir, { recursive: true, force: true });
  });

  it('replaces the ids of the previous run instead of piling them up', () => {
    // Only `npm test` runs `pretest` (clean) — `test:parallel`, `test:smoke`, … reuse the file.
    fs.writeFileSync(file, 'Browser=chromium\ntestDataSeed.product=stale-1\n', 'utf8');

    publishSeededFixturesToAllure([{ entityKey: 'product', id: 'p9', scope: 'run' }]);
    publishSeededFixturesToAllure([{ entityKey: 'product', id: 'p9', scope: 'run' }]);

    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    assert.deepEqual(
      lines,
      ['Browser=chromium', 'testDataSeed.product=p9'],
      'one line per entity, the run environment kept, no id from an earlier run'
    );
  });

  it("drops a previous run's ids when this run seeds nothing", () => {
    // Seeding turned off, or bootstrapEntities emptied: the report must not keep claiming the
    // records of an earlier run as this run's.
    fs.writeFileSync(file, 'Browser=chromium\ntestDataSeed.product=stale-1\n', 'utf8');

    publishSeededFixturesToAllure([]);

    assert.equal(fs.readFileSync(file, 'utf8'), 'Browser=chromium\n');
  });

  it('does not create the file for a run with nothing to say', () => {
    fs.rmSync(file, { force: true });

    publishSeededFixturesToAllure([]);

    assert.equal(fs.existsSync(file), false, 'an empty environment file would be noise in the report');
  });
});

describe('REST identity isolation', () => {
  let server: http.Server;
  let endpoint = '';
  const received: Array<Record<string, string | undefined>> = [];

  before(async () => {
    server = http.createServer((req, res) => {
      received.push({ path: req.url, authorization: req.headers.authorization, cookie: req.headers.cookie });
      res.setHeader('Content-Type', 'application/json');
      if ((req.url || '').endsWith('/api/auth/login')) {
        res.setHeader('Set-Cookie', 'session=seed-session; Path=/');
      }
      res.end(JSON.stringify({ data: { id: 'id-1', token: 'seed-token' } }));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(() => server.close());

  /** A real REST helper that an earlier step in the same test has already authenticated. */
  function restAuthenticatedAsSomeoneElse() {
    const rest = new RESTHelper({ endpoint, defaultHeaders: { Accept: 'application/json' } });
    rest._before();
    // I.amBearerAuthenticated() / I.haveRequestHeaders() land in REST's own request headers,
    // which REST merges *under* the per-request ones of every later call in the same test.
    rest.haveRequestHeaders({ Authorization: 'Bearer token-of-another-step', Cookie: 'session=another-step' });
    return rest;
  }

  it('sends no identity at all when apiAuth.mode is none', async () => {
    received.length = 0;
    const config = makeConfig();
    config.apiAuth = { mode: 'none' };
    const client = new TestDataSeedClient(config, {
      executor: createCodeceptSeedExecutor(restAuthenticatedAsSomeoneElse()),
    });

    await client.seedEntity('product');

    assert.equal(received.at(-1)?.authorization, undefined, 'an unauthenticated seed must not inherit a bearer');
    assert.equal(received.at(-1)?.cookie, undefined, 'nor a session cookie');
  });

  it('sends only the cookie it logged in with in login-cookie mode', async () => {
    received.length = 0;
    const config = makeConfig();
    config.apiAuth = { mode: 'login-cookie', loginRole: 'qc' };
    const client = new TestDataSeedClient(config, {
      executor: createCodeceptSeedExecutor(restAuthenticatedAsSomeoneElse()),
    });

    await client.seedEntity('product');

    const create = received.at(-1);
    assert.equal(create?.cookie, 'session=seed-session', 'the cookie must be the one the seed logged in with');
    assert.equal(create?.authorization, undefined, 'a cookie-mode seed must not also carry a bearer');
  });

  it('keeps an Authorization that the project configured in REST.defaultHeaders', async () => {
    received.length = 0;
    // Staging behind Basic auth: this header is part of the environment, not of a step, and
    // cancelling it would lock seeding out of the API entirely.
    const rest = new RESTHelper({ endpoint, defaultHeaders: { Authorization: 'Basic c3RhZ2luZw==' } });
    rest._before();

    const config = makeConfig();
    config.apiAuth = { mode: 'none' };
    const client = new TestDataSeedClient(config, { executor: createCodeceptSeedExecutor(rest) });

    await client.seedEntity('product');

    assert.equal(received.at(-1)?.authorization, 'Basic c3RhZ2luZw==');
  });

  it('signs with the seed token, not the one the step left behind', async () => {
    received.length = 0;
    const client = new TestDataSeedClient(makeConfig(), {
      executor: createCodeceptSeedExecutor(restAuthenticatedAsSomeoneElse()),
    });

    await client.seedEntity('product');

    assert.equal(received.at(-1)?.authorization, 'Bearer seed-token');
  });
});

describe('bodyless requests', () => {
  // Strict servers (Fastify) reject a request that declares a JSON body but sends none:
  // 400 FST_ERR_CTP_EMPTY_JSON_BODY. Cleanup only logs a warning when a DELETE fails, so a
  // regression here would leave seeded records behind without failing any test.
  let server: http.Server;
  let endpoint = '';
  const deletes: Array<string | undefined> = [];

  before(async () => {
    server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        const declaresJson = (req.headers['content-type'] || '').includes('application/json');
        if (req.method === 'DELETE') {
          deletes.push(req.headers['content-type']);
          if (declaresJson && body === '') {
            res.statusCode = 400;
            res.end(JSON.stringify({ code: 'FST_ERR_CTP_EMPTY_JSON_BODY' }));
            return;
          }
        }
        res.end(JSON.stringify({ data: { id: 'id-1' } }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(() => server.close());

  function noAuthConfig() {
    const config = makeConfig();
    config.apiAuth = { mode: 'none' };
    return config;
  }

  it('deletes without Content-Type on the fetch path (bootstrap, teardown, cleanup-orphans)', async () => {
    deletes.length = 0;
    const client = new TestDataSeedClient(noAuthConfig(), { apiBaseUrl: endpoint });

    await client.deleteEntity('product', 'id-1');

    assert.deepEqual(deletes, [undefined]);
  });

  it('deletes without Content-Type through REST even when defaultHeaders declare JSON', async () => {
    deletes.length = 0;
    const rest = new RESTHelper({ endpoint, defaultHeaders: { 'Content-Type': 'application/json' } });
    rest._before();
    const client = new TestDataSeedClient(noAuthConfig(), { executor: createCodeceptSeedExecutor(rest) });

    await client.deleteEntity('product', 'id-1');

    assert.equal(deletes.length, 1);
    assert.ok(!(deletes[0] || '').includes('application/json'), `DELETE still declared ${deletes[0]}`);
  });

  it('does not cancel a Content-Type the seed set explicitly', async () => {
    const seen: Array<string | undefined> = [];
    const executor = createCodeceptSeedExecutor({
      sendGetRequest: async (_url: string, headers?: object) => {
        seen.push((headers as Record<string, string | undefined>)['Content-Type']);
        return { status: 200, data: {} };
      },
      sendPostRequest: async () => ({}),
      sendPutRequest: async () => ({}),
      sendPatchRequest: async () => ({}),
      sendDeleteRequest: async () => ({}),
    });

    await executor('GET', '/x', undefined, { 'Content-Type': 'application/x-test' });
    await executor('GET', '/x', undefined, {});

    assert.deepEqual(seen, ['application/x-test', undefined]);
  });

  it('still declares JSON when a body is sent', async () => {
    let created: string | undefined;
    const probe = http.createServer((req, res) => {
      created = req.headers['content-type'];
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ data: { id: 'id-2' } }));
    });
    await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${(probe.address() as AddressInfo).port}`;
    try {
      await new TestDataSeedClient(noAuthConfig(), { apiBaseUrl: url }).seedEntity('product');
    } finally {
      probe.close();
    }

    assert.equal(created, 'application/json');
  });
});

describe('seed reuses the browser session of the same role and account (login-cookie)', () => {
  // On an app that keeps one session per account, a separate seed login would end the browser's session.
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-shared-session-'));
  const stateFile = path.join(cacheDir, 'qc@TEST_USER_EMAIL.json');
  const writeState = (value: string, expires = -1) =>
    fs.writeFileSync(
      stateFile,
      JSON.stringify({
        savedAt: Date.now(),
        cookies: [{ name: 'session', value, domain: 'localhost', path: '/', expires }],
        origins: [],
      })
    );
  const recorder = (rejectCookie?: string) => {
    const calls: RecordedCall[] = [];
    const executor = async (method: HttpMethod, p: string, body?: unknown, headers?: Record<string, string>) => {
      calls.push({ method, path: p, headers });
      if (p === '/api/auth/login') {
        const h = new Headers();
        h.append('set-cookie', 'session=fresh-login; Path=/');
        return { status: 200, body: {}, headers: h };
      }
      if (rejectCookie && headers?.Cookie === rejectCookie) return { status: 401, body: {}, headers: new Headers() };
      return { status: 201, body: { data: { id: 'id-1' } }, headers: new Headers() };
    };
    return { calls, executor };
  };
  const client = (executor: ReturnType<typeof recorder>['executor']) => {
    const config = makeConfig();
    config.apiAuth = { mode: 'login-cookie', loginRole: 'qc' };
    return new TestDataSeedClient(config, { executor, apiBaseUrl: 'http://localhost:3000' });
  };
  before(() => {
    process.env.AUTH_SESSION_CACHE_DIR = cacheDir;
    mock.method(roleCredentials, 'getRoleAccount', (role: string) => ({
      roleKey: role,
      usernameEnv: 'TEST_USER_EMAIL',
      passwordEnv: 'TEST_USER_PASSWORD',
    }));
  });
  after(() => {
    delete process.env.AUTH_SESSION_CACHE_DIR;
    mock.restoreAll();
  });

  it('sends the browser cookie and does not log in again', async () => {
    writeState('browser-sid');
    const rec = recorder();
    await client(rec.executor).seedEntity('product');
    assert.equal(rec.calls.filter((c) => c.path === '/api/auth/login').length, 0);
    assert.equal(rec.calls.find((c) => c.path === '/api/products')?.headers?.Cookie, 'session=browser-sid');
  });

  it('logs in itself when the browser cookie is rejected, and never offers that cookie again', async () => {
    writeState('dead-sid');
    const rec = recorder('session=dead-sid');
    const c = client(rec.executor);
    await c.seedEntity('product');
    await c.seedEntity('product');
    assert.equal(rec.calls.filter((x) => x.path === '/api/auth/login').length, 1);
    const creates = rec.calls.filter((x) => x.path === '/api/products').map((x) => x.headers?.Cookie);
    assert.deepEqual(creates, ['session=dead-sid', 'session=fresh-login', 'session=fresh-login']);
  });

  it('logs in itself when there is no browser session, or it has expired', async () => {
    fs.rmSync(stateFile, { force: true });
    let rec = recorder();
    await client(rec.executor).seedEntity('product');
    assert.equal(rec.calls.filter((c) => c.path === '/api/auth/login').length, 1);
    writeState('old-sid', 1);
    rec = recorder();
    await client(rec.executor).seedEntity('product');
    assert.equal(rec.calls.filter((c) => c.path === '/api/auth/login').length, 1);
  });
});
