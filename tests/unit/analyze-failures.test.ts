/**
 * Unit tests for scripts/analyze-failures.js and scripts/lib/redact.js.
 *
 * The facts file is what the AI reads to decide "app bug or test bug". Every defect here is silent: a
 * diff taken against the wrong run, a missing app source that is not flagged (so the AI guesses), or a
 * password quoted into a report. None of that fails a run — it produces a confident, wrong conclusion.
 *
 * Run: npm run test:unit — no browser, no app under test (git is used on throw-away repos).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'analyze-failures.js');
const CLEAN_SCRIPT = path.join(ROOT, 'scripts', 'clean-artifacts.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { redactText } = require(path.join(ROOT, 'scripts', 'lib', 'redact.js'));

const TEST_FILE = 'tests/e2e/features/orders/orders_test.ts';
const SCENARIO_FILE = 'docs/scenarios/orders.md';

function sh(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

function initRepo(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
  sh(dir, 'init', '-q');
  sh(dir, 'config', 'user.email', 'qc@example.test');
  sh(dir, 'config', 'user.name', 'qc');
  sh(dir, 'config', 'commit.gpgsign', 'false');
}

function commitAll(dir: string, msg: string): string {
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-q', '-m', msg);
  return sh(dir, 'rev-parse', 'HEAD');
}

function write(dir: string, rel: string, content: string): void {
  const file = path.join(dir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

interface ResultOpts {
  uuid: string;
  name?: string;
  status?: string;
  message?: string;
  stop?: number;
  attachments?: { name: string; source: string; type?: string }[];
  steps?: unknown[];
  thread?: string;
}

function writeResult(dir: string, o: ResultOpts): void {
  const data = {
    uuid: o.uuid,
    name: o.name || 'TC-ORD-001: order total',
    fullName: `${TEST_FILE}: ${o.name || 'TC-ORD-001'}`,
    status: o.status || 'failed',
    start: 1,
    stop: o.stop ?? Date.parse('2026-12-02T00:00:00Z'),
    statusDetails: { message: o.message ?? 'expected "1.000" to equal "2.000"', trace: 'at orders_test.ts:3' },
    labels: [
      { name: 'feature', value: 'Role: admin · Orders — List' },
      ...(o.thread ? [{ name: 'thread', value: o.thread }] : []),
    ],
    steps: o.steps || [],
    attachments: o.attachments || [],
  };
  write(dir, `allure-results/${o.uuid}-result.json`, JSON.stringify(data));
}

function writeMeta(dir: string, meta: Record<string, unknown>): void {
  write(dir, 'allure-results/run-meta.json', JSON.stringify(meta));
}

function writePeriod(
  dir: string,
  id: string,
  createdAt: string,
  status: string,
  commits: unknown,
  startedAt = 'x',
  tcId = 'TC-ORD-001'
): void {
  write(
    dir,
    `test-history/history/${id}.json`,
    JSON.stringify({
      id,
      createdAt,
      scope: 'full',
      environment: { name: 'staging' },
      commits,
      run: { startedAt },
      tcs: [{ id: tcId, status }],
    })
  );
}

/** A test repo with a scenario + test file; returns [dir, firstSha]. */
function makeWorkspace(): { dir: string; sha1: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'analyze-fail-'));
  initRepo(dir);
  write(dir, '.gitignore', 'allure-results/\noutput/\ntest-history/\n.app-under-test/\n');
  write(
    dir,
    SCENARIO_FILE,
    '## Feature: Role: admin · Orders — List\n\n### Test Case: TC-ORD-001 Order total\n\n**Expected Result:**\n- Total is 1.000\n\n### Test Case: TC-ORD-002 Other\n\n- x\n'
  );
  write(dir, TEST_FILE, "Feature('x');\nScenario('TC-ORD-001: order total', () => {});\n");
  return { dir, sha1: commitAll(dir, 'init') };
}

interface Run {
  status: number;
  stdout: string;
  stderr: string;
  facts: any;
}

function run(dir: string, args: string[] = []): Run {
  let status = 0;
  let stdout = '';
  let stderr = '';
  try {
    stdout = execFileSync(process.execPath, [SCRIPT, ...args], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    status = err.status;
    stdout = err.stdout || '';
    stderr = err.stderr || '';
  }
  const latest = path.join(dir, 'output', 'failure-analysis', 'latest.facts.json');
  return { status, stdout, stderr, facts: fs.existsSync(latest) ? JSON.parse(fs.readFileSync(latest, 'utf8')) : null };
}

const codes = (c: any): string[] => c.signals.map((s: any) => s.code);

describe('redactText', () => {
  it('masks passwords, tokens, cookies and credentials, and leaves ordinary text alone', () => {
    const out = redactText(
      [
        'password=Sup3rSecret&user=bob',
        '{"password": "hunter2", "email": "a@b.c"}',
        "token: 'abc.def'",
        'Authorization: Bearer abcdefghijkl',
        'Cookie: sid=1; other=2',
        'https://bob:pw123@staging.example.com/x',
        'jwt eyJhbGciOi.eyJzdWIiOi.SflKxwRJSM',
        'expected "Total 1.000" to equal "Total 2.000"',
      ].join('\n')
    );
    for (const secret of ['Sup3rSecret', 'hunter2', 'abc.def', 'abcdefghijkl', 'sid=1', 'pw123', 'SflKxwRJSM']) {
      assert.ok(!out.includes(secret), `${secret} leaked: ${out}`);
    }
    assert.match(out, /user=bob/);
    assert.match(out, /a@b\.c/);
    assert.match(out, /expected "Total 1\.000" to equal "Total 2\.000"/);
  });
});

describe('analyze-failures: no history', () => {
  it('reports a TC that never passed as "no history" and still returns the scenario and failing step', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, {
      uuid: 'a',
      steps: [
        { name: 'I.amOnPage("/orders")', status: 'passed' },
        { name: 'I.see("Total 2.000")', status: 'failed' },
      ],
    });
    const r = run(dir);
    assert.equal(r.status, 0, r.stderr);
    const [c] = r.facts.cases;
    assert.equal(c.id, 'TC-ORD-001');
    assert.equal(c.history.hasHistory, false);
    assert.match(c.history.reason, /no earlier period/);
    assert.match(c.scenario.excerpt, /Total is 1\.000/);
    assert.ok(!c.scenario.excerpt.includes('TC-ORD-002'), 'must stop at the next test case');
    assert.equal(c.testFile, TEST_FILE);
    assert.equal(c.failedStep.name, 'I.see("Total 2.000")');
    assert.equal(c.hint, 'assertion');
    assert.ok(codes(c).includes('run-meta-missing'));
  });

  it('flags a TC without a scenario block, and passing TCs are not analysed', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a', name: 'TC-NOPE-009: ghost' });
    writeResult(dir, { uuid: 'b', name: 'TC-ORD-002: ok', status: 'passed' });
    const r = run(dir);
    assert.deepEqual(
      r.facts.cases.map((c: any) => c.id),
      ['TC-NOPE-009']
    );
    assert.ok(codes(r.facts.cases[0]).includes('no-scenario'));
  });

  it('limits the scope with --tc / --tag', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a', name: 'TC-ORD-001: a' });
    writeResult(dir, { uuid: 'b', name: 'TC-ORD-002: b' });
    const r = run(dir, ['--tag', '@TC-ORD-002']);
    assert.deepEqual(
      r.facts.cases.map((c: any) => c.id),
      ['TC-ORD-002']
    );
  });

  it('exits 1 with a clear message when there are no results', () => {
    const { dir } = makeWorkspace();
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /No test results/);
  });
});

