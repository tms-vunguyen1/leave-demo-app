/**
 * CodeceptJS 3 hands `config.bootstrap` straight to its runHook, which rejects anything that is
 * not a function — declaring a hook as a path string is v2 syntax and fails at runtime with
 * "CodeceptJS 3 allows bootstrap/teardown hooks only as async functions".
 *
 * That failure does not stop the run, so a broken wiring looks like a suite that simply never
 * seeds anything. These assertions keep it from coming back.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { config } from '../../codecept.conf';

const HOOKS = ['bootstrap', 'teardown', 'bootstrapAll', 'teardownAll'] as const;

describe('codecept.conf.ts hook wiring', () => {
  for (const hook of HOOKS) {
    it(`${hook} is an async function, not a path string`, () => {
      const value = config[hook] as unknown;
      assert.equal(typeof value, 'function', `${hook} must be a function — CodeceptJS 3 rejects a path string`);
      assert.equal(
        (value as { constructor: { name: string } }).constructor.name,
        'AsyncFunction',
        `${hook} must be async so CodeceptJS awaits it`
      );
    });
  }

  it('registers the seed helper alongside the REST helper it borrows', () => {
    const helpers = config.helpers as Record<string, unknown>;
    assert.ok(helpers.TestDataSeedHelper, 'TestDataSeedHelper must be registered');
    assert.ok(helpers.REST, 'the seed helper sends scenario HTTP through the REST helper');
  });
});
