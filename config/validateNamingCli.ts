/**
 * `npm run validate:naming` — enforce docs/test-naming-convention.md before a run, not after a QC
 * reads the Allure tree. Part of `validate:spec`, so CI blocks on it.
 *
 * It catches what ESLint and tsc cannot: a Feature title whose separators are lookalike characters
 * (`-` instead of em dash U+2014, bullet instead of middle dot U+00B7), or a title that drifted
 * from the `## Feature:` line in docs/scenarios/. Either one silently splits one group into two in
 * the Allure Suites tab while every test still passes.
 *
 * It also checks Test Advisor traceability (docs/specs/test-advisor.md §5): an AC-n in `**Covers:**`
 * or a VP-n in `**Viewpoint:**` that does not exist is an error; a missing Covers line, a KEY
 * without docs/requirements/<KEY>/requirement.md, or a requirement.md with no AC-n IDs yet is
 * only a warning. Each docs/requirements/<KEY>/test-proposal.md is checked too (checkTestProposal).
 */
import * as fs from 'fs';
import * as path from 'path';

import {
  AcEntry,
  checkScenarioTraceability,
  checkTestProposal,
  ParsedProposal,
  parseRequirementAcs,
  parseTestProposal,
  parseViewpointCatalog,
} from '../tests/helpers/coverage/acCoverage';
import { NamingIssue, validateNaming } from '../tests/helpers/naming/validation';

import { loadProjectConfig } from './loadProjectConfig';
import { loadRequirementDocs } from './requirementDocs';

const REPO_ROOT = path.resolve(__dirname, '..');
const FEATURES_DIR = 'tests/e2e/features';
const SCENARIOS_DIR = 'docs/scenarios';
const VIEWPOINT_CATALOG = 'docs/test-viewpoint.md';

function readIfExists(relativeDir: string, match: (name: string) => boolean, recursive: boolean): string[] {
  const absolute = path.join(REPO_ROOT, relativeDir);
  if (!fs.existsSync(absolute)) {
    return [];
  }

  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (recursive) walk(full);
      } else if (match(entry.name)) {
        found.push(path.relative(REPO_ROOT, full).split(path.sep).join('/'));
      }
    }
  };
  walk(absolute);
  return found.sort();
}

const testPaths = readIfExists(FEATURES_DIR, (name) => name.endsWith('_test.ts'), true);
const scenarioPaths = readIfExists(SCENARIOS_DIR, (name) => name.endsWith('.md'), false);

const config = loadProjectConfig();
const scenarioFiles = scenarioPaths.map((file) => ({
  path: file,
  source: fs.readFileSync(path.join(REPO_ROOT, file), 'utf8'),
}));
const result = validateNaming({
  testFiles: testPaths.map((file) => ({ path: file, source: fs.readFileSync(path.join(REPO_ROOT, file), 'utf8') })),
  scenarioFiles,
  knownRoles: Object.keys(config.auth.roles ?? {}),
});

// Test Advisor traceability (docs/specs/test-advisor.md §5): Covers → requirement.md, Viewpoint → catalog.
const requirements = new Map<string, AcEntry[]>();
const proposals = new Map<string, ParsedProposal>();
for (const [key, docs] of loadRequirementDocs(REPO_ROOT)) {
  if (docs.requirement !== undefined) requirements.set(key, parseRequirementAcs(docs.requirement));
  if (docs.proposal !== undefined) proposals.set(key, parseTestProposal(docs.proposal));
}
const catalogPath = path.join(REPO_ROOT, VIEWPOINT_CATALOG);
const catalog = fs.existsSync(catalogPath) ? parseViewpointCatalog(fs.readFileSync(catalogPath, 'utf8')) : undefined;
const traceability = checkScenarioTraceability(scenarioFiles, {
  requirements,
  proposals,
  viewpointIds: catalog ? new Set(catalog.keys()) : undefined,
});
result.errors.push(...traceability.errors);
result.warnings.push(...traceability.warnings);
// test-proposal.md itself (rule requirement-scenario-convention.md), so the AI can fix it before generating scenarios.
for (const [key, proposal] of proposals) {
  const check = checkTestProposal(
    `docs/requirements/${key}/test-proposal.md`,
    proposal,
    requirements.get(key),
    catalog
  );
  result.errors.push(...check.errors);
  result.warnings.push(...check.warnings);
}

const print = (label: string, issues: NamingIssue[], log: (line: string) => void) => {
  if (!issues.length) return;
  log(label);
  for (const issue of issues) {
    log(`  ${issue.file}`);
    log(`    - ${issue.message}`);
  }
};

print('Naming convention warnings:', result.warnings, (line) => console.warn(line));

if (result.errors.length) {
  print(
    'Naming convention errors (docs/test-naming-convention.md; Covers/Viewpoint: docs/test-scenario-template.md; test-proposal.md: .claude/rules/requirement-scenario-convention.md):',
    result.errors,
    (line) => console.error(line)
  );
  console.error(`\n${result.errors.length} error(s). Nothing was changed — fix the names above.`);
  process.exit(1);
}

if (!result.checkedTests && !result.checkedScenarios && !proposals.size) {
  console.log('validate:naming: no scenarios or test files yet — nothing to check');
} else {
  console.log(
    `validate:naming OK — ${result.checkedTests} test file(s), ${result.checkedScenarios} scenario file(s), ${proposals.size} test proposal(s)`
  );
}