describe('analyze-failures: with history', () => {
  it('diffs test code and scenario between the last PASS and this run', () => {
    const { dir, sha1 } = makeWorkspace();
    write(dir, TEST_FILE, "Feature('x');\nScenario('TC-ORD-001: order total', () => { I.see('Total 2.000'); });\n");
    const sha2 = commitAll(dir, 'change expected');
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', { test: { sha: sha1, dirty: false }, apps: [] });
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      scope: 'full',
      startedAt: '2026-12-01T00:00:00Z',
      commits: { test: { sha: sha2, dirty: false }, apps: [] },
    });
    const [c] = run(dir).facts.cases;
    assert.equal(c.history.hasHistory, true);
    assert.equal(c.history.lastPass.periodId, 'p1');
    assert.equal(c.history.testCodeDiff.status, 'ok');
    assert.equal(c.history.testCodeDiff.testFileChanged, true);
    assert.equal(c.history.testCodeDiff.scenarioChanged, false);
    assert.match(c.history.testCodeDiff.diffs[TEST_FILE], /\+Scenario\('TC-ORD-001: order total', \(\) => \{ I\.see/);
  });

  it('uses the latest PASS, not the latest period, and ignores the period of the run being analysed', () => {
    const { dir, sha1 } = makeWorkspace();
    write(dir, 'README.md', 'x');
    const sha2 = commitAll(dir, 'second');
    const commits = (sha: string) => ({ test: { sha, dirty: false }, apps: [] });
    writePeriod(dir, 'p1', '2026-10-01T00:00:00Z', 'pass', commits(sha1));
    writePeriod(dir, 'p2', '2026-11-01T00:00:00Z', 'fail', commits(sha2));
    // Recorded from this very run (same startedAt): must not count as "earlier".
    writePeriod(dir, 'p3', '2026-12-01T00:00:00Z', 'pass', commits(sha2), '2026-12-01T00:00:00Z');
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, { startedAt: '2026-12-01T00:00:00Z', commits: commits(sha2) });
    const [c] = run(dir).facts.cases;
    assert.equal(c.history.lastPass.periodId, 'p1');
    assert.equal(c.history.previousStatus, 'fail');
  });

  it('flags an unresolvable test SHA, a dirty commit and a commit taken at report time', () => {
    const { dir } = makeWorkspace();
    const bad = 'f'.repeat(40);
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', { test: { sha: bad, dirty: false }, apps: [] });
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      startedAt: '2026-12-01T00:00:00Z',
      commits: { test: { sha: bad, dirty: true }, apps: [], atReportTime: true },
    });
    const [c] = run(dir).facts.cases;
    for (const code of ['test-diff-unavailable', 'dirty-test-commit', 'commit-at-report-time']) {
      assert.ok(codes(c).includes(code), `${code} missing: ${codes(c)}`);
    }
  });

  it('diffs the app source filtered by pathFilters, and flags a missing app source', () => {
    const { dir, sha1 } = makeWorkspace();
    const appDir = path.join(dir, '.app-under-test', 'web');
    initRepo(appDir);
    write(appDir, 'src/views/Orders.vue', 'a');
    write(appDir, 'docs/readme.md', 'a');
    const a1 = commitAll(appDir, 'a1');
    write(appDir, 'src/views/Orders.vue', 'b');
    write(appDir, 'docs/readme.md', 'b');
    const a2 = commitAll(appDir, 'a2');
    write(
      dir,
      'project.config.yaml',
      'appsUnderTest:\n  default: web\n  repos:\n    web:\n      pathFilters:\n        - src/views\n'
    );
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', {
      test: { sha: sha1, dirty: false },
      apps: [{ repo: 'web', sha: a1 }],
    });
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      startedAt: '2026-12-01T00:00:00Z',
      commits: { test: { sha: sha1, dirty: false }, apps: [{ repo: 'web', sha: a2 }] },
    });
    const [c] = run(dir).facts.cases;
    const app = c.history.appDiff[0];
    assert.equal(app.status, 'ok');
    assert.deepEqual(app.relevantFiles, ['src/views/Orders.vue']);
    assert.equal(app.changedTotal, 2);
    assert.ok(!codes(c).includes('app-source-missing'));

    fs.rmSync(appDir, { recursive: true, force: true });
    const [again] = run(dir).facts.cases;
    assert.equal(again.history.appDiff[0].status, 'source-missing');
    assert.ok(codes(again).includes('app-source-missing'));
  });

  it('signals many-changes when app code and test code both changed since the last PASS', () => {
    const { dir, sha1 } = makeWorkspace();
    write(dir, TEST_FILE, "Feature('x');\nScenario('TC-ORD-001: changed', () => {});\n");
    const sha2 = commitAll(dir, 'test change');
    const appDir = path.join(dir, '.app-under-test', 'web');
    initRepo(appDir);
    write(appDir, 'src/views/Orders.vue', 'a');
    const a1 = commitAll(appDir, 'a1');
    write(appDir, 'src/views/Orders.vue', 'b');
    const a2 = commitAll(appDir, 'a2');
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', {
      test: { sha: sha1, dirty: false },
      apps: [{ repo: 'web', sha: a1 }],
    });
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      startedAt: '2026-12-01T00:00:00Z',
      commits: { test: { sha: sha2, dirty: false }, apps: [{ repo: 'web', sha: a2 }] },
    });
    const [c] = run(dir).facts.cases;
    assert.ok(codes(c).includes('many-changes'), codes(c).join());
  });
});

describe('analyze-failures: safety and evidence', () => {
  it('masks secrets in the message, trace and text evidence, and keeps binary evidence untouched', () => {
    const { dir } = makeWorkspace();
    write(dir, 'allure-results/req.txt', 'POST /login password=Sup3rSecret token: abc123xyz');
    write(dir, 'allure-results/shot.png', 'PNGDATA');
    writeResult(dir, {
      uuid: 'a',
      message: 'login failed for password=Sup3rSecret',
      attachments: [
        { name: 'request', source: 'req.txt', type: 'text/plain' },
        { name: 'screenshot', source: 'shot.png', type: 'image/png' },
        { name: 'gone', source: 'missing.mp4' },
      ],
    });
    const r = run(dir);
    const [c] = r.facts.cases;
    assert.ok(!JSON.stringify(r.facts).includes('Sup3rSecret'));
    const txt = c.evidence.find((e: any) => e.name === 'request');
    assert.equal(txt.redacted, true);
    const copied = fs.readFileSync(path.join(dir, txt.file), 'utf8');
    assert.ok(!copied.includes('Sup3rSecret') && !copied.includes('abc123xyz'));
    const png = c.evidence.find((e: any) => e.name === 'screenshot');
    assert.equal(png.redacted, false);
    assert.equal(fs.readFileSync(path.join(dir, png.file), 'utf8'), 'PNGDATA');
    assert.equal(c.evidence.find((e: any) => e.name === 'gone').file, null);
  });

  it('marks a TC that also passed in another result of the run as flaky', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a', status: 'passed', stop: 1000 });
    writeResult(dir, { uuid: 'b', status: 'failed', stop: 5000 });
    const [c] = run(dir).facts.cases;
    assert.equal(c.flaky, true);
    assert.ok(codes(c).includes('flaky'));
  });

  it('leaves out results older than the run recorded in run-meta.json', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'old', stop: Date.parse('2026-11-01T00:00:00Z') });
    writeMeta(dir, { startedAt: '2026-12-01T00:00:00Z', commits: { test: { sha: null, dirty: false }, apps: [] } });
    const r = run(dir);
    assert.equal(r.status, 0);
    assert.equal(r.facts.cases.length, 0);
    assert.equal(r.facts.staleResultsSkipped, 1);
  });

  it('never writes outside output/failure-analysis (scenario, test and app files stay as they were)', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    run(dir);
    assert.equal(sh(dir, 'status', '--porcelain'), '');
  });

  it('clean-artifacts keeps output/failure-analysis', () => {
    const { dir } = makeWorkspace();
    write(dir, 'output/failure-analysis/latest.facts.json', '{}');
    write(dir, 'output/screenshots/a.png', 'x');
    execFileSync(process.execPath, [CLEAN_SCRIPT], { cwd: dir, encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(dir, 'output/failure-analysis/latest.facts.json')));
    assert.ok(!fs.existsSync(path.join(dir, 'output/screenshots')));
  });
});

describe('redactText: gaps found by adversarial testing', () => {
  it('masks a lower-case Authorization scheme, curl -u credentials and quoted values after "="', () => {
    const out = redactText(
      [
        'authorization: basic dXNlcjpwYXNz',
        // Only the Authorization-line rule covers a scheme that is not Bearer/Basic.
        'Authorization: Digest username="bob", response="abcdef123456"',
        // Only the Bearer/Basic rule covers a token that is not behind an Authorization key.
        'sent header BEARER zzzzzzzzzzzz',
        'curl -u admin:s3cret https://x.test',
        "const password = 'Sup3rSecret!';",
        'token=a,b',
      ].join('\n')
    );
    for (const secret of ['dXNlcjpwYXNz', 's3cret', 'Sup3rSecret', 'a,b', 'abcdef123456', 'zzzzzzzzzzzz']) {
      assert.ok(!out.includes(secret), `${secret} leaked: ${out}`);
    }
  });

  it('counts the masks it adds, so a masked UI string is not mistaken for the real text', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { redactCounted } = require(path.join(ROOT, 'scripts', 'lib', 'redact.js'));
    assert.equal(redactCounted('expected "Password: required" to be shown').count, 1);
    assert.equal(redactCounted('expected "Total 1.000" to equal "Total 2.000"').count, 0);
    // A literal [REDACTED] already in the input is not ours to count.
    assert.equal(redactCounted('already [REDACTED] here').count, 0);
  });

  it('stays fast on pathological input', () => {
    const inputs = [
      'a'.repeat(200000),
      'password'.repeat(30000),
      '"'.repeat(100000),
      `token: ${'x'.repeat(300000)}`,
      `${'eyJ' + 'a'.repeat(50)}.`.repeat(5000),
      `https://${'a:'.repeat(50000)}@x`,
      // A key inside a name, again and again, with no closing `)`: the unquoted-argument rule must stay linear.
      '_password,'.repeat(30000),
      `${'#'.repeat(100000)}password,${'x'.repeat(1000)}`,
    ];
    const start = Date.now();
    for (const input of inputs) redactText(input);
    assert.ok(Date.now() - start < 3000, `took ${Date.now() - start} ms`);
  });
});

