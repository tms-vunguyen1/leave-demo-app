import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { validateAiModels } from '../../config/aiModelValidation';

const file = (path: string, model: string | undefined, body = '') => ({
  path,
  source: model === undefined ? body : `---\nname: x\ndescription: a: b\nmodel: ${model}\n---\n${body}`,
});

describe('validateAiModels', () => {
  it('accepts allowed models and ignores rules', () => {
    const { errors, checked } = validateAiModels([
      file('.claude/commands/gen.md', 'sonnet', 'Apply agent **`spec`**.'),
      file('.claude/agents/spec.md', 'sonnet'),
      file('.claude/skills/auth/SKILL.md', 'haiku'),
      file('.claude/rules/r.md', undefined),
    ]);
    assert.deepEqual(errors, []);
    assert.equal(checked, 3);
  });

  it('rejects a missing or disallowed model', () => {
    const { errors } = validateAiModels([
      file('.claude/commands/a.md', undefined, '# A'),
      file('.claude/agents/b.md', 'opus'),
      file('.claude/skills/c/SKILL.md', 'inherit'),
    ]);
    assert.equal(errors.length, 3);
  });

  it('flags a command weaker than the agent it runs inline', () => {
    const { errors } = validateAiModels([
      file('.claude/commands/check.md', 'haiku', 'Apply agent `checker`.'),
      file('.claude/agents/checker.md', 'sonnet'),
    ]);
    assert.match(errors.join('\n'), /runs agent `checker`/);
  });

  it('does not treat a bare backticked name as an agent reference', () => {
    const { errors } = validateAiModels([
      file('.claude/commands/check.md', 'haiku', 'see `checker` output'),
      file('.claude/agents/checker.md', 'sonnet'),
    ]);
    assert.deepEqual(errors, []);
  });

  it('flags a weaker command when only the word agent is bold', () => {
    const { errors } = validateAiModels([
      file('.claude/commands/check.md', 'haiku', 'Apply **agent** `checker`.'),
      file('.claude/agents/checker.md', 'sonnet'),
    ]);
    assert.match(errors.join('\n'), /runs agent `checker`/);
  });

  it('flags a command that runs an unknown agent', () => {
    const { errors } = validateAiModels([file('.claude/commands/check.md', 'sonnet', 'Apply agent `chekcer`.')]);
    assert.match(errors.join('\n'), /runs unknown agent `chekcer`/);
  });
});
