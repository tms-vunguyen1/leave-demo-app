import { AuthRoleConfig, loadProjectConfig } from '../../../config/loadProjectConfig';

export interface RoleCredentials {
  username: string;
  password: string;
}

export function listConfiguredAuthRoles(): string[] {
  const roles = loadProjectConfig().auth.roles ?? {};
  return Object.keys(roles);
}

export function getAuthRoleDefinition(roleKey: string): AuthRoleConfig {
  const roles = loadProjectConfig().auth.roles ?? {};
  const role = roles[roleKey];
  if (!role) {
    throw new Error(
      `Unknown auth role "${roleKey}". Add it under auth.roles in project.config.yaml (usernameEnv + passwordEnv only).`
    );
  }
  return role;
}

export function getRoleCredentials(roleKey: string, options?: { strict?: boolean }): RoleCredentials {
  const { usernameEnv, passwordEnv } = getAuthRoleDefinition(roleKey);
  const username = process.env[usernameEnv] ?? '';
  const password = process.env[passwordEnv] ?? '';

  if (options?.strict !== false && (!username || !password)) {
    throw new Error(
      `Missing credentials for role "${roleKey}". Set ${usernameEnv} and ${passwordEnv} in .env (passwords never go in project.config.yaml).`
    );
  }

  return { username, password };
}

/**
 * Build testUsers entries from project.config.yaml auth.roles (env-backed, no secrets in YAML).
 */
export function buildTestUsersFromRoles(): Record<string, { email: string; loginId: string; password: string }> {
  const roles = loadProjectConfig().auth.roles ?? {};
  const users: Record<string, { email: string; loginId: string; password: string }> = {};

  for (const roleKey of Object.keys(roles)) {
    const { username, password } = getRoleCredentials(roleKey, { strict: false });
    const login = username || 'xxx';
    const pass = password || 'xxx';
    users[roleKey] = {
      email: login,
      loginId: login,
      password: pass,
    };
  }

  return users;
}