describe('analyze-failures: odd input', () => {
  it('ignores corrupt result files and a malformed run-meta.json instead of crashing', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'ok' });
    write(dir, 'allure-results/bad-result.json', '{not json');
    write(dir, 'allure-results/empty-result.json', '');
    write(dir, 'allure-results/nostatus-result.json', '{"name":"TC-ORD-001: x"}');
    write(dir, 'allure-results/null-result.json', 'null');
    write(dir, 'allure-results/run-meta.json', '{oops');
    const r = run(dir);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.facts.cases.length, 1);
    assert.ok(codes(r.facts.cases[0]).includes('run-meta-missing'));
  });

  it('does not drop a failing result it cannot map to a TC: it is listed', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    writeResult(dir, { uuid: 'b', name: 'no id in this title' });
    const r = run(dir);
    assert.deepEqual(r.facts.unmappedFailures, ['no id in this title']);
    assert.match(r.stdout, /Failing result without a TC id/);
  });

  it('reads a TC id from a lower-case tag and accepts a lower-case --tag', () => {
    const { dir } = makeWorkspace();
    write(
      dir,
      'allure-results/a-result.json',
      JSON.stringify({
        name: 'order total',
        fullName: `${TEST_FILE}: order total`,
        status: 'failed',
        stop: Date.parse('2026-12-02T00:00:00Z'),
        statusDetails: { message: 'boom' },
        labels: [{ name: 'tag', value: '@tc-ord-001' }],
      })
    );
    assert.equal(run(dir, ['--tag', 'tc-ord-001']).facts.cases[0].id, 'TC-ORD-001');
  });

  it('lists a TC that failed and then passed on retry, without analysing it', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a', status: 'failed', stop: Date.parse('2026-12-02T00:00:00Z') });
    writeResult(dir, { uuid: 'b', status: 'passed', stop: Date.parse('2026-12-03T00:00:00Z') });
    const r = run(dir);
    assert.equal(r.facts.cases.length, 0);
    assert.deepEqual(r.facts.recoveredAfterRetry, ['TC-ORD-001']);
  });

  it('gives a clear message for --tc without a value or with a bad value, and an unknown option', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    assert.match(run(dir, ['--tc']).stderr, /--tc needs a value/);
    assert.match(run(dir, ['--tc', 'nope']).stderr, /expects a TC id/);
    assert.match(run(dir, ['--bogus']).stderr, /Unknown argument/);
  });

  it('caps a huge assertion message', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a', message: `expected ${'y'.repeat(500000)}` });
    const [c] = run(dir).facts.cases;
    assert.ok(c.assertion.message.length < 5000);
    assert.match(c.assertion.message, /more char\(s\) cut/);
  });

  it('reports how many masks changed the assertion text', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a', message: 'expected error "Password: required" to be shown' });
    const [c] = run(dir).facts.cases;
    assert.equal(c.assertion.maskedCount, 1);
  });
});

describe('analyze-failures: evidence paths', () => {
  it('never reads a file outside allure-results/ named by an attachment, and does not crash on odd names', () => {
    const { dir } = makeWorkspace();
    write(dir, 'secret-outside.txt', 'TOPSECRET');
    write(dir, 'allure-results/x.txt', 'ok');
    writeResult(dir, {
      uuid: 'a',
      attachments: [
        { name: 'evil', source: '../secret-outside.txt', type: 'text/plain' },
        { name: 'absolute', source: '/etc/hosts', type: 'text/plain' },
        { name: '../../../../escape', source: 'x.txt', type: 'text/plain' },
      ],
    });
    const r = run(dir);
    assert.equal(r.status, 0, r.stderr);
    const ev = r.facts.cases[0].evidence;
    assert.match(ev[0].note, /outside allure-results/);
    assert.match(ev[1].note, /outside allure-results/);
    // A name made of "../" is flattened into a file name inside the evidence folder.
    assert.match(ev[2].file, /^output\/failure-analysis\/[^/]+\/evidence\/TC-ORD-001\/escape__x\.txt$/);
    assert.ok(!fs.existsSync(path.join(dir, '..', 'escape')));
    const leaked = (function scan(d: string): boolean {
      return fs
        .readdirSync(d, { withFileTypes: true })
        .some((e) =>
          e.isDirectory()
            ? scan(path.join(d, e.name))
            : fs.readFileSync(path.join(d, e.name), 'utf8').includes('TOPSECRET')
        );
    })(path.join(dir, 'output'));
    assert.equal(leaked, false, 'a file outside allure-results/ was copied into output/');
  });

  it('does not follow a symbolic link that leaves allure-results/ or output/', () => {
    const { dir } = makeWorkspace();
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'analyze-fail-outside-'));
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'TOPSECRET');
    fs.writeFileSync(path.join(outside, 'TC-ORD-001.failed.png'), 'TOPSECRET-IMAGE');
    write(dir, 'allure-results/placeholder.txt', 'x');
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(dir, 'allure-results', 'link.txt'));
    fs.mkdirSync(path.join(dir, 'output'), { recursive: true });
    fs.symlinkSync(path.join(outside, 'TC-ORD-001.failed.png'), path.join(dir, 'output', 'TC-ORD-001.failed.png'));
    writeResult(dir, { uuid: 'a', attachments: [{ name: 'link', source: 'link.txt', type: 'text/plain' }] });
    const r = run(dir);
    assert.equal(r.status, 0, r.stderr);
    const ev = r.facts.cases[0].evidence;
    assert.equal(ev.length, 2);
    for (const e of ev) {
      assert.equal(e.file, null);
      assert.match(e.note, /symbolic link/);
    }
    const copied = (function scan(d: string): boolean {
      return fs
        .readdirSync(d, { withFileTypes: true })
        .some((e) =>
          e.isDirectory()
            ? scan(path.join(d, e.name))
            : fs.readFileSync(path.join(d, e.name), 'utf8').includes('TOPSECRET')
        );
    })(path.join(dir, 'output', 'failure-analysis'));
    assert.equal(copied, false, 'the target of a symlink was copied into the evidence folder');
  });

  it('still copies a symlink whose target stays inside allure-results/', () => {
    const { dir } = makeWorkspace();
    write(dir, 'allure-results/real.txt', 'fine');
    fs.symlinkSync(path.join(dir, 'allure-results', 'real.txt'), path.join(dir, 'allure-results', 'alias.txt'));
    writeResult(dir, { uuid: 'a', attachments: [{ name: 'alias', source: 'alias.txt', type: 'text/plain' }] });
    const [e] = run(dir).facts.cases[0].evidence;
    assert.ok(e.file, 'an in-folder symlink is harmless');
  });

  it('masks secrets in html / har / xml evidence too', () => {
    const { dir } = makeWorkspace();
    write(dir, 'allure-results/page.html', '<input value="x"> password=Hunter22');
    writeResult(dir, { uuid: 'a', attachments: [{ name: 'dom', source: 'page.html' }] });
    const [c] = run(dir).facts.cases;
    assert.equal(c.evidence[0].redacted, true);
    assert.ok(!fs.readFileSync(path.join(dir, c.evidence[0].file), 'utf8').includes('Hunter22'));
  });
});

describe('analyze-failures: history signals', () => {
  const commitsOf = (sha: string | null, extra: Record<string, unknown> = {}) => ({
    test: { sha, dirty: false },
    apps: [],
    ...extra,
  });

  it('skips a malformed history file and one without createdAt, and says so', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    write(dir, 'test-history/history/bad.json', '{x');
    write(dir, 'test-history/history/nottcs.json', JSON.stringify({ id: 'n', createdAt: '2026-11-01', tcs: 'oops' }));
    write(
      dir,
      'test-history/history/nocreated.json',
      JSON.stringify({ id: 'nc', tcs: [{ id: 'TC-ORD-001', status: 'pass' }] })
    );
    const r = run(dir);
    assert.equal(r.facts.cases[0].history.hasHistory, false);
    assert.equal(r.facts.historyWarnings.length, 3);
    assert.match(r.stdout, /malformed/);
  });

  it('flags a missing test SHA in the last PASS as test-diff-unavailable', () => {
    const { dir, sha1 } = makeWorkspace();
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', undefined);
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, { startedAt: '2026-12-01T00:00:00Z', environment: { name: 'staging' }, commits: commitsOf(sha1) });
    const [c] = run(dir).facts.cases;
    assert.equal(c.history.testCodeDiff.status, 'sha-missing');
    assert.ok(codes(c).includes('test-diff-unavailable'));
  });

  it('flags a different environment between the last PASS and this run', () => {
    const { dir, sha1 } = makeWorkspace();
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', commitsOf(sha1));
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      startedAt: '2026-12-01T00:00:00Z',
      environment: { name: 'production' },
      commits: commitsOf(sha1),
    });
    assert.ok(codes(run(dir).facts.cases[0]).includes('environment-differs'));
    // Same environment: no flag.
    writeMeta(dir, { startedAt: '2026-12-01T00:00:00Z', environment: { name: 'staging' }, commits: commitsOf(sha1) });
    assert.ok(!codes(run(dir).facts.cases[0]).includes('environment-differs'));
  });

  it('flags a last PASS that ran on uncommitted code or a SHA taken at report time', () => {
    const { dir, sha1 } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, { startedAt: '2026-12-01T00:00:00Z', environment: { name: 'staging' }, commits: commitsOf(sha1) });
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', { test: { sha: sha1, dirty: true }, apps: [] });
    assert.ok(codes(run(dir).facts.cases[0]).includes('last-pass-commit-unreliable'));
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', commitsOf(sha1, { atReportTime: true }));
    assert.ok(codes(run(dir).facts.cases[0]).includes('last-pass-commit-unreliable'));
  });

  it('signals no-code-change when test code, scenario and app are the same commits as the last PASS', () => {
    const { dir, sha1 } = makeWorkspace();
    const appDir = path.join(dir, '.app-under-test', 'web');
    initRepo(appDir);
    write(appDir, 'src/a.vue', 'a');
    const a1 = commitAll(appDir, 'a1');
    const apps = [{ repo: 'web', sha: a1 }];
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', { test: { sha: sha1, dirty: false }, apps });
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      startedAt: '2026-12-01T00:00:00Z',
      environment: { name: 'staging' },
      commits: { test: { sha: sha1, dirty: false }, apps },
    });
    const [c] = run(dir).facts.cases;
    assert.ok(codes(c).includes('no-code-change'), codes(c).join());
    assert.ok(!codes(c).includes('many-changes'));
  });

  it('keeps file names with Japanese characters and spaces in the app diff', () => {
    const { dir, sha1 } = makeWorkspace();
    const appDir = path.join(dir, '.app-under-test', 'web');
    initRepo(appDir);
    write(appDir, 'src/views/注文一覧.vue', 'a');
    const a1 = commitAll(appDir, 'a1');
    write(appDir, 'src/views/注文一覧.vue', 'b');
    write(appDir, 'src/views/with space.vue', 'x');
    const a2 = commitAll(appDir, 'a2');
    write(dir, 'project.config.yaml', 'appsUnderTest:\n  repos:\n    web:\n      pathFilters:\n        - src/views\n');
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', {
      test: { sha: sha1, dirty: false },
      apps: [{ repo: 'web', sha: a1 }],
    });
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      startedAt: '2026-12-01T00:00:00Z',
      environment: { name: 'staging' },
      commits: { test: { sha: sha1, dirty: false }, apps: [{ repo: 'web', sha: a2 }] },
    });
    const app = run(dir).facts.cases[0].history.appDiff[0];
    assert.equal(app.relevantCount, 2);
    assert.deepEqual([...app.relevantFiles].sort(), ['src/views/with space.vue', 'src/views/注文一覧.vue']);
  });

  it('masks a secret that appears in the git diff of the test file', () => {
    const { dir, sha1 } = makeWorkspace();
    write(dir, TEST_FILE, "const password = 'Sup3rSecret!';\nScenario('TC-ORD-001: order total', () => {});\n");
    const sha2 = commitAll(dir, 'leak');
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', commitsOf(sha1));
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, { startedAt: '2026-12-01T00:00:00Z', environment: { name: 'staging' }, commits: commitsOf(sha2) });
    const r = run(dir);
    assert.ok(!JSON.stringify(r.facts).includes('Sup3rSecret'));
  });
});

