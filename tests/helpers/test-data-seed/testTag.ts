import { detectSlot } from '../auth/slot';

/**
 * `{{testTag}}` = `<runId>-w<slot>-<TC-ID>`: unique per run, per worker and per test case, so two
 * workers (or two runs sharing an environment) never create records with the same label and a test
 * can filter a shared list down to what it created itself.
 */

let currentTestCase: string | undefined;
let generatedRunId: string | undefined;

const SAFE = /[^A-Za-z0-9-]+/g;

/** Id of the test running in this worker: the first `@TC-…` tag, else the `TC-<ID>:` title prefix. */
export function testCaseIdOf(test: { tags?: string[]; title?: string }): string | undefined {
  const tag = (test.tags ?? []).find((item) => /^@TC-/.test(item));
  if (tag) return tag.slice(1);
  return /(?:^|@)(TC-[\w-]+)/.exec(test.title ?? '')?.[1];
}

export function setCurrentTestCase(id: string | undefined): void {
  currentTestCase = id;
}

/**
 * Id shared by every worker of one run. The parent of run-workers/run-multiple sets
 * `TEST_RUN_ID` before the children exist (they inherit the environment); a plain run makes one up.
 */
export function ensureRunId(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.TEST_RUN_ID?.trim();
  if (configured) return configured.replace(SAFE, '-');
  if (!generatedRunId) generatedRunId = Date.now().toString(36);
  env.TEST_RUN_ID = generatedRunId;
  return generatedRunId;
}

export function buildTestTag(): string {
  return `${ensureRunId()}-w${detectSlot().slot}-${(currentTestCase ?? 'no-tc').replace(SAFE, '-')}`;
}
