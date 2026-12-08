import * as path from 'path';

import { EVIDENCE_ROOT } from './settings';

const TC_ID = /^(TC-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*-\d{3})\b/;

/** Filesystem-safe ASCII: diacritics folded (`Đăng nhập` → `Dang-nhap`), everything else becomes `-`. */
export function safeName(text: string, maxLength: number): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength);
}

/** `TC-HAIJ-123-001: Login …` → `TC-HAIJ-123-001`; a title without an ID gets a filesystem-safe slug. */
export function extractTcId(title: string): string {
  const match = TC_ID.exec(title.trim());
  return match ? match[1] : safeName(title, 60) || 'test';
}

/** `tests/e2e/features/<slug>/<x>_test.ts` → `<slug>`. */
export function featureSlug(testFile: string): string {
  const parts = testFile.split(path.sep).join('/').split('/');
  const i = parts.lastIndexOf('features');
  return i >= 0 && parts.length > i + 2 ? parts[i + 1] : 'general';
}

export function tcDir(slug: string, tcId: string, root: string = EVIDENCE_ROOT): string {
  return path.join(root, slug, tcId);
}
