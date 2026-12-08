import fs from 'fs';
import path from 'path';

import { TrackedSeedRecord } from './types';

/**
 * Ids of the run-scope records created from `testDataSeed.bootstrapEntities`.
 *
 * `bootstrap` runs in the parent process while tests run in workers, so the ids cannot be shared
 * in memory. They are written here instead, which lets a test ask for the shared fixture it is
 * supposed to act on (`I.grabBootstrapSeededId('product')`) and lets `teardown` delete exactly
 * what was created, even if module state was lost.
 */
const MANIFEST_RELATIVE_PATH = path.join('output', 'test-data-seed', 'bootstrap-seeded.json');

export function getBootstrapManifestPath(): string {
  return path.resolve(process.cwd(), MANIFEST_RELATIVE_PATH);
}

export function writeBootstrapManifest(records: TrackedSeedRecord[]): void {
  const file = getBootstrapManifestPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(records, null, 2)}\n`, 'utf8');
}

export function readBootstrapManifest(): TrackedSeedRecord[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(getBootstrapManifestPath(), 'utf8'));
    return Array.isArray(parsed) ? (parsed as TrackedSeedRecord[]) : [];
  } catch {
    return [];
  }
}

export function clearBootstrapManifest(): void {
  try {
    const file = getBootstrapManifestPath();
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  } catch {
    // ignore
  }
}

/** All ids seeded at bootstrap for one entity, in creation order. */
export function getBootstrapSeededIds(entityKey: string): string[] {
  return readBootstrapManifest()
    .filter((record) => record.entityKey === entityKey)
    .map((record) => record.id);
}
