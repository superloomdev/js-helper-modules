# helper-logger-store-postgres

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-brightgreen.svg)](https://nodejs.org) 

A PostgreSQL-backed implementation of the [Logger](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger) module's storage contract. Construct it first, then pass it as `CONFIG.Store` to the Logger parent. The Logger's calling shape stays identical regardless of which storage backend is active. Part of [Superloom](https://superloom.dev).

## What This Is

A thin layer between the Logger parent module and a PostgreSQL log table. Well-suited for production deployments requiring durability, connection pooling, and SQL-standard semantics.

It is always used together with the Logger parent and the [`js-server-helper-sql-postgres`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-sql-postgres) driver helper.

## Why Use This Module

- **Library updates won't break your code.** When `pg` ships a breaking change, only this adapter and the `sql-postgres` driver helper need updating.

- **Pre-tested at every release.** A full store-contract and Logger-lifecycle integration suite run against a Dockerized PostgreSQL instance in CI on every push.

- **Production-grade SQL backend.** Connection pooling, `ON CONFLICT DO NOTHING` idempotent inserts, `CREATE INDEX IF NOT EXISTS` - all production-safe.

- **BIGINT coercion built in.** The adapter coerces `created_at`, `created_at_ms`, and `expires_at` back to `Number` on read, handling the `pg` driver's string-return behavior for BIGINT columns.

## Hot-Swappable with Other Backends

- [`helper-logger-store-sqlite`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-sqlite) - SQLite (embedded, zero-network, dev/test)
- [`helper-logger-store-mysql`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-mysql) - MySQL or MariaDB
- [`helper-logger-store-mongodb`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-mongodb) - MongoDB
- [`helper-logger-store-dynamodb`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-dynamodb) - AWS DynamoDB

## Aligned with Superloom Philosophy

If your project is built on Superloom conventions (the same loader pattern, the same response envelopes, the same testing model), this adapter slots in without you needing to learn anything new.

## Extended Documentation

- [API reference](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-postgres/docs/api.md). The store contract this adapter implements and PostgreSQL-specific semantics
- [Configuration](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-postgres/docs/configuration.md). Config keys, dependencies, environment variables, testing tier
- [Schema](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-postgres/docs/schema.md). DDL, BIGINT coercion, index strategy
- [Cleanup](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-postgres/docs/cleanup.md). PostgreSQL has no native TTL; scheduled cleanup is required
- [Logger parent module](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger). The data model, error catalog, and Logger-side configuration this adapter plugs into

## Adding to Your Project

This adapter is installed alongside the Logger parent module and the `sql-postgres` driver helper. Construct the store first, then pass it to the Logger:

```js
import loggerStorePostgres from '@superloomdev/js-server-helper-logger-store-postgres';
import logger from '@superloomdev/js-server-helper-logger';

const Store = loggerStorePostgres(Lib, {
  TABLE_NAME: 'action_log'
});

Lib.Logger = logger(Lib, { Store: Store });
```

Do not vendor the source or use it as a local file dependency. The published package is the supported integration path.

## Dependencies

`helper-utils`, `helper-debug`, and `helper-sql-postgres` are injected via `shared_libs` (the standard Lib container). For the full dependency breakdown, see [`docs/configuration.md`](docs/configuration.md).

## Testing Status

| Tier | Runtime | Status |
|---|---|---|
| Contract + Integration | PostgreSQL via Docker Compose | [![Test](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml/badge.svg?branch=main)](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml) |

Docker lifecycle is fully automatic - `npm test` from `_test/` starts the service on a free host port, runs the tests and stops the service. Test runtime details live in [Configuration - Testing Tier](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-postgres/docs/configuration.md#testing-tier).

## License

MIT


