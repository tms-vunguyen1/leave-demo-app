import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

/**
 * `allure-results/run-meta.json` — the context of a test run that Allure does not record: which
 * scope was run (full, a tag, a run-multiple profile), against which environment, and which
 * commits of the test code and the app under test. Skill `run-report` reads it together with the
 * Allure results to build one reporting period (see .claude/skills/run-report/SKILL.md).
 *
 * Written at bootstrap (start of the run) and completed on process exit (end time + exit code).
 * It sits next to the Allure results on purpose: both describe the same, latest run and both are
 * overwritten by the next one.
 *
 * Only an allow-list of fields is written. Never copy `process.env` or a raw URL into it — a URL can
 * carry credentials (`https://user:pass@host`), so only its origin is kept.
 */
export const RUN_META_FILE = 'run-meta.json';

export interface RunMeta {
  /** `full`, `@tag`, `profile:<name>` or `grep:<pattern>`. */
  scope: string;
  /** True when the opt-out tags (@manual / @skip) were deliberately included in the run. */
  includesExcludedTags: boolean;
  /** The CodeceptJS command line, minus the node/script prefix (no secrets live in argv here). */
  command: string;
  environment: {
    name: string | null;
    websiteUrl: string | null;
    apiUrl: string | null;
  };
  commits: {
    test: { sha: string | null; dirty: boolean };
    apps: { repo: string; sha: string }[];
  };
  startedAt: string;
  /** E2E_BATCH of the run: `parallel`, `serial`, or `parallel+serial` once `test:batches` ran both. */
  batch?: string;
  endedAt?: string;
  exitCode?: number;
}

/** Pulls the included tags out of a `--grep` value built by `buildIncludeTagGrep` (`(?=.*@tag(?![\w-]))`). */
function includedTagsFromGrep(grep: string): string[] {
  const tags = new Set<string>();
  for (const match of grep.matchAll(/\(\?=\.\*(@[\w-]+)/g)) {
    tags.add(match[1]);
  }
  return [...tags];
}

/** Value of `--grep <v>` / `--grep=<v>` / `-g <v>`, or undefined. */
function readGrepArg(argv: string[]): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--grep' || arg === '-g') return argv[i + 1];
    if (arg.startsWith('--grep=')) return arg.slice('--grep='.length);
  }
  return undefined;
}

/**
 * Derives the run scope from how CodeceptJS was started.
 * - `run-multiple <profile>` → `profile:<profile>` (smoke, api, responsive, …)
 * - `--grep` that includes a tag → `@tag` (what `npm run test:tag` passes)
 * - any other `--grep` → `grep:<pattern>`
 * - otherwise `full` (the default opt-out exclusion of @manual / @skip still applies).
 */
export function resolveRunScope(argv: string[]): string {
  const multiple = argv.indexOf('run-multiple');
  if (multiple >= 0) {
    const profile = argv.slice(multiple + 1).find((arg) => !arg.startsWith('-'));
    if (profile) return `profile:${profile}`;
  }

  const grep = readGrepArg(argv);
  if (grep) {
    const tags = includedTagsFromGrep(grep);
    return tags.length ? tags.join(' ') : `grep:${grep}`;
  }
  return 'full';
}

/** Origin only (`https://host:port`) — never userinfo, path or query. */
export function safeOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function git(args: string[], cwd: string): string | null {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    }).trim();
  } catch {
    return null;
  }
}

/** Commit of the app repositories cloned for cross-checking (`.app-under-test/<repo-key>/`). */
function appCommits(root: string): { repo: string; sha: string }[] {
  const dir = path.join(root, '.app-under-test');
  if (!fs.existsSync(dir)) return [];
  const commits: { repo: string; sha: string }[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const sha = git(['rev-parse', 'HEAD'], path.join(dir, entry.name));
    if (sha) commits.push({ repo: entry.name, sha });
  }
  return commits;
}

export function buildRunMeta(
  options: { root?: string; argv?: string[]; env?: NodeJS.ProcessEnv; now?: Date } = {}
): RunMeta {
  const root = options.root ?? process.cwd();
  const argv = options.argv ?? process.argv.slice(2);
  const env = options.env ?? process.env;

  const testSha = git(['rev-parse', 'HEAD'], root);
  const dirty =
    testSha !== null && (git(['status', '--porcelain', '--', '.', ':(exclude)test-history'], root) ?? '') !== '';

  return {
    scope: resolveRunScope(argv),
    includesExcludedTags: env.CODECEPT_INCLUDE_EXCLUDED_TAGS === '1',
    command: argv.join(' '),
    environment: {
      name: env.TEST_ENV || env.APP_ENV || env.NODE_ENV || null,
      websiteUrl: safeOrigin(env.WEBSITE_URL),
      apiUrl: safeOrigin(env.API_URL),
    },
    commits: { test: { sha: testSha, dirty }, apps: appCommits(root) },
    startedAt: (options.now ?? new Date()).toISOString(),
  };
}

export function runMetaPath(root: string = process.cwd(), env: NodeJS.ProcessEnv = process.env): string {
  return path.resolve(root, env.ALLURE_RESULTS_DIR || 'allure-results', RUN_META_FILE);
}

function readRunMeta(file: string): RunMeta | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as RunMeta;
  } catch {
    return null;
  }
}

function writeJson(file: string, data: RunMeta): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

/**
 * Writes the run context at the start of a run and completes it when the process exits.
 * Never throws: failing to record the context must not fail the test run.
 */
export function recordRunMeta(options: { root?: string; argv?: string[]; env?: NodeJS.ProcessEnv } = {}): void {
  try {
    const env = options.env ?? process.env;
    const file = runMetaPath(options.root, env);
    let meta: RunMeta = buildRunMeta(options);
    let previousExit = 0;
    if (env.E2E_BATCH) meta.batch = env.E2E_BATCH;
    // `test:batches` = a parallel process, then a serial one, over the same allure-results/. The serial
    // batch continues that run instead of replacing it: keeping batch 1's startedAt is what keeps
    // run-report / bug-report from treating batch 1's results as a stale earlier run.
    // ponytail: a standalone `test:serial` right after an old `test:parallel` (no clean in between) is merged
    // too; a run id shared by both processes would tell them apart if that case matters.
    if (env.E2E_BATCH === 'serial') {
      const prev = readRunMeta(file);
      if (prev && prev.batch === 'parallel' && prev.startedAt) {
        meta = {
          ...meta,
          startedAt: prev.startedAt,
          batch: 'parallel+serial',
          command: `${prev.command} ; ${meta.command}`,
        };
        previousExit = prev.exitCode ?? 0;
      }
    }
    writeJson(file, meta);

    process.once('exit', (code) => {
      try {
        writeJson(file, { ...meta, endedAt: new Date().toISOString(), exitCode: Math.max(code, previousExit) });
      } catch {
        // best effort — the start-of-run record is already on disk
      }
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn(`[run-meta] could not record the run context: ${(error as Error).message}`);
  }
}
