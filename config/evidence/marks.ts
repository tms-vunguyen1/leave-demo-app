import type { EvidenceMark } from './types';

/** `submitForm` → `Submit form`. */
export function humanizeMethodName(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Steps that verify a result: they close a mark and earn a screenshot. */
export function isAssertionStep(stepName: string): boolean {
  return /^(see|dontSee|waitFor)/.test(stepName);
}

/** REST helper steps whose first argument is the URL; the body / headers after it are credentials-prone. */
const REST_URL_FIRST = [
  'sendGetRequest',
  'sendPostRequest',
  'sendPutRequest',
  'sendPatchRequest',
  'sendDeleteRequest',
  'sendDeleteRequestWithPayload',
];

/** Steps that carry what the user typed, chose or sent — their value must never reach a label. */
const VALUE_STEPS = new Set([
  'setCookie',
  'fillField',
  'appendField',
  'type',
  'pressKey',
  'pressKeyDown',
  'pressKeyUp',
  'selectOption',
  ...REST_URL_FIRST,
  // The first argument is itself the secret (headers object / token), so no locator is kept.
  'haveRequestHeaders',
  'amBearerAuthenticated',
]);
/** Of those, the ones whose first argument is the field locator / request URL rather than the value itself. */
const LOCATOR_FIRST = new Set(['fillField', 'appendField', 'selectOption', ...REST_URL_FIRST]);

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Label of a bare step that starts a mark: `Click "#go"`. Steps that carry a typed value keep
 * the name and the locator only, so a password typed without `secret()` stays out of the
 * runbook, meta.json and screenshot file names (the video is blurred by the mask CSS instead).
 */
export function fallbackStepLabel(name: string, humanizedName: string, args: unknown[], humanizedArgs: string): string {
  if (VALUE_STEPS.has(name)) {
    const locator = LOCATOR_FIRST.has(name) && typeof args[0] === 'string' ? ` ${JSON.stringify(args[0])}` : '';
    return capitalize(`${humanizedName}${locator}`);
  }
  return capitalize(`${humanizedName} ${humanizedArgs}`.trim().slice(0, 80));
}

export interface StepInfo {
  /** CodeceptJS step name, e.g. `click`, `see`, `say`. */
  name: string;
  /** Label for a bare step that starts a mark of its own. */
  fallbackLabel: string;
  /** Outermost Page Object method wrapping the step, if any. `key` identifies one call. */
  meta?: { key: unknown; label: string };
  /** Text of an `I.say(...)` — the author's own label, which wins over derived ones. */
  say?: string;
}

const BARE = Symbol('bare');

interface Current {
  mark: EvidenceMark;
  key: unknown;
  explicit: boolean;
  closed: boolean;
}

/**
 * Groups the steps of one test into marks (one purpose each), in test-body order:
 * - `I.say(text)` opens a mark that lasts until the next `I.say`;
 * - a Page Object method call is one mark, however many `I.*` steps it makes;
 * - bare `I.*` actions share a mark until an assertion closes it, then the next action opens a new one;
 * - a bare assertion verifies the current mark and never opens one (unless it is the first step).
 */
export class MarkTimeline {
  readonly marks: EvidenceMark[] = [];
  private current?: Current;

  /** `previous` is set when this step ended an earlier mark. `isNew` when it opened one. */
  onStep(info: StepInfo): { mark: EvidenceMark; isNew: boolean; previous?: EvidenceMark } {
    const cur = this.current;
    const assertion = isAssertionStep(info.name);
    let stay = false;
    if (cur) {
      if (info.say !== undefined) stay = false;
      else if (cur.explicit) stay = true;
      else if (info.meta) stay = cur.key === info.meta.key;
      else stay = assertion || (cur.key === BARE && !cur.closed);
    }

    if (cur && stay) {
      if (assertion && !cur.explicit) cur.closed = true;
      return { mark: cur.mark, isNew: false };
    }

    const label = info.say ?? info.meta?.label ?? info.fallbackLabel;
    const mark: EvidenceMark = { label, startMs: 0, shots: [] };
    this.marks.push(mark);
    this.current = {
      mark,
      key: info.say !== undefined ? Symbol('say') : (info.meta?.key ?? BARE),
      explicit: info.say !== undefined,
      closed: assertion && info.say === undefined && !info.meta,
    };
    return { mark, isNew: true, previous: cur?.mark };
  }

  get last(): EvidenceMark | undefined {
    return this.current?.mark;
  }
}
