/**
 * Unit tests for the evidence pipeline's pure parts (config/evidence/*): mark grouping,
 * runbook/index rendering, naming, settings validation, ffmpeg arguments. No browser needed.
 * The plugin itself is covered by running `npm run evidence` (see docs/AI-CONFIG.md).
 *
 * Run: npm run test:unit
 */
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';

import { buildMp4Args } from '../../config/evidence/ffmpeg';
import { finalizeEvidence } from '../../config/evidence/finalize';
import { MarkTimeline, fallbackStepLabel, humanizeMethodName, isAssertionStep } from '../../config/evidence/marks';
import { extractTcId, featureSlug } from '../../config/evidence/paths';
import { formatClock, renderIndex, renderRunbook } from '../../config/evidence/render';
import { buildMaskCss, isEvidenceEnabled, resolveEvidenceSettings } from '../../config/evidence/settings';
import { pointerPlanFor } from '../../config/evidence/targets';

import type { EvidenceMeta } from '../../config/evidence/types';
import type { ProjectConfig } from '../../config/loadProjectConfig';

const step = (name: string, extra: Record<string, unknown> = {}) => ({ name, fallbackLabel: `L:${name}`, ...extra });
const withEvidence = (evidence: unknown) => ({ evidence }) as unknown as ProjectConfig;

describe('humanizeMethodName / isAssertionStep', () => {
  it('splits camelCase into a sentence', () => {
    assert.equal(humanizeMethodName('submitForm'), 'Submit form');
    assert.equal(humanizeMethodName('goto'), 'Goto');
    assert.equal(humanizeMethodName('see_welcome-message'), 'See welcome message');
  });
  it('treats see / dontSee / waitFor* as assertions only', () => {
    for (const name of ['see', 'dontSee', 'seeElement', 'waitForText']) assert.equal(isAssertionStep(name), true);
    for (const name of ['click', 'fillField', 'amOnPage', 'wait', 'grabText'])
      assert.equal(isAssertionStep(name), false);
  });
});

describe('fallbackStepLabel', () => {
  it('keeps the locator but never the typed value of an input step', () => {
    assert.equal(
      fallbackStepLabel('fillField', 'fill field', ['#password', 'hunter2'], '"#password", "hunter2"'),
      'Fill field "#password"'
    );
    assert.equal(fallbackStepLabel('type', 'type', ['hunter2'], '"hunter2"'), 'Type');
    assert.equal(fallbackStepLabel('pressKey', 'press key', ['Enter'], '"Enter"'), 'Press key');
    assert.equal(
      fallbackStepLabel('selectOption', 'select option', ['#role', 'admin'], '"#role", "admin"'),
      'Select option "#role"'
    );
    assert.ok(!fallbackStepLabel('fillField', 'fill field', [{ css: '#p' }, 'hunter2'], '').includes('hunter2'));
  });
  it('keeps the URL but never the body, headers or token of a REST step', () => {
    const post = fallbackStepLabel(
      'sendPostRequest',
      'send post request',
      ['/login', { password: 'hunter2' }],
      '"/login", {"password":"hunter2"}'
    );
    assert.equal(post, 'Send post request "/login"');
    const bearer = fallbackStepLabel('amBearerAuthenticated', 'am bearer authenticated', ['eyJtoken'], '"eyJtoken"');
    assert.equal(bearer, 'Am bearer authenticated');
    assert.equal(
      fallbackStepLabel(
        'setCookie',
        'set cookie',
        [{ name: 'sid', value: 'abc123' }],
        '{"name":"sid","value":"abc123"}'
      ),
      'Set cookie'
    );
    assert.ok(
      !fallbackStepLabel(
        'haveRequestHeaders',
        'have request headers',
        [{ Authorization: 'x' }],
        '{"Authorization":"x"}'
      )
        .toLowerCase()
        .includes('authorization')
    );
  });
  it('shows the arguments of other steps, capitalised and capped', () => {
    assert.equal(fallbackStepLabel('click', 'click', ['#go'], '"#go"'), 'Click "#go"');
    assert.equal(fallbackStepLabel('click', 'click', [], 'x'.repeat(200)).length, 80);
  });
});

