/**
 * Unit tests for scripts/run-report.js and the run-scope helpers of config/runMeta.ts.
 *
 * Every defect here is silent: a stale result counted into the new period,
 * `--remove "December"` deleting last year's period, or two runs on different
 * environments compared without a warning. The summary still renders — it is just wrong.
 *
 * Run: npm run test:unit — no browser, no app under test.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import { resolveRunScope, safeOrigin } from '../../config/runMeta';

/* eslint-disable @typescript-eslint/no-require-imports */
const { writeWorkbook } = require('../../scripts/lib/run-report-xlsx');
const runReport = require('../../scripts/run-report.js');
/* eslint-enable @typescript-eslint/no-require-imports */

interface AllureResult {
  name: string;
  status: string;
  start?: number;
  stop?: number;
  fullName?: string;
  labels?: { name: string; value: string }[];
}

function makeWorkspace(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-report-test-'));
  fs.mkdirSync(path.join(dir, 'allure-results'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'docs', 'scenarios'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'tests', 'e2e', 'features', 'demo'), { recursive: true });
  return dir;
}

function writeResult(dir: string, file: string, result: AllureResult): void {
  fs.writeFileSync(path.join(dir, 'allure-results', `${file}-result.json`), JSON.stringify(result), 'utf8');
}

function writeScenario(dir: string, ids: string[]): void {
  const body = ['## Feature: Common · Demo — Screen', ...ids.map((id) => `### Test Case: ${id}: behavior`)].join('\n');
  fs.writeFileSync(path.join(dir, 'docs', 'scenarios', 'demo.md'), `${body}\n`, 'utf8');
}

function writeTestCode(dir: string, lines: string[]): void {
  fs.writeFileSync(path.join(dir, 'tests', 'e2e', 'features', 'demo', 'demo_test.ts'), `${lines.join('\n')}\n`, 'utf8');
}

describe('collectResults', () => {
  it('drops results older than the recorded start of the run and counts them as stale', () => {
    const dir = makeWorkspace();
    writeResult(dir, 'old', { name: 'TC-DEMO-001: old', status: 'passed', start: 1_000, stop: 1_100 });
    writeResult(dir, 'new', { name: 'TC-DEMO-002: new', status: 'passed', start: 100_000, stop: 100_100 });

    const out = runReport.collectResults(path.join(dir, 'allure-results'), 50_000);

    assert.equal(out.stale, 1);
    assert.deepEqual([...out.results.keys()], ['TC-DEMO-002']);
  });

  it('keeps the latest outcome when attempts of a TC disagree', () => {
    const dir = makeWorkspace();
    writeResult(dir, 'a', { name: 'TC-DEMO-001: x', status: 'failed', start: 10, stop: 20 });
    writeResult(dir, 'b', { name: 'TC-DEMO-001: x', status: 'passed', start: 30, stop: 40 });

    const { results } = runReport.collectResults(path.join(dir, 'allure-results'));

    const tc = results.get('TC-DEMO-001');
    assert.equal(tc.status, 'pass');
  });

  it('is a fail when a TC failed on every attempt', () => {
    const dir = makeWorkspace();
    writeResult(dir, 'a', { name: 'TC-DEMO-001: x', status: 'failed', start: 10, stop: 20 });
    writeResult(dir, 'b', { name: 'TC-DEMO-001: x', status: 'broken', start: 30, stop: 40 });

    const { results } = runReport.collectResults(path.join(dir, 'allure-results'));

    assert.equal(results.get('TC-DEMO-001').status, 'fail');
  });
});

