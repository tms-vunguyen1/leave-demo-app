import fs from 'fs';
import path from 'path';

import { parse } from 'yaml';

import type {
  TestDataSeedApiAuthConfig,
  TestDataSeedConfig,
  TestDataSeedEntityConfig,
} from '../tests/helpers/test-data-seed/types';

export type { TestDataSeedConfig, TestDataSeedEntityConfig, TestDataSeedApiAuthConfig };

/**
 * Built-in opt-out tags (bare names, as the manifest writes them) — the fallback when
 * `e2e.excludeTagsByDefault` is absent or blank. Single source of truth: DEFAULT_CONFIG
 * below and `config/e2eRunProfile.ts` both read it, and the unit tests assert against it.
 */
export const DEFAULT_EXCLUDE_TAGS = ['manual', 'skip', 'example'] as const;

export type AuthStrategyType = 'api-cookie' | 'ui-form' | 'sso' | 'none';

/** One login: env var names only — values live in .env / CI secrets. */
export interface AccountRef {
  /** Env var for login identifier (email, login_id, username). */
  usernameEnv: string;
  /** Env var for password — value only in .env */
  passwordEnv: string;
}

/**
 * A role is declared either with the single legacy pair (`usernameEnv` + `passwordEnv`) or with
 * `accounts: [...]` — never both. Read them through `tests/helpers/auth/accounts.ts`, not directly.
 */
export interface AuthRoleConfig extends Partial<AccountRef> {
  /** Several logins for the same role; one per parallel worker/job slot. */
  accounts?: AccountRef[];
  /** Deliberately share one login across all workers (first account is used). */
  sharedAccount?: boolean;
  /** Tests of this role run alone in the serial batch (see config/serialBatch.ts). */
  exclusive?: boolean;
}

/**
 * Pin a test to one account of a role. The test runs in the serial batch (see `e2e.serialTestCases`)
 * and `account` (a `usernameEnv` of that role) is the login it uses, instead of the worker's own.
 * Exactly one selector in `match`: `tc` (TC ids, e.g. TC-AUTH-001), `folder` (the feature folder,
 * i.e. its `@<slug>` tag) or `role` (every test tagged `@role-<role>`).
 */
export interface AccountRuleConfig {
  match: { tc?: string[]; folder?: string; role?: string };
  role: string;
  account: string;
}

export interface AppUnderTestRepoConfig {
  url: string;
  defaultBranch: string;
  diffBaseBranch: string;
  pathFilters: string[];
}

export interface ProjectConfig {
  project: {
    name: string;
    redminePrefix: string;
    uiLanguage: string;
  };
  appsUnderTest: {
    default: string;
    repos: Record<string, AppUnderTestRepoConfig>;
  };
  auth: {
    strategy: AuthStrategyType;
    apiLoginPath: string;
    cookieName: string;
    loginPath: string;
    emailField: string;
    passwordField: string;
    submitButton: string;
    ssoLoginUrl: string;
    ssoSuccessUrlPattern: string;
    /** Reuse Playwright storageState per role (default true). */
    sessionCache?: boolean;
    /** Relative to repo root; default output/auth-storage (ignored by git via output/). */
    sessionCacheDir?: string;
    /** Max age of a reused role session, in minutes (default 60; 0 = no age limit). */
    sessionCacheTtlMinutes?: number;
    /** Optional endpoint answering 2xx only for a live session, e.g. /api/me. */
    validatePath?: string;
    /** Role → env var names only (no passwords). */
    roles?: Record<string, AuthRoleConfig>;
    /** Tests that must use one specific account; they run in the serial batch. */
    accountRules?: AccountRuleConfig[];
  };
  testManagement: {
    provider: 'none' | 'testrail' | 'jira' | 'redmine';
    caseIdPrefix: string;
    linkTagToCaseId: boolean;
  };
  workflow: {
    primaryScenarioSource: 'csv' | 'redmine';
    preferFullGenerateFlow: boolean;
    usePageSnapshots: boolean;
  };
  /** Default run profile — grep exclusions, artifact retention. */
  e2e?: {
    /**
     * Tag names without @ — excluded from every run command (see config/e2eRunProfile.ts).
     * Opt in by naming the tag (`npm run test:tag -- @manual`) or with
     * `CODECEPT_INCLUDE_EXCLUDED_TAGS=1`. An explicit `[]` excludes nothing;
     * omit the key to fall back to manual / skip / example.
     */
    excludeTagsByDefault?: string[];
    /**
     * TC ids (e.g. TC-AUTH-001) that must not run in parallel. Together with roles marked `exclusive`
     * and tests matched by `auth.accountRules`, they form the serial batch: `npm run test:parallel`
     * leaves them out and `npm run test:serial` runs only them, with one worker.
     */
    serialTestCases?: string[];
    /** Keep Playwright video/trace artifacts only when a scenario fails (default true). */
    retainArtifactsOnFailureOnly?: boolean;
  };
  /** Operation evidence for viewers (mp4 + screenshots + runbook) — see config/evidence/. */
  evidence?: {
    /** Language of the fixed runbook/index text (default vi). Step labels stay as the test author wrote them. */
    language?: 'vi' | 'en';
    /** CSS selectors blurred in the video and the screenshots (password inputs are always covered). */
    maskSelectors?: string[];
    /** Screenshot cap per test case (default 30). */
    maxScreenshots?: number;
  };
  testDataSeed: TestDataSeedConfig;
}

