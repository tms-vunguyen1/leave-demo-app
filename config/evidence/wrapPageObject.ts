import { isEvidenceEnabled } from './settings';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { MetaStep } = require('codeceptjs/lib/step');

/**
 * CodeceptJS only wraps Page Object methods in a MetaStep when the object comes out of its
 * container (`inject()` / `include`). This repo's convention is `new XxxPage(I)`, so nothing
 * tells the evidence plugin where one Page Object call begins and ends. Do it here instead:
 * every method becomes one MetaStep → one mark in the runbook. Only under EVIDENCE=1, so
 * ordinary runs are untouched.
 */
export function wrapPageObjectMethods(instance: object): void {
  if (!isEvidenceEnabled()) return;
  const seen = new Set<string>();
  for (
    let proto = Object.getPrototypeOf(instance);
    proto && proto !== Object.prototype;
    proto = Object.getPrototypeOf(proto)
  ) {
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (name === 'constructor' || seen.has(name)) continue;
      seen.add(name);
      const descriptor = Object.getOwnPropertyDescriptor(proto, name);
      if (!descriptor || typeof descriptor.value !== 'function') continue;
      const original = descriptor.value as (...args: unknown[]) => unknown;
      Object.defineProperty(instance, name, {
        configurable: true,
        writable: true,
        value: (...args: unknown[]) => {
          const step = new MetaStep(instance.constructor.name, name);
          step.setContext(instance);
          return step.run(original, ...args);
        },
      });
    }
  }
}
