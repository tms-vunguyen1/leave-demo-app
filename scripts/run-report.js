#!/usr/bin/env node
/**
 * run-report — record one reporting period from the latest test run and rebuild the
 * multi-period summary. Skill `run-report`; design: .claude/skills/run-report/SKILL.md.
 *
 * Reads    allure-results/*-result.json (outcome per TC) + allure-results/run-meta.json (scope,
 *          environment, commits — written at bootstrap by config/runMeta.ts)
 *          docs/scenarios/*.md (every TC = the denominator) + tests/e2e/features/**\/*_test.ts
 * Writes   test-history/history/<period-id>.json   one file per period, the single source of truth
 *          test-history/summary.xlsx               Summary · Details · Compare · Run history (not committed)
 *          test-history/summary.md                 short version for AI / PRs
 *
 * `test-history/` is outside `output/` and the top-level folders `npm run clean` removes.
 */

const fs = require('fs');
const path = require('path');

const { readJsonSafe, labelValues, extractTcId, guessTestFile } = require('./lib/allure-results');

const HISTORY_DIR = path.join('test-history', 'history');
const COMPARE_DIR = path.join('test-history', 'compare');
const SUMMARY_XLSX = path.join('test-history', 'summary.xlsx');
const SUMMARY_MD = path.join('test-history', 'summary.md');
const RUN_META_FILE = 'run-meta.json';

const DEFAULT_EXCLUDE_TAGS = ['@manual', '@skip', '@example'];
const MAX_LIST_ROWS = 50;
const EXECUTED = new Set(['pass', 'fail', 'skip']);

/* ------------------------------------------------------------------ helpers */

function walk(dir, predicate, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, predicate, acc);
    else if (predicate(entry.name)) acc.push(full);
  }
  return acc;
}

function rel(root, file) {
  return path.relative(root, file).split(path.sep).join('/');
}

function pad(n) {
  return String(n).padStart(2, '0');
}

/** `2026-12-15T15-46-09` — local time, safe in a file name. */
function periodIdFor(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

function uniquePeriodId(root, date) {
  const base = periodIdFor(date);
  let id = base;
  for (let n = 2; fs.existsSync(path.join(root, HISTORY_DIR, `${id}.json`)); n++) id = `${base}-${n}`;
  return id;
}

/** At most `max` items as a readable list: `a, b, c … and 4 more`. */
function listFirst(items, max = 5) {
  const shown = items.slice(0, max).join(', ');
  return items.length > max ? `${shown} … and ${items.length - max} more` : shown;
}

/** `2026-12-22 12:53` from epoch milliseconds (UTC). */
function timeLabel(ms) {
  return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
}

/** `2026-12-15 15:46` from a period id. */
function dateFromId(id) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})/.exec(id);
  return m ? `${m[1]} ${m[2]}:${m[3]}` : id;
}

function periodTitle(period) {
  return period.label || dateFromId(period.id);
}

function git(args, cwd) {
  try {
    return require('child_process')
      .execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 })
      .trim();
  } catch {
    return null;
  }
}

function tcKey(id) {
  return String(id).toUpperCase();
}

/* ---------------------------------------------------------------- scenarios */

/** Every TC of docs/scenarios/*.md — the denominator of the report. Screen = the scenario file (slug). */
function collectScenarios(root, warnings) {
  const scenarios = new Map();
  const files = walk(path.join(root, 'docs', 'scenarios'), (n) => n.endsWith('.md')).sort();
  for (const file of files) {
    const slug = path.basename(file, '.md');
    let feature = slug;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const f = /^##\s*Feature:\s*(.+?)\s*$/.exec(line);
      if (f) {
        feature = f[1];
        continue;
      }
      const t = /^#{2,4}\s*Test Case:\s*(TC-[A-Za-z0-9][A-Za-z0-9-]*)[\s:–—-]*(.*?)\s*$/.exec(line);
      if (!t) continue;
      const key = tcKey(t[1]);
      if (scenarios.has(key)) {
        warnings.push(
          `TC ${t[1]} appears in several scenario files (${scenarios.get(key).file} and ${rel(root, file)}); keeping the first.`
        );
        continue;
      }
      scenarios.set(key, { id: t[1], title: t[2], slug, feature, file: rel(root, file) });
    }
  }
  return scenarios;
}

