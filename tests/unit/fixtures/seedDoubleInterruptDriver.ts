/**
 * Child process for the double Ctrl-C test: the bootstrap hook seeds the shared fixtures and
 * installs the interrupt cleanup, then SIGINT is raised twice — the habit of pressing Ctrl-C
 * again on a process that is taking its time.
 *
 * The bootstrap cleanup reads the ledger and the manifest from disk on every call, so a second
 * pass started alongside the first re-reads records the first pass has not finished deleting and
 * re-issues their DELETEs — the run then sits there until the cleanup budget expires. Exits 99 if
 * the second press did not get out immediately.
 */
import codeceptBootstrap from '../../../config/codeceptBootstrap';

async function main(): Promise<void> {
  await codeceptBootstrap();

  process.kill(process.pid, 'SIGINT');
  setTimeout(() => process.kill(process.pid, 'SIGINT'), 300);
  setTimeout(() => process.exit(99), 3_000);
}

void main();
