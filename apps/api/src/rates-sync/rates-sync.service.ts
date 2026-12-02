import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { fromDbDate, toDbDate } from '../common/db-date.js';
import type { Env } from '../config/env.js';
import { SyncStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { minorUnitsOf } from './iso-4217.js';
import {
  NBP_TABLE_A_FIRST_DATE,
  splitIntoNbpWindows,
  todayInWarsaw,
} from './nbp-calendar.js';
import { NbpClient } from './nbp.client.js';
import type { NbpTable } from './nbp.schemas.js';

export const INTERRUPTED_RUN_AFTER_MS = 60 * 60 * 1000;
export const INTERRUPTED_RUN_ERROR = 'Interrupted before finishing';

export type SyncOutcome =
  | { status: 'UP_TO_DATE' }
  | { status: SyncStatus; runId: number; ratesInserted: number };

function laterOf(
  a: Temporal.PlainDate,
  b: Temporal.PlainDate,
): Temporal.PlainDate {
  return Temporal.PlainDate.compare(a, b) >= 0 ? a : b;
}

function byEffectiveDate(a: NbpTable, b: NbpTable): number {
  return a.effectiveDate.localeCompare(b.effectiveDate);
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

@Injectable()
export class RatesSyncService {
  private readonly logger = new Logger(RatesSyncService.name);
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    private readonly nbp: NbpClient,
    private readonly config: ConfigService<Env, true>,
  ) {}

  catchUp(today = todayInWarsaw()): Promise<SyncOutcome> {
    return this.runSequentially(async () =>
      this.sync(await this.firstMissingDate(today), today),
    );
  }

  syncRange(
    from: Temporal.PlainDate,
    to: Temporal.PlainDate,
  ): Promise<SyncOutcome> {
    return this.runSequentially(() =>
      this.sync(laterOf(from, NBP_TABLE_A_FIRST_DATE), to),
    );
  }

  private runSequentially<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async firstMissingDate(
    today: Temporal.PlainDate,
  ): Promise<Temporal.PlainDate> {
    const latest = await this.prisma.rateTable.findFirst({
      orderBy: { effectiveDate: 'desc' },
      select: { effectiveDate: true },
    });
    if (latest) {
      return fromDbDate(latest.effectiveDate).add({ days: 1 });
    }
    const backfillDays = this.config.get('RATES_BACKFILL_DAYS', {
      infer: true,
    });
    return laterOf(
      today.subtract({ days: backfillDays }),
      NBP_TABLE_A_FIRST_DATE,
    );
  }

  private async sync(
    from: Temporal.PlainDate,
    to: Temporal.PlainDate,
  ): Promise<SyncOutcome> {
    const windows = splitIntoNbpWindows(from, to);
    if (windows.length === 0) {
      return { status: 'UP_TO_DATE' };
    }

    await this.failInterruptedRuns();
    const run = await this.prisma.syncRun.create({ data: {} });
    let tablesFound = 0;
    let ratesInserted = 0;
    let status: SyncStatus = SyncStatus.FAILED;
    let error: string | undefined;

    try {
      for (const window of windows) {
        const tables = await this.nbp.fetchTablesA(window);
        for (const table of tables.toSorted(byEffectiveDate)) {
          ratesInserted += await this.storeTable(table);
          tablesFound += 1;
        }
      }
      status = tablesFound === 0 ? SyncStatus.NO_DATA : SyncStatus.SUCCEEDED;
    } catch (caught) {
      error = describeError(caught);
    }

    await this.prisma.syncRun.update({
      where: { id: run.id },
      data: {
        status,
        ratesUpserted: ratesInserted,
        error,
        finishedAt: new Date(),
      },
    });
    this.logOutcome(from, to, status, ratesInserted, error);
    return { status, runId: run.id, ratesInserted };
  }

  private async failInterruptedRuns(): Promise<void> {
    const now = new Date();
    await this.prisma.syncRun.updateMany({
      where: {
        status: SyncStatus.RUNNING,
        startedAt: { lt: new Date(now.getTime() - INTERRUPTED_RUN_AFTER_MS) },
      },
      data: {
        status: SyncStatus.FAILED,
        error: INTERRUPTED_RUN_ERROR,
        finishedAt: now,
      },
    });
  }

  private async storeTable(table: NbpTable): Promise<number> {
    const currencies = table.rates.map(({ code, currency }) => ({
      code,
      name: currency,
      minorUnits: minorUnitsOf(code),
    }));
    const effectiveDate = toDbDate(
      Temporal.PlainDate.from(table.effectiveDate),
    );

    return this.prisma.$transaction(async (tx) => {
      await tx.currency.createMany({ data: currencies, skipDuplicates: true });
      const rateTable = await tx.rateTable.upsert({
        where: { effectiveDate },
        create: { tableNo: table.no, effectiveDate },
        update: {},
        select: { id: true },
      });
      const { count } = await tx.exchangeRate.createMany({
        data: table.rates.map(({ code, mid }) => ({
          currencyCode: code,
          rateTableId: rateTable.id,
          mid,
        })),
        skipDuplicates: true,
      });
      return count;
    });
  }

  private logOutcome(
    from: Temporal.PlainDate,
    to: Temporal.PlainDate,
    status: SyncStatus,
    ratesInserted: number,
    error: string | undefined,
  ): void {
    const summary = `Rates sync ${from.toString()}..${to.toString()}: ${status}, ${ratesInserted} rates inserted`;
    if (error) {
      this.logger.error(`${summary}. ${error}`);
    } else {
      this.logger.log(summary);
    }
  }
}
