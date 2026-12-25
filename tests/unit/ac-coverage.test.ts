/**
 * Coverage figures must be deterministic — docs/specs/test-advisor.md §8. The fixture under
 * tests/unit/fixtures/ac-coverage/ plants every fault the spec lists (see its README); each test
 * pins the exact number or ID the report must give, so a parser drift cannot pass silently.
 */
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';

import {
  checkScenarioTraceability,
  checkTestProposal,
  computeAcCoverage,
  keyOfCaseId,
  keysOfCase,
  nextStep,
  parseRequirementAcs,
  parseTestProposal,
  parseUnidentifiedAcs,
  parseViewpointCatalog,
} from '../helpers/coverage/acCoverage';
import { validateNaming } from '../helpers/naming/validation';

const FIXTURE = path.join(__dirname, 'fixtures', 'ac-coverage');
const read = (...parts: string[]) => fs.readFileSync(path.join(FIXTURE, ...parts), 'utf8');
const scenarios = [{ path: 'scenarios/common-leave-create.md', source: read('scenarios', 'common-leave-create.md') }];

describe('computeAcCoverage on the main fixture (KEY LEAVE)', () => {
  const result = computeAcCoverage({
    key: 'LEAVE',
    requirement: read('requirement.md'),
    proposal: read('test-proposal.md'),
    scenarios,
  });

  it('counts only AC in force, [derived] included: 4 of 5 = 80%', () => {
    assert.equal(result.status, 'ok');
    assert.deepEqual(result.activeAcs, ['AC-1', 'AC-2', 'AC-4', 'AC-5', 'AC-6']);
    assert.deepEqual(result.coveredAcs, ['AC-1', 'AC-2', 'AC-4', 'AC-5']);
    assert.deepEqual(result.ratio, { covered: 4, total: 5, percent: 80 });
  });

  it('lists AC-6 as the only AC without a TC', () => {
    assert.deepEqual(result.uncoveredAcs, ['AC-6']);
  });

  it('keeps the struck AC-3 out of the ratio and counts the [derived] AC-5 in it', () => {
    assert.deepEqual(result.removedAcs, ['AC-3']);
    assert.deepEqual(result.derivedAcs, ['AC-5']);
    assert.ok(result.activeAcs.includes('AC-5'));
    assert.ok(result.coveredAcs.includes('AC-5'));
  });

  it('reports approved proposal rows with no TC, or with a TC that does not exist', () => {
    assert.equal(result.hasProposal, true);
    assert.deepEqual(result.missingProposed, [
      { proposalId: 'P-004', reason: 'no-mapping' },
      { proposalId: 'P-005', reason: 'tc-not-found', tcId: 'TC-LEAVE-099' },
    ]);
  });

  it('finds exactly one duplicate candidate pair', () => {
    assert.deepEqual(result.duplicateCandidates, [
      { a: 'TC-LEAVE-002', b: 'TC-LEAVE-003', covers: ['AC-2'], page: '/leaves/new' },
    ]);
  });

  it('counts TC-LIST-001 for LEAVE through the P → TC mapping, not its ID', () => {
    assert.ok(result.cases.some((tc) => tc.id === 'TC-LIST-001'));
    assert.deepEqual(result.casesWithoutCovers, ['TC-LEAVE-009']);
  });

  it('drops AC-4 to uncovered when the proposal (and so the mapping) is absent', () => {
    const noPlan = computeAcCoverage({ key: 'LEAVE', requirement: read('requirement.md'), scenarios });
    assert.equal(noPlan.hasProposal, false);
    assert.deepEqual(noPlan.uncoveredAcs, ['AC-4', 'AC-6']);
    assert.deepEqual(noPlan.ratio, { covered: 3, total: 5, percent: 60 });
    assert.deepEqual(noPlan.missingProposed, []);
  });
});

describe('computeAcCoverage when no ratio can be given', () => {
  it('reports "no active AC" instead of a percentage when every AC is struck (secondary fixture)', () => {
    const result = computeAcCoverage({
      key: 'LEAVE',
      requirement: read('no-active-ac', 'requirement.md'),
      scenarios,
    });
    assert.equal(result.status, 'no-active-ac');
    assert.equal(result.ratio, null);
    assert.deepEqual(result.activeAcs, []);
    assert.deepEqual(result.derivedAcs, []);
    assert.deepEqual(result.removedAcs, ['AC-1', 'AC-2']);
  });

  it('reports "no AC source" when requirement.md is missing', () => {
    const result = computeAcCoverage({ key: 'LEAVE', scenarios });
    assert.equal(result.status, 'no-requirement');
    assert.equal(result.ratio, null);
  });
});

