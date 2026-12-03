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

const [tag, ...extraArgs] = process.argv.slice(2);

if (!tag || !tag.startsWith('@')) {
  console.error(`Missing tag.\n${USAGE}\nExample: npm run test:tag -- @TC-AUTH-001`);
  process.exit(1);
}

const extraTag = extraArgs.find((arg) => arg.startsWith('@'));
if (extraTag) {
  console.error(
    `Only one tag is supported, got a second one: ${extraTag}\n${USAGE}\n` +
      'For a combination of tags run codeceptjs directly: npx codeceptjs run --grep "<pattern>"'
  );
  process.exit(1);
}

// .source (no surrounding slashes) — mocha re-parses a --grep string into a RegExp.
const grep = buildIncludeTagGrep(tag).source;
// `codeceptjs/bin/codecept.js` is not in the package's "exports" map, so resolve the
// package entry point ("." -> lib/index.js) and walk up to the bin from there.
const codeceptBin = path.join(path.dirname(require.resolve('codeceptjs')), '..', 'bin', 'codecept.js');

const result = spawnSync(process.execPath, [codeceptBin, 'run', '--steps', '--grep', grep, ...extraArgs], {
  stdio: 'inherit',
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