describe('found by a real CodeceptJS run (sample sandbox)', () => {
  it('masks typed values in step names, call arguments and subtitles', () => {
    const out = redactText(
      [
        'I fill field "#password", "Sup3rSecret!"',
        `I.fillField('[name="password"]', 'p w d');`,
        'I.fillField(#password,Sup3rSecret!)',
        'I.fillField(#email,qc@example.test)',
        'I fill field "#email", "qc@example.test"',
      ].join('\n')
    );
    assert.ok(!out.includes('Sup3rSecret') && !out.includes('p w d'), out);
    // A field that is not a secret keeps its value.
    assert.match(out, /I\.fillField\(#email,qc@example\.test\)/);
    assert.match(out, /I fill field "#email", "qc@example\.test"/);
  });

  it('masks the failing step name and drops attachment pseudo-steps', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, {
      uuid: 'a',
      steps: [
        { name: 'I am on page "/members.html"', status: 'passed' },
        { name: 'I fill field "#password", "Sup3rSecret!"', status: 'failed' },
        { name: 'Main session - Last Seen Screenshot' },
      ],
    });
    const r = run(dir);
    const [c] = r.facts.cases;
    assert.ok(!JSON.stringify(r.facts).includes('Sup3rSecret'));
    assert.equal(c.steps.length, 2);
    assert.ok(!c.steps.some((s: string) => /Last Seen Screenshot/.test(s)));
    assert.equal(c.failedStep.name, 'I fill field "#password", "[REDACTED]"');
  });

  it('finds the video, trace, screenshot and subtitles Playwright wrote under output/, flags the risk and masks text', () => {
    const { dir } = makeWorkspace();
    write(dir, 'output/videos/u1_TC-ORD-001__Order_total.failed.webm', 'VIDEO');
    write(
      dir,
      'output/videos/u1_TC-ORD-001__Order_total.failed.srt',
      '1\n00:00 --> 00:01\nI.fillField(#password,Sup3rSecret!)\n'
    );
    write(dir, 'output/trace/u2_TC-ORD-001__Order_total.failed.zip', 'ZIP');
    write(dir, 'output/TC-ORD-001__Order_total.failed.png', 'PNG');
    // Another TC with a longer id, and the analysis' own folders, must not be picked up.
    write(dir, 'output/videos/u3_TC-ORD-0011__Other.failed.webm', 'OTHER');
    write(dir, 'output/evidence/x/TC-ORD-001__shot.png', 'EVIDENCE');
    writeResult(dir, { uuid: 'a' });
    const [c] = run(dir).facts.cases;
    const byKind = Object.fromEntries(c.evidence.map((e: any) => [e.kind, e]));
    assert.deepEqual(Object.keys(byKind).sort(), ['screenshot', 'subtitle', 'trace', 'video']);
    assert.equal(c.evidence.length, 4);
    assert.match(byKind.trace.risk, /plain text/);
    assert.ok(byKind.video.risk && byKind.screenshot.risk);
    assert.equal(byKind.subtitle.redacted, true);
    assert.ok(!fs.readFileSync(path.join(dir, byKind.subtitle.file), 'utf8').includes('Sup3rSecret'));
    assert.equal(fs.readFileSync(path.join(dir, byKind.video.file), 'utf8'), 'VIDEO');
  });
});

describe('analyze-failures: diff scoped to this TC', () => {
  const MULTI = (a: string, b: string) =>
    `import x from 'y';\nFeature('x');\n\nScenario('TC-ORD-001: first', async ({ I }) => {\n  ${a}\n});\n\nScenario('TC-ORD-002: second', async ({ I }) => {\n  ${b}\n});\n`;

  function setup(editFirst: string, editSecond: string, app: 'related' | 'unrelated') {
    const { dir } = makeWorkspace();
    write(dir, TEST_FILE, MULTI("I.see('a');", "I.see('b');"));
    const sha1 = commitAll(dir, 'two TCs');
    const appDir = path.join(dir, '.app-under-test', 'web');
    initRepo(appDir);
    write(appDir, 'src/views/orders.html', 'a');
    write(appDir, 'src/views/campaigns.html', 'a');
    const a1 = commitAll(appDir, 'a1');
    write(appDir, app === 'related' ? 'src/views/orders.html' : 'src/views/campaigns.html', 'b');
    const a2 = commitAll(appDir, 'a2');
    write(dir, TEST_FILE, MULTI(editFirst, editSecond));
    const sha2 = commitAll(dir, 'edit');
    write(dir, 'project.config.yaml', 'appsUnderTest:\n  repos:\n    web:\n      pathFilters:\n        - src/views\n');
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', {
      test: { sha: sha1, dirty: false },
      apps: [{ repo: 'web', sha: a1 }],
    });
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      startedAt: '2026-12-01T00:00:00Z',
      environment: { name: 'staging' },
      commits: { test: { sha: sha2, dirty: false }, apps: [{ repo: 'web', sha: a2 }] },
    });
    return run(dir).facts.cases[0];
  }

  it('an edit to ANOTHER TC in the same test file is not a change to this TC (no many-changes)', () => {
    const c = setup("I.see('a');", "I.see('B changed');", 'related');
    const t = c.history.testCodeDiff;
    assert.equal(t.testFileChanged, true);
    assert.equal(t.tcBlockChanged, false);
    assert.equal(t.sharedCodeChanged, false);
    assert.ok(!codes(c).includes('many-changes'), codes(c).join());
  });

  it("an edit inside this TC's block plus a related app file is many-changes", () => {
    const c = setup("I.see('A changed');", "I.see('b');", 'related');
    assert.equal(c.history.testCodeDiff.tcBlockChanged, true);
    assert.ok(codes(c).includes('many-changes'), codes(c).join());
  });

  it('an edit above the first Scenario (imports, helpers) counts as shared code', () => {
    const { dir, sha1 } = makeWorkspace();
    write(dir, TEST_FILE, MULTI("I.see('a');", "I.see('b');"));
    const before = commitAll(dir, 'two TCs');
    write(dir, TEST_FILE, MULTI("I.see('a');", "I.see('b');").replace("import x from 'y';", "import z from 'w';"));
    const after = commitAll(dir, 'imports');
    assert.notEqual(before, sha1);
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', { test: { sha: before, dirty: false }, apps: [] });
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      startedAt: '2026-12-01T00:00:00Z',
      environment: { name: 'staging' },
      commits: { test: { sha: after, dirty: false }, apps: [] },
    });
    const t = run(dir).facts.cases[0].history.testCodeDiff;
    assert.equal(t.sharedCodeChanged, true);
    assert.equal(t.tcBlockChanged, false);
  });

  it('an app change in a file unrelated to this screen is app-changes-unmatched, not many-changes, when this TC did not change', () => {
    const c = setup("I.see('a');", "I.see('B changed');", 'unrelated');
    assert.ok(codes(c).includes('app-changes-unmatched'), codes(c).join());
    assert.ok(!codes(c).includes('many-changes'));
    assert.deepEqual(c.history.appDiff[0].relatedFiles, []);
    assert.deepEqual(c.history.appDiff[0].relevantFiles, ['src/views/campaigns.html']);
  });

  it("an unmatched app change plus an edit inside this TC's block is many-changes (a name match proves nothing)", () => {
    const c = setup("I.see('A changed');", "I.see('b');", 'unrelated');
    assert.ok(codes(c).includes('app-changes-unmatched'), codes(c).join());
    assert.ok(codes(c).includes('many-changes'), codes(c).join());
  });

  it("an edit to another TC's scenario block is not a scenario change for this TC", () => {
    const { dir, sha1 } = makeWorkspace();
    write(dir, SCENARIO_FILE, fs.readFileSync(path.join(dir, SCENARIO_FILE), 'utf8').replace('- x', '- x changed'));
    const sha2 = commitAll(dir, 'scenario of TC-ORD-002');
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', { test: { sha: sha1, dirty: false }, apps: [] });
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      startedAt: '2026-12-01T00:00:00Z',
      environment: { name: 'staging' },
      commits: { test: { sha: sha2, dirty: false }, apps: [] },
    });
    const t = run(dir).facts.cases[0].history.testCodeDiff;
    assert.equal(t.scenarioFileChanged, true);
    assert.equal(t.scenarioChanged, false);
  });
});

