# helper-logger-store-dynamodb

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-brightgreen.svg)](https://nodejs.org) 

An AWS DynamoDB-backed implementation of the [Logger](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger) module's storage contract. Fully independent - construct it first, then pass it as `CONFIG.Store` to the Logger parent. The Logger's calling shape stays identical regardless of which storage backend is active. Part of [Superloom](https://superloom.dev).

## What This Is

A thin layer between the Logger parent module and a DynamoDB log table. The base table partition key `pk` is written as `"{tenant_id}#{entity_type}#{entity_id}"`; a GSI (`actor_pk-sort_key-index`) covers the actor query path. The `expires_at` attribute doubles as the DynamoDB TTL attribute.

It is always used together with the Logger parent and the [`js-server-helper-nosql-aws-dynamodb`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-nosql-aws-dynamodb) driver helper.

## Why Use This Module

- **Library updates won't break your code.** When the AWS SDK ships a breaking change, only this adapter and the `nosql-aws-dynamodb` driver helper need updating.

- **Pre-tested at every release.** A full store-contract and Logger-lifecycle integration suite run against DynamoDB Local (Docker) in CI on every push.

- **Native TTL.** Enable TTL on `expires_at` out-of-band; DynamoDB handles automatic expiry asynchronously (~48h). `cleanupExpiredLogs` provides explicit deterministic cleanup when needed.

- **`setupNewStore` is a no-op.** Tables are provisioned out-of-band (CloudFormation, CDK, Terraform, AWS Console). The method returns success on every call - safe to invoke at every boot to satisfy the Logger parent's idempotent setup contract.

## Hot-Swappable with Other Backends

- [`helper-logger-store-sqlite`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-sqlite) - SQLite (embedded, zero-network, dev/test)
- [`helper-logger-store-postgres`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-postgres) - PostgreSQL
- [`helper-logger-store-mysql`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-mysql) - MySQL or MariaDB
- [`helper-logger-store-mongodb`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger-store-mongodb) - MongoDB

## Aligned with Superloom Philosophy

If your project is built on Superloom conventions (the same loader pattern, the same response envelopes, the same testing model), this adapter slots in without you needing to learn anything new.

## Extended Documentation

- [API reference](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-dynamodb/docs/api.md). The store contract this adapter implements and DynamoDB-specific semantics
- [Configuration](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-dynamodb/docs/configuration.md). Config keys, IAM permissions, environment variables, testing tier, post-deployment TTL step
- [Schema](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-dynamodb/docs/schema.md). Table design, GSI, CloudFormation snippet, access patterns. **Provisioning is out-of-band; `setupNewStore` is a no-op.**
- [Cleanup](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-dynamodb/docs/cleanup.md). Native TTL vs explicit `cleanupExpiredLogs` - cost and latency tradeoffs
- [Logger parent module](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-logger). The data model, error catalog, and Logger-side configuration this adapter plugs into

## Adding to Your Project

This adapter is installed alongside the Logger parent module and the `nosql-aws-dynamodb` driver helper. Construct the store first, then pass it to the Logger:

```js
import loggerStoreDynamodb from '@superloomdev/js-server-helper-logger-store-dynamodb';
import logger from '@superloomdev/js-server-helper-logger';

const Store = loggerStoreDynamodb(Lib, {
  TABLE_NAME: 'action_log'
});

Lib.Logger = logger(Lib, { Store: Store });
```

Do not vendor the source or use it as a local file dependency. The published package is the supported integration path.

## Dependencies

`helper-utils`, `helper-debug`, and `helper-nosql-aws-dynamodb` are injected via `shared_libs` (the standard Lib container). For the full dependency breakdown, see [`docs/configuration.md`](docs/configuration.md).

## Testing Status

| Tier | Runtime | Status |
|---|---|---|
| Contract + Integration | DynamoDB Local via Docker Compose | [![Test](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml/badge.svg?branch=main)](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml) |

Docker lifecycle is fully automatic - `npm test` from `_test/` starts the service on a free host port, runs the tests and stops the service. Test runtime details live in [Configuration - Testing Tier](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-logger-store-dynamodb/docs/configuration.md#testing-tier).

## License

MIT

