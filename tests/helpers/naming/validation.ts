/**
 * Naming convention checks for `npm run validate:naming` — see docs/test-naming-convention.md.
 *
 * Why a dedicated check: the convention requires the Feature title to match the scenario markdown
 * byte for byte, and it mandates two characters nobody has on their keyboard — middle dot U+00B7
 * and em dash U+2014. ESLint and tsc see `Feature('Role: admin - Orders - List')` as a perfectly
 * valid string, so a lookalike character passes every existing gate and only shows up as a
 * duplicated branch in the Allure Suites tree, which is exactly what the convention exists to stop.
 *
 * This module is pure: the CLI reads files and hands the text in. That keeps it unit-testable
 * without a fixture tree on disk.
 */

/** Middle dot, between scope and module. */
export const DOT = '·';
/** Em dash, before the screen/flow part. */
export const DASH = '—';

/** Characters that look like DOT/DASH in an editor but are different bytes. */
const LOOKALIKES: Record<string, string> = {
  '•': 'bullet U+2022',
  '‧': 'hyphenation point U+2027',
  '∙': 'bullet operator U+2219',
  '⋅': 'dot operator U+22C5',
  '・': 'katakana middle dot U+30FB',
  '–': 'en dash U+2013',
  '―': 'horizontal bar U+2015',
  '−': 'minus sign U+2212',
  '─': 'box drawings light horizontal U+2500',
};

const TC_ID = /^TC-[A-Z0-9]+(?:-[A-Z0-9]+)*-\d{3}$/;

/** auth.roles key: lowercase kebab-case, because it doubles as the slug scope. */
const ROLE_KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface NamingIssue {
  /** File the reader should open — repo-relative. */
  file: string;
  message: string;
}

export interface NamingResult {
  errors: NamingIssue[];
  warnings: NamingIssue[];
  /** Test files that were parsed, for the CLI's summary line. */
  checkedTests: number;
  checkedScenarios: number;
}

export interface TestFileInput {
  /** Repo-relative path, e.g. `tests/e2e/features/admin-orders/admin-orders_test.ts`. */
  path: string;
  source: string;
}

export interface ScenarioFileInput {
  /** Repo-relative path, e.g. `docs/scenarios/admin-orders.md`. */
  path: string;
  source: string;
}

export interface NamingInput {
  testFiles: TestFileInput[];
  scenarioFiles: ScenarioFileInput[];
  /** Keys of project.config.yaml → auth.roles. Empty disables the role-exists check. */
  knownRoles: string[];
}

export interface ParsedFeature {
  scope: 'Common' | 'API' | 'Role';
  roleKey?: string;
  module: string;
  screen: string;
}

function describeLookalikes(value: string): string[] {
  const found = new Set<string>();
  for (const char of value) {
    if (LOOKALIKES[char]) {
      found.add(`"${char}" (${LOOKALIKES[char]})`);
    }
  }
  return [...found];
}

/**
 * Parse a Feature title against `{Common | Role: <roleKey> | API} · {Module} — {Screen or flow}`.
 * Returns the parts, or the reasons it does not conform.
 */
