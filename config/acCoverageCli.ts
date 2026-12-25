/**
 * `npm run coverage:ac -- <KEY> [--json] [--requirement-dir <dir>] [--scenarios-dir <dir>]`
 *
 * Deterministic half of the Test Advisor coverage report (docs/specs/test-advisor.md §4): reads
 * docs/requirements/<KEY>/{requirement,test-proposal}.md and every docs/scenarios/*.md, then prints a
 * summary for QC, or JSON (`--json`) for the `test-advisor` agent to build coverage-report.md on.
 * Report only — always exits 0 on a computed report; coverage never blocks CI at this stage.
 * The summary is written in Vietnamese on purpose: it is read by QC, like test-proposal.md and coverage-report.md
 * (default language in docs/specs/test-advisor.md).
 */
import * as fs from 'fs';
import * as path from 'path';

import { computeAcCoverage, CoverageResult, nextStep } from '../tests/helpers/coverage/acCoverage';

import { loadRequirementDocs, readRequirementDocs, REQUIREMENTS_DIR } from './requirementDocs';

const REPO_ROOT = path.resolve(__dirname, '..');
const SCENARIOS_DIR = 'docs/scenarios';
const FEATURES_DIR = 'tests/e2e/features';

const USAGE = 'Usage: npm run coverage:ac -- <KEY> [--json] [--requirement-dir <dir>] [--scenarios-dir <dir>]';

/** The value after a flag; a missing one (end of the line, or another flag) must not fall back to the default dir. */
function flagValue(argv: string[], index: number, flag: string): string {
  const value = argv[index];
  if (value === undefined || value.startsWith('--')) throw new Error(`${flag} needs a value`);
  return value;
}

function parseArgs(argv: string[]) {
  const options: { key?: string; json: boolean; requirementDir?: string; scenariosDir?: string } = { json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--requirement-dir') options.requirementDir = flagValue(argv, ++i, arg);
    else if (arg === '--scenarios-dir') options.scenariosDir = flagValue(argv, ++i, arg);
    else if (!arg.startsWith('--') && !options.key) options.key = arg;
    else throw new Error(`unknown argument "${arg}"`);
  }
  return options;
}

const relative = (file: string) => path.relative(REPO_ROOT, file).split(path.sep).join('/');

function summary(result: CoverageResult & { nextStep: string }, requirementPath: string): string[] {
  const lines = [`Coverage AC — ${result.key}`, ''];
  if (!result.hasProposal) {
    lines.push('Cảnh báo: chưa có test-proposal.md — scenario chưa qua Test Advisor (chạy test-advisor).', '');
  }

  if (result.status === 'no-requirement') {
    lines.push(`Không có nguồn AC: không tìm thấy ${requirementPath}. Không tính tỷ lệ.`);
  } else if (result.status === 'no-ac-ids') {
    lines.push(`Không có nguồn AC: ${requirementPath} chưa có AC-ID (chạy test-advisor để gán). Không tính tỷ lệ.`);
  } else if (result.status === 'no-active-ac') {
    lines.push('Không có AC còn hiệu lực (mọi AC đều bị gạch). Không tính tỷ lệ.');
  } else if (result.ratio) {
    const { covered, total, percent } = result.ratio;
    lines.push(`Tỷ lệ AC đã bao phủ: ${covered}/${total} (${percent}%)`);
    lines.push(`AC chưa có TC: ${result.uncoveredAcs.join(', ') || 'không có'}`);
  }
  if (result.derivedAcs.length) {
    lines.push(`AC do AI tách từ mô tả (đã tính vào tỷ lệ, QC kiểm tra): ${result.derivedAcs.join(', ')}`);
  }
  // With no AC-ID at all, the no-ac-ids line above already says so; here they sit beside AC that have one.
  if (result.unidentifiedAcs.length && result.status !== 'no-ac-ids') {
    lines.push(
      `Cảnh báo: ${result.unidentifiedAcs.length} AC chưa có AC-ID, không tính vào tỷ lệ (chạy test-advisor để gán): ${result.unidentifiedAcs.join(' | ')}`
    );
  }

  if (result.hasProposal) {
    const missing = result.missingProposed.map((item) =>
      item.reason === 'no-mapping'
        ? `${item.proposalId} (chưa có TC trong bảng đối chiếu)`
        : `${item.proposalId} → ${item.tcId} (TC không có trong scenario)`
    );
    lines.push(`TC thiếu (a): ${missing.join('; ') || 'không có'}`);
  }
  const pairs = result.duplicateCandidates.map(
    (pair) => `${pair.a} ↔ ${pair.b} (Covers ${pair.covers.join(', ')}, ${pair.page ?? 'không có Page'})`
  );
  lines.push(`Ứng viên trùng (AI xác nhận): ${pairs.join('; ') || 'không có'}`);
  if (result.casesWithoutCovers.length) {
    lines.push(`TC chưa có Covers (không tính vào tỷ lệ): ${result.casesWithoutCovers.join(', ')}`);
  }

  lines.push('', `Bước tiếp: ${result.nextStep.replace(/\*\*/g, '')}`);
  return lines;
}

function main() {
  let options: ReturnType<typeof parseArgs>;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`coverage:ac: ${(error as Error).message}\n${USAGE}`);
    process.exit(2);
  }
  // The KEY becomes a path segment, so only a plain issue key / module code is accepted.
  if (!options.key || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(options.key)) {
    console.error(`coverage:ac: missing or invalid <KEY>\n${USAGE}`);
    process.exit(2);
  }
  const { key } = options;

  const requirementDir = path.resolve(REPO_ROOT, options.requirementDir ?? path.join(REQUIREMENTS_DIR, key));
  const scenariosDir = path.resolve(REPO_ROOT, options.scenariosDir ?? SCENARIOS_DIR);
  const requirementPath = path.join(requirementDir, 'requirement.md');

  // Other KEYs' proposals can map their P-xxx to a TC — needed for the "belongs to KEY" rule.
  const otherProposals = new Map<string, string>();
  for (const [otherKey, docs] of loadRequirementDocs(REPO_ROOT)) {
    if (docs.proposal && otherKey !== key) otherProposals.set(otherKey, docs.proposal);
  }

  const scenarios = fs.existsSync(scenariosDir)
    ? fs
        .readdirSync(scenariosDir)
        .filter((name) => name.endsWith('.md'))
        .sort()
        .map((name) => {
          const file = path.join(scenariosDir, name);
          return { path: relative(file), source: fs.readFileSync(file, 'utf8') };
        })
    : [];

  const result = computeAcCoverage({
    key,
    ...readRequirementDocs(requirementDir),
    otherProposals,
    scenarios,
  });

  // Scenario docs/scenarios/<slug>.md ↔ test tests/e2e/features/<slug>/<slug>_test.ts (docs/test-naming-convention.md).
  const hasTestCode = [...new Set(result.cases.map((tc) => path.basename(tc.path, '.md')))].some((slug) =>
    fs.existsSync(path.join(REPO_ROOT, FEATURES_DIR, slug, `${slug}_test.ts`))
  );
  const report = { ...result, nextStep: nextStep(result, hasTestCode) };

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(summary(report, relative(requirementPath)).join('\n'));
  }
}

main();
