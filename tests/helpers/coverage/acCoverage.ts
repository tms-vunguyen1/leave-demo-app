/**
 * AC coverage for Test Advisor — docs/specs/test-advisor.md §3–§4.
 *
 * Every number in a coverage report comes from here, never from the AI: which AC are in force,
 * which of them have a Test Case, which approved proposal rows have no TC, and which TC pairs are
 * duplicate *candidates*. The agent only judges what the spec marks "AI" (missing viewpoint
 * types, confirming a duplicate), so rerunning the report gives the same figures.
 *
 * Pure like naming/validation.ts: callers read the files and pass the text in.
 */
import { extractScenarioCases, NamingIssue, ScenarioCase } from '../naming/validation';

export type AcStatus = 'active' | 'derived' | 'removed';

export interface AcEntry {
  id: string;
  status: AcStatus;
}

/** Every `- …` / `1. …` bullet under `## Acceptance Criteria`, in file order; `nested` = indented under another bullet. */
function acSectionBullets(source: string): { text: string; nested: boolean }[] {
  const bullets: { text: string; nested: boolean }[] = [];
  let inSection = false;
  for (const raw of source.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (/^##\s/.test(line)) {
      inSection = /^##\s+Acceptance Criteria\b/.test(line);
      continue;
    }
    const bullet = inSection && /^(\s*)(?:[-*]|\d+\.)\s+(.*)$/.exec(line);
    if (bullet) bullets.push({ text: bullet[2], nested: bullet[1].length > 0 });
  }
  return bullets;
}

const AC_ID = /^(~~)?\s*(AC-\d+)\b([^:]*)/;

/**
 * `## Acceptance Criteria` bullets with an ID (§3.2):
 * `- AC-1: …` active · `- AC-5 [derived]: …` split by the AI from the Description, counted like active · `- ~~AC-3~~ (removed …): …` removed; a numbered `1. AC-1: …` is read the same way.
 * Bullets without an ID are not AC entries — `parseUnidentifiedAcs` lists them.
 */
export function parseRequirementAcs(source: string): AcEntry[] {
  const entries: AcEntry[] = [];
  for (const bullet of acSectionBullets(source)) {
    const match = AC_ID.exec(bullet.text);
    if (!match) continue;
    const status: AcStatus = match[1] ? 'removed' : /\[derived\]/i.test(match[3]) ? 'derived' : 'active';
    entries.push({ id: match[2], status });
  }
  return entries;
}

/**
 * `## Acceptance Criteria` bullets that carry no `AC-n` (written by hand after test-advisor-proposal,
 * or a file not yet through it). They count toward no ratio, so the report must name them rather
 * than let the ratio silently rise. Only top-level bullets count: an indented one details the AC
 * above it. The `No explicit AC field` marker is not an AC.
 */