const TAG_CALL = /\.tag\(\s*['"`](@[^'"`]+)['"`]\s*\)/g;

/**
 * Tags set on the Feature, e.g. `Feature('…').tag('@skip')`. CodeceptJS puts them in the suite title, so
 * the run filter drops every scenario of the file, exactly as if each one carried the tag itself.
 */
function featureTags(source, firstScenarioAt) {
  const feature = /\bFeature\(/.exec(source);
  if (!feature || feature.index > firstScenarioAt) return [];
  return [...source.slice(feature.index, firstScenarioAt).matchAll(TAG_CALL)].map((m) => m[1]);
}

/** Which TCs have automation code, and with which tags (to tell Automated from Manual / paused). */
function collectTestCode(root) {
  const code = new Map();
  const files = walk(path.join(root, 'tests', 'e2e', 'features'), (n) => n.endsWith('_test.ts')).sort();
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const starts = [...source.matchAll(/\bScenario\(\s*(['"`])(TC-[A-Za-z0-9][A-Za-z0-9-]*)/g)];
    const inherited = starts.length ? featureTags(source, starts[0].index) : [];
    starts.forEach((match, i) => {
      const chunk = source.slice(match.index, i + 1 < starts.length ? starts[i + 1].index : source.length);
      const own = [...chunk.matchAll(TAG_CALL)].map((m) => m[1]);
      const tags = [...new Set([...inherited, ...own])];
      code.set(tcKey(match[2]), { file: rel(root, file), tags });
    });
  }
  return code;
}

function excludedTags(root) {
  try {
    const yaml = require('yaml');
    const cfg = yaml.parse(fs.readFileSync(path.join(root, 'project.config.yaml'), 'utf8'));
    const list = cfg && cfg.e2e && cfg.e2e.excludeTagsByDefault;
    if (Array.isArray(list)) return list.map((t) => `@${String(t).replace(/^@/, '')}`);
  } catch {
    // no / unreadable config → built-in defaults
  }
  return DEFAULT_EXCLUDE_TAGS;
}

/* ------------------------------------------------------------------- allure */

const STATUS_MAP = { passed: 'pass', failed: 'fail', broken: 'fail', skipped: 'skip' };

function allureDirFor(root) {
  return path.resolve(root, process.env.ALLURE_RESULTS_DIR || 'allure-results');
}

/**
 * One outcome per TC. Several results for the same TC (a retry, a worker, a run-multiple profile)
 * collapse into the latest one.
 */
function collectResults(allureDir, sinceMs = null) {
  if (!fs.existsSync(allureDir)) return null;
  const files = fs.readdirSync(allureDir).filter((f) => f.endsWith('-result.json'));
  if (!files.length) return null;

  const groups = new Map();
  const unmapped = [];
  let stale = 0;
  const staleList = [];
  for (const file of files) {
    const r = readJsonSafe(path.join(allureDir, file));
    if (!r || !r.status) continue;
    // Results of an earlier run that was never cleaned (test:tag / test:smoke do not run `pretest`)
    // belong to another period: counting them would put them into this one's numbers.
    if (sinceMs !== null && typeof r.start === 'number' && r.start < sinceMs - 1000) {
      stale += 1;
      staleList.push(`${r.name || r.fullName || file} — started ${timeLabel(r.start)}`);
      continue;
    }
    const id = extractTcId(r.name || r.fullName, r.labels);
    if (!id) {
      unmapped.push(r.name || r.fullName || file);
      continue;
    }
    const list = groups.get(tcKey(id)) || [];
    list.push({ id, r });
    groups.set(tcKey(id), list);
  }

  const results = new Map();
  for (const [key, list] of groups) {
    list.sort((a, b) => (a.r.stop || a.r.start || 0) - (b.r.stop || b.r.start || 0));
    const final = list[list.length - 1];
    const featureLabel =
      labelValues(final.r.labels, 'feature')[0] || labelValues(final.r.labels, 'parentSuite')[0] || '';
    const testFile = guessTestFile(final.r.fullName);
    results.set(key, {
      id: final.id,
      name: final.r.name || '',
      status: STATUS_MAP[String(final.r.status).toLowerCase()] || 'skip',
      feature: featureLabel,
      testFile,
    });
  }
  return { results, unmapped, stale, staleList };
}

