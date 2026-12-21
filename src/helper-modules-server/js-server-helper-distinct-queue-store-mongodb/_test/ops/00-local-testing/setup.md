# Local Testing Setup - helper-distinct-queue-store-mongodb

## Prerequisites

- Docker and Docker Compose installed
- Node.js 24+ installed

## Quick Start

```bash
cd _test
npm install
npm test
```

`npm test` runs `scripts/docker-test.js`. The runner starts the MongoDB container, picks the first free host port from 27020 upward, sets `MONGO_URL` to that port, runs the tests and stops the container. No manual `docker compose up` is needed.

## Environment Variables

The `test` script sets both variables for the port that the runner picked. The loader reads them, with these defaults:

| Variable | Default | Description |
|----------|---------|-------------|
| `MONGO_URL` | `mongodb://127.0.0.1:27020/?directConnection=true` | MongoDB connection URI |
| `MONGO_DATABASE` | `test_db` | Database name |

## Troubleshooting

### Connection refused

The containers of a run have a name that starts with `test_` and five random characters. While a run is active, list them and read the log of the MongoDB container:

```bash
docker ps --filter name=test_
docker logs <container>
```

### Port already in use

No change is needed. The runner takes the first free host port from 27020 upward (it tries 50 ports) and gives that port to the tests.

### Permission errors on Linux

Ensure your user is in the `docker` group:

```bash
sudo usermod -aG docker $USER
# Log out and back in
```
