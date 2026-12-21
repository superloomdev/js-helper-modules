# Configuration. `helper-utils`

Loader pattern, dependency notes, and testing tier. For the function reference see [API Reference](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-utils/docs/api.md).

This page is intentionally short. Foundation utility modules accept no config keys, read no environment variables, and inject no peer dependencies. The page exists for shape consistency: every Superloom module ships a `docs/configuration.md` so contributors and AI tooling can find the loader pattern and runtime details in the same place across the framework. The canonical reasoning is in [`module-categorization.md` → Universal Documentation Footprint](https://github.com/superloomdev/superloom/blob/main/docs/modules/module-categorization.md#universal-documentation-footprint).

## On This Page

- [Loader Pattern](#loader-pattern)
- [Configuration Keys](#configuration-keys)
- [Environment Variables](#environment-variables)
- [Peer Dependencies](#peer-dependencies)
- [Direct Dependencies](#direct-dependencies)
- [Testing Tiers](#testing-tiers)

---

## Loader Pattern

The module is a singleton. The loader initializes Validators and returns the module-scope Utils object. Node.js module cache guarantees the same reference is returned on every subsequent import.

```javascript
import utils from 'helper-utils';

Lib.Utils = utils(Lib, {});
```

Loader call semantics:

- **First argument: `Lib`.** Accepted for interface uniformity with other Superloom modules. Foundation utility does not read it. Pass whatever the project uses (commonly `Lib`, `null`, or `{}`).
- **Second argument: config.** Accepted for interface uniformity. Merged over defaults from `utils.config.js` (currently empty). The merged config is validated by `Validators.validateConfig` at startup. Pass `{}`.
- **Multiple loader calls return the same singleton reference.** Node.js module cache guarantees identity. The loader is idempotent.

> **Why accept arguments the loader does not read?** Every Superloom helper accepts the same `(Lib, config)` shape so that consumers can swap modules without changing the loader call. Higher-tier modules use both arguments; foundation modules accept them and discard them. The uniformity is the point.

---

## Configuration Keys

None. The module ships `utils.config.js` with an empty defaults object. The second argument to the loader is merged over these defaults and validated by `Validators.validateConfig` (currently a no-op). No config keys are defined yet.

---

## Environment Variables

None. The module never reads `process.env`.

---

## Peer Dependencies

None. Foundation modules cannot have peer dependencies. They ARE the foundation. Every other Superloom helper may consume `helper-utils`; this module imports nothing.

The wider rationale (foundation invariants, the "no upward import" rule) is documented in [Server Loader Architecture](https://github.com/superloomdev/superloom/blob/main/docs/server/server-loader.md).

---

## Direct Dependencies

None. The module's `package.json` declares no `dependencies`. The supply chain audit ends at this package.

---

## Testing Tiers

The module ships a single test tier:

| Tier | Runtime | When to run | CI Status |
|---|---|---|---|
| **Unit** | Node.js `node --test` | Every commit, every CI run | [![Test](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml/badge.svg?branch=main)](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml) |

There is no Docker container, no service emulator, and no integration tier. Every function is pure JavaScript with no I/O.

```bash
cd _test && npm install && npm test
```

The test runner uses Node's built-in test framework (`node --test` plus `node:assert/strict`). Test runtime is sub-second. No `pretest` or `posttest` hook is required.

For the framework-wide testing architecture see [Module Testing](https://github.com/superloomdev/superloom/blob/main/docs/testing/module-testing.md).
