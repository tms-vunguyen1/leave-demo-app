import { Helper } from 'codeceptjs';

import { createAuthStrategyFromEnv } from './auth';
import { clearRoleSessionCache, ensureRoleSession } from './auth/roleSession';
import { AuthStrategy, AuthStrategyContext } from './auth/types';

class AuthHelper extends Helper {
  private readonly ctx: AuthStrategyContext;
  private strategy: AuthStrategy;

  constructor(config: any) {
    super(config);

    // `this.helpers` reads `container.helpers`, which CodeceptJS REPLACES once every helper has
    // been constructed. Snapshotting it here would capture the empty bootstrap object, so the
    // strategy context resolves the helper map lazily on each access.
    this.ctx = Object.defineProperty({} as AuthStrategyContext, 'helpers', {
      get: () => (this.helpers || {}) as Record<string, unknown>,
      enumerable: true,
    });

    this.strategy = createAuthStrategyFromEnv(this.ctx);
  }

  _init() {
    this.strategy = createAuthStrategyFromEnv(this.ctx);
  }

  /**
   * Login using the configured auth strategy (default: API + cookies).
   */
  async login(email: string, password: string) {
    await this.strategy.login(email, password);
  }

  /**
   * Login once per role (cached Playwright storageState), then reuse session in later tests.
   * Role credentials come from project.config.yaml → auth.roles + .env.
   */
  async ensureRoleSession(roleKey: string) {
    await ensureRoleSession(roleKey, this.ctx, this.strategy);
  }

  /** Alias for ensureRoleSession — matches auth-setup naming. */
  async loginAsRole(roleKey: string) {
    await this.ensureRoleSession(roleKey);
  }

  /** Delete cached storageState file(s) for role(s); next ensureRoleSession performs a fresh login. */
  clearRoleSessionCache(roleKey?: string) {
    clearRoleSessionCache(roleKey);
  }

  /**
   * Login using API and store cookies (api-cookie strategy).
   * Kept for backward compatibility with existing tests and auth-setup skill.
   */
  async loginViaAPI(email: string, password: string) {
    await this.strategy.login(email, password);
  }

  /**
   * Apply session to browser (api-cookie: inject cookies; ui-form: no-op).
   */
  async setAuthCookies() {
    await this.strategy.setSession();
  }

  /**
   * Clear authentication session.
   */
  async clearAuth() {
    await this.strategy.clear();
  }

  /**
   * Check if user is authenticated.
   */
  async isAuthenticated() {
    return this.strategy.isAuthenticated();
  }
}

export = AuthHelper;
