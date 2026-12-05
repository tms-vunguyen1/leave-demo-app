/**
 * CodeceptJS plugin — records viewer-facing evidence while the ordinary E2E tests run.
 * Enabled only under EVIDENCE=1 (`npm run evidence -- @tag`, see codecept.conf.ts).
 *
 * Per test case it writes output/evidence/<slug>/<TC-ID>/{NN-*.png, meta.json}; the mp4, the
 * runbook and index.md are produced after the run by finalize.ts.
 *
 * Why queue work with `recorder.add`: CodeceptJS emits step.before / step.after synchronously
 * while the test body queues its steps, so a task added in step.before runs just before that
 * step and one added in step.after just after it.
 */
import * as fs from 'fs';
import * as path from 'path';

import { drawCursor } from './cursor';
import { MarkTimeline, fallbackStepLabel, humanizeMethodName, isAssertionStep } from './marks';
import { extractTcId, featureSlug, safeName, tcDir } from './paths';
import { buildMaskCss, resolveEvidenceSettings } from './settings';
import { pointerPlanFor } from './targets';

import type { PointerPlan } from './targets';
import type { EvidenceMark, EvidenceMeta } from './types';

/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any */
const { event, recorder, container } = require('codeceptjs');
/* eslint-enable @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any */

interface TestState {
  t0: number;
  dir: string;
  timeline: MarkTimeline;
  shots: number;
  /** Marks whose last action has not been captured yet. */
  dirty: Set<EvidenceMark>;
  masked: boolean;
  /** First line of the failure message — set once the test fails. */
  error?: string;
}

function outermost(step: any): any {
  let meta = step.metaStep;
  while (meta?.metaStep) meta = meta.metaStep;
  return meta;
}

/**
 * Runs inside the page (Playwright serialises it — keep it self-contained), before the page's own
 * scripts. The style lives under <html> and is put back when an app swaps head/body, the same way
 * cursor.ts keeps its pointer, so the blur is not lost on a soft navigation.
 */
function applyMaskCss(css: string): void {
  const ID = '__ev_mask';
  const install = () => {
    const root = document.documentElement;
    if (!root || document.getElementById(ID)) return;
    const style = document.createElement('style');
    style.id = ID;
    style.textContent = css;
    root.appendChild(style);
  };
  const start = () => {
    install();
    new MutationObserver(install).observe(document.documentElement, { childList: true });
  };
  if (document.documentElement) start();
  else document.addEventListener('readystatechange', start, { once: true });
}

/** CodeceptJS appends the tags to a scenario title (`TC-X-001: … @smoke @TC-X-001`). */
function cleanTitle(title: string): string {
  return title.replace(/(\s+@[\w:.-]+)+$/, '');
}

/** Only `npm run evidence` builds the mp4, runbook and index, so a test with no usable tag gets no command. */
function rerunCommand(tcId: string, slug: string, tags: string[]): string | undefined {
  const tag = [`@${tcId}`, `@${slug}`].find((candidate) => tags.includes(candidate));
  return tag ? `npm run evidence -- ${tag}` : undefined;
}

/** Let the pointer finish gliding (see the 280 ms transition in cursor.ts) before the step acts. */
const GLIDE_MS = 320;

