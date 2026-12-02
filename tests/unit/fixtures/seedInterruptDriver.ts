/**
 * Child process for the interrupt test: seeds one record, then raises SIGINT on itself.
 * Exits 99 if the handler never fired.
 */
import TestDataSeedHelper from '../../helpers/test-data-seed.helper';

async function main(): Promise<void> {
  const helper = new TestDataSeedHelper({});
  const { id } = await helper.seedTestData('product');
  // eslint-disable-next-line no-console
  console.log(`SEEDED ${id}`);

  process.kill(process.pid, 'SIGINT');
  setTimeout(() => process.exit(99), 5_000);
}

void main();