/* --------------------------------------------------------------------- meta */

function buildMeta(root, fromFile, opts, warnings) {
  const meta = {
    source: fromFile ? 'run-meta' : 'none',
    scope: 'unknown',
    environment: { name: null, websiteUrl: null, apiUrl: null },
    commits: { test: { sha: null, dirty: false }, apps: [], atReportTime: false },
    run: { startedAt: null, endedAt: null, exitCode: null, command: null, includesExcludedTags: false },
  };

  if (fromFile) {
    meta.scope = fromFile.scope || 'unknown';
    meta.environment = { ...meta.environment, ...(fromFile.environment || {}) };
    meta.commits = { ...meta.commits, ...(fromFile.commits || {}), atReportTime: false };
    meta.run = {
      startedAt: fromFile.startedAt || null,
      endedAt: fromFile.endedAt || null,
      exitCode: typeof fromFile.exitCode === 'number' ? fromFile.exitCode : null,
      command: fromFile.command || null,
      includesExcludedTags: Boolean(fromFile.includesExcludedTags),
    };
  } else {
    warnings.push(
      'No allure-results/run-meta.json: scope, environment and commits were not recorded when the tests ran.'
    );
    const sha = git(['rev-parse', 'HEAD'], root);
    meta.commits = {
      test: {
        sha,
        dirty: sha !== null && (git(['status', '--porcelain', '--', '.', ':(exclude)test-history'], root) || '') !== '',
      },
      apps: [],
      atReportTime: true,
    };
    if (sha)
      warnings.push(
        'Test-code commit taken when run-report was called; it may differ from the commit that was tested.'
      );
  }

  if (opts.scope) meta.scope = opts.scope;
  if (opts.env) meta.environment.name = opts.env;
  if (meta.scope === 'unknown') warnings.push('Run scope unknown (pass --scope to set it).');
  if (!meta.environment.name && !meta.environment.websiteUrl) {
    warnings.push('Environment unknown (pass --env to set it).');
  }
  return meta;
}

/* ------------------------------------------------------------------- period */

