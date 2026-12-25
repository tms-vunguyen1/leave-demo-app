// Two jobs of the CI matrix (test:smoke = run-multiple smoke, test:ci = plain run) ran at the same time against one stub. Usage: node check-matrix.js <jobA.log> <jobB.log>
const fs = require('fs');

const read = (file) =>
  fs
    .readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
const jobs = { smoke: read(process.argv[2]), ci: read(process.argv[3]) };
const expected = {
  smoke: { slice: ['QC_1_EMAIL', 'QC_2_EMAIL'], runId: 'run1-1-smoke', scenarios: 1 },
  ci: { slice: ['QC_3_EMAIL'], runId: 'run1-1-ci', scenarios: 6 },
};
const failures = [];
const expect = (ok, msg) => {
  if (!ok) failures.push(msg);
};

const used = {};
for (const [name, entries] of Object.entries(jobs)) {
  used[name] = [...new Set(entries.map((e) => e.account))].sort();
  console.log(`job ${name}: ${entries.length} scenario(s), accounts ${used[name].join(', ')}`);
  expect(
    entries.length === expected[name].scenarios,
    `${name}: expected ${expected[name].scenarios} scenarios, got ${entries.length}`
  );
  expect(
    entries.every((e) => expected[name].slice.includes(e.account)),
    `${name}: used an account outside its slice ${expected[name].slice.join('/')}: ${used[name].join(', ')}`
  );
  for (const e of entries.filter((x) => x.scenario === 'A')) {
    expect(
      e.taggedName.startsWith(`E2E ${expected[name].runId}-w`),
      `${name}: testTag "${e.taggedName}" does not carry the job's TEST_RUN_ID ${expected[name].runId}`
    );
    expect(
      e.browserEmail === e.expectedEmail && e.productOwner === e.expectedEmail && e.seedAccount === e.account,
      `${name}: ${e.account} browser/seed/owner disagree`
    );
  }
  for (const e of entries.filter((x) => x.scenario === 'B'))
    expect(e.afterRelogin === e.expectedEmail, `${name}: re-login as ${e.afterRelogin}`);
}
const overlap = used.smoke.filter((a) => used.ci.includes(a));
expect(overlap.length === 0, `the two concurrent jobs used the same account: ${overlap.join(', ')}`);
console.log(`accounts used by both jobs: ${overlap.length ? overlap.join(', ') : 'none'}`);
if (failures.length) {
  console.log(`\nFAILED (ci-matrix):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('OK (ci-matrix)');
