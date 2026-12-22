# Postgres Local Setup (Emulated Testing)

Run the module tests against a local Postgres container. The runner of test services starts it and stops it.

## 1. Install and Run Tests

```bash
cd src/helper-modules-server/js-server-helper-sql-postgres/_test
npm install
npm test
```

`npm test` runs `scripts/docker-test.js`. The runner starts the Postgres container of `docker-compose.yml` on the first free host port from 5432 upward, waits until the healthcheck reports healthy, runs the suite against that port and stops the container. No manual `docker compose up` is needed.

The compose file boots the image of its `image` line with:
- Database: `test_db`
- User: `test_user` (password: `test_pw`) - superuser on `test_db`

## 2. Test Environment

The `test` script sets these values. `<port>` is the port that the runner picked:

```
POSTGRES_HOST=localhost
POSTGRES_PORT=<port>
POSTGRES_DATABASE=test_db
POSTGRES_USER=test_user
POSTGRES_PASSWORD=test_pw
```

These values match the credentials hardcoded in `_test/docker-compose.yml`.

## 3. Inspecting a Run

The containers of a run have a name that starts with `test_` and five random characters. While a run is active:

```bash
docker ps --filter name=test_
docker logs <container>
```

The runner removes only the containers that its own run started. The data is ephemeral: it is lost when the container stops.
