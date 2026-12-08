/**
 * Unit tests for the run-profile grep (config/e2eRunProfile.ts).
 *
 * This logic decides which scenarios run at all, and a wrong pattern fails silently in
 * the dangerous direction: if the opt-out tags stop being excluded, the suite still goes
 * green — it just runs `@manual` / `@skip` scenarios and puts them in Allure. (The
 * opposite mistake, excluding everything, is already caught by CodeceptJS:
 * lib/listener/emptyRun.js fails the run when process.env.CI is set.)
 *
 * Run: npm run test:unit  — no browser, no app under test.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  DEFAULT_EXCLUDE_TAGS_NORMALIZED,
  buildDefaultScenarioGrep,
  buildIncludeTagGrep,
  getExcludeTagsByDefault,
  resolveDefaultScenarioGrep,
  shouldRetainArtifactsOnFailureOnly,
} from '../../config/e2eRunProfile';
import { DEFAULT_EXCLUDE_TAGS } from '../../config/loadProjectConfig';

import type { ProjectConfig } from '../../config/loadProjectConfig';

const ENV_FLAG = 'CODECEPT_INCLUDE_EXCLUDED_TAGS';

/** Only the `e2e` block matters here — the rest of ProjectConfig is irrelevant. */
function projectConfig(e2e?: ProjectConfig['e2e']): ProjectConfig {
  return { e2e } as unknown as ProjectConfig;
}

/** The shipped list, read from its source instead of being restated here. */
const DEFAULTS = projectConfig({ excludeTagsByDefault: [...DEFAULT_EXCLUDE_TAGS] });

/** Mocha full title: "<Feature>: <Scenario title> <tags>" */
const title = (name: string, ...tags: string[]) => `Common · Login: ${name}${tags.length ? ` ${tags.join(' ')}` : ''}`;

afterEach(() => {
  delete process.env[ENV_FLAG];
});

describe('buildDefaultScenarioGrep', () => {
  const grep = () => buildDefaultScenarioGrep(DEFAULTS);

  it('runs scenarios without an opt-out tag', () => {
    assert.ok(grep().test(title('TC-001: login ok')));
    assert.ok(grep().test(title('TC-002: login ok', '@smoke', '@role-qc')));
  });

  it('excludes @manual', () => {
    assert.equal(grep().test(title('TC-003: otp', '@manual')), false);
  });

  it('excludes @skip', () => {
    assert.equal(grep().test(title('TC-003: otp', '@skip')), false);
  });

  it('excludes @example', () => {
    assert.equal(grep().test(title('TC-003: otp', '@example')), false);
  });

  it('excludes a scenario that carries an opt-out tag alongside others', () => {
    assert.equal(grep().test(title('TC-004: regression', '@regression', '@manual')), false);
  });

  it('matches whole tags only — @skipped / @manual-review are not opt-out tags', () => {
    assert.ok(grep().test(title('TC-005: boundary', '@skipped')));
    assert.ok(grep().test(title('TC-006: boundary', '@manual-review')));
    assert.ok(grep().test(title('TC-007: boundary', '@example-login')));
  });

  it('honours a project-specific tag list', () => {
    const custom = buildDefaultScenarioGrep(projectConfig({ excludeTagsByDefault: ['wip'] }));
    assert.equal(custom.test(title('TC-008: draft', '@wip')), false);
    assert.ok(custom.test(title('TC-009: otp', '@manual')), '@manual is no longer excluded');
  });

  it('accepts tag names with or without the @ prefix', () => {
    const withAt = buildDefaultScenarioGrep(projectConfig({ excludeTagsByDefault: ['@wip'] }));
    assert.equal(withAt.test(title('TC-010: draft', '@wip')), false);
  });

  it('runs everything when the exclusion list is explicitly empty', () => {
    assert.deepEqual(getExcludeTagsByDefault(projectConfig({ excludeTagsByDefault: [] })), []);
    const none = buildDefaultScenarioGrep(projectConfig({ excludeTagsByDefault: [] }));
    assert.ok(none.test(title('TC-011: otp', '@manual')));
    assert.ok(none.test(title('TC-012: paused', '@skip')));
  });

  it('falls back to the built-in list only when the key is absent or blank', () => {
    assert.deepEqual(getExcludeTagsByDefault(projectConfig()), DEFAULT_EXCLUDE_TAGS_NORMALIZED);
    assert.deepEqual(getExcludeTagsByDefault(projectConfig({})), DEFAULT_EXCLUDE_TAGS_NORMALIZED);
    // `excludeTagsByDefault:` with no value parses to null in YAML
    const blank = projectConfig({ excludeTagsByDefault: null as unknown as string[] });
    assert.deepEqual(getExcludeTagsByDefault(blank), DEFAULT_EXCLUDE_TAGS_NORMALIZED);
  });
});

