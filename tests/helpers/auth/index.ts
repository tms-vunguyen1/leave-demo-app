import { ApiCookieAuthStrategy } from './strategies/api-cookie';
import { NoneAuthStrategy } from './strategies/none';
import { SsoAuthStrategy } from './strategies/sso';
import { UiFormAuthStrategy } from './strategies/ui-form';
import { AuthStrategy, AuthStrategyContext, AuthStrategyType, resolveAuthStrategyType } from './types';

export function createAuthStrategy(type: AuthStrategyType, ctx: AuthStrategyContext): AuthStrategy {
  switch (type) {
    case 'ui-form':
      return new UiFormAuthStrategy(ctx);
    case 'sso':
      return new SsoAuthStrategy(ctx);
    case 'none':
      return new NoneAuthStrategy(ctx);
    case 'api-cookie':
    default:
      return new ApiCookieAuthStrategy(ctx);
  }
}

export function createAuthStrategyFromEnv(ctx: AuthStrategyContext): AuthStrategy {
  return createAuthStrategy(resolveAuthStrategyType(), ctx);
}

export {
  clearSessionCookies,
  getAuthCookieName,
  getSessionValidateUrl,
  hasAuthCookie,
  hasValidSession,
  listCookieNames,
  probeSessionEndpoint,
  resolveBrowserContext,
} from './browserContext';
export { buildTestUsersFromRoles, getRoleCredentials, listConfiguredAuthRoles } from './roleCredentials';
export {
  clearCurrentAccountSessionCache,
  clearRoleSessionCache,
  ensureRoleSession,
  getRoleStorageStatePath,
} from './roleSession';
export * from './types';
