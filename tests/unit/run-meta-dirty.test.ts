/**
 * `dirty` in run-meta says "the test code had uncommitted changes". The files that `run-report` itself writes
 * (test-history/) are a record of earlier runs, not test code: they must not make the next run look dirty,
 * while a real edit still must.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import { buildRunMeta } from '../../config/runMeta';

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, stdio: 'ignore' });
}

function repo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-meta-dirty-'));
  git(dir, 'init', '-q');
  fs.writeFileSync(path.join(dir, 'a.ts'), 'x\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'init');
  return dir;
}

describe('runMeta dirty flag', () => {
  it('is false for a clean tree', () => {
    assert.equal(buildRunMeta({ root: repo(), argv: [] }).commits.test.dirty, false);
  });

  it('ignores test-history/ (written by run-report), untracked or modified', () => {
    const dir = repo();
    fs.mkdirSync(path.join(dir, 'test-history', 'history'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'test-history', 'history', 'p1.json'), '{}');
    assert.equal(buildRunMeta({ root: dir, argv: [] }).commits.test.dirty, false);
  });

  it('is true when test code has an uncommitted edit, even next to test-history/', () => {
    const dir = repo();
    fs.mkdirSync(path.join(dir, 'test-history'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'test-history', 'p.json'), '{}');
    fs.writeFileSync(path.join(dir, 'a.ts'), 'changed\n');
    assert.equal(buildRunMeta({ root: dir, argv: [] }).commits.test.dirty, true);
  });
});
