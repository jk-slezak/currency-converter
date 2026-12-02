import { readFileSync } from 'node:fs';
import { Test } from '@nestjs/testing';
import type { Mock } from 'vitest';
import { AppConfigModule } from '../src/config/app-config.module.js';
import { DEFAULT_RATES_BACKFILL_DAYS } from '../src/config/env.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import type { DateWindow } from '../src/rates-sync/nbp-calendar.js';
import { NbpApiError, NbpClient } from '../src/rates-sync/nbp.client.js';
import {
  type NbpTable,
  nbpTablesResponseSchema,
} from '../src/rates-sync/nbp.schemas.js';
import { RatesSyncModule } from '../src/rates-sync/rates-sync.module.js';
import {
  INTERRUPTED_RUN_AFTER_MS,
  INTERRUPTED_RUN_ERROR,
  RatesSyncService,
} from '../src/rates-sync/rates-sync.service.js';
import { resetDatabase } from './support/database.js';

const recordedTables = nbpTablesResponseSchema.parse(
  JSON.parse(
    readFileSync(
      new URL(
        './fixtures/nbp-tables-a-2026-11-26--2026-12-01.json',
        import.meta.url,
      ),
      'utf8',
    ),
  ),
);
const RATES_PER_TABLE = 32;
const date = (iso: string) => Temporal.PlainDate.from(iso);

function recordedTablesIn({ from, to }: DateWindow): NbpTable[] {
  return recordedTables.filter(
    (table) =>
      table.effectiveDate >= from.toString() &&
      table.effectiveDate <= to.toString(),
  );
}

function requestedWindows(
  fetchTablesA: Mock<NbpClient['fetchTablesA']>,
): string[][] {
  return fetchTablesA.mock.calls.map(([window]) => [
    window.from.toString(),
    window.to.toString(),
  ]);
}

