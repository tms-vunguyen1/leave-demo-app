#!/usr/bin/env node
/**
 * Aggregate failed/broken Allure results into a markdown report for QC triage.
 * Fallback: parse Codecept CLI log (--log <file>) when allure-results is empty.
 */

const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const ALLURE_DIR = path.join(ROOT, 'allure-results');
const OUT_DIR = path.join(ROOT, 'output', 'fail-reports');
const SCENARIOS_DIR = path.join(ROOT, 'docs', 'scenarios');

/** Timestamped snapshots kept in OUT_DIR (oldest pruned). */
const KEEP_SNAPSHOTS = 20;
const MAX_ASSERTION_VALUE_CHARS = 200;

const STATUS_FAIL = new Set(['failed', 'broken']);
const ANSI_RE = /\u001B\[[0-9;]*m/g;

function stripAnsi(value) {
  return String(value ?? '').replace(ANSI_RE, '');
}

function parseArgs(argv) {
  const opts = { logPath: null, outPath: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--log' && argv[i + 1]) {
      opts.logPath = path.resolve(argv[++i]);
    } else if (argv[i] === '--out' && argv[i + 1]) {
      opts.outPath = path.resolve(argv[++i]);
    } else if (argv[i] === '--help' || argv[i] === '-h') {
      opts.help = true;
    }
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: node scripts/generate-fail-report.js [--log <codecept.log>] [--out <report.md>]

Reads ./allure-results/*-result.json (preferred). With --log, the saved CLI output wins over allure-results.
Writes: output/fail-reports/fail-report-<timestamp>.md and output/fail-reports/latest.md
--out <file> writes the snapshot elsewhere (missing folders are created); latest.md is still updated.`);
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function labelValues(labels, name) {
  if (!Array.isArray(labels)) return [];
  return labels.filter((l) => l && l.name === name).map((l) => l.value);
}

function extractTcId(name, labels) {
  const fromName = String(name || '').match(/TC-[A-Z0-9][A-Z0-9-]*/i);
  if (fromName) return fromName[0].toUpperCase();
  const tags = labelValues(labels, 'tag');
  for (const t of tags) {
    const m = String(t)
      .replace(/^@/, '')
      .match(/^TC-[A-Z0-9][A-Z0-9-]*/i);
    if (m) return m[0].toUpperCase();
  }
  return null;
}

function guessTestFile(fullName) {
  const s = String(fullName || '');
  const m = s.match(/([\w./-]+_test\.ts)/);
  return m ? m[1] : null;
}

/**
 * Assertion wording from chai / codeceptjs-chai / CodeceptJS `see*` steps.
 * Checked before auth/selector/timeout: fix-rerun always STOPs on assertions,
 * so a mislabeled assertion would wrongly look fixable.
 */
function isAssertionMessage(msg) {
  return (
    /assertionerror/.test(msg) ||
    /^expected\b/.test(msg) ||
    /\bexpected\b[\s\S]*\bto (equal|eql|be|contain|include|match|have|exist)\b/.test(msg) ||
    /\bdid not expect\b/.test(msg) ||
    /expected (web page|url|current url|value|element|text)/.test(msg) ||
    /\b(deep ?equal|strict ?equal)\b/.test(msg) ||
    /\bto (contain|include) (text|value)\b/.test(msg)
  );
}

/**
 * Categories mirror .claude/skills/fix-rerun-workflow/SKILL.md.
 * Only the message is classified — a stack trace carries file paths
 * (login.page.ts, auth_test.ts, "FAILED") that match unrelated keywords.
 * The trace is consulted for network/socket signals only.
 */
function classifyFailure(message, trace) {
  const msg = stripAnsi(message).toLowerCase();
  const withTrace = `${msg}\n${stripAnsi(trace).toLowerCase()}`;

  if (
    /econnrefused|econnreset|enotfound|eai_again|enetunreach|getaddrinfo|net::err_|connection refused|socket hang up/.test(
      withTrace
    )
  ) {
    return 'environment';
  }
  if (/\.env\b|website_url|api_url|process\.env|missing env|basic auth/.test(msg)) {
    return 'environment';
  }
  if (/project\.config\.yaml|unknown auth role|missing credentials for role|auth\.roles/.test(msg)) {
    return 'environment';
  }
  if (/testdataseed:|seedtestdata|seed\.fixtures|fixturekey/.test(withTrace)) {
    return 'test-data';
  }
  if (isAssertionMessage(msg)) {
    return 'assertion';
  }
  if (
    /\b(401|403)\b|\bforbidden\b|\bunauthorized\b|not authorized|permission denied|session (expired|invalid)/.test(msg)
  ) {
    return 'auth';
  }
  if (/timeout|timed out|still not (present|visible)|after \d+ sec|exceeded while waiting/.test(msg)) {
    return 'timeout';
  }
  if (
    /was not found by text\|css\|xpath|element [^\n]*not (found|present)|no element found|locator|strict mode|resolved to \d+ element/.test(
      msg
    )
  ) {
    return 'selector';
  }
  if (/waiting for/.test(msg)) {
    return 'timeout';
  }
  return 'unknown';
}

