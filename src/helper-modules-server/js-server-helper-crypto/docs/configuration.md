# Configuration. `helper-crypto`

Loader pattern, configuration keys, dependency notes, and testing tier. For the function reference see [API Reference](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-server/js-server-helper-crypto/docs/api.md).

## On This Page

- [Loader Pattern](#loader-pattern)
- [Configuration Keys](#configuration-keys)
- [Environment Variables](#environment-variables)
- [Peer Dependencies](#peer-dependencies)
- [Direct Dependencies](#direct-dependencies)
- [Testing Tiers](#testing-tiers)

---

## Loader Pattern

The module is a factory. Each loader call returns an independent public interface with its own `Lib`, `CONFIG`, `ERRORS`, and `Validators` captured in a closure.

```javascript
import crypto from 'helper-crypto';

Lib.Crypto = crypto(Lib, {});
```

Loader call semantics:

- **First argument: `Lib`.** A container exposing peer modules. Server-crypto reads `Lib.Utils` for input validation (`isEmpty`, `isNullOrUndefined`).
- **Second argument: config overrides.** Merged on top of the built-in defaults. Pass `{}` to use defaults unchanged.
- **Multiple loader calls return independent interfaces.** Functions are stateless, so two interfaces are functionally identical. Loading the module multiple times is harmless but wasteful. The Node `crypto` module is cached once at module load and shared across all interfaces.

> **Why accept arguments the loader does not always use?** Every Superloom helper accepts the same `(Lib, config)` shape so that consumers can swap modules without changing the loader call. The uniformity is the point.

---

## Configuration Keys

### Base Conversion

| Key | Type | Default | Description |
|---|---|---|---|
| `BASE36_CHARSET` | `string` | `'0123456789abcdefghijklmnopqrstuvwxyz'` | Alphabet used by `generateCompactUUID` and the random-padding inside `generateTimeRandomString`. Must be exactly 36 unique characters in ascending base-36 order if you replace it |

> **When to override `BASE36_CHARSET`.** Only when the application needs a custom display alphabet (for example, to avoid visually-confusable characters in a public-facing identifier). The default is the canonical base-36 alphabet.

### Password Hashing (scrypt)

| Key | Type | Default | Description |
|---|---|---|---|
| `PASSWORD_HASH_COST_N` | `number` | `16384` | scrypt CPU/memory cost parameter. Must be a power of 2 |
| `PASSWORD_HASH_BLOCK_SIZE_R` | `number` | `8` | scrypt block size parameter |
| `PASSWORD_HASH_PARALLELIZATION_P` | `number` | `1` | scrypt parallelization parameter |
| `PASSWORD_HASH_KEY_LENGTH_BYTES` | `number` | `64` | scrypt output key length in bytes |
| `PASSWORD_HASH_SALT_LENGTH_BYTES` | `number` | `16` | scrypt salt length in bytes |

> **Upgradeable parameters.** The output format of `generatePasswordHash` is self-describing (`scrypt$N$r$p$salt$digest`). Raising `PASSWORD_HASH_COST_N` in config does not break verification of old hashes: `checkPassword` reads the parameters from the stored hash, not from `CONFIG`. This lets you increase the cost over time without a migration.
>
> **maxmem.** `scryptSync` throws when `N * r * p` exceeds the default `maxmem`. The module passes an explicit `maxmem` of `256 * N * r` so a project that raises `N` in config does not hit an opaque failure.

---

## Environment Variables

None. The module never reads `process.env`. All configuration flows through the loader call.

---

## Peer Dependencies

| Peer | Why |
|---|---|
| `helper-utils` | Used for input validation (`isEmpty`, `isNullOrUndefined`) |

The peer is consumed through the standard `Lib.Utils` injection in the loader's first argument. The module does not import the peer directly.

---

## Direct Dependencies

| Dependency | Why |
|---|---|
| Node.js built-in `crypto` | All cryptographic primitives. Loaded once at module initialization via `import`. Not a third-party package; ships with the runtime |

The module's `package.json` declares no `dependencies`. The supply chain you audit ends at this package, its single peer, and the Node runtime itself.

---

## Testing Tiers

The module ships a single test tier:

| Tier | Runtime | When to run | CI Status |
|---|---|---|---|
| **Unit** | Node.js `node --test` | Every commit, every CI run | [![Test](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml/badge.svg?branch=main)](https://github.com/superloomdev/js-helper-modules/actions/workflows/ci-publish-helper-modules.yml) |

Tests verify both the deterministic behavior (AES round-trip, hash output length, base-conversion identity) and the random-output shape (length, character set membership) using Node's built-in `crypto` for the secure paths.

```bash
cd _test && npm install && npm test
```

The test runner uses Node's built-in test framework (`node --test` plus `node:assert/strict`). Test runtime is sub-second.

For the framework-wide testing architecture see [Module Testing](https://github.com/superloomdev/superloom/blob/main/docs/testing/module-testing.md).