describe('regression: masking must not eat test titles or the filter must not wipe latest', () => {
  it('keeps a test title and an assertion text that merely contain a secret-looking word', () => {
    const lines = [
      "Scenario('TC-HAIJ-123-001: Login with invalid password', async ({ I }) => {",
      "Scenario('TC-AUTH-002: Token expired shows error', async ({ I }) => {",
      "I.see('Session expired', '.msg');",
    ];
    for (const line of lines) assert.equal(redactText(line), line);
  });

  it('still masks the value passed next to a secret-looking selector or property', () => {
    assert.equal(
      redactText("I.fillField(testUsers.qc.password, 'x');"),
      'I.fillField(testUsers.qc.password, "[REDACTED]");'
    );
    assert.equal(redactText('I fill field "#password", "Sup3rSecret"'), 'I fill field "#password", "[REDACTED]"');
    assert.equal(redactText('I.fillField(#password,Sup3rSecret)'), 'I.fillField(#password,[REDACTED])');
  });

  it('still masks the value typed into a field picked by its label', () => {
    assert.ok(!redactText('I fill field "Confirm password", "Sup3rSecret"').includes('Sup3rSecret'));
    assert.ok(!redactText("I.fillField('Confirm password', 'Sup3rSecret');").includes('Sup3rSecret'));
    assert.ok(!redactText('I fill field "#password-confirm", "Sup3rSecret"').includes('Sup3rSecret'));
    assert.ok(!redactText('I fill field "Enter your token", "abc123XYZ"').includes('abc123XYZ'));
  });

  it('masks the value typed into a field whose name only CONTAINS the key (snake_case, camelCase, capitals, JA/VI label)', () => {
    const typed = [
      'I fill field "#user_password", "Sup3rSecret"',
      'I fill field "#loginPassword", "Sup3rSecret"',
      'I fill field "#password_confirmation", "Sup3rSecret"',
      'I fill field "PASSWORD_CONFIRM", "Sup3rSecret"',
      'I fill field "パスワード", "Sup3rSecret"',
      'I fill field "Mật khẩu", "Sup3rSecret"',
      'I.fillField(#user_password,Sup3rSecret)',
      'GET /login?user_password=Sup3rSecret&next=1',
    ];
    for (const line of typed) assert.ok(!redactText(line).includes('Sup3rSecret'), line);
  });

  it('does not mask a word that only starts or ends with the key (Passed, PASSED, Bypass, tokens)', () => {
    const lines = [
      'I see "Passed", ".result"',
      'I see "PASSED", ".badge"',
      'I see "Bypass", ".x"',
      'I see "tokens", ".x"',
    ];
    for (const line of lines) assert.equal(redactText(line), line);
  });

  it('reports how many parts of a diff were masked', () => {
    const { dir, sha1 } = makeWorkspace();
    write(
      dir,
      TEST_FILE,
      "Feature('x');\nScenario('TC-ORD-001: order total', () => { I.fillField('#password', 'Sup3rSecret'); });\n"
    );
    const sha2 = commitAll(dir, 'type a password');
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', { test: { sha: sha1, dirty: false }, apps: [] });
    writeResult(dir, { uuid: 'a' });
    writeMeta(dir, {
      scope: 'full',
      startedAt: '2026-12-01T00:00:00Z',
      commits: { test: { sha: sha2, dirty: false }, apps: [] },
    });
    const [c] = run(dir).facts.cases;
    const d = c.history.testCodeDiff;
    assert.ok(!d.diffs[TEST_FILE].includes('Sup3rSecret'));
    assert.ok(d.diffMaskedCounts[TEST_FILE] > 0);
  });

  it('lists a result file it cannot read instead of silently dropping it', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    write(dir, 'allure-results/broken-result.json', '{not json');
    const r = run(dir);
    assert.deepEqual(r.facts.unreadableResults, ['broken-result.json']);
    assert.match(r.stdout, /broken-result\.json: unreadable/);
    assert.equal(r.facts.cases.length, 1);
  });

  it('leaves latest.facts.json alone when the filter matches no failing TC', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    writeResult(dir, { uuid: 'b', name: 'TC-ORD-002: ok', status: 'passed' });
    assert.equal(run(dir).facts.cases.length, 1);
    const r = run(dir, ['--tag', '@TC-ORD-002']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /left as it was/);
    assert.equal(r.facts.cases.length, 1, 'the full-run facts must survive');
  });
});

describe('analyze-failures: scenario confirmed or not (requirement-scenario-convention.md)', () => {
  const HEADER = '## Feature: Role: admin · Orders — List\n\n';
  const tc = (id: string, tag = '[AC]', body = '- Total is 1.000') =>
    `### Test Case: ${id} ${tag} Order total\n\n**Expected Result:**\n${body}\n\n`;

  function signalsFor(scenario: string, id = 'TC-ORD-001'): { codes: string[]; scenario: any } {
    const { dir } = makeWorkspace();
    write(dir, SCENARIO_FILE, scenario);
    writeResult(dir, { uuid: 'a', name: `${id}: order total` });
    const [c] = run(dir).facts.cases;
    return { codes: codes(c), scenario: c.scenario };
  }

  it('does not flag a plain [AC] case or an [AC+Code-confirmed] one', () => {
    assert.ok(!signalsFor(HEADER + tc('TC-ORD-001')).codes.includes('scenario-unconfirmed'));
    assert.ok(!signalsFor(HEADER + tc('TC-ORD-001', '[AC+Code-confirmed]')).codes.includes('scenario-unconfirmed'));
  });

  it('flags [Code-inferred] (capital C, as the convention writes it) and [AC — needs source confirmation]', () => {
    assert.ok(
      signalsFor(HEADER + tc('TC-ORD-001', '[Code-inferred][Negative]')).codes.includes('scenario-unconfirmed')
    );
    assert.ok(
      signalsFor(HEADER + tc('TC-ORD-001', '[AC — needs source confirmation]')).codes.includes('scenario-unconfirmed')
    );
  });

  it('flags a case listed in the trailing Implementation Mismatches section, even when it is not the last case', () => {
    const md =
      HEADER +
      tc('TC-ORD-001') +
      tc('TC-ORD-002') +
      '## ⚠️ Implementation Mismatches\n\n- TC-ORD-001: requirement says X, source shows Y — confirm intended behavior.\n';
    const r = signalsFor(md, 'TC-ORD-001');
    assert.ok(r.codes.includes('scenario-unconfirmed'));
    assert.match(r.scenario.mismatches[0], /requirement says X/);
  });

  it('does not let the last case swallow the mismatch section of ANOTHER case', () => {
    const md =
      HEADER +
      tc('TC-ORD-001') +
      tc('TC-ORD-002') +
      '## ⚠️ Implementation Mismatches\n\n- TC-ORD-001: requirement says X, source shows Y.\n';
    const r = signalsFor(md, 'TC-ORD-002');
    assert.ok(!r.codes.includes('scenario-unconfirmed'), 'TC-ORD-002 has no mismatch of its own');
    assert.ok(!r.scenario.excerpt.includes('Implementation Mismatches'));
    assert.deepEqual(r.scenario.mismatches, []);
  });

  it('TC-ORD-001 must not match a mismatch line of TC-ORD-0010', () => {
    const md = HEADER + tc('TC-ORD-001') + '## ⚠️ Implementation Mismatches\n\n- TC-ORD-0010: other case.\n';
    assert.ok(!signalsFor(md, 'TC-ORD-001').codes.includes('scenario-unconfirmed'));
  });
});

describe('analyze-failures: remaining branches', () => {
  it('raises env-or-data when the message looks like a connection problem', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a', message: 'connect ECONNREFUSED 127.0.0.1:3000' });
    const [c] = run(dir).facts.cases;
    assert.equal(c.hint, 'environment');
    assert.ok(codes(c).includes('env-or-data'));
  });

  it('hints "selector" for the two CodeceptJS messages of a missing element (I.see and I.seeElement)', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a', message: 'Element "#shipping" was not found by text|CSS|XPath' });
    assert.equal(run(dir).facts.cases[0].hint, 'selector');
    writeResult(dir, { uuid: 'a', message: 'Element "#place-order" is not visible on page.' });
    assert.equal(run(dir).facts.cases[0].hint, 'selector');
  });

  it('finds the test file by the TC id when the result does not name it', () => {
    const { dir } = makeWorkspace();
    write(
      dir,
      'allure-results/z-result.json',
      JSON.stringify({
        uuid: 'z',
        name: 'TC-ORD-001: order total',
        fullName: 'no path here',
        status: 'failed',
        stop: Date.parse('2026-12-02T00:00:00Z'),
        statusDetails: { message: 'expected "1" to equal "2"' },
        labels: [],
      })
    );
    assert.equal(run(dir).facts.cases[0].testFile, TEST_FILE);
  });

  it('keeps only the 20 newest snapshots under output/failure-analysis', () => {
    const { dir } = makeWorkspace();
    for (let i = 0; i < 25; i++)
      write(dir, `output/failure-analysis/2020-01-01T00-00-${String(i).padStart(2, '0')}/x`, 'x');
    writeResult(dir, { uuid: 'a' });
    assert.equal(run(dir).status, 0);
    const kept = fs
      .readdirSync(path.join(dir, 'output', 'failure-analysis'), { withFileTypes: true })
      .filter((e) => e.isDirectory());
    assert.equal(kept.length, 20);
    assert.ok(!fs.existsSync(path.join(dir, 'output', 'failure-analysis', '2020-01-01T00-00-00')), 'oldest removed');
  });

  it('prints usage for --help and touches nothing', () => {
    const { dir } = makeWorkspace();
    const r = run(dir, ['--help']);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /Usage: node scripts\/analyze-failures\.js/);
    assert.ok(!fs.existsSync(path.join(dir, 'output', 'failure-analysis')));
  });
});

