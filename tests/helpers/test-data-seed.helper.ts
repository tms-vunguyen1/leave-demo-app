import { Helper } from 'codeceptjs';

import { getBootstrapSeededIds } from './test-data-seed/bootstrapManifest';
import { createTestDataSeedClient, TestDataSeedClient } from './test-data-seed/client';
import { createCodeceptSeedExecutor } from './test-data-seed/codeceptExecutor';
import { isTestDataSeedAutoCleanup, isTestDataSeedEnabled } from './test-data-seed/config';
import { registerSeedCleanupOnInterrupt } from './test-data-seed/interrupt';
import { buildTestTag, setCurrentTestCase, testCaseIdOf } from './test-data-seed/testTag';
import { SeedResult, SeedScope, TrackedSeedRecord } from './test-data-seed/types';

type RestHelperLike = Parameters<typeof createCodeceptSeedExecutor>[0];

/**
 * Seed/cleanup test fixtures over the project API instead of building them through the UI.
 * Endpoints come from project.config.yaml → testDataSeed.entities; payloads from
 * tests/data/seed.fixtures.ts. See skill `test-data-seed`.
 */
class TestDataSeedHelper extends Helper {
  private client?: TestDataSeedClient;

  /**
   * Built on first use, never in `_init()`: CodeceptJS calls `_init()` from inside
   * `createHelpers()`, before it assigns the result to the container, so `this.helpers` is still
   * empty there and REST would look absent. By the time any hook or step runs, it is there.
   */
  private getClient(): TestDataSeedClient {
    if (this.client) {
      return this.client;
    }

    // REST rather than APIHelper on purpose — see createCodeceptSeedExecutor.
    const { REST } = this.helpers as { REST?: RestHelperLike };

    this.client = REST
      ? createTestDataSeedClient({ executor: createCodeceptSeedExecutor(REST) })
      : // No REST helper in this run — fall back to the standalone fetch client (API_URL).
        createTestDataSeedClient();

    registerSeedCleanupOnInterrupt(() => this.client?.cleanupTracked() ?? Promise.resolve());
    return this.client;
  }

  _before(test?: { tags?: string[]; title?: string }) {
    setCurrentTestCase(test ? testCaseIdOf(test) : undefined);
    this.getClient().clearTracked('scenario');
  }

  /** scope: scenario — the default; records live only for the current test. */
  async _after() {
    await this.cleanupScope('scenario');
  }

  /** scope: suite — records shared by the tests of one file. */
  async _afterSuite() {
    await this.cleanupScope('suite');
  }

  /** scope: run — records shared by the whole run; `event.all.result` fires once. */
  async _finishTest() {
    await this.cleanupScope('run');
  }

  private async cleanupScope(scope: SeedScope): Promise<void> {
    if (!isTestDataSeedEnabled() || !isTestDataSeedAutoCleanup()) {
      return;
    }
    await this.getClient().cleanupTracked(scope);
  }

  /**
   * Create a record via API using project.config.yaml → testDataSeed.entities.
   * Tracked for automatic cleanup unless `track: false`.
   */
  async seedTestData(
    entityKey: string,
    overrides: Record<string, unknown> = {},
    options?: { track?: boolean; scope?: SeedScope; authRole?: string }
  ): Promise<SeedResult> {
    return this.getClient().seedEntity(entityKey, overrides, options);
  }

  /**
   * Register a record created outside `seedTestData` (e.g. through the UI) so teardown, the
   * interrupt cleanup and `npm run test:cleanup-orphans` delete it like seeded data. Not needed
   * for records `seedTestData` created. Scope `suite`/`run` records are shared: treat as read-only.
   * Await it like any `I.*` step: it is queued, so it has not run until the await returns. Declared `async`
   * because CodeceptJS types a synchronous helper method's result as void.
   */
  async trackCreatedData(
    entityKey: string,
    id: string | number,
    options?: { scope?: SeedScope; authRole?: string }
  ): Promise<TrackedSeedRecord> {
    return this.getClient().trackCreated(entityKey, String(id), options);
  }

  /**
   * The `{{testTag}}` of the running test (`<runId>-w<slot>-<TC-ID>`), for a test that must put it
   * in a value it passes as an override (overrides are not interpolated) or look for it on screen.
   */
  async grabTestTag(): Promise<string> {
    // async like every helper method that returns a value: CodeceptJS types a synchronous one as void.
    return buildTestTag();
  }

  /** Delete a single record by id (does not affect tracking list). */
  async cleanupTestData(entityKey: string, id: string, authRole?: string): Promise<void> {
    await this.getClient().deleteEntity(entityKey, id, authRole);
  }

  /** Delete all tracked ids for an optional scope (scenario | suite | run). */
  async cleanupAllSeededTestData(scope?: SeedScope): Promise<void> {
    await this.getClient().cleanupTracked(scope);
  }

  /**
   * Id of a record created at bootstrap from `testDataSeed.bootstrapEntities`.
   * Works from any worker — bootstrap writes the ids to output/test-data-seed/.
   */
  grabBootstrapSeededId(entityKey: string): string {
    const [id] = getBootstrapSeededIds(entityKey);
    if (!id) {
      throw new Error(
        `testDataSeed: no bootstrap-seeded record for "${entityKey}". Add it to testDataSeed.bootstrapEntities in project.config.yaml.`
      );
    }
    return id;
  }

  /** All ids created at bootstrap for one entity, in creation order. */
  grabBootstrapSeededIds(entityKey: string): string[] {
    return getBootstrapSeededIds(entityKey);
  }
}

export = TestDataSeedHelper;
