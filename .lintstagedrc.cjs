/**
 * Pre-commit: ESLint only on paths ESLint would lint in a normal `eslint .` run.
 * Files in .eslintrc.js → ignorePatterns must not be passed explicitly (ESLint warns → --max-warnings=0 fails).
 * steps.d.ts: generated — sync via npm run check:def (CI). steps.js: standalone fixer outside tsconfig (ignored).
 * scripts/*.js: linted via the override in .eslintrc.js (no TS project).
 * tsc: whole-project type check (~3–4 s), run last when a .ts file is staged. lint-staged hides the
 * unstaged part of partially staged files, but files with only unstaged edits stay visible to tsc,
 * so CI (validate:spec) remains the final gate.
 */
const SKIP_ESLINT = /(?:^|\/)(?:steps\.d\.ts|steps\.js|\.eslintrc\.js)$/;

const quote = (file) => `"${file.replace(/"/g, '\\"')}"`;

module.exports = {
  '*.{ts,js}': (filenames) => {
    const eslintTargets = filenames.filter((f) => !SKIP_ESLINT.test(f));
    const commands = [];

    if (eslintTargets.length > 0) {
      commands.push(`eslint --fix --max-warnings=0 ${eslintTargets.map(quote).join(' ')}`);
    }

    if (filenames.length > 0) {
      commands.push(`prettier --write ${filenames.map(quote).join(' ')}`);
    }

    if (filenames.some((f) => f.endsWith('.ts'))) {
      commands.push('tsc --noEmit');
    }

    return commands;
  },
  '*.json': 'prettier --write',
};
