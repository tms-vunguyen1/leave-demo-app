/**
 * Unit tests for scripts/bug-report.js.
 *
 * A bug report goes to developers: a wrong or invented field costs them time, and a leaked password is worse.
 * Every defect here is silent (nothing fails a run), so these tests pin the rules:
 *   - only a Dev Code Issue becomes a draft;
 *   - an analysis paired with the facts of another run is refused;
 *   - a field with no proof says so instead of being filled by guess, and the draft is marked INCOMPLETE;
 *   - the account never carries a password, and typed secrets stay masked.
 *
 * Run: npm run test:unit — no browser, no git, no network.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

const ROOT = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'bug-report.js');
const CLEAN_SCRIPT = path.join(ROOT, 'scripts', 'clean-artifacts.js');

const STAMP = '2026-12-21T10-00-00';

/** Every sandbox made by a test; removed once the file is done so `npm run test:unit` leaves nothing in the temp dir. */
const sandboxes: string[] = [];
function makeSandbox(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bug-report-'));
  sandboxes.push(dir);
  return dir;
}
after(() => {
  for (const dir of sandboxes) fs.rmSync(dir, { recursive: true, force: true });
});

function write(dir: string, rel: string, content: string): void {
  const file = path.join(dir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

interface Overrides {
  fact?: Record<string, unknown>;
  entry?: Record<string, unknown>;
}

function makeFact(o: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'TC-ORD-001',
    name: 'TC-ORD-001: Order total includes tax',
    feature: 'Role: qc · Orders — Checkout',
    scenario: {
      file: 'docs/scenarios/orders.md',
      feature: 'Role: qc · Orders — Checkout',
      excerpt:
        '### Test Case: TC-ORD-001 Order total includes tax\n\n**Pre-condition:** Cart holds 2 items.\n\n**Steps:**\n1. Open the checkout page\n2. Read the total\n\n**Expected Result:**\n- Total shows "Total: 1,100"',
    },
    requirement: { key: 'ORD', files: ['docs/requirements/ORD/requirement.md'] },
    assertion: { message: 'expected "Total: 1,000" to equal "Total: 1,100"', maskedCount: 0 },
    failedStep: { name: 'I see "Total: 1,100"', status: 'failed' },
    steps: [
      'I amOnPage "/checkout" [passed]',
      'I fill field "#email", "buyer@example.test" [passed]',
      'I fill field "#password", "[REDACTED]" [passed]',
      '  I wait [passed]',
      'I see "Total: 1,100" [failed]',
      'I click "Never reached" [skipped]',
    ],
    evidence: [
      {
        name: 'screenshot',
        kind: 'screenshot',
        file: `output/failure-analysis/${STAMP}/evidence/TC-ORD-001/shot.png`,
        risk: 'may show typed values',
      },
      {
        name: 'trace',
        kind: 'trace',
        file: `output/failure-analysis/${STAMP}/evidence/TC-ORD-001/trace.zip`,
        risk: 'typed values are stored as plain text',
      },
    ],
    configurations: null,
    signals: [],
    run: {
      metaFound: true,
      startedAt: '2026-12-20T08:30:00.000Z',
      environment: { name: 'staging', websiteUrl: 'https://stg.example.test' },
      commits: { test: { sha: 'abcdef1234567890', dirty: false }, apps: [{ repo: 'web', sha: '1234567890abcdef' }] },
    },
    ...o,
  };
}

function makeEntry(o: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'TC-ORD-001',
    conclusion: 'dev-code-issue',
    reason: 'The app shows the subtotal instead of subtotal + tax.',
    basis: {
      requirement: 'AC-2: total = subtotal + 10 % tax',
      expected: 'Total: 1,100',
      assertion: 'expected "Total: 1,000" to equal "Total: 1,100"',
      actual: 'Total: 1,000',
    },
    signals: [],
    evidence: [],
    proposal: 'Create a bug.',
    notVerified: [],
    ...o,
  };
}

function setup(o: Overrides = {}, extra: { stampFacts?: string; tags?: string[] | null } = {}): string {
  const dir = makeSandbox();
  write(
    dir,
    'output/failure-analysis/latest.json',
    JSON.stringify({ stamp: STAMP, run: {}, cases: [makeEntry(o.entry)] })
  );
  write(
    dir,
    'output/failure-analysis/latest.facts.json',
    JSON.stringify({
      stamp: extra.stampFacts || STAMP,
      run: { startedAt: '2026-12-20T08:30:00.000Z' },
      cases: [makeFact(o.fact)],
    })
  );
  write(
    dir,
    'project.config.yaml',
    'auth:\n  roles:\n    qc:\n      usernameEnv: BUGREPORT_TEST_USER\n      passwordEnv: BUGREPORT_TEST_PASSWORD\n'
  );
  if (extra.tags !== null) {
    write(dir, 'allure-results/run-meta.json', JSON.stringify({ startedAt: '2026-12-20T08:30:00.000Z' }));
    write(
      dir,
      'allure-results/a-result.json',
      JSON.stringify({
        name: 'TC-ORD-001: Order total includes tax',
        labels: (extra.tags || ['@role-qc', '@smoke']).map((value) => ({ name: 'tag', value })),
      })
    );
  }
  return dir;
}

