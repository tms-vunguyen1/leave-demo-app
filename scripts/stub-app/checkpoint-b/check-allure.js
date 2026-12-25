// What the Allure results of a pass say about accounts. Usage: node check-allure.js <results-dir> <expected> [...]
// expected = TC-ID=ACCOUNT_VAR (one per TC, "TC-ID=*" = any, must differ per result) or "none"
const fs = require('fs');
const path = require('path');

const [dir, ...expectations] = process.argv.slice(2);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('-result.json'));
const failures = [];
const expect = (ok, msg) => {
  if (!ok) failures.push(msg);
};

const byTc = {};
for (const f of files) {
  const text = fs.readFileSync(path.join(dir, f), 'utf8');
  const r = JSON.parse(text);
  const tc = (r.labels.find((l) => l.name === 'tag' && /^TC-/.test(l.value)) || {}).value;
  const accounts = (r.parameters || []).filter((p) => /^account \(/.test(p.name));
  (byTc[tc] = byTc[tc] || []).push(accounts.map((p) => `${p.name}=${p.value}`));
  // names only: no login or password value may reach a report
  expect(!/pw[123]|@stub\.test/.test(text), `${f}: a login or password value is in the Allure result`);
}
console.log(
  `allure results: ${files.length}; per test case: ${Object.entries(byTc)
    .map(([tc, v]) => `${tc} -> ${[...new Set(v.map((x) => x.join(',')))].join(' | ')}`)
    .join('; ')}`
);
for (const e of expectations) {
  const [tc, want] = e.split('=');
  const got = byTc[tc] || [];
  expect(got.length > 0, `${tc}: no Allure result`);
  if (want === '*') {
    expect(
      got.every((x) => x.length === 1) && new Set(got.map((x) => x[0])).size === got.length,
      `${tc}: each result must name its own, different account (${JSON.stringify(got)})`
    );
  } else {
    expect(
      got.every((x) => x.length === 1 && x[0] === `account (qc)=${want}`),
      `${tc}: expected account (qc)=${want} on every result, got ${JSON.stringify(got)}`
    );
  }
}
if (failures.length) {
  console.log(`\nFAILED (allure):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('OK (allure)');
