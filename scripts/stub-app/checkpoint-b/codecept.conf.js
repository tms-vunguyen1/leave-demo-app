/**
 * Runs the repo's REAL codecept.conf.ts (same helpers, hooks and plugins) against the stub app:
 * only the test location, the actor file and headless mode change.
 */
const path = require('path');

const root = path.resolve(__dirname, '..', '..', '..');
require(path.join(root, 'node_modules', 'ts-node')).register({
  transpileOnly: true,
  project: path.join(root, 'tsconfig.json'),
});
const { config: base } = require(path.join(root, 'codecept.conf.ts'));

const absolute = (value) => (typeof value === 'string' && value.startsWith('./') ? path.join(root, value) : value);
const helpers = Object.fromEntries(
  Object.entries(base.helpers).map(([name, helper]) => [
    name,
    helper.require ? { ...helper, require: absolute(helper.require) } : helper,
  ])
);

exports.config = {
  ...base,
  tests: process.env.CB_TESTS || './tests/*_test.js',
  // A run-multiple profile with three viewports whose grep includes the pinned/serial TC-CB-003 (see project.batches.yaml).
  multiple: {
    ...base.multiple,
    cb3viewports: {
      grep: /@TC-CB-003/,
      browsers: ['a', 'b', 'c'].map((name, i) => ({
        browser: 'chromium',
        windowSize: `100${i}x800`,
        outputName: name,
      })),
    },
  },
  gherkin: undefined,
  include: { I: absolute(base.include.I) },
  helpers: {
    ...helpers,
    Playwright: { ...helpers.Playwright, show: false, video: false, trace: false },
  },
  plugins: {
    ...base.plugins,
    allure: { ...base.plugins.allure, resultsDir: process.env.CB_ALLURE_DIR || './allure-results' },
    screenshotOnFail: { enabled: false },
    retryFailedStep: { enabled: false },
  },
};
