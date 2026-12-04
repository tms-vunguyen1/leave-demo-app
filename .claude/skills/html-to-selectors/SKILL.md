---
name: html-to-selectors
description: Parse HTML snapshot from docs/page-snapshots/ or pasted snippet (via html-to-outline) and output element→selector mapping table. Use before generating Page Object to confirm locators.
model: sonnet
---

# HTML to Selectors

Extract element → selector mapping from HTML for Page Object generation.

## When to Use

- User provides HTML snippet or path `docs/page-snapshots/<page>.html`
- Before generating Page Object: need confirmed selectors
- Updating Page Object after UI change

## Selector Priority

Use the highest-priority selector actually present on the element — don't wait for `data-testid`, it's rare in real HTML; `#id`/`[name]` are the common case.

1. `[data-testid="..."]` — most stable, but rarely present — treat as bonus, not default
2. `#id` — stable if unique — most common pick in practice
3. `[name="..."]` — good for form inputs
4. `label[for="..."]` — checkbox/radio labels
5. `//xpath` — last resort

## Process

0. **Extract outline first.** Apply skill `html-to-outline` (`scripts/html-to-outline.js`) to the HTML — file path or pasted snippet. Produces a compact YAML outline of interactive elements/labels/tables with locator-relevant attributes only — read that instead of raw or cleaned HTML. Nodes tagged `hidden: true` still need a selector (they exist), just note in the table that reaching them requires opening the modal/tab first. If the snapshot lives at `docs/page-snapshots/<page>.html`, the outline is auto-saved/cached at `docs/page-outlines/<page>.yaml` — rerunning the same page is instant (no re-parse) until the snapshot changes.
1. Read the outline (already structured — no HTML parsing needed).
2. Each outline node maps to one row: `tag`/`id`/`name`/`testid` are already resolved; `label` is already the confirmed field description.
3. For each element: pick best selector per priority above, from the fields already present on the node (`testid` → `id` → `name` → `for`/`label` association → xpath only if none present).
4. Output mapping table.

## Output Format

| Element | Description | Selector | Notes |
|---------|-------------|----------|-------|
| Email input | Login email field | `#email` | |
| Password input | Password field | `[name="password"]` | |
| Submit button | Login submit | `[data-testid="btn-submit"]` | |
| Visa select | ビザ種別 dropdown | `//select[@id='visa_type']` | ⚠️ XPath only |

## Notes

- Keep Japanese label text exact in Description column
- Mark `⚠️` when only XPath available (fragile) — only happens when the outline node has no `id`/`name`/`testid`/`for` at all
- If `data-testid` missing on key elements → note: "Recommend adding data-testid to `<element>` for stability"
- If an outline node has `hidden: true` → add a Notes entry like "Requires opening <modal/tab> first" instead of silently listing it as always-visible