function fixRerunGate(category) {
  const stop = new Set(['environment', 'test-data', 'assertion']);
  if (category === 'auth') return 'STOP/ALLOW (xác minh thiếu ensureRoleSession vs bug quyền)';
  if (category === 'selector' || category === 'timeout') {
    return 'STOP nếu not found sau chờ đủ; ALLOW locator/wait một vòng';
  }
  if (stop.has(category)) return 'STOP → QC';
  return 'Xem skill fix-rerun-workflow';
}

/**
 * Attachment file names use their own random uuid (allure-js-commons
 * buildAttachmentFileName), not the test uuid — read them off the result
 * (test level + nested steps) instead of scanning the folder.
 */
function collectAttachments(node, acc) {
  if (!node || typeof node !== 'object') return acc;
  for (const a of node.attachments || []) {
    if (a && a.source) acc.push({ name: String(a.name || a.source), source: String(a.source) });
  }
  for (const step of node.steps || []) collectAttachments(step, acc);
  return acc;
}

function listResultAttachments(result) {
  const seen = new Set();
  return collectAttachments(result, [])
    .filter((a) => {
      if (seen.has(a.source)) return false;
      seen.add(a.source);
      return true;
    })
    .map((a) => ({ name: a.name, file: `allure-results/${a.source}` }));
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function listScenarioFiles(dir = SCENARIOS_DIR, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listScenarioFiles(full, acc);
    else if (entry.name.endsWith('.md')) acc.push(full);
  }
  return acc;
}

const scenarioRefCache = new Map();

function findScenarioRef(tcId) {
  if (!tcId) return null;
  if (scenarioRefCache.has(tcId)) return scenarioRefCache.get(tcId);
  // (?![\w-]) so TC-AUTH-001 does not match TC-AUTH-0011.
  const pattern = new RegExp(`${escapeRegExp(tcId)}(?![\\w-])`, 'i');
  let found = null;
  for (const file of listScenarioFiles()) {
    if (pattern.test(fs.readFileSync(file, 'utf8'))) {
      found = path.relative(ROOT, file).split(path.sep).join('/');
      break;
    }
  }
  scenarioRefCache.set(tcId, found);
  return found;
}

function loadAllureRuns() {
  if (!fs.existsSync(ALLURE_DIR)) return null;
  const resultFiles = fs.readdirSync(ALLURE_DIR).filter((f) => f.endsWith('-result.json'));
  if (resultFiles.length === 0) return null;

  const all = [];
  for (const file of resultFiles) {
    const data = readJsonSafe(path.join(ALLURE_DIR, file));
    if (!data || !data.status) continue;
    all.push(data);
  }
  return all;
}

function summarizeCounts(runs) {
  const counts = { passed: 0, failed: 0, broken: 0, skipped: 0, other: 0 };
  for (const r of runs) {
    const st = String(r.status).toLowerCase();
    if (counts[st] !== undefined) counts[st]++;
    else counts.other++;
  }
  return counts;
}

/**
 * What separates two results of the same test case: run-multiple profile,
 * run-workers worker, or a retry. allure-codeceptjs records no browser or
 * viewport, so `thread` (pid-<pid>-worker-<id>) + `host` is all we have.
 */
function runProfile(labels) {
  const thread = labelValues(labels, 'thread')[0];
  const host = labelValues(labels, 'host')[0];
  if (thread && host) return `${thread} @ ${host}`;
  return thread || host || null;
}