function buildPeriod(root, opts) {
  const warnings = [];
  const allureDir = allureDirFor(root);
  const runMeta = readJsonSafe(path.join(allureDir, RUN_META_FILE));
  const startedMs = runMeta && runMeta.startedAt ? Date.parse(runMeta.startedAt) : NaN;
  const collected = collectResults(allureDir, Number.isNaN(startedMs) ? null : startedMs);
  if (!collected) {
    throw new Error(
      `No test results in ${rel(root, allureDir)}/ (no *-result.json). Run the tests first, or npm run clean already removed the results.`
    );
  }

  if (collected.stale && !collected.results.size && !collected.unmapped.length) {
    throw new Error(
      `All results in ${rel(root, allureDir)}/ (${collected.stale}) are older than the run recorded in run-meta.json: the latest run produced no results (compile / config error?).`
    );
  }
  if (collected.stale) {
    warnings.push(
      `Left out ${collected.stale} result(s) older than this run, which began ${timeLabel(startedMs)} UTC: ${listFirst(collected.staleList)}. ` +
        'They come from an earlier run that was not cleaned (test:tag / test:smoke do not run `pretest`), so they do not count for this period. Run `npm run clean` before the next run.'
    );
  }

  const scenarios = collectScenarios(root, warnings);
  const code = collectTestCode(root);
  const optOut = new Set(excludedTags(root));
  if (!scenarios.size) warnings.push('No TC found in docs/scenarios/*.md: the denominator is 0.');
  if (collected.unmapped.length) {
    warnings.push(
      `Ignored ${collected.unmapped.length} test result(s) whose name has no TC-… id: ${listFirst(collected.unmapped.map((n) => `"${n}"`))}. ` +
        'Name the test "TC-<ID>: <description>" so it can be counted (npm run validate:naming checks this).'
    );
  }

  const tcs = [];
  for (const [key, sc] of scenarios) {
    const c = code.get(key);
    const result = collected.results.get(key);
    const optedOut = Boolean(c && c.tags.some((t) => optOut.has(t)));
    // A TC that produced a result is automated even if its test code was not found (Gherkin, a
    // generated Scenario…); without a result, no test code means there is nothing automated.
    const manual = c ? c.tags.includes('@manual') : !result;
    let note = '';
    if (!c) note = result ? 'ran, but no test code found in tests/e2e/features' : 'no test code';
    else if (optedOut) note = c.tags.filter((t) => optOut.has(t)).join(' ');
    else if (!result) note = 'not run: outside the scope of this period';
    tcs.push({
      id: sc.id,
      title: sc.title,
      slug: sc.slug,
      feature: sc.feature,
      type: manual ? 'Manual' : 'Automated',
      status: result ? result.status : 'notexec',
      note,
    });
  }

  const orphans = [];
  for (const [key, r] of collected.results) {
    if (scenarios.has(key)) continue;
    const slugFromFile = r.testFile ? (/features\/([^/]+)\//.exec(r.testFile) || [])[1] : null;
    orphans.push({ id: r.id, status: r.status, feature: r.feature, slug: slugFromFile || '(unknown)', name: r.name });
  }
  if (orphans.length) {
    warnings.push(
      `${orphans.length} TC(s) ran but are in no docs/scenarios file, so they are not counted in the total: ` +
        `${listFirst(orphans.map((o) => `${o.id} (${o.status.toUpperCase()}, tests/e2e/features/${o.slug})`))}. ` +
        'Add the TC to a scenario file, or delete the test if the scenario was removed.'
    );
  }

  const meta = buildMeta(root, runMeta, opts, warnings);
  const id = uniquePeriodId(root, new Date());
  return {
    id,
    label: opts.label || null,
    createdAt: new Date().toISOString(),
    ...meta,
    warnings,
    tcs,
    orphans,
  };
}

/* ------------------------------------------------------------------ history */

function loadHistory(root) {
  const dir = path.join(root, HISTORY_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const period = readJsonSafe(path.join(dir, f));
      if (!period || !period.id || !Array.isArray(period.tcs)) {
        // Dropping it silently would make a period vanish from the summary without a trace.
        console.warn(`⚠️  Skipped ${HISTORY_DIR.split(path.sep).join('/')}/${f}: unreadable or malformed.`);
        return null;
      }
      // Periods saved before the statuses were merged: block / notrun are now both 'notexec'.
      for (const tc of period.tcs) if (tc.status === 'block' || tc.status === 'notrun') tc.status = 'notexec';
      return period;
    })
    .filter(Boolean)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
}

function writePeriod(root, period) {
  const file = path.join(root, HISTORY_DIR, `${period.id}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(period, null, 2)}\n`, 'utf8');
  return file;
}

function findPeriod(periods, ref) {
  const exact = periods.find((p) => p.id === ref);
  if (exact) return exact;
  // A label such as "December" repeats every year: picking the first match would let `--remove`
  // delete the wrong period, so an ambiguous label is an error and the run-id must be used.
  const byLabel = periods.filter((p) => p.label === ref);
  if (byLabel.length > 1) {
    throw new Error(
      `Label "${ref}" matches ${byLabel.length} periods (${byLabel.map((p) => p.id).join(', ')}); use the run-id instead.`
    );
  }
  if (byLabel.length === 1) return byLabel[0];
  const byPrefix = periods.filter((p) => p.id.startsWith(ref));
  return byPrefix.length === 1 ? byPrefix[0] : null;
}

