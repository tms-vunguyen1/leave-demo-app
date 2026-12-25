// Verification 4 of the design: delete the stored session cookie of an account between two scenarios;
// the next scenario must log in again with that SAME account.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..', '..', '..');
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

Feature('checkpoint-b-cookie');

Scenario("D: log in, then remove this account's stored session", async ({ I }) => {
  const account = getRoleAccount('qc');
  await I.ensureRoleSession('qc');
  await I.amOnPage('/home');
  const me = await whoAmI(I);
  const file = getRoleStorageStatePath('qc', account);
  const existedBefore = fs.existsSync(file);
  await I.clearRoleSessionCache('qc');
  log({
    scenario: 'D',
    account: account.usernameEnv,
    expectedEmail: process.env[account.usernameEnv],
    email: me.email,
    cacheBefore: existedBefore,
    cacheAfterClear: fs.existsSync(file),
  });
})
  .tag('@role-qc')
  .tag('@TC-CB-010');

Scenario('E: the next scenario logs in again as the same account', async ({ I }) => {
  const account = getRoleAccount('qc');
  const email = process.env[account.usernameEnv];
  const before = (await stubState()).logins[email]?.ui ?? 0;
  await I.ensureRoleSession('qc');
  await I.amOnPage('/home');
  const me = await whoAmI(I);
  const state = await stubState();
  log({
    scenario: 'E',
    account: account.usernameEnv,
    expectedEmail: email,
    email: me.email,
    uiLoginsBefore: before,
    uiLoginsAfter: state.logins[email]?.ui ?? 0,
    othersLoggedIn: Object.keys(state.logins).filter((e) => e !== email),
    cacheRewritten: fs.existsSync(getRoleStorageStatePath('qc', account)),
  });
})
  .tag('@role-qc')
  .tag('@TC-CB-011');
