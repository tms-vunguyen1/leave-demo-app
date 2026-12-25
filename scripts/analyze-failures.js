#!/usr/bin/env node
/**
 * Failure analysis — step 1 of 2 (this script collects facts; the AI writes the conclusion).
 *
 * For every failing TC of the latest run it gathers what is needed to decide whether the cause is the
 * app, the automation test, or unclear: the assertion + failing step, evidence files, the scenario
 * block (requirement/AC as QC approved it), the last PASS in test-history/ and the diff of test code,
 * scenario and app source between that run and this one.
 *
 * It never concludes and never edits a scenario, a test or the app. It only reports `signals` —
 * facts that make a conclusion unsafe (flaky, source of the app missing, dirty commit …) — so the
 * skill `failure-analysis` can answer Inconclusive instead of guessing.
 *
 * Output: output/failure-analysis/<timestamp>/facts.json (+ evidence/<TC>/…) and latest.facts.json.
 * Text is masked with scripts/lib/redact.js. Binary evidence (png, mp4, trace.zip) cannot be masked.
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const { readJsonSafe, labelValues, TC_ID_RE, extractTcId: extractRawTcId } = require('./lib/allure-results');
const { redactText, redactCounted } = require('./lib/redact');

const ALLURE_DIR = 'allure-results';
const OUT_DIR = path.join('output', 'failure-analysis');
const HISTORY_DIR = path.join('test-history', 'history');
const APPS_DIR = '.app-under-test';
const REQUIREMENTS_DIR = 'docs/requirements';
const REQUIREMENT_FILES = ['requirement.md', 'spec-delta.md'];
const RUN_META_FILE = 'run-meta.json';

const KEEP_SNAPSHOTS = 20;
const MAX_TRACE_LINES = 25;
const MAX_MESSAGE_CHARS = 4000;
const MAX_STEPS = 40;
const MAX_DIFF_LINES = 150;
const MAX_FILES_LISTED = 100;
const MAX_SCENARIO_LINES = 80;
const MAX_COPY_BYTES = 100 * 1024 * 1024;
const RUN_MULTIPLE_DIR = /^[\w-]+_[\w-]+_\d+$/;
const OUTPUT_SKIP = new Set(['failure-analysis', 'fail-reports', 'evidence', 'auth-storage']);
const ARTIFACT_KIND = {
  '.png': 'screenshot',
  '.jpg': 'screenshot',
  '.jpeg': 'screenshot',
  '.webm': 'video',
  '.mp4': 'video',
  '.zip': 'trace',
  '.srt': 'subtitle',
};
/** What a copied binary can still reveal: the script cannot mask inside it. */
const BINARY_RISK = {
  trace:
    'typed values are stored as plain text inside the zip (trace.trace): never attach it outside the team unreviewed',
  video: 'may show typed values (password inputs show dots only)',
  screenshot: 'may show typed values (password inputs show dots only)',
};
const STOP_TOKENS = new Set([
  'common',
  'role',
  'api',
  'test',
  'tests',
  'page',
  'pages',
  'index',
  'html',
  'view',
  'views',
  'src',
  'app',
  'the',
  'and',
]);
const FAIL = new Set(['failed', 'broken']);
const TEXT_EXT = new Set([
  '.txt',
  '.log',
  '.json',
  '.md',
  '.yaml',
  '.yml',
  '.csv',
  '.html',
  '.htm',
  '.xml',
  '.har',
  '.srt',
  '.vtt',
]);
const ANSI_RE = /\u001B\[[0-9;]*m/g;

/* ------------------------------------------------------------------ helpers */

function stripAnsi(v) {
  return String(v ?? '').replace(ANSI_RE, '');
}

/** A value made safe to put inside a RegExp. */
function escapeRe(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tcKey(id) {
  return String(id).toUpperCase();
}

/** The analysis keys and prints TC ids upper-case. */
function extractTcId(name, labels) {
  const id = extractRawTcId(name, labels);
  return id ? id.toUpperCase() : null;
}

function git(args, cwd, { maxBuffer = 8 * 1024 * 1024 } = {}) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 20000,
      maxBuffer,
    });
  } catch {
    return null;
  }
}

function commitExists(cwd, sha) {
  return Boolean(sha) && git(['cat-file', '-e', `${sha}^{commit}`], cwd) !== null;
}

function cap(lines, max) {
  return lines.length > max ? [...lines.slice(0, max), `… (${lines.length - max} more line(s) cut)`] : lines;
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function walk(dir, predicate, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, predicate, acc);
    else if (predicate(entry.name)) acc.push(full);
  }
  return acc;
}

/* ------------------------------------------------------------------ allure */

function assertionText(details) {
  const direct = stripAnsi(details && details.message).trim();
  if (direct) return direct;
  const expected = details && details.expected;
  const actual = details && details.actual;
  if (expected === undefined && actual === undefined) return '';
  const show = (v) => (typeof v === 'string' ? v : (JSON.stringify(v) ?? ''));
  const want = expected === undefined ? 'expected a value' : `expected "${show(expected)}"`;
  return actual === undefined ? want : `${want} but got "${show(actual)}"`;
}

/** Flattens the step tree; the failing step is the deepest one whose status is failed/broken. */
function flattenSteps(node, depth = 0, acc = []) {
  for (const step of (node && node.steps) || []) {
    // A step without a status is an attachment marker ("Last Seen Screenshot"), not something the test did.
    if (!step.status) continue;
    // Step names carry the typed values: I fill field "#password", "…".
    acc.push({ depth, name: redactText(stripAnsi(step.name)), status: step.status });
    flattenSteps(step, depth + 1, acc);
  }
  return acc;
}

function collectAttachments(node, acc = []) {
  if (!node || typeof node !== 'object') return acc;
  for (const a of node.attachments || []) {
    if (a && a.source) acc.push({ name: String(a.name || a.source), source: String(a.source), type: a.type || null });
  }
  for (const step of node.steps || []) collectAttachments(step, acc);
  return acc;
}

/** Every result per TC, oldest first (retries, and one run per browser / viewport under run-multiple). */
function loadResults(root, sinceMs) {
  const dir = path.join(root, ALLURE_DIR);
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('-result.json'));
  if (!files.length) return null;
  const byTc = new Map();
  const unmapped = [];
  const unreadable = [];
  let stale = 0;
  for (const f of files) {
    const data = readJsonSafe(path.join(dir, f));
    if (!data || typeof data !== 'object' || !data.status) {
      // A result that cannot be read may be a failing TC: say so instead of reporting fewer failures.
      unreadable.push(f);
      continue;
    }
    if (sinceMs && typeof data.stop === 'number' && data.stop < sinceMs) {
      stale++;
      continue;
    }
    const id = extractTcId(data.name || data.fullName, data.labels);
    if (!id) {
      // A failing result nobody can map to a TC must not vanish: the report would claim fewer failures.
      if (FAIL.has(String(data.status).toLowerCase())) unmapped.push(stripAnsi(data.name || data.fullName || f));
      continue;
    }
    const key = tcKey(id);
    if (!byTc.has(key)) byTc.set(key, []);
    byTc.get(key).push(data);
  }
  for (const list of byTc.values()) list.sort((a, b) => (a.stop || 0) - (b.stop || 0));
  return { byTc, stale, unmapped, unreadable };
}

/**
 * The results of one TC split into its runs. A retry stays in the same process, so it keeps the Allure `thread` label
 * (checked with `run` and `run-workers`); each run-multiple configuration (browser, viewport) is its own process with
 * its own label. Within a run the last result is the outcome; across runs, none may hide another.
 */
