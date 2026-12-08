/**
 * Integration cover for the parts that only misbehave in a real process: the CodeceptJS helper
 * hook lifecycle, the bootstrap manifest, the parallel-run guard and the Ctrl-C handler.
 *
 * Each case drives the real modules against a throwaway project.config.yaml and a stub HTTP API.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { Worker } from 'node:worker_threads';

import container from 'codeceptjs/lib/container';

import codeceptBootstrap from '../../config/codeceptBootstrap';
import codeceptTeardown from '../../config/codeceptTeardown';
import { isRunnerChildProcess } from '../../config/isRunnerChildProcess';
import { readAllPendingRecords } from '../helpers/test-data-seed/ledger';
import TestDataSeedHelper from '../helpers/test-data-seed.helper';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const TS_NODE_REGISTER = path.join(REPO_ROOT, 'node_modules', 'ts-node', 'register');

const FIXTURE_CONFIG = `
auth:
  strategy: api-cookie
  apiLoginPath: /api/auth/login
  roles:
    qc:
      usernameEnv: TEST_USER_EMAIL
      passwordEnv: TEST_USER_PASSWORD
testDataSeed:
  enabled: true
  autoCleanup: true
  apiAuth:
    mode: login-token
    loginRole: qc
    tokenJsonPath: data.token
  bootstrapEntities:
    - product
  entities:
    product:
      fixtureKey: product
      idJsonPath: data.id
      create:
        method: POST
        path: /api/products
      delete:
        method: DELETE
        path: /api/products/{id}
    order:
      fixtureKey: order
      idJsonPath: data.id
      create:
        method: POST
        path: /api/orders
      delete:
        method: DELETE
        path: /api/orders/{id}
`;

let workDir = '';
let configPath = '';
let originalCwd = '';
let server: http.Server;
let apiUrl = '';
const created: string[] = [];
const deleted: string[] = [];
let logins = 0;
let seq = 0;
/** Holds the cleanup DELETE open so a test can act while cleanup is still running. */
let slowDeleteMs = 0;

function startStubApi(): Promise<void> {
  server = http.createServer((req, res) => {
    const url = req.url || '';
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (url === '/api/auth/login') {
        logins += 1;
        res.statusCode = 200;
        return res.end(JSON.stringify({ data: { token: 'tok' } }));
      }
      if (req.method === 'POST' && (url === '/api/products' || url === '/api/orders')) {
        const id = `${url === '/api/products' ? 'p' : 'o'}${++seq}`;
        created.push(id);
        res.statusCode = 201;
        return res.end(JSON.stringify({ data: { id } }));
      }
      if (req.method === 'DELETE' && (url.startsWith('/api/products/') || url.startsWith('/api/orders/'))) {
        const respond = () => {
          deleted.push(url.split('/').pop() as string);
          res.statusCode = 204;
          res.end('');
        };
        if (slowDeleteMs > 0) {
          const timer = setTimeout(respond, slowDeleteMs);
          // The client may walk away (it is being interrupted) — do not keep the loop alive.
          res.on('close', () => clearTimeout(timer));
          return;
        }
        return respond();
      }
      res.statusCode = 404;
      res.end('{}');
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
}

before(async () => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-integration-'));
  configPath = path.join(workDir, 'project.config.yaml');
  fs.writeFileSync(configPath, FIXTURE_CONFIG, 'utf8');

  // The bootstrap manifest is written under <cwd>/output — run from a throwaway directory so a
  // self-test never collides with (or leaves files in) the real project's output.
  originalCwd = process.cwd();
  process.chdir(workDir);

  await startStubApi();
  apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  process.env.PROJECT_CONFIG_PATH = configPath;
  process.env.TEST_DATA_SEED_LEDGER_DIR = path.join(workDir, 'ledger');
  process.env.API_URL = apiUrl;
  process.env.TEST_USER_EMAIL = 'qc@example.com';
  process.env.TEST_USER_PASSWORD = 'qc-pass';
});

after(() => {
  server?.close();
  if (originalCwd) {
    process.chdir(originalCwd);
  }
  fs.rmSync(workDir, { recursive: true, force: true });
  delete process.env.PROJECT_CONFIG_PATH;
  delete process.env.TEST_DATA_SEED_LEDGER_DIR;
});

beforeEach(() => {
  created.length = 0;
  deleted.length = 0;
  logins = 0;
  slowDeleteMs = 0;
});

function childEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    TS_NODE_TRANSPILE_ONLY: 'true',
    TS_NODE_PROJECT: path.join(REPO_ROOT, 'tsconfig.json'),
  };
}

