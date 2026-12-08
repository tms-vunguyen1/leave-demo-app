module.exports = {
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: 'tsconfig.json',
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint/eslint-plugin', 'import'],
  extends: [
    'plugin:@typescript-eslint/eslint-recommended',
    'plugin:@typescript-eslint/recommended',
    'prettier',
    'plugin:prettier/recommended',
  ],
  root: true,
  env: {
    node: true,
  },
  // steps.d.ts: generated — verify with npm run check:def. steps.js: standalone fixer outside tsconfig, so typed lint can't parse it
  ignorePatterns: ['.eslintrc.js', 'steps.d.ts', 'steps.js'],
  overrides: [
    {
      // Plain Node CLI scripts (and the demo app): not in tsconfig, so parse them without the TS
      // project (no type-aware rules) instead of leaving them unlinted.
      files: ['scripts/**/*.js', 'demo-app/**/*.js'],
      parserOptions: { project: null, sourceType: 'script', ecmaVersion: 2022 },
      rules: {
        '@typescript-eslint/no-require-imports': 'off',
        '@typescript-eslint/no-var-requires': 'off',
      },
    },
  ],
  rules: {
    '@typescript-eslint/interface-name-prefix': 'off',
    '@typescript-eslint/explicit-function-return-type': 'off',
    '@typescript-eslint/explicit-module-boundary-types': 'off',
    '@typescript-eslint/no-explicit-any': 'off',
    'import/order': [
      'error',
      {
        pathGroups: [
          {
            pattern: '@tests/**',
            group: 'internal',
            position: 'after',
          },
        ],
        pathGroupsExcludedImportTypes: ['internal'],
        'newlines-between': 'always',
        groups: ['builtin', 'external', 'internal', 'unknown', 'parent', 'sibling', 'index', 'object', 'type'],
        alphabetize: {
          order: 'asc',
          caseInsensitive: true,
        },
      },
    ],
  },
};
