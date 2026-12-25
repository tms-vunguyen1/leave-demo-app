// Small checks of the last passes. Usage: node check-extra.js cookie|responsive <log>
const fs = require('fs');

const [kind, logFile] = process.argv.slice(2);
const entries = fs
  .readFileSync(logFile, 'utf8')
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
const failures = [];
const expect = (ok, msg) => {
  if (!ok) failures.push(msg);
};

if (kind === 'cookie') {
  const [d] = entries.filter((e) => e.scenario === 'D');
  const [e] = entries.filter((x) => x.scenario === 'E');
  console.log(
    `D: ${d && d.account} cache before=${d && d.cacheBefore} after clear=${d && d.cacheAfterClear}; E: logged in again as ${e && e.email} (UI logins ${e && e.uiLoginsBefore} -> ${e && e.uiLoginsAfter}), other accounts that logged in: ${e && JSON.stringify(e.othersLoggedIn)}`
  );
  expect(d && e, 'both scenarios must have run');
  if (d && e) {
    expect(
      d.cacheBefore === true && d.cacheAfterClear === false,
      "D: the account's stored session must exist, then be removed"
    );
    expect(
      e.account === d.account && e.email === e.expectedEmail,
      `E: must come back as ${d.account}, got ${e.account}/${e.email}`
    );
    expect(
      e.uiLoginsAfter === e.uiLoginsBefore + 1,
      `E: expected exactly one new UI login for this account, got ${e.uiLoginsAfter - e.uiLoginsBefore}`
    );
    expect(e.othersLoggedIn.length === 0, `E: another account logged in: ${e.othersLoggedIn}`);
    expect(e.cacheRewritten === true, "E: the account's stored session must be written again");
  }
} else if (kind === 'responsive') {
  console.log(
    `responsive children: ${entries
      .map((x) => `slot ${x.slot}:${x.account}->${x.browserEmail}`)
      .sort()
      .join(' | ')}`
  );
  expect(entries.length === 3, `expected 3 children, got ${entries.length}`);
  expect(new Set(entries.map((x) => x.account)).size === 3, 'the three children must use three different accounts');
  expect(
    entries.every((x) => x.browserEmail === x.expectedEmail && x.seedAccount === x.account),
    'each child: browser and seed must be the same account'
  );
  expect(JSON.stringify(entries.map((x) => x.slot).sort()) === '[0,1,2]', 'slots must be 0, 1, 2');
}
if (failures.length) {
  console.log(`\nFAILED (${kind}):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`OK (${kind})`);