describe('buildIncludeTagGrep', () => {
  it('requires the requested tag', () => {
    const grep = buildIncludeTagGrep('@smoke', DEFAULTS);
    assert.ok(grep.test(title('TC-020: login', '@smoke')));
    assert.equal(grep.test(title('TC-021: login', '@api')), false);
  });

  it('keeps the opt-out exclusions — this is what a bare `--grep @tag` loses', () => {
    const grep = buildIncludeTagGrep('@regression', DEFAULTS);
    assert.ok(grep.test(title('TC-022: regression', '@regression')));
    assert.equal(grep.test(title('TC-023: regression', '@regression', '@manual')), false);
  });

  it('drops its own exclusion when the requested tag is an opt-out tag', () => {
    const grep = buildIncludeTagGrep('@manual', DEFAULTS);
    assert.ok(grep.test(title('TC-024: otp', '@manual')), 'npm run test:tag -- @manual must run');
    assert.equal(grep.test(title('TC-025: otp', '@manual', '@skip')), false, 'other exclusions still apply');
  });

  it('matches whole tags only', () => {
    const grep = buildIncludeTagGrep('@smoke', DEFAULTS);
    assert.equal(grep.test(title('TC-026: login', '@smoke-lite')), false);
  });

  it('accepts a tag without the @ prefix', () => {
    assert.ok(buildIncludeTagGrep('smoke', DEFAULTS).test(title('TC-027: login', '@smoke')));
  });
});

describe(`${ENV_FLAG}=1 opt-in`, () => {
  it('disables the default grep entirely', () => {
    assert.ok(resolveDefaultScenarioGrep(DEFAULTS) instanceof RegExp);
    process.env[ENV_FLAG] = '1';
    assert.equal(resolveDefaultScenarioGrep(DEFAULTS), undefined);
  });

  it('drops the exclusions from the include-tag profiles (smoke / api / responsive)', () => {
    process.env[ENV_FLAG] = '1';
    const grep = buildIncludeTagGrep('@smoke', DEFAULTS);
    assert.ok(grep.test(title('TC-030: otp', '@smoke', '@manual')));
  });

  it('is ignored for any other value', () => {
    process.env[ENV_FLAG] = '0';
    assert.ok(resolveDefaultScenarioGrep(DEFAULTS) instanceof RegExp);
  });
});

describe('pattern survives being passed as a CLI --grep string', () => {
  // run-multiple stringifies the profile grep into `--grep <pattern>` and `scripts/run-tag.ts`
  // passes `.source`; mocha then turns that string back into a RegExp (Mocha.prototype.grep).
  const mochaParse = (value: string): RegExp => {
    const arg = value.match(/^\/(.*)\/([gimy]{0,4})$|.*/);
    return new RegExp(arg[1] || arg[0], arg[2]);
  };

  it('round-trips the default grep passed as `.source` (scripts/run-tag.ts)', () => {
    const original = buildDefaultScenarioGrep(DEFAULTS);
    const parsed = mochaParse(original.source);
    assert.equal(parsed.source, original.source);
    assert.equal(parsed.test(title('TC-040: otp', '@manual')), false);
    assert.ok(parsed.test(title('TC-041: login', '@smoke')));
  });

  it('round-trips the default grep passed with slashes (run-multiple)', () => {
    const original = buildDefaultScenarioGrep(DEFAULTS);
    const parsed = mochaParse(String(original));
    assert.equal(parsed.source, original.source);
    assert.equal(parsed.test(title('TC-040: otp', '@manual')), false);
    assert.ok(parsed.test(title('TC-041: login', '@smoke')));
  });

  it('round-trips an include-tag grep', () => {
    const original = buildIncludeTagGrep('@smoke', DEFAULTS);
    const parsed = mochaParse(original.source);
    assert.equal(parsed.source, original.source);
    assert.ok(parsed.test(title('TC-042: login', '@smoke')));
    assert.equal(parsed.test(title('TC-043: login', '@smoke', '@skip')), false);
  });
});

describe('shouldRetainArtifactsOnFailureOnly', () => {
  it('defaults to true when not configured', () => {
    assert.equal(shouldRetainArtifactsOnFailureOnly(projectConfig()), true);
    assert.equal(shouldRetainArtifactsOnFailureOnly(projectConfig({})), true);
  });

  it('respects an explicit false', () => {
    assert.equal(shouldRetainArtifactsOnFailureOnly(projectConfig({ retainArtifactsOnFailureOnly: false })), false);
  });
});
