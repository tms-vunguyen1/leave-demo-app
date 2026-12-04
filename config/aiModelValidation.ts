/**
 * Model assignment checks for `npm run validate:ai-models` — every agent, command and skill under
 * `.claude/` must pin `model:` to an allowed alias, so nothing silently inherits the session model
 * (which may be a more expensive one).
 *
 * How Claude Code applies the field (docs + verified live on 2.1.333):
 * - Command / skill: only for the turn the user types `/name`; the next turn returns to the session
 *   model. When Claude loads a skill on its own mid-turn, the session keeps its model.
 * - Agent: applies when spawned through the Agent tool.
 * So the only cross-reference worth checking: a command that "applies agent X" runs X inline in the
 * command's own turn, so the command must be at least as strong as X.
 *
 * Pure module: the CLI reads files and hands the text in.
 */
/** Allowed aliases, weakest first — the index is the rank. */
export const ALLOWED_MODELS = ['haiku', 'sonnet'] as const;

export type AiFileKind = 'agent' | 'command' | 'skill';

export interface AiFile {
  path: string;
  source: string;
}

interface Entry {
  kind: AiFileKind;
  name: string;
  path: string;
  model?: string;
  body: string;
}

/** Explicit phrasing only (`agent \`x\``, `agent **\`x\`**`, `**agent** \`x\``), not bare backticked names. */
const AGENT_REF = /\bagent\*{0,2}\s+\*{0,2}`([a-z0-9-]+)`/gi;

export function classify(path: string): { kind: AiFileKind; name: string } | undefined {
  const skill = /\.claude\/skills\/([^/]+)\/SKILL\.md$/.exec(path);
  if (skill) return { kind: 'skill', name: skill[1] };
  const other = /\.claude\/(agents|commands)\/([^/]+)\.md$/.exec(path);
  if (other) return { kind: other[1] === 'agents' ? 'agent' : 'command', name: other[2] };
  return undefined;
}

function toEntry(file: AiFile): Entry | undefined {
  const id = classify(file.path);
  if (!id) return undefined;
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(file.source);
  // Line-based on purpose: existing descriptions hold unquoted `: ` that Claude Code accepts but a
  // strict YAML parser rejects, and only the top-level `model:` key matters here.
  const model = match && /^model:[ \t]*['"]?([^'"\s#]+)/m.exec(match[1]);
  return {
    ...id,
    path: file.path,
    model: model ? model[1] : undefined,
    body: match ? file.source.slice(match[0].length) : file.source,
  };
}

const rank = (model: string) => (ALLOWED_MODELS as readonly string[]).indexOf(model);

export function validateAiModels(files: AiFile[]): { errors: string[]; checked: number } {
  const entries = files.map(toEntry).filter((e): e is Entry => !!e);
  const agents = new Map(entries.filter((e) => e.kind === 'agent').map((e) => [e.name, e]));
  const errors: string[] = [];

  for (const e of entries) {
    if (!e.model) {
      errors.push(`${e.path}: missing \`model:\` in frontmatter (allowed: ${ALLOWED_MODELS.join(', ')})`);
    } else if (rank(e.model) < 0) {
      errors.push(`${e.path}: model "${e.model}" not allowed (allowed: ${ALLOWED_MODELS.join(', ')})`);
    }
  }

  for (const command of entries) {
    if (command.kind !== 'command' || !command.model || rank(command.model) < 0) continue;
    for (const [, name] of command.body.matchAll(AGENT_REF)) {
      const agent = agents.get(name);
      if (!agent) {
        errors.push(`${command.path}: runs unknown agent \`${name}\` (no .claude/agents/${name}.md)`);
        continue;
      }
      if (!agent.model || rank(agent.model) < 0) continue;
      if (rank(command.model) < rank(agent.model)) {
        errors.push(
          `${command.path} (${command.model}) runs agent \`${name}\` (${agent.model}) inline — raise the command to ${agent.model}`
        );
      }
    }
  }

  return { errors, checked: entries.length };
}
