import { Helper } from 'codeceptjs';

import { createAuthStrategyFromEnv } from './auth';

class AuthHelper extends Helper {
  private strategy = createAuthStrategyFromEnv({ helpers: this.helpers });

  _init() {
    this.strategy = createAuthStrategyFromEnv({ helpers: this.helpers });
  }

  /**
   * Login using the configured auth strategy (default: API + cookies).
   */
  async login(email: string, password: string) {
    await this.strategy.login(email, password);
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
