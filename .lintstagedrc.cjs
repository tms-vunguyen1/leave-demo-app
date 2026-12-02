/**
 * Pre-commit: ESLint only on what `npm run lint` (`eslint . --ext .ts`) lints — staged `.ts` files.
 * `.js` files sit outside tsconfig.json, so typed ESLint fails on them with `parserOptions.project`.
 * steps.d.ts: generated, and in .eslintrc.js → ignorePatterns (passing it explicitly warns → --max-warnings=0 fails);
 * sync via npm run check:def (CI).
 */
const SKIP_ESLINT = /(?:^|\/)steps\.d\.ts$/;

const quote = (file) => `"${file.replace(/"/g, '\\"')}"`;

module.exports = {
  '*.{ts,js}': (filenames) => {
    const eslintTargets = filenames.filter((f) => f.endsWith('.ts') && !SKIP_ESLINT.test(f));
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
