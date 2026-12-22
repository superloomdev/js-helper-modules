# Configuration - helper-logger-store-postgres

## Construction Pattern

Construct this adapter before the Logger parent and pass it as `CONFIG.Store`.

```js
import loggerStorePostgres from '@superloomdev/js-server-helper-logger-store-postgres';
import logger from '@superloomdev/js-server-helper-logger';

const Store = loggerStorePostgres(Lib, {
  TABLE_NAME: 'action_log'
});

Lib.Logger = logger(Lib, {
  Store:          Store,
  IP_ENCRYPT_KEY: process.env.IP_ENCRYPT_KEY  // optional
});
```

## Config Keys

| Key | Type | Required | Description |
|-----|------|----------|-------------|
| `TABLE_NAME` | `String` | Yes | Name of the log table. Must not contain a double-quote. One table per Logger instance. |

## Dependencies

| Package | Type | Purpose |
|---------|------|----------|
| `helper-utils` | Injected via `shared_libs.Utils` | Type checks |
| `helper-debug` | Injected via `shared_libs.Debug` | Structured debug logging |
| `helper-sql-postgres` | Injected via `shared_libs.SQL` | Postgres driver wrapper |

## Environment Variables

Consumed only by `_test/loader.js` - never read by the adapter itself.

| Variable | Default | Description |
|----------|---------|-------------|
| `POSTGRES_HOST` | `127.0.0.1` | PostgreSQL host |
| `POSTGRES_PORT` | `5434` | Port (offset from default 5432 to avoid collisions) |
| `POSTGRES_DATABASE` | `test_db` | Database name |
| `POSTGRES_USER` | `test_user` | Username |
| `POSTGRES_PASSWORD` | `test_pw` | Password |

## Testing Tier

| Tier | Runtime | Notes |
|------|---------|-------|
| Contract + Integration | PostgreSQL via Docker Compose | `npm test` starts the service on a free host port and stops it after the tests |

```bash
npm install && npm test
```

`npm test` runs `scripts/docker-test.js`. The runner starts the service of `docker-compose.yml` on a free host port, runs the tests against it and stops the service. Never start Docker manually before running tests.