function splitRuns(list) {
  const runs = new Map();
  for (const r of list) {
    const t = labelValues(r.labels, 'thread')[0] || '(no thread label)';
    if (!runs.has(t)) runs.set(t, []);
    runs.get(t).push(r);
  }
  return [...runs.values()];
}

const isFailed = (r) => FAIL.has(String(r.status).toLowerCase());
const isPassed = (r) => String(r.status).toLowerCase() === 'passed';

/* ---------------------------------------------------------------- scenarios */

/** Files are read once per run, not once per failing TC. */
function makeIndex(root) {
  let scenarios = null;
  let tests = null;
  return {
    scenarios() {
      if (!scenarios) {
        scenarios = walk(path.join(root, 'docs', 'scenarios'), (n) => n.endsWith('.md'))
          .sort()
          .map((file) => ({ file, lines: fs.readFileSync(file, 'utf8').split(/\r?\n/) }));
      }
      return scenarios;
    },
    tests() {
      if (!tests) {
        tests = walk(path.join(root, 'tests', 'e2e', 'features'), (n) => n.endsWith('_test.ts')).map((file) => ({
          file,
          text: fs.readFileSync(file, 'utf8'),
        }));
      }
      return tests;
    },
  };
}

function headingFor(tcId) {
  return new RegExp(`^#{2,4}\\s*Test Case:\\s*${escapeRe(tcId)}(?![\\w-])`, 'i');
}

/** 0-based [start, end) of the TC block in a scenario file, and where the first block starts (header above it). */
function locateScenarioBlock(lines, tcId) {
  const start = lines.findIndex((l) => headingFor(tcId).test(l));
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    // A level 1-2 heading ("## ⚠️ Implementation Mismatches" at the end of the file) closes the last block too.
    if (/^#{1,2}\s/.test(lines[i]) || /^#{2,4}\s*(Test Case:|Feature:)/.test(lines[i])) {
      end = i;
      break;
    }
  }
  const first = lines.findIndex((l) => /^#{2,4}\s*Test Case:/.test(l));
  return { start, end, firstStart: first < 0 ? start : first };
}

/** Bullet lines about `tcId` in the `## ⚠️ Implementation Mismatches` section (convention: one section, end of file). */
function mismatchesFor(lines, tcId) {
  const start = lines.findIndex((l) => /^##\s*(?:⚠️\s*)?Implementation Mismatches/i.test(l));
  if (start < 0) return [];
  const needle = new RegExp(`${escapeRe(tcId)}(?![\\w-])`, 'i');
  const out = [];
  for (let i = start + 1; i < lines.length && !/^#{1,2}\s/.test(lines[i]); i++) {
    if (needle.test(lines[i])) out.push(lines[i].trim());
  }
  return out;
}

function findScenarioBlock(root, tcId, index) {
  for (const { file, lines } of index.scenarios()) {
    const range = locateScenarioBlock(lines, tcId);
    if (!range) continue;
    const feature = lines.map((l) => /^##\s*Feature:\s*(.+?)\s*$/.exec(l)).find(Boolean);
    const page = lines.map((l) => /^##\s*Page:\s*(.+?)\s*$/.exec(l)).find(Boolean);
    const source = lines.map((l) => /<!--\s*Source:\s*Redmine\s+([^,\s>]+)/i.exec(l)).find(Boolean);
    return {
      file: toPosix(path.relative(root, file)),
      slug: path.basename(file, '.md'),
      sourceKey: source ? source[1] : null,
      feature: feature ? feature[1] : null,
      page: page ? page[1] : null,
      excerpt: cap(lines.slice(range.start, range.end), MAX_SCENARIO_LINES).join('\n').trim(),
      // Requirement-vs-source conflicts QC has not settled: the Expected Result of this TC is in doubt.
      mismatches: cap(mismatchesFor(lines, tcId), 10),
    };
  }
  return null;
}

/* -------------------------------------------------------------- requirement */

/**
 * The requirement of a TC as it is saved in the repo (skill redmine-requirement-reader):
 * docs/requirements/<ISSUE-KEY>/requirement.md (+ spec-delta.md). Redmine itself is never queried.
 * The key is the TC id without `TC-` and the trailing `-NNN`, or the key of the scenario's `<!-- Source: Redmine … -->`.
 * A TC from a CSV has no such folder: the answer is then null (nothing authoritative to read or diff).
 */
function findRequirement(root, tcId, scenario) {
  const base = path.join(root, REQUIREMENTS_DIR);
  if (!fs.existsSync(base)) return null;
  const dirs = fs
    .readdirSync(base, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);
  const fromId = /^TC-(.+)-\d{3}$/i.exec(tcId);
  const wanted = [fromId && fromId[1], scenario && scenario.sourceKey].filter(Boolean);
  for (const key of wanted) {
    const dir = dirs.find((d) => d.toLowerCase() === key.toLowerCase());
    if (!dir) continue;
    const files = REQUIREMENT_FILES.map((f) => `${REQUIREMENTS_DIR}/${dir}/${f}`).filter((rel) =>
      fs.existsSync(path.join(root, rel))
    );
    if (files.length) return { key: dir, files };
  }
  return null;
}

/**
 * Markdown text with the formatting noise removed, so that re-wrapping a file does not read as a change:
 * line endings, trailing spaces, runs of spaces/tabs, `*` / `+` bullets, runs of blank lines.
 */
function normalizeRequirement(text) {
  return String(text)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) =>
      l
        .replace(/^(\s*)[*+](\s+)/, '$1-$2')
        .replace(/[ \t]+/g, ' ')
        .trim()
    )
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** `## Heading` → normalized body. Text before the first `##` (the title line) is `(top)`. */
function splitSections(text) {
  const out = [];
  let cur = { name: '(top)', lines: [] };
  for (const line of normalizeRequirement(text).split('\n')) {
    const m = /^##\s+(.+)$/.exec(line);
    if (m) {
      out.push(cur);
      cur = { name: m[1].trim(), lines: [] };
    } else cur.lines.push(line);
  }
  out.push(cur);
  return out
    .map((x) => ({ name: x.name, body: x.lines.join('\n').trim() }))
    .filter((x) => x.name !== '(top)' || x.body);
}

/**
 * Which sections of requirement.md changed, and which of those can change the Expected Result.
 * Attachments (a list of file names) and the title line cannot. Description cannot either — unless the issue has no
 * AC field of its own ("No explicit AC field — derived from Description"): then the Description IS the AC.
 * An unknown section, or a file with no `##` headings, is treated as blocking: never hide a change by guessing.
 * Returns null when the file cannot be split (the caller then treats any change as blocking).
 */
function sectionChanges(beforeText, nowText) {
  const before = splitSections(beforeText);
  const now = splitSections(nowText);
  if (!before.some((x) => x.name !== '(top)') && !now.some((x) => x.name !== '(top)')) return null;
  const find = (list, name) => list.find((x) => x.name.toLowerCase() === name.toLowerCase());
  const derived = [before, now].some((list) =>
    /no explicit AC field/i.test((find(list, 'Acceptance Criteria') || {}).body || '')
  );
  const names = [...new Set([...before, ...now].map((x) => x.name))];
  return names.map((name) => {
    const a = find(before, name);
    const b = find(now, name);
    const changed = (a ? a.body : null) !== (b ? b.body : null);
    const lower = name.toLowerCase();
    const harmless = lower === '(top)' || lower === 'attachments' || (lower === 'description' && !derived);
    return { name, changed, blocking: changed && !harmless };
  });
}

/** Added / removed lines of a unified diff. */
function changedLines(diff) {
  return String(diff || '')
    .split('\n')
    .filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l))
    .map((l) => l.slice(1).trim())
    .filter(Boolean);
}

