#!/usr/bin/env node
/**
 * Draft a bug report (docs/bug-report-template.md) for every failing TC that skill `failure-analysis`
 * concluded is a **Dev Code Issue**. Reads output/failure-analysis/latest.json (analysis.json) and
 * latest.facts.json; writes output/bug-reports/<stamp>/<TC-ID>.md, index.md and latest.index.md.
 *
 * What this script does: put the facts the run recorded into the template fields they belong to.
 * What it never does: conclude, guess, call a tracker, copy evidence files, or read a password.
 *   - A field without proof is written as `[Unverified: <reason>]`.
 *   - Severity, Priority and Reported By are left to QC.
 *   - A draft that lacks Expected, Actual or evidence (or rests on an unconfirmed scenario / a flaky TC)
 *     starts with an INCOMPLETE banner that lists what is missing.
 *
 * Usage: node scripts/bug-report.js [--tc <TC-ID> | --tag @TC-ID]...
 */

const fs = require('fs');
const path = require('path');

const { readJsonSafe, labelValues, TC_ID_RE, extractTcId } = require('./lib/allure-results');
const { redactText } = require('./lib/redact');

const ALLURE_DIR = 'allure-results';
const ANALYSIS_DIR = path.join('output', 'failure-analysis');
const OUT_DIR = path.join('output', 'bug-reports');
const KEEP_SNAPSHOTS = 20;
const DEV_CODE_ISSUE = 'dev-code-issue';
/**
 * Signals of failure-analysis that do NOT put the report in doubt (the skill says "judge as usual"). Any other
 * signal (flaky, environment-differs, requirement-changed, many-changes, dirty commits, app source missing, …) means
 * the cause or the Expected Result is in question, so a Dev Code Issue carrying it is INCOMPLETE. An unknown future
 * signal counts as doubtful: the safe side for a report that goes to developers.
 */
