// Info: SQLite client built on the Node.js built-in 'node:sqlite' module.
//
// Compatibility: Node.js 24+ / SQLite 3.x (bundled)
//
// Factory pattern: each loader call returns an independent instance with
// its own database handle and config. Useful for multi-db scenarios
// (e.g. one cache DB + one analytics DB).
//
// Placeholder parity with js-server-helper-sql-mysql / js-server-helper-sql-postgres:
//   ?  - value (kept as-is, SQLite natively supports ? placeholders)
//   ?? - identifier (inlined as a double-quoted identifier)
// This keeps application code identical across MySQL, Postgres, and SQLite.
//
// API parity:
//   - Same public functions: get/getRow/getRows/getValue/write/close/
//     getClient/releaseClient/buildQuery/buildRawText/buildMultiCondition
//   - Same return shapes (success/error envelope, affected_rows, insert_id)
//   - SQLite has no pool - state.db holds a single synchronous handle.
//     I/O functions remain async to match the MySQL / Postgres interface.
//   - insert_id comes for free from SQLite's lastInsertRowid (no RETURNING
//     clause required, unlike Postgres).
import { createRequire } from 'node:module';
import CONFIG_DEFAULTS from './sqlite.config.js';
import ERRORS_CATALOG from './sqlite.errors.js';
import createValidators from './sqlite.validators.js';
const require = createRequire(import.meta.url);


// 'node:sqlite' is cached once and shared across all instances, since it is
// stateless - only the database handle holds state.
let SQLiteDriver = null;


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

  // Mutable per-instance state (db handle lives here)
  const state = {
    db: null
  };

  // Expose the query and lifecycle operations for this database instance.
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
@param {Object} state - Mutable state holder (db handle)

