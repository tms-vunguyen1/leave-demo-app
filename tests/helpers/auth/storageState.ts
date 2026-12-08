import fs from 'fs';

import { BrowserContext, Cookie } from 'playwright';

import { getAuthCookieName } from './browserContext';
import { getSessionCacheTtlMs, writeStateFile } from './sessionCache';
import { StorageState } from './types';

/**
 * Reserved localStorage key recording which seeded session an origin already received.
 * Init scripts run on EVERY navigation and cannot be unregistered, so without this marker a
 * `page.goto()` in the middle of a test would restore the values captured at login time and
 * undo whatever the app wrote (a toggled setting, a cleared token in a logout test).
 */
const SEED_MARKER_KEY = '__codeceptAuthSeed';

/** Payload of the init script that seeds localStorage for one origin. */
interface LocalStoragePayload {
  origin: string;
  /**
   * Monotonic id of this apply/clear. The script seeds only when the origin's marker is BEHIND
   * this id, so several payloads registered on one context each run once, in order, and none of
   * them re-runs on later navigations.
   */
  generation: number;
  markerKey: string;
  items: Array<{ name: string; value: string }>;
  removeKeys: string[];
}

let seedGeneration = 0;

function nextGeneration(): number {
  seedGeneration += 1;
  return seedGeneration;
}

/**
 * localStorage keys seeded into a context, per origin. Init scripts cannot be removed once
 * registered, so a role switch inside one context must explicitly drop the previous role's keys.
 */
const seededLocalStorageByContext = new WeakMap<BrowserContext, Map<string, string[]>>();

/** Session cookies use expires = -1 and cannot be checked for staleness. */
function isLiveCookie(cookie: Cookie, nowInSeconds: number): boolean {
  return typeof cookie.expires !== 'number' || cookie.expires <= 0 || cookie.expires > nowInSeconds;
}

/**
 * Cheap staleness check before trusting a cached state: a storageState whose auth cookie
 * already expired would otherwise be "restored" and fail mid-scenario.
 */
export function isStorageStateUsable(state: StorageState): boolean {
  const ttlMs = getSessionCacheTtlMs();
  if (ttlMs > 0) {
    // A session cookie (expires = -1) never looks expired, so age is the only staleness signal
    // left: without it a run would restore a session the server dropped hours ago. A file with
    // no savedAt predates this check (or was hand-written) — one extra login is the safe answer.
    if (typeof state.savedAt !== 'number') return false;
    if (Date.now() - state.savedAt > ttlMs) return false;
  }

  const cookies = state.cookies ?? [];
  const origins = state.origins ?? [];
  if (cookies.length === 0 && origins.length === 0) return false;

  const nowInSeconds = Date.now() / 1000;
  const authCookies = cookies.filter((cookie) => cookie.name === getAuthCookieName());
  if (authCookies.length > 0) return authCookies.some((cookie) => isLiveCookie(cookie, nowInSeconds));

  // No cookie under the configured name: accept any live cookie, or a localStorage-only state
  // (nothing here can be checked — `AuthStrategy.isAuthenticated()` decides).
  if (cookies.length > 0) return cookies.some((cookie) => isLiveCookie(cookie, nowInSeconds));
  return true;
}

function seedLocalStorage(payload: LocalStoragePayload): void {
  try {
    if (window.location.origin !== payload.origin) return;
    // Seed once per generation. Re-running on every navigation would overwrite what the app
    // wrote during the test; comparing with `>=` keeps several payloads from ping-ponging.
    const applied = Number(window.localStorage.getItem(payload.markerKey) || 0);
    if (applied >= payload.generation) return;
    window.localStorage.setItem(payload.markerKey, String(payload.generation));

    for (const key of payload.removeKeys || []) {
      window.localStorage.removeItem(key);
    }
    for (const item of payload.items || []) {
      window.localStorage.setItem(item.name, item.value);
    }
  } catch {
    // Storage unavailable (opaque origin / blocked) — ignore, assertions will surface the real problem.
  }
}

/**
 * Init-script payloads for this state: one per origin, dropping keys seeded by a previously
 * applied role that the new state no longer carries, then seeding the new values. Removals and
 * additions for the same origin share a payload so they cannot be split across generations.
 */
