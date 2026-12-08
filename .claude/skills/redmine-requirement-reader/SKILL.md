---
name: redmine-requirement-reader
description: Fetches a Redmine issue (Title, Description, Acceptance Criteria, Attachments, Comments/History) via the Redmine MCP tools and summarizes it into a structured Business Requirement. Use when the user gives a Redmine issue key (e.g. HAIJ-123) or asks to pull/read a requirement/ticket before generating a test scenario.
model: sonnet
---

# Redmine Requirement Reader

Turn a Redmine issue into a faithful, structured Business Requirement summary
that other skills (`requirement-to-test-scenario`) can consume.

## When to Use

- User provides a Redmine issue key like `HAIJ-123`.
- Orchestrator command `generate-scenario-from-requirement`, step 1.
- Command `sync-scenario` when authority mode is `redmine-refresh`.
- User asks to pull/read/summarize a requirement or ticket.

## Process

1. Call `mcp__redmine__getIssue` with the issue key/ID. If it doesn't resolve, fall back to `mcp__redmine__search`.
2. Extract:
   - Title, Description.
   - Explicit Acceptance Criteria custom field if present; if not, state "no explicit AC field — using full Description" rather than inventing one.
3. List attachments by **name/type only**. Do not download (`getAttachment`/`downloadAttachmentAsBase64Content`) unless a mockup or spec doc is genuinely necessary and no other source resolves the ambiguity — attachments/HTML are last-resort per project convention, not a default step.
4. Summarize the latest 5–10 journal/comment entries. If there are more, note `"N older updates omitted"` rather than reading full history every time.
5. Explicitly flag if any comment changed or superseded the original Acceptance Criteria (e.g. "AC updated in comment #4") — generating from a stale requirement is the main risk here, surface it prominently rather than burying it.
6. Stay faithful to the source. Note ambiguity; do not resolve it silently by guessing intent.

## Output Format

Save to `docs/requirements/<ISSUE-KEY>/requirement.md`:

```markdown
# Requirement: <ISSUE-KEY> — <Title>

## Description
...

## Acceptance Criteria
- ... (or: "No explicit AC field — derived from Description")

## Attachments
- <filename> (<type>)

## History Notes
- <latest journal summary, and any "requirement changed" flags>
```

## Quality Checklist

- Every claim traceable to a specific Redmine field or comment — no invented Acceptance Criteria.
- Explicit vs implicit AC clearly labeled.
- Any requirement change over time (superseding comment) is called out, not missed.
- Attachments are listed, not fetched, unless genuinely required.
