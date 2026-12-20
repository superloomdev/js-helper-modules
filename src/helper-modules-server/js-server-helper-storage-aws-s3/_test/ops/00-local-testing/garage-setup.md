# Garage Local Testing Setup

## Overview

Garage is a Docker-based S3-compatible object storage server that implements the AWS S3 API on your machine. Use it for offline development and unit testing without needing an AWS account.

## Prerequisites

- Docker Desktop installed and running
- Environment loaded: `source init-env.sh` (select `dev`)

## Steps

### Run the tests

```bash
cd src/helper-modules-server/js-server-helper-storage-aws-s3/_test
npm install && npm test
```

`npm test` runs `scripts/docker-test.js`, which starts the Garage container, picks the first free host port from 9000 upward, runs the tests against it and stops the container. No manual `docker compose up` is needed.

The test environment (set by the `test` script):

```bash
S3_REGION=us-east-1
S3_ACCESS_KEY=GK0123456789abcdef0123456789abcdef
S3_SECRET_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
S3_ENDPOINT=http://localhost:<port>
S3_FORCE_PATH_STYLE=true
```

`S3_FORCE_PATH_STYLE=true` is required - Garage does not support virtual-hosted style addressing by default.

The compose file creates the access key through `GARAGE_DEFAULT_ACCESS_KEY` and `GARAGE_DEFAULT_SECRET_KEY` with `/garage server --single-node --default-access-key`. The key ID must be `GK` followed by 32 hex chars; the secret is 64 hex chars.

### Create Test Buckets

Test buckets are prefixed with `test-` and created by the test setup hook (`before`) through the S3 API. If manual creation is needed:

```bash
aws s3 mb s3://test-manual-bucket --endpoint-url http://localhost:<port>
```

The AWS CLI requires a dummy profile configured with the same credentials as `S3_ACCESS_KEY` and `S3_SECRET_KEY`.

## Verification

- Garage is healthy: `docker exec -it <container> /garage status` (the container is `test_`-prefixed; `$TEST_PROJECT` names the project) lists the node
- Test buckets are created and cleaned up automatically during a test run

## Notes

- Garage supports the S3 operations this module uses. Object Lock and versioning are not supported
- Bucket names must follow S3 rules: lowercase, no underscores, 3-63 chars
- Data is ephemeral - volumes are removed when the container stops
