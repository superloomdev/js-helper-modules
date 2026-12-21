# Configuration - helper-logger-store-dynamodb

## Construction Pattern

This adapter is fully independent - it owns its own Lib and ERRORS. Construct it before the Logger parent and pass it as `CONFIG.Store`.

```js
import loggerStoreDynamodb from '@superloomdev/js-server-helper-logger-store-dynamodb';
import logger from '@superloomdev/js-server-helper-logger';

const Store = loggerStoreDynamodb(Lib, {
  TABLE_NAME: 'action_log'
});

Lib.Logger = logger(Lib, {
  Store:          Store,
  IP_ENCRYPT_KEY: process.env.IP_ENCRYPT_KEY
});
```

## Config Keys

| Key | Type | Required | Description |
|-----|------|----------|--------------|
| `TABLE_NAME` | `String` | Yes | Name of the DynamoDB table. One table per Logger instance. |

## Dependencies

| Package | Scope | Purpose |
|---------|-------|---------||
| `@superloomdev/js-helper-utils` | Injected via `shared_libs.Utils` | Type checks (`getUnixTime`) |
| `@superloomdev/js-helper-debug` | Injected via `shared_libs.Debug` | Structured debug logging |
| `@superloomdev/js-server-helper-nosql-aws-dynamodb` | Injected via `shared_libs.DynamoDB` | DynamoDB driver wrapper |

## Environment Variables

Consumed only by `_test/loader.js` - never read by the adapter itself.

| Variable | Default | Description |
|----------|---------|-------------|
| `DYNAMO_ENDPOINT` | `http://127.0.0.1:8002` | DynamoDB endpoint (DynamoDB Local for tests) |
| `AWS_REGION` | `us-east-1` | AWS region |

The test script also sets `AWS_ACCESS_KEY_ID=local` and `AWS_SECRET_ACCESS_KEY=local` to prevent the AWS SDK from walking the EC2 credential chain.

## Testing Tier

| Tier | Runtime | Notes |
|------|---------|-------|
| Contract + Integration | DynamoDB Local via Docker Compose | `npm test` starts the service on a free host port and stops it after the tests |

```bash
npm install && npm test
```

`npm test` runs `scripts/docker-test.js`. The runner starts the service of `docker-compose.yml` on a free host port, runs the tests against it and stops the service. Never start Docker manually before running tests.

## IAM Permissions (Production)

```json
{
  "Effect": "Allow",
  "Action": [
    "dynamodb:PutItem",
    "dynamodb:Query",
    "dynamodb:DeleteItem",
    "dynamodb:BatchWriteItem",
    "dynamodb:Scan"
  ],
  "Resource": [
    "arn:aws:dynamodb:*:*:table/action_log",
    "arn:aws:dynamodb:*:*:table/action_log/index/actor_pk-sort_key-index"
  ]
}
```

## Provisioning and Post-Deployment

The adapter does **not** provision the table - `setupNewStore` is a no-op. Provision the table out-of-band (CloudFormation, CDK, Terraform, AWS Console). See [`docs/schema.md`](./schema.md) for the CloudFormation template.

After the table is provisioned, enable TTL on `expires_at` (skip this if your IaC template already includes `TimeToLiveSpecification`):

```bash
aws dynamodb update-time-to-live \
  --table-name action_log \
  --time-to-live-specification "Enabled=true, AttributeName=expires_at"
```
