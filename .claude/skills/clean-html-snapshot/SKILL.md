---
name: clean-html-snapshot
description: Strip script/style/comments/hidden elements/svg internals/head metadata from an HTML page snapshot before it is used, using scripts/clean-html-snapshot.js (cheerio-based). Use right after saving a raw snapshot into docs/page-snapshots/, or on a pasted HTML snippet, to keep prompt context small without losing selector-relevant structure.
---

# Clean HTML Snapshot

Shrink a raw HTML/DOM snapshot before it is committed or fed to other skills, without touching structure or attributes that `html-to-selectors` depends on.

## When to Use

- Right after saving a raw "Copy outerHTML" export into `docs/page-snapshots/<page>.html`, before committing it.
- On a pasted HTML snippet in chat, before analyzing it, if it looks large.
- Automatically invoked as Step 0 inside `html-to-selectors` — you normally don't need to call this yourself when using that skill.

## What Gets Removed

- `<script>`, `<style>` tags
- `<head>`, `<meta>`, `<link>` tags
- HTML comments
- Children of `<svg>` (icon internals — the `<svg>` tag itself and its attributes are kept)
- Elements that are hidden: inline `style="display:none"`, `[hidden]`, `[aria-hidden="true"]`

## What Is Preserved

- All remaining element structure (no divs/spans collapsed)
- All attributes on kept elements (`data-testid`, `id`, `name`, `for`, etc.)
- All text node content, including Japanese labels, exactly as-is

## Process

1. Determine input:
   - File path under `docs/page-snapshots/` → run the script against the file.
   - Pasted snippet with no file → pipe it through the script via stdin.
2. Run:
   ```
   node scripts/clean-html-snapshot.js docs/page-snapshots/<page>.html
   ```
   or for a pasted snippet:
   ```
   printf '%s' "$SNIPPET" | node scripts/clean-html-snapshot.js
   ```
3. Report the size-reduction line the script prints (e.g. `42.3 KB → 8.1 KB (-80.9%)`).
4. Use the cleaned HTML for any downstream step (e.g. `html-to-selectors`).

## Notes

- Conservative by design: only removes elements that can never carry a usable selector or meaningful assertion text. If a needed element seems to have disappeared, check whether it was hidden (`display:none`/`[hidden]`/`aria-hidden`) at snapshot time — that's expected for e.g. inactive modals/tabs; re-snapshot after making it visible if you need to select it.
- Does not minify or reformat whitespace; only removes the categories above.
