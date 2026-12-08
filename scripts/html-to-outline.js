#!/usr/bin/env node
// Extract a compact, selector-relevant outline from an HTML snapshot.
// Unlike clean-html-snapshot.js (which only strips non-selector boilerplate),
// this walks the DOM and emits ONLY interactive controls, headings/labels,
// and tables — with only the attributes that matter for locators/assertions.
// Hidden elements are TAGGED (hidden: true), never deleted, so nothing that
// lives inside a closed modal/tab/accordion silently disappears.
const fs = require('fs');
const path = require('path');

const cheerio = require('cheerio');
const YAML = require('yaml');

const SNAPSHOT_MARKER = 'docs/page-snapshots/';
const OUTLINE_DIR = 'docs/page-outlines';

// Snapshots under docs/page-snapshots/ get a persisted, cached sibling under
// docs/page-outlines/ — versioned like the snapshot, and skipped on rerun if
// the source HTML hasn't changed since. Anything else (stdin, ad-hoc paths)
// stays print-to-stdout only, same as before.
function derivedOutlinePath(inputPath) {
  const normalized = inputPath.split(path.sep).join('/');
  const idx = normalized.indexOf(SNAPSHOT_MARKER);
  if (idx === -1) return null;
  const rel = normalized.slice(idx + SNAPSHOT_MARKER.length).replace(/\.html?$/i, '.yaml');
  return path.join(OUTLINE_DIR, rel);
}

const INTERACTIVE_TAGS = new Set(['input', 'select', 'textarea', 'button', 'a']);
const LANDMARK_TAGS = new Set(['form', 'nav', 'dialog', 'table', 'fieldset']);
const LANDMARK_ROLES = new Set(['dialog', 'alertdialog', 'tablist', 'tabpanel', 'navigation', 'alert', 'region']);
const MAX_TABLE_ROWS = 20;
const MAX_TEXT_LEN = 200;

function clip(str, max = MAX_TEXT_LEN) {
  if (!str) return str;
  const s = str.trim().replace(/\s+/g, ' ');
  if (s.length <= max) return s;
  return `${s.slice(0, max)}… [truncated]`;
}

function isHidden($el) {
  const style = ($el.attr('style') || '').toLowerCase();
  return /display\s*:\s*none/.test(style) || $el.attr('hidden') !== undefined || $el.attr('aria-hidden') === 'true';
}

function stripNonSelectorNoise($) {
  $('script, style, head, meta, link').remove();
  $('*')
    .addBack()
    .contents()
    .each((_, node) => {
      if (node.type === 'comment') $(node).remove();
    });
  $('svg').empty();
}

function buildLabelMaps($) {
  const idToLabelText = new Map();
  const wrappedLabelText = new Map(); // control element -> inline label text
  $('label').each((_, labelEl) => {
    const $label = $(labelEl);
    const forId = $label.attr('for');
    const text = clip($label.clone().find('input, select, textarea, button').remove().end().text());
    if (forId) {
      if (text) idToLabelText.set(forId, text);
      return;
    }
    const $control = $label.find('input, select, textarea').first();
    if ($control.length && text) wrappedLabelText.set($control.get(0), text);
  });
  return { idToLabelText, wrappedLabelText };
}

function attrsOf(el, names) {
  const out = {};
  for (const name of names) {
    const v = el.attribs && el.attribs[name];
    if (v !== undefined && v !== '') out[name.replace(/^data-/, '').replace(/^aria-/, 'aria')] = v;
  }
  return out;
}

function boolAttrs(el, names) {
  const out = {};
  for (const name of names) {
    if (el.attribs && el.attribs[name] !== undefined) out[name] = true;
  }
  return out;
}

function labelFor($, el, id, maps) {
  return (
    maps.wrappedLabelText.get(el) ||
    (id && maps.idToLabelText.get(id)) ||
    (el.attribs && el.attribs['aria-label']) ||
    undefined
  );
}

