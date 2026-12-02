/**
 * Reproduces a `run-workers` Ctrl-C: the parent registers the interrupt cleanup (as the bootstrap
 * hook does), a worker thread seeds a record the way a test would, then the parent gets SIGINT.
 * The worker never sees the signal — only the parent can delete that record.
 */
import { isMainThread, parentPort, Worker } from 'worker_threads';

import codeceptBootstrap from '../../../config/codeceptBootstrap';
import TestDataSeedHelper from '../../helpers/test-data-seed.helper';

async function runWorker(): Promise<void> {
  const helper = new TestDataSeedHelper({});
  const { id } = await helper.seedTestData('product');
  parentPort?.postMessage({ seededId: id });
  // Stay alive like a real worker mid-suite.
  setInterval(() => undefined, 1_000);
}

async function runParent(): Promise<void> {
  // The bootstrap hook is what installs the signal handler in a real run.
  await codeceptBootstrap();

  const worker = new Worker(__filename, {
    execArgv: process.execArgv,
    env: process.env,
  });

  await new Promise<void>((resolve) => worker.on('message', () => resolve()));

  process.kill(process.pid, 'SIGINT');
  setTimeout(() => process.exit(99), 6_000);
}

void (isMainThread ? runParent() : runWorker());
