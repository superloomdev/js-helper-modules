// Info: SQLite store adapter for helper-logger. Every DDL statement,
// INSERT template, query, value coercion, and identifier-quoting rule
// in this file is specific to SQLite.
// No cross-dialect parameterization, no shared SQL helper module.
//
// Standard factory shape: receives shared_libs, picks SQL driver as
// Lib.SQL (generic SQL key - hot-swappable across sql-* dialect helpers).
//
// SQLite-specific quirks handled here:
//   - Identifiers are double-quoted ("col"), same as Postgres.
//   - SQLite has no BIGINT / VARCHAR length enforcement - every
//     text column is declared as TEXT and every integer column
//     as INTEGER. Schema documents intent, not constraints.
//   - NULL vs 0 for expires_at: NULL means persistent, INTEGER means TTL.
//   - data column: serialized as JSON TEXT on write, parsed on read.
//   - Cursor pagination uses sort_key (ms-xxx) ordered DESC.
//
// Store contract (identical shape across all adapters):
//   - setupNewStore(instance)           -> { success, error }
//   - addLog(instance, record)          -> { success, error }
//   - getLogsByEntity(instance, query)  -> { success, records, next_cursor, error }
//   - getLogsByActor(instance, query)   -> { success, records, next_cursor, error }
//   - cleanupExpiredLogs(instance)      -> { success, deleted_count, error }



/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Thin loader. Picks dependencies from the injected container, merges
config over defaults, validates config via the Validators singleton,
then delegates to createInterface. Each call returns an independent
Store instance.

@param {Object} shared_libs - Dependency container (Utils, Debug, SQL)
@param {Object} config      - Overrides merged over adapter config defaults

@return {Object} - Store interface (5 methods)
*********************************************************************/
import CONFIG_DEFAULTS from './store.config.js';
import ERRORS from './store.errors.js';
import createValidators from './store.validators.js';
export default function loader (shared_libs, config) {

  // Dependencies for this instance - by reference from the shared container
  const Lib = {
    Utils: shared_libs.Utils,
    Debug: shared_libs.Debug,
    SQL: shared_libs.SQL
  };

  // Merge overrides over adapter config defaults
  const CONFIG = Object.assign(
    {},
    CONFIG_DEFAULTS,
    config || {}
  );

  // Load the validators singleton and inject Lib + ERRORS
  const Validators = createValidators(Lib, ERRORS);

  // Validate config - throws on misconfiguration
  Validators.validateConfig(CONFIG);

  // Build the public Store interface
  return createInterface(Lib, CONFIG, ERRORS, Validators);

};///////////////////////////// Module-Loader END ///////////////////////////////



/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Builds the public Store interface for one instance. Public and
private functions all close over the same Lib, config, and
ERRORS. _Store (private helpers) is defined after Store (public
methods) and is referenced by the public methods via the closure -
the same pattern used across all helper modules.

@param {Object} Lib        - Dependency container (Utils, Debug, SQL)
@param {Object} CONFIG     - Merged adapter configuration (validated)
@param {Object} ERRORS     - Frozen error catalog
@param {Object} Validators - Validators singleton (Lib + ERRORS injected)

