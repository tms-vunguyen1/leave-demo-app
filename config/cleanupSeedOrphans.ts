/**
 * Delete records a killed run left behind (`npm run test:cleanup-orphans`).
 *
 * Every seeded record is written to the ledger as it is created and removed once deleted, so
 * whatever is still there belongs to a run that never reached its teardown. Ledger files whose
 * owning process is still alive are skipped — deleting those would pull data out from under a
 * run in progress. Pass `--force` to include them anyway.
 */
import * as dotenv from 'dotenv';

import {
  getLedgerDirectory,
  readPendingLedgerFiles,
  writeLedgerFileRecords,
} from '../tests/helpers/test-data-seed/ledger';

import { applyConfigToEnv } from './loadProjectConfig';
import { getRunScopeTestDataSeedClient, isTestDataSeedEnabled } from './runScopeTestDataSeed';

dotenv.config();
applyConfigToEnv();

const force = process.argv.includes('--force');

async function main(): Promise<void> {
  const ledgers = readPendingLedgerFiles();

  if (!ledgers.length) {
    console.log(`No orphan test data found (${getLedgerDirectory()}).`);
    return;
  }

  const running = ledgers.filter((entry) => entry.ownerAlive);
  const targets = force ? ledgers : ledgers.filter((entry) => !entry.ownerAlive);

  for (const entry of running) {
    const verb = force ? 'INCLUDING' : 'skipping';
    console.warn(
      `${verb} ${entry.records.length} record(s) from pid ${entry.owner.pid} — that run is still in progress.`
    );
  }

  if (!targets.length) {
    console.log('Nothing to clean: every remaining record belongs to a run that is still going.');
    console.log('Re-run with --force once it has finished, if records are still listed.');
    return;
  }

  if (!isTestDataSeedEnabled()) {
    const total = targets.reduce((sum, entry) => sum + entry.records.length, 0);
    console.error(
      `Found ${total} orphan record(s) but testDataSeed is disabled — enable it in project.config.yaml to delete them.`
    );
    process.exitCode = 1;
    return;
  }

  const client = getRunScopeTestDataSeedClient();
  let deleted = 0;
  let failed = 0;

  for (const entry of targets) {
    const stillPending: typeof entry.records = [];

    for (let i = entry.records.length - 1; i >= 0; i -= 1) {
      const record = entry.records[i];
      try {
        await client.deleteEntity(record.entityKey, record.id, record.authRole, record.account);
        deleted += 1;
        console.log(`  deleted ${record.entityKey} id=${record.id}`);
      } catch (error) {
        stillPending.unshift(record);
        failed += 1;
        console.error(
          `  FAILED ${record.entityKey} id=${record.id}: ${error instanceof Error ? error.message : error}`
        );
      }
    }

    // Rewrite the file we just processed — it belongs to another run, not to this process.
    writeLedgerFileRecords(entry.path, entry.owner, stillPending);
  }

  console.log(`Removed ${deleted} orphan record(s).`);
  if (failed > 0) {
    console.error(`${failed} record(s) could not be deleted — ledger kept at ${getLedgerDirectory()}.`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
