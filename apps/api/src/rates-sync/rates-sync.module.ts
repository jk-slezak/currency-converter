import { Module } from '@nestjs/common';
import { NbpClient } from './nbp.client.js';
import { RatesSyncService } from './rates-sync.service.js';

@Module({
  providers: [NbpClient, RatesSyncService],
  exports: [RatesSyncService],
})
export class RatesSyncModule {}
