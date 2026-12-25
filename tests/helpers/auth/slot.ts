import { workerData } from 'node:worker_threads';

/**
 * Which parallel slot is this process, and how many are there?
 *
 * Measured on CodeceptJS 3.7.2: `run-workers`
 * hands each worker thread `workerData.workerIndex` counting from 1; `run-multiple` forks one
 * process per run with `--child <runId>.<name>:<browser>`, `runId` counting from 1 and restarting
 * for every command. A slot is 0-based so it indexes an account list directly.
 */

export type RunnerKind = 'single' | 'workers' | 'multiple-child';

export interface RunnerSlot {
  kind: RunnerKind;
  /** 0-based position of this worker/child among its siblings; 0 for a single run. */
  slot: number;
}

export type WorkerThreadData = { workerIndex?: unknown } | null | undefined;

/** Slot of the current process. Arguments default to the real process; tests pass fakes. */
export function detectSlot(argv: string[] = process.argv, threadData: WorkerThreadData = workerData): RunnerSlot {
  const workerIndex = threadData?.workerIndex;
  if (workerIndex !== undefined) {
    if (typeof workerIndex !== 'number' || !Number.isInteger(workerIndex) || workerIndex < 1) {
      throw new Error(`Unexpected run-workers workerIndex ${JSON.stringify(workerIndex)} (expected an integer >= 1).`);
    }
    return { kind: 'workers', slot: workerIndex - 1 };
  }

  const child = optionValue(argv, '--child');
  if (child !== undefined) {
    const runId = /^(\d+)\./.exec(child)?.[1];
    if (!runId || Number(runId) < 1) {
      throw new Error(
        `Unexpected run-multiple --child value "${child}" (expected "<runId>.<name>:<browser>", runId >= 1).`
      );
    }
    return { kind: 'multiple-child', slot: Number(runId) - 1 };
  }

  return { kind: 'single', slot: 0 };
}

/** Value of `--name value` or `--name=value`; undefined when absent. */
export function optionValue(argv: string[], name: string): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === name) return argv[i + 1];
    if (argv[i].startsWith(`${name}=`)) return argv[i].slice(name.length + 1);
  }
  return undefined;
}

/** Options of run-workers / run-multiple that consume the next token (bin/codecept.js). */
const VALUE_OPTIONS = new Set([
  '-c',
  '--config',
  '-g',
  '--grep',
  '-f',
  '--fgrep',
  '--profile',
  '-p',
  '--plugins',
  '-O',
  '--reporter-options',
  '-R',
  '--reporter',
]);
/** `--override [value]` takes a value only when one follows. */
const OPTIONAL_VALUE_OPTIONS = new Set(['-o', '--override']);

/** Positional arguments after the command name, in order, with options and their values removed. */
export function positionalsAfter(argv: string[], command: string): string[] | undefined {
  const start = argv.indexOf(command);
  if (start === -1) return undefined;
  const positionals: string[] = [];
  for (let i = start + 1; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('-')) {
      if (token.includes('=')) continue;
      if (VALUE_OPTIONS.has(token)) i++;
      else if (OPTIONAL_VALUE_OPTIONS.has(token) && argv[i + 1] && !argv[i + 1].startsWith('-')) i++;
      continue;
    }
    positionals.push(token);
  }
  return positionals;
}

type CreateRuns = (selectedRuns: string[], config: unknown) => unknown[];

/** CodeceptJS's own expansion of profiles into runs (browsers, viewports, chunks) — not re-implemented here. */
function defaultCreateRuns(selectedRuns: string[], config: unknown): unknown[] {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('codeceptjs/lib/command/run-multiple/collection').createRuns(selectedRuns, config);
}

/**
 * How many parallel workers/children the command that started this process asked for, read from
 * its arguments. `undefined` for a single run (or a command line we do not recognise).
 *
 * - `run-workers <N>`: N as requested. CodeceptJS starts fewer when there are fewer suites/tests
 *   than N (empty groups never run), so this is an upper bound; the run-workers wrapper counts
 *   the real groups itself.
 * - `run-multiple <profiles…>`: the number of runs CodeceptJS expands the profiles into.
 *
 * Needs the parent's argv: a `run-multiple` child only sees `run --child …`.
 */
export function detectWorkerCount(
  argv: string[] = process.argv,
  config: { multiple?: Record<string, unknown> } = {},
  createRuns: CreateRuns = defaultCreateRuns
): number | undefined {
  const workers = positionalsAfter(argv, 'run-workers');
  if (workers) {
    if (workers.length > 1) {
      throw new Error(
        `Nested parallel runs are not supported: run-workers was given profiles (${workers.slice(1).join(', ')}). ` +
          'Use run-workers or run-multiple, not both — the worker count (and so the accounts needed) would be wrong.'
      );
    }
    const requested = workers[0];
    if (!/^\d+$/.test(requested ?? '') || Number(requested) < 1) {
      throw new Error(`run-workers needs a worker count >= 1, got "${requested ?? ''}".`);
    }
    return Number(requested);
  }

  const multiple = positionalsAfter(argv, 'run-multiple');
  if (multiple) {
    const selected = argv.includes('--all') ? ['all'] : multiple;
    return createRuns(selected, config).length;
  }
  return undefined;
}
