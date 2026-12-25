/**
 * Which account each test used, for the Allure report: one parameter `account (<role>)` whose value is
 * the env var NAME of the username (never its value), written once per test and role, at the moment the
 * account is resolved. A failure of one test then says whose session it ran in.
 */
export type AccountUseReporter = (name: string, value: string) => void;

const defaultReporter: AccountUseReporter = (name, value) => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const allure = require('codeceptjs').container.plugins('allure') as
      | { parameter?: (n: string, v: string) => unknown }
      | undefined;
    // The runtime API returns a promise; a report must never fail a test, so swallow its errors.
    void Promise.resolve(allure?.parameter?.(name, value)).catch(() => undefined);
  } catch {
    // Allure plugin not enabled in this run: nothing to report to.
  }
};

let reporter: AccountUseReporter = defaultReporter;
const seen = new Set<string>();

export function setAccountUseReporter(next: AccountUseReporter | undefined): void {
  reporter = next ?? defaultReporter;
}

/** Forget what the previous test reported (called before and after every test). */
export function resetAccountUse(): void {
  seen.clear();
}

export function recordAccountUse(roleKey: string, usernameEnv: string): void {
  const key = `${roleKey}@${usernameEnv}`;
  if (seen.has(key)) return;
  seen.add(key);
  try {
    reporter(`account (${roleKey})`, usernameEnv);
  } catch {
    // a report must never fail a test
  }
}
