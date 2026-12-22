# DynamoDB Local Testing Setup

## Overview

DynamoDB Local is a Docker-based emulator that replicates the DynamoDB API on your machine. The test suite uses it, so the tests need no AWS account. The runner of test services starts it and stops it.

## Prerequisites

- Docker Desktop installed and running

## Steps

### Run the tests

```bash
cd src/helper-modules-server/js-server-helper-nosql-aws-dynamodb/_test
npm install && npm test
```

`npm test` runs `scripts/docker-test.js`, which starts the DynamoDB Local container, picks the first free host port from 8000 upward, runs the tests against it and stops the container. No manual `docker compose up` is needed.

The test environment (set by the `test` script):

```bash
AWS_ACCESS_KEY_ID=local
AWS_SECRET_ACCESS_KEY=local
AWS_REGION=us-east-1
DYNAMODB_ENDPOINT=http://127.0.0.1:<port>
```

`<port>` is the port that the runner picked. The access key and secret can be any non-empty string for DynamoDB Local - they are not validated.

### Create Test Tables

Test tables are prefixed with `test_` and created by the test setup hook (`before`). If manual creation is needed during a run:

```bash
aws dynamodb create-table \
  --table-name test_example \
  --attribute-definitions AttributeName=pk,AttributeType=S \
  --key-schema AttributeName=pk,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --endpoint-url http://127.0.0.1:<port>
```

## Verification

- DynamoDB Local runs during a test run: `docker ps --filter name=test_` lists the container (its name starts with `test_` and five random characters)
- Tests pass: `npm test` exits with code 0

## Notes

- Image: the tag in `_test/docker-compose.yml`
- DynamoDB Local data is ephemeral: it is lost when the runner stops the container
- The compose file starts DynamoDB Local with the `-sharedDb` flag, so all clients share the same database
- DynamoDB Local supports most DynamoDB operations but may not support all features (e.g., DAX, Streams)
