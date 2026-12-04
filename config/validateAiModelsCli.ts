/**
 * `npm run validate:ai-models` — every `.claude/` agent, command and skill pins an allowed model.
 * Part of `validate:spec`. Rules (`.claude/rules/`) are context, not executors, so they carry no model.
 */
import * as fs from 'fs';
import * as path from 'path';

import { AiFile, validateAiModels } from './aiModelValidation';

const REPO_ROOT = path.resolve(__dirname, '..');

const read = (relative: string): AiFile => ({
  path: relative,
  source: fs.readFileSync(path.join(REPO_ROOT, relative), 'utf8'),
});

const list = (dir: string, pick: (entry: fs.Dirent) => string | undefined): string[] => {
  const absolute = path.join(REPO_ROOT, dir);
  if (!fs.existsSync(absolute)) return [];
  return fs
    .readdirSync(absolute, { withFileTypes: true })
    .map(pick)
    .filter((p): p is string => !!p && fs.existsSync(path.join(REPO_ROOT, p)))
    .sort();
};

const md = (dir: string) => list(dir, (e) => (e.isFile() && e.name.endsWith('.md') ? `${dir}/${e.name}` : undefined));

const files = [
  ...md('.claude/agents'),
  ...md('.claude/commands'),
  ...list('.claude/skills', (e) => (e.isDirectory() ? `.claude/skills/${e.name}/SKILL.md` : undefined)),
].map(read);

const { errors, checked } = validateAiModels(files);

if (errors.length) {
  console.error('AI model assignment errors (docs/AI-CONFIG.md#model-cho-agent-command-skill):');
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`validate:ai-models OK — ${checked} agent/command/skill file(s)`);