/**
 * CodeceptJS raises assertion errors (`I.see`, `I.seeInCurrentUrl`…) with an empty `message`; the
 * readable text is only built later by `cliMessage()`. allure-codeceptjs writes statusDetails via
 * `getMessageAndTraceFromError`, so for these cases statusDetails holds only `actual`/`expected`.
 * Rebuild the message from those two fields — otherwise the one category that must always STOP
 * (assertion) is classified `unknown` and the report says there are no details.
 */
function allureMessage(statusDetails) {
  const direct = stripAnsi(statusDetails?.message || '').trim();
  if (direct) return direct;
  const expected = statusDetails?.expected;
  const actual = statusDetails?.actual;
  if (expected === undefined && actual === undefined) return '';
  // `actual` can be a whole page's text — cap it so the report line stays readable.
  const show = (value) => {
    const text = stripAnsi(typeof value === 'string' ? value : (JSON.stringify(value) ?? ''));
    return text.length > MAX_ASSERTION_VALUE_CHARS ? `${text.slice(0, MAX_ASSERTION_VALUE_CHARS)}…` : text;
  };
  // Always starts with "expected": `isAssertionMessage` keys on it, so dropping it would send the
  // case back to `unknown`. A missing side is left out instead of printed as an empty string.
  const want = expected === undefined ? 'expected a value' : `expected "${show(expected)}"`;
  return actual === undefined ? want : `${want} but got "${show(actual)}"`;
}

function buildFailuresFromAllure(runs) {
  return runs
    .filter((r) => STATUS_FAIL.has(String(r.status).toLowerCase()))
    .map((r) => {
      const labels = r.labels || [];
      const feature =
        labelValues(labels, 'feature')[0] ||
        labelValues(labels, 'parentSuite')[0] ||
        labelValues(labels, 'suite')[0] ||
        '(không có feature)';
      const name = r.name || r.fullName || '(không tên)';
      const tcId = extractTcId(name, labels);
      const msg = allureMessage(r.statusDetails);
      const trace = stripAnsi(r.statusDetails?.trace || '');
      const category = classifyFailure(msg, trace);
      return {
        source: 'allure',
        feature,
        name,
        fullName: r.fullName || '',
        tcId,
        status: r.status,
        category,
        gate: fixRerunGate(category),
        message: msg.trim(),
        trace: trace.trim(),
        testFile: guessTestFile(r.fullName),
        scenarioFile: tcId ? findScenarioRef(tcId) : null,
        attachments: listResultAttachments(r),
        profile: runProfile(labels),
        start: r.start,
        stop: r.stop,
      };
    });
}

/** Absolute paths inside the repo are shown repo-relative; others stay as-is. */
function toRepoPath(target) {
  if (!target) return target;
  const rel = path.relative(ROOT, target);
  return rel && !rel.startsWith('..') ? rel : target;
}

function newLogFailure(feature, name) {
  const tcId = extractTcId(name, []);
  return {
    source: 'log',
    feature: feature || '(từ log CLI)',
    name,
    fullName: name,
    tcId,
    status: 'failed',
    category: 'unknown',
    gate: fixRerunGate('unknown'),
    message: '',
    trace: '',
    testFile: null,
    scenarioFile: tcId ? findScenarioRef(tcId) : null,
    attachments: [],
    profile: null,
  };
}

/**
 * Parse the `-- FAILURES:` block (mocha Base.list), the only place the CLI
 * prints failing test titles when running with --steps (`npm test`): the
 * inline line is just "✖ FAILED in <ms>".
 *
 *   1) Role: qc · Authentication
 *        TC-AUTH-001: Login:
 *      expected web page to include "Dashboard"
 *       at ...
 */
