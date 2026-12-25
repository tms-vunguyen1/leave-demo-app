export function normalizeTag(tag: string): string {
  const bare = tag.replace(/^@/, '');
  return `@${bare}`;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Tag match with a right-hand boundary: `@skip` must not also match `@skipped` /
 * `@skip-later`, and `@manual` must not match `@manual-review`. Tags in a mocha
 * full title are separated by whitespace, so `[\w-]` is the only continuation to block.
 */
export function tagPattern(tag: string): string {
  return `${escapeRegExp(tag)}(?![\\w-])`;
}
