// Simulates a crash right after a UI-created record was tracked: the process dies with SIGKILL, so no
// teardown runs and the record can only be removed from the ledger by `test:cleanup-orphans`.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..', '..', '..');
const { getRoleAccount } = require(path.join(root, 'tests/helpers/auth/roleCredentials.ts'));

Feature('checkpoint-b-crash');

Scenario('crash after tracking a browser-made record', async ({ I }) => {
  const account = getRoleAccount('qc');
  await I.ensureRoleSession('qc');
  await I.amOnPage('/home');
  const created = await I.usePlaywrightTo('create a product as the browser session', async ({ page }) =>
    page.evaluate(() =>
      fetch('/api/products', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'orphan' }),
      }).then((r) => r.json())
    )
  );
  await I.trackCreatedData('product', created.id);
  fs.writeFileSync(
    process.env.CB_CRASH_LOG,
    JSON.stringify({ id: created.id, account: account.usernameEnv, email: process.env[account.usernameEnv] })
  );
  process.kill(process.pid, 'SIGKILL');
})
  .tag('@role-qc')
  .tag('@TC-CB-009');
