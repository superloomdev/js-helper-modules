# helper-logger-store-mysql

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-brightgreen.svg)](https://nodejs.org) 

A MySQL / MariaDB-backed implementation of the [Logger](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger) module's storage contract. Construct it first, then pass it as `CONFIG.Store` to the Logger parent. The Logger's calling shape stays identical regardless of which storage backend is active. Part of [Superloom](https://superloom.dev).

## What This Is

A thin layer between the Logger parent module and a MySQL log table. Well-suited for production deployments on MySQL or MariaDB stacks requiring InnoDB transactions, connection pooling, and utf8mb4 character support.

It is always used together with the Logger parent and the [`js-server-helper-sql-mysql`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-sql-mysql) driver helper.

## Why Use This Module

- **Library updates won't break your code.** When `mysql2` ships a breaking change, only this adapter and the `sql-mysql` driver helper need updating.

- **Pre-tested at every release.** A full store-contract and Logger-lifecycle integration suite run against a Dockerized MySQL instance in CI on every push.

- **InnoDB + utf8mb4.** `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci` - row-level locking and full Unicode support out of the box.

- **Single-statement idempotent setup.** All indexes are inlined into `CREATE TABLE IF NOT EXISTS` for full idempotency in one round-trip.

- **Idempotent `addLog`.** Uses `ON DUPLICATE KEY UPDATE \`sort_key\` = \`sort_key\`` (MySQL no-op). Re-sending the same log record is always safe.

## Hot-Swappable with Other Backends

- [`helper-logger-store-sqlite`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-sqlite) - SQLite (embedded, zero-network, dev/test)
- [`helper-logger-store-postgres`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-postgres) - PostgreSQL
- [`helper-logger-store-mongodb`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-mongodb) - MongoDB
- [`helper-logger-store-dynamodb`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-dynamodb) - AWS DynamoDB

## Aligned with Superloom Philosophy

If your project is built on Superloom conventions (the same loader pattern, the same response envelopes, the same testing model), this adapter slots in without you needing to learn anything new.

## Extended Documentation

- [API reference](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-mysql/docs/api.md). The store contract this adapter implements and MySQL-specific semantics
- [Configuration](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-mysql/docs/configuration.md). Config keys, dependencies, environment variables, testing tier
- [Schema](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-mysql/docs/schema.md). DDL, backtick quoting, inlined index strategy, InnoDB engine
- [Cleanup](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-mysql/docs/cleanup.md). MySQL has no native TTL; scheduled cleanup is required
- [Logger parent module](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger). The data model, error catalog, and Logger-side configuration this adapter plugs into

## Adding to Your Project

This adapter is installed alongside the Logger parent module and the `sql-mysql` driver helper. Construct the store first, then pass it to the Logger:

```js
import loggerStoreMysql from '@superloomdev/js-server-helper-logger-store-mysql';
import logger from '@superloomdev/js-server-helper-logger';

const Store = loggerStoreMysql(Lib, {
  TABLE_NAME: 'action_log'
});

Lib.Logger = logger(Lib, { Store: Store });
```

Do not vendor the source or use it as a local file dependency. The published package is the supported integration path.

## Dependencies

`helper-utils`, `helper-debug`, and `helper-sql-mysql` are injected via `shared_libs` (the standard Lib container). For the full dependency breakdown, see [`docs/configuration.md`](docs/configuration.md).

## Testing Status

| Tier | Runtime | Status |
|---|---|---|
| Contract + Integration | MySQL via Docker Compose | [![Test](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml/badge.svg?branch=main)](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml) |

Docker lifecycle is fully automatic - `npm test` from `_test/` starts the service on a free host port, runs the tests and stops the service. Test runtime details live in [Configuration - Testing Tier](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-mysql/docs/configuration.md#testing-tier).

## License

MIT

