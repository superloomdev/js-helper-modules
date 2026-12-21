# Local Valkey Setup

The test suite uses a Valkey container. The runner of test services starts it and stops it.

## Prerequisites

- Docker and Docker Compose installed

## Running Tests

Tests are fully automated via npm scripts:

```bash
cd _test
npm install
npm test
```

`npm test` runs `scripts/docker-test.js`. The runner starts the Valkey container, picks the first free host port from 6379 upward, runs the suite against that port and stops the container. No manual container management is needed.

## Container Details

- Image: the tag in `docker-compose.yml`
- Port binding: `127.0.0.1:<port>:6379` (localhost only; `<port>` is the port that the runner picked)
- Health check: `valkey-cli ping`
- Data is ephemeral: lost on container stop

## Manual Container Access

The containers of a run have a name that starts with `test_` and five random characters. If you need to inspect the Valkey instance during a test run:

```bash
docker ps --filter name=test_
docker exec -it <container> valkey-cli
```