describe('duplicate candidates with an optional Viewpoint', () => {
  const source = (secondViewpoint: string) => `## Feature: x

## Page: /p

### Test Case: TC-DUP-001 [AC] a

**Covers:** AC-1, AC-2
**Viewpoint:** VP-019 (Validation)

### Test Case: TC-DUP-002 [AC] b

**Covers:** AC-2, AC-1
${secondViewpoint}

## Page: /other

### Test Case: TC-DUP-003 [AC] same Covers and Viewpoint as 001, different page — never a candidate

**Covers:** AC-1, AC-2
**Viewpoint:** VP-019 (Validation)
`;
  const pairs = (secondViewpoint: string) =>
    computeAcCoverage({
      key: 'DUP',
      requirement: '## Acceptance Criteria\n- AC-1: a\n- AC-2: b\n',
      scenarios: [{ path: 'x.md', source: source(secondViewpoint) }],
    }).duplicateCandidates.map((pair) => `${pair.a}/${pair.b}`);

  it('matches on Covers and page alone when one side has no Viewpoint', () => {
    assert.deepEqual(pairs(''), ['TC-DUP-001/TC-DUP-002']);
  });

  it('does not pair cases whose Viewpoints differ', () => {
    assert.deepEqual(pairs('**Viewpoint:** VP-001 (Happy Path)'), []);
  });
});

describe('parsers', () => {
  it('parseRequirementAcs ignores bullets outside Acceptance Criteria and bullets without an ID', () => {
    const acs = parseRequirementAcs(
      '## Description\n- AC-7: not here\n## Acceptance Criteria\n1. no id\n- AC-1: yes\n## Attachments\n- AC-8: not here\n'
    );
    assert.deepEqual(acs, [{ id: 'AC-1', status: 'active' }]);
  });

  it('parseUnidentifiedAcs lists AC bullets without an ID, never the "No explicit AC field" marker', () => {
    assert.deepEqual(
      parseUnidentifiedAcs(
        '## Acceptance Criteria\n- No explicit AC field — derived from Description\n- AC-1 [derived]: a\n- added by hand\n## Attachments\n- file.png\n'
      ),
      ['added by hand']
    );
  });

  it('parseUnidentifiedAcs ignores indented bullets that detail the AC above them', () => {
    assert.deepEqual(
      parseUnidentifiedAcs(
        '## Acceptance Criteria\n- AC-1: Form validates:\n  - name is required\n  - email format\n- added by hand\n'
      ),
      ['added by hand']
    );
  });

  it('a hand-added AC without an ID stays out of the ratio but is reported, not dropped silently', () => {
    const result = computeAcCoverage({
      key: 'LEAVE',
      requirement: '## Acceptance Criteria\n- AC-1: a\n- added by hand\n',
      scenarios: [{ path: 's.md', source: '## Page: /x\n### Test Case: TC-LEAVE-001 [AC] a\n\n**Covers:** AC-1\n' }],
    });
    assert.deepEqual(result.ratio, { covered: 1, total: 1, percent: 100 });
    assert.deepEqual(result.unidentifiedAcs, ['added by hand']);
  });

  it('parseRequirementAcs also reads IDs QC added to a numbered list', () => {
    assert.deepEqual(
      parseRequirementAcs('## Acceptance Criteria\n1. AC-1: a\n2. AC-2 [derived]: b\n3. ~~AC-3~~ (x): c\n'),
      [
        { id: 'AC-1', status: 'active' },
        { id: 'AC-2', status: 'derived' },
        { id: 'AC-3', status: 'removed' },
      ]
    );
  });

  it('parseTestProposal reads approval, strike-through and the mapping table', () => {
    const proposal = parseTestProposal(read('test-proposal.md'));
    assert.deepEqual(
      proposal.rows.map((row) => `${row.id}:${row.approved ? 'x' : ' '}${row.removed ? ':removed' : ''}`),
      ['P-001:x', 'P-002:x', 'P-003:x', 'P-004:x', 'P-005:x', 'P-006: ', 'P-007:x:removed']
    );
    assert.deepEqual(proposal.mapping.get('P-002'), ['TC-LEAVE-002', 'TC-LEAVE-003']);
    assert.equal(proposal.mapping.has('P-004'), false);
  });

  it('parseViewpointCatalog reads all 221 VP and six types from docs/test-viewpoint.md', () => {
    const catalog = parseViewpointCatalog(
      fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'test-viewpoint.md'), 'utf8')
    );
    assert.equal(catalog.size, 221);
    assert.equal(catalog.get('VP-019'), 'Validation');
    assert.deepEqual([...new Set(catalog.values())].sort(), [
      'Boundary',
      'Error Handling',
      'Happy Path',
      'Non-functional',
      'Permission',
      'Validation',
    ]);
  });

  it('keyOfCaseId matches the KEY exactly, never by prefix', () => {
    assert.equal(keyOfCaseId('TC-HAIJ-123-001'), 'HAIJ-123');
    assert.equal(keyOfCaseId('TC-LEAVE-001'), 'LEAVE');
    assert.deepEqual(keysOfCase('TC-HAIJ-123-001', new Map()), ['HAIJ-123']);
  });
});