describe('buildPeriod', () => {
  it('Not executed when a TC has no test code or has code but no result', () => {
    const dir = makeWorkspace();
    writeScenario(dir, ['TC-DEMO-001', 'TC-DEMO-002', 'TC-DEMO-003']);
    writeTestCode(dir, [
      "Scenario('TC-DEMO-002: has code', async () => {}).tag('@demo');",
      "Scenario('TC-DEMO-003: has code and ran', async () => {}).tag('@demo');",
    ]);
    writeResult(dir, 'r3', { name: 'TC-DEMO-003: has code and ran', status: 'passed', start: 10, stop: 20 });

    const period = runReport.buildPeriod(dir, {});
    const status = Object.fromEntries(period.tcs.map((tc: { id: string; status: string }) => [tc.id, tc.status]));

    assert.deepEqual(status, { 'TC-DEMO-001': 'notexec', 'TC-DEMO-002': 'notexec', 'TC-DEMO-003': 'pass' });
  });

  it('Not executed for a TC whose test code carries an opt-out tag, even when it has no result', () => {
    const dir = makeWorkspace();
    writeScenario(dir, ['TC-DEMO-001']);
    writeTestCode(dir, ["Scenario('TC-DEMO-001: paused', async () => {}).tag('@skip');"]);
    writeResult(dir, 'other', { name: 'TC-OTHER-001: unrelated', status: 'passed', start: 10, stop: 20 });

    const period = runReport.buildPeriod(dir, {});

    assert.equal(period.tcs[0].status, 'notexec');
  });

  it('says in the note why a TC was not executed', () => {
    const dir = makeWorkspace();
    writeScenario(dir, ['TC-DEMO-001', 'TC-DEMO-002', 'TC-DEMO-003', 'TC-DEMO-004']);
    writeTestCode(dir, [
      "Scenario('TC-DEMO-002: paused', async () => {}).tag('@skip');",
      "Scenario('TC-DEMO-003: needs a captcha', async () => {}).tag('@manual');",
      "Scenario('TC-DEMO-004: outside the profile', async () => {}).tag('@demo');",
    ]);
    writeResult(dir, 'other', { name: 'TC-OTHER-001: unrelated', status: 'passed', start: 10, stop: 20 });

    const note = Object.fromEntries(
      runReport.buildPeriod(dir, {}).tcs.map((tc: { id: string; note: string }) => [tc.id, tc.note])
    );

    assert.equal(note['TC-DEMO-001'], 'no test code');
    assert.equal(note['TC-DEMO-002'], '@skip');
    assert.equal(note['TC-DEMO-003'], '@manual');
    assert.equal(note['TC-DEMO-004'], 'not run: outside the scope of this period');
  });

  describe('tags set on the Feature', () => {
    const only = (dir: string) => runReport.buildPeriod(dir, {}).tcs[0];

    it('Feature(...).tag(@skip) leaves every scenario of the file not executed, with the tag as the note', () => {
      const dir = makeWorkspace();
      writeScenario(dir, ['TC-DEMO-001', 'TC-DEMO-002']);
      writeTestCode(dir, [
        "Feature('Common · Demo — Screen').tag('@skip');",
        "Scenario('TC-DEMO-001: first', async () => {}).tag('@demo');",
        "Scenario('TC-DEMO-002: second', async () => {}).tag('@demo');",
      ]);
      writeResult(dir, 'other', { name: 'TC-OTHER-001: unrelated', status: 'passed', start: 10, stop: 20 });

      const tcs = runReport.buildPeriod(dir, {}).tcs;

      assert.deepEqual(
        tcs.map((tc: { status: string; note: string }) => [tc.status, tc.note]),
        [
          ['notexec', '@skip'],
          ['notexec', '@skip'],
        ]
      );
    });

    it('Feature(...).tag(@manual) makes the scenarios Manual and not executed', () => {
      const dir = makeWorkspace();
      writeScenario(dir, ['TC-DEMO-001']);
      writeTestCode(dir, [
        "Feature('Common · Demo — Screen').tag('@manual');",
        "Scenario('TC-DEMO-001: needs a captcha', async () => {}).tag('@demo');",
      ]);
      writeResult(dir, 'other', { name: 'TC-OTHER-001: unrelated', status: 'passed', start: 10, stop: 20 });

      const tc = only(dir);

      assert.equal(tc.status, 'notexec');
      assert.equal(tc.type, 'Manual');
    });

    it('reads chained Feature tags and merges them with the tags of the scenario', () => {
      const dir = makeWorkspace();
      writeScenario(dir, ['TC-DEMO-001']);
      writeTestCode(dir, [
        "Feature('Common · Demo — Screen', { retries: 1 }).tag('@demo').tag('@skip');",
        '',
        "Scenario('TC-DEMO-001: both levels', async () => {}).tag('@manual');",
      ]);
      writeResult(dir, 'other', { name: 'TC-OTHER-001: unrelated', status: 'passed', start: 10, stop: 20 });

      const tc = only(dir);

      assert.equal(tc.status, 'notexec');
      assert.equal(tc.note, '@skip @manual');
    });

    it('keeps a result as it is when the opt-out tag was run on purpose', () => {
      const dir = makeWorkspace();
      writeScenario(dir, ['TC-DEMO-001']);
      writeTestCode(dir, [
        "Feature('Common · Demo — Screen').tag('@skip');",
        "Scenario('TC-DEMO-001: run on purpose', async () => {}).tag('@demo');",
      ]);
      writeResult(dir, 'r', { name: 'TC-DEMO-001: run on purpose', status: 'passed', start: 10, stop: 20 });

      assert.equal(only(dir).status, 'pass');
    });

    it('does not change a Feature without tags: no result stays Not executed', () => {
      const dir = makeWorkspace();
      writeScenario(dir, ['TC-DEMO-001']);
      writeTestCode(dir, [
        "Feature('Common · Demo — Screen');",
        "Scenario('TC-DEMO-001: plain', async () => {}).tag('@demo');",
      ]);
      writeResult(dir, 'other', { name: 'TC-OTHER-001: unrelated', status: 'passed', start: 10, stop: 20 });

      const tc = only(dir);

      assert.equal(tc.status, 'notexec');
      assert.equal(tc.type, 'Automated');
    });
  });

  it('names the stale, unnamed and unlisted results in the warnings', () => {
    const dir = makeWorkspace();
    writeScenario(dir, ['TC-DEMO-001']);
    writeTestCode(dir, ["Scenario('TC-DEMO-001: ran', async () => {}).tag('@demo');"]);
    fs.writeFileSync(
      path.join(dir, 'allure-results', 'run-meta.json'),
      JSON.stringify({ scope: 'full', startedAt: new Date(1_000_000).toISOString() }),
      'utf8'
    );
    writeResult(dir, 'fresh', { name: 'TC-DEMO-001: ran', status: 'passed', start: 1_000_500, stop: 1_000_600 });
    writeResult(dir, 'stale', { name: 'TC-DEMO-009: from the last run', status: 'passed', start: 1_000, stop: 1_100 });
    writeResult(dir, 'noid', {
      name: 'Smoke check without an id',
      status: 'passed',
      start: 1_000_500,
      stop: 1_000_600,
    });
    writeResult(dir, 'orphan', {
      name: 'TC-OLD-001: gone',
      status: 'failed',
      start: 1_000_500,
      stop: 1_000_600,
      fullName: 'tests/e2e/features/demo/demo_test.ts: Feature > TC-OLD-001: gone',
    });

    const { warnings } = runReport.buildPeriod(dir, {});
    const text = warnings.join('\n');

    assert.match(
      text,
      /Left out 1 result\(s\) older than this run, which began 1970-01-01 00:16 UTC: TC-DEMO-009: from the last run — started 1970-01-01 00:00/
    );
    assert.match(text, /Run `npm run clean` before the next run/);
    assert.match(text, /Ignored 1 test result\(s\) whose name has no TC-… id: "Smoke check without an id"/);
    assert.match(
      text,
      /1 TC\(s\) ran but are in no docs\/scenarios file.*: TC-OLD-001 \(FAIL, tests\/e2e\/features\/demo\)/
    );
    assert.match(text, /Add the TC to a scenario file, or delete the test/);
  });

  it('lists at most five names in a warning and counts the rest', () => {
    const dir = makeWorkspace();
    writeScenario(dir, ['TC-DEMO-001']);
    writeResult(dir, 'r', { name: 'TC-DEMO-001: ran', status: 'passed', start: 10, stop: 20 });
    for (let i = 1; i <= 7; i++) {
      writeResult(dir, `o${i}`, { name: `TC-OLD-00${i}: gone`, status: 'passed', start: 10, stop: 20 });
    }

    const orphanWarning = runReport.buildPeriod(dir, {}).warnings.find((w: string) => w.includes('are in no docs'));

    assert.match(orphanWarning, /^7 TC\(s\) ran/);
    assert.match(orphanWarning, /TC-OLD-005 \(PASS, [^\n]*\) … and 2 more\./);
    assert.doesNotMatch(orphanWarning, /TC-OLD-006/);
  });

  it('refuses to record a period when every result is older than the run', () => {
    const dir = makeWorkspace();
    writeResult(dir, 'old', { name: 'TC-DEMO-001: old', status: 'passed', start: 1_000, stop: 1_100 });
    fs.writeFileSync(
      path.join(dir, 'allure-results', 'run-meta.json'),
      JSON.stringify({ scope: 'full', startedAt: new Date(1_000_000).toISOString() }),
      'utf8'
    );
    writeScenario(dir, ['TC-DEMO-001']);

    assert.throws(() => runReport.buildPeriod(dir, {}), /older than the run/);
  });
});

