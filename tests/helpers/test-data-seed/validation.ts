import { isTestDataSeedEnabled } from './config';
import { TestDataSeedConfig } from './types';

export interface SeedConfigValidationResult {
  errors: string[];
  warnings: string[];
}

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const AUTH_MODES = ['login-token', 'login-cookie', 'none'];

/**
 * Catch a malformed `testDataSeed` block at startup instead of halfway through a suite.
 * `knownRoles` comes from project.config.yaml → auth.roles.
 */
export function validateTestDataSeedConfig(
  config: TestDataSeedConfig,
  knownRoles: string[] = [],
  knownFixtureKeys: string[] = []
): SeedConfigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isTestDataSeedEnabled(config)) {
    return { errors, warnings };
  }

  const entityKeys = Object.keys(config.entities);
  if (!entityKeys.length) {
    errors.push('testDataSeed.enabled is true but testDataSeed.entities is empty — declare at least one entity.');
  }

  if (!AUTH_MODES.includes(config.apiAuth.mode)) {
    errors.push(`testDataSeed.apiAuth.mode "${config.apiAuth.mode}" is invalid (expected: ${AUTH_MODES.join(' | ')}).`);
  }

  const requireKnownRole = (role: string | undefined, where: string) => {
    if (!role) return;
    if (knownRoles.length && !knownRoles.includes(role)) {
      errors.push(`${where} refers to role "${role}", which is not declared under auth.roles in project.config.yaml.`);
    }
  };

  if (config.apiAuth.mode !== 'none') {
    requireKnownRole(config.apiAuth.loginRole, 'testDataSeed.apiAuth.loginRole');
  }

  for (const key of entityKeys) {
    const entity = config.entities[key];
    const at = `testDataSeed.entities.${key}`;

    if (!entity.create?.path) {
      errors.push(`${at}.create.path is missing.`);
    }
    if (!entity.create?.method || !HTTP_METHODS.includes(entity.create.method)) {
      errors.push(`${at}.create.method "${entity.create?.method}" is invalid (expected: ${HTTP_METHODS.join(' | ')}).`);
    }
    if (!entity.idJsonPath && !entity.idHeader) {
      errors.push(`${at} needs idJsonPath (id in the response body) or idHeader (id in a response header).`);
    }

    if (entity.delete) {
      if (!entity.delete.path) {
        errors.push(`${at}.delete.path is missing.`);
      } else if (!entity.delete.path.includes('{id}')) {
        errors.push(`${at}.delete.path must contain the {id} placeholder (got "${entity.delete.path}").`);
      }
      if (!entity.delete.method || !HTTP_METHODS.includes(entity.delete.method)) {
        errors.push(`${at}.delete.method "${entity.delete.method}" is invalid.`);
      }
    } else if (config.autoCleanup) {
      warnings.push(`${at} has no delete endpoint — records of this entity are left on the environment.`);
    }

    requireKnownRole(entity.authRole, `${at}.authRole`);

    const fixtureKey = entity.fixtureKey ?? key;
    if (knownFixtureKeys.length && !knownFixtureKeys.includes(fixtureKey)) {
      warnings.push(
        `${at} uses fixtureKey "${fixtureKey}", which is not in tests/data/seed.fixtures.ts — the create payload will only contain the overrides passed in the test.`
      );
    }
  }

  for (const key of config.bootstrapEntities) {
    if (!entityKeys.includes(key)) {
      errors.push(`testDataSeed.bootstrapEntities contains "${key}", which is not declared in testDataSeed.entities.`);
    }
  }

  return { errors, warnings };
}

export function assertValidTestDataSeedConfig(
  config: TestDataSeedConfig,
  knownRoles: string[] = [],
  knownFixtureKeys: string[] = []
): string[] {
  const { errors, warnings } = validateTestDataSeedConfig(config, knownRoles, knownFixtureKeys);
  if (errors.length) {
    throw new Error(`Invalid testDataSeed configuration in project.config.yaml:\n  - ${errors.join('\n  - ')}`);
  }
  return warnings;
}