describe('MarkTimeline', () => {
  it('makes one mark per Page Object call, however many steps it runs', () => {
    const t = new MarkTimeline();
    const a = { key: {}, label: 'Fill form' };
    const b = { key: {}, label: 'Submit' };
    t.onStep(step('fillField', { meta: a }));
    t.onStep(step('fillField', { meta: a }));
    t.onStep(step('click', { meta: b }));
    assert.deepEqual(
      t.marks.map((m) => m.label),
      ['Fill form', 'Submit']
    );
  });

  it('keeps two calls of the same method apart (key identifies the call)', () => {
    const t = new MarkTimeline();
    t.onStep(step('click', { meta: { key: {}, label: 'Next' } }));
    t.onStep(step('click', { meta: { key: {}, label: 'Next' } }));
    assert.equal(t.marks.length, 2);
  });

  it('lets I.say win until the next I.say, over Page Object marks', () => {
    const t = new MarkTimeline();
    t.onStep(step('say', { say: 'Log in as admin' }));
    t.onStep(step('click', { meta: { key: {}, label: 'Submit' } }));
    t.onStep(step('see'));
    t.onStep(step('say', { say: 'Check the dashboard' }));
    assert.deepEqual(
      t.marks.map((m) => m.label),
      ['Log in as admin', 'Check the dashboard']
    );
  });

  it('groups bare actions, closes on an assertion, and opens a new mark after it', () => {
    const t = new MarkTimeline();
    t.onStep(step('amOnPage'));
    t.onStep(step('click'));
    assert.equal(t.onStep(step('see')).isNew, false);
    assert.equal(t.onStep(step('see')).isNew, false); // more assertions verify the same mark
    const next = t.onStep(step('click'));
    assert.equal(next.isNew, true);
    assert.equal(next.previous?.label, 'L:amOnPage');
    assert.equal(t.marks.length, 2);
  });

  it('attaches a bare assertion to the preceding Page Object mark instead of opening one', () => {
    const t = new MarkTimeline();
    t.onStep(step('click', { meta: { key: {}, label: 'Submit' } }));
    const result = t.onStep(step('see'));
    assert.equal(result.isNew, false);
    assert.equal(t.marks.length, 1);
  });

  it('opens a mark for a bare action that follows a Page Object call', () => {
    const t = new MarkTimeline();
    t.onStep(step('click', { meta: { key: {}, label: 'Submit' } }));
    assert.equal(t.onStep(step('click')).isNew, true);
  });
});

describe('paths', () => {
  it('extracts the TC id from a scenario title, with multi-segment issue keys', () => {
    assert.equal(extractTcId('TC-HAIJ-123-001: Login with invalid password'), 'TC-HAIJ-123-001');
    assert.equal(extractTcId('TC-AUTH-001: Login'), 'TC-AUTH-001');
  });
  it('falls back to a safe slug when there is no TC id', () => {
    assert.equal(extractTcId('Đăng nhập / thất bại!'), 'Dang-nhap-that-bai');
    assert.equal(extractTcId('///'), 'test');
  });
  it('takes the feature folder name as the slug', () => {
    assert.equal(featureSlug('/repo/tests/e2e/features/auth-login/auth_test.ts'), 'auth-login');
    assert.equal(featureSlug('/elsewhere/x_test.ts'), 'general');
  });
});

const meta = (over: Partial<EvidenceMeta> = {}): EvidenceMeta => ({
  tcId: 'TC-AUTH-001',
  title: 'TC-AUTH-001: Login | with pipe',
  slug: 'auth',
  file: 'x',
  tags: ['@auth', '@TC-AUTH-001'],
  status: 'passed',
  durationMs: 65_000,
  marks: [{ label: 'Open page', startMs: 1_200, shots: ['01-open.png'] }],
  video: 'TC-AUTH-001.mp4',
  rerun: 'npm run evidence -- @TC-AUTH-001',
  ...over,
});