function buildInteractiveNode($, el, maps, forceHidden) {
  const $el = $(el);
  const tag = el.tagName;
  const id = el.attribs && el.attribs.id;
  const node = { tag };
  if (id) node.id = id;
  Object.assign(node, attrsOf(el, ['name', 'data-testid', 'placeholder', 'href', 'role']));
  if (node.href) node.href = clip(node.href, 150);
  const label = labelFor($, el, id, maps);
  if (label) node.label = label;

  if (tag === 'input') {
    node.type = el.attribs.type || 'text';
    Object.assign(node, boolAttrs(el, ['required', 'disabled', 'readonly', 'checked']));
    Object.assign(node, attrsOf(el, ['pattern', 'min', 'max', 'minlength', 'maxlength', 'value']));
  } else if (tag === 'select') {
    Object.assign(node, boolAttrs(el, ['required', 'disabled']));
    node.options = $el
      .find('option')
      .map((_, opt) => {
        const $opt = $(opt);
        return { value: $opt.attr('value') ?? clip($opt.text()), text: clip($opt.text()) };
      })
      .get();
  } else if (tag === 'textarea') {
    Object.assign(node, boolAttrs(el, ['required', 'disabled', 'readonly']));
    Object.assign(node, attrsOf(el, ['maxlength']));
  } else if (tag === 'button' || tag === 'a') {
    const text = clip($el.text());
    if (text) node.text = text;
    Object.assign(node, boolAttrs(el, ['disabled']));
  }
  if (forceHidden || isHidden($el)) node.hidden = true;
  return node;
}

function buildTableNode($, el, forceHidden) {
  const $el = $(el);
  const headers = $el
    .find('thead th, thead td')
    .map((_, th) => clip($(th).text()))
    .get();
  const bodyRows = $el.find('tbody tr');
  const allRows = (bodyRows.length ? bodyRows : $el.find('tr').slice(headers.length ? 1 : 0)).toArray();
  // Native .map, not cheerio's — cheerio/jQuery .map() auto-flattens array
  // return values one level, which would collapse each row's cells together.
  const rows = allRows.slice(0, MAX_TABLE_ROWS).map((tr) =>
    $(tr)
      .find('td, th')
      .toArray()
      .map((td) => clip($(td).text()))
  );
  const node = { tag: 'table' };
  const id = el.attribs && el.attribs.id;
  if (id) node.id = id;
  if (headers.length) node.headers = headers;
  node.rows = rows;
  if (allRows.length > MAX_TABLE_ROWS) node.note = `+${allRows.length - MAX_TABLE_ROWS} more rows omitted`;
  if (forceHidden || isHidden($el)) node.hidden = true;
  return node;
}

function isHeading($, el) {
  const tag = el.tagName;
  return /^h[1-6]$/.test(tag) || (el.attribs && el.attribs.role === 'heading');
}

function isLandmark(el) {
  const tag = el.tagName;
  const role = el.attribs && el.attribs.role;
  return LANDMARK_TAGS.has(tag) || (role && LANDMARK_ROLES.has(role));
}

function describeLandmark(el) {
  const tag = el.tagName;
  const id = el.attribs && el.attribs.id;
  const testid = el.attribs && el.attribs['data-testid'];
  const role = el.attribs && el.attribs.role;
  let key = tag;
  if (id) key += `#${id}`;
  else if (testid) key += `[data-testid=${testid}]`;
  else if (role) key += `[role=${role}]`;
  return key;
}

