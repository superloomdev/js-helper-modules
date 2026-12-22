// Info: Postgres store adapter for helper-logger. Every DDL statement,
// INSERT template, query builder, value coercion, and identifier-quoting
// rule in this file is specific to Postgres.
//
// Standard factory shape: receives shared_libs, picks SQL driver as
// Lib.SQL (generic SQL key - hot-swappable across sql-* dialect helpers).
//
// Postgres-specific quirks handled here:
//   - Identifiers are double-quoted ("col").
//   - BIGINT columns (created_at_ms, expires_at, sort_key numeric prefix)
//     may be returned as strings by the pg driver - coerced back to numbers.
//   - Booleans are native BOOLEAN - no INTEGER 0/1 encoding needed.
//   - INSERT uses ON CONFLICT DO NOTHING (log entries are append-only).
//   - CREATE INDEX IF NOT EXISTS is fully supported for all indexes.
//   - json data column stored as TEXT; decoded on read.
//
// Store contract (identical shape across all adapters):
//   - setupNewStore(instance)                  -> { success, error }
//   - addLog(instance, record)                 -> { success, error }
//   - getLogsByEntity(instance, query)         -> { success, records, next_cursor, error }
//   - getLogsByActor(instance, query)          -> { success, records, next_cursor, error }
//   - cleanupExpiredLogs(instance)             -> { success, deleted_count, error }
//
// Postgres has no native TTL; cleanupExpiredLogs (a sweep over the
// expires_at index) is the garbage-collection path. Run on a cron.

import storeConfig from './store.config.js';
import storeErrors from './store.errors.js';
import createValidators from './store.validators.js';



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
    storeConfig,
    config || {}
  );

  // Own frozen error catalog
  const ERRORS = storeErrors;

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
private functions all close over the same Lib, CONFIG, and ERRORS.

@param {Object} Lib        - Dependency container (Utils, Debug, SQL)
@param {Object} CONFIG     - Merged adapter configuration (validated)
@param {Object} ERRORS     - Frozen error catalog
@param {Object} Validators - Validators singleton (Lib + ERRORS injected)

