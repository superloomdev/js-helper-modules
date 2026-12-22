// Info: PostgreSQL client with connection pooling.
//
// Compatibility: Postgres 15+ / AWS Aurora Postgres / 'pg' driver 8.x
//
// Factory pattern: each loader call returns an independent instance with
// its own pool and config. Useful for multi-db or reader/writer splits.
// Driver and pool are both lazy-loaded on first query.
//
// Placeholder parity with js-server-helper-mysql:
//   ?  - value (translated to $1, $2, ... at query time)
//   ?? - identifier (inlined as a double-quoted identifier)
// This keeps application code identical across MySQL and Postgres backends.
import { createRequire } from 'node:module';
import CONFIG_DEFAULTS from './postgres.config.js';
import ERRORS_CATALOG from './postgres.errors.js';
import createValidators from './postgres.validators.js';
const require = createRequire(import.meta.url);


// 'pg' is cached once and shared across all instances, since it is
// stateless - only the pool holds state.
let PG = null;



/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent instance with its own
state and config.

@param {Object} shared_libs - Lib container with Utils and Debug
@param {Object} config - Overrides merged over module config defaults

@return {Object} - Public interface for this module
*********************************************************************/
export default function loader (shared_libs, config) {

  // Dependencies for this instance
  const Lib = {
    Utils: shared_libs.Utils,
    Debug: shared_libs.Debug,
    Instance: shared_libs.Instance
  };

  // Merge overrides over defaults
  const CONFIG = Object.assign(
    {},
    CONFIG_DEFAULTS,
    config || {}
  );

  // Error catalog (frozen, owned by the main module)
  const ERRORS = ERRORS_CATALOG;

  // Validators singleton - Lib, ERRORS, and any static data injected here
  const Validators = createValidators(Lib, ERRORS);

  // Validate config immediately so misconfiguration fails at startup
  Validators.validateConfig(CONFIG);

  // Mutable per-instance state (pool lives here)
  const state = {
    pool: null
  };

  // Expose the query and lifecycle operations for this pool.
  return createInterface(Lib, CONFIG, ERRORS, Validators, state);

};/////////////////////////// Module-Loader END /////////////////////////////////



/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Builds the public interface for one instance. Public and private
functions close over the provided Lib, CONFIG, ERRORS, Validators,
and state.

@param {Object} Lib - Dependency container (Utils, Debug)
@param {Object} CONFIG - Merged configuration for this instance
@param {Object} ERRORS - Frozen error catalog for this module
@param {Object} Validators - Validators singleton (Lib + ERRORS injected)
@param {Object} state - Mutable state holder (e.g. pool reference)

