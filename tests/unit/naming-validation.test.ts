/**
 * The naming convention's whole value is that one Feature string groups a role's tests together in
 * Allure. Its weak point is that the separators are characters nobody types: middle dot U+00B7 and
 * em dash U+2014. A hyphen looks identical at a glance, compiles fine, passes ESLint, and splits
 * the Suites tree in two. These tests pin down each way that can happen.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DASH,
  DOT,
  extractFeatureTitles,
  extractScenarioCaseIds,
  extractScenarioCases,
  extractScenarioFeature,
  extractScenarios,
  parseFeatureTitle,
  stripComments,
  validateNaming,
} from '../helpers/naming/validation';

const VALID_FEATURE = `Role: admin ${DOT} Orders ${DASH} List and filter`;

const testSource = (feature: string, extra = '') => `
import OrdersPage from '../../pages/orders.page';

Feature('${feature}');

Before(async ({ I }) => {
  await I.ensureRoleSession('admin');
});

Scenario('TC-ORD-001: Filter orders by status', async ({ I }) => {
  I.see('Orders');
}).tag('@admin-orders').tag('@role-admin').tag('@TC-ORD-001');
${extra}`;

const scenarioSource = (feature: string) => `## Feature: ${feature}

## Page: /admin/orders

### Test Case: TC-ORD-001 Filter orders by status
`;

const run = (feature: string, scenarioFeature: string = feature, extra = '') =>
  validateNaming({
    testFiles: [{ path: 'tests/e2e/features/admin-orders/admin-orders_test.ts', source: testSource(feature, extra) }],
    scenarioFiles: [{ path: 'docs/scenarios/admin-orders.md', source: scenarioSource(scenarioFeature) }],
    knownRoles: ['admin', 'qc'],
  });

describe('parseFeatureTitle', () => {
  it('accepts the three scope labels', () => {
    for (const title of [
      `Common ${DOT} Authentication ${DASH} Login`,
      `Role: qc ${DOT} Dashboard ${DASH} Summary widgets`,
      `API ${DOT} Authentication ${DASH} Token endpoints`,
    ]) {
      assert.deepEqual(parseFeatureTitle(title).errors, [], `expected "${title}" to be valid`);
    }
  });

  it('rejects an ASCII hyphen in place of the em dash', () => {
    const { errors } = parseFeatureTitle(`Role: admin ${DOT} Orders - List and filter`);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /em dash U\+2014/);
  });

  it('names the lookalike character it found', () => {
    const bullet = parseFeatureTitle(`Role: admin • Orders ${DASH} List`);
    assert.ok(
      bullet.errors.some((e) => e.includes('bullet U+2022')),
      `expected a bullet complaint, got ${JSON.stringify(bullet.errors)}`
    );

    const enDash = parseFeatureTitle(`Role: admin ${DOT} Orders – List`);
    assert.ok(
      enDash.errors.some((e) => e.includes('en dash U+2013')),
      `expected an en dash complaint, got ${JSON.stringify(enDash.errors)}`
    );
  });

  it('rejects a bare module name with no scope', () => {
    const { errors } = parseFeatureTitle('Authentication');
    assert.ok(errors.length >= 1);
    assert.match(errors.join(' '), /middle dot/);
  });

  it('rejects an unknown scope label', () => {
    const { errors } = parseFeatureTitle(`Admin ${DOT} Orders ${DASH} List`);
    assert.match(errors.join(' '), /scope label must be/);
  });

  it('flags surrounding whitespace, which is invisible but breaks the match', () => {
    const { errors } = parseFeatureTitle(`${VALID_FEATURE} `);
    assert.match(errors.join(' '), /trailing whitespace/);
  });

  it('reports the parts in order', () => {
    const { feature } = parseFeatureTitle(VALID_FEATURE);
    assert.deepEqual(feature, { scope: 'Role', roleKey: 'admin', module: 'Orders', screen: 'List and filter' });
  });
});

describe('extractors', () => {
  it('collects the tags chained after a Scenario', () => {
    const scenarios = extractScenarios(testSource(VALID_FEATURE));
    assert.equal(scenarios.length, 1);
    assert.deepEqual(scenarios[0].tags, ['@admin-orders', '@role-admin', '@TC-ORD-001']);
  });

  it('does not leak a later Scenario’s tags into an earlier one', () => {
    const source =
      testSource(VALID_FEATURE) +
      `\nScenario('TC-ORD-002: Export orders', async ({ I }) => {}).tag('@admin-orders').tag('@role-admin');\n`;
    const scenarios = extractScenarios(source);
    assert.equal(scenarios.length, 2);
    assert.deepEqual(scenarios[0].tags, ['@admin-orders', '@role-admin', '@TC-ORD-001']);
    assert.deepEqual(scenarios[1].tags, ['@admin-orders', '@role-admin']);
  });

  it('reads the "## Feature:" line exactly as written', () => {
    assert.equal(extractScenarioFeature(scenarioSource(VALID_FEATURE)), VALID_FEATURE);
    assert.equal(extractScenarioFeature('# Title\n\nno feature line\n'), undefined);
  });

  it('reads Test Case IDs in file order', () => {
    const md = '### Test Case: TC-ORD-001 First\n### Test Case: TC-ORD-002 [AC] Second\n';
    assert.deepEqual(extractScenarioCaseIds(md), ['TC-ORD-001', 'TC-ORD-002']);
  });
});

describe('things that must NOT be reported (false positives found while reviewing)', () => {
  it('accepts tags declared on Feature(), which CodeceptJS applies to every Scenario', () => {
    const source = `
Feature('${VALID_FEATURE}').tag('@admin-orders').tag('@role-admin');

Scenario('TC-ORD-001: Filter orders by status', async ({ I }) => {
  I.see('Orders');
});
`;
    const result = validateNaming({
      testFiles: [{ path: 'tests/e2e/features/admin-orders/admin-orders_test.ts', source }],
      scenarioFiles: [],
      knownRoles: ['admin'],
    });
    assert.deepEqual(result.errors, []);
  });

  it('ignores a Feature() left behind in a comment', () => {
    const source = `
// Feature('Role: admin ${DOT} Orders ${DASH} Old name');
/**
 * Renamed from Feature('Role: admin ${DOT} Orders ${DASH} Older name') in HAIJ-123.
 */