describe('validate:naming traceability (Covers / Viewpoint)', () => {
  const catalog = parseViewpointCatalog(
    fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'test-viewpoint.md'), 'utf8')
  );
  const context = {
    requirements: new Map([['LEAVE', parseRequirementAcs(read('requirement.md'))]]),
    proposals: new Map([['LEAVE', parseTestProposal(read('test-proposal.md'))]]),
    viewpointIds: new Set(catalog.keys()),
  };
  const fixtureScenario = [{ path: 'docs/scenarios/common-leave-create.md', source: scenarios[0].source }];

  it('the fixture scenario passes every other naming rule, so the errors below are the planted ones', () => {
    const naming = validateNaming({ testFiles: [], scenarioFiles: fixtureScenario, knownRoles: [] });
    assert.deepEqual(naming.errors, []);
  });

  it('errors on exactly the unknown AC-9 and the unknown VP-999', () => {
    const { errors } = checkScenarioTraceability(fixtureScenario, context);
    assert.deepEqual(
      errors.map((issue) => issue.message),
      [
        'TC-LEAVE-007: Covers AC-9, which is not in docs/requirements/LEAVE/requirement.md',
        'TC-LEAVE-008: Viewpoint VP-999 is not in docs/test-viewpoint.md',
      ]
    );
  });

  it('only warns on a struck AC and on a missing Covers line', () => {
    const { warnings } = checkScenarioTraceability(fixtureScenario, context);
    assert.deepEqual(
      warnings.map(
        (issue) => issue.message.split(':')[0] + ': ' + (issue.message.includes('struck') ? 'struck' : 'no Covers')
      ),
      ['TC-LEAVE-005: struck', 'TC-LEAVE-009: no Covers']
    );
  });

  it('only warns, once per file, when no requirement.md exists for the KEY', () => {
    const { errors, warnings } = checkScenarioTraceability(fixtureScenario, {
      requirements: new Map(),
      proposals: new Map(),
      viewpointIds: new Set(catalog.keys()),
    });
    assert.deepEqual(
      errors.map((issue) => issue.message),
      ['TC-LEAVE-008: Viewpoint VP-999 is not in docs/test-viewpoint.md']
    );
    const noSource = warnings.filter((issue) => issue.message.includes('no AC source'));
    assert.deepEqual(
      noSource.map((issue) => issue.message.split(':')[0]),
      ['TC-LEAVE-001', 'TC-LIST-001']
    );
  });

  it('skips the Viewpoint check when the catalog is absent', () => {
    const { errors } = checkScenarioTraceability(fixtureScenario, { ...context, viewpointIds: undefined });
    assert.deepEqual(
      errors.map((issue) => issue.message.split(':')[0]),
      ['TC-LEAVE-007']
    );
  });
});