export function parseUnidentifiedAcs(source: string): string[] {
  return acSectionBullets(source)
    .filter(({ text, nested }) => !nested && !AC_ID.test(text) && !/^["“]?No explicit AC field\b/i.test(text))
    .map(({ text }) => text);
}

export interface ProposalRow {
  id: string;
  approved: boolean;
  /** Struck `~~P-003~~` — dropped from the proposal, never reported even when ticked. */
  removed: boolean;
  description: string;
  /** VP IDs of the `Viewpoint` cell, e.g. `VP-019, VP-020 (Validation)` → ['VP-019', 'VP-020']. */
  viewpoints: string[];
  /** The bracketed Viewpoint Type of that cell (`Validation`); undefined when absent. */
  viewpointType?: string;
  /** AC IDs of the `AC` cell; `—` gives []. */
  acs: string[];
}

export interface ProposalQuestion {
  id: string;
  /** `Trả lời:` holds more than an ellipsis. */
  answered: boolean;
}

export interface ParsedProposal {
  rows: ProposalRow[];
  questions: ProposalQuestion[];
  /** P-xxx → TC IDs from the `P → TC` mapping table; a row with an empty TC cell is absent. */
  mapping: Map<string, string[]>;
}

const cellsOf = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());

/**
 * test-proposal.md (§3.3). Tables are told apart by shape, not by heading, because headings follow the
 * project's language: a proposal row starts `| [ ] | P-001 |`, a mapping row starts `| P-001 | TC-… |`.
 */
export function parseTestProposal(source: string): ParsedProposal {
  const rows: ProposalRow[] = [];
  const questions: ProposalQuestion[] = [];
  const mapping = new Map<string, string[]>();
  for (const line of source.split('\n')) {
    const question = /^\s*[-*]\s+\[[ xX]\]\s+(Q-\d+)\b(.*)$/.exec(line);
    if (question) {
      const answer = /Trả lời:\s*(.*)$/.exec(question[2])?.[1].trim() ?? '';
      questions.push({
        id: question[1],
        answered: !/^(…|\.\.\.)?$/.test(answer),
      });
      continue;
    }
    if (!line.trim().startsWith('|')) continue;
    const cells = cellsOf(line);
    const box = /^\[([ xX])\]$/.exec(cells[0] ?? '');
    const proposal = box && /^(~~)?\s*(P-\d+)\s*(~~)?$/.exec(cells[1] ?? '');
    if (box && proposal) {
      const viewpointCell = cells[4] ?? '';
      rows.push({
        id: proposal[2],
        approved: box[1].toLowerCase() === 'x',
        removed: Boolean(proposal[1]),
        description: cells[3] ?? '',
        viewpoints: viewpointCell.match(/\bVP-\d+\b/g) ?? [],
        viewpointType: /\(([^)]+)\)\s*$/.exec(viewpointCell)?.[1].trim(),
        acs: (cells[5] ?? '').match(/\bAC-\d+\b/g) ?? [],
      });
      continue;
    }
    if (/^P-\d+$/.test(cells[0] ?? '')) {
      const tcs = (cells[1] ?? '').match(/\bTC-[A-Za-z0-9-]+/g);
      if (tcs) mapping.set(cells[0], tcs);
    }
  }
  return { rows, questions, mapping };
}

/** docs/test-viewpoint.md — `| VP-001 | … | Happy Path |` → VP ID → Viewpoint Type. */
export function parseViewpointCatalog(source: string): Map<string, string> {
  const catalog = new Map<string, string>();
  for (const line of source.split('\n')) {
    const cells = cellsOf(line);
    if (line.trim().startsWith('|') && /^VP-\d+$/.test(cells[0] ?? '')) {
      catalog.set(cells[0], cells[cells.length - 1]);
    }
  }
  return catalog;
}

/**
 * KEY a TC ID carries: `TC-HAIJ-123-001` → `HAIJ-123`, `TC-LEAVE-001` → `LEAVE`. Exact, not a prefix
 * test, so KEY `HAIJ` never claims `TC-HAIJ-123-001` (rule: docs/specs/test-advisor.md §4).
 */
export function keyOfCaseId(id: string): string | undefined {
  return /^TC-(.+)-\d{3}$/.exec(id)?.[1];
}

/**
 * The single rule for "TC belongs to KEY" (§4), shared by `coverage:ac` and `validate:naming`:
 * the KEY in its ID, plus every KEY whose test-proposal.md maps a P-xxx row to it.
 */
export function keysOfCase(id: string, proposals: Map<string, ParsedProposal>): string[] {
  const keys = new Set<string>();
  const own = keyOfCaseId(id);
  if (own) keys.add(own);
  for (const [key, proposal] of proposals) {
    for (const tcs of proposal.mapping.values()) {
      if (tcs.includes(id)) keys.add(key);
    }
  }
  return [...keys];
}

export interface ScenarioSource {
  path: string;
  source: string;
}

export interface CoverageCase extends ScenarioCase {
  path: string;
}

export interface MissingProposedCase {
  proposalId: string;
  /** `no-mapping`: approved row has no TC in the mapping table. `tc-not-found`: mapped TC is in no scenario. */
  reason: 'no-mapping' | 'tc-not-found';
  tcId?: string;
}

export interface DuplicateCandidate {
  a: string;
  b: string;
  covers: string[];
  page?: string;
}

export interface CoverageInput {
  key: string;
  /** requirement.md text; undefined when the file does not exist. */
  requirement?: string;
  /** test-proposal.md text; undefined when the KEY has not been through test-advisor-proposal. */
  proposal?: string;
  /** test-proposal.md of every KEY, for the mapping half of the "belongs to KEY" rule. */
  otherProposals?: Map<string, string>;
  scenarios: ScenarioSource[];
}