describe('analyze-failures: requirement saved in docs/requirements/', () => {
  const KEY = 'HAIJ-123';
  const TC = 'TC-HAIJ-123-001';
  const REQ = `docs/requirements/${KEY}/requirement.md`;
  const REQ_V1 = '# Requirement: HAIJ-123\n\n## Acceptance Criteria\n- Tax is 8 %\n';

  /** Baseline commit = the last PASS: scenario, test, and (unless `withRequirement` is false) the requirement. */
  function setup(withRequirement = true, scenarioKey: string | null = KEY, tcId = TC) {
    const { dir } = makeWorkspace();
    const source = scenarioKey ? `<!-- Source: Redmine ${scenarioKey}, app repo web @ main/abc -->\n` : '';
    write(
      dir,
      SCENARIO_FILE,
      `${source}## Feature: Role: admin · Orders — List\n\n### Test Case: ${tcId} [AC] Total\n\n**Expected Result:**\n- Total is 1.000\n`
    );
    write(dir, TEST_FILE, `Feature('x');\nScenario('${tcId}: total', () => {});\n`);
    if (withRequirement) write(dir, REQ, REQ_V1);
    const sha1 = commitAll(dir, 'baseline = last PASS');
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', { test: { sha: sha1, dirty: false }, apps: [] }, 'x', tcId);
    writeResult(dir, { uuid: 'a', name: `${tcId}: total` });
    writeMeta(dir, {
      scope: 'full',
      startedAt: '2026-12-01T00:00:00Z',
      commits: { test: { sha: sha1, dirty: false }, apps: [] },
    });
    return { dir, sha1 };
  }
  const only = (dir: string) => run(dir).facts.cases[0];

  it('does nothing when the requirement is the same as at the last PASS, and says where it is', () => {
    const { dir } = setup();
    const c = only(dir);
    assert.deepEqual(c.requirement, { key: KEY, files: [REQ] });
    assert.equal(c.history.requirementDiff.changed, false);
    assert.ok(!codes(c).includes('requirement-changed'));
  });

  it('raises requirement-changed with the diff when the requirement was edited and committed since', () => {
    const { dir } = setup();
    write(dir, REQ, REQ_V1.replace('8 %', '10 %'));
    commitAll(dir, 'AC changed');
    const c = only(dir);
    assert.ok(codes(c).includes('requirement-changed'));
    const f = c.history.requirementDiff.files[0];
    assert.equal(f.state, 'changed');
    assert.match(f.diff, /-- Tax is 8 %/);
    assert.match(f.diff, /\+- Tax is 10 %/);
    assert.equal(f.uncommitted, false);
  });

  it('does not read a formatting-only edit (spacing, bullets, blank lines, CRLF) as a change', () => {
    const { dir } = setup();
    write(dir, REQ, '# Requirement:   HAIJ-123\r\n\r\n\r\n## Acceptance Criteria  \r\n*   Tax is 8 %   \r\n\r\n');
    commitAll(dir, 'reformat');
    const c = only(dir);
    const f = c.history.requirementDiff.files[0];
    assert.equal(f.state, 'unchanged');
    assert.equal(f.formattingOnly, true);
    assert.equal(c.history.requirementDiff.changed, false);
    assert.ok(!codes(c).includes('requirement-changed'));
  });

  it('still catches a real change that comes together with a reformat', () => {
    const { dir } = setup();
    write(dir, REQ, '# Requirement: HAIJ-123\n\n\n## Acceptance Criteria\n*   Tax is 10 %\n');
    assert.ok(codes(only(dir)).includes('requirement-changed'));
  });

  it('treats a changed number or word as a change, not formatting', () => {
    const { dir } = setup();
    write(dir, REQ, REQ_V1.replace('Tax is 8 %', 'Tax is 8%'));
    assert.ok(codes(only(dir)).includes('requirement-changed'), '"8 %" and "8%" are different text');
  });

  it('counts a requirement refreshed in the working tree but not committed yet', () => {
    const { dir } = setup();
    write(dir, REQ, REQ_V1.replace('8 %', '10 %'));
    const c = only(dir);
    assert.ok(codes(c).includes('requirement-changed'));
    assert.equal(c.history.requirementDiff.files[0].uncommitted, true);
  });

  it('is not "no-code-change" when only the requirement changed', () => {
    const { dir } = setup();
    write(dir, REQ, REQ_V1.replace('8 %', '10 %'));
    assert.ok(!codes(only(dir)).includes('no-code-change'));
  });

  it('masks a secret that appears in the requirement diff', () => {
    const { dir } = setup();
    write(dir, REQ, `${REQ_V1}- login with password: Sup3rSecret\n`);
    const f = only(dir).history.requirementDiff.files[0];
    assert.ok(!f.diff.includes('Sup3rSecret'));
    assert.ok(f.maskedCount > 0);
  });

  it('a requirement file that did not exist at the last PASS gives no baseline, not a change', () => {
    const { dir } = setup(false);
    write(dir, REQ, REQ_V1);
    const c = only(dir);
    assert.equal(c.history.requirementDiff.status, 'no-baseline');
    assert.deepEqual(
      codes(c).filter((x) => x.startsWith('requirement-')),
      ['requirement-no-baseline']
    );
  });

  it('a spec-delta.md that appeared since the last PASS is a change', () => {
    const { dir } = setup();
    write(dir, `docs/requirements/${KEY}/spec-delta.md`, '# delta\n- client changed the tax\n');
    assert.ok(codes(only(dir)).includes('requirement-changed'));
  });

  it('finds the folder from the scenario Source comment when the TC id carries no issue key', () => {
    const { dir } = setup(true, KEY, 'TC-CSV-001');
    assert.equal(only(dir).requirement.key, KEY);
  });

  it('matches the folder name case-insensitively', () => {
    const { dir } = setup(true, null, 'TC-haij-123-001');
    fs.renameSync(path.join(dir, 'docs/requirements/HAIJ-123'), path.join(dir, 'docs/requirements/haij-123'));
    assert.equal(only(dir).requirement.key, 'haij-123');
  });

  it('has no requirement for a TC whose id and scenario point to no folder (CSV)', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    const c = only(dir);
    assert.equal(c.requirement, null);
    assert.equal(c.history.requirementDiff, null);
  });

  it('is unavailable (no signal) when the last PASS commit is not in this clone', () => {
    const { dir } = setup();
    writePeriod(
      dir,
      'p1',
      '2026-11-01T00:00:00Z',
      'pass',
      { test: { sha: 'f'.repeat(40), dirty: false }, apps: [] },
      'x',
      TC
    );
    const c = only(dir);
    assert.equal(c.history.requirementDiff.status, 'unavailable');
    assert.ok(!codes(c).includes('requirement-changed'));
  });
});

