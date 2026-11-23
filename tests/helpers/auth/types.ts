export type AuthStrategyType = 'api-cookie' | 'ui-form' | 'sso' | 'none';

export interface AuthStrategyContext {
  helpers: Record<string, unknown>;
}

export interface AuthStrategy {
  login(email: string, password: string): Promise<void>;
  setSession(): Promise<void>;
  clear(): Promise<void>;
  isAuthenticated(): Promise<boolean>;
}

export function resolveAuthStrategyType(): AuthStrategyType {
  const value = (process.env.AUTH_STRATEGY || 'api-cookie').toLowerCase();
  if (value === 'api-cookie' || value === 'ui-form' || value === 'sso' || value === 'none') {
    return value;
  }
  return 'api-cookie';
}