/* ----------------------------------------------------------------- counting */

function emptyCounts() {
  return { pass: 0, fail: 0, skip: 0, notexec: 0, total: 0 };
}

function countOf(tcs) {
  const c = emptyCounts();
  for (const tc of tcs) {
    c[tc.status] += 1;
    c.total += 1;
  }
  return c;
}

/** slug → { slug, feature, counts } for one period. */
function screensOf(period) {
  const map = new Map();
  for (const tc of period.tcs) {
    if (!map.has(tc.slug)) map.set(tc.slug, { slug: tc.slug, feature: tc.feature, tcs: [] });
    map.get(tc.slug).tcs.push(tc);
  }
  for (const s of map.values()) s.counts = countOf(s.tcs);
  return map;
}

function percent(numerator, total) {
  return total ? `${((numerator / total) * 100).toFixed(2)} %` : 'N/A';
}

function executionCoverage(c) {
  return percent(c.pass + c.fail, c.total);
}

function successCoverage(c) {
  return percent(c.pass, c.total);
}

/* ------------------------------------------------------------------ compare */

/**
 * Compare two periods on the TCs both of them actually executed (pass / fail / skip). TCs that were
 * not executed, or exist in only one period are left out — and counted, so the reader sees how
 * much of each period the comparison does not cover.
 */
function comparePeriods(a, b) {
  const mapA = new Map(a.tcs.map((tc) => [tcKey(tc.id), tc]));
  const mapB = new Map(b.tcs.map((tc) => [tcKey(tc.id), tc]));

  const common = [];
  for (const [key, ta] of mapA) {
    const tb = mapB.get(key);
    if (tb && EXECUTED.has(ta.status) && EXECUTED.has(tb.status)) common.push({ a: ta, b: tb });
  }

  const newFail = common.filter((x) => x.a.status !== 'fail' && x.b.status === 'fail');
  const fixed = common.filter((x) => x.a.status === 'fail' && x.b.status === 'pass');
  const stillFail = common.filter((x) => x.a.status === 'fail' && x.b.status === 'fail');
  const failToSkip = common.filter((x) => x.a.status === 'fail' && x.b.status === 'skip');
  const passToSkip = common.filter((x) => x.a.status === 'pass' && x.b.status === 'skip');

  const notes = [];
  if (a.scope !== b.scope) notes.push(`Scope differs: "${a.scope}" and "${b.scope}".`);
  // The name alone is often null (no TEST_ENV / APP_ENV / NODE_ENV set), so staging vs production
  // would go unnoticed: compare the recorded URLs as well.
  const envOf = (p) => {
    const e = p.environment || {};
    return [e.name, e.websiteUrl, e.apiUrl].map((v) => v || 'unknown').join(' · ');
  };
  if (envOf(a) !== envOf(b)) notes.push(`Environment differs: "${envOf(a)}" and "${envOf(b)}".`);
  const sha = (p) => (p.commits && p.commits.test && p.commits.test.sha) || null;
  if (sha(a) !== sha(b))
    notes.push(
      `Test-code commit differs: ${(sha(a) || 'unknown').slice(0, 8)} and ${(sha(b) || 'unknown').slice(0, 8)}.`
    );
  const apps = (p) =>
    ((p.commits && p.commits.apps) || [])
      .map((x) => `${x.repo}@${x.sha.slice(0, 8)}`)
      .sort()
      .join(',');
  if (apps(a) !== apps(b)) notes.push(`App commit differs: "${apps(a) || 'unknown'}" and "${apps(b) || 'unknown'}".`);

  const keep = new Set(common.map((x) => tcKey(x.a.id)));
  const countCommon = (side) => countOf(common.map((x) => x[side]));
  return {
    a,
    b,
    commonTotal: common.length,
    excludedFromA: a.tcs.filter((tc) => !keep.has(tcKey(tc.id))).length,
    excludedFromB: b.tcs.filter((tc) => !keep.has(tcKey(tc.id))).length,
    countsA: countCommon('a'),
    countsB: countCommon('b'),
    fullA: countOf(a.tcs),
    fullB: countOf(b.tcs),
    newFail,
    fixed,
    stillFail,
    failToSkip,
    passToSkip,
    notes,
  };
}