export function parseFeatureTitle(raw: string): { feature?: ParsedFeature; errors: string[] } {
  const errors: string[] = [];

  if (raw !== raw.trim()) {
    errors.push('has leading or trailing whitespace — invisible in an editor, but it breaks the byte-for-byte match');
  }
  const title = raw.trim();

  if (!title) {
    return { errors: ['is empty'] };
  }

  if (title.includes('${')) {
    // A computed title cannot be compared with the scenario markdown, and Allure would group by
    // whatever the variable held at run time. The convention needs a literal.
    return {
      errors: [
        'is built from a template expression — the Feature title must be a literal string so it can match the scenario markdown and group consistently in Allure',
      ],
    };
  }

  const lookalikes = describeLookalikes(title);
  if (lookalikes.length) {
    errors.push(
      `uses ${lookalikes.join(', ')} — the separators must be middle dot "${DOT}" (U+00B7) and em dash "${DASH}" (U+2014)`
    );
  }

  const dotIndex = title.indexOf(` ${DOT} `);
  if (dotIndex < 0) {
    errors.push(`is missing " ${DOT} " (space + middle dot U+00B7 + space) between scope and module`);
  }
  const dashIndex = title.indexOf(` ${DASH} `);
  if (dashIndex < 0) {
    errors.push(`is missing " ${DASH} " (space + em dash U+2014 + space) before the screen/flow part`);
  }
  if (dotIndex < 0 || dashIndex < 0) {
    return { errors };
  }
  if (dashIndex < dotIndex) {
    errors.push(`puts "${DASH}" before "${DOT}" — order is {Scope} ${DOT} {Module} ${DASH} {Screen}`);
    return { errors };
  }

  const scopeLabel = title.slice(0, dotIndex);
  const module = title.slice(dotIndex + 3, dashIndex);
  const screen = title.slice(dashIndex + 3);

  let feature: ParsedFeature | undefined;
  if (scopeLabel === 'Common') {
    feature = { scope: 'Common', module, screen };
  } else if (scopeLabel === 'API') {
    feature = { scope: 'API', module, screen };
  } else if (scopeLabel.startsWith('Role: ')) {
    const roleKey = scopeLabel.slice('Role: '.length);
    if (!roleKey) {
      errors.push('has an empty roleKey after "Role: "');
    }
    feature = { scope: 'Role', roleKey, module, screen };
  } else {
    errors.push(`starts with "${scopeLabel}" — the scope label must be "Common", "API" or "Role: <roleKey>"`);
  }

  if (!module.trim()) {
    errors.push('has an empty module between the separators');
  }
  if (!screen.trim()) {
    errors.push(`has nothing after "${DASH}" — name the screen or flow`);
  }

  return { feature, errors };
}

/**
 * Drop comment lines so a commented-out `Feature()` or `Scenario()` is not read as real code —
 * a stale name left behind in a comment is common and must not fail a run.
 *
 * Only comments that own their line are removed, never a trailing `// …` after code: stripping
 * those would have to tell a comment apart from `'https://…'` inside a string, which needs a real
 * tokenizer. A `Feature(` hidden after code on the same line is the one case this still misreads.
 */
export function stripComments(source: string): string {
  const out: string[] = [];
  let inBlock = false;

  for (const line of source.split('\n')) {
    if (inBlock) {
      const end = line.indexOf('*/');
      if (end < 0) {
        out.push('');
        continue;
      }
      inBlock = false;
      out.push(line.slice(end + 2));
      continue;
    }

    const trimmed = line.trimStart();
    if (trimmed.startsWith('//')) {
      out.push('');
      continue;
    }
    if (trimmed.startsWith('/*')) {
      const end = line.indexOf('*/');
      if (end < 0) {
        inBlock = true;
        out.push('');
        continue;
      }
      out.push(line.slice(end + 2));
      continue;
    }
    out.push(line);
  }

  return out.join('\n');
}

