# MySQL Local Setup (Emulated Testing)

Run the module tests against a local MySQL container. The runner of test services starts it and stops it.

## 1. Install and Run Tests

```bash
cd src/helper-modules-server/js-server-helper-sql-mysql/_test
npm install
npm test
```

`npm test` runs `scripts/docker-test.js`. The runner starts the MySQL container of `docker-compose.yml` on the first free host port from 3306 upward, waits until the healthcheck reports healthy, runs the suite against that port and stops the container. No manual `docker compose up` is needed.

The compose file boots the image of its `image` line with:
- Root password: `test_root_pw`
- Database: `test_db`
- User: `test_user` (password: `test_pw`) - granted all privileges on `test_db`

## 2. Test Environment

The `test` script sets these values. `<port>` is the port that the runner picked:

```
MYSQL_HOST=localhost
MYSQL_PORT=<port>
MYSQL_DATABASE=test_db
MYSQL_USER=test_user
MYSQL_PASSWORD=test_pw
MYSQL_ROOT_PASSWORD=test_root_pw
```

These values match the credentials hardcoded in `_test/docker-compose.yml`.

## 3. Inspecting a Run

The containers of a run have a name that starts with `test_` and five random characters. While a run is active:

```bash
docker ps --filter name=test_
docker logs <container>
```

The runner removes only the containers that its own run started. The data is ephemeral: it is lost when the container stops.
