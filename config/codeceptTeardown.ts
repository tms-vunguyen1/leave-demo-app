import { cleanupRunScopeSeedData } from './cleanupBootstrapRecords';
import { isRunnerChildProcess } from './isRunnerChildProcess';
import { isTestDataSeedAutoCleanup, isTestDataSeedEnabled } from './runScopeTestDataSeed';

/**
 * Mirror of config/codeceptBootstrap.ts — removes the run-scope fixtures it created, plus any
 * record a test left in the ledger (a scenario whose own cleanup failed, or run-scope data whose
 * `_finishTest` hook has not drained yet). Children are deleted before the shared fixtures.
 *
 * Children of a parallel run are skipped: `run-workers` worker threads share the parent's pid, so
 * a worker sweeping "its own" records would delete the data of the workers still running.
 */
export = async function codeceptTeardown(): Promise<void> {
  if (isRunnerChildProcess() || !isTestDataSeedEnabled() || !isTestDataSeedAutoCleanup()) {
    return;
  }

  await cleanupRunScopeSeedData();
};
