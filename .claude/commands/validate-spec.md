---
model: sonnet
---

# Validate Spec

Run static checks on generated Page Object and test files **before** running E2E tests.

## When to use

- After `generate-spec` or before `run-test`.
- When generated code fails to compile or violates lint rules.

## How to use

1. Run this command from the Command Palette: **Validate Spec**.
2. Optionally specify a feature path; if omitted, validate the whole `tests/` tree.

---

## AI tasks

1. Run `npm run validate:spec` and capture output.
2. If ESLint or TypeScript reports errors:
   - Fix Page Object / test files per `.claude/rules/ai-automation-test.md`.
   - Re-run `npm run validate:spec` until clean or report remaining blockers.
3. Report pass/fail summary to QC.

---

## Commands executed

```bash
npm run validate:spec
# = npm run lint && npm run typecheck
```

---

## Related commands

- **generate-spec** — Generate code first.
- **run-test** — Run E2E after validation passes.
- **generate** — Full flow; run validate-spec after generate-spec when possible.
