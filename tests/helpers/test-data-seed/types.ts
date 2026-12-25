export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface TestDataSeedEndpointConfig {
  method: HttpMethod;
  path: string;
}

export interface TestDataSeedEntityConfig {
  /** Key into tests/data/seed.fixtures.ts (defaults to entity key). */
  fixtureKey?: string;
  /** Dot path on the create response JSON holding the new id (e.g. data.id). */
  idJsonPath?: string;
  /**
   * Response header holding the new id when the API returns no body
   * (e.g. `location` → `/api/products/42` yields `42`). Used when idJsonPath finds nothing.
   */
  idHeader?: string;
  create: TestDataSeedEndpointConfig;
  /**
   * Omit only when the API has no delete endpoint — records then stay on the environment and
   * cleanup logs a warning instead of deleting. Prefer declaring a soft-delete endpoint.
   */
  delete?: TestDataSeedEndpointConfig;
  /** Optional auth role override for this entity. */
  authRole?: string;
}

export type TestDataSeedAuthMode = 'login-token' | 'login-cookie' | 'none';

export interface TestDataSeedApiAuthConfig {
  mode: TestDataSeedAuthMode;
  /** Role from project.config.yaml → auth.roles; used by every entity without its own `authRole`. */
  loginRole?: string;
  /** Dot path for bearer token in login JSON body */
  tokenJsonPath?: string;
  /** Login POST body field names (values come from role credentials). */
  loginBody?: {
    emailField?: string;
    passwordField?: string;
  };
}

export interface TestDataSeedConfig {
  enabled: boolean;
  autoCleanup: boolean;
  apiAuth: TestDataSeedApiAuthConfig;
  /** Entity keys to seed once at bootstrap (when enabled). */
  bootstrapEntities: string[];
  entities: Record<string, TestDataSeedEntityConfig>;
}

/**
 * When a seeded record is deleted again:
 * - `scenario` — after the current test (helper `_after`), the default;
 * - `suite`    — after the current test file (helper `_afterSuite`);
 * - `run`      — at the end of the run (helper `_finishTest`, or config `teardown`
 *                for records seeded from `bootstrapEntities`).
 */
export type SeedScope = 'scenario' | 'suite' | 'run';

/** Which login created a record: env var NAMES only, never values. */
export interface SeedAccount {
  usernameEnv: string;
  passwordEnv: string;
}

export interface TrackedSeedRecord {
  entityKey: string;
  id: string;
  scope: SeedScope;
  /** Role used to create the record — cleanup must delete it as the same role. */
  authRole?: string;
  /**
   * Account of that role that created the record. Cleanup deletes with these env vars instead of
   * asking "which account does this process use" — the process that cleans up (parent on Ctrl-C,
   * `test:cleanup-orphans`) is not the worker that seeded. Absent on records written before
   * accounts existed: those fall back to the first account.
   */
  account?: SeedAccount;
}

export interface SeedResult {
  id: string;
  responseBody: unknown;
  /** Account the record was created with (absent when `apiAuth.mode` is "none"). */
  account?: SeedAccount;
}