describe('analyze-failures: requirement sections, reconciliation and hints', () => {
  const KEY = 'HAIJ-123';
  const TC = 'TC-HAIJ-123-001';
  const REQ = `docs/requirements/${KEY}/requirement.md`;
  const GAP = `docs/requirements/${KEY}/scenario-gap-report.md`;
  const full = (o: { title?: string; desc?: string; ac?: string; att?: string; hist?: string; extra?: string } = {}) =>
    `# ${o.title ?? 'Requirement: HAIJ-123 — Checkout'}\n\n## Description\n${o.desc ?? 'Customer can pay by cash.'}\n\n` +
    `## Acceptance Criteria\n${o.ac ?? '- Total includes 8 % tax'}\n\n## Attachments\n${o.att ?? '- spec.pdf (pdf)'}\n\n` +
    `## History Notes\n${o.hist ?? '- no change'}\n${o.extra ?? ''}`;
  const SCENARIO = `<!-- Source: Redmine ${KEY}, app repo web @ main/abc -->\n## Feature: Role: admin · Orders — List\n\n### Test Case: ${TC} [AC] Total\n\n**Expected Result:**\n- Total is 1.080 (subtotal plus tax)\n`;

  function setup(requirement: string) {
    const { dir } = makeWorkspace();
    write(dir, SCENARIO_FILE, SCENARIO);
    write(dir, TEST_FILE, `Feature('x');\nScenario('${TC}: total', () => {});\n`);
    write(dir, REQ, requirement);
    const sha1 = commitAll(dir, 'baseline = last PASS');
    writePeriod(dir, 'p1', '2026-11-01T00:00:00Z', 'pass', { test: { sha: sha1, dirty: false }, apps: [] }, 'x', TC);
    writeResult(dir, { uuid: 'a', name: `${TC}: total` });
    const meta = (sha: string) =>
      writeMeta(dir, {
        scope: 'full',
        startedAt: '2026-12-01T00:00:00Z',
        commits: { test: { sha, dirty: false }, apps: [] },
      });
    meta(sha1);
    return { dir, sha1, meta };
  }
  const facts = (dir: string) => run(dir).facts.cases[0];
  const signalsOf = (dir: string) => codes(facts(dir)).filter((c) => c.startsWith('requirement-'));

  describe('sections', () => {
    it('Description only → minor change, not a blocker', () => {
      const { dir } = setup(full());
      write(dir, REQ, full({ desc: 'Customer can pay by card.' }));
      const c = facts(dir);
      assert.deepEqual(signalsOf(dir), ['requirement-minor-change']);
      assert.equal(c.history.requirementDiff.changed, true);
      assert.equal(c.history.requirementDiff.blocking, false);
    });

    it('Attachments only, or the title only → minor change', () => {
      const { dir } = setup(full());
      write(dir, REQ, full({ att: '- spec.pdf (pdf)\n- mock.png (image)' }));
      assert.deepEqual(signalsOf(dir), ['requirement-minor-change']);
      write(dir, REQ, full({ title: 'Requirement: HAIJ-123 — Checkout page' }));
      assert.deepEqual(signalsOf(dir), ['requirement-minor-change']);
    });

    it('Acceptance Criteria or History Notes → blocker', () => {
      const { dir } = setup(full());
      write(dir, REQ, full({ ac: '- Total includes 10 % tax' }));
      assert.deepEqual(signalsOf(dir), ['requirement-changed']);
      write(dir, REQ, full({ hist: '- AC updated in comment #4' }));
      assert.deepEqual(signalsOf(dir), ['requirement-changed']);
    });

    it('Description is the AC when the issue has no AC field of its own → blocker', () => {
      const derived = full({ ac: 'No explicit AC field — derived from Description' });
      const { dir } = setup(derived);
      write(dir, REQ, full({ ac: 'No explicit AC field — derived from Description', desc: 'Customer pays 10 % tax.' }));
      assert.deepEqual(signalsOf(dir), ['requirement-changed']);
    });

    it('an unknown section, or a file with no headings at all, is a blocker', () => {
      const { dir } = setup(full());
      write(dir, REQ, full({ extra: '\n## Business Rules\n- new rule\n' }));
      assert.deepEqual(signalsOf(dir), ['requirement-changed']);
      write(dir, REQ, 'just some text without any heading\n');
      assert.deepEqual(signalsOf(dir), ['requirement-changed']);
    });

    it('reports which sections changed', () => {
      const { dir } = setup(full());
      write(dir, REQ, full({ desc: 'Customer can pay by card.', ac: '- Total includes 10 % tax' }));
      const sections = facts(dir).history.requirementDiff.files[0].sections;
      assert.deepEqual(
        sections.filter((s: any) => s.changed).map((s: any) => [s.name, s.blocking]),
        [
          ['Description', false],
          ['Acceptance Criteria', true],
        ]
      );
    });
  });

  describe('reconciliation by a scenario sync', () => {
    /** Requirement edited (commit 1), then a sync applied: gap report + scenario edit (commit 2). */
    function synced(opts: { applied?: boolean; touchScenario?: boolean; sameCommit?: boolean } = {}) {
      const { dir, sha1, meta } = setup(full());
      const gap =
        opts.applied === false
          ? '# gap\n## Proposed changes\n'
          : '# gap\n## Proposed changes\n## Sync applied\n- GAP-001\n';
      write(dir, REQ, full({ ac: '- Total includes 10 % tax' }));
      if (!opts.sameCommit) commitAll(dir, 'AC changed');
      write(dir, GAP, gap);
      if (opts.touchScenario !== false) write(dir, SCENARIO_FILE, SCENARIO.replace('1.080', '1.100'));
      const head = commitAll(dir, opts.sameCommit ? 'AC changed + sync' : 'sync applied');
      meta(head);
      return { dir, sha1, meta };
    }

    it('a requirement change followed by an applied sync is reconciled, not a blocker', () => {
      const { dir } = synced();
      assert.deepEqual(signalsOf(dir), ['requirement-reconciled']);
      const rd = facts(dir).history.requirementDiff;
      assert.equal(rd.blocking, true);
      assert.ok(rd.reconciled.requirementCommit && rd.reconciled.gapReportCommit && rd.reconciled.scenarioCommit);
    });

    it('stays a blocker when the gap report has no "Sync applied" (nothing was applied)', () => {
      assert.deepEqual(signalsOf(synced({ applied: false }).dir), ['requirement-changed']);
    });

    it('stays a blocker when the sync did not touch the scenario', () => {
      assert.deepEqual(signalsOf(synced({ touchScenario: false }).dir), ['requirement-changed']);
    });

    it('stays a blocker when the requirement and the report came in the same commit (order unknown)', () => {
      assert.deepEqual(signalsOf(synced({ sameCommit: true }).dir), ['requirement-changed']);
    });

    it('stays a blocker when the applied report is OLDER than the requirement change (an earlier sync)', () => {
      const { dir, meta } = setup(full());
      write(dir, GAP, '# gap\n## Sync applied\n- GAP-001\n');
      commitAll(dir, 'an earlier sync');
      write(dir, REQ, full({ ac: '- Total includes 10 % tax' }));
      commitAll(dir, 'AC changed');
      write(dir, SCENARIO_FILE, SCENARIO.replace('1.080', '1.100'));
      meta(commitAll(dir, 'scenario edited for another reason'));
      assert.deepEqual(signalsOf(dir), ['requirement-changed']);
    });

    it('stays a blocker when the requirement changed AGAIN after the sync', () => {
      const { dir, meta } = synced();
      write(dir, REQ, full({ ac: '- Total includes 12 % tax' }));
      meta(commitAll(dir, 'AC changed again'));
      assert.deepEqual(signalsOf(dir), ['requirement-changed']);
    });

    it('stays a blocker when the requirement changed again in a commit made AFTER the run', () => {
      const { dir } = synced();
      write(dir, REQ, full({ ac: '- Total includes 12 % tax' }));
      commitAll(dir, 'AC changed after the run, nobody synced'); // run-meta still names the commit of the run
      assert.deepEqual(signalsOf(dir), ['requirement-changed']);
    });

    it('stays a blocker when the gap report is not committed', () => {
      const { dir } = synced();
      fs.appendFileSync(path.join(dir, GAP), '\nedited after the commit\n');
      assert.deepEqual(signalsOf(dir), ['requirement-changed']);
    });
  });

  describe('hints', () => {
    it('lists the changed lines that share a word or number with the scenario, and counts the others', () => {
      const { dir } = setup(full());
      write(dir, REQ, full({ ac: '- Total includes 10 % tax', desc: 'Customer can pay by card.' }));
      const f = facts(dir).history.requirementDiff.files[0];
      assert.ok(f.relatedLines.some((l: string) => /Total includes 10 % tax/.test(l)));
      assert.ok(!f.relatedLines.some((l: string) => /pay by card/.test(l)));
      assert.ok(f.unrelatedLineCount >= 1);
    });

    it('never lowers the signal: whatever the hint says, a changed AC is still a blocker', () => {
      const { dir } = setup(full());
      write(dir, REQ, full({ ac: '- Refund within 30 days' }));
      const c = facts(dir);
      const f = c.history.requirementDiff.files[0];
      assert.ok(!f.relatedLines.some((l: string) => /Refund/.test(l)), 'the new line shares nothing with the scenario');
      assert.ok(
        f.relatedLines.some((l: string) => /Total includes 8 % tax/.test(l)),
        'the removed line does'
      );
      assert.ok(codes(c).includes('requirement-changed'));
    });
  });
});