function buildLocalStoragePayloads(
  context: BrowserContext,
  state: StorageState
): { payloads: LocalStoragePayload[]; seeded: Map<string, string[]> } {
  const generation = nextGeneration();
  const seeded = new Map<string, string[]>();
  const byOrigin = new Map<string, LocalStoragePayload>();

  for (const origin of state.origins ?? []) {
    const items = (origin.localStorage ?? []).filter((item) => item.name !== SEED_MARKER_KEY);
    if (items.length === 0) continue;
    seeded.set(
      origin.origin,
      items.map((item) => item.name)
    );
    byOrigin.set(origin.origin, {
      origin: origin.origin,
      generation,
      markerKey: SEED_MARKER_KEY,
      items,
      removeKeys: [],
    });
  }

  for (const [origin, previousKeys] of seededLocalStorageByContext.get(context) ?? []) {
    const keptKeys = seeded.get(origin) ?? [];
    const removeKeys = previousKeys.filter((key) => !keptKeys.includes(key));
    if (removeKeys.length === 0) continue;

    const payload = byOrigin.get(origin);
    if (payload) payload.removeKeys = removeKeys;
    else byOrigin.set(origin, { origin, generation, markerKey: SEED_MARKER_KEY, items: [], removeKeys });
  }

  return { payloads: [...byOrigin.values()], seeded };
}

/**
 * Wipe localStorage and sessionStorage of every open page, once, right now — this also drops keys
 * the app itself wrote for the previous role, which a storageState snapshot would otherwise carry
 * into the next role's cache. The seed marker is kept, or every init script already registered on
 * this context would replay on the next navigation.
 */
async function clearOpenPageStorage(context: BrowserContext): Promise<void> {
  for (const page of context.pages()) {
    try {
      await page.evaluate((markerKey: string) => {
        const marker = window.localStorage.getItem(markerKey);
        window.localStorage.clear();
        if (marker !== null) window.localStorage.setItem(markerKey, marker);
        window.sessionStorage.clear();
      }, SEED_MARKER_KEY);
    } catch {
      // about:blank, a closing page or blocked storage — nothing of the previous role to drop.
    }
  }
}

/**
 * Apply a saved session to the context the Playwright helper created for this test — no browser
 * restart, so `emulate` / windowSize, basicAuth, trace and video settings stay intact.
 * Cookies are replaced (not merged) so switching role inside one worker cannot mix sessions.
 * localStorage is seeded once on the next navigation via an init script.
 */
export async function applyStorageState(context: BrowserContext, state: StorageState): Promise<void> {
  await context.clearCookies();
  await clearOpenPageStorage(context);

  const cookies = state.cookies ?? [];
  if (cookies.length > 0) await context.addCookies(cookies);

  const { payloads, seeded } = buildLocalStoragePayloads(context, state);
  for (const payload of payloads) {
    await context.addInitScript(seedLocalStorage, payload);
  }
  seededLocalStorageByContext.set(context, seeded);
}

/**
 * Drop cookies and the previous role's storage before a fresh login.
 * Open pages are wiped immediately so a storageState snapshot cannot keep the previous role.
 * Seeded keys are removed again on the next navigation: init scripts cannot be unregistered.
 * Never register localStorage.clear() — that would wipe storage on every later goto.
 */
export async function clearSeededSession(context: BrowserContext): Promise<void> {
  await context.clearCookies();
  await clearOpenPageStorage(context);

  const seeded = seededLocalStorageByContext.get(context);
  if (!seeded) return;

  const generation = nextGeneration();
  for (const [origin, keys] of seeded) {
    if (keys.length === 0) continue;
    await context.addInitScript(seedLocalStorage, {
      origin,
      generation,
      markerKey: SEED_MARKER_KEY,
      items: [],
      removeKeys: keys,
    });
  }
  seededLocalStorageByContext.delete(context);
}

/**
 * Remember localStorage currently in this context as the active role's seeded keys.
 * Registered after the previous role's removal script, so a later goto restores this role
 * instead of leaving those keys deleted. The next role switch can then drop them.
 */
export async function trackSeededLocalStorage(context: BrowserContext): Promise<void> {
  const state = await context.storageState();
  const { payloads, seeded } = buildLocalStoragePayloads(context, state);
  for (const payload of payloads) {
    await context.addInitScript(seedLocalStorage, payload);
  }
  seededLocalStorageByContext.set(context, seeded);
}

/**
 * Save the context's current session (cookies + localStorage) as a role's cached state.
 * `savedAt` is what lets `isStorageStateUsable()` reject a session cookie that is too old to
 * still be alive server-side; the seed marker is stripped so it never leaks into a later run.
 */
export async function persistStorageState(context: BrowserContext, filePath: string): Promise<void> {
  const state = await context.storageState();
  const payload: StorageState = {
    cookies: state.cookies,
    origins: (state.origins ?? []).map((origin) => ({
      ...origin,
      localStorage: (origin.localStorage ?? []).filter((item) => item.name !== SEED_MARKER_KEY),
    })),
    savedAt: Date.now(),
  };

  await writeStateFile(filePath, async (tempPath) => {
    await fs.promises.writeFile(tempPath, JSON.stringify(payload), 'utf8');
  });
}