describe('TestDataSeedHelper lifecycle', () => {
  it('deletes each scope at its own hook', async () => {
    const helper = new TestDataSeedHelper({});
    helper._before();

    const scenario = await helper.seedTestData('product');
    const suite = await helper.seedTestData('product', {}, { scope: 'suite' });
    const run = await helper.seedTestData('product', {}, { scope: 'run' });

    await helper._after();
    assert.deepEqual(deleted, [scenario.id], '_after removes only scenario-scope records');

    await helper._afterSuite();
    assert.deepEqual(deleted, [scenario.id, suite.id], '_afterSuite removes suite-scope records');

    await helper._finishTest();
    assert.deepEqual(deleted, [scenario.id, suite.id, run.id], '_finishTest removes run-scope records');

    assert.equal(logins, 1, 'the whole burst shares one login');
  });
});

describe('bootstrap manifest', () => {
  it('publishes the seeded ids and teardown removes exactly those', async () => {
    await codeceptBootstrap();
    assert.equal(created.length, 1, 'each bootstrapEntities key is seeded once');

    const helper = new TestDataSeedHelper({});
    assert.equal(helper.grabBootstrapSeededId('product'), created[0], 'a test can reach the shared fixture');

    assert.ok(
      readAllPendingRecords().some((record) => record.id === created[0]),
      'the manifest lives under output/, which pretest wipes — a crash must still leave a ledger trace'
    );

    const allureEnv = fs.readFileSync(path.join(workDir, 'allure-results', 'environment.properties'), 'utf8');
    assert.match(
      allureEnv,
      new RegExp(`testDataSeed\\.product=${created[0]}`),
      'the report must say which shared fixture the run was acting on'
    );

    await codeceptTeardown();
    assert.deepEqual(deleted, created, 'teardown deletes exactly what bootstrap seeded');
    assert.throws(() => helper.grabBootstrapSeededId('product'), /bootstrapEntities/);
    assert.equal(
      readAllPendingRecords().some((record) => record.id === created[0]),
      false,
      'a cleanly torn-down record is no longer an orphan'
    );
  });
});

describe('transport', () => {
  it('routes scenario seeding through the REST helper, not its own fetch client', async () => {
    // CodeceptJS calls _init() from inside createHelpers(), before the container is populated,
    // so resolving REST there silently yields nothing and every seed falls back to fetch.
    const viaRest: string[] = [];
    const fakeRest = {
      sendGetRequest: async () => ({ status: 200, data: {} }),
      sendPostRequest: async (url: string) => {
        viaRest.push(`POST ${url}`);
        if (url === '/api/auth/login') return { status: 200, data: { data: { token: 'tok' } } };
        return { status: 201, data: { data: { id: 'via-rest' } } };
      },
      sendPutRequest: async () => ({ status: 200, data: {} }),
      sendPatchRequest: async () => ({ status: 200, data: {} }),
      sendDeleteRequest: async (url: string) => {
        viaRest.push(`DELETE ${url}`);
        return { status: 204 };
      },
    };

    // container.clear() reassigns container.helpers, which is what CodeceptJS itself does at
    // startup (container.helpers = createHelpers(...)). container.append() merges in place and
    // would hide the defect, because a reference captured early would still see the new entries.
    container.clear({});
    const helper = new TestDataSeedHelper({});
    // REST only, no APIHelper: seeding must not depend on APIHelper being configured.
    container.clear({ REST: fakeRest });

    const { id } = await helper.seedTestData('order');

    assert.equal(id, 'via-rest', 'the id must come from the REST helper response');
    assert.ok(
      viaRest.includes('POST /api/orders'),
      `seeding must go through the REST helper, saw: ${JSON.stringify(viaRest)}`
    );
    assert.deepEqual(created, [], 'the standalone fetch client must not have been used');

    await helper.cleanupAllSeededTestData();
    container.clear({});
  });
});