type TcStatus = 'pass' | 'fail' | 'skip' | 'notexec';

function period(id: string, tcs: Record<string, TcStatus>, extra: Record<string, unknown> = {}) {
  return {
    id,
    label: null,
    scope: 'full',
    environment: { name: null, websiteUrl: null, apiUrl: null },
    commits: { test: { sha: 'aaaaaaaa' }, apps: [] },
    tcs: Object.entries(tcs).map(([tcId, status]) => ({ id: tcId, slug: 'demo', status })),
    ...extra,
  };
}

describe('comparePeriods', () => {
  it('compares only the TCs executed in both periods and reports what it left out', () => {
    const a = period('2026-11-01T10-00-00', {
      'TC-DEMO-001': 'pass',
      'TC-DEMO-002': 'fail',
      'TC-DEMO-003': 'notexec',
      'TC-DEMO-004': 'pass',
    });
    const b = period('2026-12-01T10-00-00', {
      'TC-DEMO-001': 'fail',
      'TC-DEMO-002': 'pass',
      'TC-DEMO-003': 'pass',
      'TC-DEMO-005': 'pass',
    });

    const cmp = runReport.comparePeriods(a, b);

    assert.equal(cmp.commonTotal, 2);
    assert.deepEqual(
      cmp.newFail.map((x: { a: { id: string } }) => x.a.id),
      ['TC-DEMO-001']
    );
    assert.deepEqual(
      cmp.fixed.map((x: { a: { id: string } }) => x.a.id),
      ['TC-DEMO-002']
    );
    assert.equal(cmp.excludedFromA, 2);
    assert.equal(cmp.excludedFromB, 2);
  });

  it('warns when only the website URL differs and no environment name was recorded', () => {
    const a = period('2026-11-01T10-00-00', { 'TC-DEMO-001': 'pass' });
    const b = period('2026-12-01T10-00-00', { 'TC-DEMO-001': 'pass' });
    a.environment.websiteUrl = 'https://staging.example.com';
    b.environment.websiteUrl = 'https://prod.example.com';

    const { notes } = runReport.comparePeriods(a, b);

    assert.equal(notes.filter((n: string) => n.startsWith('Environment differs')).length, 1);
  });

  it('does not warn when the environment is identical', () => {
    const a = period('2026-11-01T10-00-00', { 'TC-DEMO-001': 'pass' });
    const b = period('2026-12-01T10-00-00', { 'TC-DEMO-001': 'pass' });

    const { notes } = runReport.comparePeriods(a, b);

    assert.deepEqual(notes, []);
  });
});