describe('analyze-failures: several runs of one TC (run-multiple browsers / viewports)', () => {
  const T = (n: number) => `pid-${n}-worker-main`;

  it('a TC that fails on one viewport and passes on another is analysed, not "recovered" and not flaky', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'tablet', thread: T(2), status: 'broken', stop: 1000 });
    writeResult(dir, { uuid: 'mobile', thread: T(3), status: 'passed', stop: 2000 }); // finishes last
    const r = run(dir);
    assert.deepEqual(r.facts.recoveredAfterRetry, []);
    const [c] = r.facts.cases;
    assert.equal(c.id, 'TC-ORD-001');
    assert.equal(c.flaky, false);
    const { total, failed, passed, otherFailures } = c.configurations;
    assert.deepEqual({ total, failed, passed, otherFailures }, { total: 2, failed: 1, passed: 1, otherFailures: [] });
    assert.ok(codes(c).includes('fails-in-some-configurations'));
    assert.ok(!codes(c).includes('flaky'));
  });

  it('a failure that a retry of the SAME run recovered is still "recovered after retry"', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'try1', thread: T(1), status: 'broken', stop: 1000 });
    writeResult(dir, { uuid: 'try2', thread: T(1), status: 'passed', stop: 2000 });
    const r = run(dir);
    assert.deepEqual(r.facts.recoveredAfterRetry, ['TC-ORD-001']);
    assert.equal(r.facts.cases.length, 0);
  });

  it('flaky only when a fail and a pass happened in the same run', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'd1', thread: T(1), status: 'broken', stop: 1000 });
    writeResult(dir, { uuid: 'd2', thread: T(1), status: 'passed', stop: 1500 });
    writeResult(dir, { uuid: 't1', thread: T(2), status: 'broken', stop: 2000 });
    const [c] = run(dir).facts.cases;
    assert.equal(c.flaky, true);
    assert.ok(codes(c).includes('flaky'));
  });

  it('analyses the failing result, even when another run finished later', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'f', thread: T(1), status: 'failed', stop: 1000, message: 'expected "A" but got "B"' });
    writeResult(dir, { uuid: 'p', thread: T(2), status: 'passed', stop: 9000, message: '' });
    assert.match(run(dir).facts.cases[0].assertion.message, /expected "A" but got "B"/);
  });

  it('keeps the evidence of every configuration apart, tagged with its configuration and outcome', () => {
    const { dir } = makeWorkspace();
    const name = 'TC-ORD-001__order_total.failed.png';
    write(dir, `output/responsive_tablet_2/${name}`, 'TABLET');
    write(dir, `output/responsive_mobile_3/${name}`, 'MOBILE');
    write(dir, 'output/responsive_desktop_1/videos/TC-ORD-001__order_total.passed.webm', 'DESKTOP');
    writeResult(dir, { uuid: 'd', thread: T(1), status: 'passed', stop: 1000 });
    writeResult(dir, { uuid: 't', thread: T(2), status: 'broken', stop: 2000 });
    writeResult(dir, { uuid: 'm', thread: T(3), status: 'broken', stop: 3000 });
    const [c] = run(dir).facts.cases;
    const shots = c.evidence.filter((e: any) => e.kind === 'screenshot');
    assert.equal(shots.length, 2, 'the same file name in two configurations must not collapse into one');
    for (const e of shots) {
      assert.equal(e.outcome, 'failed');
      assert.equal(
        fs.readFileSync(path.join(dir, e.file), 'utf8'),
        e.configuration === 'responsive_tablet_2' ? 'TABLET' : 'MOBILE'
      );
    }
    const video = c.evidence.find((e: any) => e.kind === 'video');
    assert.deepEqual([video.configuration, video.outcome], ['responsive_desktop_1', 'passed']);
    assert.deepEqual([...c.configurations.failedIn].sort(), ['responsive_mobile_3', 'responsive_tablet_2']);
    assert.ok(codes(c).includes('fails-in-some-configurations'));
  });

  it('keeps the message of every failing configuration, not only the last one', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 't', thread: T(2), status: 'broken', stop: 1000, message: 'tablet: #total not visible' });
    writeResult(dir, {
      uuid: 'm',
      thread: T(3),
      status: 'broken',
      stop: 2000,
      message: 'mobile: expected "A" but got "B"',
    });
    const [c] = run(dir).facts.cases;
    assert.match(c.assertion.message, /mobile/);
    assert.equal(c.configurations.otherFailures.length, 1);
    assert.match(c.configurations.otherFailures[0].message, /tablet: #total not visible/);
  });

  it('leaves out the artifacts of an EARLIER run still lying in output/ (only npm test clears it)', () => {
    const { dir } = makeWorkspace();
    const old = 'output/responsive_tablet_2/TC-ORD-001__order_total.failed.png';
    const fresh = 'output/responsive_mobile_3/TC-ORD-001__order_total.failed.png';
    write(dir, old, 'OLD RUN');
    write(dir, fresh, 'THIS RUN');
    const started = Date.parse('2026-12-01T10:00:00Z');
    fs.utimesSync(path.join(dir, old), new Date(started - 3600_000), new Date(started - 3600_000));
    fs.utimesSync(path.join(dir, fresh), new Date(started + 60_000), new Date(started + 60_000));
    writeMeta(dir, {
      scope: 'full',
      startedAt: new Date(started).toISOString(),
      commits: { test: { sha: null }, apps: [] },
    });
    writeResult(dir, { uuid: 't', thread: T(2), status: 'passed', stop: started + 30_000 });
    writeResult(dir, { uuid: 'm', thread: T(3), status: 'broken', stop: started + 60_000 });
    const [c] = run(dir).facts.cases;
    assert.equal(c.staleArtifactsSkipped, 1);
    assert.deepEqual(c.configurations.failedIn, ['responsive_mobile_3']);
    const shots = c.evidence.filter((e: any) => e.kind === 'screenshot' && e.configuration);
    assert.deepEqual(
      shots.map((e: any) => fs.readFileSync(path.join(dir, e.file), 'utf8')),
      ['THIS RUN']
    );
  });

  it('without run-meta.json nothing tells an old file from a new one: every artifact is kept', () => {
    const { dir } = makeWorkspace();
    write(dir, 'output/TC-ORD-001__order_total.failed.png', 'x');
    fs.utimesSync(path.join(dir, 'output/TC-ORD-001__order_total.failed.png'), new Date(0), new Date(0));
    writeResult(dir, { uuid: 'a' });
    const [c] = run(dir).facts.cases;
    assert.equal(c.staleArtifactsSkipped, 0);
    assert.ok(c.evidence.some((e: any) => e.kind === 'screenshot' && e.file));
  });

  it('no thread label at all (an older reporter): every result is one run, as before', () => {
    const { dir } = makeWorkspace();
    writeResult(dir, { uuid: 'a', status: 'broken', stop: 1000 });
    writeResult(dir, { uuid: 'b', status: 'passed', stop: 2000 });
    assert.deepEqual(run(dir).facts.recoveredAfterRetry, ['TC-ORD-001']);
  });
});

describe('analyze-failures: environment of the last PASS', () => {
  function withEnv(pass: Record<string, unknown> | null, now: Record<string, unknown> | null): string[] {
    const { dir, sha1 } = makeWorkspace();
    write(
      dir,
      'test-history/history/p1.json',
      JSON.stringify({
        id: 'p1',
        createdAt: '2026-11-01T00:00:00Z',
        scope: 'full',
        environment: pass,
        commits: { test: { sha: sha1, dirty: false }, apps: [] },
        run: { startedAt: 'x' },
        tcs: [{ id: 'TC-ORD-001', status: 'pass' }],
      })
    );
    writeMeta(dir, {
      scope: 'full',
      environment: now,
      startedAt: '2026-12-01T00:00:00Z',
      commits: { test: { sha: sha1, dirty: false }, apps: [] },
    });
    writeResult(dir, { uuid: 'a' });
    return run(dir)
      .facts.cases[0].signals.filter((s: any) => s.code === 'environment-differs')
      .map((s: any) => s.detail);
  }

  it('the same name on another URL is another environment', () => {
    const d = withEnv(
      { name: 'staging', websiteUrl: 'https://staging.a', apiUrl: null },
      { name: 'staging', websiteUrl: 'https://staging.b', apiUrl: null }
    );
    assert.equal(d.length, 1);
    assert.match(d[0], /websiteUrl "https:\/\/staging\.a" → "https:\/\/staging\.b"/);
  });

  it('a name recorded on one side only is not a difference when the URL matches', () => {
    const d = withEnv(
      { name: 'staging', websiteUrl: 'https://staging.a', apiUrl: null },
      { name: null, websiteUrl: 'https://staging.a', apiUrl: null }
    );
    assert.deepEqual(d, []);
  });

  it('nothing comparable on both sides is reported as unknown', () => {
    const d = withEnv(
      { name: 'staging', websiteUrl: null, apiUrl: null },
      { name: null, websiteUrl: 'https://a', apiUrl: null }
    );
    assert.equal(d.length, 1);
    assert.match(d[0], /unknown/);
  });
});

describe('analyze-failures: files changed after the run', () => {
  const meta = (dir: string, sha: string, dirty: boolean, apps: unknown[] = []) =>
    writeMeta(dir, { startedAt: '2026-12-01T00:00:00Z', commits: { test: { sha, dirty }, apps } });

  it('flags a test file fixed and an app pulled after the run: the disk is not what failed', () => {
    const { dir, sha1 } = makeWorkspace();
    const appDir = path.join(dir, '.app-under-test', 'web');
    initRepo(appDir);
    write(appDir, 'src/a.js', 'v1');
    const a1 = commitAll(appDir, 'v1');
    writeResult(dir, { uuid: 'a' });
    meta(dir, sha1, false, [{ repo: 'web', sha: a1 }]);
    write(dir, TEST_FILE, "Feature('x');\nScenario('TC-ORD-001: order total', () => { /* fixed */ });\n");
    commitAll(dir, 'fix the test after the run');
    write(appDir, 'src/a.js', 'v2');
    const a2 = commitAll(appDir, 'v2');
    const [c] = run(dir).facts.cases;
    assert.deepEqual(c.changedSinceRun.files, [TEST_FILE]);
    assert.deepEqual(c.changedSinceRun.apps, [{ repo: 'web', runSha: a1, headSha: a2, dirty: false }]);
    assert.ok(codes(c).includes('changed-since-run'));
  });

  it('flags an uncommitted edit of the scenario made after a clean run', () => {
    const { dir, sha1 } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    meta(dir, sha1, false);
    fs.appendFileSync(path.join(dir, SCENARIO_FILE), '- edited after the run\n');
    const [c] = run(dir).facts.cases;
    assert.deepEqual(c.changedSinceRun.files, [SCENARIO_FILE]);
  });

  it('a run on uncommitted code: an edit made BEFORE the run started is what ran, one made after is not', () => {
    const { dir, sha1 } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    meta(dir, sha1, true);
    write(dir, TEST_FILE, "Feature('x');\nScenario('TC-ORD-001: order total', () => { /* wip */ });\n");
    const before = new Date('2026-11-30T00:00:00Z');
    fs.utimesSync(path.join(dir, TEST_FILE), before, before);
    let [c] = run(dir).facts.cases;
    assert.deepEqual(c.changedSinceRun.files, []);
    assert.ok(!codes(c).includes('changed-since-run'));

    fs.appendFileSync(path.join(dir, TEST_FILE), '// edited after the run\n');
    [c] = run(dir).facts.cases;
    assert.deepEqual(c.changedSinceRun.files, [TEST_FILE]);
  });

  it('nothing changed: no signal; the run commit unknown: null', () => {
    const { dir, sha1 } = makeWorkspace();
    writeResult(dir, { uuid: 'a' });
    meta(dir, sha1, false);
    let [c] = run(dir).facts.cases;
    assert.deepEqual(c.changedSinceRun, { testCommit: sha1, files: [], apps: [] });
    assert.ok(!codes(c).includes('changed-since-run'));

    meta(dir, '', false);
    [c] = run(dir).facts.cases;
    assert.equal(c.changedSinceRun, null);
  });
});