describe('teardown ordering', () => {
  it('deletes test-seeded records before the shared fixtures they reference', async () => {
    await codeceptBootstrap();
    const productId = created[0];

    const helper = new TestDataSeedHelper({});
    const { id: orderId } = await helper.seedTestData('order', { productId }, { scope: 'run' });

    await codeceptTeardown();

    const orderAt = deleted.indexOf(orderId);
    const productAt = deleted.indexOf(productId);
    assert.ok(orderAt >= 0 && productAt >= 0, `both must be deleted, got ${JSON.stringify(deleted)}`);
    assert.ok(
      orderAt < productAt,
      'an API with foreign keys rejects deleting a row that is still referenced — children go first'
    );
  });
});

describe('parallel-run guard', () => {
  it('treats the main process as the owner of run-scope data', () => {
    assert.equal(isRunnerChildProcess(), false);
  });

  it('detects a run-multiple child from its --child argument', () => {
    process.argv.push('--child', '1.responsive:chromium');
    try {
      assert.equal(isRunnerChildProcess(), true);
    } finally {
      process.argv.splice(-2, 2);
    }
  });

  it('seeds nothing when bootstrap runs inside a run-workers worker', async () => {
    const message: { isChild: boolean } = await new Promise((resolve, reject) => {
      const worker = new Worker(path.join(__dirname, 'fixtures', 'workerBootstrapDriver.ts'), {
        execArgv: ['-r', TS_NODE_REGISTER],
        env: childEnv(),
      });
      worker.on('message', resolve);
      worker.on('error', reject);
    });

    assert.equal(message.isChild, true, 'a worker thread must identify itself as a runner child');
    assert.deepEqual(created, [], 'bootstrap inside a worker must not duplicate the shared fixtures');
  });
});

describe('interrupt handling', () => {
  it('cleans up what a run-workers worker seeded, from the parent process', async () => {
    const exitCode: number = await new Promise((resolve) => {
      const child = spawn(
        process.execPath,
        ['-r', TS_NODE_REGISTER, path.join(__dirname, 'fixtures', 'workerInterruptDriver.ts')],
        { cwd: workDir, env: childEnv(), stdio: 'ignore' }
      );
      child.on('exit', (code) => resolve(code ?? -1));
    });

    // One record from the worker; bootstrapEntities seeds one more in the parent.
    assert.equal(created.length, 2, 'the parent bootstrapped and the worker seeded');
    assert.deepEqual(
      [...deleted].sort(),
      [...created].sort(),
      'Node sends SIGINT to the main thread only — the parent must still delete the worker record'
    );
    assert.equal(exitCode, 130);
  });

  it('removes seeded records on SIGINT and exits 130', async () => {
    const exitCode: number = await new Promise((resolve) => {
      const child = spawn(
        process.execPath,
        ['-r', TS_NODE_REGISTER, path.join(__dirname, 'fixtures', 'seedInterruptDriver.ts')],
        { cwd: workDir, env: childEnv(), stdio: 'ignore' }
      );
      child.on('exit', (code) => resolve(code ?? -1));
    });

    assert.equal(created.length, 1, 'the child seeded a record');
    assert.deepEqual(deleted, created, 'SIGINT cleaned it up');
    assert.equal(exitCode, 130, 'the process exits 128+SIGINT, not via the fallback timer');
  });

  it('exits straight away on a second Ctrl-C instead of cleaning up twice', async () => {
    // Cleanup now blocks for 5s, longer than the child's 3s fallback: the only way out with 130
    // in time is the second press short-circuiting. Without that guard the second press just
    // starts another cleanup pass and the child dies on its fallback timer (99).
    slowDeleteMs = 5_000;

    const exitCode: number = await new Promise((resolve) => {
      const child = spawn(
        process.execPath,
        ['-r', TS_NODE_REGISTER, path.join(__dirname, 'fixtures', 'seedDoubleInterruptDriver.ts')],
        { cwd: workDir, env: childEnv(), stdio: 'ignore' }
      );
      child.on('exit', (code) => resolve(code ?? -1));
    });

    assert.equal(exitCode, 130, 'the second press must exit immediately, not wait out the cleanup budget');
    assert.deepEqual(deleted, [], 'the interrupted cleanup never confirmed a delete');
    assert.ok(
      readAllPendingRecords().some((record) => record.id === created[0]),
      'a record cleanup could not finish stays in the ledger for npm run test:cleanup-orphans'
    );
  });
});
