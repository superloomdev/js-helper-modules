# Local Testing Setup - DynamoDB Adapter

## Prerequisites

- Docker and Docker Compose installed
- Node.js 24+ installed
- npm 10+ installed

## Quick Start

```bash
cd _test
npm install
npm test
```

The `npm test` command handles everything. It runs `scripts/docker-test.js`, and the runner does three things:
1. It starts DynamoDB Local via Docker Compose on the first free host port from 8000 upward
2. It runs the test suite against that port
3. It stops and removes the containers of the run

## Inspecting a Run

The containers of a run have a name that starts with `test_` and five random characters. While a run is active:

```bash
docker ps --filter name=test_
docker logs <container>
```

The runner removes only the containers that its own run started.

## Environment Variables

The `test` script sets these values. `<port>` is the port that the runner picked:

| Variable | Value | Purpose |
|----------|---------|---------|
| `DYNAMODB_ENDPOINT` | `http://127.0.0.1:<port>` | DynamoDB Local endpoint |
| `AWS_REGION` | `us-east-1` | AWS region (required by SDK) |
| `AWS_ACCESS_KEY_ID` | `local` | Dummy credentials for local testing |
| `AWS_SECRET_ACCESS_KEY` | `local` | Dummy credentials for local testing |

`npm test` always sets these values. For another endpoint, run the suite without the runner, through the memory guard:

```bash
DYNAMODB_ENDPOINT=http://custom-host:8000 node ../../../../scripts/guard.js -- node --test --test-timeout 120000 test.js
```

## Troubleshooting

### Port Already in Use

No change is needed. If port 8000 is occupied, the runner takes the next free host port (it tries 50 ports) and gives that port to the tests.

### Docker Not Running

The tests require Docker. If you see connection errors, ensure Docker Desktop or Docker Engine is running.

### Slow Tests

First test run downloads the `amazon/dynamodb-local` image. Subsequent runs reuse the cached image.

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    npm test                             │
├─────────────────────────────────────────────────────────┤
│  runner:   scripts/docker-test.js                       │
│            (starts DynamoDB Local on a free port)       │
├─────────────────────────────────────────────────────────┤
│  test:     node --test test.js                          │
│            - Contract suite (4-method validation)       │
│            - Adapter-specific tests                     │
│            - Core integration (enqueue/claim)           │
├─────────────────────────────────────────────────────────┤
│  runner:   stops the service                            │
│            (removes the containers of the run)          │
└─────────────────────────────────────────────────────────┘
```