function parseFailuresSection(lines) {
  const start = lines.findIndex((l) => /^\s*--\s*FAILURES:/.test(l));
  if (start === -1) return [];

  const failures = [];
  let current = null;
  let titleDone = false;

  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    const header = line.match(/^\s*\d+\)\s+(.*)$/);

    // End of a run's summary (`FAIL | 1 passed, 1 failed`): run-multiple prints
    // one FAILURES section per profile, so keep scanning for later blocks.
    if (/^\s*(FAIL|OK)\s*\|/.test(line) || /^\s*Run with --verbose/.test(line)) {
      if (current && current.failure) failures.push(current.failure);
      current = null;
      continue;
    }

    if (header) {
      if (current && current.failure) failures.push(current.failure);
      const first = header[1].trimEnd();
      const done = first.endsWith(':');
      current = { titlePath: [done ? first.slice(0, -1) : first], failure: null, section: null };
      titleDone = done;
      if (titleDone) current.failure = newLogFailure(null, current.titlePath[0]);
      continue;
    }

    if (!current) continue;

    if (!titleDone) {
      const part = line.trim();
      if (!part) continue;
      const done = part.endsWith(':');
      current.titlePath.push(done ? part.slice(0, -1) : part);
      // Guard against a message that never ends with ':' (title path is 1-3 deep).
      if (done || current.titlePath.length >= 4) {
        titleDone = true;
        const feature = current.titlePath[0];
        const title = current.titlePath[current.titlePath.length - 1];
        current.failure = newLogFailure(feature, title);
      }
      continue;
    }

    // After the stack, CodeceptJS prints its own blocks: ◯ File / Scenario Steps /
    // Artifacts / Metadata. Keep them out of the trace; lift artifacts (screenshot,
    // video, trace zip) to attachments — the log has no Allure attachment ids.
    if (/^\s*◯\s/.test(line)) {
      if (/artifacts/i.test(line)) current.section = 'artifacts';
      else if (/metadata/i.test(line)) current.section = 'metadata';
      else current.section = 'other';
      continue;
    }
    if (current.section === 'metadata') {
      // The CLI log does report browser/windowSize — unlike the Allure result.
      const meta = line.match(/^\s*-\s*(browser|windowSize):\s*(\S.*)$/);
      if (meta) {
        const value = meta[2].trim();
        current.failure.profile = current.failure.profile ? `${current.failure.profile} ${value}` : value;
      }
      continue;
    }
    if (current.section === 'artifacts') {
      const artifact = line.match(/^\s*-\s*([\w -]+):\s*(\S.*)$/);
      if (artifact) {
        current.failure.attachments.push({ name: artifact[1].trim(), file: toRepoPath(artifact[2].trim()) });
      }
      continue;
    }
    if (current.section) continue;

    if (/^\s*at\s/.test(line) || current.failure.trace) {
      current.failure.trace += (current.failure.trace ? '\n' : '') + line.trimEnd();
      continue;
    }
    if (line.trim()) {
      current.failure.message += (current.failure.message ? '\n' : '') + line.trim();
    }
  }

  if (current && current.failure) failures.push(current.failure);
  return failures;
}

/** Runs without --steps print "✖ <test title> in <ms>" per failure. */
function parseInlineFailLines(lines) {
  const failures = [];
  let current = null;
  const failLine = /^\s*[✖×xX]\s+(.+?)(?:\s+in\s+[\d.]+\s*m?s)?\s*$/;
  const errLine = /^\s*(Error|AssertionError|TimeoutError|ElementNotFound|locator\.|Element)/i;

  for (const line of lines) {
    const m = line.match(failLine);
    if (m) {
      const name = m[1].trim();
      if (/^(FAILED|OK)$/i.test(name)) continue;
      if (current) failures.push(current);
      current = newLogFailure(null, name);
      continue;
    }
    if (current && (errLine.test(line) || line.trim().startsWith('at '))) {
      current.trace += (current.trace ? '\n' : '') + line.trimEnd();
      if (!current.message && errLine.test(line)) current.message = line.trim();
    }
  }
  if (current) failures.push(current);
  return failures;
}

/** `  FAIL  | 1 passed, 2 failed, 1 skipped  // 6s` (once per run-multiple profile). */
function parseLogCounts(lines) {
  const counts = { passed: 0, failed: 0, broken: 0, skipped: 0, other: 0 };
  let found = false;
  for (const line of lines) {
    if (!/\d+\s+passed/.test(line)) continue;
    const passed = line.match(/(\d+)\s+passed/);
    const failed = line.match(/(\d+)\s+failed(?!Hooks)/);
    const skipped = line.match(/(\d+)\s+skipped/);
    const hooks = line.match(/(\d+)\s+failedHooks/);
    counts.passed += passed ? Number(passed[1]) : 0;
    counts.failed += failed ? Number(failed[1]) : 0;
    counts.skipped += skipped ? Number(skipped[1]) : 0;
    counts.broken += hooks ? Number(hooks[1]) : 0;
    found = true;
  }
  return found ? counts : null;
}

