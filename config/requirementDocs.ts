/**
 * Reads docs/requirements/<KEY>/{requirement,test-proposal}.md for every KEY — the one loader behind
 * `coverage:ac` and `validate:naming`, so both commands see the same requirements and proposals when
 * they apply the "TC belongs to KEY" rule (tests/helpers/coverage/acCoverage.ts → keysOfCase).
 */
import * as fs from 'fs';
import * as path from 'path';

export const REQUIREMENTS_DIR = 'docs/requirements';

export interface RequirementDocs {
  /** requirement.md text; undefined when the file does not exist. */
  requirement?: string;
  /** test-proposal.md text; undefined when the KEY has not been through test-advisor-proposal. */
  proposal?: string;
}

const readIfExists = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined);

/** The documents of one requirement directory. */
export function readRequirementDocs(dir: string): RequirementDocs {
  return {
    requirement: readIfExists(path.join(dir, 'requirement.md')),
    proposal: readIfExists(path.join(dir, 'test-proposal.md')),
  };
}

/** KEY → documents, for every directory under docs/requirements/ (empty when that folder is absent). */
export function loadRequirementDocs(repoRoot: string): Map<string, RequirementDocs> {
  const docs = new Map<string, RequirementDocs>();
  const root = path.join(repoRoot, REQUIREMENTS_DIR);
  if (!fs.existsSync(root)) return docs;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.isDirectory()) docs.set(entry.name, readRequirementDocs(path.join(root, entry.name)));
  }
  return docs;
}