interface Run {
  status: number;
  stdout: string;
  stderr: string;
}

function run(dir: string, args: string[] = [], env: Record<string, string> = {}): Run {
  const childEnv = { ...process.env, BUGREPORT_TEST_USER: '', BUGREPORT_TEST_PASSWORD: '', ...env };
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: 'utf8', env: childEnv });
  return { status: r.status ?? 1, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function draftOf(dir: string, id = 'TC-ORD-001'): string {
  const base = path.join(dir, 'output', 'bug-reports');
  const stamp = fs
    .readdirSync(base, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .pop() as string;
  return fs.readFileSync(path.join(base, stamp, `${id}.md`), 'utf8');
}

describe('bug-report: which TC becomes a draft', () => {
  it('writes a draft for a Dev Code Issue, with every template field', () => {
    const dir = setup();
    const r = run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test', BUGREPORT_TEST_PASSWORD: 'S3cret!pw' });
    assert.equal(r.status, 0, r.stderr);
    const md = draftOf(dir);
    for (let i = 1; i <= 13; i++) assert.match(md, new RegExp(`\\*\\*${i}\\. `), `field ${i} missing`);
    assert.match(md, /DRAFT-TC-ORD-001-/);
    assert.match(md, /\[Orders\] Order total includes tax/);
    assert.match(md, /staging — https:\/\/stg\.example\.test/);
    assert.match(md, /app web@1234567890/);
    assert.match(md, /test code @abcdef1234/);
    assert.match(md, /Cart holds 2 items/);
    assert.match(md, /1\. Open the checkout page/);
    assert.match(md, /Total: 1,100/);
    assert.match(md, /Total: 1,000/);
    assert.match(md, /20-12-2026 \(UTC\)/);
    assert.ok(fs.existsSync(path.join(dir, 'output', 'bug-reports', 'latest.index.md')));
  });

  it('the title drops the tags CodeceptJS appends to the test name', () => {
    const dir = setup({ fact: { name: 'TC-ORD-001: Order total includes tax @orders @TC-ORD-001' } });
    run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test' });
    assert.match(draftOf(dir), /\*\*2\. Title:\*\*\s+\[Orders\] Order total includes tax\n/);
  });

  it('Environment shows the URL even when the run recorded no environment name', () => {
    const dir = setup({
      fact: {
        run: {
          metaFound: true,
          startedAt: '2026-12-20T08:30:00.000Z',
          environment: { name: null, websiteUrl: 'http://localhost:4123' },
          commits: { test: { sha: 'abcdef1234567890' }, apps: [] },
        },
      },
    });
    run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test' });
    const md = draftOf(dir);
    assert.match(md, /Environment: http:\/\/localhost:4123/);
    assert.doesNotMatch(md, /Environment: \[Unverified/);
  });

  it('a complete draft has no INCOMPLETE banner; Severity, Priority and Reported By stay with QC; there is no Status field', () => {
    const dir = setup();
    run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test' });
    const md = draftOf(dir);
    assert.doesNotMatch(md, /INCOMPLETE/);
    assert.match(md, /\*\*12\. Severity:\*\*\s+\[QC to decide\]/);
    assert.match(md, /\*\*13\. Priority:\*\*\s+\[QC to decide\]/);
    assert.match(md, /\*\*3\. Reported By \/ Date:\*\*\s+\[QC to decide\]/);
    // Exactly the 13 fields of the template: a 14th one (a Status field in any wording) would change this count.
    assert.equal((md.match(/^\*\*\d+\. /gm) || []).length, 13);
  });

  for (const conclusion of ['automation-test-issue', 'inconclusive']) {
    it(`skips a TC concluded "${conclusion}"`, () => {
      const dir = setup({ entry: { conclusion } });
      const r = run(dir);
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /skipped TC-ORD-001/);
      const base = path.join(dir, 'output', 'bug-reports');
      assert.deepEqual(fs.readdirSync(base), ['latest.index.md']);
      assert.match(fs.readFileSync(path.join(base, 'latest.index.md'), 'utf8'), /Drafts: 0 · Skipped: 1/);
    });
  }

  it('--tag limits the scope and warns about a TC that was not analysed', () => {
    const dir = setup();
    const r = run(dir, ['--tag', '@TC-ORD-999']);
    assert.equal(r.status, 0);
    assert.match(r.stderr, /TC-ORD-999: not in latest\.json/);
    assert.match(r.stdout, /Bug report drafts: 0/);
  });
});

describe('bug-report: inputs', () => {
  it('stops when analysis.json is missing', () => {
    const dir = makeSandbox();
    const r = run(dir);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Run skill failure-analysis first/);
  });

  it('refuses an analysis paired with the facts of another run', () => {
    const dir = setup({}, { stampFacts: '2026-12-19T09-00-00' });
    const r = run(dir);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /different analyses/);
    assert.ok(!fs.existsSync(path.join(dir, 'output', 'bug-reports')));
  });

  it('skips a TC that analysis.json knows but facts.json does not', () => {
    const dir = setup({ fact: { id: 'TC-ORD-002' } });
    const r = run(dir);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /skipped TC-ORD-001: .*latest\.facts\.json/);
  });
});

