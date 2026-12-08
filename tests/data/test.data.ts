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

// Object.assign, not object spread: spreading a Record drops its index signature from the
// resulting type, so `testUsers.qc` would not compile.
export const testUsers = Object.assign({}, roleUsers, {
  qcUsername: process.env.TEST_USER_USERNAME || 'qc_user',
});