/** Words that tie a changed line to this TC: 4+ letters, or any number. Only a hint — never lowers a signal. */
function hintTokens(text) {
  const out = new Set();
  for (const w of String(text)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)) {
    if (/^\p{N}+$/u.test(w) || w.length >= 4) out.add(w);
  }
  for (const w of STOP_TOKENS) out.delete(w);
  return out;
}

/**
 * The requirement was changed and a scenario sync was done on top of it: Apply Scenario Sync left `## Sync applied`
 * in the gap report, and both the report and the scenario were committed AFTER the last commit that touched the
 * requirement (up to HEAD). Decided from commit order only (file times do not survive a checkout). Anything uncommitted, or any
 * further requirement edit after the sync, means "not reconciled".
 */
function reconciliation(root, from, req, scenarioFile, files) {
  if (!scenarioFile || files.some((f) => f.uncommitted)) return null;
  // HEAD, not the commit of the run: the requirement is compared as it is NOW (working tree), so a requirement edit
  // committed after the run must also come before the sync for the sync to count.
  const to = (git(['rev-parse', 'HEAD'], root) || '').trim();
  if (!to) return null;
  const reqFiles = REQUIREMENT_FILES.map((n) => `${REQUIREMENTS_DIR}/${req.key}/${n}`);
  const last = (range, paths) => (git(['log', '-1', '--format=%H', range, '--', ...paths], root) || '').trim();
  const creq = last(`${from}..${to}`, reqFiles);
  if (!creq) return null;
  const gapRel = `${REQUIREMENTS_DIR}/${req.key}/scenario-gap-report.md`;
  const gapAbs = path.join(root, gapRel);
  if (!fs.existsSync(gapAbs) || (git(['status', '--porcelain', '--', gapRel], root) || '') !== '') return null;
  if (!/^##\s*Sync applied\b/im.test(fs.readFileSync(gapAbs, 'utf8'))) return null;
  const cgap = last(to, [gapRel]);
  if (!cgap || cgap === creq || git(['merge-base', '--is-ancestor', creq, cgap], root) === null) return null;
  const csc = last(`${creq}..${to}`, [scenarioFile]);
  if (!csc) return null;
  return { requirementCommit: creq, gapReport: gapRel, gapReportCommit: cgap, scenarioCommit: csc };
}

/**
 * Requirement at the last PASS (test commit `from`) against the file now — the working tree, so a requirement QC
 * just refreshed counts before it is committed. It compares the copies saved in the repo, not Redmine: a change
 * nobody pulled into docs/requirements/ is invisible here.
 *
 * `changed`  — any change of content (formatting aside).
 * `blocking` — a change that can alter the Expected Result (AC, History Notes, spec-delta, an unknown section).
 *              Only a blocking change that nobody reconciled raises the signal `requirement-changed`.
 */
function diffRequirement(root, from, req, { scenarioFile, scenarioExcerpt }) {
  if (!from || !commitExists(root, from)) {
    return { status: 'unavailable', key: req.key, changed: null, blocking: null, reconciled: null, files: [] };
  }
  const files = [];
  const tokens = hintTokens(scenarioExcerpt || '');
  for (const name of REQUIREMENT_FILES) {
    const rel = `${REQUIREMENTS_DIR}/${req.key}/${name}`;
    const abs = path.join(root, rel);
    const nowRaw = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
    const before = git(['show', `${from}:${rel}`], root);
    if (nowRaw === null && before === null) continue;
    let state = 'unchanged';
    if (before === null) state = 'added';
    else if (nowRaw === null) state = 'deleted';
    else if (normalizeRequirement(nowRaw) !== normalizeRequirement(before)) state = 'changed';
    const entry = {
      file: rel,
      state,
      // The bytes differ but only in formatting (spacing, bullets, blank lines): not a change of the requirement.
      formattingOnly: state === 'unchanged' && nowRaw !== before,
      sections: null,
      blocking: false,
      diff: null,
      maskedCount: 0,
      relatedLines: [],
      unrelatedLineCount: 0,
      uncommitted: false,
    };
    if (state === 'changed' && name === 'requirement.md') entry.sections = sectionChanges(before, nowRaw);
    // Without sections (spec-delta.md, an unsplittable file, a deleted or added file) any change can alter the Expected.
    entry.blocking =
      state === 'deleted' ||
      (state === 'added' && name === 'spec-delta.md') ||
      (state === 'changed' && (!entry.sections || entry.sections.some((x) => x.blocking)));
    if (state === 'changed' || state === 'deleted') {
      const out = git(['diff', '--no-color', '-U3', from, '--', rel], root);
      if (out && out.trim()) {
        const r = redactCounted(cap(out.split('\n'), MAX_DIFF_LINES).join('\n'));
        entry.diff = r.text;
        entry.maskedCount = r.count;
        // Hint for the reader: changed lines that share a word or number with this TC's scenario. Not a verdict.
        const lines = changedLines(r.text);
        const related = lines.filter((l) => [...hintTokens(l)].some((w) => tokens.has(w)));
        entry.relatedLines = cap(related, 10);
        entry.unrelatedLineCount = lines.length - related.length;
      }
    }
    entry.uncommitted = (git(['status', '--porcelain', '--', rel], root) || '') !== '';
    files.push(entry);
  }
  const changed = files.some(
    (f) => f.state === 'changed' || f.state === 'deleted' || (f.state === 'added' && f.file.endsWith('/spec-delta.md'))
  );
  const blocking = files.some((f) => f.blocking);
  // requirement.md that did not exist at the last PASS gives no baseline; it is neither a change nor proof of none.
  const noBaseline = !changed && files.some((f) => f.state === 'added');
  const reconciled = blocking ? reconciliation(root, from, req, scenarioFile, files) : null;
  return {
    status: noBaseline ? 'no-baseline' : 'ok',
    key: req.key,
    changed: noBaseline ? null : changed,
    blocking: noBaseline ? null : blocking,
    reconciled,
    files,
  };
}

function findTestFile(root, tcId, fullName, index) {
  const fromName = String(fullName || '').match(/([\w./-]+_test\.ts)/);
  if (fromName && fs.existsSync(path.join(root, fromName[1]))) return fromName[1];
  const needle = new RegExp(`${escapeRe(tcId)}(?![\\w-])`, 'i');
  for (const { file, text } of index.tests()) {
    if (needle.test(text)) return toPosix(path.relative(root, file));
  }
  return fromName ? fromName[1] : null;
}

/* ------------------------------------------------------------------ history */

function loadHistory(root, warnings = []) {
  const dir = path.join(root, HISTORY_DIR);
  if (!fs.existsSync(dir)) return [];
  const periods = [];
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const p = readJsonSafe(path.join(dir, f));
    // createdAt orders the periods: without it "the latest PASS" would be a guess.
    if (!p || !p.id || typeof p.createdAt !== 'string' || !Array.isArray(p.tcs)) {
      warnings.push(
        `${toPosix(path.join(HISTORY_DIR, f))}: unreadable or malformed (needs id, createdAt, tcs); left out.`
      );
      continue;
    }
    periods.push(p);
  }
  return periods.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || String(a.id).localeCompare(String(b.id)));
}

function statusIn(period, id) {
  const tc = period.tcs.find((t) => tcKey(t.id) === tcKey(id));
  return tc ? tc.status : null;
}

/** Periods recorded from the run being analysed are not "earlier": skip them. */
function earlierPeriods(periods, runMeta) {
  const started = runMeta && runMeta.startedAt;
  return periods.filter((p) => !(started && p.run && p.run.startedAt === started));
}