@return {Object} - Public interface for this module
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators, state) {

  ///////////////////////////Public Functions START//////////////////////////////
  const SQLite = { // Public functions accessible by other modules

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
      const res = await _SQLite.query(instance, sql, params);

      // Pass the query failure through without trying to shape its rows.
      if (!res.success) {
        return {
          success: false,
          result: null,
          has_multiple_rows: false,
          error: res.error
        };
      }

      // Shape successful rows according to their count and columns.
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

      // Return the lone column as a scalar.
      if (keys.length === 1) {
        return {
          success: true,
          result: rows[0][keys[0]],
          has_multiple_rows: false,
          error: null
        };
      }

      // Return the complete row when it has multiple columns.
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
      const result = await _SQLite.query(instance, sql, params);

      // Preserve the query failure rather than looking for a first row.
      if (!result.success) {
        return {
          success: false,
          row: null,
          error: result.error
        };
      }

      // Return the first row, or null when the query found none.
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
      const result = await _SQLite.query(instance, sql, params);

      // Return an empty row set with the query failure.
      if (!result.success) {
        return {
          success: false,
          rows: [],
          count: 0,
          error: result.error
        };
      }

      // Return every row and its count on success.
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
      const result = await SQLite.getRow(instance, sql, params);

      // Pass through an error from the row lookup.
      if (!result.success) {
        return {
          success: false,
          value: null,
          error: result.error
        };
      }

      // A missing row has no scalar value.
      if (Lib.Utils.isNull(result.row)) {
        return {
          success: true,
          value: null,
          error: null
        };
      }

      // Pick the first column of the row
      const keys = Object.keys(result.row);

      // Return the first column's value, or null for an empty row.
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

    Unlike Postgres, SQLite provides insert_id automatically via
    sqlite3_last_insert_rowid() - no RETURNING clause is required. For a
    table with INTEGER PRIMARY KEY (or ROWID), insert_id is the primary key.

    Single statement:
    await SQLite.write(instance, 'UPDATE users SET name = ? WHERE id = ?', ['John', 1]);

    Atomic transaction:
    await SQLite.write(instance, [
    { sql: 'INSERT INTO logs (msg) VALUES (?)', params: ['User updated'] },
    { sql: 'UPDATE users SET updated_at = ? WHERE id = ?', params: [new Date(), 1] }
    ]);

    Returns aggregated affected_rows (summed across statements) and the
    last insert_id seen (useful for multi-insert scenarios).

    affected_rows = total count of rows modified by INSERT / UPDATE / DELETE.
    For array input, this is summed across all statements.

    insert_id = the primary key of the last INSERT (sqlite3_last_insert_rowid).
    For array input, this is the last insert_id seen in the batch. Null for
    UPDATE / DELETE / DDL statements.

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
        return _SQLite.execute(instance, sql, params);
      }

      // Array - run in a transaction. Normalize to { sql, params } first.
      const statements = sql.map(function (entry) {
        // Wrap a bare SQL statement with an empty parameter list.
        if (Lib.Utils.isString(entry)) {
          return { sql: entry, params: [] };
        }

        // Keep the supplied statement and its optional parameters.
        return { sql: entry.sql, params: entry.params || [] };
      });

      // Run the normalized statements atomically.
      const res = await _SQLite.transaction(instance, statements);

      // Return the transaction error before aggregating its results.
      if (!res.success) {
        return {
          success: false,
          affected_rows: 0,
          insert_id: null,
          error: res.error
        };
      }

      // Sum affected_rows across statements; keep last insert_id seen
      let affected_rows = 0;
      let insert_id = null;

      // Combine the write results into one response.
      res.results.forEach(function (r) {
        // Ignore results that do not carry an affected-row count.
        if (r && typeof r === 'object') {
          affected_rows += r.affected_rows || 0;

          // Keep the last available inserted identifier.
          if (r.insert_id !== null && r.insert_id !== undefined) {
            insert_id = r.insert_id;
          }
        }
      });

      // Return the aggregate write counts and final inserted identifier.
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

    @return {String} - Fully-escaped SQLite SQL
    *********************************************************************/
    buildQuery: function (sql, params) {

      // Return an escaped SQL statement for these parameters.
      return _SQLite.formatQuery(sql, params);

    },


    /********************************************************************
    Wrap a raw SQL fragment so buildQuery() emits it unescaped.
    Mirrors mysql2.raw / the Postgres equivalent - useful for nested
    function calls, CURRENT_TIMESTAMP, and similar fragments.

    Example:
    const now = SQLite.buildRawText('CURRENT_TIMESTAMP');
    SQLite.buildQuery('INSERT INTO logs SET ?', { created_at: now });

    @param {String} str - Raw SQL fragment

    @return {Object} - Raw-text marker recognized by buildQuery
    *********************************************************************/
    buildRawText: function (str) {

      // Return a marker that preserves this fragment during formatting.
      return { __sqlite_raw__: true, value: String(str) };

    },


    /********************************************************************
    Join equality conditions with AND or OR. Identifiers and values are
    escaped automatically.

    @param {Object} data - Key-value pairs to join
    @param {String} [multi_operator] - 'AND' (default) or 'OR'

    @return {String} - Escaped condition fragment
    *********************************************************************/
    buildMultiCondition: function (data, multi_operator) {

      // Choose the default conjunction when none was supplied.
      const operator = multi_operator || 'AND';

      // One `"k" = v` fragment per key
      const list = [];
      Object.keys(data).forEach(function (key) {
        // Escape the identifier and value for this condition.
        list.push(
          ' ' + _SQLite.escapeIdentifier(key) + ' = ' + _SQLite.formatValue(data[key]) + ' '
        );
      });

      // Return all conditions joined by the requested operator.
      return list.join(' ' + operator + ' ');

    },


    // ~~~~~~~~~~~~~~~~~~~~ Handle Lifecycle ~~~~~~~~~~~~~~~~~~~~
    // Graceful teardown of the database handle. Call on SIGTERM / shutdown.

    /********************************************************************
    Close the database handle. SQLite's close() is synchronous, so this
    function resolves immediately. The CLOSE_TIMEOUT_MS config key is
    present for API parity with MySQL / Postgres.

    Persistent servers should call this from their shutdown handler;
    serverless functions can skip it since the runtime freezes idle handles.

    @return {Promise<void>}
    *********************************************************************/
    close: async function (instance) { // eslint-disable-line no-unused-vars

      // Nothing to close
      if (Lib.Utils.isNullOrUndefined(state.db)) {
        return;
      }

      // Record which database is being closed.
      Lib.Debug.debug('SQLite: Closing database', { file: CONFIG.FILE });

      // Close the handle while preserving shutdown on driver failure.
      try {
        state.db.close();
        Lib.Debug.debug('SQLite: Database closed');
      } catch (error) {
        // Record the close failure and continue clearing the handle.
        Lib.Debug.debug('SQLite close failed', { file: CONFIG.FILE, error: error.message });
      }

      // Mark the handle as closed so a later request can reopen it.
      state.db = null;

    },


    // ~~~~~~~~~~~~~~~~~~~~ Manual Transactions (Escape Hatch) ~~~~~~~~~~~~~~~~~~~~
    // Low-level handle access for transactions that need to interleave
    // business logic between SQL statements (e.g. read balance -> validate ->
    // deduct -> log). In a well-designed schema most writes fit the atomic
    // write() helper, so this is an escape hatch rather than a primary API.
    //
    // SQLite has no connection pool - every loader instance has a single
    // handle, so getClient() always returns the same handle. releaseClient()
    // is a no-op, kept for API parity with MySQL / Postgres.
    //
    // Usage:
    //   const { success, client } = await SQLite.getClient(instance);
    //   try {
    //     client.exec('BEGIN');
    //     client.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(100, 1);
    //     client.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(100, 2);
    //     client.exec('COMMIT');
    //   } catch (e) {
    //     client.exec('ROLLBACK');
    //   } finally {
    //     SQLite.releaseClient(instance, client);   // no-op but keep for API parity
    //   }

    /********************************************************************
    Return the underlying DatabaseSync handle for manual transaction control.
    Must be paired with releaseClient() for API parity with MySQL / Postgres
    (it is a no-op for SQLite but callers should still pair them).

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, client, error }
    *********************************************************************/
    getClient: async function (instance) {

      // Build handle on first call
      _SQLite.initIfNot(instance);

      // Measure the time to borrow this instance's handle.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Register request cleanup and return the handle, or report failure.
      try {

        // SQLite has a single handle per instance - return it directly.
        // Register for request-scoped release for API parity with MySQL /
        // Postgres. releaseClient is a no-op for SQLite, so this is harmless.
        Lib.Instance.addInstanceCleanupRoutine(instance, async function () {
          // Release the borrowed handle when the request ends.
          SQLite.releaseClient(instance, state.db);
        });

        // Record the completed handle lookup.
        Lib.Debug.performanceAuditLog('End', 'SQLite getClient', start_ms);

        // Return the live handle for manual transaction control.
        return {
          success: true,
          client: state.db,
          error: null
        };

      } catch (error) {

        // Record the lookup failure and return a connection error.
        Lib.Debug.debug('SQLite getClient failed', {
          type: ERRORS.DATABASE_CONNECTION_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return the catalog error instead of a driver exception.
        return {
          success: false,
          client: null,
          error: ERRORS.DATABASE_CONNECTION_FAILED
        };

      }

    },


    /********************************************************************
    No-op for SQLite (single handle per instance). Kept for API parity.

    @param {Object} instance - Request instance
    @param {Object} client - Handle from getClient()

    @return {void}
    *********************************************************************/
    releaseClient: function (instance, client) { // eslint-disable-line no-unused-vars

      // Nothing to release - the handle stays alive for the instance's lifetime

    }

  };///////////////////////////Public Functions END//////////////////////////////



  //////////////////////////Private Functions START//////////////////////////////

  // Keep handle lifecycle and SQL formatting private to this instance.
  const _SQLite = { // Private functions accessible within this instance only

    // ~~~~~~~~~~~~~~~~~~~~ Adapter and Handle Lifecycle ~~~~~~~~~~~~~~~~~~~~
    // Lazy-load the adapter and manage the database handle.

    /********************************************************************
    Lazy-load the node:sqlite adapter. Shared across every instance because
    the module itself is stateless - only the database handle holds state.

    @return {void}
    *********************************************************************/
    loadAdapter: function () {

      // Load the shared driver only on first use.
      if (Lib.Utils.isNullOrUndefined(SQLiteDriver)) {
        SQLiteDriver = require('node:sqlite');
      }

    },


    /********************************************************************
    Create this instance's database handle on first use. Options are
    built from the merged CONFIG and tuned for SQLite 3.x.

    Applies configured PRAGMAs (journal_mode, synchronous) after open so
    callers get sensible defaults without needing to issue their own PRAGMA
    statements.

    @return {void}
    *********************************************************************/
    initIfNot: function (instance) {

      // Already built
      if (!Lib.Utils.isNullOrUndefined(state.db)) {
        return;
      }

      // Adapter must be loaded before handle creation
      _SQLite.loadAdapter();

      // Start measuring handle initialization.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Constructor options resolved from the merged CONFIG
      const options = {
        // eslint-disable-next-line no-restricted-syntax -- native SQLite DatabaseSync option
        readOnly: CONFIG.READONLY === true,
        enableForeignKeyConstraints: CONFIG.ENABLE_FOREIGN_KEYS !== false,
        timeout: CONFIG.TIMEOUT_MS || 0
      };

      // Open this instance's database with its validated options.
      state.db = new SQLiteDriver.DatabaseSync(CONFIG.FILE, options);

      // This handle outlives the request that opened it. Instance decides
      // when to run this: at shutdown on a persistent deployment, after
      // every request on a runtime that must not be left holding handles.
      Lib.Instance.addProcessCleanupRoutine(instance, SQLite.close);

      // Apply PRAGMAs. WAL makes no sense for :memory: so skip there.
      const is_memory = CONFIG.FILE === ':memory:' || CONFIG.FILE === ''; // eslint-disable-line superloom/utils-primitives -- The unchecked config can be a non-string.

      // Apply the configured journal mode only to a writable file.
      if (!is_memory && !options.readOnly && CONFIG.JOURNAL_MODE) {
        state.db.exec('PRAGMA journal_mode = ' + _SQLite.escapePragmaValue(CONFIG.JOURNAL_MODE));
      }

      // Apply the synchronous mode only when writes are allowed.
      if (!options.readOnly && CONFIG.SYNCHRONOUS) {
        state.db.exec('PRAGMA synchronous = ' + _SQLite.escapePragmaValue(CONFIG.SYNCHRONOUS));
      }

      // Record the initialized handle and its selected modes.
      Lib.Debug.performanceAuditLog('End', 'SQLite Handle', start_ms);
      Lib.Debug.info('SQLite Handle Initialized', {
        file: CONFIG.FILE,
        readonly: options.readOnly,
        journal_mode: is_memory ? 'memory' : CONFIG.JOURNAL_MODE
      });

    },


    /********************************************************************
    Whitelist-validate a PRAGMA value so we can safely inline it.
    Rejects anything outside the allowed keyword set.

    @param {String} val - Candidate PRAGMA value

    @return {String} - Same value, uppercased

    @throws {Error} If the value is not whitelisted
    *********************************************************************/
    escapePragmaValue: function (val) {

      // Accept only known SQLite configuration keywords.
      const allowed = [
        'DELETE', 'TRUNCATE', 'PERSIST', 'MEMORY', 'WAL', 'OFF',
        'NORMAL', 'FULL', 'EXTRA'
      ];

      // Compare the candidate without regard to its original case.
      const upper = String(val).toUpperCase();

      // Refuse a value that cannot be safely placed in a PRAGMA.
      if (!Lib.Utils.inArray(allowed, upper)) {
        throw new Error('SQLite: invalid PRAGMA value: ' + val);
      }

      // Return the validated keyword in its canonical case.
      return upper;

    },


    // ~~~~~~~~~~~~~~~~~~~~ SQL Formatting Internals ~~~~~~~~~~~~~~~~~~~~
    // Escape primitives and formatters used by buildQuery and
    // translatePlaceholders. Ordered bottom-up: leaves first, then the
    // formatters that compose them.

    /********************************************************************
    Escape an identifier (table / column name) with double quotes.
    Any embedded " is doubled per the SQL standard. SQLite supports
    double-quoted identifiers natively.

    @param {String} id - Identifier

    @return {String} - Double-quoted, safely escaped
    *********************************************************************/
    escapeIdentifier: function (id) {

      // Return an identifier with embedded quotes escaped.
      return '"' + String(id).replace(/"/g, '""') + '"';

    },


    /********************************************************************
    Escape a scalar value as an SQLite literal.
    - null / undefined -> NULL
    - boolean          -> 1 / 0 (SQLite has no native boolean; convention is INTEGER)
    - number           -> digit string (checked for NaN / Infinity)
    - bigint           -> digit string
    - Date             -> ISO 8601 string literal (TEXT convention)
    - Buffer           -> X'hex' BLOB literal
    - string           -> single-quoted, embedded quotes doubled

    @param {*} val - Scalar value

    @return {String} - SQLite-safe literal
    *********************************************************************/
    escapeValue: function (val) {

      // Render absent values as SQL NULL.
      if (Lib.Utils.isNullOrUndefined(val)) {
        return 'NULL';
      }

      // Represent booleans as SQLite integer literals.
      if (typeof val === 'boolean') {
        return val ? '1' : '0';
      }

      // Reject non-finite numbers before emitting a numeric literal.
      if (typeof val === 'number') {
        // Reject values SQLite cannot encode as finite numbers.
        if (!Number.isFinite(val)) {
          throw new Error('Cannot serialize non-finite number: ' + val);
        }

        // Return the finite number as a literal.
        return String(val);
      }

      // Preserve the exact digits of a bigint.
      if (typeof val === 'bigint') {
        return val.toString();
      }

      // Store dates using their ISO string form.
      if (val instanceof Date) {
        return '\'' + val.toISOString() + '\'';
      }

      // Encode binary content as a hex blob literal.
      if (Buffer.isBuffer(val)) {
        return 'X\'' + val.toString('hex') + '\'';
      }

      // String (and anything else) - escape single quotes (standard SQL)
      const str = String(val);

      // Return a quoted string literal with escaped apostrophes.
      return '\'' + str.replace(/'/g, '\'\'') + '\'';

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
      // Preserve an explicitly marked fragment without escaping it.
      if (val && typeof val === 'object' && val.__sqlite_raw__ === true) {
        return val.value;
      }

      // Array - comma-joined escaped literals (IN clause pattern)
      // Expand a list into individually formatted values.
      if (Array.isArray(val)) {
        return val.map(_SQLite.formatValue).join(', ');
      }

      // Plain object - "k1" = v1, "k2" = v2 (SET / WHERE expansion)
      // Expand object entries into escaped assignments.
      if (val && typeof val === 'object' && !(val instanceof Date) && !Buffer.isBuffer(val)) {
        // Collect one escaped assignment per object property.
        const pairs = [];
        Object.keys(val).forEach(function (key) {
          // Format the value paired with this escaped identifier.
          pairs.push(_SQLite.escapeIdentifier(key) + ' = ' + _SQLite.formatValue(val[key]));
        });

        // Return the assignment list for a SET or WHERE clause.
        return pairs.join(', ');
      }

      // Return a safely escaped scalar for every other value.
      return _SQLite.escapeValue(val);

    },


    /********************************************************************
    Format a SQL template into a fully-escaped string.
    Mirrors mysql2.format / the Postgres equivalent on top of SQLite
    escape rules:
    - ?  scalar  -> escaped literal
    - ?  array   -> comma-joined escaped literals (for IN clauses)
    - ?  object  -> `"k1" = v1, "k2" = v2` (for SET/WHERE)
    - ?? scalar  -> double-quoted identifier
    - ?? array   -> comma-joined identifiers

    Walks inside single-quoted strings / double-quoted identifiers /
    line comments to avoid replacing placeholders there.

    @param {String} sql - Source SQL
    @param {*} params - Scalar, array, or object

    @return {String} - Fully-escaped SQLite SQL
    *********************************************************************/
    formatQuery: function (sql, params) {

      // Leave SQL untouched when there are no values to substitute.
      if (Lib.Utils.isNullOrUndefined(params)) {
        return sql;
      }

      // Normalize to an array for sequential consumption
      const values = Array.isArray(params) ? params.slice() : [params];

      // Track the output and the next placeholder value.
      let out = '';
      let value_idx = 0;
      let i = 0;

      // Scan SQL without replacing placeholders in quoted regions.
      while (i < sql.length) {

        // Examine the next source character.
        const ch = sql[i];

        // Single-quoted string - emit verbatim
        // Preserve literal text and escaped apostrophes.
        if (ch === '\'') {
          // Copy the opening quote before scanning its contents.
          out += ch;
          i++;

          // Copy until the closing, unescaped apostrophe.
          while (i < sql.length) {
            // Carry this literal character into the result.
            const c = sql[i];
            out += c;
            i++;

            // Treat a doubled quote as part of the literal.
            if (c === '\'') {
              // Preserve the second quote of an escaped pair.
              if (sql[i] === '\'') {
                // Copy the escaped quote before continuing the literal.
                out += '\'';
                i++;
                continue;
              }

              // Stop after the unescaped closing quote.
              break;
            }
          }

          // Resume substitution after the literal.
          continue;
        }

        // Double-quoted identifier - emit verbatim (respect doubled "" escape)
        // Preserve identifiers and their escaped quotation marks.
        if (ch === '"') {
          // Copy the opening delimiter before scanning the identifier.
          out += ch;
          i++;

          // Copy until the closing, unescaped double quote.
          while (i < sql.length) {
            // Carry this identifier character into the result.
            const c = sql[i];
            out += c;
            i++;

            // Treat a doubled quote as part of the identifier.
            if (c === '"') {
              // Preserve the second quote of an escaped pair.
              if (sql[i] === '"') {
                // Copy the escaped quote before continuing the identifier.
                out += '"';
                i++;
                continue;
              }

              // Stop after the unescaped closing delimiter.
              break;
            }
          }

          // Resume substitution after the identifier.
          continue;
        }

        // Line comment
        // Preserve comments without formatting their question marks.
        if (ch === '-' && sql[i + 1] === '-') {
          // Copy each character up to the next line.
          while (i < sql.length && sql[i] !== '\n') {
            out += sql[i];
            i++;
          }

          // Resume formatting outside the comment.
          continue;
        }

        // ?? - identifier(s)
        // Substitute an escaped identifier or identifier list.
        if (ch === '?' && sql[i + 1] === '?') {
          // Consume the value paired with this identifier placeholder.
          const val = values[value_idx++];

          // Expand a list of names separately from one name.
          if (Array.isArray(val)) {
            out += val.map(_SQLite.escapeIdentifier).join(', ');
          } else {
            out += _SQLite.escapeIdentifier(String(val));
          }

          // Skip both placeholder characters.
          i += 2;
          continue;
        }

        // ? - value / array / object
        // Format the next value for insertion into the SQL string.
        if (ch === '?') {
          // Consume and escape this placeholder's value.
          const val = values[value_idx++];
          out += _SQLite.formatValue(val);
          i++;
          continue;
        }

        // Preserve a character that is not a placeholder.
        out += ch;
        i++;

      }

      // Return the statement with all applicable substitutions.
      return out;

    },


    /********************************************************************
    Translate ? / ?? placeholders for node:sqlite consumption:
    - ?  -> left as-is, value pushed to out_params in order
    - ?? -> inlined as a double-quoted identifier

    Walks the SQL character-by-character so placeholders inside string
    literals, double-quoted identifiers, and -- line comments are ignored.

    @param {String} sql - Source SQL with ?/?? placeholders
    @param {Array} params - Values to bind (consumed in order)

    @return {Object} - { sql, params } ready for prepare/run/all
    *********************************************************************/
    translatePlaceholders: function (sql, params) {

      // Fast path: no params, nothing to translate
      // Avoid translation when the caller supplied no bind values.
      if (!params || params.length === 0) { // eslint-disable-line superloom/utils-primitives -- Unchecked params can be a string or another value with length.
        return { sql: sql, params: [] };
      }

      // Track SQL output and the bind values consumed by native placeholders.
      let out = '';
      let param_idx = 0;
      const out_params = [];
      let i = 0;

      // Scan SQL without interpreting placeholders inside quoted regions.
      while (i < sql.length) {

        // Examine the next character in the source statement.
        const ch = sql[i];

        // Skip single-quoted string literals (respect doubled '' escape)
        // Copy literal text without translating its question marks.
        if (ch === '\'') {
          // Preserve the opening apostrophe.
          out += ch;
          i++;

          // Copy until the closing, unescaped apostrophe.
          while (i < sql.length) {
            // Carry this literal character into the translated SQL.
            const c = sql[i];
            out += c;
            i++;

            // Detect the end of the literal or an escaped quote.
            if (c === '\'') {
              // Preserve the second half of a doubled quote.
              if (sql[i] === '\'') {
                // Copy the escaped quote and continue reading the literal.
                out += '\'';
                i++;
                continue;
              }

              // Stop after the closing apostrophe.
              break;
            }
          }

          // Continue translation after the literal.
          continue;
        }

        // Skip double-quoted identifiers (respect doubled "" escape)
        // Copy quoted names without translating their question marks.
        if (ch === '"') {
          // Preserve the opening double quote.
          out += ch;
          i++;

          // Copy until the closing, unescaped double quote.
          while (i < sql.length) {
            // Carry this identifier character into the translated SQL.
            const c = sql[i];
            out += c;
            i++;

            // Detect the end of the identifier or an escaped quote.
            if (c === '"') {
              // Preserve the second half of a doubled quote.
              if (sql[i] === '"') {
                // Copy the escaped quote and continue reading the identifier.
                out += '"';
                i++;
                continue;
              }

              // Stop after the closing double quote.
              break;
            }
          }

          // Continue translation after the identifier.
          continue;
        }

        // Skip -- line comments
        // Copy comments without interpreting their question marks.
        if (ch === '-' && sql[i + 1] === '-') {
          // Preserve all characters before the next line.
          while (i < sql.length && sql[i] !== '\n') {
            out += sql[i];
            i++;
          }

          // Resume translation outside the comment.
          continue;
        }

        // ?? - identifier (inline, escaped)
        // Inline this identifier safely instead of binding it as a value.
        if (ch === '?' && sql[i + 1] === '?') {
          // Consume the identifier name for this placeholder.
          const val = params[param_idx++];
          out += _SQLite.escapeIdentifier(String(val));
          i += 2;
          continue;
        }

        // ? - value (keep placeholder, push to params)
        // Keep a native bind placeholder and collect its value.
        if (ch === '?') {
          // Preserve the binding order for this value.
          out_params.push(params[param_idx++]);
          out += '?';
          i++;
          continue;
        }

        // Preserve source text outside placeholders.
        out += ch;
        i++;

      }

      // Return the translated SQL and its ordered bind values.
      return { sql: out, params: out_params };

    },


    /********************************************************************
    Convert JS parameter values into SQLite-compatible bindable types.
    node:sqlite accepts: null | number | bigint | string | Buffer |
    TypedArray | DataView. We additionally support:
    - undefined -> null
    - boolean   -> 1 / 0
    - Date      -> ISO string

    @param {Array} params - Raw JS values

    @return {Array} - SQLite-bindable values
    *********************************************************************/
    normalizeParams: function (params) {

      // Convert each unsupported value to a bindable SQLite representation.
      return params.map(function (p) {
        // Treat absent parameters as SQL NULL.
        if (Lib.Utils.isNullOrUndefined(p)) {
          return null;
        }

        // Encode booleans with SQLite's integer convention.
        if (typeof p === 'boolean') {
          return p ? 1 : 0;
        }

        // Bind dates as ISO text.
        if (p instanceof Date) {
          return p.toISOString();
        }

        // Preserve parameters already supported by the driver.
        return p;
      });

    },


    /********************************************************************
    Classify a SQL statement as read-shape (returns rows) or write-shape
    (returns affected_rows / insert_id). Used by query() to decide whether
    to call statement.all() or statement.run().

    Read-shape: SELECT, WITH (CTE), PRAGMA, EXPLAIN, or any statement
    containing a RETURNING clause (INSERT/UPDATE/DELETE ... RETURNING *).

    @param {String} sql - SQL statement

    @return {Object} - { is_read, first_word, has_returning }
    *********************************************************************/
    classifyStatement: function (sql) {

      // Find the first keyword to select the statement's result shape.
      const trimmed = sql.trim();
      const match = trimmed.match(/^[a-zA-Z]+/);
      const first_word = match ? match[0].toUpperCase() : '';

      // Line-comment-insensitive RETURNING detection is overkill here -
      // the translator already preserved comments verbatim.
      const has_returning = /\bRETURNING\b/i.test(trimmed);

      // Recognize keywords whose results are read as rows.
      const is_read_keyword = first_word === 'SELECT' ||
        first_word === 'WITH' ||
        first_word === 'PRAGMA' ||
        first_word === 'EXPLAIN';

      // Return whether the statement yields rows and its leading keyword.
      return {
        is_read: is_read_keyword || has_returning,
        first_word: first_word,
        has_returning: has_returning
      };

    },


    /********************************************************************
    Convert a bigint to number when it is safe; keep bigint otherwise.
    node:sqlite may return bigint for changes/lastInsertRowid; downstream
    JSON serialization prefers numbers when they fit in a safe integer.

    @param {*} val - Number or bigint

    @return {Number|BigInt} - Same value, narrowed when safe
    *********************************************************************/
    narrowInteger: function (val) {

      // Narrow big integers only when the result is safe to represent as a number.
      if (typeof val === 'bigint') {
        // Preserve the exact value when it falls outside the safe range.
        if (val <= BigInt(Number.MAX_SAFE_INTEGER) && val >= BigInt(Number.MIN_SAFE_INTEGER)) {
          return Number(val);
        }

        // Return an oversized identifier without losing precision.
        return val;
      }

      // Return an already narrow numeric result unchanged.
      return val;

    },


    /********************************************************************
    Convert node:sqlite result rows (null-prototype objects) into plain
    objects so downstream consumers behave the same across MySQL / Postgres
    / SQLite. `deepStrictEqual`, spread, and JSON.stringify all assume plain
    Object prototypes.

    @param {Array} rows - Rows as returned by statement.all()

    @return {Array} - Same rows, each copied into a plain object
    *********************************************************************/
    normalizeRows: function (rows) {

      // Preserve an absent or empty row set.
      if (!Array.isArray(rows) || Lib.Utils.isEmptyArray(rows)) {
        return rows || [];
      }

      // Convert driver-owned row objects to plain data.
      return rows.map(function (row) {
        // Return a regular object with the same column values.
        return Object.assign({}, row);
      });

    },


    // ~~~~~~~~~~~~~~~~~~~~ Core SQL Execution ~~~~~~~~~~~~~~~~~~~~
    // The workhorses - all I/O routes through here in dependency order:
    // query -> execute|transaction

    /********************************************************************
    Run any SQL. The core workhorse - all other I/O functions route through here.
    Placeholders: ? for values, ?? for identifiers (?? inlined at runtime).

    Dispatches to statement.all() for read-shape queries and statement.run()
    for write-shape queries, based on classifyStatement().

    @param {Object} instance - Request instance
    @param {String} sql - SQL with ?/?? placeholders
    @param {Array} [params] - Placeholder values

    @return {Promise<Object>} - { success, rows, affected_rows, insert_id, error }
    *********************************************************************/
    query: async function (instance, sql, params) {

      // Build handle on first call
      _SQLite.initIfNot(instance);

      // Measure the query from preparation through completion.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Execute the prepared statement or return a catalog error.
      try {

        // Inline ?? identifiers; keep ? for native SQLite binding
        const compiled = _SQLite.translatePlaceholders(sql, params || []);

        // Prepare the statement and bind normalized params
        const stmt = state.db.prepare(compiled.sql);
        const bind = _SQLite.normalizeParams(compiled.params);

        // Dispatch based on statement shape
        const shape = _SQLite.classifyStatement(compiled.sql);

        // Use the row-returning path for reads and RETURNING statements.
        if (shape.is_read) {

          // SELECT / WITH / PRAGMA / EXPLAIN / ... RETURNING * -> all()
          // Normalize null-prototype rows to plain objects for API parity.
          const rows = _SQLite.normalizeRows(stmt.all(...bind));

          // For INSERT ... RETURNING, surface changes via rows.length and
          // extract insert_id from the first returned row if present.
          let affected_rows = 0;
          let insert_id = null;

          // Count rows changed by a write that returned its rows.
          if (shape.has_returning && !['SELECT', 'WITH', 'PRAGMA', 'EXPLAIN'].includes(shape.first_word)) {
            affected_rows = rows.length;

            // Capture the inserted identifier when the returned row has one.
            if (!Lib.Utils.isEmptyArray(rows) && Object.prototype.hasOwnProperty.call(rows[0], 'id')) {
              insert_id = _SQLite.narrowInteger(rows[0].id);
            }
          }

          // Record the duration of the completed row query.
          Lib.Debug.performanceAuditLog('End', 'SQLite Query', start_ms);

          // Return rows and any write metadata reported by RETURNING.
          return {
            success: true,
            rows: rows,
            affected_rows: affected_rows,
            insert_id: insert_id,
            error: null
          };

        }

        // DML / DDL -> run()
        const res = stmt.run(...bind);

        // Normalize driver counts before building the write response.
        const affected_rows = _SQLite.narrowInteger(res.changes || 0);
        const last_id = _SQLite.narrowInteger(res.lastInsertRowid || 0);

        // Only surface insert_id for INSERT / REPLACE and when a row was actually inserted
        const is_insert = shape.first_word === 'INSERT' || shape.first_word === 'REPLACE';
        const insert_id = is_insert && last_id > 0 ? last_id : null;

        // Record the duration of the completed write query.
        Lib.Debug.performanceAuditLog('End', 'SQLite Query', start_ms);

        // Return counts and any inserted identifier without rows.
        return {
          success: true,
          rows: [],
          affected_rows: affected_rows,
          insert_id: insert_id,
          error: null
        };

      } catch (error) {

        // Log the driver exception and return a stable query error.
        Lib.Debug.debug('SQLite query failed', {
          type: ERRORS.DATABASE_QUERY_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return the catalog error rather than driver-specific details.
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

    insert_id is populated automatically from sqlite3_last_insert_rowid() -
    no RETURNING clause is required (unlike Postgres). For UPDATE / DELETE
    insert_id will be null.

    @param {Object} instance - Request instance
    @param {String} sql - SQL with ?/?? placeholders
    @param {Array} [params] - Placeholder values

    @return {Promise<Object>} - { success, affected_rows, insert_id, error }
    *********************************************************************/
    execute: async function (instance, sql, params) {

      // Run the statement via the workhorse
      const result = await _SQLite.query(instance, sql, params);

      // Preserve a query failure without reporting a successful write.
      if (!result.success) {
        return {
          success: false,
          affected_rows: 0,
          insert_id: null,
          error: result.error
        };
      }

      // Return the write counts from the successful query.
      return {
        success: true,
        affected_rows: result.affected_rows,
        insert_id: result.insert_id,
        error: null
      };

    },


    /********************************************************************
    Run many statements atomically. All commit, or all roll back.
    Internal helper used by write() for array input.

    Uses BEGIN / COMMIT / ROLLBACK since node:sqlite does not expose a
    transaction() wrapper.

    @param {Object} instance - Request instance
    @param {Array} statements - Array of { sql, params } objects

    @return {Promise<Object>} - { success, results, error }
    *********************************************************************/
    transaction: async function (instance, statements) {

      // Build handle on first call
      _SQLite.initIfNot(instance);

      // Measure the complete transaction, including its commit.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Track whether a failure needs a rollback.
      let begun = false;

      // Run all statements on the same handle or roll them back.
      try {

        // Open the transaction
        state.db.exec('BEGIN');
        begun = true;

        // Run each statement sequentially on the same handle
        const results = [];

        // Keep each statement's count and optional returned rows.
        for (let i = 0; i < statements.length; i++) {
          // Read this statement before preparing it for the driver.
          const stmt_def = statements[i];

          // Translate and classify the statement for its result shape.
          const compiled = _SQLite.translatePlaceholders(stmt_def.sql, stmt_def.params || []);
          const prepared = state.db.prepare(compiled.sql);
          const bind = _SQLite.normalizeParams(compiled.params);
          const shape = _SQLite.classifyStatement(compiled.sql);

          // Collect rows for a query or a write with RETURNING.
          if (shape.is_read) {
            // Read and normalize the rows before extracting write metadata.
            // Rare inside a transaction but handled for parity (e.g.
            // INSERT ... RETURNING *). Surface row count as affected_rows.
            const rows = _SQLite.normalizeRows(prepared.all(...bind));
            let insert_id = null;

            // Extract an identifier only for writes that returned a row.
            if (shape.has_returning && !['SELECT', 'WITH', 'PRAGMA', 'EXPLAIN'].includes(shape.first_word)) {
              // The first returned row may carry the inserted id.
              if (!Lib.Utils.isEmptyArray(rows) && Object.prototype.hasOwnProperty.call(rows[0], 'id')) {
                insert_id = _SQLite.narrowInteger(rows[0].id);
              }
            }

            // Retain this statement's rows and affected count.
            results.push({
              affected_rows: shape.has_returning ? rows.length : 0,
              insert_id: insert_id,
              rows: rows
            });
          } else {
            // Execute a write and normalize its changed-row count.
            const res = prepared.run(...bind);
            const is_insert = shape.first_word === 'INSERT' || shape.first_word === 'REPLACE';
            const last_id = _SQLite.narrowInteger(res.lastInsertRowid || 0);

            // Retain this statement's write metadata.
            results.push({
              affected_rows: _SQLite.narrowInteger(res.changes || 0),
              insert_id: is_insert && last_id > 0 ? last_id : null,
              rows: []
            });
          }
        }

        // Commit
        // Finish only after every statement has succeeded.
        state.db.exec('COMMIT');
        begun = false;

        // Record the duration of the committed transaction.
        Lib.Debug.performanceAuditLog('End', 'SQLite Transaction', start_ms);

        // Return one result for each committed statement.
        return {
          success: true,
          results: results,
          error: null
        };

      } catch (error) {

        // Roll back if still open. Guard against rollback itself throwing.
        // Undo all writes when a statement or the commit failed.
        if (begun) {
          // Try to roll back without hiding the original failure.
          try {
            state.db.exec('ROLLBACK');
          } catch { /* already failing - ignore */ }
        }

        // Log the failure while keeping the error response driver-independent.
        Lib.Debug.debug('SQLite transaction failed', {
          type: ERRORS.DATABASE_TRANSACTION_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return an empty result set for the failed transaction.
        return {
          success: false,
          results: [],
          error: ERRORS.DATABASE_TRANSACTION_FAILED
        };

      }

    }

  };//////////////////////////Private Functions END//////////////////////////////



  // Return the public interface
  return SQLite;

};/////////////////////////// createInterface END //////////////////////////////
