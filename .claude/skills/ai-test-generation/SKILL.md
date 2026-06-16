---
name: ai-test-generation
description: Generates automation test code from test scenario using CodeceptJS + Playwright. Use when QC provides test scenario (Pre-condition, Steps, Expected) or when user requests to generate automation test from business logic description.
---

# AI Test Generation

Generates automation test code from test scenario following E2E project convention.

## When to Use

- User pastes test scenario (format: Pre-condition, Steps, Expected result)
- User requests "generate automation test", "generate test from scenario"
- User provides test case description in business language

## Input

1. **Test scenario** (required): Pre-condition, Steps, Expected result
2. **HTML/DOM** (optional): Paste snippet or path `docs/page-snapshots/<page>.html`

## Process

1. Read test scenario, identify Feature, Page, Steps, Expected
2. If HTML provided: map element description → selector (prefer #id, [name=], label[for=])
3. Check if page already exists (`tests/e2e/pages/`)
4. Generate/update Page Object if needed
5. Generate test file `tests/e2e/features/<feature>/<feature>_test.ts`
6. If new page: update `codecept.conf.ts` and `steps.d.ts`

## Convention

Follow [.claude/rules/ai-automation-test.mdc](../../rules/ai-automation-test.mdc):

- Page Object: extend BasePage, private locators, camelCase methods
- Test: Feature(), Scenario(), Before(), .tag()
- Action: fillField, click, selectOption, checkOption
- Assertion: I.see(), I.seeCurrentUrlEquals(), page.seeError()

## Prompt Template (for user)

```
I have the following test scenario. Please generate automation test code following the CodeceptJS + Playwright framework of this project.

[Paste test scenario]

Page source (if available): [path or paste HTML]
```

## Output

- Page Object file (new or updated)
- Test file `*_test.ts`
- (Optional) Element → selector mapping table
