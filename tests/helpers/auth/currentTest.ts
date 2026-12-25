/**
 * Tags of the test running in this worker, set by AuthHelper before each test. `getRoleAccount` reads
 * them to honour `auth.accountRules`; outside a test (the parent process, bootstrap, preflight) there
 * are none and the worker's own account is used.
 */
let currentTags: string[] = [];
let inTest = false;

export function setCurrentTestTags(tags: string[] | undefined): void {
  inTest = tags !== undefined;
  currentTags = tags ? [...tags] : [];
}

export function getCurrentTestTags(): string[] {
  return currentTags;
}

/** True between a test's `_before` and `_after`. */
export function isInTest(): boolean {
  return inTest;
}
