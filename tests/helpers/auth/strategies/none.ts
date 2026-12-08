import { AuthStrategy, AuthStrategyContext } from '../types';

export class NoneAuthStrategy implements AuthStrategy {
  constructor(_ctx: AuthStrategyContext) {
    void _ctx;
  }

  async login(_email: string, _password: string): Promise<void> {
    void _email;
    void _password;
    // Public pages — no login required.
  }

  async setSession(): Promise<void> {
    // no-op
  }

  async clear(): Promise<void> {
    // no-op
  }

  async isAuthenticated(): Promise<boolean> {
    return true;
  }
}