describe('RatesSyncService (e2e, requires database)', () => {
  let prisma: PrismaService;
  let ratesSync: RatesSyncService;
  const fetchTablesA = vi.fn<NbpClient['fetchTablesA']>();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule, RatesSyncModule],
    })
      .overrideProvider(NbpClient)
      .useValue({ fetchTablesA })
      .compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    ratesSync = moduleRef.get(RatesSyncService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    fetchTablesA.mockReset();
    fetchTablesA.mockImplementation((window) =>
      Promise.resolve(recordedTablesIn(window)),
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('stores every table in the range with its rates and currencies', async () => {
    const outcome = await ratesSync.syncRange(
      date('2026-11-26'),
      date('2026-12-01'),
    );

    expect(outcome).toMatchObject({
      status: 'SUCCEEDED',
      ratesInserted: 4 * RATES_PER_TABLE,
    });
    expect(await prisma.rateTable.count()).toBe(4);
    expect(await prisma.currency.count()).toBe(RATES_PER_TABLE + 1);

    const idr = await prisma.exchangeRate.findFirstOrThrow({
      where: { currencyCode: 'IDR', rateTable: { tableNo: '230/A/NBP/2026' } },
    });
    expect(idr.mid.toFixed()).toBe('0.00022265');
    expect(
      await prisma.currency.findUniqueOrThrow({ where: { code: 'JPY' } }),
    ).toMatchObject({ name: 'jen (Japonia)', minorUnits: 0 });
  });

  it('records a finished run with its status and rate count', async () => {
    const outcome = await ratesSync.syncRange(
      date('2026-11-26'),
      date('2026-11-26'),
    );

    expect(outcome.status).toBe('SUCCEEDED');
    const run = await prisma.syncRun.findFirstOrThrow();
    expect(run).toMatchObject({
      status: 'SUCCEEDED',
      ratesUpserted: RATES_PER_TABLE,
      error: null,
    });
    expect(run.finishedAt).toBeInstanceOf(Date);
  });

  it('inserts nothing when the same range is synced again', async () => {
    await ratesSync.syncRange(date('2026-11-26'), date('2026-12-01'));

    const outcome = await ratesSync.syncRange(
      date('2026-11-26'),
      date('2026-12-01'),
    );

    expect(outcome).toMatchObject({ status: 'SUCCEEDED', ratesInserted: 0 });
    expect(await prisma.rateTable.count()).toBe(4);
    expect(await prisma.exchangeRate.count()).toBe(4 * RATES_PER_TABLE);
  });

  it('catches up from the day after the latest stored table', async () => {
    await ratesSync.syncRange(date('2026-11-26'), date('2026-11-27'));
    fetchTablesA.mockClear();

    const outcome = await ratesSync.catchUp(date('2026-12-01'));

    expect(requestedWindows(fetchTablesA)).toEqual([
      ['2026-11-28', '2026-12-01'],
    ]);
    expect(outcome).toMatchObject({
      status: 'SUCCEEDED',
      ratesInserted: 2 * RATES_PER_TABLE,
    });
  });

  it('backfills the configured number of days into an empty database', async () => {
    await ratesSync.catchUp(date('2026-12-01'));

    const windows = requestedWindows(fetchTablesA);
    expect(windows[0]?.[0]).toBe(
      date('2026-12-01')
        .subtract({ days: DEFAULT_RATES_BACKFILL_DAYS })
        .toString(),
    );
    expect(windows.at(-1)?.[1]).toBe('2026-12-01');
  });

  it('reports UP_TO_DATE without recording a run when nothing is missing', async () => {
    await ratesSync.syncRange(date('2026-11-26'), date('2026-12-01'));

    const outcome = await ratesSync.catchUp(date('2026-12-01'));

    expect(outcome).toEqual({ status: 'UP_TO_DATE' });
    expect(await prisma.syncRun.count()).toBe(1);
  });

  it('records NO_DATA for a range without any published table', async () => {
    const outcome = await ratesSync.syncRange(
      date('2026-11-28'),
      date('2026-11-29'),
    );

    expect(outcome).toMatchObject({ status: 'NO_DATA', ratesInserted: 0 });
    expect(await prisma.syncRun.findFirstOrThrow()).toMatchObject({
      status: 'NO_DATA',
    });
  });

  it('fails on an unknown currency but keeps the tables stored before it', async () => {
    const [firstTable] = recordedTables;
    const tableWithUnknownCurrency: NbpTable = {
      table: 'A',
      no: '234/A/NBP/2026',
      effectiveDate: '2026-12-02',
      rates: [{ currency: 'nieznana', code: 'XYZ', mid: '1.2345' }],
    };
    fetchTablesA.mockResolvedValueOnce([tableWithUnknownCurrency, firstTable!]);

    const outcome = await ratesSync.syncRange(
      date('2026-11-26'),
      date('2026-12-02'),
    );

    expect(outcome).toMatchObject({
      status: 'FAILED',
      ratesInserted: RATES_PER_TABLE,
    });
    expect(await prisma.rateTable.count()).toBe(1);
    expect((await prisma.syncRun.findFirstOrThrow()).error).toMatch(/XYZ/);
  });

  it('records the NBP error message when the API fails', async () => {
    fetchTablesA.mockRejectedValueOnce(
      new NbpApiError(500, 'Internal Server Error'),
    );

    const outcome = await ratesSync.syncRange(
      date('2026-11-26'),
      date('2026-12-01'),
    );

    expect(outcome.status).toBe('FAILED');
    expect((await prisma.syncRun.findFirstOrThrow()).error).toMatch(/HTTP 500/);
  });

  it('runs overlapping catch-ups one after another', async () => {
    const outcomes = await Promise.all([
      ratesSync.catchUp(date('2026-12-01')),
      ratesSync.catchUp(date('2026-12-01')),
    ]);

    expect(outcomes.map((outcome) => outcome.status)).toEqual([
      'SUCCEEDED',
      'UP_TO_DATE',
    ]);
    expect(await prisma.rateTable.count()).toBe(4);
  });

  it('marks runs left RUNNING by a crashed process as failed', async () => {
    const longAgo = new Date(Date.now() - INTERRUPTED_RUN_AFTER_MS - 1000);
    const interrupted = await prisma.syncRun.create({
      data: { startedAt: longAgo },
    });
    const recent = await prisma.syncRun.create({ data: {} });

    await ratesSync.syncRange(date('2026-11-26'), date('2026-11-26'));

    expect(
      await prisma.syncRun.findUniqueOrThrow({ where: { id: interrupted.id } }),
    ).toMatchObject({ status: 'FAILED', error: INTERRUPTED_RUN_ERROR });
    expect(
      await prisma.syncRun.findUniqueOrThrow({ where: { id: recent.id } }),
    ).toMatchObject({ status: 'RUNNING' });
  });
});