describe('findPeriod', () => {
  const dec2025 = period('2025-12-01T10-00-00', {}, { label: 'December' });
  const dec2026 = period('2026-12-01T10-00-00', {}, { label: 'December' });
  const jan = period('2026-01-05T09-00-00', {}, { label: 'January' });
  const all = [dec2025, jan, dec2026];

  it('prefers an exact run-id', () => {
    assert.equal(runReport.findPeriod(all, dec2026.id), dec2026);
  });

  it('throws instead of picking one when a label matches several periods', () => {
    assert.throws(() => runReport.findPeriod(all, 'December'), /matches 2 periods.*use the run-id/);
  });

  it('finds a period by a label that is unique', () => {
    assert.equal(runReport.findPeriod(all, 'January'), jan);
  });

  it('finds a period by an unambiguous id prefix and returns null for an ambiguous or unknown one', () => {
    assert.equal(runReport.findPeriod(all, '2026-01'), jan);
    assert.equal(runReport.findPeriod(all, '2026-'), null);
    assert.equal(runReport.findPeriod(all, 'nope'), null);
  });
});

describe('resolveRunScope', () => {
  it('names the profile of a run-multiple run', () => {
    assert.equal(resolveRunScope(['node', 'codeceptjs', 'run-multiple', 'smoke']), 'profile:smoke');
  });

  it('returns the tag that test:tag passed through --grep', () => {
    assert.equal(
      resolveRunScope(['node', 'codeceptjs', 'run', '--grep', '(?=.*@TC-HAIJ-123-001(?![\\w-]))']),
      '@TC-HAIJ-123-001'
    );
  });

  it('keeps a grep without tags as grep:<pattern>', () => {
    assert.equal(resolveRunScope(['node', 'codeceptjs', 'run', '--grep=login']), 'grep:login');
  });

  it('is full for a plain run', () => {
    assert.equal(resolveRunScope(['node', 'codeceptjs', 'run', '--steps']), 'full');
  });
});