const INFORMATIONAL_SIGNALS = new Set([
  'fails-in-some-configurations',
  'requirement-reconciled',
  'requirement-minor-change',
  'requirement-no-baseline',
  'app-changes-unmatched',
  'changed-since-run',
]);
/** The marker analyze-failures appends when it cuts a list or a message (cap()). */
const CUT_LINE_RE = /^…\s*\(\d+ more line\(s\) cut\)\s*$/;
/** Step names that carry a value the user typed or chose (`I fill field`, `I fillField`, `I selectOption`, …); not `press` / `check` / `click`. */
const INPUT_STEP_RE = /^I\s+(?:fill|type|select|attach|choose|pick|append|enter)(?=[\sA-Z"']|$)/;
/** Field labels of values that are secrets but that redact.js has no key for (PIN, one-time code, card, …). */
const EXTRA_SECRET_LABEL_RE =
  /(?:\bpin\b|\botp\b|\bcvv\b|\bcvc\b|one[-\s]?time|verification|security\s*code|card\s*(?:number|no)|認証|暗証|セキュリティ|確認コード|ワンタイム|mã\s*xác|xác\s*thực|\bmã\s*pin\b)/i;
const escapeRe = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ANSI_RE = /\u001B\[[0-9;]*m/g;

const unverified = (reason) => `[Unverified: ${reason}]`;
const toPosix = (p) => String(p).split(path.sep).join('/');
const tcKey = (id) => String(id || '').toUpperCase();
const clean = (text) => redactText(String(text ?? '').replace(ANSI_RE, '')).trim();

/* ------------------------------------------------------------------ inputs */

function loadInputs(root) {
  const analysis = readJsonSafe(path.join(root, ANALYSIS_DIR, 'latest.json'));
  if (!analysis) {
    throw new Error(
      `${toPosix(path.join(ANALYSIS_DIR, 'latest.json'))} not found or unreadable. Run skill failure-analysis first (command "failure-analysis").`
    );
  }
  const facts = readJsonSafe(path.join(root, ANALYSIS_DIR, 'latest.facts.json'));
  if (!facts) {
    throw new Error(
      `${toPosix(path.join(ANALYSIS_DIR, 'latest.facts.json'))} not found or unreadable. Run "npm run analyze:fail" and the failure-analysis skill first.`
    );
  }
  if (!Array.isArray(analysis.cases)) throw new Error('latest.json has no "cases" list: not an analysis.json.');
  // Both stamps must exist: two missing ones are equal (undefined === undefined) and would pair any two files.
  if (typeof analysis.stamp !== 'string' || !analysis.stamp || analysis.stamp !== facts.stamp) {
    throw new Error(
      `latest.json (stamp ${analysis.stamp}) and latest.facts.json (stamp ${facts.stamp}) come from different analyses: the conclusion would be paired with the facts of another run. Run failure-analysis again.`
    );
  }
  return { analysis, facts };
}

/** Role tags and the result of each TC, read from allure-results (null when that folder was cleaned). */
function readTags(root, runStartedAt) {
  const dir = path.join(root, ALLURE_DIR);
  const byTc = new Map();
  const accountsByTc = new Map(); // TC → { role: usernameEnv } from the Allure parameter `account (<role>)`
  if (!fs.existsSync(dir)) return { byTc, accountsByTc, otherRun: false };
  // allure-results/ is not tied to the analysis stamp: it may hold a later run than the one that was analysed.
  const meta = readJsonSafe(path.join(dir, 'run-meta.json'));
  // A run-meta that is missing or has no startedAt cannot prove the results belong to the analysed run.
  if (runStartedAt && (!meta || !meta.startedAt || meta.startedAt !== runStartedAt))
    return { byTc, accountsByTc, otherRun: true };
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('-result.json')) continue;
    const data = readJsonSafe(path.join(dir, f));
    if (!data) continue;
    const id = extractTcId(data.name || data.fullName, data.labels);
    if (!id) continue;
    const tags = labelValues(data.labels, 'tag').map((t) => String(t).replace(/^@/, ''));
    byTc.set(tcKey(id), [...new Set([...(byTc.get(tcKey(id)) || []), ...tags])]);
    for (const p of Array.isArray(data.parameters) ? data.parameters : []) {
      const m = /^account \(([\w-]+)\)$/.exec((p && p.name) || '');
      if (m && p.value)
        accountsByTc.set(tcKey(id), { ...(accountsByTc.get(tcKey(id)) || {}), [m[1]]: String(p.value) });
    }
  }
  return { byTc, accountsByTc, otherRun: false };
}

/** project.config.yaml → auth.roles. Only the NAME of the username variable is used; passwordEnv is never read. */
function loadRoles(root) {
  const file = path.join(root, 'project.config.yaml');
  if (!fs.existsSync(file)) return { roles: {}, problem: 'project.config.yaml does not exist' };
  try {
    const cfg = require('yaml').parse(fs.readFileSync(file, 'utf8')) || {};
    return { roles: (cfg.auth && cfg.auth.roles) || {}, problem: null };
  } catch (error) {
    // Say why: "role has no usernameEnv" would send QC to edit a config that is only syntactically broken.
    return { roles: {}, problem: `project.config.yaml could not be read (${String(error.message).split('\n')[0]})` };
  }
}

function loadEnv(root) {
  try {
    require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
  } catch {
    /* dotenv is a dependency; without it the process environment is all there is */
  }
}

/* -------------------------------------------------------------- field build */

/**
 * A heading of the scenario block (docs/test-scenario-template.md and what the scenario skills add). Only these end a
 * section: `**Click** the button` or `**Note:** captcha` inside Steps is content, not the next heading.
 */
const KNOWN_HEADINGS =
  'Pre-conditions?|Steps?|Expected Results?|Actual Results?|Test Data|Tham chiếu thêm|Confidence|Source|Priority|Tags?';
const HEADING_LINE_RE = new RegExp(`^\\*\\*(?:${KNOWN_HEADINGS})(?::\\*\\*|\\*\\*:)`, 'i');

/** Lines of the `**<heading>:**` section of a scenario block (`heading` is a regex source). The cut marker is dropped. */
function sectionLines(excerpt, heading) {
  const lines = String(excerpt || '')
    .split('\n')
    .filter((l) => !CUT_LINE_RE.test(l.trim()));
  const start = lines.findIndex((l) => new RegExp(`^\\*\\*${heading}(?::\\*\\*|\\*\\*:)`, 'i').test(l.trim()));
  if (start < 0) return [];
  const out = [];
  const inline = lines[start]
    .trim()
    .replace(new RegExp(`^\\*\\*${heading}(?::\\*\\*|\\*\\*:)`, 'i'), '')
    .trim();
  if (inline) out.push(inline);
  for (let i = start + 1; i < lines.length; i++) {
    if (HEADING_LINE_RE.test(lines[i].trim()) || /^#{1,4}\s/.test(lines[i])) break;
    if (lines[i].trim()) out.push(lines[i].trim());
  }
  return out;
}

const stripBullet = (l) => l.replace(/^(?:[-*]|\d+[.)])\s+/, '');

/** `I fill field "PIN", "483920", "#pin"` → every quoted argument but the label becomes `[REDACTED]` when the step names a secret field. */
function maskExtraSecret(text) {
  if (!EXTRA_SECRET_LABEL_RE.test(text)) return text;
  // Every quoted argument that is not itself the label: the value, and a locator that may repeat it.
  return text.replace(/(["'])((?:\\.|(?!\1).)*)\1/g, (all, q, inner) =>
    EXTRA_SECRET_LABEL_RE.test(inner) ? all : `${q}[REDACTED]${q}`
  );
}

/** `I fill field "x", "y" [passed]` → `{ text, status, depth }` */
function parseStep(line) {
  const m = /^(\s*)(.*?)\s*\[(passed|failed|broken|skipped|pending|unknown)\]\s*$/.exec(line);
  // facts.json already masks step names; masking again costs nothing and keeps a hand-edited file from leaking.
  return m
    ? { depth: m[1].length / 2, text: cleanStep(m[2]), status: m[3] }
    : { depth: 0, text: cleanStep(line), status: '' };
}

/** clean() plus the PIN/OTP mask, so no path (Steps, Input Data) can print a typed secret. */
function cleanStep(text) {
  return maskExtraSecret(clean(text));
}

/** Executed steps at the top level, up to and including the failing one. */
function executedSteps(fact) {
  // analyze-failures keeps the first MAX_STEPS lines and appends a cut marker: the failing step may be among those cut.
  const lines = fact.steps || [];
  const cut = lines.some((l) => CUT_LINE_RE.test(String(l).trim()));
  const parsed = lines.filter((l) => !CUT_LINE_RE.test(String(l).trim())).map(parseStep);
  // A parent step is failed when a child failed: the first failed / broken top-level step is where the test stopped.
  const failedAt = parsed.findIndex((s) => s.depth === 0 && (s.status === 'failed' || s.status === 'broken'));
  let end = parsed.length;
  if (failedAt >= 0) {
    // Keep the children of the failed step: they ran before it failed.
    end = failedAt + 1;
    while (end < parsed.length && parsed[end].depth > 0) end++;
  }
  const upTo = parsed.slice(0, end);
  // `all` keeps nested steps (a Page Object method records its `I fill ...` calls one level down).
  return { steps: upTo.filter((s) => s.depth === 0), all: upTo, reachedFailedStep: failedAt >= 0, cut };
}

function evidenceLines(fact) {
  const failedIn = (fact.configurations && fact.configurations.failedIn) || [];
  const files = (fact.evidence || []).filter((e) => e.file);
  // run-multiple: only the files of a configuration that failed (a passing viewport shows no defect).
  const picked = failedIn.length ? files.filter((e) => !e.configuration || failedIn.includes(e.configuration)) : files;
  const line = (e) =>
    clean(
      `\`${e.file}\`${e.configuration ? ` (${e.configuration})` : ''}${e.risk ? ` — ⚠️ not masked: ${e.risk}` : ''}`
    );
  const of = (kind) => picked.filter((e) => e.kind === kind).map(line);
  const logs = picked.filter((e) => !['screenshot', 'video', 'trace'].includes(e.kind)).map(line);
  return {
    screenshot: of('screenshot'),
    video: of('video'),
    trace: [...of('trace'), ...logs],
    total: picked.length,
  };
}

/**
 * Which username variable this TC logged in with: the Allure parameter `account (<role>)` the run wrote
 * (exact, also with several accounts per role), else the role's only declared account (a guess from config).
 */
function usernameEnvFor(role, roles, usedEnv) {
  if (usedEnv) return { env: usedEnv, fromRun: true };
  const cfg = roles[role] || {};
  const accounts = Array.isArray(cfg.accounts) ? cfg.accounts : [];
  if (accounts.length === 1 && accounts[0].usernameEnv) return { env: accounts[0].usernameEnv, fromRun: false };
  if (accounts.length > 1)
    return {
      problem: `role "${role}" has ${accounts.length} accounts and the run did not record which one this TC used`,
    };
  if (cfg.usernameEnv) return { env: cfg.usernameEnv, fromRun: false };
  return { problem: `role "${role}" has no usernameEnv in project.config.yaml` };
}

function usernameFor(role, roles, rolesProblem, usedEnv) {
  if (!role) return unverified('the TC has no @role-<roleKey> tag');
  if (rolesProblem) return unverified(rolesProblem);
  const pick = usernameEnvFor(role, roles, usedEnv);
  if (pick.problem) return unverified(pick.problem);
  const value = process.env[pick.env];
  if (!value) return unverified(`environment variable ${pick.env} is not set`);
  return pick.fromRun
    ? `${clean(value)} (account ${pick.env} used in the run, value from the .env of the machine running bug:report)`
    : `${clean(value)} (from the .env of the machine running bug:report; the run did not record the account used)`;
}

function dateOf(run) {
  const d = run && run.startedAt ? new Date(run.startedAt) : null;
  if (!d || Number.isNaN(d.getTime())) return unverified('run-meta.json has no start time');
  const p = (n) => String(n).padStart(2, '0');
  // UTC, stated: the machine that runs bug:report may sit in another time zone than the run.
  return `${p(d.getUTCDate())}-${p(d.getUTCMonth() + 1)}-${d.getUTCFullYear()} (UTC)`;
}

/** Build every field of one draft. Returns { fields, gaps, notes }. */
function buildDraft({ fact, entry, stamp, tags, tagsOtherRun = false, roles, rolesProblem = null, accounts = null }) {
  const gaps = [];
  const notes = [];
  const gap = (what, reason) => {
    gaps.push(`${what}: ${reason}`);
    return unverified(reason);
  };
  const basis = entry.basis || {};
  const run = fact.run || {};
  const scenario = fact.scenario;

  const id = fact.id;
  const feature = fact.feature || (scenario && scenario.feature) || null;
  const module = feature ? feature.split('·').slice(-1)[0].split('—')[0].trim() || feature : null;
  const tcName = String(fact.name || '')
    .replace(new RegExp(`^${escapeRe(id)}\\s*:?\\s*`, 'i'), '')
    .replace(/(?:\s+@[\w-]+)+\s*$/, '') // the tags CodeceptJS appends to a test title (@checkout @TC-…)
    .trim();
  const title = clean(`[${module || 'Module'}] ${tcName || id}`);

  // Environment
  const env = run.environment || {};
  const apps = (run.commits && run.commits.apps) || [];
  const test = run.commits && run.commits.test;
  const failedIn = (fact.configurations && fact.configurations.failedIn) || [];
  const envParts = [env.name, env.websiteUrl].filter(Boolean);
  const envName = envParts.length
    ? clean(envParts.join(' — '))
    : gap('Environment', 'run-meta.json does not record the environment');
  if (envParts.length === 1 && !env.name) notes.push('run-meta.json records only the URL, not the environment name.');
  const device = failedIn.length
    ? failedIn.join(', ')
    : unverified('browser/viewport is not recorded; the CodeceptJS default applies');
  const buildText = [
    ...apps.map((a) => `app ${a.repo}@${String(a.sha).slice(0, 10)}`),
    test && test.sha
      ? `test code @${String(test.sha).slice(0, 10)}${test.dirty ? ' (uncommitted changes)' : ''}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  let build = clean(buildText);
  if (!apps.length) {
    // The app version is what a developer needs: a build made only of the test-code commit is not enough.
    gaps.push('Version / Build: the app version under test is unknown (run-meta.json has no app commit)');
    build = `${build ? `${build} · ` : ''}${unverified('the app version is not recorded')}`;
  }

  // Requirement / TC
  const reqFiles = (fact.requirement && fact.requirement.files) || [];
  const requirementRef = reqFiles.length
    ? `${reqFiles.join(', ')}${basis.requirement ? ` — ${clean(basis.requirement)}` : ''}`
    : unverified('the TC has no requirement stored in docs/requirements/ (CSV, or not pulled)');
  if (!reqFiles.length)
    notes.push(
      'No requirement/AC is stored in the repo: Expected Result comes from the scenario, QC confirms it against the original requirement.'
    );

  // Preconditions
  const pre = scenario ? sectionLines(scenario.excerpt, 'Pre-conditions?') : [];
  const preconditions = pre.length
    ? pre.map((l) => clean(stripBullet(l))).join('\n')
    : gap('Preconditions', 'the scenario has no Pre-condition');

  // Account / role
  const roleTag = (tags || []).find((t) => /^role-/.test(t));
  // Feature title = `{Common | Role: <roleKey> | API} · …` (docs/test-naming-convention.md): the prefix says who logs in.
  const prefix = /^\s*(Common|API|Role:\s*([\w-]+))/i.exec(feature || '');
  const featureRole = prefix && prefix[2] ? prefix[2] : null;
  const noLogin = Boolean(prefix && !prefix[2]);
  const role = roleTag ? roleTag.replace(/^role-/, '') : featureRole;
  const roleText =
    role ||
    (noLogin
      ? `N/A (feature ${prefix[1]}: no login by role)`
      : tags
        ? unverified('the TC has no @role-<roleKey> tag and the Feature has no Role: prefix')
        : unverified(
            tagsOtherRun
              ? 'allure-results belongs to a different run than the analysed one, its tags are not used'
              : 'allure-results was cleaned, the tags cannot be read'
          ));
  const usedEnv = role && accounts ? accounts[role] : undefined;
  const account = role ? usernameFor(role, roles, rolesProblem, usedEnv) : roleText;
  const accountEnv = role && !rolesProblem ? usernameEnvFor(role, roles, usedEnv).env : undefined;
  if (accountEnv && process.env[accountEnv])
    notes.push(
      `Account is read from environment variable ${accountEnv} of the machine running bug:report; it may be a real email, check it before sharing outside the team.`
    );
  if (!role && !noLogin) gaps.push('Account / User Role: the role cannot be determined');
  else if (account.startsWith('[Unverified')) gaps.push(`Account: ${account.slice(1, -1)}`);

  // The scenario block was cut by analyze-failures (80 lines): Steps / Expected may be partial.
  if (
    scenario &&
    String(scenario.excerpt || '')
      .split('\n')
      .some((l) => CUT_LINE_RE.test(l.trim()))
  )
    gaps.push(
      'Scenario: the excerpt in facts.json was cut, Steps / Expected Result may be incomplete. Read the full scenario file'
    );
  if (fact.assertion && /… \(\d+ more char\(s\) cut\)/.test(String(fact.assertion.message)))
    notes.push('The assertion message was cut in facts.json (too long).');

  // Steps
  const scenarioSteps = scenario ? sectionLines(scenario.excerpt, 'Steps?').map((l) => cleanStep(stripBullet(l))) : [];
  const executed = executedSteps(fact);
  if (executed.cut)
    gaps.push(
      'Steps: the step list in facts.json was cut, the failing step and the input typed after the cut are missing. Read the full steps in the Allure result'
    );
  let steps;
  if (scenarioSteps.length) {
    steps = scenarioSteps.map((s, i) => `${i + 1}. ${s}`).join('\n');
    if (executed.reachedFailedStep)
      notes.push(
        'Steps come from the scenario; the test stopped at the failing step (the steps that ran are listed under Input Data).'
      );
  } else if (executed.steps.length) {
    steps = executed.steps.map((s, i) => `${i + 1}. ${s.text}`).join('\n');
    notes.push('The scenario has no Steps section: Steps come from the steps the test ran (technical level).');
  } else {
    steps = gap('Steps to Reproduce', 'there is no scenario step and no executed step');
  }

  // Input data = typed / chosen values in the steps that ran
  const inputs = executed.all.filter((s) => INPUT_STEP_RE.test(s.text)).map((s) => `  - ${s.text}`);
  if (inputs.length)
    notes.push(
      'Input Data is read from the names of the steps that ran and only values with a recognisable label (password, token, PIN, OTP, …) are masked: QC reviews it before sharing outside the team.'
    );
  const inputData = inputs.length
    ? `\n${inputs.join('\n')}`
    : ` ${unverified('no input step was recorded (the flow may need no input, or the data is generated in the test code)')}`;
  if (!inputs.length) notes.push('Input Data: there is no input step; QC confirms this flow needs no input data.');

  // Expected / Actual
  let expected;
  if (basis.expected) expected = clean(basis.expected);
  else if (scenario && sectionLines(scenario.excerpt, 'Expected Results?').length)
    expected = sectionLines(scenario.excerpt, 'Expected Results?')
      .map((l) => clean(stripBullet(l)))
      .join('\n');
  else expected = gap('Expected Result', 'analysis.json has no basis.expected and the scenario has no Expected Result');
  const reqLine = basis.requirement ? `\n\nRequirement/AC: ${clean(basis.requirement)}` : '';
  const assertion = basis.assertion || (fact.assertion && fact.assertion.message);
  const actualText = basis.actual || assertion;
  let actual;
  if (actualText) {
    actual = clean(actualText);
    if (basis.actual && assertion && clean(assertion) !== clean(basis.actual))
      actual += `\n\nAssertion: ${clean(assertion)}`;
    if (fact.assertion && fact.assertion.maskedCount > 0)
      notes.push(
        'Part of the message was masked with [REDACTED]: do not treat the masked value as what the app shows.'
      );
  } else actual = gap('Actual Result', 'there is no assertion or basis.actual');

  // Evidence
  const ev = evidenceLines(fact);
  if (!ev.total) gaps.push('Evidence: there is no evidence file');
  else if (!ev.screenshot.length && !ev.video.length)
    gaps.push('Evidence: only a trace/log, no screenshot or video showing the defect');
  const fmt = (list, missing) =>
    list.length ? `\n${list.map((l) => `  - ${l}`).join('\n')}` : ` ${unverified(missing)}`;

  // Doubts that make the draft incomplete even when every field is filled
  for (const sig of fact.signals || []) {
    if (INFORMATIONAL_SIGNALS.has(sig.code)) notes.push(`Signal ${sig.code}: ${clean(sig.detail)}`);
    else gaps.push(`Signal ${sig.code}: ${clean(sig.detail)}`);
  }
  if (Array.isArray(entry.notVerified) && entry.notVerified.length)
    notes.push(`analysis.json lists as unverified: ${entry.notVerified.map(clean).join('; ')}`);
  if (fact.assertion && fact.assertion.maskedCount === undefined)
    notes.push('assertion.maskedCount is not in the facts.');

  const fields = {
    id: `DRAFT-${id}-${stamp}`,
    title,
    reportedBy: `[QC to decide] / ${dateOf(run)} (the date of the test run, not of this report)`,
    environment: { env: envName, device, build },
    related: `${id} / ${requirementRef}`,
    preconditions,
    testData: {
      account,
      role: roleText,
      inputData,
      record: unverified('the script cannot read the id of a record created/seeded during the run'),
    },
    steps,
    expected: expected + reqLine,
    actual,
    evidence: {
      screenshot: fmt(ev.screenshot, 'no screenshot'),
      video: fmt(ev.video, 'no video'),
      trace: fmt(ev.trace, 'no trace/log'),
    },
  };
  return { fields, gaps, notes, id };
}

/* ------------------------------------------------------------------ render */

function render({ fields: f, gaps, notes, id }, entry) {
  const out = [];
  out.push(`# Bug Report — ${id}`);
  out.push('');
  if (gaps.length) {
    out.push('> ⚠️ **INCOMPLETE** — this draft has gaps or uncertain fields, QC completes them before filing the bug:');
    for (const g of gaps) out.push(`> - ${g}`);
    out.push('');
  }
  out.push(
    '> **Draft written by AI from `failure-analysis`.** Not sent to a tracker. The evidence below is **not masked** (screenshots, videos and traces may hold typed values): QC checks it before attaching it or sending it outside the team. Duplicate bugs on the tracker were not checked.'
  );
  out.push('');
  out.push(`**1. Bug ID:**  \n${f.id} (temporary id; the tracker assigns the real one)`);
  out.push('');
  out.push(`**2. Title:**  \n${f.title}`);
  out.push('');
  out.push(`**3. Reported By / Date:**  \n${f.reportedBy}`);
  out.push('');
  out.push(
    `**4. Environment:**  \n- Environment: ${f.environment.env}\n- Browser / Device: ${f.environment.device}\n- Version / Build: ${f.environment.build}`
  );
  out.push('');
  out.push(`**5. Related Test Case / Requirement:**  \n${f.related}`);
  out.push('');
  out.push(`**6. Preconditions:**  \n${f.preconditions}`);
  out.push('');
  out.push(
    `**7. Test Data:**  \n- Account: ${f.testData.account}\n- User Role: ${f.testData.role}\n- Input Data:${f.testData.inputData}\n- Related Record / ID: ${f.testData.record}`
  );
  out.push('');
  out.push(`**8. Steps to Reproduce:**\n${f.steps}`);
  out.push('');
  out.push(`**9. Expected Result:**  \n${f.expected}`);
  out.push('');
  out.push(`**10. Actual Result:**  \n${f.actual}`);
  out.push('');
  out.push(
    `**11. Evidence:**  \n- Screenshot:${f.evidence.screenshot}\n- Video:${f.evidence.video}\n- Trace / Log:${f.evidence.trace}`
  );
  out.push('');
  out.push('**12. Severity:**  \n[QC to decide] — Critical / High / Medium / Low');
  out.push('');
  out.push('**13. Priority:**  \n[QC to decide] — High / Medium / Low');
  out.push('');
  out.push('---');
  out.push('');
  out.push(
    `Basis for the Dev Code Issue conclusion (from analysis.json): ${clean(entry.reason) || unverified('no reason')}`
  );
  if (entry.proposal) out.push(`\nfailure-analysis proposal: ${clean(entry.proposal)}`);
  if (notes.length) {
    out.push('\nNotes:');
    for (const n of notes) out.push(`- ${n}`);
  }
  return `${out.join('\n')}\n`;
}

/* -------------------------------------------------------------------- main */

function timestampSlug(d = new Date()) {
  // UTC, to the millisecond: prune sorts the folder names as text, so they must follow time (no DST, no time-zone move),
  // and two runs within one second must not share a folder.
  return d
    .toISOString()
    .replace(/\.(\d{3})Z$/, '-$1')
    .replace(/:/g, '-');
}

const safeName = (id) => String(id).replace(/[^\w.-]+/g, '_');

function buildReports(root, options = {}) {
  const { analysis, facts } = loadInputs(root);
  const wanted = options.tcs && options.tcs.length ? new Set(options.tcs.map(tcKey)) : null;
  loadEnv(root);
  const { roles, problem: rolesProblem } = loadRoles(root);
  const tagInfo = readTags(root, facts.run && facts.run.startedAt);
  const tagsByTc = tagInfo.byTc;
  const factsById = new Map(facts.cases.filter((c) => c && c.id).map((c) => [tcKey(c.id), c]));
  const stamp = options.stamp || timestampSlug();

  const drafts = [];
  const skipped = [];
  const seen = new Set();
  for (const entry of analysis.cases) {
    if (!entry || !entry.id) {
      // A filter names TCs: a case without an id cannot match it and is not this run's business.
      if (!wanted)
        skipped.push({
          id: '(no id)',
          reason: 'a case in analysis.json has no id and cannot be matched with facts.json',
        });
      continue;
    }
    const key = tcKey(entry.id);
    if (wanted && !wanted.has(key)) continue;
    if (seen.has(key)) {
      skipped.push({
        id: entry.id,
        reason: 'the id appears several times in analysis.json; only the first case is used',
      });
      continue;
    }
    seen.add(key);
    if (entry.conclusion !== DEV_CODE_ISSUE) {
      skipped.push({
        id: entry.id,
        reason: `the conclusion is "${entry.conclusion}"; only a Dev Code Issue produces a bug report`,
      });
      continue;
    }
    const fact = factsById.get(key);
    if (!fact) {
      skipped.push({ id: entry.id, reason: 'not in latest.facts.json (analysis.json and the facts do not match)' });
      continue;
    }
    const draft = buildDraft({
      fact,
      entry,
      stamp,
      tags: tagsByTc.size ? tagsByTc.get(key) || [] : null,
      tagsOtherRun: tagInfo.otherRun,
      accounts: tagInfo.accountsByTc.get(key) || null,
      roles,
      rolesProblem,
    });
    drafts.push({ ...draft, entry, markdown: render(draft, entry) });
  }
  return {
    stamp,
    run: analysis.run || facts.run || null,
    analysisStamp: analysis.stamp,
    filter: wanted ? [...wanted] : null,
    drafts,
    skipped,
  };
}

function renderIndex(result, filePrefix = '') {
  const lines = [`# Bug report drafts — ${result.stamp}`, '', `From analysis: ${result.analysisStamp}`, ''];
  lines.push(`Scope: ${result.filter ? result.filter.join(', ') : 'all TCs of the analysis'}`, '');
  lines.push(`Drafts: ${result.drafts.length} · Skipped: ${result.skipped.length}`, '');
  if (result.drafts.length) {
    lines.push('| TC | Status | File |', '|---|---|---|');
    for (const d of result.drafts)
      lines.push(
        `| ${d.id} | ${d.gaps.length ? `INCOMPLETE (${d.gaps.length} item(s))` : 'Complete'} | ${filePrefix}${safeName(d.id)}.md |`
      );
    lines.push('');
  }
  if (result.skipped.length) {
    lines.push('## Skipped', '');
    for (const s of result.skipped) lines.push(`- ${s.id}: ${s.reason}`);
    lines.push('');
  }
  lines.push('Each draft is one TC. QC merges TCs with the same cause and checks for duplicate bugs on the tracker.');
  return `${lines.join('\n')}\n`;
}

function prune(root) {
  const base = path.join(root, OUT_DIR);
  if (!fs.existsSync(base)) return;
  const dirs = fs
    .readdirSync(base, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  // latest.index.md links into the folder of the last FULL run; a run limited with --tc must not delete it by pushing it out.
  let pinned = null;
  try {
    const head = /^# Bug report drafts — (\S+)/m.exec(fs.readFileSync(path.join(base, 'latest.index.md'), 'utf8'));
    pinned = head ? head[1] : null;
  } catch {
    /* no latest.index.md yet */
  }
  for (const d of dirs.slice(0, Math.max(0, dirs.length - KEEP_SNAPSHOTS))) {
    if (d !== pinned) fs.rmSync(path.join(base, d), { recursive: true, force: true });
  }
}

function parseArgs(argv) {
  const opts = { tcs: [], help: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--tc' || a === '--tag') {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value (a TC id such as TC-ORD-001 or @TC-ORD-001).`);
      const value = String(argv[++i]).trim();
      // The whole value must be one TC id: `foo-TC-ORD-001` or `TC-A, TC-B` must not be cut down to a different scope.
      if (!new RegExp(`^@?${TC_ID_RE.source}$`, 'i').test(value))
        throw new Error(`${a} expects exactly one TC id (TC-… or @TC-…), got "${value}". Repeat ${a} for more TCs.`);
      opts.tcs.push(value.replace(/^@/, '').toUpperCase());
    } else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: node scripts/bug-report.js [--tc <TC-ID> | --tag @TC-ID]...

Drafts a bug report (docs/bug-report-template.md) for each TC that failure-analysis concluded is a
Dev Code Issue. Needs output/failure-analysis/latest.json and latest.facts.json (same stamp).
Writes: ${toPosix(OUT_DIR)}/<timestamp>/<TC-ID>.md, index.md and ${toPosix(OUT_DIR)}/latest.index.md
Nothing is sent to a tracker. Evidence files are referenced, not copied, and are not masked.`);
}

function main(argv = process.argv, root = process.cwd()) {
  const opts = parseArgs(argv);
  if (opts.help) return printHelp();
  const result = buildReports(root, { tcs: opts.tcs });
  if (opts.tcs.length) {
    const seen = new Set([...result.drafts.map((d) => tcKey(d.id)), ...result.skipped.map((s) => tcKey(s.id))]);
    for (const id of opts.tcs) if (!seen.has(tcKey(id))) console.warn(`⚠️  ${id}: not in latest.json (not analysed).`);
  }
  const dir = path.join(root, OUT_DIR, result.stamp);
  fs.mkdirSync(path.join(root, OUT_DIR), { recursive: true });
  // latest.index.md sits one folder above the drafts, so its links carry the stamp folder.
  // A full run always rewrites it, also with 0 drafts: an index left from an earlier run would pass for this one.
  // A run limited to some TCs never does: it would hide the drafts of the others. Its index is the one in its own folder.
  // Drafts first, the index that links to them after: a write that fails midway must not leave a latest.index.md
  // pointing at files that do not exist.
  if (result.drafts.length) {
    fs.mkdirSync(dir, { recursive: true });
    for (const d of result.drafts) fs.writeFileSync(path.join(dir, `${safeName(d.id)}.md`), d.markdown, 'utf8');
    fs.writeFileSync(path.join(dir, 'index.md'), renderIndex(result), 'utf8');
  }
  if (!result.filter)
    fs.writeFileSync(path.join(root, OUT_DIR, 'latest.index.md'), renderIndex(result, `${result.stamp}/`), 'utf8');
  if (result.drafts.length) prune(root);

  console.log(
    `Bug report drafts: ${result.drafts.length} → ${result.drafts.length ? toPosix(path.join(OUT_DIR, result.stamp)) : '(none written)'}`
  );
  for (const d of result.drafts)
    console.log(`  - ${d.id}: ${d.gaps.length ? `INCOMPLETE — ${d.gaps.length} gap(s)` : 'complete'}`);
  for (const s of result.skipped) console.log(`  · skipped ${s.id}: ${s.reason}`);
  if (!result.drafts.length)
    console.log('  ℹ️  No Dev Code Issue to report. Only that conclusion becomes a bug report.');
  else console.log('  ⚠️  Evidence is referenced, not copied, and not masked: review it before attaching.');
  if (result.filter && result.drafts.length)
    console.log(
      `  ℹ️  Limited to ${result.filter.join(', ')}: ${toPosix(OUT_DIR)}/latest.index.md was left as it was; see ${toPosix(path.join(OUT_DIR, result.stamp, 'index.md'))}.`
    );
  return result;
}

module.exports = { buildReports, buildDraft, render, main };

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`bug-report: ${error.message}`);
    process.exit(1);
  }
}