function evidencePlugin(): void {
  const settings = resolveEvidenceSettings();
  const maskCss = buildMaskCss(settings.maskSelectors);
  let state: TestState | undefined;
  let currentTest: any;

  const helper = () => container.helpers('Playwright');

  function queueShot(mark: EvidenceMark): void {
    const current = state;
    if (!current) return;
    recorder.add(
      'evidence screenshot',
      async () => {
        const page = helper()?.page;
        if (!page || current.shots >= settings.maxScreenshots) return;
        current.shots += 1;
        const file = `${String(current.shots).padStart(2, '0')}-${(safeName(mark.label, 40) || 'step').toLowerCase()}.png`;
        try {
          await page.screenshot({ path: path.join(current.dir, file) });
          mark.shots.push(file);
        } catch {
          current.shots -= 1; // page already closed — the video still has the moment
        }
        current.dirty.delete(mark);
      },
      true
    );
  }

  /** Visible match first, and inside the step's context element when it has one — as `click` itself does. */
  async function movePointerTo(step: any, plan: PointerPlan): Promise<void> {
    const pw = helper();
    try {
      let candidates: any[] = (await pw?.[plan.lookup](step.args[0])) ?? [];
      const context = plan.hasContext ? step.args[1] : undefined;
      if (context) {
        const [root] = (await pw._locate(context)) ?? [];
        if (root) {
          const inside = await Promise.all(
            candidates.map((el) => root.evaluate((r: Element, e: Element) => r.contains(e), el))
          );
          candidates = candidates.filter((_, i) => inside[i]);
        }
      }
      let element = candidates[0];
      for (const candidate of candidates) {
        if (await candidate.isVisible()) {
          element = candidate;
          break;
        }
      }
      if (!element) return;
      await element.scrollIntoViewIfNeeded();
      const box = await element.boundingBox();
      if (!box) return;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await pw.page.mouse.move(x, y);
      await pw.page.waitForTimeout(GLIDE_MS);
      if (plan.clickFirst) await pw.page.mouse.click(x, y);
    } catch {
      /* the step itself reports a missing element — never fail because of the cursor */
    }
  }

  event.dispatcher.on(event.test.before, (test: any) => {
    currentTest = test;
    const tcId = extractTcId(test.title);
    const dir = tcDir(featureSlug(test.file ?? ''), tcId);
    fs.rmSync(dir, { recursive: true, force: true }); // re-recording a TC overwrites it
    fs.mkdirSync(dir, { recursive: true });
    state = { t0: Date.now(), dir, timeline: new MarkTimeline(), shots: 0, dirty: new Set(), masked: false };
  });

  event.dispatcher.on(event.step.before, (step: any) => {
    const current = state;
    if (!current) return;
    if (!current.masked) {
      current.masked = true;
      // Queued with the first step, not in test.before: only then does the test's own browser
      // context exist (the helper creates it in its _before hook). addInitScript survives
      // navigations; addStyleTag would be lost on every page load.
      recorder.add('evidence mask + cursor', async () => {
        await helper()?.browserContext?.addInitScript(applyMaskCss, maskCss);
        await helper()?.browserContext?.addInitScript(drawCursor);
      });
    }
    const say = step.name === 'say' ? String(step.args?.[0] ?? '') : undefined;
    const metaStep = outermost(step);
    const fallback = fallbackStepLabel(step.name, step.humanize(), step.args ?? [], step.humanizeArgs());
    const { mark, isNew, previous } = current.timeline.onStep({
      name: step.name,
      fallbackLabel: fallback,
      say,
      meta: metaStep ? { key: metaStep, label: humanizeMethodName(metaStep.name) } : undefined,
    });

    if (isNew) {
      if (previous && current.dirty.has(previous)) queueShot(previous);
      recorder.add('evidence mark start', () => {
        mark.startMs = Date.now() - current.t0;
      });
    }
    if (say === undefined) current.dirty.add(mark);

    // Bring the pointer to the target first, so the viewer sees it arrive before the page reacts.
    const plan = pointerPlanFor(step.name);
    if (plan && step.args?.[0] !== undefined) {
      recorder.add('evidence move cursor', () => movePointerTo(step, plan), false, false);
    }
  });

  event.dispatcher.on(event.step.after, (step: any) => {
    const current = state;
    if (!current || !isAssertionStep(step.name)) return;
    const mark = current.timeline.last;
    if (mark) queueShot(mark);
  });

  const endOfTest = () => {
    const current = state;
    const last = current?.timeline.last;
    if (current && last && current.dirty.has(last)) queueShot(last);
  };
  event.dispatcher.on(event.test.passed, endOfTest);
  event.dispatcher.on(event.test.failed, (_test: any, err: any) => {
    if (state)
      state.error = String(err?.message || err?.inspect?.() || err?.name || 'failed')
        .replace(/\u001b\[[0-9;]*m/g, '')
        .split('\n')[0];
    endOfTest();
  });

  event.dispatcher.on(event.test.after, (test: any) => {
    const current = state;
    if (!current || test !== currentTest) return;
    recorder.add(
      'evidence meta',
      () => {
        const tags: string[] = test.tags ?? [];
        const tcId = extractTcId(test.title);
        const slug = featureSlug(test.file ?? '');
        const failed = current.error !== undefined;
        const meta: EvidenceMeta = {
          tcId,
          title: cleanTitle(test.title),
          slug,
          file: test.file ?? '',
          tags,
          status: failed ? 'failed' : 'passed',
          durationMs: Date.now() - current.t0,
          marks: current.timeline.marks,
          rawVideo: test.artifacts?.video ? path.resolve(test.artifacts.video) : undefined,
          rerun: rerunCommand(tcId, slug, tags),
          error: current.error,
        };
        fs.writeFileSync(path.join(current.dir, 'meta.json'), JSON.stringify(meta, null, 2));
      },
      true
    );
  });
}

export = evidencePlugin;
