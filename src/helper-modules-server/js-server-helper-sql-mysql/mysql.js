// Info: MySQL client with connection pooling.
//
// Compatibility: MySQL 8.0.44+ / mysql2 driver 3.x
//
// Factory pattern: each loader call returns an independent instance with
// its own pool and config. Useful for multi-db or reader/writer splits.
// Driver and pool are both lazy-loaded on first query.
import { createRequire } from 'node:module';
import CONFIG_DEFAULTS from './mysql.config.js';
import ERRORS_CATALOG from './mysql.errors.js';
import createValidators from './mysql.validators.js';
const require = createRequire(import.meta.url);


// mysql2 ships two entry points. Both are cached once and shared across
// all instances, since they are stateless (only the pool holds state).
//   - 'mysql2'         -> format() and raw(), used by buildQuery/buildRawText
//   - 'mysql2/promise' -> createPool() with async/await, used by initIfNot
// The promise build does not re-export format()/raw(), so we need both.
let MySQLDriver = null;
let MySQLDriverPromise = null;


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
  const MySQL = { // Public functions accessible by other modules

    // ~~~~~~~~~~~~~~~~~~~~ Read Helpers ~~~~~~~~~~~~~~~~~~~~
    // Typed wrappers over query() for common SELECT shapes.

    /********************************************************************
    Run a SELECT and return the result in the most appropriate shape:
    0 rows             -> null
    1 row, 1 column  -> scalar value
    1 row, N columns -> row object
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
      const res = await _MySQL.query(instance, sql, params);

      // Bubble up the error, keeping the function's own shape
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
      const result = await _MySQL.query(instance, sql, params);

      // Bubble up the error, keeping the function's own shape
      if (!result.success) {
        return {
          success: false,
          row: null,
          error: result.error
        };
      }

      // Pick the first row, or null if the result set is empty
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
      const result = await _MySQL.query(instance, sql, params);

      // Bubble up the error, keeping the function's own shape
      if (!result.success) {
        return {
          success: false,
          rows: [],
          count: 0,
          error: result.error
        };
      }

      // Return every row plus a convenience count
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
      const result = await MySQL.getRow(instance, sql, params);

      // Bubble up the error, keeping the function's own shape
      if (!result.success) {
        return {
          success: false,
          value: null,
          error: result.error
        };
      }

      // No row -> null value (not an error)
      if (Lib.Utils.isNull(result.row)) {
        return {
          success: true,
          value: null,
          error: null
        };
      }

      // Pick the first column of the row
      const keys = Object.keys(result.row);

      // Return the first value, or null for a row without columns.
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

    Single statement:
    await MySQL.write(instance, 'UPDATE users SET name = ? WHERE id = ?', ['John', 1]);

    Atomic transaction:
    await MySQL.write(instance, [
    { sql: 'INSERT INTO logs (msg) VALUES (?)', params: ['User updated'] },
    { sql: 'UPDATE users SET updated_at = NOW() WHERE id = ?', params: [1] }
    ]);

    Returns aggregated affected_rows (summed across statements) and the
    last insert_id seen (useful for multi-insert scenarios).

    affected_rows = total count of rows modified by INSERT / UPDATE / DELETE.
    For array input, this is summed across all statements (e.g., 2 INSERTs
    that each add 1 row = affected_rows: 2).

    insert_id = the auto-increment primary key from the last INSERT. For
    array input, this is the last insertId seen in the batch (useful when
    you INSERT multiple rows and need the ID of the final one).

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
        return _MySQL.execute(instance, sql, params);
      }

      // Array - run in a transaction. Normalize to { sql, params } first.
      const statements = sql.map(function (entry) {
        // Wrap a plain SQL string with an empty parameter list.
        if (Lib.Utils.isString(entry)) {
          return { sql: entry, params: [] };
        }
        // Preserve the parameters of a structured statement.
        return { sql: entry.sql, params: entry.params || [] };
      });

      // Run the normalized statements as one transaction.
      const res = await _MySQL.transaction(instance, statements);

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

      // Combine the result metadata from every statement.
      res.results.forEach(function (r) {
        // Sum the counts from each successful statement.
        if (r && typeof r === 'object' && !Array.isArray(r)) {
          // Include the number of changed rows in the batch total.
          affected_rows += r.affectedRows || 0;
          // Keep the most recent generated ID for the caller.
          if (r.insertId) {
            insert_id = r.insertId;
          }
        }
      });

      // Return the combined affected-row count and last inserted ID.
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
    Compile a parameterized SQL template into a fully-escaped string.
    Uses ? for values and ?? for identifiers. Pair with buildRawText()
    for fragments that must not be escaped.

    Examples:
    buildQuery('SELECT * FROM ?? WHERE ?? = ?', ['users', 'id', 42])
    buildQuery('INSERT INTO test SET ?',        { name: 'Alice' })
    buildQuery('UPDATE t SET ? WHERE ?',        [{ a: 1 }, { id: 5 }])

    @param {String} sql - SQL template with ?/?? placeholders
    @param {(Array|Object|*)} params - Values to substitute

    @return {String} - Fully-escaped SQL
    *********************************************************************/
    buildQuery: function (sql, params) {

      // Load the SQL formatter before compiling placeholders.
      _MySQL.loadAdapter();
      // Return the escaped SQL statement.
      return MySQLDriver.format(sql, params);

    },


    /********************************************************************
    Mark a SQL fragment as raw so buildQuery() leaves it unescaped.
    Use for spatial functions, nested sub-queries, and similar fragments.

    Example:
    const point = Lib.SqlDB.buildRawText(
    "ST_GeomFromText('POINT(28.61 77.20)', 4326)"
    );
    Lib.SqlDB.buildQuery('INSERT INTO address SET ?', {
    city: 'Delhi',
    point: point
    });

    @param {String} str - Raw SQL fragment

    @return {Object} - Raw marker understood by mysql2.format
    *********************************************************************/
    buildRawText: function (str) {

      // Load the formatter before marking a trusted fragment.
      _MySQL.loadAdapter();
      // Return the fragment as a raw SQL value.
      return MySQLDriver.raw(str);

    },


    /********************************************************************
    Join equality conditions with AND or OR. Identifiers and values are
    escaped automatically.

    @param {Object} data - Key-value pairs to join
    @param {String} [multi_operator] - 'AND' (default) or 'OR'

    @return {String} - Escaped condition fragment
    *********************************************************************/
    buildMultiCondition: function (data, multi_operator) {

      // Load the formatter used for each equality fragment.
      _MySQL.loadAdapter();

      // Choose the caller's join operator or default to AND.
      const operator = multi_operator || 'AND';

      // One `?? = ?` fragment per key
      const list = [];
      Object.keys(data).forEach(function (key) {
        // Escape this column and its matching value.
        list.push(MySQLDriver.format(' ?? = ? ', [key, data[key]]));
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
      Lib.Debug.debug('MySQL: Closing pool', { timeout: CONFIG.CLOSE_TIMEOUT_MS });

      // Try a graceful close first
      const graceful = state.pool.end().then(function () {
        // Signal that the pool drained before the timeout.
        return 'graceful';
      });

      // Fallback: race the graceful close against the configured timeout
      const timeoutPromise = new Promise(function (resolve) {
        // Resolve this timer when graceful shutdown exceeds its limit.
        setTimeout(function () {
          // Signal that the graceful close took too long.
          resolve('timeout');
        }, CONFIG.CLOSE_TIMEOUT_MS);
      });

      // Wait for either the pool drain or the timeout.
      const result = await Promise.race([graceful, timeoutPromise]);

      // Fall back to force-destroy if graceful close ran past the timeout
      if (result === 'timeout') {
        Lib.Debug.warn('MySQL: Pool close timed out, force destroying');
        _MySQL.destroyPool();
      } else {
        Lib.Debug.debug('MySQL: Pool closed gracefully');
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
    //   const { success, client } = await MySQL.getClient(instance);
    //   try {
    //     await client.beginTransaction();
    //     await client.query('UPDATE accounts SET balance = balance - ? WHERE id = ?', [100, 1]);
    //     await client.query('UPDATE accounts SET balance = balance + ? WHERE id = ?', [100, 2]);
    //     await client.commit();
    //   } catch (e) {
    //     await client.rollback();
    //   } finally {
    //     MySQL.releaseClient(instance, client);   // ALWAYS release or the pool leaks
    //   }

    /********************************************************************
    Check out a dedicated pool connection for manual transaction control.
    Must be paired with releaseClient() or the pool will leak.

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, client, error }
    *********************************************************************/
    getClient: async function (instance) {

      // Build pool on first call
      _MySQL.initIfNot(instance);

      // Measure the checked-out connection request.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Borrow a client or return a connection error.
      try {

        // Pull a connection out of the pool. Caller must release() it later.
        const client = await state.pool.getConnection();

        // Register for request-scoped release so a caller that forgets
        // releaseClient() still returns the connection when the request ends.
        Lib.Instance.addInstanceCleanupRoutine(instance, async function () {
          // Return the borrowed connection when its request ends.
          MySQL.releaseClient(instance, client);
        });

        // Record the duration of the completed checkout.
        Lib.Debug.performanceAuditLog('End', 'MySQL getClient', start_ms);

        // Give the caller the dedicated connection.
        return {
          success: true,
          client: client,
          error: null
        };

      } catch (error) {

        // Log the checkout failure before returning a stable error.
        Lib.Debug.debug('MySQL getClient failed', {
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
    Safe on double release - mysql2 throws if release() is called twice
    on the same connection, so we wrap it in a try-catch.

    @param {Object} instance - Request instance
    @param {Object} client - Connection from getClient()

    @return {void}
    *********************************************************************/
    releaseClient: function (instance, client) {

      // Release only a live client with a release method.
      if (client && Lib.Utils.isFunction(client.release)) {
        // Ignore a duplicate release instead of failing request cleanup.
        try {
          client.release();
        } catch {
          // Already released - mysql2 throws on double release. Swallow.
        }
      }

    }

  };///////////////////////////Public Functions END//////////////////////////////



  //////////////////////////Private Functions START//////////////////////////////

  // Keep adapter loading and SQL execution behind this instance.
  const _MySQL = { // Private functions accessible within this instance only

    // ~~~~~~~~~~~~~~~~~~~~ Adapter and Pool Lifecycle ~~~~~~~~~~~~~~~~~~~~
    // Lazy-load the adapter and manage the connection pool.

    /********************************************************************
    Lazy-load the mysql2 adapter. Shared across every instance because
    the driver itself is stateless - only the pool holds state.

    @return {void}
    *********************************************************************/
    loadAdapter: function () {

      // Synchronous utilities (format, raw)
      if (Lib.Utils.isNullOrUndefined(MySQLDriver)) {
        MySQLDriver = require('mysql2');
      }

      // Promise-based pool API
      if (Lib.Utils.isNullOrUndefined(MySQLDriverPromise)) {
        MySQLDriverPromise = require('mysql2/promise');
      }

    },


    /********************************************************************
    Create this instance's connection pool on first use. Options are
    built from the merged CONFIG and tuned for MySQL 8+.

    @return {void}
    *********************************************************************/
    initIfNot: function (instance) {

      // Already built
      // Reuse this instance's existing pool.
      if (!Lib.Utils.isNullOrUndefined(state.pool)) {
        return;
      }

      // Adapter must be loaded before pool creation
      _MySQL.loadAdapter();

      // Start measuring pool initialization.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Driver options resolved from the merged CONFIG
      const options = {
        host: CONFIG.HOST,
        port: CONFIG.PORT,
        database: CONFIG.DATABASE,
        user: CONFIG.USER,
        password: CONFIG.PASSWORD,
        waitForConnections: true,
        connectionLimit: CONFIG.POOL_MAX,
        maxIdle: CONFIG.POOL_MAX_IDLE,
        queueLimit: CONFIG.POOL_QUEUE_LIMIT,
        enableKeepAlive: true,
        keepAliveInitialDelay: CONFIG.KEEP_ALIVE_INITIAL_DELAY_MS,
        multipleStatements: CONFIG.MULTIPLE_STATEMENTS,
        charset: CONFIG.CHARSET,
        timezone: CONFIG.TIMEZONE,
        connectTimeout: CONFIG.CONNECT_TIMEOUT_MS,
        idleTimeout: CONFIG.POOL_IDLE_TIMEOUT_MS,
        namedPlaceholders: false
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
      state.pool = MySQLDriverPromise.createPool(options);

      // This pool outlives the request that opened it. Instance decides
      // when to run this: at shutdown on a persistent deployment, after
      // every request on a runtime that must not be left holding handles.
      Lib.Instance.addProcessCleanupRoutine(instance, MySQL.close);

      // Swallow idle client errors so the whole process does not die.
      // Mirrors the Postgres driver's listener - an idle connection that
      // errors (server-side timeout, network blip) is logged and discarded
      // rather than surfacing as an unhandled emitter error.
      state.pool.on('error', function (err) {
        // Log idle errors without ending the process.
        Lib.Debug.debug('MySQL idle client error', { error: err.message });
      });

      // Record pool startup and its connection settings.
      Lib.Debug.performanceAuditLog('End', 'MySQL Pool', start_ms);
      Lib.Debug.info('MySQL Pool Initialized', {
        host: CONFIG.HOST,
        database: CONFIG.DATABASE,
        pool_max: CONFIG.POOL_MAX
      });

    },


    /********************************************************************
    Destroy every connection in the pool. Internal helper used by close()
    when graceful shutdown times out. Public code should call close().

    @return {void}
    *********************************************************************/
    destroyPool: function () {

      // Do nothing if the pool has already been cleared.
      if (Lib.Utils.isNullOrUndefined(state.pool)) {
        return;
      }

      // Best-effort destroy of both checked-out and idle connections.
      try {
        // Reach into the pool internals and destroy every connection
        // Tear down checked-out connections exposed by the driver.
        if (Array.isArray(state.pool._allConnections)) {
          state.pool._allConnections.forEach(function (conn) {
            // Destroy only a live connection with this capability.
            if (conn && typeof conn.destroy === 'function') {
              conn.destroy();
            }
          });
        }
        // Tear down idle connections exposed by the driver.
        if (Array.isArray(state.pool._freeConnections)) {
          state.pool._freeConnections.forEach(function (conn) {
            // Destroy only a live connection with this capability.
            if (conn && typeof conn.destroy === 'function') {
              conn.destroy();
            }
          });
        }
      } catch {
        // Ignore errors during force destroy
      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Core SQL Execution ~~~~~~~~~~~~~~~~~~~~
    // The workhorses - all I/O routes through here in dependency order:
    // query -> execute|transaction

    /********************************************************************
    Run any SQL. The core workhorse - all other I/O functions route through here.
    Placeholders: ? for values, ?? for identifiers.

    @param {Object} instance - Request instance
    @param {String} sql - SQL with ?/?? placeholders
    @param {Array} [params] - Placeholder values

    @return {Promise<Object>} - { success, rows, affected_rows, insert_id, error }
    *********************************************************************/
    query: async function (instance, sql, params) {

      // Build pool on first call
      _MySQL.initIfNot(instance);

      // Measure the query through its driver response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Execute the query or translate a driver failure.
      try {

        // Run the query. The pool checks out and releases a connection automatically.
        const [result] = await state.pool.query(sql, params || []);

        // Record the duration of the completed query.
        Lib.Debug.performanceAuditLog('End', 'MySQL Query', start_ms);

        // SELECT returns an array of rows; DML returns a ResultSetHeader object
        const is_header = !Array.isArray(result);

        // Shape a uniform response regardless of query type
        // affected_rows = rows modified (0 for SELECT)
        // insert_id = auto-increment ID from last INSERT (null for SELECT)
        return {
          success: true,
          rows: is_header ? [] : result,
          affected_rows: is_header ? (result.affectedRows || 0) : 0,
          insert_id: is_header ? (result.insertId || null) : null,
          error: null
        };

      } catch (error) {

        // Log the query failure before returning a stable error.
        Lib.Debug.debug('MySQL query failed', {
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

    @param {Object} instance - Request instance
    @param {String} sql - SQL with ?/?? placeholders
    @param {Array} [params] - Placeholder values

    @return {Promise<Object>} - { success, affected_rows, insert_id, error }
    *********************************************************************/
    execute: async function (instance, sql, params) {

      // Run the statement via the workhorse
      const result = await _MySQL.query(instance, sql, params);

      // Bubble up the error, keeping the function's own shape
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
      // insert_id = auto-increment ID of the new row (null for UPDATE/DELETE)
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
    @param {Array} statements - Array of { sql, params }

    @return {Promise<Object>} - { success, results, error }
    *********************************************************************/
    transaction: async function (instance, statements) {

      // Build pool on first call
      _MySQL.initIfNot(instance);

      // Holds the checked-out connection so both success and error paths can release it
      let conn = null;

      // Measure the entire atomic write.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Run all statements on one connection or roll back.
      try {

        // Check out a dedicated connection and open a transaction on it
        conn = await state.pool.getConnection();
        await conn.beginTransaction();

        // Run each statement sequentially on the same connection
        const results = [];

        // Execute each statement within the open transaction.
        for (let i = 0; i < statements.length; i++) {
          // Retain this statement's result for aggregation.
          const stmt = statements[i];
          const [rows] = await conn.query(stmt.sql, stmt.params || []);
          results.push(rows);
        }

        // Commit and return the connection to the pool
        await conn.commit();
        conn.release();

        // Record the duration of the committed transaction.
        Lib.Debug.performanceAuditLog('End', 'MySQL Transaction', start_ms);

        // Return the individual results from the committed batch.
        return {
          success: true,
          results: results,
          error: null
        };

      } catch (error) {

        // Roll back and release. Guard against rollback itself throwing.
        // Roll back only when a connection was checked out.
        if (conn) {
          // A failed rollback must not hide the original error.
          try {
            await conn.rollback();
          } catch { /* already failing - ignore */ }
          conn.release();
        }

        // Log the transaction failure before returning a stable error.
        Lib.Debug.debug('MySQL transaction failed', {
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
  return MySQL;

};/////////////////////////// createInterface END //////////////////////////////