describe('safeOrigin', () => {
  it('drops credentials, path and query', () => {
    assert.equal(
      safeOrigin('https://user:secret@staging.example.com:8443/app/login?token=abc'),
      'https://staging.example.com:8443'
    );
  });

  it('returns null for an empty or malformed value', () => {
    assert.equal(safeOrigin(undefined), null);
    assert.equal(safeOrigin('not a url'), null);
  });
});

describe('Not executed', () => {
  const mixed = period('2026-12-01T10-00-00', {
    'TC-DEMO-001': 'pass',
    'TC-DEMO-002': 'fail',
    'TC-DEMO-003': 'skip',
    'TC-DEMO-004': 'notexec',
    'TC-DEMO-005': 'notexec',
    'TC-DEMO-006': 'notexec',
  });

  it('counts every TC without a result, while skip stays its own count and nothing is lost from the total', () => {
    const c = runReport.countOf(mixed.tcs);

    assert.equal(c.notexec, 3);
    assert.equal(c.skip, 1);
    assert.equal(c.total, 6);
    assert.equal(c.pass + c.fail + c.skip + c.notexec, c.total);
  });

  it('is one column in summary.md, with the definitions under the table', () => {
    const md = runReport.summaryMarkdown([mixed]);

    assert.match(md, /\| Period \| Scope \| Pass \| Fail \| Skip \| Not executed \| Total \|/);
    assert.match(md, /\| 1 \| 1 \| 1 \| 3 \| 6 \|/);
    assert.doesNotMatch(md, /\| Block \|/);
    assert.match(md, /_Skip = /);
    assert.match(
      md,
      /_Not executed = The TC was not run and has no test result\. The reason is provided in the Note column of the Details sheet/
    );
  });

  it('shows 0 and no split when every TC has a result', () => {
    const md = runReport.summaryMarkdown([period('2026-12-01T10-00-00', { 'TC-DEMO-001': 'pass' })]);

    assert.match(md, /\| 1 \| 0 \| 0 \| 0 \| 1 \|/);
  });
});

