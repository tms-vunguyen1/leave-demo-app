---
name: test-data-seed
description: Seed and cleanup test fixtures via REST using project.config.yaml → testDataSeed.entities, TestDataSeedHelper, and tests/data/seed.fixtures.ts. Use when a scenario Pre-condition needs existing records without UI setup, or when enabling bootstrap/teardown for shared data.
model: sonnet
---

# Test Data Seed (API)

## When to use

- Scenario Pre-condition requires orders, products, users, etc. that can be created via API.
- Run-level shared fixtures (`bootstrapEntities`).
- After test: remove records created during the run (`autoCleanup`).

## Configure (commit-safe)

1. **`project.config.yaml`** → `testDataSeed`:
   - `enabled: true` — opt-in. While `false`, `I.seedTestData()` throws instead of calling the API.
   - `entities.<key>.create` / `delete` paths (`{id}` placeholder on delete)
   - `idJsonPath` on create response JSON
   - `authRole` per entity when it must be created by a role other than `apiAuth.loginRole`
   - `idHeader` (e.g. `location`) when the create response has no body
   - `delete` may be omitted only if the API cannot delete — records are then left on the environment
   Run `npm run validate:config` (part of `validate:spec`) to catch a malformed block before the suite
   starts — missing `{id}`, no id source, unknown role, unknown `bootstrapEntities` key, or a
   `fixtureKey` with no entry in `seed.fixtures.ts`.
   `PROJECT_CONFIG_PATH` points the loader at another manifest when a run needs one.
2. **`tests/data/seed.fixtures.ts`** — default POST bodies (no secrets; use `{{timestamp}}` / `{{uuid}}` / `{{random}}` / `{{testTag}}`).
   Each placeholder resolves once per seed call, so `name: 'P {{timestamp}}'` and `sku: 'p-{{timestamp}}'` always match.
   `{{testTag}}` is `<runId>-w<slot>-<TC-ID>` (e.g. `k3f9a2-w1-TC-LEAVE-102-001`): unique per run, per parallel worker and per test case,
   so a test that reads a shared list can filter it down to the rows it created itself. The TC id comes from the
   scenario's `@TC-…` tag, else its `TC-<ID>:` title prefix (`no-tc` without either); the run id comes from `TEST_RUN_ID`, else it is generated once per run. In CI it must be unique **per job** (slots restart at 0 in every job, so a value shared by matrix jobs or re-run attempts gives two workers the same tag).
   Use it for a field that identifies the record (`name`, `reason`), not for values like `status` that the app validates.
   Overrides you pass to `seedTestData` are **not** interpolated; to put the tag in one, read it with `I.grabTestTag()`:

   ```typescript
   const tag = await I.grabTestTag();
   await I.seedTestData('leaveRequest', { reason: `${tag} pending` });
   I.see(`${tag} pending`); // finds this test's row in a list other workers also write to
   ```
3. **`.env`** — `API_URL`, role credentials for `apiAuth.loginRole`.

## In tests

```typescript
Before(async ({ I }) => {
  await I.ensureRoleSession('qc');

  // Shared fixture created at bootstrap (optional)
  const productId = await I.grabBootstrapSeededId('product');

  const { id } = await I.seedTestData('order', { productId });
  // id auto-tracked; deleted after the scenario if autoCleanup
});
```

Manual cleanup: `await I.cleanupTestData('order', id)` or `await I.cleanupAllSeededTestData()`.

### Records created through the UI

`seedTestData` tracks what it creates. A record the test created some other way (a form submitted in the
browser) is registered with `I.trackCreatedData('<entity>', id, { scope?, authRole? })`, after which teardown,
Ctrl-C cleanup and `npm run test:cleanup-orphans` delete it like seeded data:

```typescript
const id = await I.grabTextFrom('[data-testid=new-order-id]');
await I.trackCreatedData('order', id); // await it: every I.* step is queued, so an un-awaited call may not have run yet when the test ends or crashes
```

It is deleted by the account **this worker uses** for `authRole` (default: the entity's `authRole`, else
`apiAuth.loginRole`); pass `authRole` when the API lets only the creating role delete it. The entity needs a
`delete` endpoint, otherwise the record is left on the environment with a warning. A record nobody tracks
(the test never reached `trackCreatedData`, or the entity has no delete) stays on the environment: give it a
`{{testTag}}`-style label so it can be found and swept by hand.

