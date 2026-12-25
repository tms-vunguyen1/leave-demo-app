import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { detectSlot, detectWorkerCount } from '../helpers/auth/slot';

describe('detectSlot', () => {
  it('is slot 0 for a single run', () => {
    assert.deepEqual(detectSlot(['node', 'codeceptjs', 'run', '--steps'], null), { kind: 'single', slot: 0 });
  });
  it('run-workers: workerIndex counts from 1, slot from 0', () => {
    assert.deepEqual(detectSlot([], { workerIndex: 1 }), { kind: 'workers', slot: 0 });
    assert.deepEqual(detectSlot([], { workerIndex: 3 }), { kind: 'workers', slot: 2 });
  });
  it('run-multiple child: runId counts from 1, slot from 0', () => {
    assert.deepEqual(detectSlot(['node', 'codecept', 'run', '--child', '1.responsive:chromium'], null), {
      kind: 'multiple-child',
      slot: 0,
    });
    assert.deepEqual(detectSlot(['run', '--child=3.responsive:chromium', '--override', '{}'], undefined).slot, 2);
  });
  it('rejects values it does not understand instead of guessing', () => {
    assert.throws(() => detectSlot([], { workerIndex: 0 }), /workerIndex/);
    assert.throws(() => detectSlot([], { workerIndex: '2' }), /workerIndex/);
    assert.throws(() => detectSlot(['run', '--child', 'abc'], null), /--child/);
    assert.throws(() => detectSlot(['run', '--child', '0.x:y'], null), /--child/);
  });
  it('a worker thread wins over argv (workers share the parent argv)', () => {
    assert.equal(detectSlot(['run-workers', '4', '--child', '2.x:y'], { workerIndex: 4 }).slot, 3);
  });
});

describe('detectWorkerCount', () => {
  const fakeRuns = (selected: string[]) =>
    selected.includes('all') ? [1, 2, 3, 4] : selected.flatMap(() => [1, 2, 3]);
  it('run-workers: the requested number', () => {
    assert.equal(detectWorkerCount(['node', 'codeceptjs', 'run-workers', '4', '--suites']), 4);
    assert.equal(detectWorkerCount(['node', 'codeceptjs', 'run-workers', '--suites', '--grep', '@x', '2']), 2);
  });
  it('run-workers without a usable count is an error', () => {
    assert.throws(() => detectWorkerCount(['x', 'run-workers']), /worker count/);
    assert.throws(() => detectWorkerCount(['x', 'run-workers', '0']), /worker count/);
    assert.throws(() => detectWorkerCount(['x', 'run-workers', 'abc']), /worker count/);
  });
  it('run-workers combined with profiles (nested parallel) is an error, never an undercount', () => {
    assert.throws(() => detectWorkerCount(['x', 'run-workers', '2', 'responsive']), /Nested parallel runs/);
  });
  it('run-multiple: the number of runs CodeceptJS expands the profiles into', () => {
    assert.equal(detectWorkerCount(['x', 'run-multiple', 'responsive'], {}, fakeRuns), 3);
    assert.equal(detectWorkerCount(['x', 'run-multiple', '--all'], {}, fakeRuns), 4);
  });
  it('does not mistake option values for profile names', () => {
    let seen: string[] = [];
    detectWorkerCount(['x', 'run-multiple', '--grep', '@smoke', 'smoke', '-o', '{}'], {}, (s) => ((seen = s), []));
    assert.deepEqual(seen, ['smoke']);
  });
  it('is undefined for a single run', () => {
    assert.equal(detectWorkerCount(['node', 'codeceptjs', 'run']), undefined);
  });
});