function parseCodeceptLog(logPath) {
  const lines = stripAnsi(fs.readFileSync(logPath, 'utf8')).split(/\r?\n/);
  let failures = parseFailuresSection(lines);
  if (failures.length === 0) failures = parseInlineFailLines(lines);

  for (const f of failures) {
    f.message = f.message.trim();
    f.trace = f.trace.trim();
    f.category = classifyFailure(f.message, f.trace);
    f.gate = fixRerunGate(f.category);
  }
  return { failures, counts: parseLogCounts(lines) };
}

function formatDurationMs(start, stop) {
  if (typeof start !== 'number' || typeof stop !== 'number') return '—';
  const ms = stop - start;
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function excerpt(text, maxLines = 12) {
  if (!text) return '_Không có chi tiết._';
  const allLines = text.split('\n');
  const body = allLines.slice(0, maxLines).join('\n');
  const more = allLines.length > maxLines ? '\n\n_…(đã rút gọn)_' : '';
  // 4-backtick fence: message/trace may contain ``` or `code`.
  return '````\n' + body + '\n````' + more;
}

function failureKey(tcId, name) {
  return String(tcId || name || '').toLowerCase();
}

/**
 * run-multiple (responsive: 3 viewports), run-workers and retries all write one
 * Allure result per attempt, so the same test case can fail several times.
 * Group them into one entry and record how many attempts passed (flaky).
 */
function groupFailures(failures, runs) {
  const statusesByKey = new Map();
  for (const r of runs || []) {
    const labels = r.labels || [];
    const name = r.name || r.fullName || '';
    const key = failureKey(extractTcId(name, labels), name);
    if (!statusesByKey.has(key)) statusesByKey.set(key, []);
    statusesByKey.get(key).push(String(r.status).toLowerCase());
  }

  const groups = new Map();
  for (const f of failures) {
    const key = failureKey(f.tcId, f.name);
    if (!groups.has(key)) {
      // A skipped attempt is not a pass, and does not count as a run.
      const statuses = (statusesByKey.get(key) || []).filter((st) => st !== 'skipped');
      groups.set(key, {
        lead: f,
        occurrences: [],
        totalRuns: statuses.length,
        passedRuns: statuses.filter((st) => st === 'passed').length,
      });
    }
    groups.get(key).occurrences.push(f);
  }

  for (const g of groups.values()) {
    g.failedRuns = g.occurrences.length;
    if (!g.totalRuns) g.totalRuns = g.failedRuns;
    g.flaky = g.passedRuns > 0;
    g.categories = [...new Set(g.occurrences.map((o) => o.category))];
    g.gate = groupGate(g.categories);
    g.statuses = [...new Set(g.occurrences.map((o) => o.status))];
    g.profiles = [...new Set(g.occurrences.map((o) => o.profile).filter(Boolean))];
    const seen = new Set();
    g.attachments = [];
    for (const o of g.occurrences) {
      for (const a of o.attachments) {
        if (seen.has(a.file)) continue;
        seen.add(a.file);
        g.attachments.push(a);
      }
    }
  }
  return [...groups.values()];
}

/**
 * A group can hold different categories across attempts (assertion in one
 * profile, selector in another). The gate must follow the strictest one —
 * fix-rerun STOPs unconditionally on assertion / environment / test-data.
 */
function groupGate(categories) {
  const strictest = ['assertion', 'environment', 'test-data'].find((c) => categories.includes(c));
  return fixRerunGate(strictest || categories[0]);
}

/** Triage order from skill fix-rerun-workflow ("Category order before editing code"). */
const CATEGORY_PRIORITY = ['environment', 'test-data', 'auth', 'selector', 'timeout', 'assertion', 'unknown'];

function categoryRank(categories) {
  return Math.min(
    ...categories.map((c) => {
      const index = CATEGORY_PRIORITY.indexOf(c);
      return index === -1 ? CATEGORY_PRIORITY.length : index;
    })
  );
}

/** Deterministic, triage-first order — the table is "ưu tiên xử lý". */
function sortGroups(groups) {
  return groups.sort((a, b) => {
    const byCategory = categoryRank(a.categories) - categoryRank(b.categories);
    if (byCategory !== 0) return byCategory;
    const keyA = a.lead.tcId || a.lead.name;
    const keyB = b.lead.tcId || b.lead.name;
    return keyA.localeCompare(keyB, 'en');
  });
}

function groupByFeature(groups) {
  const map = new Map();
  for (const g of groups) {
    const key = g.lead.feature;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(g);
  }
  return map;
}

function countsTable(counts, totalLabel, total) {
  const lines = [];
  lines.push('## Tổng quan');
  lines.push('');
  lines.push('| Chỉ số | Số lượng |');
  lines.push('|--------|----------|');
  lines.push(`| ${totalLabel} | ${total} |`);
  lines.push(`| Passed | ${counts.passed} |`);
  lines.push(`| Failed | ${counts.failed} |`);
  lines.push(`| Broken | ${counts.broken} |`);
  lines.push(`| Skipped | ${counts.skipped} |`);
  if (counts.other) lines.push(`| Khác | ${counts.other} |`);
  lines.push('');
  return lines;
}

function buildMarkdown({ runs, groups, meta }) {
  const now = new Date();
  const iso = now.toISOString();
  const lines = [];

  lines.push('# Báo cáo E2E — Test case fail');
  lines.push('');
  lines.push(`- **Thời điểm:** ${iso}`);
  lines.push(`- **Nguồn:** ${meta.source}`);
  if (meta.logPath) lines.push(`- **Log CLI:** \`${meta.logPath}\``);
  lines.push('');

  if (runs) {
    const c = summarizeCounts(runs);
    lines.push(...countsTable(c, 'Tổng kết quả (Allure)', runs.length));
  } else if (meta.counts) {
    const c = meta.counts;
    const total = c.passed + c.failed + c.broken + c.skipped + c.other;
    lines.push(...countsTable(c, 'Tổng kết quả (log CLI)', total));
  }

  if (groups.length === 0) {
    lines.push('## Kết quả');
    lines.push('');
    lines.push('✅ Không có TC **failed** / **broken** trong nguồn dữ liệu.');
    lines.push('');
    return lines.join('\n');
  }

  const flakyCount = groups.filter((g) => g.flaky).length;

  lines.push('## Danh sách fail (ưu tiên xử lý)');
  lines.push('');
  if (flakyCount) {
    lines.push(
      `> ⚠️ ${flakyCount} test case fail ở lần/profile này nhưng pass ở lần khác (retry, run-workers, run-multiple) — nghi **flaky**, xác minh trước khi báo bug.`
    );
    lines.push('');
  }
  lines.push('| # | TC ID | Test case | Fail/Lần chạy | Category | fix-rerun |');
  lines.push('|---|-------|-----------|---------------|----------|-----------|');
  groups.forEach((g, i) => {
    const f = g.lead;
    const tc = f.tcId || '—';
    const title = f.name.replace(/\|/g, '\\|');
    const runsCell = `${g.failedRuns}/${g.totalRuns}${g.flaky ? ' ⚠️ flaky' : ''}`;
    const category = g.categories.map((c) => `\`${c}\``).join(' / ');
    lines.push(`| ${i + 1} | ${tc} | ${title} | ${runsCell} | ${category} | ${g.gate} |`);
  });
  lines.push('');

  const grouped = groupByFeature(groups);
  lines.push('## Chi tiết theo Feature');
  lines.push('');

  for (const [feature, items] of grouped) {
    lines.push(`### ${feature}`);
    lines.push('');
    for (const g of items) {
      const f = g.lead;
      lines.push(`#### ${f.name}`);
      lines.push('');
      if (f.tcId) lines.push(`- **TC ID:** \`${f.tcId}\``);
      lines.push(`- **Trạng thái:** ${g.statuses.map((st) => `\`${st}\``).join(', ')}`);
      lines.push(`- **Category (gợi ý):** ${g.categories.map((c) => `\`${c}\``).join(' / ')} — ${g.gate}`);
      if (g.totalRuns > 1 || g.flaky) {
        const flakyNote = g.flaky ? ` — ⚠️ ${g.passedRuns} lần pass, nghi flaky` : '';
        lines.push(`- **Số lần fail:** ${g.failedRuns}/${g.totalRuns}${flakyNote}`);
      }
      if (g.profiles.length) {
        lines.push(`- **Profile/worker fail:** ${g.profiles.map((pf) => `\`${pf}\``).join(', ')}`);
      }
      if (f.testFile) lines.push(`- **Test file (gợi ý):** \`${f.testFile}\``);
      if (f.scenarioFile) lines.push(`- **Scenario:** [\`${f.scenarioFile}\`](${f.scenarioFile})`);
      if (f.start) lines.push(`- **Thời lượng:** ${formatDurationMs(f.start, f.stop)}`);
      if (g.attachments.length) {
        const items = g.attachments.map((a) => `${a.name}: \`${a.file}\``).join(' · ');
        lines.push(`- **Đính kèm:** ${items}`);
      }
      lines.push('');
      lines.push('**Message:**');
      lines.push(excerpt(f.message, 8));
      lines.push('');
      lines.push('**Trace (rút gọn):**');
      lines.push(excerpt(f.trace, 15));
      lines.push('');

      const otherMessages = g.occurrences
        .slice(1)
        .filter((o) => o.message && o.message !== f.message)
        .map((o) => `- ${o.profile ? `\`${o.profile}\`: ` : ''}${o.message.split('\n')[0]}`);
      if (otherMessages.length) {
        lines.push('**Message khác ở lần chạy khác:**');
        lines.push('');
        lines.push(...otherMessages);
        lines.push('');
      }
    }
  }

  lines.push('## Gợi ý bước tiếp theo (QC)');
  lines.push('');
  lines.push(
    '1. Sắp xếp theo **category**: `environment` → `test-data` → `auth` → `selector`/`timeout` → `assertion` (skill `fix-rerun-workflow`).'
  );
  lines.push(
    '2. Case **assertion** / **environment** / **test-data**: không nhờ AI sửa expected — báo bug hoặc chỉnh env/data.'
  );
  lines.push('3. Mở Allure đầy đủ: `npm run allure:generate` → `npm run allure:open` (command **report**).');
  lines.push('4. Sửa từng case: command **fix-rerun** + skill `fix-rerun-workflow`.');
  lines.push('');

  return lines.join('\n');
}

function timestampSlug(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function writeReport(target, content) {
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf8');
  } catch (err) {
    console.error(`Không ghi được báo cáo vào ${target}: ${err.message}`);
    process.exit(1);
  }
}

/** Keep the newest KEEP_SNAPSHOTS timestamped reports (latest.md always kept). */
function pruneSnapshots() {
  if (!fs.existsSync(OUT_DIR)) return;
  const files = fs
    .readdirSync(OUT_DIR)
    .filter((f) => /^fail-report-\d{8}-\d{6}\.md$/.test(f))
    .sort();
  for (const file of files.slice(0, Math.max(0, files.length - KEEP_SNAPSHOTS))) {
    fs.rmSync(path.join(OUT_DIR, file), { force: true });
  }
}

function main() {
  const opts = parseArgs(process.argv);
  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const runs = loadAllureRuns();
  let failures = [];
  let counts = null;
  let source = 'allure-results';

  if (opts.logPath) {
    // Explicit --log wins: QC asked for that file.
    if (!fs.existsSync(opts.logPath)) {
      console.error(`Log not found: ${opts.logPath}`);
      process.exit(1);
    }
    if (runs && runs.length > 0) {
      console.warn(`Dùng --log ${toRepoPath(opts.logPath)}; bỏ qua ./allure-results (${runs.length} kết quả).`);
    }
    source = 'codecept-log';
    const parsed = parseCodeceptLog(opts.logPath);
    failures = parsed.failures;
    counts = parsed.counts;
  } else if (runs && runs.length > 0) {
    failures = buildFailuresFromAllure(runs);
  } else {
    console.error(
      'No Allure results in ./allure-results. Chạy `npm test` trước, hoặc dùng --log <file> với output CLI đã lưu.'
    );
    process.exit(1);
  }

  const usedRuns = source === 'allure-results' ? runs : null;
  const groups = sortGroups(groupFailures(failures, usedRuns));
  const md = buildMarkdown({
    runs: usedRuns,
    groups,
    meta: { source, logPath: opts.logPath, counts },
  });

  const stamped = path.join(OUT_DIR, `fail-report-${timestampSlug()}.md`);
  const latest = path.join(OUT_DIR, 'latest.md');
  const outPath = opts.outPath || stamped;

  writeReport(outPath, md);
  if (outPath !== latest) writeReport(latest, md);
  pruneSnapshots();

  const relOut = path.relative(ROOT, outPath);
  const relLatest = path.relative(ROOT, latest);
  const attempts = groups.length === failures.length ? '' : ` (${failures.length} lần chạy fail)`;
  console.log(`Fail report: ${groups.length} case(s)${attempts} → ${relOut}`);
  console.log(`Also updated: ${relLatest}`);
  process.exit(groups.length > 0 ? 2 : 0);
}

main();
