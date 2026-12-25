/**
 * `npm run test:batches` runs two CodeceptJS processes over the same allure-results/ (parallel, then serial):
 * the serial one must continue the run-meta.json of the parallel one, or run-report treats batch 1 as stale.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.resolve(__dirname, '..', '..');

function recordIn(dir: string, batch: string, exitCode: number): void {
  const code = `require('${path.join(ROOT, 'config', 'runMeta.ts')}').recordRunMeta({ root: ${JSON.stringify(dir)} }); process.exitCode = ${exitCode};`;
  const res = spawnSync(process.execPath, ['--require', 'ts-node/register/transpile-only', '-e', code], {
    cwd: ROOT,
    env: { ...process.env, E2E_BATCH: batch, ALLURE_RESULTS_DIR: '' },
    encoding: 'utf8',
  });
  assert.equal(res.status, exitCode, res.stderr);
}

describe('run-meta over test:batches', () => {
  it('the serial batch keeps the start time of the parallel batch and the worse exit code', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runmeta-'));
    recordIn(dir, 'parallel', 1);
    const first = JSON.parse(fs.readFileSync(path.join(dir, 'allure-results', 'run-meta.json'), 'utf8'));
    recordIn(dir, 'serial', 0);
    const merged = JSON.parse(fs.readFileSync(path.join(dir, 'allure-results', 'run-meta.json'), 'utf8'));
    assert.equal(merged.startedAt, first.startedAt);
    assert.equal(merged.batch, 'parallel+serial');
    assert.equal(merged.exitCode, 1);
  });

  it('a serial batch with no parallel run-meta starts its own run', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runmeta-'));
    recordIn(dir, 'serial', 0);
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'allure-results', 'run-meta.json'), 'utf8'));
    assert.equal(meta.batch, 'serial');
  });
});