describe('legacy requirement.md without AC IDs (no test proposal yet)', () => {
  const legacy = '## Acceptance Criteria\n\n1. Đăng nhập đúng thì vào /requests.\n2. Sai mật khẩu thì báo lỗi.\n';
  const scenario = [
    {
      path: 'docs/scenarios/common-auth-login.md',
      source: '## Page: /login\n\n### Test Case: TC-AUTH-001 [AC] a\n\n**Covers:** AC-1\n',
    },
  ];

  it('only warns — Covers cannot be checked yet, and the legacy flow must not fail CI', () => {
    const { errors, warnings } = checkScenarioTraceability(scenario, {
      requirements: new Map([['AUTH', parseRequirementAcs(legacy)]]),
      proposals: new Map(),
    });
    assert.deepEqual(errors, []);
    assert.deepEqual(
      warnings.map((issue) => issue.message),
      [
        'TC-AUTH-001: no AC source — docs/requirements/AUTH/requirement.md has no AC-n IDs yet (run test-advisor-proposal), Covers not checked',
      ]
    );
  });

  it('gives no ratio and says why', () => {
    const result = computeAcCoverage({ key: 'AUTH', requirement: legacy, scenarios: scenario });
    assert.equal(result.status, 'no-ac-ids');
    assert.equal(result.ratio, null);
  });
});

describe('checkTestProposal (validate:naming on test-proposal.md)', () => {
  const catalog = parseViewpointCatalog(
    fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'test-viewpoint.md'), 'utf8')
  );
  const acs = parseRequirementAcs(read('requirement.md'));
  const file = 'docs/requirements/LEAVE/test-proposal.md';
  const header = '| Duyệt | ID tạm | Màn hình/chức năng | Mô tả | Viewpoint | AC |\n|---|---|---|---|---|---|\n';
  const check = (rows: string, questions = '') =>
    checkTestProposal(file, parseTestProposal(header + rows + '\n' + questions), acs, catalog);
  const messages = (issues: { message: string }[]) => issues.map((issue) => issue.message);

  it('passes the main fixture, struck P-007 included', () => {
    const result = checkTestProposal(file, parseTestProposal(read('test-proposal.md')), acs, catalog);
    assert.deepEqual(result, { errors: [], warnings: [] });
  });

  it('parses the Viewpoint and AC cells and the questions', () => {
    const proposal = parseTestProposal(
      header +
        '| [x] | P-001 | /x | a | VP-019, VP-020 (Validation) | AC-1, AC-2 |\n' +
        '- [ ] Q-01: x? Trả lời: …\n- [ ] Q-02: y? Trả lời: 30 ngày\n- [x] Q-03: z? Trả lời: có\n'
    );
    assert.deepEqual(proposal.rows[0].viewpoints, ['VP-019', 'VP-020']);
    assert.equal(proposal.rows[0].viewpointType, 'Validation');
    assert.deepEqual(proposal.rows[0].acs, ['AC-1', 'AC-2']);
    assert.deepEqual(proposal.questions, [
      { id: 'Q-01', answered: false },
      { id: 'Q-02', answered: true },
      { id: 'Q-03', answered: true },
    ]);
  });

  it('errors on an AC or VP that does not exist, a missing type and a row mixing types', () => {
    const result = check(
      '| [x] | P-001 | /x | a | VP-001 (Happy Path) | AC-9 |\n' +
        '| [x] | P-002 | /x | b | VP-999 (Validation) | AC-1 |\n' +
        '| [x] | P-003 | /x | c | VP-019 | AC-2 |\n' +
        '| [x] | P-004 | /x | d | VP-019, VP-015 (Validation) | AC-2 |\n' +
        '| [x] | ~~P-005~~ | | (bỏ: x) | VP-999 | AC-9 |'
    );
    assert.deepEqual(messages(result.errors), [
      'P-001: AC AC-9 is not in requirement.md',
      'P-002: Viewpoint VP-999 is not in docs/test-viewpoint.md',
      'P-003: Viewpoint cell has no "(<Viewpoint Type>)" after its VP IDs',
      'P-004: VP-015 is Boundary in the catalog, not Validation — one row holds one Viewpoint Type',
    ]);
    assert.ok(result.errors.every((issue) => issue.file === file));
  });

  it('warns on a struck AC and on a ticked row waiting for an unanswered question only', () => {
    const result = check(
      '| [x] | P-001 | /x | a (chờ Q-01) | VP-001 (Happy Path) | AC-3 |\n' +
        '| [x] | P-002 | /x | b (chờ Q-02) | VP-001 (Happy Path) | AC-1 |\n' +
        '| [ ] | P-003 | /x | c (chờ Q-01) | VP-001 (Happy Path) | AC-1 |',
      '- [ ] Q-01: x? Trả lời: …\n- [ ] Q-02: y? Trả lời: 30 ngày\n'
    );
    assert.deepEqual(result.errors, []);
    assert.deepEqual(messages(result.warnings), [
      'P-001: AC AC-3 is struck out of requirement.md — strike this row or re-point it',
      'P-001: ticked [x] but still waits on Q-01, which has no answer',
    ]);
  });

  it('skips the AC check when requirement.md has no AC IDs yet', () => {
    const result = checkTestProposal(
      file,
      parseTestProposal(header + '| [x] | P-001 | /x | a | VP-001 (Happy Path) | AC-9 |'),
      [],
      catalog
    );
    assert.deepEqual(result.errors, []);
  });
});

