/**
 * Default API payloads for testDataSeed entities (commit-safe — no secrets).
 * Keys match project.config.yaml → testDataSeed.entities[*].fixtureKey (or entity key).
 *
 * Use {{timestamp}}, {{uuid}}, {{random}} in strings for unique values per seed call.
 */
export const seedFixtures: Record<string, Record<string, unknown>> = {
  // POST /api/leave-requests — status defaults to pending; tests override it when they need another one.
  leaveRequest: {
    fromDate: '2027-01-11',
    toDate: '2027-01-12',
    reason: 'E2E seed {{timestamp}}',
  },
};