${testSource(VALID_FEATURE)}`;
    assert.deepEqual(extractFeatureTitles(source), [VALID_FEATURE]);
  });

  it('ignores a Scenario() that is commented out', () => {
    const source = `${testSource(VALID_FEATURE)}
// Scenario('TC-ORD-002: Export orders', async ({ I }) => {});
`;
    const scenarios = extractScenarios(source);
    assert.equal(scenarios.length, 1);
    assert.match(scenarios[0].title, /TC-ORD-001/);
  });

  it('keeps a URL that contains // inside a string', () => {
    const kept = stripComments("const url = 'https://example.com/path';\nFeature('x');\n");
    assert.match(kept, /https:\/\/example\.com\/path/);
    assert.match(kept, /Feature\('x'\)/);
  });

  it('accepts Data().Scenario() data-driven tests', () => {
    const source = `
Feature('${VALID_FEATURE}');

Data([{ status: 'new' }])
  .Scenario('TC-ORD-001: Filter orders by status', async ({ I }) => {})
  .tag('@admin-orders')
  .tag('@role-admin');
`;
    const result = validateNaming({
      testFiles: [{ path: 'tests/e2e/features/admin-orders/admin-orders_test.ts', source }],
      scenarioFiles: [],
      knownRoles: ['admin'],
    });
    assert.deepEqual(result.errors, []);
  });
});

describe('validateNaming', () => {
  it('rejects a Feature title assembled from a template expression', () => {
    const { errors } = parseFeatureTitle('Role: ${role} ' + DOT + ' Orders ' + DASH + ' List');
    assert.equal(errors.length, 1, JSON.stringify(errors));
    assert.match(errors[0], /must be a literal string/);
  });

  it('passes a file that follows the convention', () => {
    const result = run(VALID_FEATURE);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
  });

  it('catches a Feature title that drifted from the scenario markdown', () => {
    const result = run(VALID_FEATURE, `Role: admin ${DOT} Orders ${DASH} List & filter`);
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0].message, /byte for byte/);
    // Both sides are quoted so the reader can see which character differs.
    assert.match(result.errors[0].message, /List and filter/);
    assert.match(result.errors[0].message, /List & filter/);
  });

  it('tolerates a trailing space on the markdown side, but says so', () => {
    // Allure reads the string in the code, so invisible whitespace in the markdown is a tidiness
    // problem, not a grouping problem — it must not block a run.
    const result = validateNaming({
      testFiles: [{ path: 'tests/e2e/features/admin-orders/admin-orders_test.ts', source: testSource(VALID_FEATURE) }],
      scenarioFiles: [{ path: 'docs/scenarios/admin-orders.md', source: `## Feature: ${VALID_FEATURE}  \n` }],
      knownRoles: ['admin'],
    });
    assert.deepEqual(result.errors, []);
    assert.ok(
      result.warnings.some((w) => w.message.includes('ends in whitespace')),
      JSON.stringify(result.warnings)
    );
  });

  it('rejects a role that is not declared in project.config.yaml', () => {
    const result = run(`Role: staff ${DOT} Orders ${DASH} List and filter`);
    assert.ok(
      result.errors.some((e) => e.message.includes('not declared under auth.roles')),
      JSON.stringify(result.errors)
    );
  });

  it('requires the feature tag and the role tag', () => {
    const source = testSource(VALID_FEATURE).replace(".tag('@admin-orders').tag('@role-admin')", '');
    const result = validateNaming({
      testFiles: [{ path: 'tests/e2e/features/admin-orders/admin-orders_test.ts', source }],
      scenarioFiles: [{ path: 'docs/scenarios/admin-orders.md', source: scenarioSource(VALID_FEATURE) }],
      knownRoles: ['admin'],
    });
    const messages = result.errors.map((e) => e.message).join(' | ');
    assert.match(messages, /@admin-orders/);
    assert.match(messages, /@role-admin/);
  });

  it('rejects a Scenario title with no TC ID, and a bare TC-001', () => {
    const noId = run(VALID_FEATURE).errors;
    assert.deepEqual(noId, []);

    const withBareId = validateNaming({
      testFiles: [
        {
          path: 'tests/e2e/features/admin-orders/admin-orders_test.ts',
          source: testSource(VALID_FEATURE).replace('TC-ORD-001:', 'TC-001:'),
        },
      ],
      scenarioFiles: [],
      knownRoles: ['admin'],
    });
    assert.ok(
      withBareId.errors.some((e) => e.message.includes('TC-001')),
      JSON.stringify(withBareId.errors)
    );

    const noColon = validateNaming({
      testFiles: [
        {
          path: 'tests/e2e/features/admin-orders/admin-orders_test.ts',
          source: testSource(VALID_FEATURE).replace('TC-ORD-001: Filter', 'Filter'),
        },
      ],
      scenarioFiles: [],
      knownRoles: ['admin'],
    });
    assert.ok(
      noColon.errors.some((e) => e.message.includes('TC-<ID>: ')),
      JSON.stringify(noColon.errors)
    );
  });

  it('rejects two Feature() calls in one file', () => {
    const result = run(VALID_FEATURE, VALID_FEATURE, `\nFeature('Common ${DOT} Other ${DASH} Thing');\n`);
    assert.ok(
      result.errors.some((e) => e.message.includes('exactly one per file')),
      JSON.stringify(result.errors)
    );
  });

  it('rejects a test file whose name does not match its folder', () => {
    const result = validateNaming({
      testFiles: [{ path: 'tests/e2e/features/admin-orders/orders_test.ts', source: testSource(VALID_FEATURE) }],
      scenarioFiles: [],
      knownRoles: ['admin'],
    });
    assert.ok(
      result.errors.some((e) => e.message.includes('admin-orders_test.ts')),
      JSON.stringify(result.errors)
    );
  });

  it('rejects a duplicate Test Case ID inside one scenario file', () => {
    const result = validateNaming({
      testFiles: [],
      scenarioFiles: [
        {
          path: 'docs/scenarios/admin-orders.md',
          source: `## Feature: ${VALID_FEATURE}\n\n### Test Case: TC-ORD-001 A\n### Test Case: TC-ORD-001 B\n`,
        },
      ],
      knownRoles: ['admin'],
    });
    assert.ok(
      result.errors.some((e) => e.message.includes('repeats Test Case ID')),
      JSON.stringify(result.errors)
    );
  });

  it('warns, not errors, when a scenario has no test file yet', () => {
    const result = validateNaming({
      testFiles: [],
      scenarioFiles: [{ path: 'docs/scenarios/admin-orders.md', source: scenarioSource(VALID_FEATURE) }],
      knownRoles: ['admin'],
    });
    assert.deepEqual(result.errors, []);
    assert.equal(result.warnings.length, 1);
    assert.match(result.warnings[0].message, /no test file yet/);
  });

  it('reports a scenario with no "## Feature:" line once, even when a test file points at it', () => {
    const result = validateNaming({
      testFiles: [{ path: 'tests/e2e/features/admin-orders/admin-orders_test.ts', source: testSource(VALID_FEATURE) }],
      scenarioFiles: [{ path: 'docs/scenarios/admin-orders.md', source: '## Page: /admin/orders\n' }],
      knownRoles: ['admin'],
    });
    const missing = result.errors.filter((e) => e.message.includes('has no "## Feature:" line'));
    assert.equal(missing.length, 1, JSON.stringify(result.errors, null, 2));
    assert.equal(missing[0].file, 'docs/scenarios/admin-orders.md');
  });

  it('is a no-op on an empty repo', () => {
    const result = validateNaming({ testFiles: [], scenarioFiles: [], knownRoles: [] });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
  });
});

