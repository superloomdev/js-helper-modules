# ElasticMQ Local Testing Setup

## Overview

ElasticMQ is an in-memory SQS-compatible message queue that runs in Docker. The test suite uses it, so the tests need no AWS account. The runner of test services starts it and stops it.

## Prerequisites

- Docker Desktop installed and running

## Steps

### Run the tests

```bash
cd src/helper-modules-server/js-server-helper-queue-aws-sqs/_test
npm install && npm test
```

`npm test` runs `scripts/docker-test.js`, which starts the ElasticMQ container, picks the first free host port from 9324 upward, runs the tests against it and stops the container. No manual `docker compose up` is needed.

The test environment (set by the `test` script):

```bash
AWS_ACCESS_KEY_ID=local
AWS_SECRET_ACCESS_KEY=local
AWS_REGION=us-east-1
SQS_ENDPOINT=http://localhost:<port>
```

`<port>` is the port that the runner picked. The access key and secret can be any non-empty string for ElasticMQ - they are not validated.

## Verification

- ElasticMQ runs during a test run: `docker ps --filter name=test_` lists the container (its name starts with `test_` and five random characters)
- Tests pass: `npm test` exits with code 0

## Notes

- Image: the tag in `_test/docker-compose.yml`
- ElasticMQ data is ephemeral: it is lost when the runner stops the container
- ElasticMQ supports most SQS operations including standard and FIFO queues
- Queue creation happens automatically in tests via the `before()` hook
- No configuration file is needed for basic usage - ElasticMQ auto-creates queues on first use
