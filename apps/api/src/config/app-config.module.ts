import { resolve } from 'node:path';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './env.js';

const repoRootEnvFile = resolve(import.meta.dirname, '../../../../.env');

export const AppConfigModule = ConfigModule.forRoot({
  isGlobal: true,
  envFilePath: repoRootEnvFile,
  validate: validateEnv,
});