describe('slug scope prefix', () => {
  const scenarioOnly = (slug: string, knownRoles: string[]) =>
    validateNaming({
      testFiles: [],
      scenarioFiles: [{ path: `docs/scenarios/${slug}.md`, source: scenarioSource(VALID_FEATURE) }],
      knownRoles,
    });

  it('accepts common-, api- and a declared role as the scope', () => {
    for (const slug of ['common-auth-login', 'api-auth', 'admin-orders', 'qc-dashboard']) {
      const { errors } = scenarioOnly(slug, ['admin', 'qc']);
      assert.deepEqual(errors, [], `expected "${slug}" to be valid, got ${JSON.stringify(errors)}`);
    }
  });

  it('rejects a slug with no scope at all', () => {
    const { errors } = scenarioOnly('orders', ['admin', 'qc']);
    assert.equal(errors.length, 1);
    assert.match(errors[0].message, /no scope prefix/);
    assert.match(errors[0].message, /admin, qc/);
  });

  it('rejects a scope that is not a declared role', () => {
    const { errors } = scenarioOnly('manager-orders', ['admin', 'qc']);
    assert.equal(errors.length, 1);
    assert.match(errors[0].message, /no scope prefix/);
  });

  it('rejects a bare scope with no module after it', () => {
    for (const slug of ['common-', 'api-']) {
      const { errors } = scenarioOnly(slug, ['admin']);
      assert.equal(errors.length, 1, `expected "${slug}" to be rejected`);
      assert.match(errors[0].message, /no scope prefix/);
    }
  });

  it('still requires common- or api- when no role is declared', () => {
    const { errors } = scenarioOnly('orders', []);
    assert.equal(errors.length, 1);
    assert.match(errors[0].message, /no scope prefix/);
    assert.match(errors[0].message, /none declared/);

    assert.deepEqual(scenarioOnly('common-orders', []).errors, []);
  });

  it('requires auth.roles keys to be lowercase kebab-case', () => {
    const { errors } = scenarioOnly('admin-staff-orders', ['admin-staff', 'adminStaff', 'qc_lead']);
    assert.deepEqual(
      errors.map((e) => e.file),
      ['project.config.yaml', 'project.config.yaml']
    );
    assert.match(errors[0].message, /"adminStaff" must be lowercase kebab-case/);
    assert.match(errors[1].message, /"qc_lead" must be lowercase kebab-case/);
  });

  it('reports a bad slug once, not once per file that uses it', () => {
    const result = validateNaming({
      testFiles: [{ path: 'tests/e2e/features/orders/orders_test.ts', source: testSource(VALID_FEATURE) }],
      scenarioFiles: [{ path: 'docs/scenarios/orders.md', source: scenarioSource(VALID_FEATURE) }],
      knownRoles: ['admin'],
    });
    const scopeErrors = result.errors.filter((e) => e.message.includes('no scope prefix'));
    assert.equal(scopeErrors.length, 1, JSON.stringify(result.errors, null, 2));
  });
});

