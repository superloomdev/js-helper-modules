# Configuration - helper-verify-store-postgres

## Loader Pattern

```js
import verifyStorePostgres from '@superloomdev/js-server-helper-verify-store-postgres';
import verify from '@superloomdev/js-server-helper-verify';

const Store = verifyStorePostgres(Lib, {
  TABLE_NAME: 'verification_codes'
});

Lib.Verify = verify(Lib, {
  Store: Store
});
```

## Configuration Keys

| Key | Type | Required | Description |
|-----|------|----------|-------------|
| `TABLE_NAME` | `String` | Yes | Name of the verification table. Must not contain a double-quote. |

## Dependencies

| Package | Type | Purpose |
|---------|------|---------|
| `helper-utils` | Injected via `shared_libs.Utils` | Type checks |
| `helper-debug` | Injected via `shared_libs.Debug` | Structured debug logging |
| `helper-sql-postgres` | Injected via `shared_libs.SQL` | Postgres driver wrapper |

## Environment Variables

Consumed only by `_test/loader.js` - never read by the adapter itself.

| Variable | Default | Description |
|----------|---------|-------------|
| `POSTGRES_HOST` | (required) | PostgreSQL host |
| `POSTGRES_PORT` | `5434` | Port (offset from default 5432 to avoid collisions) |
| `POSTGRES_DATABASE` | `test_db` | Database name |
| `POSTGRES_USER` | `test_user` | Username |
| `POSTGRES_PASSWORD` | `test_pw` | Password |

## Testing Tier

| Tier | Runtime | Notes |
|------|---------|-------|
| Contract + Integration | PostgreSQL via Docker | `npm test` starts the service on a free host port and stops it after the tests |

```bash
npm install && npm test  # run from _test/
```

`npm test` runs `scripts/docker-test.js`. The runner starts the service of `docker-compose.yml` on a free host port, runs the tests against it and stops the service. Never start Docker manually before running tests.
