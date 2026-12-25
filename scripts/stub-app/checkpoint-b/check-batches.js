// The two batches of one suite. Usage: node check-batches.js <parallel.log> <serial.log> <serial-events.json>
const fs = require('fs');

const read = (file) =>
  fs
    .readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
const parallel = read(process.argv[2]);
const serial = read(process.argv[3]);
const events = JSON.parse(fs.readFileSync(process.argv[4], 'utf8'));
const failures = [];
const expect = (ok, msg) => {
  if (!ok) failures.push(msg);
};
const kinds = (entries) =>
  entries
    .map((e) => e.scenario)
    .sort()
    .join('');

console.log(
  `batch 1 (parallel, 3 workers): ${kinds(parallel)} on slots/accounts ${parallel
    .map((e) => `${e.slot}:${e.account}`)
    .sort()
    .join(' ')}`
);
console.log(
  `batch 2 (serial, one process):  ${kinds(serial)} on slots/accounts ${[...new Set(serial.map((e) => `${e.slot}:${e.account}`))].sort().join(' ')} (B uses ${[...new Set(serial.filter((e) => e.scenario === 'B').map((e) => e.account))]}, C uses ${[...new Set(serial.filter((e) => e.scenario === 'C').map((e) => e.account))]})`
);

expect(kinds(parallel) === 'AAA', `batch 1 must run only the three TC-CB-001 scenarios, got ${kinds(parallel)}`);
expect(new Set(parallel.map((e) => e.account)).size === 3, 'batch 1 must use three different accounts');
expect(kinds(serial) === 'BBBCCC', `batch 2 must run only TC-CB-002 and TC-CB-003 (3 each), got ${kinds(serial)}`);
expect(
  serial.every((e) => e.slot === 0),
  'batch 2 must be a single worker (slot 0)'
);
for (const e of serial.filter((x) => x.scenario === 'B')) {
  expect(
    e.account === 'QC_1_EMAIL',
    `B is listed in serialTestCases only: it keeps the slot account QC_1_EMAIL, got ${e.account}`
  );
}
for (const e of serial.filter((x) => x.scenario === 'C')) {
  expect(
    e.account === 'QC_3_EMAIL' && e.ownerBeforeCleanup === 'qc3@stub.test',
    `C is pinned to QC_3_EMAIL: got ${e.account} / browser session of ${e.ownerBeforeCleanup}`
  );
  expect(
    events.includes(`delete ${e.trackedId} by qc3@stub.test`),
    `C: record ${e.trackedId} must be deleted by the pinned account`
  );
}
if (failures.length) {
  console.log(`\nFAILED (batches):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(
  'OK (batches): every test ran in exactly one batch, the serial ones with one worker, C with its pinned account'
);
