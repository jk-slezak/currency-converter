import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { RatesSyncScheduler } from './rates-sync.scheduler.js';
import type { RatesSyncService } from './rates-sync.service.js';

function createScheduler(ratesSyncEnabled: boolean) {
  const catchUp = vi.fn().mockResolvedValue({ status: 'UP_TO_DATE' });
  const config = {
    get: () => ratesSyncEnabled,
  } as unknown as ConfigService<Env, true>;
  const scheduler = new RatesSyncScheduler(
    { catchUp } as unknown as RatesSyncService,
    config,
  );
  return { scheduler, catchUp };
}

describe('RatesSyncScheduler', () => {
  it('catches up on application bootstrap when sync is enabled', () => {
    const { scheduler, catchUp } = createScheduler(true);

    scheduler.onApplicationBootstrap();

    expect(catchUp).toHaveBeenCalledOnce();
  });

  it('does nothing when sync is disabled', () => {
    const { scheduler, catchUp } = createScheduler(false);

    scheduler.onApplicationBootstrap();
    scheduler.catchUpInBackground();

    expect(catchUp).not.toHaveBeenCalled();
  });
});