function walk($, parentEl, maps, ancestorHidden = false) {
  const results = [];
  $(parentEl)
    .children()
    .each((_, el) => {
      const tag = el.tagName;
      const hereHidden = ancestorHidden || isHidden($(el));
      if (tag === 'label') {
        // Label text itself was already captured via buildLabelMaps (either
        // matched to a control via `for`, or via wrapping). If it wraps a
        // control, still recurse so that control gets emitted (with its
        // label attached) — only the <label> node itself is suppressed.
        const $el = $(el);
        const forId = $el.attr('for');
        const hasControl = $el.find('input, select, textarea').length > 0;
        if (hasControl) {
          results.push(...walk($, el, maps, hereHidden));
          return;
        }
        if (!forId) {
          const text = clip($el.text());
          if (text) results.push({ tag: 'label', text, ...(hereHidden ? { hidden: true } : {}) });
        }
        return;
      }
      if (INTERACTIVE_TAGS.has(tag)) {
        results.push(buildInteractiveNode($, el, maps, hereHidden));
        return;
      }
      if (isHeading($, el)) {
        const text = clip($(el).text());
        if (text) results.push({ tag: 'heading', text, ...(hereHidden ? { hidden: true } : {}) });
        return;
      }
      if (tag === 'table') {
        results.push(buildTableNode($, el, hereHidden));
        return;
      }
      if (isLandmark(el)) {
        const children = walk($, el, maps, hereHidden);
        if (children.length) {
          const node = { group: describeLandmark(el), children };
          if (hereHidden) node.hidden = true;
          results.push(node);
        }
        return;
      }
      // Generic wrapper (div/span/section/...): flatten, don't wrap — but
      // still thread hereHidden down so a hidden wrapper with no id/testid
      // (e.g. an inline-toggled modal div) doesn't lose its hidden state
      // just because it wasn't worth emitting as its own node.
      results.push(...walk($, el, maps, hereHidden));
    });
  return results;
}

function extractOutline(html) {
  const $ = cheerio.load(html, { decodeEntities: false });
  stripNonSelectorNoise($);
  const maps = buildLabelMaps($);
  const root = $('body').length ? $('body').get(0) : $.root().get(0);
  return walk($, root, maps, false);
}

function formatSize(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function main() {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const explicitOut = outIdx !== -1 ? args[outIdx + 1] : null;
  const rest = outIdx !== -1 ? args.filter((_, i) => i !== outIdx && i !== outIdx + 1) : args;
  const positional = rest[0];
  const label = positional || '<stdin>';

  const autoOut = !explicitOut && positional ? derivedOutlinePath(positional) : null;
  const outPath = explicitOut || autoOut;

  // Cache hit: snapshot-derived path only, and only when nothing forces a
  // fresh write (--out is always a fresh write). Skip re-parsing entirely.
  if (autoOut && fs.existsSync(autoOut) && fs.existsSync(positional)) {
    const srcMtime = fs.statSync(positional).mtimeMs;
    const outMtime = fs.statSync(autoOut).mtimeMs;
    if (outMtime >= srcMtime) {
      const cached = fs.readFileSync(autoOut, 'utf8');
      process.stdout.write(cached);
      process.stderr.write(
        `[html-to-outline] ${label}: cached at ${autoOut} (unchanged since ${new Date(outMtime).toISOString()}) — ${formatSize(Buffer.byteLength(cached, 'utf8'))}\n`
      );
      return;
    }
  }

  const original = positional ? fs.readFileSync(positional, 'utf8') : fs.readFileSync(0, 'utf8');
  const outline = extractOutline(original);
  const yamlOut = YAML.stringify(outline, { lineWidth: 0 });

  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, yamlOut, 'utf8');
  }
  // Explicit --out means the caller only wants the file; auto-persisted
  // snapshot outlines also print, so the calling agent gets it immediately
  // this turn without a second Read.
  if (!explicitOut) {
    process.stdout.write(yamlOut);
  }

  const before = Buffer.byteLength(original, 'utf8');
  const after = Buffer.byteLength(yamlOut, 'utf8');
  const reductionPct = before > 0 ? (((before - after) / before) * 100).toFixed(1) : '0.0';
  const sign = Number(reductionPct) >= 0 ? '-' : '+';
  const savedNote = autoOut ? ` (saved: ${autoOut})` : '';
  process.stderr.write(
    `[html-to-outline] ${label}: ${formatSize(before)} → ${formatSize(after)} (${sign}${Math.abs(reductionPct)}%)${savedNote}\n`
  );
}

main();