/* --------------------------------------------------------------------- diff */

function appPathFilters(root) {
  try {
    const YAML = require('yaml');
    const cfg = YAML.parse(fs.readFileSync(path.join(root, 'project.config.yaml'), 'utf8'));
    const out = {};
    for (const [key, repo] of Object.entries((cfg && cfg.appsUnderTest && cfg.appsUnderTest.repos) || {})) {
      out[key] = Array.isArray(repo && repo.pathFilters) ? repo.pathFilters : [];
    }
    return out;
  } catch {
    return {};
  }
}

function changedFiles(cwd, from, to) {
  // -z: no quoting, so names with Japanese characters or spaces come back as they are on disk.
  const out = git(['diff', '--name-only', '-z', `${from}..${to}`], cwd);
  return out === null ? null : out.split('\0').filter(Boolean);
}

function fileDiff(cwd, from, to, file) {
  const out = git(['diff', '--no-color', '-U3', `${from}..${to}`, '--', file], cwd);
  if (!out || !out.trim()) return null;
  return redactCounted(cap(out.split('\n'), MAX_DIFF_LINES).join('\n'));
}

/** Words that tie a file to this TC's screen: scenario slug, `## Page:` route, test folder. */
function relevanceTokens({ scenario, testFile }) {
  const sources = [
    scenario && scenario.slug,
    scenario && scenario.page,
    testFile && path.basename(path.dirname(testFile)),
  ];
  const tokens = new Set();
  for (const src of sources.filter(Boolean)) {
    for (const part of String(src)
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)) {
      if (part.length >= 3 && !STOP_TOKENS.has(part)) tokens.add(part);
    }
  }
  return [...tokens];
}

function matchesTokens(file, tokens) {
  const lower = file.toLowerCase();
  return tokens.some((t) => lower.includes(t) || (t.length >= 4 && t.endsWith('s') && lower.includes(t.slice(0, -1))));
}

/** New-side line ranges (1-based, inclusive) touched by a `git diff -U0`. */
function parseHunks(diff) {
  const hunks = [];
  for (const m of String(diff).matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1]);
    const count = m[2] === undefined ? 1 : Number(m[2]);
    hunks.push({ start, end: start + Math.max(count, 1) - 1 });
  }
  return hunks;
}

