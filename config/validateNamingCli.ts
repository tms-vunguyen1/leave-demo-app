/**
 * `npm run validate:naming` — enforce docs/test-naming-convention.md before a run, not after a QC
 * reads the Allure tree. Part of `validate:spec`, so CI blocks on it.
 *
 * It catches what ESLint and tsc cannot: a Feature title whose separators are lookalike characters
 * (`-` instead of em dash U+2014, bullet instead of middle dot U+00B7), or a title that drifted
 * from the `## Feature:` line in docs/scenarios/. Either one silently splits one group into two in
 * the Allure Suites tab while every test still passes.
 */
import * as fs from 'fs';
import * as path from 'path';

import { NamingIssue, validateNaming } from '../tests/helpers/naming/validation';

import { loadProjectConfig } from './loadProjectConfig';

const REPO_ROOT = path.resolve(__dirname, '..');
const FEATURES_DIR = 'tests/e2e/features';
const SCENARIOS_DIR = 'docs/scenarios';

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
const result = validateNaming({
  testFiles: testPaths.map((file) => ({ path: file, source: fs.readFileSync(path.join(REPO_ROOT, file), 'utf8') })),
  scenarioFiles: scenarioPaths.map((file) => ({
    path: file,
    source: fs.readFileSync(path.join(REPO_ROOT, file), 'utf8'),
  })),
  knownRoles: Object.keys(config.auth.roles ?? {}),
});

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
  print('Naming convention errors (docs/test-naming-convention.md):', result.errors, (line) => console.error(line));
  console.error(`\n${result.errors.length} error(s). Nothing was changed — fix the names above.`);
  process.exit(1);
}

if (!result.checkedTests && !result.checkedScenarios) {
  console.log('validate:naming: no scenarios or test files yet — nothing to check');
} else {
  console.log(`validate:naming OK — ${result.checkedTests} test file(s), ${result.checkedScenarios} scenario file(s)`);
}