describe('history saved before block / not run were merged', () => {
  it('reads the old statuses as Not executed', () => {
    const dir = makeWorkspace();
    const file = path.join(dir, 'test-history', 'history', '2026-11-01T10-00-00.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tcs = ['block', 'notrun', 'pass'].map((status, i) => ({
      id: `TC-DEMO-00${i + 1}`,
      title: 't',
      slug: 'demo',
      feature: 'f',
      type: 'Automated',
      status,
      note: '',
    }));
    fs.writeFileSync(
      file,
      JSON.stringify({ id: '2026-11-01T10-00-00', createdAt: '2026-11-01T10:00:00Z', scope: 'all', tcs })
    );

    const [period] = runReport.loadHistory(dir);

    assert.equal(runReport.countOf(period.tcs).notexec, 2);
  });
});

describe('summary.xlsx', () => {
  const ExcelJS = require('exceljs'); // eslint-disable-line @typescript-eslint/no-require-imports

  const tc = (id: string, status: string, note = '') => ({
    id,
    title: `title of ${id}`,
    slug: 'demo',
    feature: 'Common · Demo — Screen',
    type: 'Automated',
    status,
    note,
  });
  const xlsxPeriod = (id: string, tcs: ReturnType<typeof tc>[], extra: Record<string, unknown> = {}) => ({
    ...period(id, {}),
    label: id,
    createdAt: '2026-12-01T10:00:00.000Z',
    source: 'run-meta',
    run: { startedAt: '2026-12-01T10:00:00.000Z', endedAt: '2026-12-01T10:01:00.000Z', exitCode: 0 },
    warnings: [],
    tcs,
    orphans: [],
    ...extra,
  });

  async function build() {
    const earlier = xlsxPeriod('November', [tc('TC-DEMO-001', 'pass'), tc('TC-DEMO-002', 'fail')]);
    const latest = xlsxPeriod(
      'December',
      [
        tc('TC-DEMO-001', 'pass'),
        tc('TC-DEMO-002', 'notexec', 'no test code'),
        tc('TC-DEMO-003', 'notexec', 'not run: outside the scope of this period'),
        tc('TC-DEMO-004', 'fail'),
        tc('TC-DEMO-005', 'skip'),
      ],
      { orphans: [{ id: 'TC-OLD-001', status: 'pass', feature: 'Old', slug: 'demo', name: 'gone' }] }
    );
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-report-xlsx-'));
    const file = path.join(dir, 'summary.xlsx');
    await writeWorkbook(file, [earlier, latest], {
      comparison: runReport.comparePeriods(earlier, latest),
      helpers: {
        screensOf: runReport.screensOf,
        countOf: runReport.countOf,
        executionCoverage: runReport.executionCoverage,
        successCoverage: runReport.successCoverage,
        periodTitle: (p: { label: string }) => p.label,
        dateFromId: (id: string) => id,
      },
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(file);
    return wb;
  }

  type Sheet = {
    getRow: (n: number) => { values: unknown[] };
    eachRow: (fn: (row: { values: unknown[] }, n: number) => void) => void;
  };
  const header = (ws: Sheet, n = 1) => ws.getRow(n).values.slice(1);
  /** The cells of the first row whose first cell is `label` (the row number depends on the warnings above). */
  const rowStarting = (ws: Sheet, label: string) => {
    let found: unknown[] | undefined;
    ws.eachRow((row) => {
      if (!found && row.values[1] === label) found = row.values.slice(1);
    });
    return found;
  };

  it('has the four sheets, no gridlines, and a header row on every table', async () => {
    const wb = await build();

    assert.deepEqual(
      wb.worksheets.map((w: { name: string }) => w.name),
      ['Summary', 'Details', 'Compare', 'Run history']
    );
    for (const ws of wb.worksheets) assert.equal(ws.views[0].showGridLines, false, `${ws.name} shows gridlines`);
    assert.deepEqual(header(wb.getWorksheet('Details')), [
      'Slug',
      'Screen',
      'TC ID',
      'Title',
      'Type',
      'Status',
      'Note',
    ]);
    assert.deepEqual(rowStarting(wb.getWorksheet('Compare'), 'Result'), ['Result', 'November', 'December', 'Change']);
  });

  it('Summary has Not executed instead of Block and no Slug column', async () => {
    const ws = (await build()).getWorksheet('Summary');

    // the two fixed columns are merged over both header rows, so row 2 repeats their text
    assert.deepEqual(header(ws, 2).slice(0, 7), [
      'No',
      'Screen',
      'Pass',
      'Fail',
      'Skip',
      'Not executed',
      'Number of test cases',
    ]);
    assert.deepEqual(header(ws, 1).slice(0, 2), ['No', 'Screen']);
    assert.ok(!header(ws, 1).includes('Slug'));
  });

  it('Details shows NOT EXECUTED, and the Note says why', async () => {
    const ws = (await build()).getWorksheet('Details');
    const rows = new Map<string, { status: unknown; note: unknown }>();
    ws.eachRow((row: { getCell: (n: number) => { value: unknown } }, n: number) => {
      if (n > 1) rows.set(String(row.getCell(3).value), { status: row.getCell(6).value, note: row.getCell(7).value });
    });

    assert.deepEqual(rows.get('TC-DEMO-002'), { status: 'NOT EXECUTED', note: 'no test code' });
    assert.deepEqual(rows.get('TC-DEMO-003'), {
      status: 'NOT EXECUTED',
      note: 'not run: outside the scope of this period',
    });
    assert.equal(rows.get('TC-DEMO-001')?.status, 'PASS');
    assert.equal(rows.get('TC-DEMO-004')?.status, 'FAIL');
    assert.equal(rows.get('TC-OLD-001')?.status, 'PASS');
    assert.match(String(rows.get('TC-OLD-001')?.note), /not in docs\/scenarios/);
  });

  it('Run history no longer has the Exit code and Meta source columns', async () => {
    const info = header((await build()).getWorksheet('Run history'));

    assert.ok(!info.includes('Exit code'));
    assert.ok(!info.includes('Meta source'));
    assert.ok(info.includes('Run started') && info.includes('Run ended'));
  });

  it('Run history counts Executed as Pass + Fail, so Executed / Total TC is the Execution coverage', async () => {
    const ws = (await build()).getWorksheet('Run history');
    const head = header(ws) as string[];
    const december = ws.getRow(3).values.slice(1) as unknown[];
    const executed = december[head.indexOf('Executed (Pass + Fail)')] as number;
    const total = december[head.indexOf('Total TC')] as number;

    // December: 1 pass, 1 fail, 1 skip, 2 not executed → the skip is not "executed"
    assert.equal(total, 5);
    assert.equal(executed, 2);
    assert.equal(
      `${((executed / total) * 100).toFixed(2)} %`,
      runReport.executionCoverage(
        runReport.countOf(
          xlsxPeriod('x', [tc('a', 'pass'), tc('b', 'fail'), tc('c', 'skip'), tc('d', 'notexec'), tc('e', 'notexec')])
            .tcs
        )
      )
    );
  });

  it('Compare shows the change of each count with a sign', async () => {
    const ws = (await build()).getWorksheet('Compare');

    assert.deepEqual(rowStarting(ws, 'Pass'), ['Pass', 1, 1, '0']);
    assert.deepEqual(rowStarting(ws, 'Fail'), ['Fail', 0, 0, '0']);
    assert.deepEqual(rowStarting(ws, 'Skip'), ['Skip', 0, 0, '0']);
  });
});