/** Test code: the TC's own Scenario(...) block runs up to the next Scenario(. Everything above the first is shared. */
function locateTestBlock(lines, tcId) {
  const starts = [];
  lines.forEach((l, i) => {
    if (/^\s*Scenario(\.only|\.skip)?\s*\(/.test(l)) starts.push(i);
  });
  const needle = new RegExp(`${escapeRe(tcId)}(?![\\w-])`, 'i');
  const k = starts.findIndex((i) => needle.test(lines[i]) || needle.test(lines[i + 1] || ''));
  if (k < 0) return null;
  return { start: starts[k], end: k + 1 < starts.length ? starts[k + 1] : lines.length, firstStart: starts[0] };
}

/** Did the diff of `file` touch this TC's block, the shared part above the blocks, or only other TCs? */
function blockChange(cwd, from, to, file, tcId, locate) {
  if (!file) return { known: false };
  const atTo = git(['show', `${to}:${file}`], cwd);
  if (atTo === null) return { known: false };
  const atFrom = git(['show', `${from}:${file}`], cwd);
  const lines = atTo.split(/\r?\n/);
  const range = locate(lines, tcId);
  if (!range) return { known: false };
  if (atFrom === null)
    return { known: true, tcBlockChanged: true, sharedChanged: false, otherOnly: false, added: true };
  const hunks = parseHunks(git(['diff', '--no-color', '-U0', `${from}..${to}`, '--', file], cwd) || '');
  // range is 0-based [start, end): as 1-based inclusive lines it is [start + 1, end].
  const tc = hunks.some((h) => h.start <= range.end && h.end >= range.start + 1);
  const shared = hunks.some((h) => h.end <= range.firstStart);
  return { known: true, tcBlockChanged: tc, sharedChanged: shared, otherOnly: hunks.length > 0 && !tc && !shared };
}

function diffTestRepo(root, from, to, { testFile, scenarioFile, tcId, tokens }) {
  const files = changedFiles(root, from, to);
  if (files === null) return { status: 'git-error', files: [] };
  const pageObjects = files.filter((f) => f.startsWith('tests/e2e/pages/'));
  const relatedPages = pageObjects.filter((f) => path.basename(f) === 'base.page.ts' || matchesTokens(f, tokens));
  const affects = (f) =>
    f === testFile ||
    f === scenarioFile ||
    relatedPages.includes(f) ||
    f.startsWith('tests/data/') ||
    f.startsWith('config/') ||
    f === 'codecept.conf.ts' ||
    f === 'project.config.yaml';
  const relevant = files.filter(affects);
  const diffs = {};
  // > 0: a secret-looking part of that diff was replaced by [REDACTED]; the quoted line may differ from the file.
  const diffMaskedCounts = {};
  for (const f of [testFile, scenarioFile].filter(Boolean)) {
    if (!files.includes(f)) continue;
    const d = fileDiff(root, from, to, f);
    diffs[f] = d && d.text;
    diffMaskedCounts[f] = d ? d.count : 0;
  }
  const code = files.includes(testFile) ? blockChange(root, from, to, testFile, tcId, locateTestBlock) : null;
  const scen = files.includes(scenarioFile)
    ? blockChange(root, from, to, scenarioFile, tcId, locateScenarioBlock)
    : null;
  return {
    status: 'ok',
    from,
    to,
    changedTotal: files.length,
    relevantFiles: cap(relevant, MAX_FILES_LISTED),
    // File level: any edit to the test file. Block level: edits inside THIS TC's Scenario(...) / scenario heading.
    testFileChanged: Boolean(testFile && files.includes(testFile)),
    tcBlockChanged: code ? (code.known ? code.tcBlockChanged : null) : false,
    sharedCodeChanged: code ? (code.known ? code.sharedChanged : null) : false,
    scenarioFileChanged: Boolean(scenarioFile && files.includes(scenarioFile)),
    scenarioChanged: scen ? (scen.known ? scen.tcBlockChanged || scen.sharedChanged : true) : false,
    pageObjectsChanged: relatedPages.length > 0,
    otherPageObjectsChanged: pageObjects.length - relatedPages.length,
    diffs,
    diffMaskedCounts,
  };
}

function diffApps(root, current, previous, filtersByRepo, tokens) {
  const results = [];
  for (const app of current) {
    const dir = path.join(root, APPS_DIR, app.repo);
    const entry = { repo: app.repo, currentSha: app.sha, previousSha: null, status: 'ok' };
    const prev = (previous || []).find((a) => a.repo === app.repo);
    entry.previousSha = prev ? prev.sha : null;
    if (!fs.existsSync(dir)) entry.status = 'source-missing';
    else if (!prev) entry.status = 'no-previous-sha';
    else if (prev.sha === app.sha) {
      entry.status = 'unchanged';
      entry.changedTotal = 0;
    } else if (!commitExists(dir, prev.sha) || !commitExists(dir, app.sha)) entry.status = 'sha-unresolvable';
    else {
      const files = changedFiles(dir, prev.sha, app.sha);
      if (files === null) entry.status = 'git-error';
      else {
        const filters = filtersByRepo[app.repo] || [];
        const relevant = filters.length ? files.filter((f) => filters.some((p) => f.startsWith(p))) : files;
        // No keyword for this screen: every changed file counts as related (never hide a change by guessing).
        const related = tokens.length ? relevant.filter((f) => matchesTokens(f, tokens)) : relevant;
        entry.changedTotal = files.length;
        entry.relevantFiles = cap(relevant, MAX_FILES_LISTED);
        entry.relevantCount = relevant.length;
        entry.relatedFiles = cap(related, MAX_FILES_LISTED);
        entry.relatedCount = related.length;
        entry.diffNote = filters.length
          ? `filtered by pathFilters: ${filters.join(', ')}`
          : 'no pathFilters: all files';
      }
    }
    results.push(entry);
  }
  return results;
}

/**
 * The test file, the scenario and the app source are read from the working tree, but the run used the commits in
 * run-meta.json. When QC fixed the test, edited the scenario or pulled the app after the run, what the reader opens is
 * not what failed. Lists what differs from the run's commits (null: the run's test commit is unknown).
 */
function changedSinceRun(root, run, files, apps) {
  const testSha = run.commits && run.commits.test && run.commits.test.sha;
  if (!testSha || !commitExists(root, testSha)) return null;
  const wanted = files.filter(Boolean);
  const out = wanted.length ? git(['diff', '--name-only', '-z', testSha, '--', ...wanted], root) : '';
  const started = run.startedAt ? Date.parse(run.startedAt) : NaN;
  // A run on uncommitted code already differed from its commit: only a file written after the run started changed since.
  const after = (f) => {
    if (!run.commits.test.dirty) return true;
    if (Number.isNaN(started) || !fs.existsSync(path.join(root, f))) return true;
    return fs.statSync(path.join(root, f)).mtimeMs >= started - 2000;
  };
  const differs = out === null ? [] : out.split('\0').filter(Boolean);
  const changed = { testCommit: testSha, files: differs.filter(after), apps: [] };
  for (const a of apps) {
    const dir = path.join(root, APPS_DIR, a.repo);
    if (!fs.existsSync(dir)) continue;
    const head = (git(['rev-parse', 'HEAD'], dir) || '').trim() || null;
    const dirty = (git(['status', '--porcelain'], dir) || '') !== '';
    if (head !== a.sha || dirty) changed.apps.push({ repo: a.repo, runSha: a.sha, headSha: head, dirty });
  }
  return changed;
}

/* ------------------------------------------------------------------ evidence */

function safePart(value) {
  return path.basename(String(value)).replace(/[^\w.-]+/g, '_') || '_';
}

/** True when `target` is inside `dir` (an attachment `source` must never point outside allure-results/). */
function isInside(dir, target) {
  const rel = path.relative(dir, target);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * Screenshots, videos, traces of this TC that Playwright wrote under output/ (Allure only lists some of them).
 * Only `npm test` clears output/ first (pretest): after test:tag / test:smoke / test:responsive the files of earlier
 * runs are still there, and traces / videos carry a uuid so they are never overwritten. A file last written before
 * this run started belongs to an earlier run: it is left out and counted, never shown as evidence of this failure.
 */
function findArtifacts(root, tcId, sinceMs, outputFiles = listOutputFiles(root)) {
  const result = { found: [], stale: 0 };
  const needle = new RegExp(`${escapeRe(tcId)}(?![A-Za-z0-9]|-[A-Za-z0-9])`, 'i');
  const found = result.found;
  for (const { file, kind, dirName, isDir } of outputFiles) {
    const base = path.basename(file);
    if (!needle.test(base)) continue;
    // 2 s of slack: file times are rounded on some file systems.
    if (sinceMs && fs.statSync(file).mtimeMs < sinceMs - 2000) {
      result.stale++;
      continue;
    }
    found.push({
      name: base,
      source: file,
      type: null,
      absolute: true,
      kind,
      // run-multiple writes each configuration to output/<profile>_<browser|outputName>_<n>/.
      configuration: isDir && RUN_MULTIPLE_DIR.test(dirName) ? dirName : null,
      // Playwright marks the file name: <title>.failed.png / .passed.webm.
      outcome: /\.failed\./i.test(base) ? 'failed' : /\.passed\./i.test(base) ? 'passed' : null,
    });
  }
  return result;
}

/** Every screenshot / video / trace under output/ (minus OUTPUT_SKIP), listed once for all failing TCs. */
function listOutputFiles(root) {
  const out = path.join(root, 'output');
  const list = [];
  if (!fs.existsSync(out)) return list;
  for (const entry of fs.readdirSync(out, { withFileTypes: true })) {
    if (OUTPUT_SKIP.has(entry.name)) continue;
    const full = path.join(out, entry.name);
    const isDir = entry.isDirectory();
    for (const file of isDir ? walk(full, () => true) : [full]) {
      const kind = ARTIFACT_KIND[path.extname(file).toLowerCase()];
      if (kind) list.push({ file, kind, dirName: entry.name, isDir });
    }
  }
  return list;
}

function copyEvidence(root, outRoot, tcId, attachments) {
  const copied = [];
  const dest = path.join(outRoot, 'evidence', tcId);
  const allureDir = path.resolve(root, ALLURE_DIR);
  const seen = new Set();
  for (const a of attachments) {
    // Two configurations write files with the same name: tell them apart by their path, not their base name.
    const key = a.absolute ? path.relative(root, a.source) : a.source;
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      const src = a.absolute ? a.source : path.resolve(allureDir, a.source);
      if (!a.absolute && !isInside(allureDir, src)) {
        copied.push({ name: a.name, file: null, note: 'skipped: attachment path points outside allure-results/' });
        continue;
      }
      if (!fs.existsSync(src) || !fs.statSync(src).isFile()) {
        copied.push({ name: a.name, file: null, note: 'attachment file missing' });
        continue;
      }
      // A symlink inside the folder can still point anywhere: compare the real paths, not the spelled ones.
      const baseDir = a.absolute ? path.resolve(root, 'output') : allureDir;
      if (!isInside(fs.realpathSync(baseDir), fs.realpathSync(src))) {
        copied.push({
          name: a.name,
          file: null,
          note: `skipped: path resolves outside ${a.absolute ? 'output/' : `${ALLURE_DIR}/`} (symbolic link)`,
        });
        continue;
      }
      const kind = a.kind || ARTIFACT_KIND[path.extname(src).toLowerCase()] || 'other';
      if (fs.statSync(src).size > MAX_COPY_BYTES) {
        copied.push({
          name: a.name,
          kind,
          file: null,
          original: toPosix(path.relative(root, src)),
          note: 'not copied: larger than 100 MB',
        });
        continue;
      }
      fs.mkdirSync(dest, { recursive: true });
      const prefix = a.configuration ? `${safePart(a.configuration)}__` : '';
      const target = path.join(
        dest,
        a.absolute ? `${prefix}${safePart(a.name)}` : `${safePart(a.name)}__${safePart(a.source)}`
      );
      const isText = TEXT_EXT.has(path.extname(src).toLowerCase()) || /^text\//.test(a.type || '');
      let masked = 0;
      if (isText) {
        const r = redactCounted(fs.readFileSync(src, 'utf8'));
        masked = r.count;
        fs.writeFileSync(target, r.text, 'utf8');
      } else fs.copyFileSync(src, target);
      copied.push({
        name: a.name,
        kind,
        ...(a.absolute ? { configuration: a.configuration || null, outcome: a.outcome || null } : {}),
        file: toPosix(path.relative(root, target)),
        redacted: isText,
        maskedCount: masked,
        ...(isText ? {} : { risk: BINARY_RISK[kind] || 'binary file: not masked' }),
      });
    } catch (error) {
      // One unreadable attachment must not take the whole analysis down.
      copied.push({ name: a.name, file: null, note: `not copied: ${error.code || error.message}` });
    }
  }
  return copied;
}

/* ------------------------------------------------------------------- facts */

/** Only a hint, like fail-test-report's category. It never decides the conclusion. */
function hintCategory(message, trace) {
  const msg = message.toLowerCase();
  const all = `${msg}\n${trace.toLowerCase()}`;
  if (/econnrefused|econnreset|enotfound|eai_again|getaddrinfo|net::err_|socket hang up/.test(all))
    return 'environment';
  if (/website_url|api_url|process\.env|project\.config\.yaml|missing credentials/.test(msg)) return 'environment';
  if (/testdataseed|seedtestdata|seed\.fixtures/.test(all)) return 'test-data';
  if (/\bexpected\b|assertionerror|did not expect/.test(msg)) return 'assertion';
  if (/timeout|waiting for/.test(msg)) return 'timeout';
  // "Element "#x" was not found by text|CSS|XPath" (I.see), "Element "#x" is not visible on page" (I.seeElement).
  if (/locator|selector|element .* (?:not found|is not visible)|strict mode violation/.test(msg)) return 'selector';
  return 'unknown';
}

/**
 * Markers of requirement-scenario-convention.md that say "the Expected Result is in doubt":
 * [Code-inferred] (exists because of the source, not the AC), [AC — needs source confirmation],
 * a "confirm … with QC" note, a ⚠️ line, or an entry in the trailing Implementation Mismatches section.
 * A plain [AC] / [AC+Code-confirmed] case is the requirement itself and is not flagged.
 */
function unconfirmedReasons(scenario) {
  const text = scenario.excerpt;
  const why = [];
  if (/code-inferred/i.test(text)) why.push('code-inferred');
  if (/needs source confirmation/i.test(text)) why.push('needs source confirmation');
  if (/confirm[^\n]{0,60}\bwith QC/i.test(text)) why.push('"confirm with QC" note');
  if (/Implementation Mismatches?|⚠️/i.test(text)) why.push('⚠️ marker in the test case');
  if (scenario.mismatches && scenario.mismatches.length)
    why.push(`listed in Implementation Mismatches: ${scenario.mismatches[0]}`);
  return why;
}

/**
 * Same environment? Each of name / websiteUrl / apiUrl is compared on its own, and only where both runs recorded it:
 * the same name on another URL is another environment, and a name recorded on one side only proves nothing.
 * Returns the reason when they differ or nothing can be compared, null when they match.
 */
function compareEnvironments(pass, now) {
  const fields = ['name', 'websiteUrl', 'apiUrl'];
  const both = fields.filter((k) => pass && now && pass[k] && now[k]);
  if (!both.length) {
    return 'The environment of the last PASS or of this run is unknown (no name / URL recorded on both sides): a different environment or data can explain the failure by itself.';
  }
  const diff = both.filter((k) => pass[k] !== now[k]);
  if (!diff.length) return null;
  const show = diff.map((k) => `${k} "${pass[k]}" → "${now[k]}"`).join(', ');
  return `The last PASS ran on another environment (${show}): a different environment or data can explain the failure by itself.`;
}

function buildSignals(f) {
  const s = [];
  const add = (code, detail) => s.push({ code, detail });
  if (!f.scenario)
    add('no-scenario', 'No scenario block found for this TC: there is no requirement/AC to compare against.');
  else {
    const why = unconfirmedReasons(f.scenario);
    if (why.length) {
      add('scenario-unconfirmed', `The expected result of this scenario is not confirmed by QC (${why.join('; ')}).`);
    }
  }
  if (f.flaky) add('flaky', 'The same TC failed, then passed on a retry within the same run.');
  const cfg = f.configurations;
  if (cfg && cfg.failed < cfg.total) {
    add(
      'fails-in-some-configurations',
      `Fails in ${cfg.failed} of ${cfg.total} runs of this TC (run-multiple: one per browser / viewport)${cfg.failedIn.length ? ` — ${cfg.failedIn.join(', ')}` : ''} and passes in the others: a browser- or viewport-specific failure, not flakiness. Use the evidence of the failing configuration.`
    );
  }
  if (f.hint === 'environment' || f.hint === 'test-data') {
    add('env-or-data', `The failure message looks like an ${f.hint} problem, not a product behaviour.`);
  }
  if (!f.run.metaFound)
    add('run-meta-missing', 'No allure-results/run-meta.json: environment and commits of this run are unknown.');
  if (f.run.commits && f.run.commits.test && f.run.commits.test.dirty) {
    add(
      'dirty-test-commit',
      'The test code had uncommitted changes when this run started: a diff between commits does not show them.'
    );
  }
  if (f.run.commits && f.run.commits.atReportTime)
    add('commit-at-report-time', 'Commit SHA was not recorded when the tests ran.');
  if (f.history.lastPass) {
    const t = f.history.testCodeDiff;
    if (t && t.status !== 'ok') {
      add(
        'test-diff-unavailable',
        `Test-code diff could not be computed (${t.status}): the SHA is missing or the commit is not in this clone.`
      );
    }
    const pass = f.history.lastPass;
    const passTest = pass.commits && pass.commits.test;
    if (pass.commits && (pass.commits.atReportTime || (passTest && passTest.dirty))) {
      add(
        'last-pass-commit-unreliable',
        'The last PASS ran on code that is not exactly its recorded commit (uncommitted changes, or the SHA was taken at report time).'
      );
    }
    const env = compareEnvironments(pass.environment, f.run.environment);
    if (env) add('environment-differs', env);
    for (const a of f.history.appDiff) {
      if (['source-missing', 'sha-unresolvable', 'git-error', 'no-previous-sha'].includes(a.status)) {
        add('app-diff-unavailable', `App ${a.repo}: ${a.status}.`);
      }
    }
    const appRelated = f.history.appDiff.some((a) => a.relatedCount > 0);
    const appUnmatched = !appRelated && f.history.appDiff.some((a) => a.relevantCount > 0);
    // Block level: an edit to ANOTHER TC in the same test file is not a change to this one (null = could not tell).
    const testChanged =
      t &&
      (t.tcBlockChanged === true ||
        t.tcBlockChanged === null ||
        t.sharedCodeChanged === true ||
        t.sharedCodeChanged === null ||
        t.scenarioChanged ||
        t.pageObjectsChanged);
    const rd = f.history.requirementDiff;
    const requirementEdited = Boolean(rd && rd.changed === true);
    const requirementChanged = Boolean(rd && rd.blocking === true && !rd.reconciled);
    const touched = (x) =>
      rd.files.filter((y) => y.state !== 'unchanged' && (x === 'any' || y.blocking)).map((y) => y.file);
    if (requirementChanged) {
      add(
        'requirement-changed',
        `The requirement of ${rd.key} (${touched('blocking').join(', ')}) changed since the last PASS in a part that can alter the Expected Result: the scenario may be outdated.`
      );
    } else if (rd && rd.reconciled) {
      add(
        'requirement-reconciled',
        `The requirement of ${rd.key} changed since the last PASS, and a scenario sync was applied after it (gap report ${rd.reconciled.gapReportCommit.slice(0, 8)}, scenario ${rd.reconciled.scenarioCommit.slice(0, 8)}). Information, not a blocker: check that the scenario of this TC really carries the change.`
      );
    } else if (requirementEdited) {
      add(
        'requirement-minor-change',
        `The requirement of ${rd.key} changed since the last PASS only in parts that cannot alter the Expected Result (${touched('any').join(', ')}: Description / Attachments / title). Information, not a blocker.`
      );
    }
    if (rd && rd.status === 'no-baseline') {
      add(
        'requirement-no-baseline',
        `${rd.key}: the requirement file did not exist at the last PASS, so its change cannot be told (information, not a blocker).`
      );
    }
    const nothingChanged =
      t &&
      !requirementEdited &&
      t.status === 'ok' &&
      !testChanged &&
      !t.relevantFiles.length &&
      f.history.appDiff.length > 0 &&
      f.history.appDiff.every((a) => a.status === 'unchanged');
    if (nothingChanged) {
      add(
        'no-code-change',
        'Test code, scenario, saved requirement and app are the same as at the last PASS: the code did not change, so look at environment, data or flakiness.'
      );
    }
    if (appRelated && testChanged) {
      add(
        'many-changes',
        "Files of this screen in the app AND this TC's test code / scenario both changed since the last PASS: the cause cannot be isolated by the diff alone."
      );
    } else if (appUnmatched && testChanged) {
      // A name match is only a guess (several screens can live in one file): an unmatched app change cannot be
      // ruled out, so a TC whose own code also changed has two candidate causes.
      add(
        'many-changes',
        "App files changed since the last PASS (none matches this screen by name, which proves nothing when several screens share a file) AND this TC's test code / scenario changed: the cause cannot be isolated by the diff alone."
      );
    }
    if (appUnmatched) {
      add(
        'app-changes-unmatched',
        "App files changed since the last PASS but none has a name matching this TC's screen: open the list in appDiff and decide whether any of them can affect this page (not a blocker by itself)."
      );
    }
  }
  const since = f.changedSinceRun;
  if (since && (since.files.length || since.apps.length)) {
    const parts = [
      ...since.files,
      ...since.apps.map(
        (a) =>
          `app ${a.repo} now at ${a.headSha ? a.headSha.slice(0, 8) : 'unknown'}${a.dirty ? ' with uncommitted changes' : ''} (the run used ${a.runSha.slice(0, 8)})`
      ),
    ];
    add(
      'changed-since-run',
      `Changed after this run: ${parts.join('; ')}. What is on disk is not what failed: read these as they were at the run (git show <commit>:<file>; the test commit is ${since.testCommit.slice(0, 8)}).`
    );
  }
  if (!f.appSource.length)
    add('app-source-not-recorded', 'No app commit recorded for this run: cannot tell which app version failed.');
  else if (f.appSource.some((a) => !a.available))
    add('app-source-missing', 'Source of the app is not under .app-under-test/: the app behaviour cannot be read.');
  return s;
}

function buildFacts(root, options = {}) {
  const runMeta = readJsonSafe(path.join(root, ALLURE_DIR, RUN_META_FILE));
  const startedMs = runMeta && runMeta.startedAt ? Date.parse(runMeta.startedAt) : NaN;
  const loaded = loadResults(root, Number.isNaN(startedMs) ? null : startedMs);
  if (!loaded) {
    throw new Error(`No test results in ${ALLURE_DIR}/ (no *-result.json). Run the tests first.`);
  }
  const wanted = options.tcs && options.tcs.length ? new Set(options.tcs.map(tcKey)) : null;
  const historyWarnings = [];
  const periods = earlierPeriods(loadHistory(root, historyWarnings), runMeta);
  const filters = appPathFilters(root);
  const index = makeIndex(root);
  let outputFiles = null; // walked once, on the first failing TC
  const stamp = options.stamp || timestampSlug();
  const outRoot = path.join(root, OUT_DIR, stamp);

  const currentCommits = (runMeta && runMeta.commits) || { test: { sha: null, dirty: false }, apps: [] };
  const run = {
    metaFound: Boolean(runMeta),
    scope: (runMeta && runMeta.scope) || 'unknown',
    environment: (runMeta && runMeta.environment) || null,
    commits: currentCommits,
    startedAt: (runMeta && runMeta.startedAt) || null,
  };
  const testSha = currentCommits.test && currentCommits.test.sha;

  const cases = [];
  const recoveredAfterRetry = [];
  for (const [key, list] of loaded.byTc) {
    const runs = splitRuns(list);
    const finals = runs.map((rs) => rs[rs.length - 1]);
    const failing = finals.filter(isFailed).sort((a, b) => (a.stop || 0) - (b.stop || 0));
    // Only a failure that a retry of the SAME run recovered is "recovered": a pass on another browser / viewport is not.
    if (!failing.length) {
      if (list.some(isFailed)) recoveredAfterRetry.push(key);
      continue;
    }
    if (wanted && !wanted.has(key)) continue;
    const latest = failing[failing.length - 1];
    const id = extractTcId(latest.name || latest.fullName, latest.labels);
    const msgMasked = redactCounted(assertionText(latest.statusDetails));
    const traceMasked = redactCounted(stripAnsi(latest.statusDetails && latest.statusDetails.trace));
    const message =
      msgMasked.text.length > MAX_MESSAGE_CHARS
        ? `${msgMasked.text.slice(0, MAX_MESSAGE_CHARS)}… (${msgMasked.text.length - MAX_MESSAGE_CHARS} more char(s) cut)`
        : msgMasked.text;
    const trace = traceMasked.text;
    const steps = flattenSteps(latest);
    const failedStep = [...steps].reverse().find((s) => FAIL.has(String(s.status).toLowerCase())) || null;
    const scenario = findScenarioBlock(root, id, index);
    const testFile = findTestFile(root, id, latest.fullName, index);
    outputFiles ||= listOutputFiles(root);
    const artifacts = findArtifacts(root, id, Number.isNaN(startedMs) ? null : startedMs, outputFiles);
    const attachments = [...collectAttachments(latest), ...artifacts.found];
    const tokens = relevanceTokens({ scenario, testFile });

    const history = {
      hasHistory: false,
      reason: null,
      previousStatus: null,
      lastPass: null,
      testCodeDiff: null,
      requirementDiff: null,
      appDiff: [],
    };
    const requirement = findRequirement(root, id, scenario);
    const past = periods.filter((p) => statusIn(p, id) !== null);
    if (!periods.length) history.reason = 'test-history/ has no earlier period';
    else if (!past.length) history.reason = 'this TC is in no earlier period';
    else {
      history.previousStatus = statusIn(past[past.length - 1], id);
      const pass = [...past].reverse().find((p) => statusIn(p, id) === 'pass');
      if (!pass) history.reason = 'this TC never passed in an earlier period';
      else {
        history.hasHistory = true;
        history.lastPass = {
          periodId: pass.id,
          label: pass.label || null,
          createdAt: pass.createdAt,
          scope: pass.scope,
          environment: pass.environment,
          commits: pass.commits,
        };
        const from = pass.commits && pass.commits.test && pass.commits.test.sha;
        if (!from || !testSha) history.testCodeDiff = { status: 'sha-missing' };
        else if (!commitExists(root, from) || !commitExists(root, testSha))
          history.testCodeDiff = { status: 'git-error' };
        else {
          history.testCodeDiff = diffTestRepo(root, from, testSha, {
            testFile,
            scenarioFile: scenario && scenario.file,
            tcId: id,
            tokens,
          });
        }
        if (requirement) {
          history.requirementDiff = diffRequirement(root, from, requirement, {
            scenarioFile: scenario && scenario.file,
            scenarioExcerpt: scenario && scenario.excerpt,
          });
        }
        history.appDiff = diffApps(root, currentCommits.apps || [], pass.commits && pass.commits.apps, filters, tokens);
      }
    }

    const appSource = (currentCommits.apps || []).map((a) => ({
      repo: a.repo,
      sha: a.sha,
      available: fs.existsSync(path.join(root, APPS_DIR, a.repo)),
      path: toPosix(path.join(APPS_DIR, a.repo)),
    }));

    const fact = {
      id,
      name: stripAnsi(latest.name),
      status: latest.status,
      feature: labelValues(latest.labels, 'feature')[0] || (scenario && scenario.feature) || null,
      testFile,
      scenario,
      // Where the requirement is saved in the repo (null: a CSV TC, or nobody pulled it): read it next to the scenario.
      requirement,
      assertion: {
        message,
        traceExcerpt: cap(trace.split('\n'), MAX_TRACE_LINES).join('\n'),
        // > 0: a secret-looking part was masked; the quoted text may differ from what the app showed.
        maskedCount: msgMasked.count + traceMasked.count,
      },
      hint: hintCategory(message, trace),
      failedStep: failedStep && { name: failedStep.name, status: failedStep.status },
      steps: cap(
        steps.map((s) => `${'  '.repeat(s.depth)}${s.name} [${s.status}]`),
        MAX_STEPS
      ),
      // Failed, then passed on a retry within the same run (same process): a pass on another configuration is not flaky.
      flaky: runs.some((rs) => rs.some(isFailed) && rs.some(isPassed)),
      resultsOfThisTc: list.length,
      configurations: null,
      evidence: copyEvidence(root, outRoot, id, attachments),
      // Files of this TC under output/ written before this run started (an earlier run): not copied, not evidence.
      staleArtifactsSkipped: artifacts.stale,
      appSource,
      // Test file / scenario / app source edited after the run: the reader must open the run's version, not the disk.
      changedSinceRun: changedSinceRun(root, run, [testFile, scenario && scenario.file], currentCommits.apps || []),
      history,
      run,
    };
    if (runs.length > 1) {
      // run-multiple: one run per browser / viewport. Which one failed is only known from the artifact folders.
      const failedIn = [
        ...new Set(fact.evidence.filter((e) => e.outcome === 'failed' && e.configuration).map((e) => e.configuration)),
      ];
      fact.configurations = {
        total: runs.length,
        failed: failing.length,
        passed: finals.filter(isPassed).length,
        failedIn,
        // The assertion above is the last failing run's; the other failing runs may have failed differently.
        otherFailures: failing.slice(0, -1).map((r) => ({
          status: r.status,
          message: cap(redactText(assertionText(r.statusDetails)).split('\n'), 3).join('\n'),
        })),
      };
    }
    fact.signals = buildSignals(fact);
    cases.push(fact);
  }
  cases.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return {
    schema: 'failure-analysis-facts/1',
    createdAt: new Date().toISOString(),
    stamp,
    run,
    staleResultsSkipped: loaded.stale,
    unmappedFailures: loaded.unmapped,
    unreadableResults: loaded.unreadable,
    recoveredAfterRetry,
    historyWarnings,
    historyPeriods: periods.length,
    cases,
  };
}

/* --------------------------------------------------------------------- main */

function timestampSlug(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

function prune(root) {
  const dir = path.join(root, OUT_DIR);
  if (!fs.existsSync(dir)) return;
  const snaps = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  for (const name of snaps.slice(0, Math.max(0, snaps.length - KEEP_SNAPSHOTS))) {
    fs.rmSync(path.join(dir, name), { recursive: true, force: true });
  }
}

function parseArgs(argv) {
  const opts = { tcs: [], help: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--tc' || a === '--tag') {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value (a TC id such as TC-ORD-001 or @TC-ORD-001).`);
      const m = String(argv[++i]).replace(/^@/, '').match(TC_ID_RE);
      if (!m) throw new Error(`${a} expects a TC id (TC-… or @TC-…).`);
      opts.tcs.push(m[0].toUpperCase());
    } else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: node scripts/analyze-failures.js [--tc <TC-ID> | --tag @TC-ID]...

Collects the facts needed to analyse the failing TCs of the latest run (allure-results/), without
drawing a conclusion. Default: every failing TC. Repeat --tc to limit the scope.
Writes: ${toPosix(OUT_DIR)}/<timestamp>/facts.json, evidence/<TC>/…, and ${toPosix(OUT_DIR)}/latest.facts.json
Next: skill failure-analysis writes the conclusion. Nothing is edited.`);
}

function main(argv = process.argv, root = process.cwd()) {
  const opts = parseArgs(argv);
  if (opts.help) return printHelp();
  const facts = buildFacts(root, { tcs: opts.tcs });
  if (opts.tcs.length) {
    const found = new Set(facts.cases.map((c) => tcKey(c.id)));
    for (const id of opts.tcs) {
      if (!found.has(tcKey(id)))
        console.warn(`⚠️  ${id}: not a failing TC in ${ALLURE_DIR}/ (passed, skipped or not run).`);
    }
  }
  const dir = path.join(root, OUT_DIR, facts.stamp);
  fs.mkdirSync(dir, { recursive: true });
  const json = `${JSON.stringify(facts, null, 2)}\n`;
  fs.writeFileSync(path.join(dir, 'facts.json'), json, 'utf8');
  // A filter that matched nothing (typo, TC that passed) must not replace the facts of the whole run.
  const keepLatest = Boolean(opts.tcs.length) && !facts.cases.length;
  if (!keepLatest) fs.writeFileSync(path.join(root, OUT_DIR, 'latest.facts.json'), json, 'utf8');
  prune(root);

  console.log(
    `Failure analysis facts: ${facts.cases.length} failing TC(s) → ${toPosix(path.join(OUT_DIR, facts.stamp, 'facts.json'))}`
  );
  if (keepLatest) console.log(`  ⚠️  No failing TC matched: ${toPosix(OUT_DIR)}/latest.facts.json was left as it was.`);
  if (!facts.run.metaFound) console.log('  ⚠️  No run-meta.json: environment and commits of this run are unknown.');
  if (facts.staleResultsSkipped)
    console.log(`  ⚠️  ${facts.staleResultsSkipped} result(s) older than this run were left out.`);
  const risky = facts.cases.flatMap((c) => c.evidence.filter((e) => e.risk && e.kind === 'trace'));
  if (risky.length) {
    console.log(
      `  ⚠️  ${risky.length} trace file(s) copied as they are: they hold typed values (passwords) in plain text.`
    );
  }
  const staleArtifacts = facts.cases.reduce((n, c) => n + c.staleArtifactsSkipped, 0);
  if (staleArtifacts) {
    console.log(`  ℹ️  ${staleArtifacts} file(s) under output/ from earlier runs left out of the evidence.`);
  }
  for (const f of facts.unreadableResults) {
    console.log(`  ⚠️  ${ALLURE_DIR}/${f}: unreadable or without a status, not analysed (it may be a failing TC).`);
  }
  for (const u of facts.unmappedFailures) {
    console.log(`  ⚠️  Failing result without a TC id, not analysed: ${u}`);
  }
  for (const w of facts.historyWarnings) console.log(`  ⚠️  ${w}`);
  if (facts.recoveredAfterRetry.length) {
    console.log(`  ℹ️  Failed, then passed on retry (not analysed): ${facts.recoveredAfterRetry.join(', ')}`);
  }
  for (const c of facts.cases) {
    const h = c.history.hasHistory ? `last PASS ${c.history.lastPass.periodId}` : `no history (${c.history.reason})`;
    const sig = c.signals.length ? ` · signals: ${c.signals.map((s) => s.code).join(', ')}` : '';
    console.log(`  - ${c.id} [${c.hint}] ${h}${sig}`);
  }
  return facts;
}

module.exports = { buildFacts, main };

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`analyze-failures: ${error.message}`);
    process.exit(1);
  }
}
