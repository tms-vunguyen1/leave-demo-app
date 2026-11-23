/**
 * Centralized test data and credentials.
 * Prefer env vars (TEST_USER_EMAIL, TEST_USER_PASSWORD) for staging/prod; fallback for local.
 * Do not commit real credentials to git.
 */
export const testUsers = {
  qc: {
    email: process.env.TEST_USER_EMAIL || 'xxx',
    password: process.env.TEST_USER_PASSWORD || 'xxx',
  },
  qcUsername: process.env.TEST_USER_USERNAME || 'qc_user',
  /**
   * Staff login (app/Http/Controllers/Staff/AuthController.php, guard: staff).
   * Form fields are `login_id` / `password` (no email field for staff login).
   * TODO(QC): no valid admin staff account provisioned yet — set TEST_ADMIN_LOGIN_ID /
   * TEST_ADMIN_PASSWORD in .env before running TC-HA-PAY-110-001/004.
   */
  adminStaff: {
    loginId: process.env.STAFF_ADMIN_LOGIN_ID || process.env.TEST_ADMIN_LOGIN_ID || '',
    password: process.env.STAFF_ADMIN_PASSWORD || process.env.TEST_ADMIN_PASSWORD || '',
  },
  generalStaff: {
    loginId: process.env.STAFF_GENERAL_LOGIN_ID || process.env.TEST_STAFF_LOGIN_ID || '',
    password: process.env.STAFF_GENERAL_PASSWORD || process.env.TEST_STAFF_PASSWORD || '',
  },
  /**
   * Intentionally-invalid staff login used only to exercise the negative/unified-error
   * path (TC-HA-PAY-110-003). Not a real account — no QC-provided value needed.
   */
  invalidStaff: {
    loginId: 'invalid-login-id-not-registered',
    password: 'WrongPassword123!',
  },
};