describe('Test Case ID uniqueness across files', () => {
  const twoScenarios = (first: string, second: string) =>
    validateNaming({
      testFiles: [],
      scenarioFiles: [
        {
          path: 'docs/scenarios/admin-orders.md',
          source: `## Feature: ${VALID_FEATURE}\n\n### Test Case: ${first} Filter orders\n`,
        },
        {
          path: 'docs/scenarios/qc-dashboard.md',
          source: `## Feature: Role: qc ${DOT} Dashboard ${DASH} Summary widgets\n\n### Test Case: ${second} Open dashboard\n`,
        },
      ],
      knownRoles: ['admin', 'qc'],
    });

  it('rejects the same ID in two scenario files', () => {
    const { errors } = twoScenarios('TC-ORD-001', 'TC-ORD-001');
    const dupes = errors.filter((e) => e.message.includes('is already used in'));
    assert.equal(dupes.length, 1);
    assert.equal(dupes[0].file, 'docs/scenarios/qc-dashboard.md');
    assert.match(dupes[0].message, /TC-ORD-001 is already used in docs\/scenarios\/admin-orders\.md/);
  });

  it('accepts distinct IDs in different files', () => {
    const { errors } = twoScenarios('TC-ORD-001', 'TC-DASH-001');
    assert.deepEqual(errors, []);
  });

  it('still reports a repeat inside one file as a within-file duplicate', () => {
    const result = validateNaming({
      testFiles: [],
      scenarioFiles: [
        {
          path: 'docs/scenarios/admin-orders.md',
          source: `## Feature: ${VALID_FEATURE}\n\n### Test Case: TC-ORD-001 A\n\n### Test Case: TC-ORD-001 B\n`,
        },
      ],
      knownRoles: ['admin'],
    });
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0].message, /unique within a file/);
  });
});

