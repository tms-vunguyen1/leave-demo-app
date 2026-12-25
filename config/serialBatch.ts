import { normalizeRoleAccounts } from '../tests/helpers/auth/accounts';

import { loadProjectConfig } from './loadProjectConfig';
import { normalizeTag, tagPattern } from './tagMatch';

import type { AccountRuleConfig, ProjectConfig } from './loadProjectConfig';

/**
 * The serial batch: tests that must not run in parallel. A test belongs to it when
 *  - its role is `exclusive: true`,
 *  - it matches a rule of `auth.accountRules` (by TC id, feature folder or role), or
 *  - its TC id is listed in `e2e.serialTestCases`.
 * All of it is read from tags the tests already carry (`@role-<roleKey>`, `@TC-<ID>` and the feature
 * folder's `@<slug>` tag), so no new tag exists. Batch 1 (`parallel`) leaves these tests out; batch 2
 * (`serial`) runs only them, with one worker.
 */
export type Batch = 'parallel' | 'serial';

/** `E2E_BATCH=parallel|serial`; unset means "everything", as before. */
export function readBatch(env: NodeJS.ProcessEnv = process.env): Batch | undefined {
  const raw = env.E2E_BATCH?.trim();
  if (!raw) return undefined;
  if (raw !== 'parallel' && raw !== 'serial') {
    throw new Error(`E2E_BATCH must be "parallel" or "serial", got "${raw}".`);
  }
  return raw;
}

function ruleTags(rule: AccountRuleConfig): string[] {
  const { tc, folder, role } = rule.match ?? {};
  return [
    ...(tc ?? []).map(normalizeTag),
    ...(folder ? [normalizeTag(folder)] : []),
    ...(role ? [normalizeTag(`role-${role}`)] : []),
  ];
}

/** Tags that put a test in the serial batch, deduplicated. */
export function serialTags(config: ProjectConfig): string[] {
  const exclusiveRoles = Object.entries(config.auth.roles ?? {})
    .filter(([, role]) => role.exclusive)
    .map(([key]) => normalizeTag(`role-${key}`));
  const rules = (config.auth.accountRules ?? []).flatMap(ruleTags);
  const cases = (config.e2e?.serialTestCases ?? []).map(normalizeTag);
  return [...new Set([...exclusiveRoles, ...rules, ...cases])];
}

export function isSerialTest(tags: string[], config: ProjectConfig): boolean {
  const serial = new Set(serialTags(config));
  return tags.some((tag) => serial.has(normalizeTag(tag)));
}

export function ruleMatches(rule: AccountRuleConfig, tags: string[]): boolean {
  const have = new Set(tags.map(normalizeTag));
  return ruleTags(rule).some((tag) => have.has(tag));
}

/** First rule that pins `roleKey` for a test carrying `tags`. */
export function findAccountRule(
  roleKey: string,
  tags: string[],
  rules: AccountRuleConfig[] = []
): AccountRuleConfig | undefined {
  return rules.find((rule) => rule.role === roleKey && ruleMatches(rule, tags));
}

/**
 * Narrow a run's grep to one batch. `parallel` drops the serial tests, `serial` keeps only them.
 * With nothing configured as serial, `parallel` is the original grep (the run is unchanged) and
 * `serial` matches nothing. No batch: the grep is returned as it was.
 */
export function applyBatch(
  base: RegExp | undefined,
  batch: Batch | undefined,
  config: ProjectConfig
): RegExp | undefined {
  if (!batch) return base;
  const tags = serialTags(config);
  let lookahead: string;
  if (batch === 'parallel') {
    if (tags.length === 0) return base;
    lookahead = `(?!.*(?:${tags.map(tagPattern).join('|')}))`;
  } else {
    lookahead = tags.length === 0 ? '(?!)' : `(?=.*(?:${tags.map(tagPattern).join('|')}))`;
  }
  if (!base) return new RegExp(`^${lookahead}`);
  return new RegExp(`^${lookahead}${base.source.replace(/^\^/, '')}`, base.flags);
}

export function applyBatchFromEnv(
  base: RegExp | undefined,
  config: ProjectConfig = loadProjectConfig()
): RegExp | undefined {
  return applyBatch(base, readBatch(), config);
}

/** Shape of `auth.accountRules`, `e2e.serialTestCases` and the roles they name. Names only, no values. */
export function validateBatchConfig(config: ProjectConfig): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const roles = config.auth.roles ?? {};
  const rules = config.auth.accountRules;

  if (rules !== undefined && !Array.isArray(rules)) {
    errors.push('auth.accountRules must be a list.');
  } else {
    (rules ?? []).forEach((rule, i) => {
      const where = `auth.accountRules[${i}]`;
      const match = rule?.match ?? {};
      const selectors = ['tc', 'folder', 'role'].filter((key) => (match as Record<string, unknown>)[key] !== undefined);
      if (selectors.length !== 1) {
        errors.push(
          `${where}: match needs exactly one of tc, folder, role (found ${selectors.length ? selectors.join(', ') : 'none'}).`
        );
      }
      if (
        match.tc !== undefined &&
        (!Array.isArray(match.tc) || match.tc.length === 0 || match.tc.some((id) => !/^TC-[\w-]+$/.test(String(id))))
      ) {
        errors.push(`${where}: match.tc must be a non-empty list of TC ids such as TC-AUTH-001 (no "@").`);
      }
      if (match.folder !== undefined && (typeof match.folder !== 'string' || !match.folder.trim())) {
        errors.push(`${where}: match.folder must be the feature folder name.`);
      }
      if (match.role !== undefined && !roles[match.role]) {
        errors.push(`${where}: match.role "${match.role}" is not under auth.roles.`);
      }
      const role = roles[rule?.role];
      if (!role) {
        errors.push(`${where}: role "${rule?.role}" is not under auth.roles.`);
        return;
      }
      try {
        const names = normalizeRoleAccounts(rule.role, role).map((a) => a.usernameEnv);
        if (!names.includes(rule.account)) {
          errors.push(
            `${where}: account "${rule.account}" is not an account of role "${rule.role}" (its usernameEnv values: ${names.join(', ')}).`
          );
        }
      } catch {
        // a broken role declaration is reported by validateAuthRoles
      }
    });
  }

  const cases = config.e2e?.serialTestCases;
  if (cases !== undefined && (!Array.isArray(cases) || cases.some((id) => !/^TC-[\w-]+$/.test(String(id))))) {
    errors.push('e2e.serialTestCases must be a list of TC ids such as TC-AUTH-001 (no "@").');
  }
  const usesTcTags =
    (Array.isArray(cases) && cases.length > 0) ||
    (Array.isArray(rules) && rules.some((rule) => (rule?.match?.tc ?? []).length > 0));
  if (usesTcTags && config.testManagement?.linkTagToCaseId === false) {
    warnings.push(
      'e2e.serialTestCases or an auth.accountRules "tc" rule is set, but testManagement.linkTagToCaseId is false, so tests carry no @TC-<ID> tag ' +
        'and they will run in the parallel batch. Turn linkTagToCaseId on, or select tests with match.folder / match.role.'
    );
  }
  return { errors, warnings };
}
