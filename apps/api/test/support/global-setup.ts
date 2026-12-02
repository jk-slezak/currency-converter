import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import pg from 'pg';
import { TEST_ENV } from './test-env.js';

const apiRoot = resolve(import.meta.dirname, '../..');
const MAINTENANCE_DATABASE = 'postgres';

async function createTestDatabaseIfMissing(): Promise<void> {
  const testUrl = new URL(TEST_ENV.DATABASE_URL);
  const databaseName = testUrl.pathname.slice(1);
  const maintenanceUrl = new URL(testUrl);
  maintenanceUrl.pathname = `/${MAINTENANCE_DATABASE}`;

  const client = new pg.Client({ connectionString: maintenanceUrl.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [databaseName],
    );
    if (rowCount === 0) {
      await client.query(
        `CREATE DATABASE ${client.escapeIdentifier(databaseName)}`,
      );
    }
  } finally {
    await client.end();
  }
}

function applyMigrations(): void {
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: apiRoot,
    env: { ...process.env, DATABASE_URL: TEST_ENV.DATABASE_URL },
    stdio: 'inherit',
  });
}

export default async function setup(): Promise<void> {
  await createTestDatabaseIfMissing();
  applyMigrations();
}
