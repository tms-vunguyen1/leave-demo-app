/**
 * Helpers shared by the scripts that read allure-results/*-result.json
 * (generate-fail-report.js, run-report.js): one place that decides what a TC id looks like
 * and which test file a result came from, so the two reports never disagree about a TC.
 */

const fs = require('fs');

const TC_ID_RE = /TC-[A-Z0-9][A-Z0-9-]*/i;

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function labelValues(labels, name) {
  if (!Array.isArray(labels)) return [];
  return labels.filter((l) => l && l.name === name).map((l) => l.value);
}

/** The TC id as written (case kept) — from the test title, else from a `@TC-…` tag. Callers that key on it upper-case it. */
function extractTcId(name, labels) {
  const fromName = String(name || '').match(TC_ID_RE);
  if (fromName) return fromName[0];
  for (const tag of labelValues(labels, 'tag')) {
    const m = String(tag)
      .replace(/^@/, '')
      .match(new RegExp(`^${TC_ID_RE.source}`, 'i'));
    if (m) return m[0];
  }
  return null;
}

function guessTestFile(fullName) {
  const m = String(fullName || '').match(/([\w./-]+_test\.ts)/);
  return m ? m[1] : null;
}

module.exports = { TC_ID_RE, readJsonSafe, labelValues, extractTcId, guessTestFile };
