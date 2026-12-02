import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { AppConfigModule } from '../config/app-config.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { todayInWarsaw } from '../rates-sync/nbp-calendar.js';
import { RatesSyncModule } from '../rates-sync/rates-sync.module.js';
import { RatesSyncService } from '../rates-sync/rates-sync.service.js';

const USAGE = 'Usage: npm run rates:backfill -w apps/api -- <YYYY-MM-DD>';

@Module({ imports: [AppConfigModule, PrismaModule, RatesSyncModule] })
class BackfillModule {}

function parseFromDate(args: string[]): Temporal.PlainDate {
  const result = z.iso.date().safeParse(args[0]);
  if (!result.success) {
    console.error(USAGE);
    process.exit(1);
  }
  return Temporal.PlainDate.from(result.data);
}

const from = parseFromDate(process.argv.slice(2));
const app = await NestFactory.createApplicationContext(BackfillModule);
try {
  const outcome = await app
    .get(RatesSyncService)
    .syncRange(from, todayInWarsaw());
  if (outcome.status === 'FAILED') {
    process.exitCode = 1;
  }
} finally {
  await app.close();
}
