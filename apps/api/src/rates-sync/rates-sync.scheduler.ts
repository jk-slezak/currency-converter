import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import type { Env } from '../config/env.js';
import { NBP_TIME_ZONE } from './nbp-calendar.js';
import { RatesSyncService } from './rates-sync.service.js';

export const AFTER_NBP_PUBLICATION_ON_WEEKDAYS = '0 30 12,16 * * 1-5';

@Injectable()
export class RatesSyncScheduler implements OnApplicationBootstrap {
  private readonly enabled: boolean;

  constructor(
    private readonly ratesSync: RatesSyncService,
    config: ConfigService<Env, true>,
  ) {
    this.enabled = config.get('RATES_SYNC_ENABLED', { infer: true });
  }

  onApplicationBootstrap(): void {
    this.catchUpInBackground();
  }

  @Cron(AFTER_NBP_PUBLICATION_ON_WEEKDAYS, {
    name: 'rates-sync',
    timeZone: NBP_TIME_ZONE,
  })
  catchUpInBackground(): void {
    if (this.enabled) {
      void this.ratesSync.catchUp();
    }
  }
}