/** `Feature('…')` / `Feature("…")` — CodeceptJS allows only one per file. */
export function extractFeatureTitles(source: string): string[] {
  const titles: string[] = [];
  const pattern = /\bFeature\s*\(\s*(['"`])([\s\S]*?)\1/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(stripComments(source))) !== null) {
    titles.push(match[2]);
  }
  return titles;
}

/**
 * Tags chained onto `Feature(…)`. CodeceptJS applies these to every Scenario in the file, so a
 * scenario that carries no tag of its own still inherits them.
 */
export function extractFeatureTags(source: string): string[] {
  const code = stripComments(source);
  const featureAt = /\bFeature\s*\(/.exec(code);
  if (!featureAt) return [];

  const firstScenario = /\bScenario(?:\.\w+)?\s*\(/.exec(code);
  const end = firstScenario ? firstScenario.index : code.length;
  const block = code.slice(featureAt.index, end);

  const tags: string[] = [];
  const pattern = /\.tag\s*\(\s*(['"`])([\s\S]*?)\1/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(block)) !== null) {
    tags.push(match[2]);
  }
  return tags;
}

export interface ExtractedScenario {
  title: string;
  tags: string[];
}

/**
 * `Scenario('title', …)` plus the `.tag('@x')` calls chained onto it. Tags are collected from the
 * text up to the next Scenario, which is where CodeceptJS's own chaining puts them.
 */
export function extractScenarios(source: string): ExtractedScenario[] {
  const code = stripComments(source);
  const starts: { index: number; title: string; afterTitle: number }[] = [];
  const pattern = /\bScenario(?:\.\w+)?\s*\(\s*(['"`])([\s\S]*?)\1/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(code)) !== null) {
    starts.push({ index: match.index, title: match[2], afterTitle: match.index + match[0].length });
  }

  return starts.map((start, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].index : code.length;
    const block = code.slice(start.afterTitle, end);
    const tags: string[] = [];
    const tagPattern = /\.tag\s*\(\s*(['"`])([\s\S]*?)\1/g;
    let tagMatch: RegExpExecArray | null;
    while ((tagMatch = tagPattern.exec(block)) !== null) {
      tags.push(tagMatch[2]);
    }
    return { title: start.title, tags };
  });
}

/**
 * The `## Feature:` line of a scenario markdown file, as written after the prefix.
 *
 * Trailing whitespace is stripped on purpose: it is invisible in an editor and harmless to the
 * Allure label (the string in the code is what Allure reads), so blocking a QC on it would be
 * noise. `featureLineHasTrailingWhitespace` reports it as a warning instead.
 */
export function extractScenarioFeature(source: string): string | undefined {
  const line = featureLine(source);
  if (line === undefined) return undefined;
  return line
    .slice('## Feature:'.length)
    .replace(/[ \t]+$/, '')
    .replace(/^ /, '');
}

function featureLine(source: string): string | undefined {
  for (const raw of source.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (line.startsWith('## Feature:')) {
      return line;
    }
  }
  return undefined;
}

/** True when the `## Feature:` line ends in spaces or tabs — worth cleaning, not worth failing. */
export function featureLineHasTrailingWhitespace(source: string): boolean {
  const line = featureLine(source);
  return line !== undefined && /[ \t]$/.test(line);
}

/** `### Test Case: TC-… <title>` IDs, in file order. */
export function extractScenarioCaseIds(source: string): string[] {
  return extractScenarioCases(source).map((tc) => tc.id);
}

/** One `### Test Case` block with the traceability lines Test Advisor reads (docs/specs/test-advisor.md §3.4). */
export interface ScenarioCase {
  id: string;
  /** The `## Page:` in force where the case sits; undefined when the file has none above it. */
  page?: string;
  /** Text after `**Covers:**`, trimmed; undefined when the case has no Covers line. */
  coversRaw?: string;
  /** AC IDs in the Covers line. `**Covers:** —` gives [] — a case that counts toward no AC. */
  covers: string[];
  /** VP IDs in the optional `**Viewpoint:**` line, e.g. `VP-019, VP-020 (Validation)`. */
  viewpoints: string[];
}

const idsIn = (text: string, prefix: 'AC' | 'VP') => text.match(new RegExp(`\\b${prefix}-\\d+\\b`, 'g')) ?? [];

/** Every `### Test Case` in file order, with its Page, Covers and Viewpoint lines. */
export function extractScenarioCases(source: string): ScenarioCase[] {
  const cases: ScenarioCase[] = [];
  let page: string | undefined;
  let current: ScenarioCase | undefined;

  for (const raw of source.split('\n')) {
    const line = raw.replace(/\r$/, '');
    const caseMatch = /^###\s+Test Case:\s*(TC-[A-Za-z0-9-]+)/.exec(line);
    if (caseMatch) {
      current = { id: caseMatch[1], page, covers: [], viewpoints: [] };
      cases.push(current);
      continue;
    }
    if (/^##\s/.test(line)) {
      // Any other heading (`## Page:`, `## ⚠️ Implementation Mismatches`, …) closes the case.
      current = undefined;
      if (line.startsWith('## Page:')) page = line.slice('## Page:'.length).trim();
      continue;
    }
    if (!current) continue;

    const meta = /^\*\*(Covers|Viewpoint):\*\*(.*)$/.exec(line.trim());
    if (meta?.[1] === 'Covers') {
      current.coversRaw = meta[2].trim();
      current.covers = idsIn(meta[2], 'AC');
    } else if (meta?.[1] === 'Viewpoint') {
      current.viewpoints = idsIn(meta[2], 'VP');
    }
  }
  return cases;
}

function slugOf(testPath: string): { slug: string; expectedFile: string } {
  const segments = testPath.split('/');
  const slug = segments[segments.length - 2] ?? '';
  return { slug, expectedFile: `${slug}_test.ts` };
}

/**
 * A slug carries its scope: `{common|api|<roleKey>}-{module}` (docs/test-naming-convention.md §1).
 * Without it the folder name drifts from the Feature title's ScopeLabel, so the Allure Suites tree
 * stops lining up with the directory tree — the one thing this convention exists to keep aligned.
 * With no role declared (`auth.roles: {}`), only `common` and `api` are valid scopes.
 */
function slugScopeError(slug: string, knownRoles: string[]): string | undefined {
  const scopes = ['common', 'api', ...knownRoles];
  if (scopes.some((scope) => slug.startsWith(`${scope}-`) && slug.length > scope.length + 1)) {
    return undefined;
  }

  return (
    `"${slug}" has no scope prefix — expected {scope}-{module}, where scope is ` +
    `"common", "api" or a role from auth.roles (${knownRoles.join(', ') || 'none declared'})`
  );
}

export function validateNaming(input: NamingInput): NamingResult {
  const errors: NamingIssue[] = [];
  const warnings: NamingIssue[] = [];
  const { knownRoles } = input;

  const scenarioByPath = new Map(input.scenarioFiles.map((file) => [file.path, file]));
  const scenarioPathsUsed = new Set<string>();
  // One bad slug is one mistake, even when a stray second test file in the folder repeats it.
  const slugScopeReported = new Set<string>();
  // Which scenario file(s) claim each Test Case ID — a cross-file duplicate is resolved after
  // every file has been read, so the error can name the file that used the ID first.
  const idOwners = new Map<string, string[]>();

  // The roleKey is reused verbatim as the slug scope, the `@role-<roleKey>` tag and `Role: <roleKey>`,
  // so it must already be a valid kebab-case slug segment.
  for (const role of knownRoles) {
    if (!ROLE_KEY.test(role)) {
      errors.push({
        file: 'project.config.yaml',
        message: `auth.roles key "${role}" must be lowercase kebab-case (e.g. "admin-staff") — it is reused as the slug scope`,
      });
    }
  }

  for (const testFile of input.testFiles) {
    const at = (message: string) => errors.push({ file: testFile.path, message });
    const warn = (message: string) => warnings.push({ file: testFile.path, message });
    const { slug, expectedFile } = slugOf(testFile.path);
    const fileName = testFile.path.split('/').pop() ?? '';

    if (fileName !== expectedFile) {
      at(`file name must be "${expectedFile}" to match its folder "${slug}"`);
    }

    const slugScopeIssue = slugScopeError(slug, knownRoles);
    if (slugScopeIssue && !slugScopeReported.has(slug)) {
      slugScopeReported.add(slug);
      at(`feature folder ${slugScopeIssue}`);
    }

    const titles = extractFeatureTitles(testFile.source);
    if (!titles.length) {
      at('has no Feature(…) — every test file declares exactly one');
    } else if (titles.length > 1) {
      at(`declares ${titles.length} Feature(…) calls — exactly one per file`);
    }

    const featureTitle = titles[0];
    if (featureTitle !== undefined) {
      const { feature, errors: featureErrors } = parseFeatureTitle(featureTitle);
      for (const message of featureErrors) {
        at(`Feature title "${featureTitle}" ${message}`);
      }

      if (feature?.scope === 'Role' && feature.roleKey && knownRoles.length && !knownRoles.includes(feature.roleKey)) {
        at(
          `Feature title uses role "${feature.roleKey}", which is not declared under auth.roles in project.config.yaml (declared: ${knownRoles.join(', ') || 'none'})`
        );
      }

      // The scenario markdown is the other half of the byte-for-byte contract.
      const scenarioPath = `docs/scenarios/${slug}.md`;
      const scenario = scenarioByPath.get(scenarioPath);
      if (!scenario) {
        warn(`has no scenario markdown at ${scenarioPath} — nothing to cross-check the Feature title against`);
      } else {
        scenarioPathsUsed.add(scenarioPath);
        const scenarioFeature = extractScenarioFeature(scenario.source);
        // A missing `## Feature:` line is reported by the scenario loop below.
        if (scenarioFeature !== undefined && scenarioFeature !== featureTitle) {
          at(
            `Feature title does not match ${scenarioPath} byte for byte:\n` +
              `      code:     ${JSON.stringify(featureTitle)}\n` +
              `      scenario: ${JSON.stringify(scenarioFeature)}`
          );
        }
      }

      const scenarios = extractScenarios(testFile.source);
      const featureTags = extractFeatureTags(testFile.source);
      if (!scenarios.length) {
        warn('declares no Scenario(…)');
      }
      for (const { title, tags: ownTags } of scenarios) {
        // A tag on Feature() reaches every Scenario in the file.
        const tags = [...featureTags, ...ownTags];
        const idMatch = /^(TC-[A-Za-z0-9-]+):\s/.exec(title);
        if (!idMatch) {
          at(`Scenario title "${title}" must start with "TC-<ID>: " (ID, colon, space)`);
        } else if (!TC_ID.test(idMatch[1])) {
          at(
            `Scenario "${title}" uses ID "${idMatch[1]}" — expected TC-<MODULE>-NNN or TC-<ISSUE-KEY>-NNN, uppercase, NNN = 3 digits`
          );
        }

        if (!tags.includes(`@${slug}`)) {
          at(`Scenario "${title}" is missing the feature tag .tag('@${slug}') (same as its folder name)`);
        }
        if (feature?.scope === 'Role' && feature.roleKey && !tags.includes(`@role-${feature.roleKey}`)) {
          at(`Scenario "${title}" is scoped to "Role: ${feature.roleKey}" but has no .tag('@role-${feature.roleKey}')`);
        }
      }
    }
  }

  for (const scenario of input.scenarioFiles) {
    const at = (message: string) => errors.push({ file: scenario.path, message });

    const featureTitle = extractScenarioFeature(scenario.source);
    if (featureTitle === undefined) {
      at('has no "## Feature:" line');
    } else {
      for (const message of parseFeatureTitle(featureTitle).errors) {
        at(`"## Feature:" title "${featureTitle}" ${message}`);
      }
    }

    if (featureLineHasTrailingWhitespace(scenario.source)) {
      warnings.push({ file: scenario.path, message: 'the "## Feature:" line ends in whitespace — trim it' });
    }

    const scenarioSlug = (scenario.path.split('/').pop() ?? '').replace(/\.md$/, '');
    const scenarioSlugIssue = slugScopeError(scenarioSlug, knownRoles);
    if (scenarioSlugIssue && !slugScopeReported.has(scenarioSlug)) {
      slugScopeReported.add(scenarioSlug);
      at(`file name ${scenarioSlugIssue}`);
    }

    const ids = extractScenarioCaseIds(scenario.source);
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) {
        at(`repeats Test Case ID ${id} — IDs are unique within a file`);
      } else {
        seen.add(id);
        idOwners.set(id, [...(idOwners.get(id) ?? []), scenario.path]);
      }
      if (!TC_ID.test(id)) {
        at(`Test Case ID "${id}" — expected TC-<MODULE>-NNN or TC-<ISSUE-KEY>-NNN, uppercase, NNN = 3 digits`);
      }
    }

    if (!scenarioPathsUsed.has(scenario.path)) {
      warnings.push({
        file: scenario.path,
        message: 'has no test file yet (expected tests/e2e/features/<slug>/<slug>_test.ts)',
      });
    }
  }

  // An ID reused in a second feature file breaks traceability in both directions: `@TC-AUTH-001`
  // now points a reviewer at two cases, and a TMS import silently keeps whichever it saw last.
  for (const [id, owners] of idOwners) {
    if (owners.length < 2) {
      continue;
    }
    const [first, ...rest] = owners;
    for (const owner of rest) {
      errors.push({
        file: owner,
        message: `Test Case ID ${id} is already used in ${first} — IDs are unique across docs/scenarios/`,
      });
    }
  }

  return {
    errors,
    warnings,
    checkedTests: input.testFiles.length,
    checkedScenarios: input.scenarioFiles.length,
  };
}
