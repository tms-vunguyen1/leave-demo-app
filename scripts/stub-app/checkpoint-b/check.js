// Prints and asserts what one pass logged.
//   node check.js <log> <label> <events.json> [--single]
// Default: a parallel pass (3 workers, 3 accounts). --single: a plain `codeceptjs run`, one account.
const fs = require('fs');

const [logFile, label, eventsFile, ...flags] = process.argv.slice(2);
const single = flags.includes('--single');
const entries = fs
  .readFileSync(logFile, 'utf8')
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
const A = entries.filter((e) => e.scenario === 'A');
const B = entries.filter((e) => e.scenario === 'B');
const C = entries.filter((e) => e.scenario === 'C');
const events = JSON.parse(fs.readFileSync(eventsFile, 'utf8'));
const failures = [];
const expect = (ok, msg) => {
  if (!ok) failures.push(msg);
};

console.log(`\n== ${label}`);
for (const e of A)
  console.log(
    `A slot ${e.slot}  testTag ${e.taggedName}  account ${e.account}  browser=/api/me:${e.browserEmail}  seed=${e.seedAccount}  product owner=${e.productOwner}  cache=${e.cacheFile} (${e.cacheFileExists ? 'written' : 'MISSING'})`
  );
for (const e of B)
  console.log(
    `B slot ${e.slot}  account ${e.account}  drop->${e.statusAfterDrop}  relogin as ${e.afterRelogin}  ui logins ${e.uiLoginsBefore}->${e.uiLoginsAfter}`
  );
for (const e of C)
  console.log(
    `C slot ${e.slot}  account ${e.account}  record ${e.trackedId} made by browser session ${e.ownerBeforeCleanup}`
  );
console.log(`stub events: ${events.join(' | ')}`);

expect(
  A.length === 3 && B.length === 3 && C.length === 3,
  `expected 3 A, 3 B and 3 C entries, got ${A.length}/${B.length}/${C.length}`
);
if (single) {
  expect(new Set(A.concat(B).map((e) => e.account)).size === 1, 'a single run must use exactly one account');
  expect(
    A.concat(B).every((e) => e.slot === 0),
    'a single run must be slot 0'
  );
  expect(
    B.length > 0 && B[0].uiLoginsBefore === 1,
    `exactly one UI login expected before the first drop, got ${B[0] && B[0].uiLoginsBefore}`
  );
  expect(
    events.filter((e) => e.startsWith('ui-login')).length === 1 + B.length,
    'UI logins must be 1 (first scenario) + one per drop'
  );
} else {
  expect(new Set(A.map((e) => e.account)).size === 3, 'the three workers did not use three different accounts');
}
for (const e of A) {
  expect(
    e.browserEmail === e.expectedEmail,
    `A ${e.account}: browser session belongs to ${e.browserEmail}, expected ${e.expectedEmail}`
  );
  expect(e.seedAccount === e.account, `A ${e.account}: seeded with ${e.seedAccount}`);
  expect(e.productOwner === e.expectedEmail, `A ${e.account}: product owned by ${e.productOwner}`);
  expect(
    e.cacheFileExists && e.cacheFile === `qc@${e.account}.json`,
    `A ${e.account}: cache file ${e.cacheFile} exists=${e.cacheFileExists}`
  );
}
const tags = A.map((e) => e.taggedName);
for (const e of A) {
  expect(
    new RegExp(`^E2E [a-z0-9]+-w${e.slot}-TC-CB-001$`).test(e.taggedName),
    `A ${e.account}: {{testTag}} came out as "${e.taggedName}"`
  );
}
if (!single) expect(new Set(tags).size === tags.length, `{{testTag}} is not unique per worker: ${tags.join(', ')}`);
expect(
  new Set(tags.map((t) => t && t.replace(/^E2E /, '').split('-')[0])).size === 1,
  `workers do not share one run id: ${tags.join(', ')}`
);
for (const e of C) {
  expect(
    e.ownerBeforeCleanup === e.expectedEmail,
    `C ${e.account}: the browser record belongs to ${e.ownerBeforeCleanup}`
  );
  expect(
    events.includes(`delete ${e.trackedId} by ${e.expectedEmail}`),
    `C ${e.account}: record ${e.trackedId} was not deleted by ${e.expectedEmail}`
  );
}
for (const e of B) {
  expect(e.beforeDrop === e.expectedEmail, `B ${e.account}: before drop ${e.beforeDrop}`);
  expect(e.statusAfterDrop === 401, `B ${e.account}: server session was not dropped (status ${e.statusAfterDrop})`);
  expect(
    e.afterRelogin === e.expectedEmail,
    `B ${e.account}: re-login came back as ${e.afterRelogin}, expected ${e.expectedEmail}`
  );
  expect(
    e.uiLoginsAfter === e.uiLoginsBefore + 1,
    `B ${e.account}: expected exactly one new UI login, got ${e.uiLoginsAfter - e.uiLoginsBefore}`
  );
}
fs.writeFileSync(`${logFile}.mapping.json`, JSON.stringify(Object.fromEntries(A.map((e) => [e.slot, e.account]))));
if (failures.length) {
  console.log(`\nFAILED (${label}):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`OK (${label})`);
