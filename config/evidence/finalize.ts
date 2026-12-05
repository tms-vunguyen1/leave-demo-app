import * as fs from 'fs';
import * as path from 'path';

import { convertToMp4, waitForStableFile } from './ffmpeg';
import { renderIndex, renderRunbook } from './render';
import { EVIDENCE_ROOT } from './settings';

import type { EvidenceSettings } from './settings';
import type { EvidenceMeta } from './types';

const STALE_AFTER_MS = 10 * 60 * 1000;

/** A `meta.json` that cannot be read (e.g. a run interrupted mid-write) is skipped with a warning, not fatal. */
export function readAllMeta(
  root: string = EVIDENCE_ROOT,
  warnings: string[] = []
): { dir: string; meta: EvidenceMeta }[] {
  if (!fs.existsSync(root)) return [];
  const found: { dir: string; meta: EvidenceMeta }[] = [];
  for (const slug of fs.readdirSync(root, { withFileTypes: true })) {
    if (!slug.isDirectory()) continue;
    for (const tc of fs.readdirSync(path.join(root, slug.name), { withFileTypes: true })) {
      const dir = path.join(root, slug.name, tc.name);
      const file = path.join(dir, 'meta.json');
      if (tc.isDirectory() && fs.existsSync(file)) {
        try {
          found.push({ dir, meta: JSON.parse(fs.readFileSync(file, 'utf8')) as EvidenceMeta });
        } catch (error) {
          warnings.push(`${file}: skipped, unreadable (${(error as Error).message}) — re-record this TC`);
        }
      }
    }
  }
  return found;
}

/**
 * After the run: webm → mp4, runbook per TC, then index.md over every TC on disk.
 * Heavy work lives here, not in the test process, so it behaves the same with parallel workers.
 */
export async function finalizeEvidence(
  ffmpeg: string,
  settings: EvidenceSettings,
  root: string = EVIDENCE_ROOT
): Promise<{ metas: EvidenceMeta[]; warnings: string[] }> {
  const warnings: string[] = [];
  const entries = readAllMeta(root, warnings);

  for (const { dir, meta } of entries) {
    if (meta.rawVideo && !meta.video) {
      const mp4 = `${meta.tcId}.mp4`;
      // A video that is not on disk and belongs to an old run (`npm test` clears output/videos)
      // will never appear — do not stall 20 s on it every time.
      const fresh = Date.now() - fs.statSync(path.join(dir, 'meta.json')).mtimeMs < STALE_AFTER_MS;
      if ((fs.existsSync(meta.rawVideo) || fresh) && (await waitForStableFile(meta.rawVideo))) {
        try {
          convertToMp4(ffmpeg, meta.rawVideo, path.join(dir, mp4));
          meta.video = mp4;
          fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
        } catch (error) {
          warnings.push(`${meta.tcId}: ${(error as Error).message}`);
        }
      } else {
        warnings.push(`${meta.tcId}: video not found or never finished writing (${meta.rawVideo})`);
      }
    }
    fs.writeFileSync(path.join(dir, `${meta.tcId}-runbook.md`), renderRunbook(meta, settings.language));
  }

  const metas = entries.map((entry) => entry.meta);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'index.md'), renderIndex(metas, settings.language));
  return { metas, warnings };
}