describe('extractScenarioCases (Covers / Viewpoint, docs/specs/test-advisor.md §3.4)', () => {
  const source = `## Feature: Common ${DOT} Leave ${DASH} Create

## Page: /leaves/new

### Test Case: TC-LEAVE-001 [AC] Create a valid request

**Covers:** AC-1, AC-2
**Viewpoint:** VP-019, VP-020 (Validation)

**Pre-condition:** none

### Test Case: TC-LEAVE-002 [Code-inferred] Viewpoint only

**Covers:** —

### Test Case: TC-LEAVE-003 [AC] Legacy case

**Steps:**
1. Covers: AC-9 inside a step is not metadata

## Page: /leaves

### Test Case: TC-LEAVE-004 [AC] List

**Covers:** AC-4

## ⚠️ Implementation Mismatches

- TC-LEAVE-004: **Covers:** AC-7 here belongs to no case
`;

  it('reads id, page, Covers and Viewpoint per case', () => {
    assert.deepEqual(extractScenarioCases(source), [
      {
        id: 'TC-LEAVE-001',
        page: '/leaves/new',
        coversRaw: 'AC-1, AC-2',
        covers: ['AC-1', 'AC-2'],
        viewpoints: ['VP-019', 'VP-020'],
      },
      { id: 'TC-LEAVE-002', page: '/leaves/new', coversRaw: '—', covers: [], viewpoints: [] },
      { id: 'TC-LEAVE-003', page: '/leaves/new', covers: [], viewpoints: [] },
      { id: 'TC-LEAVE-004', page: '/leaves', coversRaw: 'AC-4', covers: ['AC-4'], viewpoints: [] },
    ]);
  });

  it('agrees with extractScenarioCaseIds on the IDs', () => {
    assert.deepEqual(
      extractScenarioCases(source).map((c) => c.id),
      extractScenarioCaseIds(source)
    );
  });
});