/* ----------------------------------------------------------------- markdown */

function tcLine(x) {
  const tc = x.b || x;
  return `- \`${tc.id}\` — ${tc.title || ''} _(${tc.slug})_`;
}

function listSection(title, items, empty = '_none_') {
  const out = [`### ${title} (${items.length})`, ''];
  if (!items.length) out.push(empty);
  else {
    out.push(...items.slice(0, MAX_LIST_ROWS).map(tcLine));
    if (items.length > MAX_LIST_ROWS)
      out.push(`- … and ${items.length - MAX_LIST_ROWS} more (see summary.xlsx → Compare)`);
  }
  out.push('');
  return out;
}

function deltaCell(a, b) {
  const d = b - a;
  return `${b} (${d > 0 ? '+' : ''}${d})`;
}

function compareMarkdown(cmp, { heading = '## Compare with the previous period' } = {}) {
  const { a, b } = cmp;
  const out = [
    heading,
    '',
    `**${periodTitle(a)}** → **${periodTitle(b)}** — compared on ${cmp.commonTotal} TC executed in both periods (${cmp.excludedFromA} of the earlier and ${cmp.excludedFromB} of the later period left out: not executed or only in one period).`,
    '',
  ];
  if (cmp.notes.length) out.push(...cmp.notes.map((n) => `> ⚠️ ${n}`), '');
  out.push('| | Pass | Fail | Skip |', '|---|---|---|---|');
  out.push(`| ${periodTitle(a)} | ${cmp.countsA.pass} | ${cmp.countsA.fail} | ${cmp.countsA.skip} |`);
  out.push(
    `| ${periodTitle(b)} | ${deltaCell(cmp.countsA.pass, cmp.countsB.pass)} | ${deltaCell(cmp.countsA.fail, cmp.countsB.fail)} | ${deltaCell(cmp.countsA.skip, cmp.countsB.skip)} |`,
    ''
  );
  out.push(...listSection('Newly FAIL', cmp.newFail));
  out.push(...listSection('FAIL → PASS', cmp.fixed));
  out.push(...listSection('Still FAIL', cmp.stillFail));
  if (cmp.failToSkip.length) out.push(...listSection('FAIL → SKIP', cmp.failToSkip));
  if (cmp.passToSkip.length) out.push(...listSection('PASS → SKIP', cmp.passToSkip));
  return out;
}

