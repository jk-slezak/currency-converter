# Currency Converter

Currency conversion based on official exchange rates published by
[Narodowy Bank Polski (NBP)](https://api.nbp.pl/).

> **Status:** rewrite in progress — from a PHP + MySQL prototype to a
> NestJS + PostgreSQL API with a React frontend. The original version is
> preserved under the [`legacy-php`](../../tree/legacy-php) tag.

## Stack

| Layer    | Technology                                               |
| -------- | -------------------------------------------------------- |
| API      | NestJS 12 (ESM), Prisma 7, PostgreSQL 17, Zod            |
| Frontend | React 19, Vite 8, TypeScript                             |
| Tooling  | npm workspaces, Vitest, oxlint, Prettier, Docker Compose |

## Repository layout

```
apps/
  api/   NestJS REST API (prisma/ holds the schema and migrations)
  web/   React SPA (dev server proxies /api to the API)
```

## Getting started

Requirements: Node.js 26 (`nvm use`), Docker.

```bash
cp .env.example .env
npm install
npm run db:up                                  # PostgreSQL on localhost:5433
npm run prisma:deploy -w apps/api              # apply migrations
npm run dev:api                                # http://localhost:3100/api/health
npm run dev:web                                # http://localhost:5173
```

On start the API syncs NBP table A into the database: on an empty database the
last 365 days (`RATES_BACKFILL_DAYS`), afterwards only the missing days. It
syncs again at 12:30 and 16:30 on weekdays (Warsaw time). See
[ADR 0011](docs/adr/0011-synchronising-nbp-rate-tables.md).

## Scripts

| Command                                            | Description                          |
| -------------------------------------------------- | ------------------------------------ |
| `npm test`                                         | Unit tests (all workspaces)          |
| `npm run test:e2e -w apps/api`                     | API e2e tests (creates a `_test` DB) |
| `npm run rates:backfill -w apps/api -- 2020-01-01` | Sync NBP tables from a date to today |
| `npm run lint`                                     | Lint all workspaces                  |
| `npm run build`                                    | Production build of API and web      |

## Architecture decisions

Key technical choices and their trade-offs are recorded as
[Architecture Decision Records](docs/adr/README.md): stack, repository layout,
data model, validation, dependency policy, the local environment, money
representation and the NBP rates sync.
See also [SECURITY.md](SECURITY.md).

## License

GPL-3.0
