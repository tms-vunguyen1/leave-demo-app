import { randomUUID } from 'crypto';

import { buildTestTag } from './testTag';

export function getByJsonPath(source: unknown, path: string): unknown {
  if (!path) {
    return source;
  }

  const segments = path.split('.').filter(Boolean);
  let current: unknown = source;

  for (const segment of segments) {
    if (current === null || current === undefined) {
      return undefined;
    }
    if (typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }

  return current;
}

/**
 * Placeholder values shared by every string of one payload, so correlated fields
 * (e.g. `name: 'P {{timestamp}}'` + `sku: 'p-{{timestamp}}'`) always match.
 */
export interface InterpolationContext {
  timestamp: string;
  uuid: string;
  random: string;
  /** `<runId>-w<slot>-<TC-ID>`; see testTag.ts. */
  testTag: string;
}

export function createInterpolationContext(): InterpolationContext {
  return {
    timestamp: String(Date.now()),
    uuid: randomUUID(),
    random: String(Math.floor(Math.random() * 1_000_000)),
    testTag: buildTestTag(),
  };
}

export function interpolateValue(
  value: unknown,
  context: InterpolationContext = createInterpolationContext()
): unknown {
  if (typeof value === 'string') {
    return value
      .replace(/\{\{timestamp\}\}/g, context.timestamp)
      .replace(/\{\{uuid\}\}/g, context.uuid)
      .replace(/\{\{random\}\}/g, context.random)
      .replace(/\{\{testTag\}\}/g, context.testTag);
  }

  if (Array.isArray(value)) {
    return value.map((item) => interpolateValue(item, context));
  }

  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      out[key] = interpolateValue(nested, context);
    }
    return out;
  }

  return value;
}

export function buildPathWithId(template: string, id: string): string {
  return template.replace(/\{id\}/g, encodeURIComponent(id));
}

/**
 * Parse a login response's Set-Cookie into a `Cookie` request header.
 * Uses `Headers.getSetCookie()` when available — joining on "," is unsafe because
 * cookie attributes contain commas (`Expires=Wed, 21 Oct 2025 ...`).
 */
export function buildCookieHeader(headers: Headers): string {
  const withGetSetCookie = headers as Headers & { getSetCookie?: () => string[] };
  const cookies =
    typeof withGetSetCookie.getSetCookie === 'function'
      ? withGetSetCookie.getSetCookie()
      : splitLegacySetCookie(headers.get('set-cookie'));

  return cookies
    .map((cookie) => cookie.trim().split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

/** Fallback for runtimes without getSetCookie(): split only on commas that start a new cookie pair. */
function splitLegacySetCookie(raw: string | null): string[] {
  if (!raw) {
    return [];
  }
  return raw.split(/,\s*(?=[^;,=\s]+=)/);
}
