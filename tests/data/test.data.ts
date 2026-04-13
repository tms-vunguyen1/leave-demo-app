/**
 * Centralized test data and credentials.
 * Prefer env vars (TEST_USER_EMAIL, TEST_USER_PASSWORD) for staging/prod; fallback for local.
 * Do not commit real credentials to git.
 */
export const testUsers = {
  qc: {
    email: process.env.TEST_USER_EMAIL || 'le.le05@tomosia.com',
    password: process.env.TEST_USER_PASSWORD || 'Hinode12345',
  },
  /** Valid username (login by username) - same account as qc when applicable */
  qcUsername: process.env.TEST_USER_USERNAME || 'user_name_744996',
};

export const users = {
  admin: {
    email: 'admin@example.com',
    password: 'admin123',
  },
  customer: {
    email: 'customer@example.com',
    password: 'customer123',
  },
};

export const testData = {
  products: [
    { id: 1, name: 'Product 1', price: 100 },
    { id: 2, name: 'Product 2', price: 200 },
  ],
  orders: [
    { id: 1, status: 'pending' },
    { id: 2, status: 'completed' },
  ],
};
