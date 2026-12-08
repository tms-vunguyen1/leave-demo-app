/**
 * Worker thread for the parallel-run guard test: `bootstrap` must seed nothing inside a worker,
 * because `bootstrapAll` already seeded in the parent.
 */
import { parentPort } from 'worker_threads';

import codeceptBootstrap from '../../../config/codeceptBootstrap';
import { isRunnerChildProcess } from '../../../config/isRunnerChildProcess';

async function main(): Promise<void> {
  await codeceptBootstrap();
  parentPort?.postMessage({ isChild: isRunnerChildProcess() });
}

void main();