/** `no-ac-ids`: requirement.md exists but carries no `AC-n` yet (not through test-advisor-proposal). */
export type CoverageStatus = 'ok' | 'no-requirement' | 'no-ac-ids' | 'no-active-ac';

export interface CoverageResult {
  key: string;
  status: CoverageStatus;
  hasProposal: boolean;
  activeAcs: string[];
  /** `[derived]` AC — counted in the ratio like any active AC, listed so QC can check what the AI split out. */
  derivedAcs: string[];
  removedAcs: string[];
  /** AC bullets with no `AC-n` (text) — outside the ratio until test-advisor-proposal gives them an ID. */
  unidentifiedAcs: string[];
  coveredAcs: string[];
  uncoveredAcs: string[];
  /** null unless status is `ok` — never a fake 0% or 100%. */
  ratio: { covered: number; total: number; percent: number } | null;
  missingProposed: MissingProposedCase[];
  duplicateCandidates: DuplicateCandidate[];
  /** TCs of this KEY that have no Covers line (legacy scenarios). */
  casesWithoutCovers: string[];
  /** TCs of this KEY, for the AI part of the report (missing viewpoint types, duplicate check). */
  cases: CoverageCase[];
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((item) => b.includes(item));

export function computeAcCoverage(input: CoverageInput): CoverageResult {
  const { key } = input;
  const proposals = new Map<string, ParsedProposal>();
  for (const [otherKey, text] of input.otherProposals ?? []) proposals.set(otherKey, parseTestProposal(text));
  const proposal = input.proposal === undefined ? undefined : parseTestProposal(input.proposal);
  if (proposal) proposals.set(key, proposal);

  const allCases: CoverageCase[] = input.scenarios.flatMap((file) =>
    extractScenarioCases(file.source).map((tc) => ({ ...tc, path: file.path }))
  );
  const cases = allCases.filter((tc) => keysOfCase(tc.id, proposals).includes(key));

  const acs = input.requirement === undefined ? [] : parseRequirementAcs(input.requirement);
  const idsWith = (status: AcStatus) => acs.filter((ac) => ac.status === status).map((ac) => ac.id);
  // A [derived] AC counts at once (docs/specs/test-advisor.md §3.2); QC strikes a wrong one instead of approving each.
  const activeAcs = acs.filter((ac) => ac.status !== 'removed').map((ac) => ac.id);
  const coveredAcs = activeAcs.filter((ac) => cases.some((tc) => tc.covers.includes(ac)));

  let status: CoverageStatus = 'ok';
  if (input.requirement === undefined) status = 'no-requirement';
  else if (!acs.length) status = 'no-ac-ids';
  else if (!activeAcs.length) status = 'no-active-ac';

  const existing = new Set(allCases.map((tc) => tc.id));
  const missingProposed: MissingProposedCase[] = [];
  for (const row of proposal?.rows ?? []) {
    if (!row.approved || row.removed) continue;
    const tcs = proposal?.mapping.get(row.id);
    if (!tcs) {
      missingProposed.push({ proposalId: row.id, reason: 'no-mapping' });
      continue;
    }
    for (const tcId of tcs.filter((tc) => !existing.has(tc))) {
      missingProposed.push({ proposalId: row.id, reason: 'tc-not-found', tcId });
    }
  }

  // Candidates only — the AI compares Steps/Expected to call it a duplicate or "different data".
  const duplicateCandidates: DuplicateCandidate[] = [];
  const withCovers = cases.filter((tc) => tc.covers.length);
  for (let i = 0; i < withCovers.length; i++) {
    for (let j = i + 1; j < withCovers.length; j++) {
      const [a, b] = [withCovers[i], withCovers[j]];
      const viewpointsMatch = !a.viewpoints.length || !b.viewpoints.length || sameSet(a.viewpoints, b.viewpoints);
      if (sameSet(a.covers, b.covers) && a.page === b.page && viewpointsMatch) {
        duplicateCandidates.push({ a: a.id, b: b.id, covers: a.covers, page: a.page });
      }
    }
  }

  return {
    key,
    status,
    hasProposal: Boolean(proposal),
    activeAcs,
    derivedAcs: idsWith('derived'),
    removedAcs: idsWith('removed'),
    unidentifiedAcs: input.requirement === undefined ? [] : parseUnidentifiedAcs(input.requirement),
    coveredAcs,
    uncoveredAcs: activeAcs.filter((ac) => !coveredAcs.includes(ac)),
    ratio:
      status === 'ok'
        ? {
            covered: coveredAcs.length,
            total: activeAcs.length,
            percent: Math.round((coveredAcs.length / activeAcs.length) * 1000) / 10,
          }
        : null,
    missingProposed,
    duplicateCandidates,
    casesWithoutCovers: cases.filter((tc) => tc.coversRaw === undefined).map((tc) => tc.id),
    cases,
  };
}

/**
 * The one "Bước tiếp" line for coverage:ac and coverage-report.md, derived from the state instead of fixed
 * (docs/specs/test-advisor.md §4). `hasTestCode`: a scenario of this KEY already has its
 * tests/e2e/features/<slug>/<slug>_test.ts — the only input outside the coverage result.
 */
export function nextStep(result: CoverageResult, hasTestCode: boolean): string {
  if (result.status === 'no-requirement') {
    return 'tạo requirement.md (skill redmine-requirement-reader, hoặc QC viết tay), rồi chạy **test-advisor**.';
  }
  if (result.status === 'no-ac-ids' || result.unidentifiedAcs.length) return 'chạy **test-advisor** để gán AC-ID.';
  if (!result.cases.length) return 'chạy **test-advisor** để đề xuất TC và sinh scenario.';
  if (result.casesWithoutCovers.length) {
    // test-advisor leaves a TC whose AC is unclear without Covers; once it has run (proposal exists), only QC can fill it.
    return result.hasProposal
      ? 'QC gán Covers bằng tay (`AC-n` hoặc `—`) cho TC mà test-advisor không xác định được AC, rồi chạy lại **coverage:ac**.'
      : 'chạy **test-advisor** để gán Covers cho TC chưa có.';
  }
  if (result.missingProposed.length) {
    // Approved proposal rows without a TC: test-advisor (branch B) appends them itself.
    return 'QC review test-proposal.md (bỏ tick/gạch hàng, trả lời Q-xx), rồi chạy lại **test-advisor** để thêm TC cho các hàng đã duyệt mà chưa có TC.';
  }
  if (result.uncoveredAcs.length) {
    return 'bổ sung TC còn thiếu qua **sync-scenario** → **apply-scenario-sync**.';
  }
  if (!hasTestCode) return 'chạy **generate-spec** để sinh code test cho scenario.';
  return 'chạy **check-coverage** để so scenario với code test.';
}

export interface TraceabilityContext {
  /** KEY → AC entries of docs/requirements/<KEY>/requirement.md (only KEYs whose file exists). */
  requirements: Map<string, AcEntry[]>;
  /** KEY → test-proposal.md, for the mapping half of the "belongs to KEY" rule. */
  proposals: Map<string, ParsedProposal>;
  /** VP IDs of docs/test-viewpoint.md; undefined skips the Viewpoint check (catalog absent). */
  viewpointIds?: Set<string>;
}

/**
 * The Covers / Viewpoint part of `validate:naming` (docs/specs/test-advisor.md §5). Errors only for
 * an ID that cannot exist — AC-n absent from the TC's requirement.md, VP-n absent from the catalog.
 * Everything a legacy or requirement-less project hits is a warning, so `validate:spec` never blocks
 * a project that does not commit docs/requirements/.
 */
export function checkScenarioTraceability(
  scenarioFiles: ScenarioSource[],
  context: TraceabilityContext
): { errors: NamingIssue[]; warnings: NamingIssue[] } {
  const errors: NamingIssue[] = [];
  const warnings: NamingIssue[] = [];

  for (const file of scenarioFiles) {
    const reportedMissingKeys = new Set<string>();
    for (const tc of extractScenarioCases(file.source)) {
      const error = (message: string) => errors.push({ file: file.path, message: `${tc.id}: ${message}` });
      const warn = (message: string) => warnings.push({ file: file.path, message: `${tc.id}: ${message}` });

      for (const vp of tc.viewpoints) {
        if (context.viewpointIds && !context.viewpointIds.has(vp)) {
          error(`Viewpoint ${vp} is not in docs/test-viewpoint.md`);
        }
      }

      if (tc.coversRaw === undefined) {
        warn('has no **Covers:** line — it counts toward no AC (write AC-n, or "—" when it comes from no AC)');
        continue;
      }
      if (!tc.covers.length) {
        if (!/^[—-]$/.test(tc.coversRaw)) warn(`**Covers:** "${tc.coversRaw}" names no AC-n — write AC-n or "—"`);
        continue;
      }

      const keys = keysOfCase(tc.id, context.proposals);
      // A requirement.md with no AC-n at all predates Test Advisor (legacy flow): it is no AC source
      // yet, so Covers is only warned about — the same backward-compatible path as a missing file.
      const sources = keys.filter((key) => context.requirements.get(key)?.length);
      if (!sources.length) {
        const missing = keys.join(', ') || '(none)';
        if (!reportedMissingKeys.has(missing)) {
          reportedMissingKeys.add(missing);
          const path = `docs/requirements/${keys[0] ?? '<KEY>'}/requirement.md`;
          warn(
            keys.some((key) => context.requirements.has(key))
              ? `no AC source — ${path} has no AC-n IDs yet (run test-advisor-proposal), Covers not checked`
              : `no AC source — ${path} not found, Covers not checked`
          );
        }
        continue;
      }
      const known = sources.flatMap((key) => context.requirements.get(key) ?? []);
      for (const ac of tc.covers) {
        const entry = known.find((item) => item.id === ac);
        if (!entry) {
          error(`Covers ${ac}, which is not in ${sources.map((key) => `docs/requirements/${key}/requirement.md`).join(' or ')}`);
        } else if (entry.status === 'removed') {
          warn(`Covers ${ac}, which is struck out of the requirement — it no longer counts`);
        }
      }
    }
  }
  return { errors, warnings };
}

/**
 * The test-proposal.md part of `validate:naming` (rule requirement-scenario-convention.md →
 * test-proposal.md), so the AI that wrote the file can fix it before scenarios are generated.
 * Errors: an AC or VP that does not exist, a Viewpoint cell without its type or mixing types.
 * Warnings: a live row citing a struck AC, a ticked row still waiting on an unanswered question.
 */
export function checkTestProposal(
  file: string,
  proposal: ParsedProposal,
  acs: AcEntry[] | undefined,
  catalog: Map<string, string> | undefined
): { errors: NamingIssue[]; warnings: NamingIssue[] } {
  const errors: NamingIssue[] = [];
  const warnings: NamingIssue[] = [];
  const answered = new Set(proposal.questions.filter((q) => q.answered).map((q) => q.id));

  for (const row of proposal.rows.filter((item) => !item.removed)) {
    const error = (message: string) => errors.push({ file, message: `${row.id}: ${message}` });
    const warn = (message: string) => warnings.push({ file, message: `${row.id}: ${message}` });

    // Without AC IDs the requirement predates Test Advisor — nothing to check the AC cell against.
    if (acs?.length) {
      for (const ac of row.acs) {
        const entry = acs.find((item) => item.id === ac);
        if (!entry) error(`AC ${ac} is not in requirement.md`);
        else if (entry.status === 'removed') warn(`AC ${ac} is struck out of requirement.md — strike this row or re-point it`);
      }
    }

    if (catalog && row.viewpoints.length) {
      if (!row.viewpointType) error('Viewpoint cell has no "(<Viewpoint Type>)" after its VP IDs');
      for (const vp of row.viewpoints) {
        const type = catalog.get(vp);
        if (!type) error(`Viewpoint ${vp} is not in docs/test-viewpoint.md`);
        else if (row.viewpointType && type.toLowerCase() !== row.viewpointType.toLowerCase()) {
          error(`${vp} is ${type} in the catalog, not ${row.viewpointType} — one row holds one Viewpoint Type`);
        }
      }
    }

    if (row.approved) {
      for (const [, q] of row.description.matchAll(/chờ (Q-\d+)/g)) {
        if (!answered.has(q)) warn(`ticked [x] but still waits on ${q}, which has no answer`);
      }
    }
  }
  return { errors, warnings };
}