function summaryMarkdown(periods) {
  const latest = periods[periods.length - 1];
  const prev = periods.length > 1 ? periods[periods.length - 2] : null;
  const sha = latest.commits && latest.commits.test && latest.commits.test.sha;
  const out = [
    '# Test run summary',
    '',
    `Latest period: **${periodTitle(latest)}** (\`${latest.id}\`)`,
    '',
    `- Scope: ${latest.scope}`,
    `- Environment: ${(latest.environment && latest.environment.name) || 'unknown'}${latest.environment && latest.environment.websiteUrl ? ` (${latest.environment.websiteUrl})` : ''}`,
    `- Test code commit: ${sha ? sha.slice(0, 8) : 'unknown'}${latest.commits && latest.commits.test && latest.commits.test.dirty ? ' (uncommitted changes)' : ''}${latest.commits && latest.commits.atReportTime ? ' — taken at report time' : ''}`,
    `- App commit: ${((latest.commits && latest.commits.apps) || []).map((x) => `${x.repo}@${x.sha.slice(0, 8)}`).join(', ') || 'unknown'}`,
    '',
    '## Periods',
    '',
    '| Period | Scope | Pass | Fail | Skip | Not executed | Total | Execution coverage | Successful coverage |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const p of periods) {
    const k = countOf(p.tcs);
    out.push(
      `| ${periodTitle(p)} | ${p.scope} | ${k.pass} | ${k.fail} | ${k.skip} | ${k.notexec} | ${k.total} | ${executionCoverage(k)} | ${successCoverage(k)} |`
    );
  }
  out.push(
    '',
    '_Execution coverage = (Pass + Fail) / Total TC. Successful coverage = Pass / Total TC. Total TC = every TC in docs/scenarios/._',
    '',
    '_Skip = the TC was run, but the test stopped without a pass or fail verdict (for example, a precondition was not met)._',
    '',
    '_Not executed = The TC was not run and has no test result. The reason is provided in the Note column of the Details sheet, such as no test code, @manual / @skip / @example tags, or exclusion from the current run (e.g. only @smoke tests were run)._',
    ''
  );
  if (prev) out.push(...compareMarkdown(comparePeriods(prev, latest)));
  else
    out.push(
      '## Compare with the previous period',
      '',
      '_This is the first period — nothing to compare with yet._',
      ''
    );
  const failing = latest.tcs.filter((tc) => tc.status === 'fail');
  out.push(
    ...listSection(
      'FAIL in the latest period',
      failing.map((tc) => ({ b: tc }))
    )
  );
  if (latest.warnings && latest.warnings.length)
    out.push('## Warnings', '', ...latest.warnings.map((w) => `- ${w}`), '');
  return `${out.join('\n')}\n`;
}

/* --------------------------------------------------------------------- main */

