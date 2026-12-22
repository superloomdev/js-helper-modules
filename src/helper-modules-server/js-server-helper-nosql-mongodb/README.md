# @superloomdev/js-server-helper-nosql-mongodb

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-brightgreen.svg)](https://nodejs.org)

A MongoDB helper for Node.js that insulates your application from driver changes and ships pre-tested, so your project never has to re-verify NoSQL connectivity. Part of [Superloom](https://superloom.dev).

## What This Is

A thin, opinionated layer over the [official MongoDB Node.js driver](https://github.com/mongodb/node-mongodb-native) with built-in connection pooling, request-level timing, safety nets against accidental full-collection writes, and a single consistent response shape across every operation.

Every read and every write returns the same envelope:

```
success / data / error
```

Error handling, result reading, and exception expectations are the same in every place you touch the database. There are no surprises between functions, and operational failures never throw.

## Why Use This Module

- **Library updates won't break your code.** When the underlying driver ships a breaking change, only this module needs updating. Your application code stays exactly as it is.

- **Pre-tested at every release.** A full test suite runs against a real MongoDB instance (as a single-node replica set, so transactions are exercised too) in CI on every push. Your project trusts the wrapper instead of re-verifying NoSQL plumbing on each release.

- **Designed for human review.** The code is laid out as clearly-marked visual sections (section banners, short functions, scoped comments) so a reviewer can read it top to bottom in order, use the section breaks as checkpoints to mark how far they have got, and finish without ever getting lost in dense logic. This matters most when an AI assistant is generating the change and a human still has to sign off on it. Open `mongodb.js` to see the structure.

- **Built-in observability.** Every operation can be timed against the active request and routed into your structured logs automatically. Slow-query review, request profiling, and the toggle to enable it during local development or silence it in production are all built in. No instrumentation code to write.

- **Built-in safety nets against accidental full-collection writes.** `query()`, `count()`, and `deleteRecordsByFilter()` reject empty filters at runtime. There is no path by which an empty or `null` filter can accidentally read or wipe an entire collection. Full-collection reads go through the explicit `scan()` function so the intent is always visible at the call site.

## Connection Lifecycle

The MongoClient is created lazily on the first call and shared for the process lifetime. Its teardown is registered with `helper-instance` so the deployment decides when it closes: at `SIGTERM` on a persistent server, or after every request on a serverless runtime. The module never decides when to close the connection.

## Hot-Swappable with Other Backends

This module is part of a NoSQL family of database helpers that share the same calling shape (single-record CRUD, batch, query / count / scan, atomic transactions. Switch by changing the loader line) the rest of your code keeps working for the overlapping surface.

- [`@superloomdev/js-server-helper-nosql-aws-dynamodb`](https://github.com/superloomdev/js-helper-modules/tree/main/src/helper-modules-server/js-server-helper-nosql-aws-dynamodb) - AWS DynamoDB

## Aligned with Superloom Philosophy

If your project is built on Superloom conventions (the same loader pattern, the same response envelope, the same testing model), this module slots in without you needing to learn anything new. It is written using the same opinionated principles, so adopting it does not introduce inconsistency into your codebase.

If you are not yet using Superloom, the principles are documented at [superloom.dev](https://superloom.dev).

## Extended Documentation
Extended documentation lives alongside the source on GitHub:

- [API reference](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-nosql-mongodb/docs/api.md) - every exported function with its signature, parameters, return shape, and worked examples
- [Configuration](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-nosql-mongodb/docs/configuration.md) - all config keys, environment variables, multi-database setup, replica-set requirements for transactions
- [Superloom](https://superloom.dev) - the framework

## Adding to Your Project

Install this module as a peer dependency in your project's `package.json` and inject its peer modules through the standard Superloom loader. Do not vendor the source or use it as a local file dependency. The published package is the supported integration path.

The peer-dependency / loader pattern, including the full `Lib` container shape, is documented in [Server Loader Architecture](https://github.com/superloomdev/superloom/blob/main/docs/server/server-loader.md). For one-time GitHub Packages registry setup, see the [npmrc setup guide](https://github.com/superloomdev/superloom/blob/main/docs/dev/npmrc-setup.md).

## Dependencies

This module bundles one runtime npm package:

- **`mongodb`** (mongodb). MongoDB driver for CRUD, aggregation, transactions. Used because the MongoDB wire protocol is proprietary and undocumented; the driver encodes connection pooling and replica-set topology awareness that cannot be reimplemented in-house

It expects three peer modules in the `Lib` container (Utils, Debug, Instance). For the full dependency breakdown, see [`docs/configuration.md`](docs/configuration.md).

## Testing Status

| Tier | Runtime | Status |
|---|---|---|
| Emulated | MongoDB 7 single-node replica set in Docker | [![Test](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml/badge.svg?branch=main)](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml) |
| Integration | Real MongoDB cluster (Atlas or self-hosted) | ![Integration Tests](https://img.shields.io/badge/Integration_Tests-not_yet_tested-lightgrey) |

The emulated tier runs as a single-node replica set so transaction behavior is exercised too. Test runtime details (Docker lifecycle, environment variables, integration setup, replica-set notes) live in [Configuration → Testing Tiers](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-nosql-mongodb/docs/configuration.md#testing-tiers).

## License

MIT
