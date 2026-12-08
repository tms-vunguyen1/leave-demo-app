---
name: html-to-outline
description: Extract a compact, selector-relevant outline (YAML) from an HTML page snapshot using scripts/html-to-outline.js (cheerio-based). Emits only interactive controls, headings/labels, and tables with their locator-relevant attributes — hidden elements are tagged `hidden: true`, never deleted. Snapshots under docs/page-snapshots/ are auto-persisted to docs/page-outlines/<page>.yaml and cached (skipped on rerun if the HTML hasn't changed). Use before html-to-selectors / Page Object generation instead of feeding raw or cleaned HTML directly.
model: haiku
---

# HTML to Outline

Turn an HTML snapshot into a compact structured outline an AI can read directly,
instead of re-parsing full HTML markup. Replaces feeding "cleaned HTML" into
selector/spec generation — smaller, and nothing hidden gets silently dropped.

## Why this exists

`clean-html-snapshot` only strips non-selector boilerplate (script/style/head/
comments/svg internals) — the output is still real HTML: every wrapper `div`,
every framework attribute (`class`, `data-v-*`, inline `style`), full open/close
tags. `html-to-selectors` then has to re-derive the same handful of fields
(tag, id, name, label, type) by reading all of that. This skill does that
extraction once, mechanically, and outputs only what a selector table or a
test-scenario source-check actually needs.

## When to Use

- Step 0 of `html-to-selectors` (replaces `clean-html-snapshot` there).
- Whenever `requirement-to-test-scenario` needs to confirm a field/selector
  exists against a page snapshot, instead of reading raw HTML.

## What's Kept

- Interactive elements: `input`, `select`, `textarea`, `button`, `a` — with
  `id`, `name`, `data-testid`, `type`, `placeholder`, `href`, `role`,
  `required`/`disabled`/`readonly`/`checked`, `pattern`/`min`/`max`/
  `minlength`/`maxlength`/`value`, and resolved `label` text (from `for=`,
  wrapping `<label>`, or `aria-label`).
- `select` options (`value`/`text` pairs).
- Headings (`h1`–`h6`, `[role=heading]`) and dangling labels, as plain text
  context.
- Tables: header row + up to 20 body rows (`+N more rows omitted` noted if
  truncated) — for scenarios that assert on table content.
- Landmarks (`form`, `nav`, `dialog`, `fieldset`, `table`, or
  `role=dialog/alertdialog/tablist/tabpanel/navigation/alert/region`) become
  named `group` wrappers so nested fields stay scoped (e.g. disambiguating
  two same-named fields in different forms). Everything else (plain
  `div`/`span`/`section`) is flattened — not emitted as a node.

## What's Tagged, Not Deleted

Any element hidden at snapshot time (`style="display:none"`, `[hidden]`,
`[aria-hidden="true"]`, or inherited from a hidden ancestor) gets `hidden: true`
on its outline node. It still appears — a field inside a closed modal/tab/
accordion is not lost, and the downstream skill knows to note "requires
opening X first" rather than assuming the field doesn't exist.

## Process

1. Input: file path under `docs/page-snapshots/<page>.html`, or a pasted
   snippet via stdin. Works on raw OR already-`clean-html-snapshot`'d HTML —
   no need to run that skill first.
2. Run:
   ```
   node scripts/html-to-outline.js docs/page-snapshots/<page>.html
   ```
   or for a pasted snippet:
   ```
   printf '%s' "$SNIPPET" | node scripts/html-to-outline.js
   ```
3. Report the size-reduction line the script prints — it also says whether
   the run was a fresh compute (with the saved path) or a cache hit.
4. Read the YAML outline directly from the tool output — no HTML parsing
   needed downstream, and no separate file read needed either (the script
   prints to stdout even when it also persisted a file).

## Persistence & Caching

For any input under `docs/page-snapshots/<...>/<page>.html`, the script
auto-saves the outline to the mirrored path `docs/page-outlines/<...>/<page>.yaml`
and commits it alongside the snapshot — versioned, diffable, reusable across
sessions without re-parsing.

- **Cache hit**: if `docs/page-outlines/<page>.yaml` already exists and is
  newer than the source `.html` (mtime), the script skips extraction
  entirely and returns the cached file's content. Re-snapshot (which
  updates the `.html` mtime) to force a fresh extraction.
- **Not auto-saved**: pasted snippets (stdin) and paths outside
  `docs/page-snapshots/` — those only print to stdout, matching prior
  behavior, since there's no snapshot convention to mirror them into.
- **Explicit `--out <path>`** always does a fresh extraction and writes only
  to that path (no stdout, no cache check) — use for one-off exports.
- Commit `docs/page-outlines/*.yaml` alongside the snapshot it was derived
  from, same as `docs/page-snapshots/*.html` — it's the thing
  `html-to-selectors`/`requirement-to-test-scenario` should actually read
  going forward, not the raw HTML.

## Output Format

YAML array of nodes, e.g.:

```yaml
- group: form#login-form
  children:
    - tag: input
      name: email
      label: Email
      type: email
      required: true
    - tag: button
      testid: btn-submit
      text: Sign in
- tag: select
  id: visa_type
  required: true
  hidden: true
  options:
    - { value: "", text: "--" }
    - { value: jp, text: "日本の就労ビザ" }
```

## Quality Checklist

- Every interactive element in the source appears somewhere in the outline —
  hidden ones are tagged, not missing.
- Table rows preserved as row arrays (cell order intact), not flattened.
- `label` resolved via `for`/wrapping before falling back to `aria-label`.
- No `class`/`style`/`data-v-*`/event-handler noise in the output.
- Plain layout wrappers (`div`/`span` with no landmark role) do not appear
  as their own nodes — only as flattened context for their children.
- Snapshot-derived outlines land in `docs/page-outlines/`, mirroring the
  snapshot's relative path with a `.yaml` extension — not left ephemeral in
  stdout only.
