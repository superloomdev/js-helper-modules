# Configuration - helper-logger-store-mongodb

## Construction Pattern

This adapter is fully independent - it owns its own Lib and ERRORS. Construct it before the Logger parent and pass it as `CONFIG.Store`.

```js
import loggerStoreMongodb from '@superloomdev/js-server-helper-logger-store-mongodb';
import logger from '@superloomdev/js-server-helper-logger';

const Store = loggerStoreMongodb(Lib, {
  COLLECTION_NAME: 'action_log'
});

Lib.Logger = logger(Lib, {
  Store:          Store,
  IP_ENCRYPT_KEY: process.env.IP_ENCRYPT_KEY
});
```

## Config Keys

| Key | Type | Required | Description |
|-----|------|----------|--------------|
| `COLLECTION_NAME` | `String` | Yes | Name of the log collection. One collection per Logger instance. |

## Dependencies

| Package | Scope | Purpose |
|---------|-------|---------||
| `@superloomdev/js-helper-utils` | Injected via `shared_libs.Utils` | Type checks (`getUnixTime`) |
| `@superloomdev/js-helper-debug` | Injected via `shared_libs.Debug` | Structured debug logging |
| `@superloomdev/js-server-helper-nosql-mongodb` | Injected via `shared_libs.MongoDB` | MongoDB driver wrapper |

## Environment Variables

Consumed only by `_test/loader.js` - never read by the adapter itself.

| Variable | Default | Description |
|----------|---------|-------------|
| `MONGO_URL` | `mongodb://127.0.0.1:27020/?directConnection=true` | MongoDB connection string (port 27020 to avoid collisions) |
| `MONGO_DATABASE` | `test_db` | Database name |

## Testing Tier

| Tier | Runtime | Notes |
|------|---------|-------|
| Contract + Integration | MongoDB via Docker Compose | `npm test` starts the service on a free host port and stops it after the tests |

```bash
npm install && npm test
```

`npm test` runs `scripts/docker-test.js`. The runner starts the service of `docker-compose.yml` on a free host port, runs the tests against it and stops the service. Never start Docker manually before running tests.
