import { isMainThread } from 'worker_threads';

/**
 * True when this process/thread is a child of a multi-process CodeceptJS run:
 * - `codeceptjs run-workers` spawns worker_threads (`npm run test:parallel`);
 * - `codeceptjs run-multiple` forks `codeceptjs run --child <id>` (`npm run test:responsive`).
 *
 * Both runners call `bootstrap`/`teardown` inside every child, so run-scope data would be
 * seeded once per child. Those runners also call `bootstrapAll`/`teardownAll` exactly once in
 * the parent — that is where shared data belongs.
 */
export function isRunnerChildProcess(): boolean {
  return !isMainThread || process.argv.includes('--child');
}
