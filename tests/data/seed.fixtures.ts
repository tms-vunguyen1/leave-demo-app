/**
 * Default API payloads for testDataSeed entities (commit-safe — no secrets).
 * Keys match project.config.yaml → testDataSeed.entities[*].fixtureKey (or entity key).
 *
 * Use {{timestamp}}, {{uuid}}, {{random}} in strings for unique values per seed call.
 */
export const seedFixtures: Record<string, Record<string, unknown>> = {
  product: {
    name: 'E2E Product {{timestamp}}',
    sku: 'e2e-sku-{{timestamp}}',
    active: true,
  },
  order: {
    note: 'seeded-by-e2e-{{timestamp}}',
    status: 'draft',
  },
};
