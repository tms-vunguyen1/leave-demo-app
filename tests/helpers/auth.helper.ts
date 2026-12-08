import { Helper } from 'codeceptjs';

import { createAuthStrategyFromEnv } from './auth';
import { clearRoleSessionCache, ensureRoleSession } from './auth/roleSession';
import { AuthStrategy } from './auth/types';

class AuthHelper extends Helper {
  private strategy?: AuthStrategy;

  /**
   * Built on first use, never in `_init()` or a field initializer: CodeceptJS calls both from
   * inside `createHelpers()`, before it assigns the result to the container, so `this.helpers`
   * is still empty there and the strategy would capture a context without Playwright in it.
   */
  private getStrategy(): AuthStrategy {
    if (!this.strategy) {
      this.strategy = createAuthStrategyFromEnv({ helpers: this.helpers });
    }
    return this.strategy;
  }

  /**
   * Login using the configured auth strategy (default: API + cookies).
   */
  async login(email: string, password: string) {
    await this.getStrategy().login(email, password);
  }

  /**
   * Login once per role (cached Playwright storageState), then reuse session in later tests.
   * Role credentials come from project.config.yaml → auth.roles + .env.
   */
  async ensureRoleSession(roleKey: string) {
    await ensureRoleSession(roleKey, { helpers: this.helpers }, this.getStrategy());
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
    await this.getStrategy().login(email, password);
  }

  /**
   * Apply session to browser (api-cookie: inject cookies; ui-form: no-op).
   */
  async setAuthCookies() {
    await this.getStrategy().setSession();
  }

  /**
   * Clear authentication session.
   */
  async clearAuth() {
    await this.getStrategy().clear();
  }

  /**
   * Check if user is authenticated.
   */
  async isAuthenticated() {
    return this.getStrategy().isAuthenticated();
  }
}

export = AuthHelper;
