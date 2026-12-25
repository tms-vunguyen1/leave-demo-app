#!/usr/bin/env node
/**
 * Remove test artifacts before a run (npm pretest) — but keep output/fail-reports
 * (skill fail-test-report), output/failure-analysis (skill failure-analysis), output/bug-reports (skill bug-report) and output/evidence (npm run evidence) so reports and
 * evidence meant for viewers are not silently deleted by the next `npm test`.
 * Node fs instead of `rimraf <glob>`: no glob/extglob or shell-quoting surprises.
 */

const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const TOP_LEVEL = ['reports', 'allure-results', 'allure-report'];
const OUTPUT_DIR = path.join(ROOT, 'output');
const KEEP_IN_OUTPUT = new Set(['fail-reports', 'evidence', 'failure-analysis', 'bug-reports']);

function remove(target) {
  fs.rmSync(target, { recursive: true, force: true });
}

for (const dir of TOP_LEVEL) {
  remove(path.join(ROOT, dir));
}

if (fs.existsSync(OUTPUT_DIR)) {
  for (const entry of fs.readdirSync(OUTPUT_DIR)) {
    if (KEEP_IN_OUTPUT.has(entry)) continue;
    remove(path.join(OUTPUT_DIR, entry));
  }
}
