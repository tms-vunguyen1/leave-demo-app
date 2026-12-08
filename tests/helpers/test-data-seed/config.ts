import { loadProjectConfig } from '../../../config/loadProjectConfig';

import { TestDataSeedConfig } from './types';

export function getTestDataSeedConfig(): TestDataSeedConfig {
  return loadProjectConfig().testDataSeed;
}

/** `.env` wins over project.config.yaml (same precedence as the rest of the template). */
export function isTestDataSeedEnabled(config: TestDataSeedConfig = getTestDataSeedConfig()): boolean {
  if (process.env.TEST_DATA_SEED_ENABLED === 'false') {
    return false;
  }
  if (process.env.TEST_DATA_SEED_ENABLED === 'true') {
    return true;
  }
  return config.enabled;
}

export function isTestDataSeedAutoCleanup(config: TestDataSeedConfig = getTestDataSeedConfig()): boolean {
  if (process.env.TEST_DATA_SEED_AUTO_CLEANUP === 'false') {
    return false;
  }
  if (process.env.TEST_DATA_SEED_AUTO_CLEANUP === 'true') {
    return true;
  }
  return config.autoCleanup;
}

export const TEST_DATA_SEED_DISABLED_MESSAGE =
  'testDataSeed is disabled. Set testDataSeed.enabled: true in project.config.yaml (or TEST_DATA_SEED_ENABLED=true in .env) and declare the entity create/delete endpoints before seeding.';
