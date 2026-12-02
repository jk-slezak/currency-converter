import { Module } from '@nestjs/common';
import { RatesSyncScheduler } from './rates-sync.scheduler.js';
import { RatesSyncModule } from './rates-sync.module.js';

@Module({
  imports: [RatesSyncModule],
  providers: [RatesSyncScheduler],
})
export class RatesSchedulingModule {}
