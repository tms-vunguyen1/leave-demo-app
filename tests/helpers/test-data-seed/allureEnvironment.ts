import fs from 'fs';
import path from 'path';

import { TrackedSeedRecord } from './types';

/**
 * Bootstrap runs outside the CodeceptJS container, so its API calls cannot become Allure steps.
 * Publishing the shared fixture ids to Allure's Environment widget is the next best thing: when
 * a report shows failures, it says which seeded records the run was acting on.
 *
 * Only `npm test` wipes `allure-results` first (`pretest` is a hook of the `test` script alone —
 * `test:parallel`, `test:responsive`, `test:smoke`, `test:tag`, … leave it in place). So the file
 * can carry `testDataSeed.*` lines from an earlier run: rewrite our own keys instead of appending,
 * or the widget would list ids that no longer exist alongside this run's.
 *
 * Call it with an empty list for a run that seeds nothing (seeding off, or no `bootstrapEntities`)
 * — that removes a previous run's ids rather than leaving the report to claim them as this run's.
 */
const RESULTS_DIR = 'allure-results';
const FILE_NAME = 'environment.properties';

function environmentFilePath(): string {
  return path.resolve(process.cwd(), process.env.ALLURE_RESULTS_DIR || RESULTS_DIR, FILE_NAME);
}

export function publishSeededFixturesToAllure(records: TrackedSeedRecord[]): void {
  try {
    const file = environmentFilePath();
    const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const idsByEntity = new Map<string, string[]>();
    for (const record of records) {
      idsByEntity.set(record.entityKey, [...(idsByEntity.get(record.entityKey) ?? []), record.id]);
    }
    const lines = [...idsByEntity].map(([entityKey, ids]) => `testDataSeed.${entityKey}=${ids.join(',')}`);

    // Everything the run (or the project) put there is kept; only our own keys are replaced.
    const present = existing.split('\n').filter((line) => line.trim());
    const kept = present.filter((line) => !line.trimStart().startsWith('testDataSeed.'));

    // Nothing to publish and no stale ids to drop — leave the file, or its absence, alone.
    if (!lines.length && kept.length === present.length) {
      return;
    }

    const next = [...kept, ...lines];
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, next.length ? `${next.join('\n')}\n` : '', 'utf8');
  } catch {
    // Reporting metadata must never break a run.
  }
}
