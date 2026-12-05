/**
 * Unit tests for scripts/generate-fail-report.js and scripts/clean-artifacts.js.
 *
 * The fail report is what QC reads first after a run, and every defect here is silent:
 * a category hint pointing at the wrong fix-rerun gate (an assertion labelled
 * `selector` reads as "ALLOW locator change"), a CLI-log parser that finds no test
 * titles, or attachments that never show up. None of that fails a run — it just
 * produces a confident, wrong report.
 *
 * Run: npm run test:unit — no browser, no app under test.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

const REPORT_SCRIPT = path.resolve(__dirname, '..', '..', 'scripts', 'generate-fail-report.js');
const CLEAN_SCRIPT = path.resolve(__dirname, '..', '..', 'scripts', 'clean-artifacts.js');

interface AllureResult {
  uuid?: string;
  name?: string;
  fullName?: string;
  status?: string;
  start?: number;
  stop?: number;
  statusDetails?: { message?: string; trace?: string };
  labels?: { name: string; value: string }[];
  steps?: unknown[];
  attachments?: { name: string; source: string }[];
}

function makeWorkspace(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fail-report-test-'));
  fs.mkdirSync(path.join(dir, 'allure-results'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'docs', 'scenarios'), { recursive: true });
  return dir;
}

function writeResult(dir: string, name: string, result: AllureResult): void {
  fs.writeFileSync(path.join(dir, 'allure-results', `${name}-result.json`), JSON.stringify(result), 'utf8');
}

function failedResult(overrides: Partial<AllureResult> & { message?: string; trace?: string } = {}): AllureResult {
  return {
    uuid: overrides.uuid || 'u1',
    name: overrides.name || 'TC-X-001: case',
    fullName: overrides.fullName || 'tests/e2e/features/x/x_test.ts: TC-X-001',
    status: overrides.status || 'failed',
    start: 1,
    stop: 2,
    statusDetails: { message: overrides.message || 'boom', trace: overrides.trace || 'at x_test.ts:1' },
    labels: overrides.labels || [],
    steps: overrides.steps || [],
    attachments: overrides.attachments || [],
  };
}

function run(dir: string, args: string[] = []) {
  let status = 0;
  let stdout = '';
  let stderr = '';
  try {
    stdout = execFileSync(process.execPath, [REPORT_SCRIPT, ...args], { cwd: dir, encoding: 'utf8' });
  } catch (err) {
    status = err.status;
    stdout = err.stdout || '';
    stderr = err.stderr || '';
  }
  const latest = path.join(dir, 'output', 'fail-reports', 'latest.md');
  const report = fs.existsSync(latest) ? fs.readFileSync(latest, 'utf8') : null;
  return { status, stdout, stderr, report };
}

function categoryOf(report: string, tcId: string): string {
  const row = report.split('\n').find((l) => l.startsWith('| ') && l.includes(tcId) && l.includes('`'));
  assert.ok(row, `no table row for ${tcId}`);
  return row.match(/`([a-z-]+)`/)[1];
}

describe('fail report: failure classification', () => {
  it('classifies on the message, never on the stack trace', () => {
    const dir = makeWorkspace();
    // A login-feature trace used to make every failure in it look like test-data.
    writeResult(
      dir,
      'a',
      failedResult({
        uuid: 'a',
        name: 'TC-TIMEOUT-001: timeout',
        message: 'Timeout 10000ms exceeded while waiting for element "#dashboard"',
        trace: 'TimeoutError\n at login.page.ts:30\n Test failed',
      })
    );
    // "403" inside a money assertion used to be classified as auth.
    writeResult(
      dir,
      'b',
      failedResult({
        uuid: 'b',
        name: 'TC-ASSERT-002: order total',
        message: 'expected "1.403.000đ" to equal "1.503.000đ"',
      })
    );
    writeResult(
      dir,
      'c',
      failedResult({
        uuid: 'c',
        name: 'TC-ASSERT-003: login message',
        message: 'expected web page to include "Login failed"',
      })
    );
    writeResult(
      dir,
      'd',
      failedResult({ uuid: 'd', name: 'TC-ENV-004: env', message: 'page.goto: net::ERR_CONNECTION_REFUSED' })
    );
    writeResult(
      dir,
      'e',
      failedResult({
        uuid: 'e',
        name: 'TC-DATA-005: seed',
        message: 'testDataSeed: create "user" failed (500) POST /api/users',
      })
    );
    writeResult(
      dir,
      'f',
      failedResult({
        uuid: 'f',
        name: 'TC-SEL-006: selector',
        message: 'Element "#submit" was not found by text|CSS|XPath',
      })
    );
    writeResult(
      dir,
      'g',
      failedResult({
        uuid: 'g',
        name: 'TC-AUTH-007: permission',
        message: 'Request failed with status code 403 Forbidden',
      })
    );

    const { status, report } = run(dir);
    assert.equal(status, 2);
    assert.equal(categoryOf(report, 'TC-TIMEOUT-001'), 'timeout');
    assert.equal(categoryOf(report, 'TC-ASSERT-002'), 'assertion');
    assert.equal(categoryOf(report, 'TC-ASSERT-003'), 'assertion');
    assert.equal(categoryOf(report, 'TC-ENV-004'), 'environment');
    assert.equal(categoryOf(report, 'TC-DATA-005'), 'test-data');
    assert.equal(categoryOf(report, 'TC-SEL-006'), 'selector');
    assert.equal(categoryOf(report, 'TC-AUTH-007'), 'auth');
  });

  it('orders rows by fix-rerun triage priority, then by TC id', () => {
    const dir = makeWorkspace();
    writeResult(
      dir,
      'a',
      failedResult({ uuid: 'a', name: 'TC-B-002: assertion', message: 'expected "a" to equal "b"' })
    );
    writeResult(
      dir,
      'b',
      failedResult({ uuid: 'b', name: 'TC-C-003: env', message: 'page.goto: net::ERR_CONNECTION_REFUSED' })
    );
    writeResult(
      dir,
      'c',
      failedResult({ uuid: 'c', name: 'TC-A-001: selector', message: 'Element "#x" was not found by text|CSS|XPath' })
    );

    const { report } = run(dir);
    const order = report
      .split('\n')
      .filter((l) => /^\| \d+ \|/.test(l))
      .map((l) => l.split('|')[2].trim());
    assert.deepEqual(order, ['TC-C-003', 'TC-A-001', 'TC-B-002']);
  });

  it('shows the strictest gate when one row holds several categories', () => {
    const dir = makeWorkspace();
    const labels = (thread: string) => [{ name: 'thread', value: thread }];
    // selector alone would read as "ALLOW one locator/wait round"; the assertion attempt must win.
    writeResult(
      dir,
      'a',
      failedResult({
        uuid: 'a',
        name: 'TC-M-001: mixed',
        message: 'Element "#x" was not found by text|CSS|XPath',
        labels: labels('pid-1'),
      })
    );
    writeResult(
      dir,
      'b',
      failedResult({
        uuid: 'b',
        name: 'TC-M-001: mixed',
        message: 'expected "a" to equal "b"',
        labels: labels('pid-2'),
      })
    );

    const { report } = run(dir);
    const row = report.split('\n').find((l) => l.includes('TC-M-001'));
    assert.match(row, /STOP → QC/);
    assert.doesNotMatch(row, /ALLOW/);
  });
});

describe('fail report: evidence and traceability', () => {
  it('reads attachments from the result itself, test level and nested steps', () => {
    const dir = makeWorkspace();
    writeResult(
      dir,
      'a',
      failedResult({
        attachments: [{ name: 'log', source: 'top-attachment.txt' }],
        steps: [{ name: 'I click', attachments: [{ name: 'screenshot', source: 'deep-attachment.png' }], steps: [] }],
      })
    );
    const { report } = run(dir);
    assert.match(report, /allure-results\/top-attachment\.txt/);
    assert.match(report, /allure-results\/deep-attachment\.png/);
  });

  it('links the scenario by exact TC id, including subfolders', () => {
    const dir = makeWorkspace();
    fs.mkdirSync(path.join(dir, 'docs', 'scenarios', 'auth'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'docs', 'scenarios', 'edge.md'), '### TC-AUTH-0011: edge\n', 'utf8');
    fs.writeFileSync(path.join(dir, 'docs', 'scenarios', 'auth', 'login.md'), '### TC-AUTH-001: login\n', 'utf8');
    writeResult(dir, 'a', failedResult({ name: 'TC-AUTH-001: login', message: 'expected "a" to equal "b"' }));

    const { report } = run(dir);
    assert.match(report, /docs\/scenarios\/auth\/login\.md/);
    assert.doesNotMatch(report, /edge\.md/);
  });
});

describe('fail report: repeated attempts', () => {
  it('groups attempts of one TC and flags a suspected flaky case', () => {
    const dir = makeWorkspace();
    const labels = (thread: string) => [
      { name: 'parentSuite', value: 'Role: qc · Auth' },
      { name: 'thread', value: thread },
    ];
    writeResult(
      dir,
      'a',
      failedResult({
        uuid: 'a',
        name: 'TC-F-001: flaky',
        message: 'expected "a" to equal "b"',
        labels: labels('pid-1'),
      })
    );
    writeResult(
      dir,
      'b',
      failedResult({
        uuid: 'b',
        name: 'TC-F-001: flaky',
        message: 'Element "#x" was not found by text|CSS|XPath',
        labels: labels('pid-2'),
      })
    );
    writeResult(dir, 'c', { uuid: 'c', name: 'TC-F-001: flaky', status: 'passed', labels: labels('pid-3') });

    const { report } = run(dir);
    assert.match(report, /2\/3 ⚠️ flaky/);
    assert.match(report, /pid-1/);
    assert.match(report, /pid-2/);
    assert.match(report, /Message khác ở lần chạy khác/);
    assert.equal(report.split('\n').filter((l) => l.includes('TC-F-001: flaky |')).length, 1);
  });

  it('treats a skipped attempt as neither a run nor a pass', () => {
    const dir = makeWorkspace();
    writeResult(dir, 'a', failedResult({ uuid: 'a', name: 'TC-S-001: skipped elsewhere', message: 'boom' }));
    writeResult(dir, 'b', { uuid: 'b', name: 'TC-S-001: skipped elsewhere', status: 'skipped', labels: [] });

    const { report, stdout } = run(dir);
    assert.match(report, /1\/1/);
    assert.doesNotMatch(report, /flaky/);
    assert.match(stdout, /1 case\(s\)/);
  });

  it('counts test cases in the console line, not attempts', () => {
    const dir = makeWorkspace();
    const labels = (thread: string) => [{ name: 'thread', value: thread }];
    writeResult(
      dir,
      'a',
      failedResult({ uuid: 'a', name: 'TC-C-001: twice', message: 'boom', labels: labels('pid-1') })
    );
    writeResult(
      dir,
      'b',
      failedResult({ uuid: 'b', name: 'TC-C-001: twice', message: 'boom', labels: labels('pid-2') })
    );

    const { stdout, report } = run(dir);
    assert.match(stdout, /1 case\(s\) \(2 lần chạy fail\)/);
    assert.match(report, /2\/2/);
  });
});

describe('fail report: CLI log fallback', () => {
  it('parses the -- FAILURES: block that `npm test --steps` prints', () => {
    const dir = makeWorkspace();
    const log = [
      'Role: qc · Authentication --',
      '  TC-AUTH-001: Login thành công',
      '  ✖ FAILED in 5231ms',
      '',
      '-- FAILURES:',
      '',
      '  1) Role: qc · Authentication',
      '       TC-AUTH-001: Login thành công:',
      '     ',
      '  expected web page to include "Dashboard"',
      '      at Test.<anonymous> (./tests/e2e/features/auth/auth_test.ts:21:5)',
      '  ',
      '  ◯ Artifacts:',
      '  - screenshot: /tmp/output/TC-AUTH-001.failed.png',
      '  ',
      '  ◯ Metadata:',
      '  - browser: chromium',
      '  - windowSize: 375x667',
      '',
      '  FAIL  | 2 passed, 1 failed, 1 skipped  // 12s',
    ].join('\n');
    const logPath = path.join(dir, 'run.log');
    fs.writeFileSync(logPath, log, 'utf8');

    const { status, report } = run(dir, ['--log', logPath]);
    assert.equal(status, 2);
    assert.match(report, /TC-AUTH-001: Login thành công/);
    // The inline line carries no test title with --steps, only "✖ FAILED in <ms>".
    assert.doesNotMatch(report, /FAILED in 5231ms/);
    assert.equal(categoryOf(report, 'TC-AUTH-001'), 'assertion');
    assert.match(report, /\| Passed \| 2 \|/);
    assert.match(report, /\| Skipped \| 1 \|/);
    assert.match(report, /TC-AUTH-001\.failed\.png/);
    assert.match(report, /chromium 375x667/);
  });

  it('falls back to the inline ✖ line when there is no FAILURES block', () => {
    const dir = makeWorkspace();
    const logPath = path.join(dir, 'run.log');
    fs.writeFileSync(
      logPath,
      [
        '  ✖ TC-OLD-001: no steps in 1203ms',
        '     AssertionError: expected "a" to equal "b"',
        '      at x.ts:1:1',
      ].join('\n'),
      'utf8'
    );
    const { report } = run(dir, ['--log', logPath]);
    assert.match(report, /TC-OLD-001: no steps/);
    assert.equal(categoryOf(report, 'TC-OLD-001'), 'assertion');
  });

  it('prefers an explicit --log over allure-results and says so', () => {
    const dir = makeWorkspace();
    writeResult(dir, 'a', failedResult({ name: 'TC-ALLURE-001: from allure' }));
    const logPath = path.join(dir, 'run.log');
    fs.writeFileSync(logPath, '-- FAILURES:\n\n  1) F\n       TC-LOG-001: from log:\n     boom\n', 'utf8');

    const { report, stderr } = run(dir, ['--log', logPath]);
    assert.match(report, /TC-LOG-001/);
    assert.doesNotMatch(report, /TC-ALLURE-001/);
    assert.match(stderr, /bỏ qua \.\/allure-results/);
  });
});

describe('fail report: files and exit codes', () => {
  it('exits 0 without failures, 2 with failures, 1 without input', () => {
    const clean = makeWorkspace();
    writeResult(clean, 'ok', { uuid: 'ok', name: 'TC-OK-001', status: 'passed', labels: [] });
    const passing = run(clean);
    assert.equal(passing.status, 0);
    assert.match(passing.report, /Không có TC/);

    assert.equal(run(makeWorkspace()).status, 1);
  });

  it('creates missing folders for --out and still refreshes latest.md', () => {
    const dir = makeWorkspace();
    writeResult(dir, 'a', failedResult());
    const out = path.join(dir, 'docs', 'reports', 'nested', 'fail.md');
    const { status } = run(dir, ['--out', out]);
    assert.equal(status, 2);
    assert.ok(fs.existsSync(out));
    assert.ok(fs.existsSync(path.join(dir, 'output', 'fail-reports', 'latest.md')));
  });

  it('keeps only the 20 newest snapshots', () => {
    const dir = makeWorkspace();
    writeResult(dir, 'a', failedResult());
    const reportsDir = path.join(dir, 'output', 'fail-reports');
    fs.mkdirSync(reportsDir, { recursive: true });
    for (let i = 1; i <= 25; i++) {
      fs.writeFileSync(path.join(reportsDir, `fail-report-202601${String(i).padStart(2, '0')}-120000.md`), 'x', 'utf8');
    }
    run(dir);
    const snapshots = fs.readdirSync(reportsDir).filter((f) => /^fail-report-/.test(f));
    assert.equal(snapshots.length, 20);
    assert.ok(fs.existsSync(path.join(reportsDir, 'latest.md')));
  });

  it('clean-artifacts wipes artifacts but keeps output/fail-reports', () => {
    const dir = makeWorkspace();
    fs.mkdirSync(path.join(dir, 'output', 'videos'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'output', 'fail-reports'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'reports'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'output', 'videos', 'a.webm'), 'x', 'utf8');
    fs.writeFileSync(path.join(dir, 'output', 'fail-reports', 'latest.md'), 'keep me', 'utf8');
    fs.writeFileSync(path.join(dir, 'reports', 'r.html'), 'x', 'utf8');
    fs.writeFileSync(path.join(dir, 'allure-results', 'x-result.json'), '{}', 'utf8');

    execFileSync(process.execPath, [CLEAN_SCRIPT], { cwd: dir, encoding: 'utf8' });

    assert.equal(fs.existsSync(path.join(dir, 'output', 'videos')), false);
    assert.equal(fs.existsSync(path.join(dir, 'reports')), false);
    assert.equal(fs.existsSync(path.join(dir, 'allure-results')), false);
    assert.equal(fs.readFileSync(path.join(dir, 'output', 'fail-reports', 'latest.md'), 'utf8'), 'keep me');
  });
});

describe('fail report: assertion errors without a message', () => {
  // CodeceptJS raises I.see/I.seeInCurrentUrl failures with an empty message, so
  // allure-codeceptjs stores only actual/expected. The assertion row must still say
  // `assertion` (fix-rerun STOP) and show what was expected.
  it('rebuilds the message from expected/actual and classifies it as assertion', () => {
    const dir = makeWorkspace();
    const result = failedResult({ uuid: 'a', name: 'TC-ASSERT-009: success message' });
    (result as { statusDetails: unknown }).statusDetails = {
      expected: 'Đặt hàng thành công',
      actual: 'Đã đặt hàng',
    };
    writeResult(dir, 'a', result);

    const { report } = run(dir);

    assert.equal(categoryOf(report, 'TC-ASSERT-009'), 'assertion');
    assert.ok(report.includes('Đặt hàng thành công'), 'the expected text must appear in the report');
  });

  function reportFor(tcId: string, statusDetails: Record<string, unknown>): string {
    const dir = makeWorkspace();
    const result = failedResult({ uuid: 'a', name: `${tcId}: case` });
    (result as { statusDetails: unknown }).statusDetails = statusDetails;
    writeResult(dir, 'a', result);
    return run(dir).report;
  }

  it('does not print an empty "got" when only expected is present', () => {
    const report = reportFor('TC-ASSERT-010', { expected: 'Đặt hàng thành công' });

    assert.equal(categoryOf(report, 'TC-ASSERT-010'), 'assertion');
    assert.ok(report.includes('Đặt hàng thành công'));
    assert.ok(!report.includes('but got ""'), 'a missing actual must be left out, not shown as an empty string');
  });

  it('keeps the assertion category when only actual is present', () => {
    const report = reportFor('TC-ASSERT-011', { actual: 'Đã đặt hàng' });

    assert.equal(categoryOf(report, 'TC-ASSERT-011'), 'assertion');
    assert.ok(report.includes('Đã đặt hàng'));
  });

  it('renders non-string expected/actual values', () => {
    const report = reportFor('TC-ASSERT-012', { expected: 42, actual: { total: 41 } });

    assert.equal(categoryOf(report, 'TC-ASSERT-012'), 'assertion');
    assert.ok(report.includes('"42"'));
    assert.ok(report.includes('{"total":41}'));
  });

  it('caps a very long actual value', () => {
    const report = reportFor('TC-ASSERT-013', { expected: 'Xin chào', actual: 'x'.repeat(500) });

    assert.equal(categoryOf(report, 'TC-ASSERT-013'), 'assertion');
    assert.ok(!report.includes('x'.repeat(250)), 'the actual text must be truncated');
    assert.ok(report.includes('…'));
  });

  it('stays unknown when there is neither a message nor expected/actual', () => {
    const report = reportFor('TC-ASSERT-014', {});

    assert.equal(categoryOf(report, 'TC-ASSERT-014'), 'unknown');
  });
});
