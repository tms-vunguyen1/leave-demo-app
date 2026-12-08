import { loadProjectConfig } from '../loadProjectConfig';

import type { ProjectConfig } from '../loadProjectConfig';

/** Opt-in switch: set by `npm run evidence`. Ordinary runs and CI never record evidence. */
export const EVIDENCE_ENV = 'EVIDENCE';
export const EVIDENCE_ROOT = 'output/evidence';
export const EVIDENCE_LANGUAGES = ['vi', 'en'] as const;
export type EvidenceLanguage = (typeof EVIDENCE_LANGUAGES)[number];

export interface EvidenceSettings {
  language: EvidenceLanguage;
  maskSelectors: string[];
  maxScreenshots: number;
}

export function isEvidenceEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[EVIDENCE_ENV] === '1';
}

/** Throws on a malformed `evidence:` block so `npm run validate:config` catches it before a run. */
export function resolveEvidenceSettings(config: ProjectConfig = loadProjectConfig()): EvidenceSettings {
  const raw = config.evidence ?? {};
  const language = raw.language ?? 'vi';
  if (!EVIDENCE_LANGUAGES.includes(language)) {
    throw new Error(`project.config.yaml → evidence.language must be one of: ${EVIDENCE_LANGUAGES.join(', ')}`);
  }
  const maskSelectors = raw.maskSelectors ?? [];
  if (!Array.isArray(maskSelectors) || maskSelectors.some((s) => typeof s !== 'string' || !s.trim())) {
    throw new Error('project.config.yaml → evidence.maskSelectors must be a list of non-empty CSS selectors');
  }
  const maxScreenshots = raw.maxScreenshots ?? 30;
  if (!Number.isInteger(maxScreenshots) || maxScreenshots < 1) {
    throw new Error('project.config.yaml → evidence.maxScreenshots must be a positive integer');
  }
  return { language, maskSelectors, maxScreenshots };
}

/**
 * Password inputs are always covered, on top of the project's own selectors. One rule per selector:
 * a browser drops a whole rule when any selector in its list is invalid, which would silently
 * uncover the password inputs because of a typo in `maskSelectors`.
 */
export function buildMaskCss(selectors: string[]): string {
  const all = ['input[type="password"]', ...selectors];
  return all.map((selector) => `${selector}{filter:blur(8px) !important;}`).join('');
}
