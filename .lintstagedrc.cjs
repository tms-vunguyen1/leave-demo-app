/**
 * Pre-commit: ESLint only on paths ESLint would lint in a normal `eslint .` run.
 * Files in .eslintrc.js → ignorePatterns must not be passed explicitly (ESLint warns → --max-warnings=0 fails).
 * steps.d.ts: generated — sync via npm run check:def (CI). steps.js: standalone fixer outside tsconfig (ignored).
 * scripts/*.js: linted via the override in .eslintrc.js (no TS project).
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

    return commands;
  },
  '*.json': 'prettier --write',
};