@return {Object} - Store interface (5 methods)
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators) { // eslint-disable-line no-unused-vars


  ////////////////////////////// Public Functions START ////////////////////////
  const Store = {


    /********************************************************************
    Create the action_log table and supporting indexes if they do not
    yet exist. Safe to call on every boot (CREATE ... IF NOT EXISTS).

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    setupNewStore: async function (instance) {

      // Build the table and lookup index definitions.
      const create_table_sql = _Store.buildCreateTableSQL();
      const create_idx_entity_sql = _Store.buildCreateIndexSQL('entity_sort', ['tenant_id', 'entity_type', 'entity_id', 'sort_key']);
      const create_idx_actor_sql  = _Store.buildCreateIndexSQL('actor_sort',  ['tenant_id', 'actor_type', 'actor_id', 'sort_key']);
      const create_idx_expires_sql = _Store.buildCreateIndexSQL('expires_at', ['expires_at']);

      // Create the log table before its indexes.
      const r1 = await Lib.SQL.write(instance, create_table_sql, []);

      // Report a table creation failure before creating indexes.
      if (r1.success === false) {
        Lib.Debug.error('logger-store-postgres setupNewStore: create table failed', {
          error: r1.error
        });
        return { success: false, error: ERRORS.SERVICE_UNAVAILABLE };
      }

      // Create the entity lookup index.
      const r2 = await Lib.SQL.write(instance, create_idx_entity_sql, []);

      // Report an entity index creation failure.
      if (r2.success === false) {
        Lib.Debug.error('logger-store-postgres setupNewStore: create entity index failed', {
          error: r2.error
        });
        return { success: false, error: ERRORS.SERVICE_UNAVAILABLE };
      }

      // Create the actor lookup index.
      const r3 = await Lib.SQL.write(instance, create_idx_actor_sql, []);

      // Report an actor index creation failure.
      if (r3.success === false) {
        Lib.Debug.error('logger-store-postgres setupNewStore: create actor index failed', {
          error: r3.error
        });
        return { success: false, error: ERRORS.SERVICE_UNAVAILABLE };
      }

      // Create the expiry lookup index.
      const r4 = await Lib.SQL.write(instance, create_idx_expires_sql, []);

      // Report an expiry index creation failure.
      if (r4.success === false) {
        Lib.Debug.error('logger-store-postgres setupNewStore: create expires index failed', {
          error: r4.error
        });
        return { success: false, error: ERRORS.SERVICE_UNAVAILABLE };
      }

      // Confirm that the table and indexes are ready.
      return { success: true, error: null };

    },


    /********************************************************************
    Append a single log record. Log entries are immutable - conflicts
    (same sort_key) are silently ignored via ON CONFLICT DO NOTHING.

    @param {Object} instance - Request instance
    @param {Object} record   - Canonical log record from logger.js

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    addLog: async function (instance, record) {

      // Build the insert and bind values for the log record.
      const sql = _Store.buildInsertSQL();
      const values = _Store.recordToRow(record);

      // Write the log row using those values.
      const result = await Lib.SQL.write(instance, sql, values);

      // Translate a failed insert to a service error.
      if (result.success === false) {
        Lib.Debug.error('logger-store-postgres addLog: write failed', {
          error: result.error
        });
        return { success: false, error: ERRORS.SERVICE_UNAVAILABLE };
      }

      // Confirm the log record was written.
      return { success: true, error: null };

    },


    /********************************************************************
    List log records for a specific entity, most-recent first.
    Supports optional action filter and cursor-based pagination.

    @param {Object} instance - Request instance
    @param {Object} query    - { tenant_id, entity_type, entity_id, actions?, limit?, cursor? }

    @return {Promise<Object>} - { success, records, next_cursor, error }
    *********************************************************************/
    getLogsByEntity: async function (instance, query) {

      // Build the tenant-scoped entity query.
      const { sql, values } = _Store.buildEntityQuery(query);

      // Fetch the rows for the requested entity page.
      const result = await Lib.SQL.getRows(instance, sql, values);

      // Translate a failed entity read to a service error.
      if (result.success === false) {
        Lib.Debug.error('logger-store-postgres getLogsByEntity: read failed', {
          error: result.error
        });
        return {
          success: false,
          records: [],
          next_cursor: null,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Trim the overfetch and calculate the entity continuation cursor.
      const limit = query.limit || _Store.DEFAULT_LIMIT;
      const rows = result.rows || [];
      const has_more = rows.length > limit;
      const page = has_more ? rows.slice(0, limit) : rows;

      // Return the decoded entity results and continuation cursor.
      return {
        success: true,
        records: page.map(_Store.rowToRecord),
        next_cursor: has_more ? page[page.length - 1].sort_key : null,
        error: null
      };

    },


    /********************************************************************
    List log records for a specific actor, most-recent first.
    Supports cursor-based pagination.

    @param {Object} instance - Request instance
    @param {Object} query    - { tenant_id, actor_type, actor_id, limit?, cursor? }

    @return {Promise<Object>} - { success, records, next_cursor, error }
    *********************************************************************/
    getLogsByActor: async function (instance, query) {

      // Build the tenant-scoped actor query.
      const { sql, values } = _Store.buildActorQuery(query);

      // Fetch the rows for the requested actor page.
      const result = await Lib.SQL.getRows(instance, sql, values);

      // Translate a failed actor read to a service error.
      if (result.success === false) {
        Lib.Debug.error('logger-store-postgres getLogsByActor: read failed', {
          error: result.error
        });
        return {
          success: false,
          records: [],
          next_cursor: null,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Trim the overfetch and calculate the actor continuation cursor.
      const limit = query.limit || _Store.DEFAULT_LIMIT;
      const rows = result.rows || [];
      const has_more = rows.length > limit;
      const page = has_more ? rows.slice(0, limit) : rows;

      // Return the decoded actor results and continuation cursor.
      return {
        success: true,
        records: page.map(_Store.rowToRecord),
        next_cursor: has_more ? page[page.length - 1].sort_key : null,
        error: null
      };

    },


    /********************************************************************
    Delete all rows whose expires_at is not NULL and <= now (seconds).
    The expires_at index makes this a fast range scan.

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, deleted_count, error }
    *********************************************************************/
    cleanupExpiredLogs: async function (instance) {

      // Wall-clock time is correct for expiry checks. instance.time drives record
      // ordering but cleanup must use the real clock so TTL rows expire on schedule.
      const now_sec = Lib.Utils.getUnixTime();
      const sql = (
        'DELETE FROM ' + _Store.Q(CONFIG.TABLE_NAME) +
        ' WHERE ' + _Store.Q('expires_at') + ' IS NOT NULL' +
        '   AND ' + _Store.Q('expires_at') + ' <= ?'
      );

      // Delete logs using the expiration cutoff.
      const result = await Lib.SQL.write(instance, sql, [now_sec]);

      // Translate a failed expiry cleanup to a service error.
      if (result.success === false) {
        Lib.Debug.error('logger-store-postgres cleanupExpiredLogs: delete failed', {
          error: result.error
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



  ////////////////////////////// Private Helpers START /////////////////////////
  const _Store = {


    DEFAULT_LIMIT: 50,


    // Ordered list of every persisted column (matches INSERT order)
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


    // BIGINT columns the pg driver may return as strings
    BIGINT_COLUMNS: ['created_at', 'created_at_ms', 'expires_at'],


    /********************************************************************
    Quote an identifier using Postgres double-quote style. Rejects any
    identifier containing a double-quote.

    @param {String} name - Identifier (table or column)

    @return {String} - Quoted identifier
    *********************************************************************/
    Q: function (name) {

      // Reject an identifier containing a double quote.
      if (name.indexOf('"') !== -1) {
        throw new Error('[helper-logger-store-postgres] identifier contains double-quote: ' + name);
      }

      // Return the quoted identifier.
      return '"' + name + '"';

    },


    /********************************************************************
    Build the CREATE TABLE DDL.

    @return {String} - DDL statement
    *********************************************************************/
    buildCreateTableSQL: function () {

      // Quote the configured table name.
      const Q = _Store.Q;
      const t = Q(CONFIG.TABLE_NAME);

      // Return the idempotent log table definition.
      return (
        'CREATE TABLE IF NOT EXISTS ' + t + ' (' +
          '  ' + Q('tenant_id')        + ' VARCHAR(128) NOT NULL DEFAULT \'\',' +
          '  ' + Q('entity_type')  + ' VARCHAR(64)  NOT NULL,' +
          '  ' + Q('entity_id')    + ' VARCHAR(128) NOT NULL,' +
          '  ' + Q('actor_type')   + ' VARCHAR(64)  NOT NULL,' +
          '  ' + Q('actor_id')     + ' VARCHAR(128) NOT NULL,' +
          '  ' + Q('action')       + ' VARCHAR(128) NOT NULL,' +
          '  ' + Q('data')         + ' TEXT,' +
          '  ' + Q('ip')           + ' VARCHAR(64),' +
          '  ' + Q('user_agent')   + ' TEXT,' +
          '  ' + Q('created_at')   + ' BIGINT       NOT NULL,' +
          '  ' + Q('created_at_ms') + ' BIGINT       NOT NULL,' +
          '  ' + Q('sort_key')     + ' VARCHAR(64)  NOT NULL,' +
          '  ' + Q('expires_at')   + ' BIGINT,' +
          '  PRIMARY KEY (' + Q('sort_key') + ')' +
          ')'
      );

    },


    /********************************************************************
    Build a CREATE INDEX IF NOT EXISTS statement.

    @param {String}   suffix  - Short suffix for the index name
    @param {String[]} columns - Columns to index (ordered)

    @return {String} - DDL statement
    *********************************************************************/
    buildCreateIndexSQL: function (suffix, columns) {

      // Derive the index name and quoted column list.
      const Q = _Store.Q;
      const idx_name = 'idx_' + CONFIG.TABLE_NAME + '_' + suffix;
      const cols = columns.map(Q).join(', ');

      // Return the idempotent lookup index definition.
      return (
        'CREATE INDEX IF NOT EXISTS ' + Q(idx_name) +
        ' ON ' + Q(CONFIG.TABLE_NAME) + ' (' + cols + ')'
      );

    },


    /********************************************************************
    Build the INSERT SQL. Conflicts on sort_key (PK) are silently
    ignored - log entries are immutable.

    @return {String} - SQL template using ? placeholders
    *********************************************************************/
    buildInsertSQL: function () {

      // Build the quoted insert columns and bind positions.
      const Q = _Store.Q;
      const COLUMNS = _Store.COLUMNS;
      const t = Q(CONFIG.TABLE_NAME);
      const cols = COLUMNS.map(Q).join(', ');
      const placeholders = COLUMNS.map(function () {
        // Reserve one positional marker for this column.
        return '?';
      }).join(', ');

      // Return the insert template for the log row.
      return (
        'INSERT INTO ' + t + ' (' + cols + ')' +
        ' VALUES (' + placeholders + ')' +
        ' ON CONFLICT (' + Q('sort_key') + ') DO NOTHING'
      );

    },


    /********************************************************************
    Build the SELECT SQL for entity-scoped log queries.

    @param {Object} query - { tenant_id, entity_type, entity_id, actions?, limit?, cursor? }

    @return {Object} - { sql, values }
    *********************************************************************/
    buildEntityQuery: function (query) {

      // Prepare the table, overfetch limit, and bind values.
      const Q = _Store.Q;
      const t = Q(CONFIG.TABLE_NAME);
      const limit = (query.limit || _Store.DEFAULT_LIMIT) + 1;
      const values = [];

      // Restrict the query to the tenant and entity.
      let sql = 'SELECT * FROM ' + t + ' WHERE ';
      sql += Q('tenant_id') + ' = ?'; values.push(query.tenant_id || '');
      sql += ' AND ' + Q('entity_type') + ' = ?'; values.push(query.entity_type);
      sql += ' AND ' + Q('entity_id') + ' = ?'; values.push(query.entity_id);

      // Add an action filter when the caller passes one.
      if (query.actions && query.actions.length > 0) { // eslint-disable-line superloom/utils-primitives -- The caller-provided actions filter has not been checked as an array.
        // Reserve one bind position per requested action.
        const placeholders = query.actions.map(function () {
          // Return the positional marker for this action.
          return '?';
        }).join(', ');
        sql += ' AND ' + Q('action') + ' IN (' + placeholders + ')';
        query.actions.forEach(function (a) {
          // Bind the next action in placeholder order.
          values.push(a);
        });
      }

      // Restrict results to entries older than the cursor.
      if (query.cursor) {
        sql += ' AND ' + Q('sort_key') + ' < ?'; values.push(query.cursor);
      }

      // Sort newest first and include one extra row for pagination.
      sql += ' ORDER BY ' + Q('sort_key') + ' DESC';
      sql += ' LIMIT ?'; values.push(limit);

      // Return the entity query with its ordered bind values.
      return { sql: sql, values: values };

    },


    /********************************************************************
    Build the SELECT SQL for actor-scoped log queries.

    @param {Object} query - { tenant_id, actor_type, actor_id, limit?, cursor? }

    @return {Object} - { sql, values }
    *********************************************************************/
    buildActorQuery: function (query) {

      // Prepare the table, overfetch limit, and bind values.
      const Q = _Store.Q;
      const t = Q(CONFIG.TABLE_NAME);
      const limit = (query.limit || _Store.DEFAULT_LIMIT) + 1;
      const values = [];

      // Restrict the query to the tenant and actor.
      let sql = 'SELECT * FROM ' + t + ' WHERE ';
      sql += Q('tenant_id') + ' = ?'; values.push(query.tenant_id || '');
      sql += ' AND ' + Q('actor_type') + ' = ?'; values.push(query.actor_type);
      sql += ' AND ' + Q('actor_id') + ' = ?'; values.push(query.actor_id);

      // Restrict results to entries older than the cursor.
      if (query.cursor) {
        sql += ' AND ' + Q('sort_key') + ' < ?'; values.push(query.cursor);
      }

      // Sort newest first and include one extra row for pagination.
      sql += ' ORDER BY ' + Q('sort_key') + ' DESC';
      sql += ' LIMIT ?'; values.push(limit);

      // Return the actor query with its ordered bind values.
      return { sql: sql, values: values };

    },


    /********************************************************************
    Convert a canonical record to an ordered array of column values
    ready for the INSERT template.

    @param {Object} record - Canonical log record

    @return {Array} - Ordered values array
    *********************************************************************/
    recordToRow: function (record) {

      // Return the log fields in insert column order.
      return [
        record.tenant_id        || '',
        record.entity_type,
        record.entity_id,
        record.actor_type,
        record.actor_id,
        record.action,
        record.data   !== null && record.data   !== undefined ? JSON.stringify(record.data)   : null,
        record.ip,
        record.user_agent,
        record.created_at,
        record.created_at_ms,
        record.sort_key,
        record.expires_at !== undefined ? record.expires_at : null
      ];

    },


    /********************************************************************
    Convert a database row back to a canonical record object.
    Coerces BIGINT columns from string to number (pg driver quirk).

    @param {Object} row - Raw database row

    @return {Object} - Canonical log record
    *********************************************************************/
    rowToRecord: function (row) {

      // Return the decoded record with numeric timestamps.
      return {
        tenant_id:        row.tenant_id        || '',
        entity_type:  row.entity_type,
        entity_id:    row.entity_id,
        actor_type:   row.actor_type,
        actor_id:     row.actor_id,
        action:       row.action,
        data:         row.data !== null && row.data !== undefined ? JSON.parse(row.data) : null,
        ip:           row.ip           || null,
        user_agent:   row.user_agent   || null,
        created_at:   Number(row.created_at),
        created_at_ms: Number(row.created_at_ms),
        sort_key:     row.sort_key,
        expires_at:   row.expires_at !== null && row.expires_at !== undefined ? Number(row.expires_at) : null
      };

    }


  };////////////////////////////// Private Helpers END /////////////////////////


  // Expose the configured logging store.
  return Store;

};///////////////////////////// createInterface END ////////////////////////////