/**
 * Which manifest to read. PROJECT_CONFIG_PATH lets a self-test — or a run that needs a
 * different environment's manifest — point at another file without changing the working directory.
 */
function getConfigPath(): string {
  return path.resolve(process.cwd(), process.env.PROJECT_CONFIG_PATH || 'project.config.yaml');
}

const DEFAULT_CONFIG: ProjectConfig = {
  project: {
    name: 'Automation Testing Base Template',
    redminePrefix: '',
    uiLanguage: 'ja',
  },
  appsUnderTest: {
    default: 'web',
    repos: {
      web: {
        url: '',
        defaultBranch: 'main',
        diffBaseBranch: 'main',
        pathFilters: ['src/pages', 'src/views', 'src/router', 'src/components', 'src/app'],
      },
    },
  },
  auth: {
    strategy: 'api-cookie',
    apiLoginPath: '/api/auth/login',
    cookieName: 'auth_token',
    loginPath: '/login',
    emailField: '#email',
    passwordField: '[name="password"]',
    submitButton: 'button[type="submit"]',
    ssoLoginUrl: '',
    ssoSuccessUrlPattern: '',
    sessionCache: true,
    sessionCacheDir: 'output/auth-storage',
    sessionCacheTtlMinutes: 60,
    validatePath: '',
    roles: {
      qc: {
        usernameEnv: 'TEST_USER_EMAIL',
        passwordEnv: 'TEST_USER_PASSWORD',
      },
    },
  },
  testManagement: {
    provider: 'none',
    caseIdPrefix: '',
    linkTagToCaseId: true,
  },
  workflow: {
    primaryScenarioSource: 'csv',
    preferFullGenerateFlow: false,
    usePageSnapshots: false,
  },
  e2e: {
    excludeTagsByDefault: [...DEFAULT_EXCLUDE_TAGS],
    retainArtifactsOnFailureOnly: true,
  },
  evidence: {
    language: 'vi',
    maskSelectors: [],
    maxScreenshots: 30,
  },
  testDataSeed: {
    enabled: false,
    autoCleanup: true,
    apiAuth: {
      mode: 'login-token',
      loginRole: 'qc',
      tokenJsonPath: 'token',
      loginBody: {
        emailField: 'email',
        passwordField: 'password',
      },
    },
    bootstrapEntities: [],
    entities: {},
  },
};

/**
 * project.config.yaml is read on nearly every helper call (auth roles, seed endpoints, hooks).
 * It does not change while a run is in progress, so parse it once per path.
 * Anything that rewrites the file in-process (Init Project) must call clearProjectConfigCache().
 */
const configCache = new Map<string, ProjectConfig>();

export function clearProjectConfigCache(): void {
  configCache.clear();
}

export function loadProjectConfig(configPath: string = getConfigPath()): ProjectConfig {
  const cached = configCache.get(configPath);
  if (cached) {
    return cached;
  }

  const config = readProjectConfig(configPath);
  configCache.set(configPath, config);
  return config;
}