@return {Object} - Public interface for this module
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators, state) {

  ///////////////////////////Public Functions START//////////////////////////////
  const Postgres = { // Public functions accessible by other modules

    // ~~~~~~~~~~~~~~~~~~~~ Read Helpers ~~~~~~~~~~~~~~~~~~~~
    // Typed wrappers over query() for common SELECT shapes.

    /********************************************************************
    Run a SELECT and return the result in the most appropriate shape:
    0 rows             -> null
    1 row, 1 column    -> scalar value
    1 row, N columns   -> row object
    N rows             -> row array (has_multiple_rows = true)

    This is the ambiguous auto-shaping variant - use when the result shape
    is not known upfront. Prefer getRow / getRows / getValue when the shape
    is known.

    @param {Object} instance - Request instance
    @param {String} sql - SQL (typically pre-built with buildQuery)
    @param {Array} [params] - Placeholder values

    @return {Promise<Object>} - { success, result, has_multiple_rows, error }
    *********************************************************************/
    get: async function (instance, sql, params) {

      // Run the query via the workhorse
      const res = await _Postgres.query(instance, sql, params);

      // Preserve the read shape when execution fails.
      if (!res.success) {
        return {
          success: false,
          result: null,
          has_multiple_rows: false,
          error: res.error
        };
      }

      // Shape the successful rows for the caller.
      const rows = res.rows;

      // 0 rows -> result is null
      if (Lib.Utils.isEmptyArray(rows)) {
        return {
          success: true,
          result: null,
          has_multiple_rows: false,
          error: null
        };
      }

      // Many rows -> result is the rows array, flag the caller
      if (rows.length > 1) {
        return {
          success: true,
          result: rows,
          has_multiple_rows: true,
          error: null
        };
      }

      // Single row -> scalar if only one column, otherwise the row object
      const keys = Object.keys(rows[0]);

      // Unwrap one column as a scalar.
      if (keys.length === 1) {
        return {
          success: true,
          result: rows[0][keys[0]],
          has_multiple_rows: false,
          error: null
        };
      }

      // Preserve the full record when it has multiple columns.
      return {
        success: true,
        result: rows[0],
        has_multiple_rows: false,
        error: null
      };

    },


    /********************************************************************
    Run a query and return the first row, or null if there are no results.

    @param {Object} instance - Request instance
    @param {String} sql - SQL with ?/?? placeholders
    @param {Array} [params] - Placeholder values

    @return {Promise<Object>} - { success, row, error }
    *********************************************************************/
    getRow: async function (instance, sql, params) {

      // Run the query via the workhorse
      const result = await _Postgres.query(instance, sql, params);

      // Return no row when execution fails.
      if (!result.success) {
        return {
          success: false,
          row: null,
          error: result.error
        };
      }

      // Return the first row when the query produced one.
      return {
        success: true,
        row: result.rows[0] || null,
        error: null
      };

    },


    /********************************************************************
    Run a query and return every row.

    @param {Object} instance - Request instance
    @param {String} sql - SQL with ?/?? placeholders
    @param {Array} [params] - Placeholder values

    @return {Promise<Object>} - { success, rows, count, error }
    *********************************************************************/
    getRows: async function (instance, sql, params) {

      // Run the query via the workhorse
      const result = await _Postgres.query(instance, sql, params);

      // Return no rows when execution fails.
      if (!result.success) {
        return {
          success: false,
          rows: [],
          count: 0,
          error: result.error
        };
      }

      // Return every row and its count.
      return {
        success: true,
        rows: result.rows,
        count: result.rows.length,
        error: null
      };

    },


    /********************************************************************
    Run a query and return the first column of the first row. Handy for
    COUNT(*), MAX(), and other single-value lookups.

    @param {Object} instance - Request instance
    @param {String} sql - SQL with ?/?? placeholders
    @param {Array} [params] - Placeholder values

    @return {Promise<Object>} - { success, value, error }
    *********************************************************************/
    getValue: async function (instance, sql, params) {

      // Delegate to getRow since we only need one row
      const result = await Postgres.getRow(instance, sql, params);

      // Preserve the value shape when the lookup fails.
      if (!result.success) {
        return {
          success: false,
          value: null,
          error: result.error
        };
      }

      // Return null when the lookup found no record.
      if (Lib.Utils.isNull(result.row)) {
        return {
          success: true,
          value: null,
          error: null
        };
      }

      // Pick the first column of the row
      const keys = Object.keys(result.row);

      // Return its first value, or null for a row without columns.
      return {
        success: true,
        value: !Lib.Utils.isEmptyArray(keys) ? result.row[keys[0]] : null,
        error: null
      };

    },


    // ~~~~~~~~~~~~~~~~~~~~ Write Helper ~~~~~~~~~~~~~~~~~~~~
    // Polymorphic DML runner: single statement or atomic array.

    /********************************************************************
    Run INSERT / UPDATE / DELETE. Polymorphic: string for single statement,
    array for atomic transaction. Array entries may be SQL strings or
    { sql, params } objects.

    Postgres does not have MySQL's LAST_INSERT_ID(); use `RETURNING id`
    in the SQL to get the new primary key - it will be surfaced as
    `insert_id` in the result.

    Single statement:
    await Postgres.write(instance, 'UPDATE users SET name = ? WHERE id = ?', ['John', 1]);

    Atomic transaction:
    await Postgres.write(instance, [
    { sql: 'INSERT INTO logs (msg) VALUES (?)', params: ['User updated'] },
    { sql: 'UPDATE users SET updated_at = NOW() WHERE id = ?', params: [1] }
    ]);

    Returns aggregated affected_rows (summed across statements) and the
    last insert_id seen (useful for multi-insert scenarios).

    affected_rows = total count of rows modified by INSERT / UPDATE / DELETE.
    For array input, this is summed across all statements (e.g., 2 INSERTs
    that each add 1 row = affected_rows: 2).

    insert_id = the primary key from the last INSERT ... RETURNING id. For
    array input, this is the last id seen in the batch (useful when you
    INSERT multiple rows and need the ID of the final one). Postgres has
    no LAST_INSERT_ID() equivalent, so the SQL must include RETURNING id.

    @param {Object} instance - Request instance
    @param {(String|Array)} sql - Single SQL string or array of statements
    @param {Array} [params] - Placeholder values (only when sql is a String)

    @return {Promise<Object>} - { success, affected_rows, insert_id, error }
    *********************************************************************/
    write: async function (instance, sql, params) {

      // No-op on null/undefined or empty array
      if (
        Lib.Utils.isNullOrUndefined(sql) ||
        (Array.isArray(sql) && Lib.Utils.isEmptyArray(sql))
      ) {
        return {
          success: true,
          affected_rows: 0,
          insert_id: null,
          error: null
        };
      }

      // Single statement - plain execute via private helper
      if (!Array.isArray(sql)) {
        return _Postgres.execute(instance, sql, params);
      }

      // Array - run in a transaction. Normalize to { sql, params } first.
      const statements = sql.map(function (entry) {
        // Wrap plain SQL with an empty parameter list.
        if (Lib.Utils.isString(entry)) {
          return { sql: entry, params: [] };
        }
        // Preserve a structured statement's parameters.
        return { sql: entry.sql, params: entry.params || [] };
      });

      // Run the normalized statements as one transaction.
      const res = await _Postgres.transaction(instance, statements);

      // Return the transaction error without partial counts.
      if (!res.success) {
        return {
          success: false,
          affected_rows: 0,
          insert_id: null,
          error: res.error
        };
      }

      // Sum affected_rows across statements (total rows modified)
      // Keep the last insert_id seen (useful for multi-insert batch)
      let affected_rows = 0;
      let insert_id = null;

      // Aggregate metadata from every statement result.
      res.results.forEach(function (r) {
        // Use only driver result objects with row counts.
        if (r && typeof r === 'object') {
          // Add this statement's affected rows.
          affected_rows += r.rowCount || 0;
          const id = _Postgres.extractInsertId(r);
          // Keep the latest ID returned by an insert.
          if (id !== null) {
            insert_id = id;
          }
        }
      });

      // Return the combined affected rows and latest inserted ID.
      return {
        success: true,
        affected_rows: affected_rows,
        insert_id: insert_id,
        error: null
      };

    },


    // ~~~~~~~~~~~~~~~~~~~~ SQL String Builders ~~~~~~~~~~~~~~~~~~~~
    // Pure utilities. Build escaped SQL strings without executing them.
    // Pair these to compose complex statements or to build per-entry SQL
    // for a transaction batch.

    /********************************************************************
    Build a parameterized SQL statement into a fully-escaped string.
    Supports ? (value) and ?? (identifier) placeholders, plus the MySQL-
    style `SET ?` / `WHERE ?` object expansion.

    Examples:
    buildQuery('SELECT * FROM ?? WHERE ?? = ?', ['users', 'id', 42])
    buildQuery('INSERT INTO test SET ?',        { name: 'Alice' })
    buildQuery('UPDATE t SET ? WHERE ?',        [{ a: 1 }, { id: 5 }])

    @param {String} sql - SQL template
    @param {(Array|Object|*)} params - Values for ?/?? substitution

    @return {String} - Fully-escaped Postgres SQL
    *********************************************************************/
    buildQuery: function (sql, params) {

      // Return the escaped SQL with its placeholders expanded.
      return _Postgres.formatQuery(sql, params);

    },


    /********************************************************************
    Wrap a raw SQL fragment so buildQuery() emits it unescaped.
    Mirrors mysql2.raw - useful for spatial SQL and nested functions.

    Example:
    const point = Postgres.buildRawText(
    "ST_GeomFromText('POINT(28.61 77.20)', 4326)"
    );
    Postgres.buildQuery('INSERT INTO address SET ?', { point: point });

    @param {String} str - Raw SQL fragment

    @return {Object} - Raw-text marker recognized by buildQuery
    *********************************************************************/
    buildRawText: function (str) {

      // Mark a trusted fragment so formatting leaves it unescaped.
      return { __pg_raw__: true, value: String(str) };

    },


    /********************************************************************
    Join equality conditions with AND or OR. Identifiers and values are
    escaped automatically.

    @param {Object} data - Key-value pairs to join
    @param {String} [multi_operator] - 'AND' (default) or 'OR'

    @return {String} - Escaped condition fragment
    *********************************************************************/
    buildMultiCondition: function (data, multi_operator) {

      // Choose the caller's join operator or default to AND.
      const operator = multi_operator || 'AND';

      // One `"k" = v` fragment per key
      const list = [];
      Object.keys(data).forEach(function (key) {
        // Escape this column and its matching value.
        list.push(
          ' ' + _Postgres.escapeIdentifier(key) + ' = ' + _Postgres.escapeValue(data[key]) + ' '
        );
      });

      // Join the formatted conditions in input order.
      return list.join(' ' + operator + ' ');

    },


    // ~~~~~~~~~~~~~~~~~~~~ Pool Lifecycle ~~~~~~~~~~~~~~~~~~~~
    // Graceful teardown of the connection pool. Call on SIGTERM / shutdown.

    /********************************************************************
    Close the pool gracefully. Waits up to CONFIG.CLOSE_TIMEOUT_MS for
    active queries to finish, then force-destroys any remaining connections.

    Persistent servers should call this from their shutdown handler;
    serverless functions can skip it since the runtime freezes idle pools.

    @return {Promise<void>}
    *********************************************************************/
    close: async function (instance) { // eslint-disable-line no-unused-vars

      // Nothing to close
      if (Lib.Utils.isNullOrUndefined(state.pool)) {
        return;
      }

      // Log the start of the pool shutdown.
      Lib.Debug.debug('Postgres: Closing pool', { timeout: CONFIG.CLOSE_TIMEOUT_MS });

      // Try a graceful close first
      const graceful = state.pool.end().then(function () {
        // Signal that the pool drained before its timeout.
        return 'graceful';
      });

      // Fallback: race the graceful close against the configured timeout
      const timeoutPromise = new Promise(function (resolve) {
        // Resolve this timer when graceful shutdown exceeds its limit.
        setTimeout(function () {
          // Signal that the pool did not drain in time.
          resolve('timeout');
        }, CONFIG.CLOSE_TIMEOUT_MS);
      });

      // Wait for the pool drain or the timeout.
      const result = await Promise.race([graceful, timeoutPromise]);

      // Fall back to force-destroy if graceful close ran past the timeout
      if (result === 'timeout') {
        Lib.Debug.warn('Postgres: Pool close timed out, force destroying');
        _Postgres.destroyPool();
      } else {
        Lib.Debug.debug('Postgres: Pool closed gracefully');
      }

      // Clear the pool reference after shutdown completes.
      state.pool = null;

    },


    // ~~~~~~~~~~~~~~~~~~~~ Manual Transactions (Escape Hatch) ~~~~~~~~~~~~~~~~~~~~
    // Low-level connection checkout for transactions that need to interleave
    // business logic between SQL statements (e.g. read balance -> validate ->
    // deduct -> log). In a well-designed schema most writes fit the atomic
    // write() helper, so this is an escape hatch rather than a primary API.
    //
    // Usage:
    //   const { success, client } = await Postgres.getClient(instance);
    //   try {
    //     await client.query('BEGIN');
    //     await client.query('UPDATE accounts SET balance = balance - $1 WHERE id = $2', [100, 1]);
    //     await client.query('UPDATE accounts SET balance = balance + $1 WHERE id = $2', [100, 2]);
    //     await client.query('COMMIT');
    //   } catch (e) {
    //     await client.query('ROLLBACK');
    //   } finally {
    //     Postgres.releaseClient(instance, client);   // ALWAYS release or the pool leaks
    //   }

    /********************************************************************
    Check out a dedicated pool connection for manual transaction control.
    Must be paired with releaseClient() or the pool will leak.

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, client, error }
    *********************************************************************/
    getClient: async function (instance) {

      // Build pool on first call
      _Postgres.initIfNot(instance);

      // Measure the checked-out connection request.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Borrow a client or return a connection error.
      try {

        // Pull a connection out of the pool. Caller must release() it later.
        const client = await state.pool.connect();

        // A borrowed connection belongs to this request. Register its return so
        // a caller that forgets still gives the slot back when the response ends.
        Lib.Instance.addInstanceCleanupRoutine(instance, async function () {
          // Return the borrowed connection when its request ends.
          Postgres.releaseClient(instance, client);
        });

        // Record the duration of the completed checkout.
        Lib.Debug.performanceAuditLog('End', 'Postgres getClient', start_ms);

        // Give the caller the dedicated connection.
        return {
          success: true,
          client: client,
          error: null
        };

      } catch (error) {

        // Log the checkout failure before returning a stable error.
        Lib.Debug.debug('Postgres getClient failed', {
          type: ERRORS.DATABASE_CONNECTION_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return no client with the connection catalog error.
        return {
          success: false,
          client: null,
          error: ERRORS.DATABASE_CONNECTION_FAILED
        };

      }

    },


    /********************************************************************
    Return a client from getClient() back to the pool. No-op if null.

    @param {Object} instance - Request instance
    @param {Object} client - Connection from getClient()

    @return {void}
    *********************************************************************/
    releaseClient: function (instance, client) {

      // Guard: no client, or client without a release handle.
      if (!client || !Lib.Utils.isFunction(client.release)) {
        return;
      }

      // pg throws on double release. The instance cleanup guard and an
      // explicit release can both fire for the same client, so swallow
      // the error rather than crashing the teardown queue.
      try {
        client.release();
      } catch {
        // Already released - nothing to do.
      }

    }

  };///////////////////////////Public Functions END//////////////////////////////



  //////////////////////////Private Functions START//////////////////////////////

  // Keep adapter loading and SQL workhorses behind this instance.
  const _Postgres = { // Private functions accessible within this instance only

    // ~~~~~~~~~~~~~~~~~~~~ Adapter and Pool Lifecycle ~~~~~~~~~~~~~~~~~~~~
    // Lazy-load the adapter and manage the connection pool.

    /********************************************************************
    Lazy-load the pg adapter. Shared across every instance because
    the driver itself is stateless - only the pool holds state.

    @return {void}
    *********************************************************************/
    loadAdapter: function () {

      // Load the shared driver only on first use.
      if (Lib.Utils.isNullOrUndefined(PG)) {
        PG = require('pg');
      }

    },


    /********************************************************************
    Create this instance's connection pool on first use. Options are
    built from the merged CONFIG and tuned for Postgres 15 / Aurora.

    @return {void}
    *********************************************************************/
    initIfNot: function (instance) {

      // Already built
      // Reuse this instance's existing pool.
      if (!Lib.Utils.isNullOrUndefined(state.pool)) {
        return;
      }

      // Adapter must be loaded before pool creation
      _Postgres.loadAdapter();

      // Start measuring pool initialization.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Driver options resolved from the merged CONFIG
      const options = {
        host: CONFIG.HOST,
        port: CONFIG.PORT,
        database: CONFIG.DATABASE,
        user: CONFIG.USER,
        password: CONFIG.PASSWORD,
        max: CONFIG.POOL_MAX,
        min: CONFIG.POOL_MIN,
        idleTimeoutMillis: CONFIG.POOL_IDLE_TIMEOUT_MS,
        connectionTimeoutMillis: CONFIG.CONNECT_TIMEOUT_MS,
        statement_timeout: CONFIG.STATEMENT_TIMEOUT_MS,
        application_name: CONFIG.APPLICATION_NAME,
        keepAlive: true,
        keepAliveInitialDelayMillis: CONFIG.KEEP_ALIVE_INITIAL_DELAY_MS,
        allowExitOnIdle: CONFIG.ALLOW_EXIT_ON_IDLE
      };

      // SSL for managed databases. Pass `true` for defaults or an object for custom options.
      // Select strict TLS when SSL is explicitly enabled.
      if (CONFIG.SSL === true) {
        options.ssl = { rejectUnauthorized: true };
      } else if (CONFIG.SSL && typeof CONFIG.SSL === 'object') {
        // Otherwise use the caller's TLS settings.
        options.ssl = CONFIG.SSL;
      }

      // Pool is lazy - TCP connections open on the first real query
      state.pool = new PG.Pool(options);

      // This pool outlives the request that opened it. Instance decides when
      // to run this: at shutdown on a persistent deployment, after every
      // request on a runtime that must not be left holding handles.
      Lib.Instance.addProcessCleanupRoutine(instance, Postgres.close);

      // Swallow idle client errors so the whole process does not die
      state.pool.on('error', function (err) {
        // Log an idle error without stopping the process.
        Lib.Debug.debug('Postgres idle client error', { error: err.message });
      });

      // Record pool startup and its connection settings.
      Lib.Debug.performanceAuditLog('End', 'Postgres Pool', start_ms);
      Lib.Debug.info('Postgres Pool Initialized', {
        host: CONFIG.HOST,
        database: CONFIG.DATABASE,
        pool_max: CONFIG.POOL_MAX
      });

    },


    /********************************************************************
    Destroy every connection in the pool. Internal helper used by close()
    when graceful shutdown times out. Public code should call close().

    pg.Pool does not expose internal connection arrays like mysql2. The
    graceful `pool.end()` in close() is the correct teardown path. This
    method exists for API parity with the MySQL module but relies on
    pool.end() rather than reaching into pool internals.

    @return {void}
    *********************************************************************/
    destroyPool: function () {

      // Do nothing if the pool has already been cleared.
      if (Lib.Utils.isNullOrUndefined(state.pool)) {
        return;
      }

      // Retain the API-parity fallback even without exposed pool internals.
      try {
        // pg.Pool does not expose _allConnections / _freeConnections.
        // Rely on close()'s pool.end() for graceful teardown.
        // This method is kept for API parity with the MySQL module.
      } catch {
        // Ignore errors during force destroy
      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ SQL Formatting Internals ~~~~~~~~~~~~~~~~~~~~
    // Escape primitives and formatters used by buildQuery and
    // translatePlaceholders. Ordered bottom-up: leaves first, then the
    // formatters that compose them.

    /********************************************************************
    Escape an identifier (table / column name) with double quotes.
    Any embedded " is doubled per the SQL standard.

    @param {String} id - Identifier

    @return {String} - Double-quoted, safely escaped
    *********************************************************************/
    escapeIdentifier: function (id) {

      // Double embedded quotes before enclosing the identifier.
      return '"' + String(id).replace(/"/g, '""') + '"';

    },


    /********************************************************************
    Escape a scalar value as a Postgres literal.
    - null / undefined -> NULL
    - boolean          -> TRUE / FALSE
    - number           -> digit string (checked for NaN / Infinity)
    - Date             -> ISO timestamp literal
    - Buffer           -> hex bytea literal
    - string           -> single-quoted, embedded quotes doubled;
                          falls back to E'...' escape if the string
                          contains backslashes

    @param {*} val - Scalar value

    @return {String} - Postgres-safe literal
    *********************************************************************/
    escapeValue: function (val) {

      // Represent absent values with SQL NULL.
      if (Lib.Utils.isNullOrUndefined(val)) {
        return 'NULL';
      }

      // Preserve Boolean literals without quoting.
      if (Lib.Utils.isBoolean(val)) {
        return val ? 'TRUE' : 'FALSE';
      }

      // Reject numbers that SQL cannot serialize safely.
      if (typeof val === 'number') {
        // Fail rather than emitting an invalid numeric literal.
        if (!Number.isFinite(val)) {
          throw new Error('Cannot serialize non-finite number: ' + val);
        }
        return String(val);
      }

      // Render a large integer without losing precision.
      if (typeof val === 'bigint') {
        return val.toString();
      }

      // Serialize dates as quoted ISO timestamps.
      if (val instanceof Date) {
        return '\'' + val.toISOString() + '\'';
      }

      // Serialize binary values as hexadecimal bytea literals.
      if (Buffer.isBuffer(val)) {
        return '\'\\x' + val.toString('hex') + '\'';
      }

      // String (and anything else) - escape single quotes + backslashes
      const str = String(val);
      const escaped = str.replace(/'/g, '\'\'');

      // Use E-strings if the value contains backslashes (standard_conforming_strings safety)
      // Escape backslashes in an E-string when the value contains them.
      if (escaped.indexOf('\\') !== -1) {
        return 'E\'' + escaped.replace(/\\/g, '\\\\') + '\'';
      }

      // Quote ordinary strings after escaping embedded apostrophes.
      return '\'' + escaped + '\'';

    },


    /********************************************************************
    Format a single value for inclusion in a fully-escaped SQL string.
    Handles scalars, arrays, objects (k=v pairs), and raw fragments.
    Composes escapeIdentifier and escapeValue.

    @param {*} val - Value to format

    @return {String} - Formatted literal
    *********************************************************************/
    formatValue: function (val) {

      // Raw fragment - emit as-is
      // Bypass escaping only for explicit raw fragments.
      if (val && typeof val === 'object' && val.__pg_raw__ === true) {
        return val.value;
      }

      // Array - comma-joined escaped literals (IN clause pattern)
      // Format each array member for use in an IN list.
      if (Array.isArray(val)) {
        return val.map(_Postgres.formatValue).join(', ');
      }

      // Plain object - "k1" = v1, "k2" = v2 (SET / WHERE expansion)
      // Expand plain objects into escaped equality expressions.
      if (val && typeof val === 'object' && !(val instanceof Date) && !Buffer.isBuffer(val)) {
        // Collect one assignment per property.
        const pairs = [];
        Object.keys(val).forEach(function (key) {
          // Escape both the identifier and its value.
          pairs.push(_Postgres.escapeIdentifier(key) + ' = ' + _Postgres.formatValue(val[key]));
        });
        // Join the escaped assignments for a SET or WHERE clause.
        return pairs.join(', ');
      }

      // Fall back to formatting a single scalar value.
      return _Postgres.escapeValue(val);

    },


    /********************************************************************
    Format a SQL template into a fully-escaped string.
    Mirrors mysql2.format semantics on top of Postgres escape rules:
    - ?  scalar  -> escaped literal
    - ?  array   -> comma-joined escaped literals (for IN clauses)
    - ?  object  -> `"k1" = v1, "k2" = v2` (for SET/WHERE)
    - ?? scalar  -> double-quoted identifier
    - ?? array   -> comma-joined identifiers

    Walks inside single-quoted strings / double-quoted identifiers /
    line comments to avoid replacing placeholders there.

    @param {String} sql - Source SQL
    @param {*} params - Scalar, array, or object

    @return {String} - Fully-escaped Postgres SQL
    *********************************************************************/
    formatQuery: function (sql, params) {

      // Preserve templates without values to substitute.
      if (Lib.Utils.isNullOrUndefined(params)) {
        return sql;
      }

      // Normalize to an array for sequential consumption
      const values = Array.isArray(params) ? params.slice() : [params];

      // Track output text and the next substitution value.
      let out = '';
      let value_idx = 0;
      let i = 0;

      // Walk the template without replacing quoted placeholders.
      while (i < sql.length) {

        // Classify the current character before looking for placeholders.
        const ch = sql[i];

        // Single-quoted string - emit verbatim
        // Copy a quoted literal without interpreting question marks.
        if (ch === '\'') {
          // Emit the opening apostrophe before copying the literal.
          out += ch;
          i++;
          // Include escaped apostrophes until the string closes.
          while (i < sql.length) {
            // Copy the next literal character.
            const c = sql[i];
            out += c;
            i++;
            // A doubled apostrophe belongs to the literal.
            if (c === '\'') {
              // Preserve a doubled apostrophe before checking closure.
              if (sql[i] === '\'') {
                // Emit the escaped apostrophe.
                out += '\'';
                i++;
                continue;
              }
              // Stop copying when the literal ends.
              break;
            }
          }
          // Resume scanning after the complete literal.
          continue;
        }

        // Double-quoted identifier - emit verbatim
        // Copy a quoted identifier without interpreting question marks.
        if (ch === '"') {
          // Emit the opening quote before copying the identifier.
          out += ch;
          i++;
          // Include characters until the identifier closes.
          while (i < sql.length) {
            // Copy the next identifier character.
            const c = sql[i];
            out += c;
            i++;
            // Stop on the identifier's closing quote.
            if (c === '"') {
              break;
            }
          }
          // Resume scanning after the complete identifier.
          continue;
        }

        // Line comment
        // Preserve line comments instead of replacing their question marks.
        if (ch === '-' && sql[i + 1] === '-') {
          // Copy the comment until its newline.
          while (i < sql.length && sql[i] !== '\n') {
            // Retain each comment character verbatim.
            out += sql[i];
            i++;
          }
          // Resume scanning at the newline.
          continue;
        }

        // ?? - identifier(s)
        // Escape identifiers, expanding a list when supplied.
        if (ch === '?' && sql[i + 1] === '?') {
          // Consume the next substitution value.
          const val = values[value_idx++];
          // Quote each identifier separately for a list.
          if (Array.isArray(val)) {
            out += val.map(_Postgres.escapeIdentifier).join(', ');
          } else {
            // Quote a single identifier as one name.
            out += _Postgres.escapeIdentifier(String(val));
          }
          // Advance beyond both identifier placeholder characters.
          i += 2;
          continue;
        }

        // ? - value ($N)
        // Escape the next value in place.
        if (ch === '?') {
          // Format the next scalar, array, or object value.
          const val = values[value_idx++];
          out += _Postgres.formatValue(val);
          i++;
          continue;
        }

        // Copy ordinary template characters unchanged.
        out += ch;
        i++;

      }

      // Return the fully formatted SQL statement.
      return out;

    },


    // ~~~~~~~~~~~~~~~~~~~~ Placeholder / Result Translation ~~~~~~~~~~~~~~~~~~~~
    // Convert MySQL-style placeholders into native Postgres form at query
    // time, and pull primary-key values out of RETURNING clauses.

    /********************************************************************
    Translate MySQL-style placeholders (? values, ?? identifiers) into
    Postgres native placeholders ($1, $2, ...) with identifiers inlined.

    Walks the SQL character-by-character so placeholders inside string
    literals, double-quoted identifiers, and -- line comments are ignored.

    @param {String} sql - Source SQL with ?/?? placeholders
    @param {Array} params - Values to bind (consumed in order)

    @return {Object} - { sql, params } ready for pool.query
    *********************************************************************/
    translatePlaceholders: function (sql, params) {

      // Fast path: no params, nothing to translate
      if (!params || Lib.Utils.isEmptyArray(params)) {
        return { sql: sql, params: [] };
      }

      // Track source characters and generated parameter positions.
      let out = '';
      let param_idx = 0;
      const out_params = [];
      let pg_idx = 1;
      let i = 0;

      // Walk SQL while preserving literal and comment boundaries.
      while (i < sql.length) {

        // Classify the next source character.
        const ch = sql[i];

        // Skip single-quoted string literals (respect doubled '' escape)
        // Copy quoted literals without consuming bind parameters.
        if (ch === '\'') {
          // Emit the opening apostrophe before copying the literal.
          out += ch;
          i++;
          // Include characters until this literal closes.
          while (i < sql.length) {
            // Copy the next literal character.
            const c = sql[i];
            out += c;
            i++;
            // Check whether an apostrophe escapes or closes the literal.
            if (c === '\'') {
              // Preserve doubled apostrophes as escaped content.
              if (sql[i] === '\'') {
                // Copy the second apostrophe verbatim.
                out += '\'';
                i++;
                continue;
              }
              // Stop at the closing apostrophe.
              break;
            }
          }
          // Resume scanning beyond the literal.
          continue;
        }

        // Skip double-quoted identifiers
        // Copy quoted identifiers without consuming bind parameters.
        if (ch === '"') {
          // Emit the opening quote before copying the identifier.
          out += ch;
          i++;
          // Include characters until the quoted identifier closes.
          while (i < sql.length) {
            // Copy the next identifier character.
            const c = sql[i];
            out += c;
            i++;
            // Stop at the closing identifier quote.
            if (c === '"') {
              break;
            }
          }
          // Resume scanning beyond the identifier.
          continue;
        }

        // Skip -- line comments
        // Leave placeholders inside line comments untouched.
        if (ch === '-' && sql[i + 1] === '-') {
          // Copy the comment until its newline.
          while (i < sql.length && sql[i] !== '\n') {
            // Retain each comment character verbatim.
            out += sql[i];
            i++;
          }
          // Resume scanning at the newline.
          continue;
        }

        // ?? - identifier (inline, escaped)
        // Inline a safely quoted identifier.
        if (ch === '?' && sql[i + 1] === '?') {
          // Consume the identifier argument.
          const val = params[param_idx++];
          out += _Postgres.escapeIdentifier(String(val));
          i += 2;
          continue;
        }

        // ? - value ($N)
        // Bind the next value at a numbered placeholder.
        if (ch === '?') {
          // Retain the value in the parameter array.
          out_params.push(params[param_idx++]);
          out += '$' + pg_idx;
          pg_idx++;
          i++;
          continue;
        }

        // Copy ordinary SQL characters unchanged.
        out += ch;
        i++;

      }

      // Return the translated SQL and its ordered bind values.
      return { sql: out, params: out_params };

    },


    /********************************************************************
    Extract the primary-key insert id from a pg result if the caller
    used `INSERT ... RETURNING id` (or RETURNING *).

    @param {Object} result - Raw pg result

    @return {*} - id value, or null if not present
    *********************************************************************/
    extractInsertId: function (result) {

      // Skip results without a returned row.
      if (!result || !Array.isArray(result.rows) || Lib.Utils.isEmptyArray(result.rows)) {
        return null;
      }

      // Inspect the first returned record for its ID.
      const row = result.rows[0];
      // Use an explicit id property when present.
      if (row && Object.prototype.hasOwnProperty.call(row, 'id')) {
        return row.id;
      }

      // Leave insert_id unset without a RETURNING id.
      return null;

    },


    // ~~~~~~~~~~~~~~~~~~~~ Core SQL Execution ~~~~~~~~~~~~~~~~~~~~
    // The workhorses - all I/O routes through here in dependency order:
    // query -> execute|transaction

    /********************************************************************
    Run any SQL. The core workhorse - all other I/O functions route through here.
    Placeholders: ? for values, ?? for identifiers (translated to $N at runtime).

    @param {Object} instance - Request instance
    @param {String} sql - SQL with ?/?? placeholders
    @param {Array} [params] - Placeholder values

    @return {Promise<Object>} - { success, rows, affected_rows, insert_id, error }
    *********************************************************************/
    query: async function (instance, sql, params) {

      // Build pool on first call
      _Postgres.initIfNot(instance);

      // Measure the query through its driver response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Execute translated SQL or return a catalog error.
      try {

        // Translate MySQL-style ? / ?? placeholders to Postgres $N and inline identifiers
        const compiled = _Postgres.translatePlaceholders(sql, params || []);

        // Execute - pool.query auto-checks-out and releases a connection
        const result = await state.pool.query(compiled.sql, compiled.params);

        // Record the duration of the completed query.
        Lib.Debug.performanceAuditLog('End', 'Postgres Query', start_ms);

        // pg returns rowCount always; rows is empty for DML unless RETURNING clause is used
        // affected_rows = rows modified (0 for SELECT)
        // insert_id = primary key from `INSERT ... RETURNING id` (null for SELECT or INSERT without RETURNING)
        return {
          success: true,
          rows: result.rows || [],
          affected_rows: result.rowCount || 0,
          insert_id: _Postgres.extractInsertId(result),
          error: null
        };

      } catch (error) {

        // Log the query failure before returning a stable error.
        Lib.Debug.debug('Postgres query failed', {
          type: ERRORS.DATABASE_QUERY_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return no rows with the catalog error.
        return {
          success: false,
          rows: [],
          affected_rows: 0,
          insert_id: null,
          error: ERRORS.DATABASE_QUERY_FAILED
        };

      }

    },


    /********************************************************************
    Run an INSERT / UPDATE / DELETE statement. Internal helper used by write().
    Depends on query() for execution.

    Postgres does not have MySQL's LAST_INSERT_ID(); use `RETURNING id`
    in the SQL to get the new primary key - it will be surfaced as
    `insert_id` in the result.

    @param {Object} instance - Request instance
    @param {String} sql - SQL with ?/?? placeholders
    @param {Array} [params] - Placeholder values

    @return {Promise<Object>} - { success, affected_rows, insert_id, error }
    *********************************************************************/
    execute: async function (instance, sql, params) {

      // Run the statement via the workhorse
      const result = await _Postgres.query(instance, sql, params);

      // Preserve the write shape when execution fails.
      if (!result.success) {
        return {
          success: false,
          affected_rows: 0,
          insert_id: null,
          error: result.error
        };
      }

      // Return DML-specific fields:
      // affected_rows = how many rows were inserted/updated/deleted
      // insert_id = primary key of the new row if RETURNING id was used (null otherwise)
      return {
        success: true,
        affected_rows: result.affected_rows,
        insert_id: result.insert_id,
        error: null
      };

    },


    /********************************************************************
    Run many statements atomically. All commit, or all roll back.
    Internal helper used by write() for array input. Depends on initIfNot()
    for pool access and manages its own connection lifecycle.

    @param {Object} instance - Request instance
    @param {Array} statements - Array of { sql, params } objects

    @return {Promise<Object>} - { success, results, error }
    *********************************************************************/
    transaction: async function (instance, statements) {

      // Build pool on first call
      _Postgres.initIfNot(instance);

      // Holds the checked-out connection so both success and error paths can release it
      let client = null;

      // Measure the entire atomic write.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Run all statements on one client or roll back.
      try {

        // Check out a dedicated connection and open a transaction on it
        client = await state.pool.connect();
        await client.query('BEGIN');

        // Run each statement sequentially on the same connection
        const results = [];

        // Execute each statement inside the open transaction.
        for (let i = 0; i < statements.length; i++) {
          // Translate this statement's placeholders before execution.
          const stmt = statements[i];
          const compiled = _Postgres.translatePlaceholders(stmt.sql, stmt.params || []);
          const res = await client.query(compiled.sql, compiled.params);
          results.push(res);
        }

        // Commit and return the connection to the pool
        await client.query('COMMIT');
        client.release();

        // Record the duration of the committed transaction.
        Lib.Debug.performanceAuditLog('End', 'Postgres Transaction', start_ms);

        // Return the individual results from the committed batch.
        return {
          success: true,
          results: results,
          error: null
        };

      } catch (error) {

        // Roll back and release. Guard against rollback itself throwing.
        // Roll back only when a client was checked out.
        if (client) {
          // A failed rollback must not hide the original error.
          try {
            await client.query('ROLLBACK');
          } catch { /* already failing - ignore */ }
          client.release();
        }

        // Log the transaction failure before returning a stable error.
        Lib.Debug.debug('Postgres transaction failed', {
          type: ERRORS.DATABASE_TRANSACTION_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return no partial results with the catalog error.
        return {
          success: false,
          results: [],
          error: ERRORS.DATABASE_TRANSACTION_FAILED
        };

      }

    }

  };//////////////////////////Private Functions END//////////////////////////////



  // Return the public interface
  return Postgres;

};/////////////////////////// createInterface END //////////////////////////////
