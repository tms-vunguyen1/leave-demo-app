---
name: html-to-selectors
description: Parse HTML snapshot from docs/page-snapshots/ or pasted snippet and output element→selector mapping table. Use before generating Page Object to confirm locators.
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

0. **Clean first.** Apply skill `clean-html-snapshot` (`scripts/clean-html-snapshot.js`) to the HTML — file path or pasted snippet — stripping script/style/comments/head/hidden elements/svg internals before analysis. Keeps prompt context small; never removes attributes or structure this skill needs.
1. Read the cleaned HTML (file path or pasted snippet)
2. Identify interactive elements: `input`, `button`, `select`, `textarea`, `a`, `label`
3. For each element: pick best selector per priority above
4. Output mapping table

## Output Format

| Element | Description | Selector | Notes |
|---------|-------------|----------|-------|
| Email input | Login email field | `#email` | |
| Password input | Password field | `[name="password"]` | |
| Submit button | Login submit | `[data-testid="btn-submit"]` | |
| Visa select | ビザ種別 dropdown | `//select[@id='visa_type']` | ⚠️ XPath only |

## Notes

- Keep Japanese label text exact in Description column
- Mark `⚠️` when only XPath available (fragile)
- If `data-testid` missing on key elements → note: "Recommend adding data-testid to `<element>` for stability"
