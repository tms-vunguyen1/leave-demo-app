/**
 * `npm run validate:config` — fail fast on a malformed project.config.yaml instead of
 * discovering it halfway through a suite. testDataSeed checks are a no-op while it is disabled;
 * auth checks only warn.
 */
import * as dotenv from 'dotenv';

import { seedFixtures } from '../tests/data/seed.fixtures';
import { validateAuthRoles } from '../tests/helpers/auth/accounts';
import { getSessionCacheWarnings } from '../tests/helpers/auth/sessionCache';
import { isTestDataSeedEnabled } from '../tests/helpers/test-data-seed/config';
import { validateTestDataSeedConfig } from '../tests/helpers/test-data-seed/validation';

import { resolveEvidenceSettings } from './evidence/settings';
import { applyConfigToEnv, loadProjectConfig } from './loadProjectConfig';
import { validateBatchConfig } from './serialBatch';

dotenv.config();

const config = loadProjectConfig();
// After dotenv, so .env overrides win — the same values a test run sees.
applyConfigToEnv(config);
const { errors, warnings } = validateTestDataSeedConfig(
  config.testDataSeed,
  Object.keys(config.auth.roles ?? {}),
  Object.keys(seedFixtures)
);

const authRoles = validateAuthRoles(config.auth.roles);
errors.push(...authRoles.errors);
warnings.push(...authRoles.warnings);
const batch = validateBatchConfig(config);
errors.push(...batch.errors);
warnings.push(...batch.warnings);

for (const warning of [...warnings, ...getSessionCacheWarnings()]) {
  console.warn(`warning: ${warning}`);
}

try {
  resolveEvidenceSettings(config);
} catch (error) {
  errors.push((error as Error).message);
}

if (errors.length) {
  console.error('Invalid project.config.yaml:');
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
  process.exit(1);
}

console.log(
  isTestDataSeedEnabled(config.testDataSeed) ? 'project.config.yaml: testDataSeed OK' : 'project.config.yaml OK'
);