@return {Object} - Store interface
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators) { // eslint-disable-line no-unused-vars

  ////////////////////////////// Public Functions START ////////////////////////
  const Store = {


    // ~~~~~~~~~~~~~~~~~~~~ Schema Setup ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Idempotent table + index setup. Creates the logs table and two
    covering indexes if they do not exist. Safe to call on every boot.

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    setupNewStore: async function (instance) {

      // Create table
      const table_stmt = _Store.buildCreateTableSQL();
      const table_result = await Lib.SQL.write(instance, table_stmt);

      // Return a service error if the table creation failed
      if (table_result.success === false) {
        Lib.Debug.debug('Logger sqlite setupNewStore (CREATE TABLE) failed', {
          type: ERRORS.SERVICE_UNAVAILABLE.type,
          driver_type: table_result.error && table_result.error.type,
          driver_message: table_result.error && table_result.error.message
        });
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Create entity index (tenant_id + entity_type + entity_id + sort_key)
      const entity_idx = _Store.buildCreateEntityIndexSQL();
      const entity_result = await Lib.SQL.write(instance, entity_idx);

      // Report a failed entity index before continuing setup.
      if (entity_result.success === false) {
        Lib.Debug.debug('Logger sqlite setupNewStore (entity index) failed', {
          type: ERRORS.SERVICE_UNAVAILABLE.type,
          driver_type: entity_result.error && entity_result.error.type,
          driver_message: entity_result.error && entity_result.error.message
        });
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Create actor index (tenant_id + actor_type + actor_id + sort_key)
      const actor_idx = _Store.buildCreateActorIndexSQL();
      const actor_result = await Lib.SQL.write(instance, actor_idx);

      // Report a failed actor index before continuing setup.
      if (actor_result.success === false) {
        Lib.Debug.debug('Logger sqlite setupNewStore (actor index) failed', {
          type: ERRORS.SERVICE_UNAVAILABLE.type,
          driver_type: actor_result.error && actor_result.error.type,
          driver_message: actor_result.error && actor_result.error.message
        });
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Create expires_at index for cleanup scans
      const ttl_idx = _Store.buildCreateTTLIndexSQL();
      const ttl_result = await Lib.SQL.write(instance, ttl_idx);

      // Return a service error if the expiry index could not be created.
      if (ttl_result.success === false) {
        Lib.Debug.debug('Logger sqlite setupNewStore (ttl index) failed', {
          type: ERRORS.SERVICE_UNAVAILABLE.type,
          driver_type: ttl_result.error && ttl_result.error.type,
          driver_message: ttl_result.error && ttl_result.error.message
        });
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Report success - table and indexes are ready
      return {
        success: true,
        error: null
      };

    },


    // ~~~~~~~~~~~~~~~~~~~~ Write ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Insert one log record. Uses a simple INSERT (no UPSERT needed -
    sort_key is unique per event).

    @param {Object} instance - Request instance
    @param {Object} record   - Canonical log record from logger.js

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    addLog: async function (instance, record) {

      // Convert the log record to positional row values.
      const params = _Store.recordToRow(record);
      const result = await Lib.SQL.write(instance, insert_sql, params);

      // Return a service error if the insert failed
      if (result.success === false) {
        Lib.Debug.debug('Logger sqlite addLog failed', {
          type: ERRORS.SERVICE_UNAVAILABLE.type,
          driver_type: result.error && result.error.type,
          driver_message: result.error && result.error.message
        });
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }


      // Confirm the log record was written.
      return {
        success: true,
        error: null
      };

    },


    // ~~~~~~~~~~~~~~~~~~~~ Read ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    List log records for a (tenant_id, entity_type, entity_id) triple.
    Results are ordered most-recent first by sort_key DESC.
    Supports cursor pagination, action filter, and time range.

    @param {Object} instance - Request instance
    @param {Object} query    - Built by logger.js#buildQuery

    @return {Promise<Object>} - { success, records, next_cursor, error }
    *********************************************************************/
    getLogsByEntity: async function (instance, query) {

      // Build and run the tenant-scoped entity query.
      const { sql, params } = _Store.buildListSQL('entity', query);
      const result = await Lib.SQL.getRows(instance, sql, params);

      // Return a service error if the query failed
      if (result.success === false) {
        Lib.Debug.debug('Logger sqlite getLogsByEntity failed', {
          type: ERRORS.SERVICE_UNAVAILABLE.type,
          driver_type: result.error && result.error.type,
          driver_message: result.error && result.error.message
        });
        return {
          success: false,
          records: [],
          next_cursor: null,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Decode rows and resolve the next cursor
      const limit = query.limit || 50;
      const rows = result.rows;
      const has_more = rows.length > limit;
      const page = has_more ? rows.slice(0, limit) : rows;
      const next_cursor = has_more ? page[page.length - 1].sort_key : null;

      // Return the entity page and its continuation cursor.
      return {
        success: true,
        records: page.map(function (row) {
          // Decode the selected entity row.
          return _Store.rowToRecord(row);
        }),
        next_cursor: next_cursor,
        error: null
      };

    },


    /********************************************************************
    List log records for a (tenant_id, actor_type, actor_id) triple.
    Same pagination contract as getLogsByEntity.

    @param {Object} instance - Request instance
    @param {Object} query    - Built by logger.js#buildQuery

    @return {Promise<Object>} - { success, records, next_cursor, error }
    *********************************************************************/
    getLogsByActor: async function (instance, query) {

      // Build and run the tenant-scoped actor query.
      const { sql, params } = _Store.buildListSQL('actor', query);
      const result = await Lib.SQL.getRows(instance, sql, params);

      // Return a service error if the query failed
      if (result.success === false) {
        Lib.Debug.debug('Logger sqlite getLogsByActor failed', {
          type: ERRORS.SERVICE_UNAVAILABLE.type,
          driver_type: result.error && result.error.type,
          driver_message: result.error && result.error.message
        });
        return {
          success: false,
          records: [],
          next_cursor: null,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Decode rows and resolve the next cursor
      const limit = query.limit || 50;
      const rows = result.rows;
      const has_more = rows.length > limit;
      const page = has_more ? rows.slice(0, limit) : rows;
      const next_cursor = has_more ? page[page.length - 1].sort_key : null;

      // Return the actor page and its continuation cursor.
      return {
        success: true,
        records: page.map(function (row) {
          // Decode the selected actor row.
          return _Store.rowToRecord(row);
        }),
        next_cursor: next_cursor,
        error: null
      };

    },


    // ~~~~~~~~~~~~~~~~~~~~ Cleanup ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Delete all rows whose expires_at is not NULL and <= now (seconds).
    The expires_at index makes this a fast range scan.

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, deleted_count, error }
    *********************************************************************/
    cleanupExpiredLogs: async function (instance) {

      // Wall-clock time is correct for expiry checks. instance.time drives record
      // ordering but cleanup must use the real clock so TTL rows expire on schedule.
      // Tier 1 tests that need deterministic cleanup pass a fixed expires_at value
      // and then call this method after the real clock has advanced past it.
      const now_sec = Lib.Utils.getUnixTime();
      const sql = (
        'DELETE FROM ' + _Store.Q(CONFIG.TABLE_NAME) +
        ' WHERE ' + _Store.Q('expires_at') + ' IS NOT NULL' +
        '   AND ' + _Store.Q('expires_at') + ' <= ?'
      );

      // Delete logs using the expiration cutoff.
      const result = await Lib.SQL.write(instance, sql, [now_sec]);

      // Return a service error if the delete failed
      if (result.success === false) {
        Lib.Debug.debug('Logger sqlite cleanupExpiredLogs failed', {
          type: ERRORS.SERVICE_UNAVAILABLE.type,
          driver_type: result.error && result.error.type,
          driver_message: result.error && result.error.message
        });
        return {
          success: false,
          deleted_count: 0,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Return the number of expired logs removed.
      return {
        success: true,
        deleted_count: result.affected_rows || 0,
        error: null
      };

    }


  };////////////////////////////// Public Functions END ////////////////////////



  ////////////////////////////// Private Helpers START ///////////////////////
  const _Store = {


    /********************************************************************
    The ordered list of columns for INSERT statements. Must match the
    CREATE TABLE column order.
    *********************************************************************/
    COLUMNS: [
      'tenant_id',
      'entity_type',
      'entity_id',
      'actor_type',
      'actor_id',
      'action',
      'data',
      'ip',
      'user_agent',
      'created_at',
      'created_at_ms',
      'sort_key',
      'expires_at'
    ],


    /********************************************************************
    Quote an identifier using SQLite double-quote style. Rejects any
    identifier containing a double-quote to prevent DDL injection.

    @param {String} name - Identifier (table or column)

    @return {String} - Quoted identifier
    *********************************************************************/
    Q: function (name) {

      // Reject identifiers that would break the double-quote escaping
      if (typeof name === 'string' && name.indexOf('"') !== -1) {
        throw new Error('[js-server-helper-logger-store-sqlite] identifier contains double-quote: ' + name);
      }

      // Wrap in SQLite double-quote style
      return '"' + name + '"';

    },


    /********************************************************************
    Build the CREATE TABLE statement. Idempotent via IF NOT EXISTS.

    @return {String} - DDL statement
    *********************************************************************/
    buildCreateTableSQL: function () {

      // Quote the configured table name.
      const Q = _Store.Q;
      const t = Q(CONFIG.TABLE_NAME);

      // Return the idempotent log table definition.
      return (
        'CREATE TABLE IF NOT EXISTS ' + t + ' (' +
          '  ' + Q('tenant_id')         + ' TEXT NOT NULL DEFAULT \'\',' +
          '  ' + Q('entity_type')   + ' TEXT NOT NULL,' +
          '  ' + Q('entity_id')     + ' TEXT NOT NULL,' +
          '  ' + Q('actor_type')    + ' TEXT NOT NULL,' +
          '  ' + Q('actor_id')      + ' TEXT NOT NULL,' +
          '  ' + Q('action')        + ' TEXT NOT NULL,' +
          '  ' + Q('data')          + ' TEXT,' +
          '  ' + Q('ip')            + ' TEXT,' +
          '  ' + Q('user_agent')    + ' TEXT,' +
          '  ' + Q('created_at')    + ' INTEGER NOT NULL,' +
          '  ' + Q('created_at_ms') + ' INTEGER NOT NULL,' +
          '  ' + Q('sort_key')      + ' TEXT NOT NULL,' +
          '  ' + Q('expires_at')    + ' INTEGER,' +
          '  PRIMARY KEY (' + Q('sort_key') + ')' +
          ')'
      );

    },


    /********************************************************************
    Build the entity covering index for getLogsByEntity queries.
    Columns: tenant_id + entity_type + entity_id + sort_key DESC.

    @return {String} - DDL statement
    *********************************************************************/
    buildCreateEntityIndexSQL: function () {

      // Derive the entity index name from the configured table.
      const Q = _Store.Q;
      const t = CONFIG.TABLE_NAME;
      const idx = Q('idx_' + t + '_entity');

      // Return the index definition for entity lookups.
      return (
        'CREATE INDEX IF NOT EXISTS ' + idx +
        ' ON ' + Q(t) + ' (' +
          Q('tenant_id') + ', ' +
          Q('entity_type') + ', ' +
          Q('entity_id') + ', ' +
          Q('sort_key') + ' DESC' +
        ')'
      );

    },


    /********************************************************************
    Build the actor covering index for getLogsByActor queries.
    Columns: tenant_id + actor_type + actor_id + sort_key DESC.

    @return {String} - DDL statement
    *********************************************************************/
    buildCreateActorIndexSQL: function () {

      // Derive the actor index name from the configured table.
      const Q = _Store.Q;
      const t = CONFIG.TABLE_NAME;
      const idx = Q('idx_' + t + '_actor');

      // Return the index definition for actor lookups.
      return (
        'CREATE INDEX IF NOT EXISTS ' + idx +
        ' ON ' + Q(t) + ' (' +
          Q('tenant_id') + ', ' +
          Q('actor_type') + ', ' +
          Q('actor_id') + ', ' +
          Q('sort_key') + ' DESC' +
        ')'
      );

    },


    /********************************************************************
    Build the TTL index for cleanupExpiredLogs range scans.

    @return {String} - DDL statement
    *********************************************************************/
    buildCreateTTLIndexSQL: function () {

      // Derive the expiry index name from the configured table.
      const Q = _Store.Q;
      const t = CONFIG.TABLE_NAME;
      const idx = Q('idx_' + t + '_expires_at');

      // Return the index definition for expiration scans.
      return (
        'CREATE INDEX IF NOT EXISTS ' + idx +
        ' ON ' + Q(t) + ' (' + Q('expires_at') + ')'
      );

    },


    /********************************************************************
    Build the INSERT statement.

    @return {String} - SQL with positional ? placeholders
    *********************************************************************/
    buildInsertSQL: function () {

      // Build the quoted column list and positional placeholders.
      const Q = _Store.Q;
      const t = Q(CONFIG.TABLE_NAME);
      const cols = _Store.COLUMNS.map(Q).join(', ');
      const placeholders = _Store.COLUMNS.map(function () {
        // Reserve one bind parameter for this column.
        return '?';
      }).join(', ');

      // Return the insert template for the log row.
      return 'INSERT INTO ' + t + ' (' + cols + ') VALUES (' + placeholders + ')';

    },


    /********************************************************************
    Build a SELECT statement for getLogsByEntity or getLogsByActor.
    Returns { sql, params } ready to pass to lib_sql.getRows.
    Fetches limit+1 rows so the caller can detect the next page.

    @param {String} mode  - 'entity' | 'actor'
    @param {Object} query - Logger query object

    @return {Object} - { sql, params }
    *********************************************************************/
    buildListSQL: function (mode, query) {

      // Initialize the table name and query accumulators.
      const Q = _Store.Q;
      const t = Q(CONFIG.TABLE_NAME);
      const parts = [];
      const params = [];

      // Always filter by tenant_id
      parts.push(Q('tenant_id') + ' = ?');
      params.push(query.tenant_id || '');

      // Key filter depends on mode
      if (mode === 'entity') {
        // Bind the entity type and ID for this page.
        parts.push(Q('entity_type') + ' = ?');
        params.push(query.entity_type);
        parts.push(Q('entity_id') + ' = ?');
        params.push(query.entity_id);
      } else {
        // Bind the actor type and ID for this page.
        parts.push(Q('actor_type') + ' = ?');
        params.push(query.actor_type);
        parts.push(Q('actor_id') + ' = ?');
        params.push(query.actor_id);
      }

      // Optional action filter (IN list)
      if (query.actions && query.actions.length > 0) { // eslint-disable-line superloom/utils-primitives -- The caller-provided actions filter has not been checked as an array.
        // Reserve one bind parameter per requested action.
        const placeholders = query.actions.map(function () {
          // Return the positional marker for this action.
          return '?';
        }).join(', ');
        parts.push(Q('action') + ' IN (' + placeholders + ')');

        // Bind the action values in placeholder order.
        for (let i = 0; i < query.actions.length; i++) {
          params.push(query.actions[i]);
        }
      }

      // Optional time range on created_at_ms
      if (query.start_time_ms !== null && query.start_time_ms !== undefined) {
        parts.push(Q('created_at_ms') + ' >= ?');
        params.push(query.start_time_ms);
      }

      // Apply an upper time bound when the caller provides one.
      if (query.end_time_ms !== null && query.end_time_ms !== undefined) {
        parts.push(Q('created_at_ms') + ' <= ?');
        params.push(query.end_time_ms);
      }

      // Cursor: sort_key < cursor means "older than this page"
      if (query.cursor) {
        parts.push(Q('sort_key') + ' < ?');
        params.push(query.cursor);
      }

      // Fetch one extra row to detect if there is a next page
      const limit = (query.limit || 50) + 1;

      // Compose the filtered query in descending cursor order.
      const sql = (
        'SELECT * FROM ' + t +
        ' WHERE ' + parts.join(' AND ') +
        ' ORDER BY ' + Q('sort_key') + ' DESC' +
        ' LIMIT ' + limit
      );

      // Return the list query and its bind values.
      return {
        sql: sql,
        params: params
      };

    },


    /********************************************************************
    Encode a canonical record value for a parameterized INSERT.

    @param {String} col   - Column name
    @param {*}      value - Canonical record value

    @return {*} - DB-safe value
    *********************************************************************/
    toColumnValue: function (col, value) {

      // Map undefined to null so it is never sent to the driver
      if (value === undefined) {
        return null;
      }

      // Serialize structured data as a JSON string
      if (col === 'data') {
        // Preserve absent structured data as SQL null.
        if (value === null) {
          return null;
        }
        return JSON.stringify(value);
      }

      // Pass through non-JSON columns without conversion.
      return value;

    },


    /********************************************************************
    Decode a raw row value into its canonical record shape.

    @param {String} col   - Column name
    @param {*}      value - Raw DB value

    @return {*} - Canonical value
    *********************************************************************/
    fromColumnValue: function (col, value) {

      // Return null for missing columns
      if (value === undefined || value === null) {
        return null;
      }

      // Parse the JSON envelope back to a structured object
      if (col === 'data') {
        // Decode structured data when stored as a string.
        if (typeof value === 'string') {
          // Treat malformed stored JSON as absent data.
          try {
            return JSON.parse(value);
          } catch (err) { // eslint-disable-line no-unused-vars
            // Return null if stored data is not valid JSON.
            return null;
          }
        }
        return value;
      }

      // Pass through non-JSON columns as read.
      return value;

    },


    /********************************************************************
    Canonical record -> positional values array, aligned with COLUMNS.

    @param {Object} record - Canonical log record

    @return {Array} - Positional values for parameterized INSERT
    *********************************************************************/
    recordToRow: function (record) {

      // Map each column name to its encoded DB value in declaration order
      return _Store.COLUMNS.map(function (col) {
        // Convert the next record field to its SQL representation.
        return _Store.toColumnValue(col, record[col]);
      });

    },


    /********************************************************************
    Raw row object -> canonical record.

    @param {Object} row - Raw row from SQLite driver

    @return {Object} - Canonical log record
    *********************************************************************/
    rowToRecord: function (row) {

      // Decode each raw column value into its canonical type
      const record = {};

      // Decode each column into the canonical log record.
      for (let i = 0; i < _Store.COLUMNS.length; i++) {
        const col = _Store.COLUMNS[i];
        record[col] = _Store.fromColumnValue(col, row[col]);
      }

      // Return the reconstructed log record.
      return record;

    }

  };////////////////////////////// Private Helpers END ///////////////////////


  // Precompute the INSERT statement once per instance
  const insert_sql = _Store.buildInsertSQL();

  // Expose the initialized logging store.
  return Store;

};///////////////////////////// createInterface END /////////////////////////////
