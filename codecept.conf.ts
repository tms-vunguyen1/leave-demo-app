import { setCommonPlugins } from '@codeceptjs/configure';
import * as dotenv from 'dotenv';
import { devices } from 'playwright';

import codeceptBootstrap from './config/codeceptBootstrap';
import codeceptTeardown from './config/codeceptTeardown';
import { applyConfigToEnv } from './config/loadProjectConfig';

// Load environment variables (.env overrides project.config.yaml)
dotenv.config();
applyConfigToEnv();

// setHeadlessWhen(process.env.HEADLESS === 'true');

// Enable all common plugins https://github.com/codeceptjs/configure#setcommonplugins
setCommonPlugins();

export const config = {
  name: 'Automation Testing',
  tests: './tests/e2e/features/**/*_test.ts',
  output: './output',
  helpers: {
    Playwright: {
      url: process.env.WEBSITE_URL || 'http://localhost:3000',
      basicAuth:
        process.env.BASIC_AUTH_USERNAME && process.env.BASIC_AUTH_PASSWORD
          ? { username: process.env.BASIC_AUTH_USERNAME, password: process.env.BASIC_AUTH_PASSWORD }
          : undefined,
      browser: 'chromium',
      waitForNavigation: 'domcontentloaded',
      waitForTimeout: 5000,
      show: true,
      trace: true,
      video: true,
      windowSize: '1920x1080',
      emulate: devices['Desktop Chrome'],
      chromium: {
        args: ['--no-sandbox'],
      },
    },
    REST: {
      endpoint: process.env.API_URL || 'http://localhost:3001',
      defaultHeaders: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    },
    JSONResponse: {
      requestHelper: 'Playwright',
    },
    ChaiWrapper: {
      require: 'codeceptjs-chai',
    },
    APIHelper: {
      require: './tests/helpers/api.helper.ts',
    },
    TestDataSeedHelper: {
      require: './tests/helpers/test-data-seed.helper.ts',
    },
    CommonHelper: {
      require: './tests/helpers/common.helper.ts',
    },
    AuthHelper: {
      require: './tests/helpers/auth.helper.ts',
    },
    VisualHelper: {
      require: './tests/helpers/visual.helper.ts',
    },
  },
  include: {
    I: './tests/steps_file.ts',
  },
  plugins: {
    allure: {
      require: 'allure-codeceptjs',
      enabled: true,
    },
    retryFailedStep: {
      enabled: true,
      retries: 3,
    },
    screenshotOnFail: {
      enabled: true,
      fullPageScreenshots: true,
    },
    tryTo: {
      enabled: false,
    },
    retryTo: {
      enabled: false,
    },
    subtitles: {
      enabled: true,
    },
    autoDelay: {
      enabled: true,
    },
    coverage: {
      enabled: false,
    },
  },
  multiple: {
    parallel: {
      chunks: 2,
      browsers: ['chromium', 'firefox'],
    },
    smoke: {
      grep: '@smoke',
      browsers: ['chromium'],
    },
    // Runs @responsive-tagged scenarios once per viewport. Usage: npm run test:responsive
    responsive: {
      grep: '@responsive',
      browsers: [
        { browser: 'chromium', windowSize: '1920x1080', outputName: 'desktop' },
        { browser: 'chromium', windowSize: '768x1024', outputName: 'tablet' },
        { browser: 'chromium', windowSize: '375x667', outputName: 'mobile' },
      ],
    },
  },
  // CodeceptJS 3 passes these straight to runHook, which requires a real (async) function —
  // a path string is v2 syntax and is rejected at runtime.
  // bootstrap/teardown run inside every worker; bootstrapAll/teardownAll run once in the
  // parent of run-workers / run-multiple. Both point at the same hook, which no-ops in children.
  bootstrap: codeceptBootstrap,
  teardown: codeceptTeardown,
  bootstrapAll: codeceptBootstrap,
  teardownAll: codeceptTeardown,
  hooks: [],
  gherkin: {
    features: './tests/e2e/features/**/*.feature',
  },
  require: ['ts-node/register'],
};
