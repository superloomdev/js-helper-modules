# helper-debug

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-brightgreen.svg)](https://nodejs.org)

A structured-logging helper for Node.js and the browser that ships pre-tested and has zero runtime dependencies. Part of [Superloom](https://superloom.dev).

## What This Is

A flat collection of small functions covering the four standard log levels (`debug`, `info`, `warn`, `error`), per-request performance auditing, and per-instance configuration of the level threshold and output format (text for humans, JSON for log aggregators). Synchronous, side-effect-free, and dependency-free.

## Why Use This Module

- **Zero runtime dependencies.** Adding this module to a project adds zero packages to the dependency tree. The supply chain audit ends at this package itself.

- **Runs everywhere.** Pure JavaScript with no platform-specific globals. The same module works under Node.js, in a browser bundle, in an edge runtime, in a Lambda, in a Cloudflare Worker. Memory usage is reported only where the runtime exposes it; the rest of the surface is universal.

- **Pre-tested at every release.** A full test suite runs in CI on every push. A consuming project trusts the wrapper instead of re-verifying logging plumbing on each release.

- **Designed for human review.** The code is laid out as clearly-marked visual sections (section banners, short functions, scoped comments) so a reviewer can read it top to bottom in order, use the section breaks as checkpoints to mark how far they have got, and finish without ever getting lost in dense logic. This matters most when an AI assistant is generating the change and a human still has to sign off on it. Open `debug.js` to see the structure.

## Aligned with Superloom Philosophy

If a project is built on Superloom conventions (the same loader pattern, the same testing model), this module slots in without learning anything new. It is the logging foundation that nearly every other Superloom helper depends on, so adopting it preserves consistency with the rest of the framework.

For projects not yet using Superloom, the principles are documented at [superloom.dev](https://superloom.dev).

## Extended Documentation

- [API reference](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-debug/docs/api.md) - every exported function with its signature, parameters, return shape, and worked examples
- [Configuration](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-debug/docs/configuration.md) - all six configuration keys, output-format reference, and testing tier
- [Superloom](https://superloom.dev) - the framework

## Integration

Install this module as a peer dependency in the project's `package.json` and load it through the standard Superloom loader. Do not vendor the source or use it as a local file dependency. The published package is the supported integration path.

The loader pattern, including the full `Lib` container shape, is documented in [Server Loader Architecture](https://github.com/superloomdev/superloom/blob/main/docs/server/server-loader.md). For one-time GitHub Packages registry setup, see the [npmrc setup guide](https://github.com/superloomdev/superloom/blob/main/docs/dev/npmrc-setup.md).

## Dependencies

This module has no external dependencies.

This module expects no peer modules in the `Lib` container. It is a foundation utility module.

## Testing Status

| Tier | Runtime | Status |
|---|---|---|
| Unit | Node.js `node --test` | [![Test](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml/badge.svg?branch=main)](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml) |

Test runtime details (no Docker, no service required) live in [Configuration → Testing Tiers](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-debug/docs/configuration.md#testing-tiers).

## License

MIT
