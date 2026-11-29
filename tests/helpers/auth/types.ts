import { Cookie } from 'playwright';

export type AuthStrategyType = 'api-cookie' | 'ui-form' | 'sso' | 'none';

export interface StorageStateOrigin {
  origin: string;
  localStorage?: Array<{ name: string; value: string }>;
}

/** Playwright storageState file content (cookies + per-origin localStorage). */
export interface StorageState {
  cookies?: Cookie[];
  origins?: StorageStateOrigin[];
  /**
   * Epoch ms this state was cached. Extra field (Playwright ignores it) that lets
   * `isStorageStateUsable()` reject a session cookie too old to still be alive server-side.
   */
  savedAt?: number;
}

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