describe('bug-report: no guessing', () => {
  it('marks missing Expected, Actual and evidence as unverified and the draft INCOMPLETE', () => {
    const dir = setup({
      entry: { basis: { requirement: null, expected: null, assertion: null, actual: null } },
      fact: {
        scenario: { file: 'x.md', feature: 'F', excerpt: '### Test Case: TC-ORD-001 x\n\n- nothing\n' },
        assertion: { message: '', maskedCount: 0 },
        evidence: [],
        requirement: null,
      },
    });
    run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test' });
    const md = draftOf(dir);
    assert.match(md, /INCOMPLETE/);
    assert.match(md, /Expected Result: /);
    assert.match(md, /Actual Result: /);
    assert.match(md, /Evidence: there is no evidence file/);
    assert.match(md, /\[Unverified: [^\]]*Expected/);
    assert.match(md, /\[Unverified: the TC has no requirement/);
  });

  for (const code of ['scenario-unconfirmed', 'flaky', 'no-scenario']) {
    it(`a ${code} signal makes the draft INCOMPLETE even when every field is filled`, () => {
      const dir = setup({ fact: { signals: [{ code, detail: 'doubtful' }] } });
      run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test' });
      assert.match(draftOf(dir), new RegExp(`INCOMPLETE[\\s\\S]*Signal ${code}`));
    });
  }

  it('copies nothing: evidence is a path with a warning, not a file', () => {
    const dir = setup();
    run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test' });
    const md = draftOf(dir);
    assert.match(md, /evidence\/TC-ORD-001\/shot\.png`.*not masked/);
    assert.match(md, /trace\.zip`.*plain text/);
    const stamp = fs
      .readdirSync(path.join(dir, 'output', 'bug-reports'))
      .find((n) => n !== 'latest.index.md') as string;
    assert.deepEqual(
      fs.readdirSync(path.join(dir, 'output', 'bug-reports', stamp)).filter((n) => !n.endsWith('.md')),
      []
    );
  });

  it('run-multiple: only the evidence of a failing configuration is listed', () => {
    const dir = setup({
      fact: {
        configurations: { total: 2, failed: 1, passed: 1, failedIn: ['responsive_tablet_2'] },
        evidence: [
          { name: 'a', kind: 'screenshot', file: 'output/x/tablet.png', configuration: 'responsive_tablet_2' },
          { name: 'b', kind: 'screenshot', file: 'output/x/desktop.png', configuration: 'responsive_desktop_1' },
        ],
      },
    });
    run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test' });
    const md = draftOf(dir);
    assert.match(md, /tablet\.png/);
    assert.doesNotMatch(md, /desktop\.png/);
    assert.match(md, /Browser \/ Device: responsive_tablet_2/);
  });

  it('allure-results cleaned: role is unverified instead of guessed', () => {
    const dir = setup({ fact: { feature: 'Orders — Checkout', scenario: undefined } }, { tags: null });
    run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test' });
    const md = draftOf(dir);
    assert.match(md, /INCOMPLETE/);
    assert.match(md, /User Role: \[Unverified: allure-results was cleaned/);
  });
});

describe('bug-report: secrets', () => {
  it('Account is the username and role only: the password is never read into the report', () => {
    const dir = setup();
    run(dir, [], {
      BUGREPORT_TEST_USER: 'qc.user@example.test',
      BUGREPORT_TEST_PASSWORD: 'S3cret!pw',
    });
    const md = draftOf(dir);
    assert.match(md, /Account: qc\.user@example\.test/);
    assert.match(md, /User Role: qc/);
    assert.doesNotMatch(md, /S3cret!pw/);
  });

  it('a username variable that is not set is unverified, not blank', () => {
    const dir = setup();
    run(dir, []);
    assert.match(draftOf(dir), /Account: \[Unverified: environment variable BUGREPORT_TEST_USER is not set\]/);
  });

  it('typed values stay masked in Input Data and in the text of the analysis', () => {
    const dir = setup({
      entry: { reason: 'Saw token=abc123def456 in the log', basis: { expected: 'ok', actual: 'password: hunter2xyz' } },
      fact: { steps: ['I fill field "#password", "hunter2xyz" [passed]', 'I see "x" [failed]'] },
    });
    run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test' });
    const md = draftOf(dir);
    assert.doesNotMatch(md, /hunter2xyz/);
    assert.doesNotMatch(md, /abc123def456/);
    assert.match(md, /\[REDACTED\]/);
  });

  it('Input Data lists only the steps that ran, up to the failing one', () => {
    const dir = setup();
    run(dir, [], { BUGREPORT_TEST_USER: 'qc.user@example.test' });
    const md = draftOf(dir);
    assert.match(md, /I fill field "#email", "buyer@example\.test"/);
    assert.doesNotMatch(md, /Never reached/);
  });
});

describe('bug-report: review findings', () => {
  const USER = { BUGREPORT_TEST_USER: 'qc.user@example.test' };

  it('a blocking signal of failure-analysis makes the draft INCOMPLETE, an informational one does not', () => {
    for (const code of [
      'environment-differs',
      'requirement-changed',
      'many-changes',
      'dirty-test-commit',
      'app-source-missing',
    ]) {
      const dir = setup({ fact: { signals: [{ code, detail: 'doubtful' }] } });
      run(dir, [], USER);
      assert.match(draftOf(dir), new RegExp(`INCOMPLETE[\\s\\S]*Signal ${code}`), code);
    }
    const dir = setup({ fact: { signals: [{ code: 'requirement-reconciled', detail: 'synced' }] } });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.doesNotMatch(md, /INCOMPLETE/);
    assert.match(md, /Signal requirement-reconciled/);
  });

  it('a scenario cut at 80 lines is a gap and the cut marker is never a step', () => {
    const excerpt =
      '### Test Case: TC-ORD-001 x\n\n**Pre-condition:** p\n\n**Steps:**\n1. Open the page\n2. Click save\n… (12 more line(s) cut)';
    const dir = setup({ fact: { scenario: { file: 'x.md', feature: 'F', excerpt } } });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.match(md, /INCOMPLETE[\s\S]*was cut/);
    assert.doesNotMatch(md, /\d+\. … \(12 more/);
    assert.match(md, /2\. Click save/);
  });

  it('a step list cut by analyze-failures is a gap and the cut marker is never a step', () => {
    const steps = Array.from({ length: 40 }, (_, i) => `I click "Button ${i + 1}" [passed]`);
    steps.push('… (3 more line(s) cut)');
    const dir = setup({ fact: { steps } });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.match(md, /INCOMPLETE[\s\S]*step list in facts\.json was cut/);
    assert.doesNotMatch(md, /\d+\. … \(3 more/);
  });

  it('a step that starts with bold text is a step, not the next heading; "Pre-conditions" is read', () => {
    const excerpt =
      '### Test Case: TC-ORD-001 x\n\n**Pre-conditions:** Logged in\n\n**Steps:**\n1. Open the page\n**Click** the Save button\n3. Check the total\n\n**Expected Result:**\n- Total is 1,100';
    const dir = setup({ fact: { scenario: { file: 'x.md', feature: 'F', excerpt } } });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.match(md, /Logged in/);
    assert.match(md, /\*\*Click\*\* the Save button/);
    assert.match(md, /Check the total/);
  });

  it('a stale latest.index.md is replaced when the new run has no Dev Code Issue', () => {
    const dir = setup();
    run(dir, [], USER);
    fs.writeFileSync(
      path.join(dir, 'output', 'failure-analysis', 'latest.json'),
      JSON.stringify({ stamp: STAMP, run: {}, cases: [makeEntry({ conclusion: 'inconclusive' })] })
    );
    run(dir, [], USER);
    const index = fs.readFileSync(path.join(dir, 'output', 'bug-reports', 'latest.index.md'), 'utf8');
    assert.match(index, /Drafts: 0/);
    assert.doesNotMatch(index, /\| TC-ORD-001 \|/);
  });

  it('the account is flagged as read from the environment, so QC checks it before sharing', () => {
    const dir = setup();
    run(dir, [], USER);
    assert.match(
      draftOf(dir),
      /Account is read from environment variable BUGREPORT_TEST_USER[\s\S]*check it before sharing/
    );
  });

  it('a flow with no typing step is a note, not a gap; fillField / selectOption count as input', () => {
    let dir = setup({
      fact: { steps: ['I amOnPage "/x" [passed]', 'I click "Delete" [passed]', 'I see "Gone" [failed]'] },
    });
    run(dir, [], USER);
    let md = draftOf(dir);
    assert.doesNotMatch(md, /INCOMPLETE/);
    assert.match(md, /Input Data: there is no input step/);
    dir = setup({
      fact: { steps: ['I fillField "#a", "1" [passed]', 'I selectOption "#b", "x" [passed]', 'I see "z" [failed]'] },
    });
    run(dir, [], USER);
    md = draftOf(dir);
    assert.match(md, /I fillField "#a", "1"/);
    assert.match(md, /I selectOption "#b", "x"/);
  });

  it('a case without id is reported, not written as "undefined"', () => {
    const dir = setup();
    const file = path.join(dir, 'output', 'failure-analysis', 'latest.json');
    const a = JSON.parse(fs.readFileSync(file, 'utf8'));
    a.cases.push({ conclusion: 'dev-code-issue' });
    fs.writeFileSync(file, JSON.stringify(a));
    const r = run(dir, [], USER);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /skipped \(no id\)/);
    const base = path.join(dir, 'output', 'bug-reports');
    const stamp = fs.readdirSync(base).find((n) => n !== 'latest.index.md') as string;
    assert.deepEqual(fs.readdirSync(path.join(base, stamp)).sort(), ['TC-ORD-001.md', 'index.md']);
  });

  it('a TC id with regex characters does not break the title', () => {
    const dir = setup({ fact: { id: 'TC-A(1)', name: 'TC-A(1): Pay' }, entry: { id: 'TC-A(1)' } });
    const r = run(dir, [], USER);
    assert.equal(r.status, 0, r.stderr);
    assert.match(draftOf(dir, 'TC-A_1_'), /\] Pay\n/);
  });
});

describe('bug-report: second review', () => {
  const USER = { BUGREPORT_TEST_USER: 'qc.user@example.test' };

  it('an Account that could not be read is a gap, so the index does not say "Complete"', () => {
    const dir = setup();
    run(dir, []);
    const md = draftOf(dir);
    assert.match(md, /INCOMPLETE[\s\S]*Account: \[?Unverified: environment variable BUGREPORT_TEST_USER/);
    const index = fs.readFileSync(path.join(dir, 'output', 'bug-reports', 'latest.index.md'), 'utf8');
    assert.match(index, /INCOMPLETE/);
  });

  it('Expected Result taken from the scenario loses its list markers like Steps do', () => {
    const excerpt =
      '### Test Case: TC-ORD-001 x\n\n**Pre-condition:** p\n\n**Steps:**\n1. Open\n\n**Expected Result:**\n- Message shown\n- Redirect to /home';
    const dir = setup({
      entry: { basis: { expected: null, assertion: 'a', actual: 'b' } },
      fact: { scenario: { file: 'x.md', feature: 'F', excerpt } },
    });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.match(md, /\*\*9\. Expected Result:\*\*\s+Message shown\nRedirect to \/home/);
  });

  it('a bold label inside Steps ("**Note:** …") does not cut the list', () => {
    const excerpt =
      '### Test Case: TC-ORD-001 x\n\n**Pre-condition:** p\n\n**Steps:**\n1. Open page\n**Note:** captcha\n2. Submit\n\n**Expected Result:**\n- ok';
    const dir = setup({ fact: { scenario: { file: 'x.md', feature: 'F', excerpt } } });
    run(dir, [], USER);
    assert.match(draftOf(dir), /Submit/);
  });

  it('two runs within one second get their own folder', () => {
    const dir = setup();
    run(dir, [], USER);
    run(dir, [], USER);
    const folders = fs.readdirSync(path.join(dir, 'output', 'bug-reports')).filter((n) => n !== 'latest.index.md');
    assert.equal(folders.length, 2);
  });

  it('a duplicate id in analysis.json is reported, not overwritten silently', () => {
    const dir = setup();
    const file = path.join(dir, 'output', 'failure-analysis', 'latest.json');
    const a = JSON.parse(fs.readFileSync(file, 'utf8'));
    a.cases.push(makeEntry({ reason: 'second' }));
    fs.writeFileSync(file, JSON.stringify(a));
    const r = run(dir, [], USER);
    assert.match(r.stdout, /skipped TC-ORD-001: the id appears several times/);
    assert.doesNotMatch(draftOf(dir), /second/);
  });
});

describe('bug-report: third review', () => {
  const USER = { BUGREPORT_TEST_USER: 'qc.user@example.test' };

  it('the role comes from the Feature prefix when the tag is gone (allure-results cleaned)', () => {
    const dir = setup({}, { tags: null });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.match(md, /User Role: qc/);
    assert.match(md, /Account: qc\.user@example\.test/);
  });

  it('a Common / API feature needs no account: not a gap', () => {
    for (const feature of ['Common · Auth — Login', 'API · Orders — List']) {
      const dir = setup({ fact: { feature } }, { tags: [] });
      run(dir, [], USER);
      const md = draftOf(dir);
      assert.doesNotMatch(md, /INCOMPLETE/, feature);
      assert.match(md, /User Role: N\/A \(feature (Common|API)/);
    }
  });

  it('Reported By says the date is the run date, not the report date', () => {
    const dir = setup();
    run(dir, [], USER);
    assert.match(draftOf(dir), /20-12-2026 \(UTC\) \(the date of the test run, not of this report\)/);
  });

  it('title, environment and build go through the masking too', () => {
    const dir = setup({
      fact: {
        name: 'TC-ORD-001: Pay with token=abcdef123456',
        run: {
          metaFound: true,
          startedAt: '2026-12-20T08:30:00.000Z',
          environment: { name: 'staging', websiteUrl: 'https://user:pw123456@stg.example.test/?token=abc123def' },
          commits: { test: { sha: 'abcdef1234567890' }, apps: [{ repo: 'web', sha: '1234567890abcdef' }] },
        },
      },
    });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.doesNotMatch(md, /abcdef123456|pw123456|abc123def/);
    assert.match(md, /\[REDACTED\]/);
  });

  it('--tc takes exactly one TC id: a longer value or a list is refused, not cut down', () => {
    const dir = setup();
    for (const bad of ['foo-TC-ORD-001', 'TC-ORD-001, TC-ORD-002', 'TC-ORD-001 x']) {
      const r = run(dir, ['--tc', bad], USER);
      assert.notEqual(r.status, 0, bad);
      assert.match(r.stderr, /expects exactly one TC id/);
    }
    assert.equal(run(dir, ['--tc', '@tc-ord-001'], USER).status, 0);
  });

  it('a run limited to TCs that produce nothing keeps the last latest.index.md', () => {
    const dir = setup();
    run(dir, [], USER);
    const file = path.join(dir, 'output', 'bug-reports', 'latest.index.md');
    const before = fs.readFileSync(file, 'utf8');
    const r = run(dir, ['--tc', 'TC-X-001'], USER);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(fs.readFileSync(file, 'utf8'), before);
  });

  it('a filtered run writes its own index, with its scope, and leaves latest.index.md alone', () => {
    const dir = setup();
    run(dir, ['--tc', 'TC-ORD-001'], USER);
    const base = path.join(dir, 'output', 'bug-reports');
    assert.ok(!fs.existsSync(path.join(base, 'latest.index.md')));
    const stamp = fs.readdirSync(base)[0];
    assert.match(fs.readFileSync(path.join(base, stamp, 'index.md'), 'utf8'), /Scope: TC-ORD-001/);
  });
});

describe('bug-report: fourth review', () => {
  const USER = { BUGREPORT_TEST_USER: 'qc.user@example.test' };

  it('refuses two files that both lack a stamp', () => {
    const dir = setup();
    for (const f of ['latest.json', 'latest.facts.json']) {
      const file = path.join(dir, 'output', 'failure-analysis', f);
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      delete j.stamp;
      fs.writeFileSync(file, JSON.stringify(j));
    }
    const r = run(dir, [], USER);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /different analyses/);
  });

  it('latest.index.md links to the stamp folder; the index inside the folder does not', () => {
    const dir = setup();
    run(dir, [], USER);
    const base = path.join(dir, 'output', 'bug-reports');
    const stamp = fs.readdirSync(base).find((n) => n !== 'latest.index.md') as string;
    assert.ok(fs.readFileSync(path.join(base, 'latest.index.md'), 'utf8').includes(`| ${stamp}/TC-ORD-001.md |`));
    assert.match(fs.readFileSync(path.join(base, stamp, 'index.md'), 'utf8'), /\| TC-ORD-001\.md \|/);
  });

  it('a filtered run does not replace the index of the full run', () => {
    const dir = setup();
    run(dir, [], USER);
    const file = path.join(dir, 'output', 'bug-reports', 'latest.index.md');
    const before = fs.readFileSync(file, 'utf8');
    const r = run(dir, ['--tc', 'TC-ORD-001'], USER);
    assert.equal(fs.readFileSync(file, 'utf8'), before);
    assert.match(r.stdout, /latest\.index\.md was left as it was/);
  });

  it('only a trace / log, with no screenshot or video, is a gap', () => {
    const dir = setup({ fact: { evidence: [{ name: 't', kind: 'trace', file: 'output/x/trace.zip' }] } });
    run(dir, [], USER);
    assert.match(draftOf(dir), /INCOMPLETE[\s\S]*only a trace\/log/);
  });

  it('press / check / click are not Input Data', () => {
    const dir = setup({
      fact: {
        steps: [
          'I amOnPage "/x" [passed]',
          'I press "Submit" [passed]',
          'I check "terms" [passed]',
          'I see "z" [failed]',
        ],
      },
    });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.match(md, /Input Data: \[Unverified/);
    assert.match(md, /Input Data: there is no input step/);
  });
});

describe('bug-report: fifth review', () => {
  const USER = { BUGREPORT_TEST_USER: 'qc.user@example.test' };

  it('masks the value typed into a PIN / OTP field, which has no label redact.js knows', () => {
    const dir = setup({
      fact: {
        steps: [
          'I fill field "認証コード", "123456" [passed]',
          'I fill field "PIN", "483920" [passed]',
          'I fill field "JAN code", "4907654321894" [passed]',
          'I see "x" [failed]',
        ],
      },
    });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.doesNotMatch(md, /"123456"|"483920"/);
    assert.match(md, /"認証コード", "\[REDACTED\]"/);
    assert.match(md, /"JAN code", "4907654321894"/);
    assert.match(md, /only values with a recognisable label/);
  });

  it('a step that ends in [1] keeps its name; only a real status is stripped', () => {
    const dir = setup({
      fact: { steps: ['I fill field "x[1]", "a" [passed]', 'I grab text from [2] [passed]', 'I see "z" [failed]'] },
    });
    run(dir, [], USER);
    assert.match(draftOf(dir), /I fill field "x\[1\]", "a"/);
  });

  it('an unreadable project.config.yaml is named as the cause, not "role has no usernameEnv"', () => {
    const dir = setup();
    fs.writeFileSync(path.join(dir, 'project.config.yaml'), 'auth:\n  roles: [unclosed\n\tbad: : :\n');
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.match(md, /Account: \[Unverified: project\.config\.yaml could not be read/);
    assert.doesNotMatch(md, /has no usernameEnv/);
  });

  it('pruning never deletes the folder that latest.index.md points to', () => {
    const dir = setup();
    run(dir, [], USER);
    const base = path.join(dir, 'output', 'bug-reports');
    const pinned = fs.readdirSync(base).find((n) => n !== 'latest.index.md') as string;
    for (let i = 0; i < 22; i++) {
      run(dir, ['--tc', 'TC-ORD-001'], USER);
    }
    assert.ok(fs.existsSync(path.join(base, pinned, 'TC-ORD-001.md')));
    const folders = fs.readdirSync(base).filter((n) => n !== 'latest.index.md');
    assert.ok(folders.length <= 21, `${folders.length} folders kept`);
  });
});

describe('bug-report: sixth review', () => {
  const USER = { BUGREPORT_TEST_USER: 'qc.user@example.test' };

  it('masks every quoted argument of a secret-looking input step, whatever its shape', () => {
    const dir = setup({
      fact: {
        steps: [
          'I fill field "OTP", "483920", "#otp-input" [passed]',
          "I fillField('otp', '654321') [passed]",
          'I fill "PIN" with "7654321" [passed]',
          'I see "x" [failed]',
        ],
      },
    });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.doesNotMatch(md, /['"](?:483920|654321|7654321)['"]/);
    // The locator names the field (it carries the label too), it is not the secret: it stays.
    assert.match(md, /I fill field "OTP", "\[REDACTED\]", "#otp-input"/);
  });

  it('a build with no app commit is a gap: the app version is what a developer needs', () => {
    const dir = setup({
      fact: {
        run: {
          metaFound: true,
          startedAt: '2026-12-20T08:30:00.000Z',
          environment: { name: 'staging', websiteUrl: 'https://stg.example.test' },
          commits: { test: { sha: 'abcdef1234567890' }, apps: [] },
        },
      },
    });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.match(md, /INCOMPLETE[\s\S]*Version \/ Build: the app version under test is unknown/);
    assert.match(md, /test code @abcdef1234 · \[Unverified: the app version is not recorded\]/);
  });

  it('the account line says where the username came from', () => {
    const dir = setup();
    run(dir, [], USER);
    assert.match(draftOf(dir), /Account: qc\.user@example\.test \(from the \.env of the machine running bug:report/);
  });

  it('tags of an allure-results folder from another run are not used', () => {
    const dir = setup({ fact: { feature: 'Orders — Checkout' } });
    fs.writeFileSync(
      path.join(dir, 'allure-results', 'run-meta.json'),
      JSON.stringify({ startedAt: '2026-12-21T01:00:00.000Z' })
    );
    run(dir, [], USER);
    assert.match(draftOf(dir), /User Role: \[Unverified: allure-results belongs to a different run/);
  });

  it('tags are used when allure-results is from the analysed run', () => {
    const dir = setup({ fact: { feature: 'Orders — Checkout' } });
    fs.writeFileSync(
      path.join(dir, 'allure-results', 'run-meta.json'),
      JSON.stringify({ startedAt: '2026-12-20T08:30:00.000Z' })
    );
    run(dir, [], USER);
    assert.match(draftOf(dir), /User Role: qc/);
  });

  it('latest.index.md is written after the drafts: a failing write leaves no index pointing at missing files', () => {
    const dir = setup();
    const base = path.join(dir, 'output', 'bug-reports');
    fs.mkdirSync(base, { recursive: true });
    fs.writeFileSync(path.join(base, 'latest.index.md'), 'OLD');
    // A FILE where the stamp folder must go: the draft write fails; the old index must not have been replaced.
    const r = spawnSync(
      process.execPath,
      ['-e', `require('fs').writeFileSync(require('path').join(${JSON.stringify(base)}, 'x'), '')`],
      { encoding: 'utf8' }
    );
    assert.equal(r.status, 0);
    fs.chmodSync(base, 0o555);
    try {
      const out = run(dir, [], USER);
      if (process.getuid && process.getuid() === 0) return; // root ignores the permission bits
      assert.notEqual(out.status, 0);
      assert.equal(fs.readFileSync(path.join(base, 'latest.index.md'), 'utf8'), 'OLD');
    } finally {
      fs.chmodSync(base, 0o755);
    }
  });

  it('the output folder name is UTC and sorts in time order', () => {
    const dir = setup();
    run(dir, [], USER);
    const stamp = fs
      .readdirSync(path.join(dir, 'output', 'bug-reports'))
      .find((n) => n !== 'latest.index.md') as string;
    assert.match(stamp, /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}$/);
    const now = new Date().toISOString().slice(0, 13).replace('T', 'T');
    assert.ok(stamp.startsWith(now), `${stamp} should start with the current UTC hour ${now}`);
  });
});

describe('bug-report: housekeeping', () => {
  it('npm run clean keeps output/bug-reports', () => {
    const dir = setup();
    write(dir, 'output/bug-reports/latest.index.md', 'keep');
    write(dir, 'output/other/file.txt', 'drop');
    execFileSync(process.execPath, [CLEAN_SCRIPT], { cwd: dir, encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(dir, 'output', 'bug-reports', 'latest.index.md')));
    assert.ok(!fs.existsSync(path.join(dir, 'output', 'other')));
  });
});

describe('bug-report: seventh review', () => {
  const USER = { BUGREPORT_TEST_USER: 'qc.user@example.test' };
  const noSteps = {
    scenario: { file: 'x.md', feature: 'Role: qc · Orders — Checkout', excerpt: '**Pre-condition:** logged in' },
  };

  it('a PIN typed in a scenario-less test is masked in Steps to Reproduce too', () => {
    const dir = setup({
      fact: {
        ...noSteps,
        steps: ['I fill field "PIN", "483920", "#pin" [passed]', 'I see "Done" [failed]'],
      },
    });
    run(dir, [], USER);
    assert.doesNotMatch(draftOf(dir), /483920/);
  });

  it('role tags are ignored when run-meta.json has no startedAt to prove the run matches', () => {
    const dir = setup({ fact: { feature: 'Orders — Checkout' } });
    fs.writeFileSync(path.join(dir, 'allure-results', 'run-meta.json'), '{}');
    run(dir, [], USER);
    assert.match(draftOf(dir), /User Role: \[Unverified: allure-results belongs to a different run/);
  });

  it('no app commit is one gap and one marker in Version / Build', () => {
    const dir = setup({
      fact: {
        run: {
          metaFound: true,
          startedAt: '2026-12-20T08:30:00.000Z',
          environment: { name: 'staging' },
          commits: { test: null, apps: [] },
        },
      },
    });
    run(dir, [], USER);
    const md = draftOf(dir);
    assert.equal((md.match(/\[Unverified: the app version is not recorded\]/g) || []).length, 1);
    assert.equal((md.match(/Version \/ Build: the app version under test is unknown/g) || []).length, 1);
  });

  it('input steps nested under a Page Object step are found', () => {
    const dir = setup({
      fact: {
        steps: [
          'loginPage.submitForm [passed]',
          '  I fill field "#email", "nested@example.test" [passed]',
          'I see "Done" [failed]',
        ],
      },
    });
    run(dir, [], USER);
    assert.match(draftOf(dir), /I fill field "#email", "nested@example\.test"/);
  });
});
