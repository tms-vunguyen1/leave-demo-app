import { seedFixtures } from '../tests/data/seed.fixtures';
import { publishSeededFixturesToAllure } from '../tests/helpers/test-data-seed/allureEnvironment';
import { clearBootstrapManifest, writeBootstrapManifest } from '../tests/helpers/test-data-seed/bootstrapManifest';
import { registerSeedCleanupOnInterrupt } from '../tests/helpers/test-data-seed/interrupt';
import { addPendingRecord } from '../tests/helpers/test-data-seed/ledger';
import { TrackedSeedRecord } from '../tests/helpers/test-data-seed/types';
import { assertValidTestDataSeedConfig } from '../tests/helpers/test-data-seed/validation';

import { runMultiplePreflight } from './accountPreflight';
import { cleanupRunScopeSeedData } from './cleanupBootstrapRecords';
import { isRunnerChildProcess } from './isRunnerChildProcess';
import { loadProjectConfig } from './loadProjectConfig';
import { recordRunMeta } from './runMeta';
import { getRunScopeTestDataSeedClient, isTestDataSeedEnabled } from './runScopeTestDataSeed';

/**
 * Seed run-scope fixtures (`testDataSeed.bootstrapEntities`) once per run and publish their ids
 * so tests in any worker can reach them (`I.grabBootstrapSeededId('<entity>')`).
 *
 * Wired as both `bootstrap` (single run) and `bootstrapAll` (run-workers / run-multiple);
 * the child-process guard keeps parallel runs from seeding the same data N times.
 */
export = async function codeceptBootstrap(): Promise<void> {
  if (isRunnerChildProcess()) {
    return;
  }

  // run-multiple parent: stop before seeding or forking children when a role lacks accounts.
  runMultiplePreflight();

  // Context for skill run-report (scope, environment, commits). Independent of data seeding, so it
  // comes before the early returns below.
  recordRunMeta();

  if (!isTestDataSeedEnabled()) {
    clearBootstrapManifest();
    // Seeding is off this run — drop any ids an earlier run left in the Allure environment.
    publishSeededFixturesToAllure([]);
    return;
  }

  const config = loadProjectConfig();
  const warnings = assertValidTestDataSeedConfig(
    config.testDataSeed,
    Object.keys(config.auth.roles ?? {}),
    Object.keys(seedFixtures)
  );
  for (const warning of warnings) {
    // eslint-disable-next-line no-console
    console.warn(`[testDataSeed] ${warning}`);
  }

  // Registered before the early return: on Ctrl-C the main process is also the only one that can
  // delete what `run-workers` worker threads seeded, whether or not there are bootstrapEntities.
  registerSeedCleanupOnInterrupt(cleanupRunScopeSeedData);

  const { bootstrapEntities, entities } = config.testDataSeed;
  if (!bootstrapEntities.length) {
    clearBootstrapManifest();
    publishSeededFixturesToAllure([]);
    return;
  }

  const seeded: TrackedSeedRecord[] = [];
  for (const entityKey of bootstrapEntities) {
    // track: false — these are owned by the manifest below, not by the client's in-memory list.
    const { id, account } = await getRunScopeTestDataSeedClient().seedEntity(
      entityKey,
      {},
      { track: false, scope: 'run' }
    );
    const record: TrackedSeedRecord = {
      entityKey,
      id,
      scope: 'run',
      authRole: entities[entityKey]?.authRole,
      account,
    };
    seeded.push(record);

    // The manifest lives under output/, which `pretest` wipes — without a ledger entry a hard
    // crash would leave these records with no trace for `npm run test:cleanup-orphans`.
    if (entities[entityKey]?.delete) {
      addPendingRecord(record);
    }

    // eslint-disable-next-line no-console
    console.log(`[testDataSeed] bootstrap seeded ${entityKey} id=${id}`);
  }

  writeBootstrapManifest(seeded);
  publishSeededFixturesToAllure(seeded);
};