function readProjectConfig(configPath: string): ProjectConfig {
  if (!fs.existsSync(configPath)) {
    return DEFAULT_CONFIG;
  }

  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = parse(raw) as Partial<ProjectConfig>;

  return {
    project: { ...DEFAULT_CONFIG.project, ...parsed.project },
    appsUnderTest: {
      default: parsed.appsUnderTest?.default ?? DEFAULT_CONFIG.appsUnderTest.default,
      repos: { ...DEFAULT_CONFIG.appsUnderTest.repos, ...parsed.appsUnderTest?.repos },
    },
    auth: {
      ...DEFAULT_CONFIG.auth,
      ...parsed.auth,
      roles: parsed.auth?.roles ?? DEFAULT_CONFIG.auth.roles,
    },
    testManagement: { ...DEFAULT_CONFIG.testManagement, ...parsed.testManagement },
    workflow: { ...DEFAULT_CONFIG.workflow, ...parsed.workflow },
    e2e: { ...DEFAULT_CONFIG.e2e, ...parsed.e2e },
    evidence: { ...DEFAULT_CONFIG.evidence, ...parsed.evidence },
    testDataSeed: {
      ...DEFAULT_CONFIG.testDataSeed,
      ...parsed.testDataSeed,
      apiAuth: {
        ...DEFAULT_CONFIG.testDataSeed.apiAuth,
        ...parsed.testDataSeed?.apiAuth,
        loginBody: {
          ...DEFAULT_CONFIG.testDataSeed.apiAuth.loginBody,
          ...parsed.testDataSeed?.apiAuth?.loginBody,
        },
      },
      entities: {
        ...DEFAULT_CONFIG.testDataSeed.entities,
        ...parsed.testDataSeed?.entities,
      },
      bootstrapEntities: parsed.testDataSeed?.bootstrapEntities ?? DEFAULT_CONFIG.testDataSeed.bootstrapEntities,
    },
  };
}

/**
 * Sync non-secret auth settings from project.config.yaml into process.env.
 * Existing .env values take precedence (secrets and overrides win).
 */
export function applyConfigToEnv(config: ProjectConfig = loadProjectConfig()): void {
  const setDefault = (key: string, value: string | undefined) => {
    if (value !== undefined && value !== '' && !process.env[key]) {
      process.env[key] = value;
    }
  };

  setDefault('AUTH_STRATEGY', config.auth.strategy);
  setDefault('AUTH_API_LOGIN_PATH', config.auth.apiLoginPath);
  setDefault('AUTH_COOKIE_NAME', config.auth.cookieName);
  setDefault('AUTH_LOGIN_PATH', config.auth.loginPath);
  setDefault('AUTH_EMAIL_FIELD', config.auth.emailField);
  setDefault('AUTH_PASSWORD_FIELD', config.auth.passwordField);
  setDefault('AUTH_SUBMIT_BUTTON', config.auth.submitButton);
  setDefault('SSO_LOGIN_URL', config.auth.ssoLoginUrl);
  setDefault('SSO_SUCCESS_URL_PATTERN', config.auth.ssoSuccessUrlPattern);
  setDefault('AUTH_SESSION_CACHE_DIR', config.auth.sessionCacheDir);
  setDefault('AUTH_VALIDATE_PATH', config.auth.validatePath);
  if (config.auth.sessionCacheTtlMinutes !== undefined) {
    setDefault('AUTH_SESSION_CACHE_TTL_MINUTES', String(config.auth.sessionCacheTtlMinutes));
  }
  if (config.auth.sessionCache === false) {
    setDefault('AUTH_SESSION_CACHE', 'false');
  }

  if (config.testDataSeed.enabled) {
    setDefault('TEST_DATA_SEED_ENABLED', 'true');
  }
  if (config.testDataSeed.autoCleanup === false) {
    setDefault('TEST_DATA_SEED_AUTO_CLEANUP', 'false');
  }
}

export function getDefaultAppRepo(config: ProjectConfig = loadProjectConfig()): AppUnderTestRepoConfig {
  const key = config.appsUnderTest.default;
  return config.appsUnderTest.repos[key] ?? DEFAULT_CONFIG.appsUnderTest.repos.web;
}

export function listAppRepoKeys(config: ProjectConfig = loadProjectConfig()): string[] {
  return Object.keys(config.appsUnderTest.repos);
}
