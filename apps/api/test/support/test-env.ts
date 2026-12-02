import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const repoRootEnvFile = resolve(import.meta.dirname, '../../../../.env');
const TEST_DATABASE_SUFFIX = '_test';

function toTestDatabaseUrl(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  if (!url.pathname.endsWith(TEST_DATABASE_SUFFIX)) {
    url.pathname += TEST_DATABASE_SUFFIX;
  }
  return url.toString();
}

function readDatabaseUrl(): string {
  if (existsSync(repoRootEnvFile)) {
    process.loadEnvFile(repoRootEnvFile);
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL must be set to run e2e tests');
  }
  return databaseUrl;
}

export const TEST_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: toTestDatabaseUrl(readDatabaseUrl()),
  RATES_SYNC_ENABLED: 'false',
};
