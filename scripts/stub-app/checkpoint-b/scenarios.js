/**
 * Shared scenario bodies for the Checkpoint B suites (cb1..cb3 are thin files that only name the
 * Feature, so several suites exist for run-workers --suites to spread over workers).
 * Needs the CodeceptJS globals (Feature, Scenario), so require it from a *_test.js file.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..', '..');
const { detectSlot } = require(path.join(root, 'tests/helpers/auth/slot.ts'));
const { getRoleAccount } = require(path.join(root, 'tests/helpers/auth/roleCredentials.ts'));
const { getRoleStorageStatePath } = require(path.join(root, 'tests/helpers/auth/sessionCache.ts'));

const STUB = process.env.WEBSITE_URL;
const log = (entry) => fs.appendFileSync(process.env.CB_LOG, `${JSON.stringify(entry)}\n`);
const stubState = async () => (await fetch(`${STUB}/__state`)).json();
const whoAmI = (I) =>
  I.usePlaywrightTo('call /api/me', async ({ page }) =>
    page.evaluate(() =>
      fetch('/api/me').then(async (r) => ({ status: r.status, email: r.ok ? (await r.json()).email : null }))
    )
  );

exports.defineScenarios = (featureName) => {
  Feature(featureName);

  Scenario('A: login, then seed with the same account', async ({ I }) => {
    const account = getRoleAccount('qc');
    await I.ensureRoleSession('qc');
    await I.amOnPage('/home');
    const me = await whoAmI(I);
    const seeded = await I.seedTestData('product');
    const tagged = await I.seedTestData('taggedProduct');
    const state = await stubState();
    log({
      scenario: 'A',
      slot: detectSlot().slot,
      account: account.usernameEnv,
      expectedEmail: process.env[account.usernameEnv],
      browserEmail: me.email,
      seedAccount: seeded.account && seeded.account.usernameEnv,
      productOwner: state.products[seeded.id],
      taggedName: state.names[tagged.id],
      cacheFile: path.basename(getRoleStorageStatePath('qc', account)),
      cacheFileExists: fs.existsSync(getRoleStorageStatePath('qc', account)),
    });
  })
    .tag('@role-qc')
    .tag('@TC-CB-001')
    .tag('@smoke')
    .tag('@responsive');

  Scenario('B: server drops the session, ensureRoleSession logs in again as the same account', async ({ I }) => {
    const account = getRoleAccount('qc');
    const email = process.env[account.usernameEnv];
    await I.ensureRoleSession('qc');
    await I.amOnPage('/home');
    const before = await whoAmI(I);
    const uiLoginsBefore = (await stubState()).logins[email]?.ui ?? 0;

    await fetch(`${STUB}/__drop`, { method: 'POST', body: JSON.stringify({ email }) });
    const afterDrop = await whoAmI(I);

    await I.ensureRoleSession('qc');
    await I.amOnPage('/home');
    const relogged = await whoAmI(I);
    const state = await stubState();
    log({
      scenario: 'B',
      slot: detectSlot().slot,
      account: account.usernameEnv,
      expectedEmail: email,
      beforeDrop: before.email,
      statusAfterDrop: afterDrop.status,
      afterRelogin: relogged.email,
      uiLoginsBefore,
      uiLoginsAfter: state.logins[email]?.ui ?? 0,
    });
  })
    .tag('@role-qc')
    .tag('@TC-CB-002');

  Scenario('C: a record made in the browser is tracked and cleaned up with this worker account', async ({ I }) => {
    const account = getRoleAccount('qc');
    await I.ensureRoleSession('qc');
    await I.amOnPage('/home');
    // What a UI flow does: the browser session (not the seed client) creates the record.
    const created = await I.usePlaywrightTo('create a product as the browser session', async ({ page }) =>
      page.evaluate(() =>
        fetch('/api/products', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'made in the browser' }),
        }).then((r) => r.json())
      )
    );
    const state = await stubState();
    await I.trackCreatedData('product', created.id);
    log({
      scenario: 'C',
      slot: detectSlot().slot,
      account: account.usernameEnv,
      expectedEmail: process.env[account.usernameEnv],
      trackedId: created.id,
      ownerBeforeCleanup: state.products[created.id],
    });
  })
    .tag('@role-qc')
    .tag('@TC-CB-003');
};