describe('nextStep (the "Bước tiếp" line follows the state)', () => {
  const tc = (id: string, covers?: string) =>
    `### Test Case: ${id} Một trường hợp\n\n${covers ? `**Covers:** ${covers}\n\n` : ''}**Steps:**\n1. Làm\n`;
  const scenario = (...cases: string[]) => [
    { path: 'docs/scenarios/demo.md', source: `## Feature: Common · Demo — Demo\n\n${cases.join('\n')}` },
  ];
  const twoAcs = '# Requirement: DEMO\n\n## Acceptance Criteria\n\n- AC-1: Một.\n- AC-2: Hai.\n';
  const step = (input: Parameters<typeof computeAcCoverage>[0], hasTestCode = false) =>
    nextStep(computeAcCoverage(input), hasTestCode);

  it('asks for a requirement when there is none', () => {
    assert.match(step({ key: 'DEMO', scenarios: [] }), /tạo requirement\.md/);
  });

  it('asks test-advisor for AC IDs when the requirement has none', () => {
    assert.match(step({ key: 'DEMO', requirement: '## Acceptance Criteria\n\n- Một.\n', scenarios: [] }), /gán AC-ID/);
  });

  it('asks test-advisor to propose TCs when the KEY has none', () => {
    assert.match(step({ key: 'DEMO', requirement: twoAcs, scenarios: [] }), /đề xuất TC/);
  });

  it('asks test-advisor to add Covers before anything else once TCs exist', () => {
    assert.match(step({ key: 'DEMO', requirement: twoAcs, scenarios: scenario(tc('TC-DEMO-001')) }), /gán Covers/);
  });

  it('hands the remaining Covers to QC once test-advisor has run (proposal exists), instead of looping on test-advisor', () => {
    const result = step({
      key: 'DEMO',
      requirement: twoAcs,
      proposal: '# Test proposal: DEMO\n',
      scenarios: scenario(tc('TC-DEMO-001')),
    });
    assert.match(result, /QC gán Covers bằng tay/);
    assert.doesNotMatch(result, /chạy \*\*test-advisor\*\*/);
  });

  it('points to sync-scenario while an AC has no TC', () => {
    assert.match(
      step({ key: 'DEMO', requirement: twoAcs, scenarios: scenario(tc('TC-DEMO-001', 'AC-1')) }),
      /sync-scenario/
    );
  });

  it('points to test-advisor (not sync-scenario) when an approved proposal row has no TC', () => {
    const result = step({
      key: 'DEMO',
      requirement: twoAcs,
      proposal:
        '# Test proposal: DEMO\n\n## TC đề xuất\n| Duyệt | ID tạm | Màn hình/chức năng | Mô tả | Viewpoint | AC |\n|---|---|---|---|---|---|\n| [x] | P-001 | /demo | Một | VP-087 (Happy Path) | AC-1 |\n| [x] | P-002 | /demo | Hai | VP-087 (Happy Path) | AC-2 |\n\n## Đối chiếu P → TC\n| ID tạm | TC |\n|---|---|\n| P-001 | TC-DEMO-001 |\n| P-002 | |\n',
      scenarios: scenario(tc('TC-DEMO-001', 'AC-1')),
    });
    assert.match(result, /chạy lại \*\*test-advisor\*\*/);
    assert.doesNotMatch(result, /sync-scenario/);
  });

  it('points to generate-spec when every AC is covered but no test code exists, then to check-coverage', () => {
    const input = {
      key: 'DEMO',
      requirement: twoAcs,
      scenarios: scenario(tc('TC-DEMO-001', 'AC-1'), tc('TC-DEMO-002', 'AC-2')),
    };
    assert.match(step(input), /generate-spec/);
    assert.match(step(input, true), /check-coverage/);
  });
});
