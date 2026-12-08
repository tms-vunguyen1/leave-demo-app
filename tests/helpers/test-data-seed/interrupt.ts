import { isTestDataSeedAutoCleanup, isTestDataSeedEnabled } from './config';

const SIGNALS: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];
const CLEANUP_BUDGET_MS = 8_000;

type CleanupTask = () => Promise<void>;

const tasks: CleanupTask[] = [];
let installed = false;
let handling = false;

const exitCodeFor = (signal: NodeJS.Signals): number => (signal === 'SIGINT' ? 130 : 143);

/**
 * Ctrl-C / CI timeout would otherwise leave every record of the run behind. CodeceptJS installs
 * no signal handler of its own, so this one owns the exit: run every registered cleanup within a
 * hard budget, then exit with the conventional 128+signal code. Whatever could not be deleted
 * stays in the ledger for `npm run test:cleanup-orphans`.
 *
 * Callers register separately (scenario data from the helper, bootstrap data from the bootstrap
 * hook) because they are tracked by different clients.
 *
 * Taking over Ctrl-C also takes over the habit of pressing it again to kill a process that is
 * taking its time, so the second press exits straight away instead of starting another cleanup
 * pass alongside the first and waiting out the budget twice.
 *
 * Note: Node delivers process signals on the main thread only, so inside a `run-workers` worker
 * this never fires. The main process makes up for it by sweeping the ledger for records written
 * under its own pid, which is the pid its worker threads share.
 */
export function registerSeedCleanupOnInterrupt(task: CleanupTask): void {
  // Only take ownership of Ctrl-C when there is seeded data to lose.
  if (!isTestDataSeedEnabled()) {
    return;
  }

  tasks.push(task);

  if (installed) {
    return;
  }
  installed = true;

  for (const signal of SIGNALS) {
    process.on(signal, () => {
      if (handling) {
        // Second press: the user wants out now. The ledger keeps whatever cleanup did not reach.
        process.exit(exitCodeFor(signal));
      }
      handling = true;
      void handleSignal(signal);
    });
  }
}

async function handleSignal(signal: NodeJS.Signals): Promise<void> {
  const exitCode = exitCodeFor(signal);

  if (!isTestDataSeedAutoCleanup()) {
    process.exit(exitCode);
  }

  // eslint-disable-next-line no-console
  console.warn(
    `\n[testDataSeed] ${signal} received — removing seeded records (max ${CLEANUP_BUDGET_MS}ms, press again to exit now)…`
  );

  const runAll = async () => {
    for (const task of tasks) {
      await task().catch(() => undefined);
    }
  };

  try {
    await Promise.race([runAll(), new Promise((resolve) => setTimeout(resolve, CLEANUP_BUDGET_MS))]);
  } catch {
    // Best effort only — the ledger still holds whatever survived.
  }

  process.exit(exitCode);
}
