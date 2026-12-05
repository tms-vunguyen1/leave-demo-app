/**
 * Runner for `npm run test:tag -- @<tag>`.
 *
 * Why a wrapper instead of `codeceptjs run --grep @tag`: a CLI `--grep` replaces the
 * config-level grep entirely (codeceptjs/lib/container.js — `if (config.grep && !opts.grep)`),
 * so the default `@manual` / `@skip` / `@example` exclusion would silently disappear and a
 * scenario tagged `@regression @manual` would run. buildIncludeTagGrep() composes the
 * requested tag together with those exclusions; asking for an opt-out tag by name
 * (`npm run test:tag -- @manual`) still runs it.
 */
import { spawnSync } from 'child_process';
import * as path from 'path';

import { buildIncludeTagGrep } from '../config/e2eRunProfile';

const USAGE = 'Usage: npm run test:tag -- @<tag> [extra codeceptjs args]';

/** Prints the usage error and returns false when the arguments are not `@<tag> [extra args]` with one tag. */
export function checkTagArgs(argv: string[], usage: string = USAGE): boolean {
  const [tag, ...extraArgs] = argv;

  if (!tag || !tag.startsWith('@')) {
    console.error(`Missing tag.\n${usage}\nExample: npm run test:tag -- @TC-AUTH-001`);
    return false;
  }

  const extraTag = extraArgs.find((arg) => arg.startsWith('@'));
  if (extraTag) {
    console.error(
      `Only one tag is supported, got a second one: ${extraTag}\n${usage}\n` +
        'For a combination of tags run codeceptjs directly: npx codeceptjs run --grep "<pattern>"'
    );
    return false;
  }
  return true;
}

/**
 * Run the scenarios carrying one tag. Returns the exit code instead of exiting, so
 * `npm run evidence` can reuse it and post-process the run (extraEnv adds e.g. EVIDENCE=1).
 */
export function runTagged(argv: string[], extraEnv: NodeJS.ProcessEnv = {}, usage: string = USAGE): number {
  if (!checkTagArgs(argv, usage)) return 1;
  const [tag, ...extraArgs] = argv;

  // .source (no surrounding slashes) — mocha re-parses a --grep string into a RegExp.
  const grep = buildIncludeTagGrep(tag).source;
  // `codeceptjs/bin/codecept.js` is not in the package's "exports" map, so resolve the
  // package entry point ("." -> lib/index.js) and walk up to the bin from there.
  const codeceptBin = path.join(path.dirname(require.resolve('codeceptjs')), '..', 'bin', 'codecept.js');

  const result = spawnSync(process.execPath, [codeceptBin, 'run', '--steps', '--grep', grep, ...extraArgs], {
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });

  if (result.error) {
    console.error(result.error.message);
    return 1;
  }
  return result.status ?? 1;
}

if (require.main === module) {
  process.exit(runTagged(process.argv.slice(2)));
}
