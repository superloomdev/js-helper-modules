# Configuration - helper-verify-store-mongodb

## Loader Pattern

```js
import verifyStoreMongodb from '@superloomdev/js-server-helper-verify-store-mongodb';
import verify from '@superloomdev/js-server-helper-verify';

const Store = verifyStoreMongodb(Lib, {
  COLLECTION_NAME: 'verification_codes'
});

Lib.Verify = verify(Lib, {
  Store: Store
});
```

## Configuration Keys

| Key | Type | Required | Description |
|-----|------|----------|--------------|
| `COLLECTION_NAME` | `String` | Yes | Name of the verification collection. One collection per Verify instance. |

## Dependencies

| Package | Type | Purpose |
|---------|------|---------|
| `helper-utils` | Injected via `shared_libs.Utils` | Type checks |
| `helper-debug` | Injected via `shared_libs.Debug` | Structured debug logging |
| `helper-nosql-mongodb` | Injected via `shared_libs.MongoDB` | MongoDB driver wrapper |

## Environment Variables

Consumed only by `_test/loader.js` - never read by the adapter itself.

| Variable | Default | Description |
|----------|---------|-------------|
| `MONGO_URL` | `mongodb://127.0.0.1:27019/?directConnection=true` | MongoDB connection string (port 27019 to avoid collisions) |
| `MONGO_DATABASE` | `test_db` | Database name |

## Testing Tier

| Tier | Runtime | Notes |
|------|---------|-------|
| Contract + Integration | MongoDB via Docker Compose | `npm test` starts the service on a free host port and stops it after the tests |

```bash
npm install && npm test  # run from _test/
```

`npm test` runs `scripts/docker-test.js`. The runner starts the service of `docker-compose.yml` on a free host port, runs the tests against it and stops the service. Never start Docker manually before running tests.