function parseArgs(argv) {
  const opts = {
    label: null,
    scope: null,
    env: null,
    compare: null,
    remove: null,
    dryRun: false,
    rebuild: false,
    help: false,
  };
  let i = 2;
  // A value must exist and must not be the next option: `--scope --dry-run` would otherwise take
  // "--dry-run" as the scope and silently record a period.
  const value = (name) => {
    const next = argv[++i];
    if (next === undefined || next.startsWith('--')) throw new Error(`${name} needs a value`);
    return next;
  };
  for (; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--label') opts.label = value(arg);
    else if (arg === '--scope') opts.scope = value(arg);
    else if (arg === '--env') opts.env = value(arg);
    else if (arg === '--remove') opts.remove = value(arg);
    else if (arg === '--compare') {
      const first = value(arg);
      const second = argv[i + 1];
      if (second === undefined || second.startsWith('--'))
        throw new Error('--compare needs two periods: --compare <A> <B>');
      i += 1;
      opts.compare = [first, second];
    } else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--rebuild') opts.rebuild = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new Error(`Invalid option: ${arg}`);
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: node scripts/run-report.js [options]

Records the latest test run as one period and rebuilds test-history/summary.xlsx + summary.md.

  --label "<text>"    name the period (e.g. "December"); shown instead of the date
  --scope <text>      scope of the run, when allure-results/run-meta.json is missing
  --env <name>        environment of the run, when run-meta.json is missing
  --dry-run           compute and print the summary, write nothing
  --compare <A> <B>   compare two recorded periods (id, label or unique id prefix) → test-history/compare/<A>__<B>.md
  --remove <id>       delete one recorded period and rebuild the summary
  --rebuild           rebuild summary.xlsx + summary.md from test-history/history/ (adds no period; e.g. after the Excel was open and could not be written)
  -h, --help          this help

Periods live in test-history/history/<id>.json (commit these). summary.xlsx is regenerated, not committed.`);
}

async function writeOutputs(root, periods) {
  const { writeWorkbook } = require('./lib/run-report-xlsx');
  const latest = periods[periods.length - 1];
  const prev = periods.length > 1 ? periods[periods.length - 2] : null;
  const xlsx = path.join(root, SUMMARY_XLSX);
  fs.mkdirSync(path.dirname(xlsx), { recursive: true });
  fs.writeFileSync(path.join(root, SUMMARY_MD), summaryMarkdown(periods), 'utf8');
  try {
    await writeWorkbook(xlsx, periods, {
      comparison: prev ? comparePeriods(prev, latest) : null,
      helpers: { screensOf, countOf, executionCoverage, successCoverage, periodTitle, dateFromId },
    });
  } catch (error) {
    throw new Error(
      `Could not write ${rel(root, xlsx)}: ${error.message}. Close the file if it is open, then run: npm run report:run -- --rebuild`
    );
  }
  return { xlsx, md: path.join(root, SUMMARY_MD) };
}

async function main(argv = process.argv, root = process.cwd()) {
  const opts = parseArgs(argv);
  if (opts.help) return printHelp();

  if (opts.compare) {
    const periods = loadHistory(root);
    const [a, b] = opts.compare.map((ref) => findPeriod(periods, ref));
    if (!a || !b) {
      throw new Error(
        `Period "${!a ? opts.compare[0] : opts.compare[1]}" not found. Existing periods: ${periods.map((p) => p.id).join(', ') || '(none)'}`
      );
    }
    const md = `${compareMarkdown(comparePeriods(a, b), { heading: '# Compare periods' }).join('\n')}\n`;
    const file = path.join(root, COMPARE_DIR, `${a.id}__${b.id}.md`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, md, 'utf8');
    console.log(md);
    console.log(`Wrote ${rel(root, file)}`);
    return;
  }

  if (opts.rebuild) {
    const periods = loadHistory(root);
    if (!periods.length) throw new Error('No periods in test-history/history/ to rebuild the summary from.');
    await writeOutputs(root, periods);
    console.log(`Rebuilt the summary from ${periods.length} period(s).`);
    return;
  }

  if (opts.remove) {
    const periods = loadHistory(root);
    const target = findPeriod(periods, opts.remove);
    if (!target) {
      throw new Error(
        `Period "${opts.remove}" not found. Existing periods: ${periods.map((p) => p.id).join(', ') || '(none)'}`
      );
    }
    fs.rmSync(path.join(root, HISTORY_DIR, `${target.id}.json`));
    const left = loadHistory(root);
    if (left.length) {
      await writeOutputs(root, left);
      console.log(`Removed period ${target.id}; summary rebuilt from ${left.length} remaining period(s).`);
    } else {
      for (const f of [SUMMARY_XLSX, SUMMARY_MD]) fs.rmSync(path.join(root, f), { force: true });
      console.log(`Removed period ${target.id}; history is empty, summary deleted.`);
    }
    return;
  }

  const period = buildPeriod(root, opts);
  const periods = [...loadHistory(root), period];

  if (opts.dryRun) {
    console.log(summaryMarkdown(periods));
    console.log('[dry-run] Nothing written to test-history/.');
    return;
  }

  const file = writePeriod(root, period);
  let out;
  try {
    out = await writeOutputs(root, periods);
  } catch (error) {
    throw new Error(`Period ${period.id} was saved (${rel(root, file)}), but: ${error.message}`);
  }
  const k = countOf(period.tcs);
  console.log(`New period: ${periodTitle(period)} (${period.id}) — scope: ${period.scope}`);
  console.log(`  Pass ${k.pass} · Fail ${k.fail} · Skip ${k.skip} · Not executed ${k.notexec} · Total ${k.total}`);
  console.log(`  Execution coverage ${executionCoverage(k)} · Successful coverage ${successCoverage(k)}`);
  for (const w of period.warnings) console.log(`  ⚠️  ${w}`);
  console.log(`Wrote:\n  ${rel(root, file)}\n  ${rel(root, out.xlsx)}\n  ${rel(root, out.md)}`);
}

module.exports = {
  periodIdFor,
  collectScenarios,
  collectTestCode,
  collectResults,
  buildPeriod,
  comparePeriods,
  findPeriod,
  loadHistory,
  countOf,
  screensOf,
  executionCoverage,
  successCoverage,
  summaryMarkdown,
  main,
};

if (require.main === module) {
  main().catch((error) => {
    console.error(`run-report: ${error.message}`);
    process.exit(1);
  });
}
