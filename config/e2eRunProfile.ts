import { DEFAULT_EXCLUDE_TAGS, loadProjectConfig } from './loadProjectConfig';

import type { ProjectConfig } from './loadProjectConfig';

function normalizeTag(tag: string): string {
  const bare = tag.replace(/^@/, '');
  return `@${bare}`;
}

/** DEFAULT_EXCLUDE_TAGS with the @ prefix — exactly what getExcludeTagsByDefault() falls back to. */
export const DEFAULT_EXCLUDE_TAGS_NORMALIZED: readonly string[] = DEFAULT_EXCLUDE_TAGS.map(normalizeTag);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Tag match with a right-hand boundary: `@skip` must not also match `@skipped` /
 * `@skip-later`, and `@manual` must not match `@manual-review`. Tags in a mocha
 * full title are separated by whitespace, so `[\w-]` is the only continuation to block.
 */
function tagPattern(tag: string): string {
  return `${escapeRegExp(tag)}(?![\\w-])`;
}

/** Escape hatch shared by every run profile: run the opt-out tags on purpose. */
function includeExcludedTags(): boolean {
  return process.env.CODECEPT_INCLUDE_EXCLUDED_TAGS === '1';
}

/**
 * An explicit list wins, including an explicit empty list (`excludeTagsByDefault: []`
 * means "exclude nothing"). Only an absent / blank key falls back to the built-in list,
 * so QC config is never silently ignored.
 */
export function getExcludeTagsByDefault(config: ProjectConfig = loadProjectConfig()): string[] {
  const fromConfig = config.e2e?.excludeTagsByDefault;
  if (fromConfig && !Array.isArray(fromConfig)) {
    throw new Error('project.config.yaml → e2e.excludeTagsByDefault must be a list of tag names');
  }
  if (fromConfig) {
    return fromConfig.map(normalizeTag);
  }
  return [...DEFAULT_EXCLUDE_TAGS_NORMALIZED];
}

/** Negative lookahead: scenarios that do not carry any excluded tag (default npm test / CI). */
export function buildDefaultScenarioGrep(config: ProjectConfig = loadProjectConfig()): RegExp {
  const tags = getExcludeTagsByDefault(config);
  if (tags.length === 0) {
    return /.*/;
  }
  const alternation = tags.map(tagPattern).join('|');
  return new RegExp(`^(?!.*(?:${alternation}))`);
}

/**
 * Include one tag while still respecting opt-out exclusions (smoke, api, responsive
 * profiles and `npm run test:tag`). When the requested tag *is* an opt-out tag, its
 * own exclusion is dropped — otherwise the pattern could never match anything.
 */
export function buildIncludeTagGrep(includeTag: string, config: ProjectConfig = loadProjectConfig()): RegExp {
  const wanted = normalizeTag(includeTag);
  const include = `(?=.*${tagPattern(wanted)})`;

  if (includeExcludedTags()) {
    return new RegExp(`^${include}`);
  }

  const negatives = getExcludeTagsByDefault(config)
    .filter((tag) => tag !== wanted)
    .map((tag) => `(?!.*${tagPattern(tag)})`)
    .join('');

  return new RegExp(`^${include}${negatives}`);
}

export function shouldRetainArtifactsOnFailureOnly(config: ProjectConfig = loadProjectConfig()): boolean {
  return config.e2e?.retainArtifactsOnFailureOnly ?? true;
}

export function resolveDefaultScenarioGrep(config: ProjectConfig = loadProjectConfig()): RegExp | undefined {
  if (includeExcludedTags()) {
    return undefined;
  }
  return buildDefaultScenarioGrep(config);
}