## Cleanup scope

| `scope` | Deleted | Use for |
|---------|---------|---------|
| `scenario` *(default)* | after the current test (`_after`) | per-case data |
| `suite` | after the current test file (`_afterSuite`) | data shared by one feature file |
| `run` | at the end of the run (`_finishTest`) | data shared by the whole run |

`suite` and `run` records are **shared** by several tests (and, for `run`, by every worker): read them, never edit or delete them in a test.

`bootstrapEntities` is seeded by `config/codeceptBootstrap.ts` and removed by `config/codeceptTeardown.ts`.
Their ids are published to `output/test-data-seed/bootstrap-seeded.json`, so a test in any worker can
reach the shared fixture with `await I.grabBootstrapSeededId('<entity>')` /
`await I.grabBootstrapSeededIds('<entity>')` — every `I.*` call returns a promise, so the `await` is required.
Those hooks are wired as both `bootstrap`/`teardown` and `bootstrapAll`/`teardownAll` and **no-op inside
worker/child processes**, so `npm run test:parallel` and `npm run test:responsive` seed shared data once
per run, not once per worker.

Cleanup is **best-effort**: a failed delete is logged as `[testDataSeed] cleanup warning: …` and the
remaining records are still deleted — a teardown problem never fails a passing test. `404` on delete is
treated as already clean.

## Auth modes

| `apiAuth.mode` | Use when |
|----------------|----------|
| `login-token` | Login returns JWT; path in `tokenJsonPath` |
| `login-cookie` | Session cookie on login; seed sends it as a `Cookie` header |
| `none` | Public create/delete endpoints |

One login per role per process — the token/cookie is cached and reused by every later seed and delete,
including the cleanup burst at the end of a test. A `401`/`403` drops the cached token, logs in again
and retries the request once, so a long run survives token expiry.

During scenarios, HTTP goes through the **REST helper** directly, so seed calls share the suite's
endpoint, timeout and request log. Not through `APIHelper`: that one signs any request without an
`Authorization` of its own with its process-wide `setToken()` bearer, which in `apiAuth.mode: none` /
`login-cookie` would make a seed sign as whichever role an unrelated `@api` step logged in as. The seed
identity travels per request instead, and seeding never changes what an `@api` step sends. A seed request
also cancels any `Authorization` / `Cookie` it did not set itself, so an earlier
`I.amBearerAuthenticated()` in the same test cannot leak into it either.
Bootstrap/teardown run outside the CodeceptJS container and use `fetch` + `API_URL`.

The two paths time out differently: `fetch` uses `TEST_DATA_SEED_TIMEOUT_MS` (15s) and retries once for
idempotent methods only, while a scenario seed is bounded by the REST helper's own `timeout` option
(10s by default) — set `helpers.REST.timeout` in `codecept.conf.ts` to change it.

## Reporting

Bootstrap runs outside the CodeceptJS container, so its calls cannot become Allure steps. The shared
fixture ids are published to `allure-results/environment.properties` as `testDataSeed.<entity>=<id>`
instead, so a report shows which records the run was acting on. Only `npm test` wipes `allure-results`
first, so those lines are rewritten (not appended) on every run, and removed when a run seeds nothing —
the report never shows a previous run's ids. Seeding inside a scenario runs under
the `I.seedTestData` step and its requests appear in the REST helper's request log.

## Interrupted runs

Every seeded id is written to `.test-data-seed-pending/` as it is created and removed once deleted.
On `SIGINT`/`SIGTERM` the scenario data, the `bootstrapEntities` data and anything a `run-workers`
worker seeded are deleted within an 8s budget, then the process exits 130 (SIGINT) / 143 (SIGTERM). Node delivers signals to
the main thread only, so a worker never runs the handler itself — the main process sweeps the ledger
for records written under its own pid, which is the pid its worker threads share.

Anything still listed belongs to a run that never finished — remove it with
`npm run test:cleanup-orphans`. Each ledger file names the process that wrote it, and the command
**skips files whose process is still running**, so it is safe to use while another suite is going.
Use `-- --force` to include those too.

## STOP (fix-rerun)

Do not weaken assertions or skip steps because seed failed — treat as **environment** or **test-data** and report to QC (wrong endpoint, missing role env, API down).
