import { clearBootstrapManifest, readBootstrapManifest } from '../tests/helpers/test-data-seed/bootstrapManifest';
import {
  readPendingLedgerFiles,
  removePendingRecord,
  writeLedgerFileRecords,
} from '../tests/helpers/test-data-seed/ledger';
import { TrackedSeedRecord } from '../tests/helpers/test-data-seed/types';

import { getRunScopeTestDataSeedClient } from './runScopeTestDataSeed';

async function tryDelete(record: TrackedSeedRecord, label: string): Promise<boolean> {
  try {
    await getRunScopeTestDataSeedClient().deleteEntity(record.entityKey, record.id, record.authRole, record.account);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // eslint-disable-next-line no-console
    console.warn(`[testDataSeed] ${label} warning: ${message}`);
    return false;
  }
}

/**
 * Delete whatever `bootstrapEntities` created, from the manifest rather than from memory, so the
 * records go away even when bootstrap ran in a different module instance.
 */
export async function cleanupBootstrapRecords(): Promise<void> {
  const records = readBootstrapManifest();

  for (let i = records.length - 1; i >= 0; i -= 1) {
    const record = records[i];
    if (await tryDelete(record, 'teardown')) {
      removePendingRecord(record);
    }
  }

  clearBootstrapManifest();
}

/**
 * Delete every record still ledgered by *this process*, including the ones its `run-workers`
 * worker threads wrote: worker threads share the parent's pid, and Node delivers signals to the
 * main thread only, so on Ctrl-C the parent is the only one that can clean a worker's data.
 */
export async function cleanupOwnLedgerRecords(): Promise<void> {
  const mine = readPendingLedgerFiles().filter((entry) => entry.owner.pid === process.pid);

  // The bootstrap records sit in both the ledger and the manifest. The manifest pass owns them
  // and has to run last (they are the parents), so skip them here instead of deleting twice.
  const manifestOwned = new Set(readBootstrapManifest().map((record) => `${record.entityKey}#${record.id}`));

  for (const entry of mine) {
    const stillPending: TrackedSeedRecord[] = [];
    for (let i = entry.records.length - 1; i >= 0; i -= 1) {
      const record = entry.records[i];
      if (manifestOwned.has(`${record.entityKey}#${record.id}`)) {
        stillPending.unshift(record);
        continue;
      }
      if (!(await tryDelete(record, 'interrupt'))) {
        stillPending.unshift(record);
      }
    }
    writeLedgerFileRecords(entry.path, entry.owner, stillPending);
  }
}

/**
 * Everything the main process should remove at the end of a run — or on Ctrl-C.
 *
 * Children before parents: records a test seeded usually reference the shared fixtures created
 * at bootstrap, and an API with foreign keys refuses to delete a row that is still referenced.
 * The ledger holds the test-seeded records, the manifest holds the bootstrap ones.
 */
export async function cleanupRunScopeSeedData(): Promise<void> {
  await cleanupOwnLedgerRecords();
  await cleanupBootstrapRecords();
}
