import fs from 'fs';
import path from 'path';
import { threadId } from 'worker_threads';

import { TrackedSeedRecord } from './types';

/**
 * Crash/interrupt ledger: every seeded record is written to disk as soon as it is created and
 * removed again once it is deleted. If a run dies before cleanup (Ctrl-C, CI timeout, crash),
 * whatever is left here is the list of orphan records — `npm run test:cleanup-orphans` removes them.
 *
 * Deliberately outside `output/`, which `pretest` wipes: the orphans of a killed run must survive
 * into the next one. One file per process/thread so parallel workers never race on a shared file,
 * and each file names its owner so a cleanup pass can tell a dead run from a running one.
 */
const LEDGER_DIR = '.test-data-seed-pending';

export interface LedgerOwner {
  pid: number;
  threadId: number;
  startedAt: string;
}

export interface LedgerFile {
  path: string;
  owner: LedgerOwner;
  records: TrackedSeedRecord[];
  /** The process that wrote this file is still running — its records are live, not orphans. */
  ownerAlive: boolean;
}

const OWNER: LedgerOwner = { pid: process.pid, threadId, startedAt: new Date().toISOString() };

function ledgerDir(): string {
  // TEST_DATA_SEED_LEDGER_DIR lets a self-test point the ledger at a throwaway directory
  // instead of mixing fake records into the real orphan list.
  return path.resolve(process.cwd(), process.env.TEST_DATA_SEED_LEDGER_DIR || LEDGER_DIR);
}

function ledgerFile(): string {
  return path.join(ledgerDir(), `${process.pid}-${threadId}.json`);
}

function parseLedger(file: string): { owner: LedgerOwner; records: TrackedSeedRecord[] } {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(parsed)) {
      // Legacy format: a bare array with no owner information.
      return { owner: { pid: 0, threadId: 0, startedAt: '' }, records: parsed as TrackedSeedRecord[] };
    }
    return {
      owner: (parsed.owner as LedgerOwner) ?? { pid: 0, threadId: 0, startedAt: '' },
      records: Array.isArray(parsed.records) ? (parsed.records as TrackedSeedRecord[]) : [],
    };
  } catch {
    return { owner: { pid: 0, threadId: 0, startedAt: '' }, records: [] };
  }
}

function readFileRecords(file: string): TrackedSeedRecord[] {
  return parseLedger(file).records;
}

function writeFileRecords(file: string, records: TrackedSeedRecord[]): void {
  try {
    if (!records.length) {
      if (fs.existsSync(file)) fs.unlinkSync(file);
      // Leave no empty directory behind once the last record is gone.
      try {
        fs.rmdirSync(path.dirname(file));
      } catch {
        // Not empty (another worker still has records) — fine.
      }
      return;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify({ owner: OWNER, records }, null, 2)}\n`, 'utf8');
  } catch {
    // The ledger is a safety net — never fail a test because it could not be written.
  }
}

function sameRecord(a: TrackedSeedRecord, b: TrackedSeedRecord): boolean {
  return a.entityKey === b.entityKey && a.id === b.id;
}

/** A pid with no live process is a dead run; EPERM means it exists but is not ours. */
function isProcessAlive(pid: number): boolean {
  if (!pid || pid === process.pid) {
    return pid === process.pid;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export function addPendingRecord(record: TrackedSeedRecord): void {
  const file = ledgerFile();
  const records = readFileRecords(file);
  if (!records.some((item) => sameRecord(item, record))) {
    records.push(record);
    writeFileRecords(file, records);
  }
}

export function removePendingRecord(record: TrackedSeedRecord): void {
  const file = ledgerFile();
  const records = readFileRecords(file).filter((item) => !sameRecord(item, record));
  writeFileRecords(file, records);
}

/** One entry per ledger file, so a caller can skip the runs that are still in progress. */
export function readPendingLedgerFiles(): LedgerFile[] {
  const dir = ledgerDir();
  if (!fs.existsSync(dir)) {
    return [];
  }

  const out: LedgerFile[] = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    const file = path.join(dir, name);
    const { owner, records } = parseLedger(file);
    if (records.length) {
      out.push({ path: file, owner, records, ownerAlive: isProcessAlive(owner.pid) });
    }
  }
  return out;
}

/** Every record on disk, regardless of which run wrote it. */
export function readAllPendingRecords(): TrackedSeedRecord[] {
  return readPendingLedgerFiles().flatMap((entry) => entry.records);
}

/** Rewrite another run's ledger file — used by the orphan cleanup, which does not own it. */
export function writeLedgerFileRecords(file: string, owner: LedgerOwner, records: TrackedSeedRecord[]): void {
  if (!records.length) {
    removeLedgerFile(file);
    return;
  }
  try {
    fs.writeFileSync(file, `${JSON.stringify({ owner, records }, null, 2)}\n`, 'utf8');
  } catch {
    // ignore
  }
}

function removeLedgerFile(file: string): void {
  try {
    fs.unlinkSync(file);
    fs.rmdirSync(path.dirname(file));
  } catch {
    // Missing file or non-empty directory — nothing to do.
  }
}

export function clearAllPendingRecords(): void {
  try {
    const dir = ledgerDir();
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  } catch {
    // ignore
  }
}

export function getLedgerDirectory(): string {
  return ledgerDir();
}
