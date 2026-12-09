/**
 * `npm run evidence -- @<tag>` — run the tagged E2E scenarios with evidence recording on, then
 * turn what the plugin captured into mp4 + runbook per TC and output/evidence/index.md.
 * Same tag handling as `npm run test:tag` (scripts/run-tag.ts). Failing scenarios still get
 * evidence (marked FAIL); the exit code is the test run's.
 */
import * as dotenv from 'dotenv';

import { FFMPEG_INSTALL_HINT, findFfmpeg } from '../config/evidence/ffmpeg';
import { finalizeEvidence } from '../config/evidence/finalize';
import { EVIDENCE_ENV, EVIDENCE_ROOT, resolveEvidenceSettings } from '../config/evidence/settings';

import { checkTagArgs, runTagged } from './run-tag';

dotenv.config();

async function main(): Promise<number> {
  const usage = 'Usage: npm run evidence -- @<tag>';
  if (!checkTagArgs(process.argv.slice(2), usage)) return 1;

  // Fail before the (slow) run, not after it.
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) {
    console.error(FFMPEG_INSTALL_HINT);
    return 1;
  }
  const settings = resolveEvidenceSettings();

  // Always headless: in a headed window every screenshot resizes the page surface, so the
  // recorded video jumps between two layouts (visible flicker). Headless frames stay stable.
  const code = runTagged(process.argv.slice(2), { [EVIDENCE_ENV]: '1', HEADLESS: 'true' }, usage);
  const { metas, warnings } = await finalizeEvidence(ffmpeg, settings);
  for (const warning of warnings) console.warn(`warning: ${warning}`);
  console.log(`Evidence: ${metas.length} test case(s) → ${EVIDENCE_ROOT}/index.md`);
  return code;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);