describe('render', () => {
  it('formats the clock as mm:ss', () => {
    assert.equal(formatClock(0), '00:00');
    assert.equal(formatClock(65_900), '01:05');
    assert.equal(formatClock(-5), '00:00');
  });

  it('renders the runbook in the chosen language with links relative to the TC directory', () => {
    const vi = renderRunbook(meta(), 'vi');
    assert.match(vi, /\*\*PASS\*\*/);
    assert.match(vi, /\| 1 \| 00:01 \| Open page \| \[01-open\.png\]\(\.\/01-open\.png\) \|/);
    assert.match(vi, /\[TC-AUTH-001\.mp4\]\(\.\/TC-AUTH-001\.mp4\)/);
    assert.match(vi, /npm run evidence -- @TC-AUTH-001/);
    assert.match(renderRunbook(meta(), 'en'), /## Steps/);
  });

  it('omits the re-record section when the test has no tag to re-run it by', () => {
    const out = renderRunbook(meta({ rerun: undefined }), 'en');
    assert.doesNotMatch(out, /Re-record/);
    assert.match(out, /## Notes/);
  });

  it('marks a failed test with its error and a missing video explicitly', () => {
    const out = renderRunbook(meta({ status: 'failed', error: 'expected "a" | got "b"', video: undefined }), 'en');
    assert.match(out, /\*\*FAIL\*\*/);
    assert.match(out, /No video/);
    assert.match(out, /expected "a" \\\| got "b"/); // pipe escaped, table stays intact
  });

  it('builds the index sorted by feature then TC id, paths relative to output/evidence', () => {
    const out = renderIndex(
      [
        meta({ tcId: 'TC-B-002', slug: 'b', title: 'TC-B-002: Two' }),
        meta({ tcId: 'TC-A-001', slug: 'a', title: 'TC-A-001: One' }),
      ],
      'en'
    );
    assert.ok(out.indexOf('TC-A-001') < out.indexOf('TC-B-002'));
    assert.match(out, /\(\.\/a\/TC-A-001\/TC-A-001-runbook\.md\)/);
    assert.match(out, /\[mp4\]\(\.\/a\/TC-A-001\/TC-AUTH-001\.mp4\)/);
  });
});

describe('settings', () => {
  it('defaults to vi, no extra selectors, 30 screenshots', () => {
    assert.deepEqual(resolveEvidenceSettings({} as ProjectConfig), {
      language: 'vi',
      maskSelectors: [],
      maxScreenshots: 30,
    });
  });
  it('rejects malformed values instead of ignoring them', () => {
    assert.throws(() => resolveEvidenceSettings(withEvidence({ language: 'fr' })), /evidence\.language/);
    assert.throws(() => resolveEvidenceSettings(withEvidence({ maskSelectors: 'a' })), /maskSelectors/);
    assert.throws(() => resolveEvidenceSettings(withEvidence({ maskSelectors: [''] })), /maskSelectors/);
    assert.throws(() => resolveEvidenceSettings(withEvidence({ maxScreenshots: 0 })), /maxScreenshots/);
  });
  it('is enabled only by EVIDENCE=1', () => {
    assert.equal(isEvidenceEnabled({ EVIDENCE: '1' }), true);
    assert.equal(isEvidenceEnabled({ EVIDENCE: 'true' }), false);
    assert.equal(isEvidenceEnabled({}), false);
  });
  it('always blurs password inputs, then the configured selectors', () => {
    assert.equal(buildMaskCss([]), 'input[type="password"]{filter:blur(8px) !important;}');
    // One rule per selector: an invalid custom selector must not invalidate the password rule.
    assert.equal(
      buildMaskCss(['.email', '#key']),
      'input[type="password"]{filter:blur(8px) !important;}.email{filter:blur(8px) !important;}#key{filter:blur(8px) !important;}'
    );
  });
});

describe('buildMp4Args', () => {
  it('encodes H.264 yuv420p with even dimensions, no audio, overwriting the target', () => {
    const args = buildMp4Args('in.webm', 'out.mp4');
    assert.deepEqual(args.slice(0, 3), ['-y', '-i', 'in.webm']);
    assert.equal(args.at(-1), 'out.mp4');
    for (const flag of ['libx264', 'yuv420p', '-an', 'scale=trunc(iw/2)*2:trunc(ih/2)*2'])
      assert.ok(args.includes(flag), flag);
  });
});

describe('pointerPlanFor', () => {
  it('moves to AND clicks text fields, as a person would before typing', () => {
    for (const name of ['fillField', 'appendField', 'clearField']) {
      assert.deepEqual(pointerPlanFor(name), { lookup: '_locateFields', clickFirst: true, hasContext: false }, name);
    }
  });
  it('only moves for steps a click would break (native dropdown, file chooser, toggle)', () => {
    for (const name of ['selectOption', 'attachFile', 'checkOption', 'uncheckOption', 'moveCursorTo']) {
      assert.equal(pointerPlanFor(name)?.clickFirst, false, name);
    }
    assert.equal(pointerPlanFor('checkOption')?.lookup, '_locateCheckable');
  });
  it('visits click targets first (the step clicks itself) and honours their context argument', () => {
    for (const name of ['click', 'doubleClick', 'rightClick']) {
      assert.deepEqual(pointerPlanFor(name), { lookup: '_locateClickable', clickFirst: false, hasContext: true }, name);
    }
  });
  it('ignores steps with no element to point at', () => {
    for (const name of ['see', 'amOnPage', 'wait', 'say', 'waitForText'])
      assert.equal(pointerPlanFor(name), undefined, name);
  });
});

describe('finalizeEvidence', () => {
  it('writes an empty index even when no test case recorded anything (evidence root missing)', async () => {
    const root = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-')), 'missing');
    const { metas } = await finalizeEvidence('ffmpeg', resolveEvidenceSettings({} as ProjectConfig), root);
    assert.deepEqual(metas, []);
    assert.ok(fs.existsSync(path.join(root, 'index.md')));
  });

  it('skips a truncated meta.json with a warning and still finalizes the rest', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-'));
    const good = path.join(root, 'a', 'TC-A-001');
    const bad = path.join(root, 'a', 'TC-A-002');
    fs.mkdirSync(good, { recursive: true });
    fs.mkdirSync(bad, { recursive: true });
    fs.writeFileSync(path.join(good, 'meta.json'), JSON.stringify(meta({ tcId: 'TC-A-001', slug: 'a' })));
    fs.writeFileSync(path.join(bad, 'meta.json'), '{"tcId": "TC-A-002", "ti');
    const { metas, warnings } = await finalizeEvidence('ffmpeg', resolveEvidenceSettings({} as ProjectConfig), root);
    assert.deepEqual(
      metas.map((m) => m.tcId),
      ['TC-A-001']
    );
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /TC-A-002[\\/]meta\.json: skipped/);
    assert.ok(fs.existsSync(path.join(root, 'index.md')));
  });
});
