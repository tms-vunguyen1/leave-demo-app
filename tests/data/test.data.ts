import { buildTestUsersFromRoles } from '../helpers/auth/roleCredentials';

/**
 * Centralized test data and credentials.
 * Roles: project.config.yaml → auth.roles (env var names only).
 * Secrets: .env only — never commit real credentials.
 *
 * Extra fixtures (negative-test users, invalid accounts) may be added below
 * without listing them in auth.roles (no session cache for those).
 */
const roleUsers = buildTestUsersFromRoles();

// defineProperty, not Object.assign / spread: both would read every lazy role getter right here,
// at import time, and defeat buildTestUsersFromRoles()'s deferred resolution.
export const testUsers = Object.defineProperty(roleUsers, 'qcUsername', {
  value: process.env.TEST_USER_USERNAME || 'qc_user',
  enumerable: true,
}) as typeof roleUsers & { qcUsername: string };
