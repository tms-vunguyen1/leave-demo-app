import { createTestDataSeedClient, TestDataSeedClient } from '../tests/helpers/test-data-seed/client';

let client: TestDataSeedClient | undefined;

/**
 * Shared client for bootstrap/teardown records (scope: run).
 * Created on first use, not at import time: the client snapshots project.config.yaml, and at
 * import time `.env` may not be loaded yet.
 */
export function getRunScopeTestDataSeedClient(): TestDataSeedClient {
  if (!client) {
    client = createTestDataSeedClient();
  }
  return client;
}

export { isTestDataSeedAutoCleanup, isTestDataSeedEnabled } from '../tests/helpers/test-data-seed/config';
