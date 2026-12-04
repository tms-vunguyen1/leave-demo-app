---
name: clean-html-snapshot
description: Strip script/style/comments/svg internals/head metadata from an HTML page snapshot before it is committed, using scripts/clean-html-snapshot.js (cheerio-based). Use right after saving a raw snapshot into docs/page-snapshots/, or on a pasted HTML snippet, to keep the committed file small. Does not touch visibility — hidden elements are kept as-is.
model: haiku
---

# Clean HTML Snapshot

Shrink a raw HTML/DOM snapshot before it is committed, without touching structure, attributes, or visibility. For feeding a snapshot into selector/spec generation, use `html-to-outline` instead — it's cheaper and consumes raw or cleaned HTML equally well.

## When to Use

- Right after saving a raw "Copy outerHTML" export into `docs/page-snapshots/<page>.html`, before committing it — keeps the committed file smaller for humans/diffs.
- On a pasted HTML snippet in chat, before analyzing it, if it looks large.
- **Not** used by `html-to-selectors` anymore — that skill consumes `html-to-outline` directly (see that skill), since a compact element outline is far cheaper to read than even-cleaned HTML.

## What Gets Removed

- `<script>`, `<style>` tags
- `<head>`, `<meta>`, `<link>` tags
- HTML comments
- Children of `<svg>` (icon internals — the `<svg>` tag itself and its attributes are kept)

## What Is Preserved

- All remaining element structure (no divs/spans collapsed)
- All attributes on kept elements (`data-testid`, `id`, `name`, `for`, etc.)
- All text node content, including Japanese labels, exactly as-is
- **Hidden elements are kept as-is** (previously this skill deleted any subtree matching `style="display:none"`/`[hidden]`/`[aria-hidden="true"]`, which silently dropped fields living inside closed modals/tabs/accordions — fixed; this skill no longer removes anything based on visibility). If you need hidden-state awareness downstream, use `html-to-outline`, which tags hidden nodes instead of deleting them.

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

- Conservative by design: only removes markup that can never carry a usable selector or meaningful assertion text (script/style/head/comments/svg internals). Never removes elements based on visibility — nothing disappears just because it was hidden at snapshot time.
- Does not minify or reformat whitespace; only removes the categories above.
