# 0011. Synchronising NBP rate tables

- **Status:** Proposed
- **Date:** 2026-12-02

## Context and problem

Conversions and rate history are served from our database, so NBP table A must
be copied into it reliably. The prototype fetched the current table on every
page view and inserted it again each time (see
[0002](0002-rewrite-php-prototype.md)).

Facts about the NBP API (`/exchangerates/tables/A/{from}/{to}/`) checked on
2026-12-02:

- Table A is published once per business day, around 11:45–12:15 Warsaw time.
  Weekends and public holidays have no table.
- A range without any table returns `404 Brak danych`. This is a normal
  outcome, not an error.
- A range longer than 93 days returns `400`, and so does an end date in the
  future.
- Archive data starts on 2002-01-02. Since then table A has listed 53 different
  currency codes (euro legacy currencies, BGN, HRK, RUB, and others), not only
  today's 32.
- `mid` values are JSON numbers with up to 8 decimal places.
- Until 2004 a rate names the country (`country`, `symbol`) instead of the
  currency (`currency`). Table numbers are not zero-padded (`1/A/NBP/2010`).
  All 6295 tables published up to 2026-12-01 pass the response schema.

## Decision drivers

- No missed tables: an API restart, a failed request or a server that was down
  for days must heal itself.
- Re-running any sync is harmless (idempotent).
- Every attempt is visible, including the expected "no table today".
- Exact rates: no value is rounded or altered on the way in.

## Considered options

1. Fetch "today's table" on a schedule
2. Catch-up range sync: fetch everything after the latest stored table
3. Queue-based jobs (`@nestjs/bullmq`)

## Decision

Chosen option: **catch-up range sync** in `RatesSyncService`
(`apps/api/src/rates-sync/`).

- **One algorithm for every trigger.** `catchUp()` syncs the range from the day
  after the latest stored table up to today in Warsaw. On an empty database it
  starts `RATES_BACKFILL_DAYS` (default 365) days back. A deeper backfill
  uses the same code path: `npm run rates:backfill -w apps/api -- 2020-01-01`.
- **Triggers:** on application start, and by `@nestjs/schedule` at 12:30 and
  16:30 on weekdays (`Europe/Warsaw`). The second slot retries a late or failed
  publication at no cost, because the sync is idempotent.
  `RATES_SYNC_ENABLED=false` turns both triggers off (tests do this).
- **Requests** are split into windows of at most 93 days. Responses are
  validated with Zod before they touch the database
  ([0007](0007-zod-as-single-validation-library.md)). A `mid` with more than 8
  decimals, a malformed table number or an over-long name fails validation.
  For rates before 2005 the country is stored as the currency name. Requests
  do not follow redirects, so data only ever comes from `api.nbp.pl`.
- **Storage:** each table is written in its own transaction: currencies with
  `createMany({ skipDuplicates })`, the `RateTable` by unique `effectiveDate`,
  the rates with `createMany({ skipDuplicates })` against
  `@@unique([currencyCode, rateTableId])`. Tables are processed in date order,
  so a failure part-way leaves no gaps behind the latest stored table.
- **Audit:** every attempt writes a `SyncRun`: `SUCCEEDED`, `NO_DATA` (no
  table in the range) or `FAILED` with the error message. A range that is
  already complete (`UP_TO_DATE`) records nothing. A run still `RUNNING` after
  an hour belonged to a process that died; the next sync marks it `FAILED`.
- **Concurrency:** calls within one process run one after another, so a cron
  firing during the startup sync waits for it. Across processes the unique
  constraints keep data correct; the loser of a race records `FAILED` and the
  next trigger completes the work.
- **Unknown currencies:** minor units come from an explicit ISO 4217 map (see
  [0010](0010-representing-money-and-exchange-rates.md)). A code missing from
  it fails the run with a message naming the code. Conversions keep using the
  last stored table until the map is updated.

Option 1 misses every table that was published while the API was down, and
needs a separate backfill. Option 3 brings Redis for one daily job.

## Consequences

**Positive**

- Self-healing: after downtime of any length, the next trigger fills the gap.
- Backfill, daily sync and recovery share one tested code path.
- The 8083 rates of a year of tables sync in about 5 seconds.

**Negative / trade-offs**

- A restart before noon on a business day records a `NO_DATA` run, because
  today's table is not published yet. Harmless, but visible in `sync_runs`.
- A table that NBP corrects after publication is not updated: existing rows are
  kept. NBP corrections are rare and none is handled by the prototype either.
- Multiple API instances each run the schedule. Correct but wasteful; a single
  scheduler (`@nestjs/locks`) is worth adding when there is more than one
  instance.

## Links

- [NBP Web API](https://api.nbp.pl/)
- [Rates sync module](../../apps/api/src/rates-sync)
