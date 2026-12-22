// Info: MySQL store adapter for helper-logger. Every DDL statement,
// INSERT template, query builder, value coercion, and identifier-quoting
// rule in this file is specific to MySQL.
//
// Standard factory shape: receives shared_libs, picks SQL driver as
// Lib.SQL (generic SQL key - hot-swappable across sql-* dialect helpers).
//
// MySQL-specific quirks handled here:
//   - Identifiers are backtick-quoted (`col`).
//   - BIGINT columns may be returned as strings by mysql2 driver - coerced back.
//   - MySQL CREATE INDEX IF NOT EXISTS requires: CREATE INDEX IF NOT EXISTS name ON table (col)
//   - INSERT uses ON DUPLICATE KEY UPDATE id=id (no-op) for idempotency on PK.
//   - json data column stored as TEXT; decoded on read.
//
// Store contract (identical shape across all adapters):
//   - setupNewStore(instance)                  -> { success, error }
//   - addLog(instance, record)                 -> { success, error }
//   - getLogsByEntity(instance, query)         -> { success, records, next_cursor, error }
//   - getLogsByActor(instance, query)          -> { success, records, next_cursor, error }
//   - cleanupExpiredLogs(instance)             -> { success, deleted_count, error }

import storeConfig from './store.config.js';
import storeErrors from './store.errors.js';
import createValidators from './store.validators.js';



/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Loader. Picks dependencies from the injected shared_libs container,
merges config over defaults, validates, then delegates to createInterface.

@param {Object} shared_libs - Injected Lib container (Utils, Debug, SQL)
@param {Object} config      - { table_name }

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
@param {Object} Lib        - Dependency container (Utils, Debug, SQL)
@param {Object} CONFIG     - Merged adapter config
@param {Object} ERRORS     - Adapter-owned error catalog
@param {Object} Validators - Validator singleton (unused at interface level)

@return {Object} - Store interface (5 methods)
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators) { // eslint-disable-line no-unused-vars


  ////////////////////////////// Public Functions START ////////////////////////
  const Store = {


    /********************************************************************
    Create table and indexes. Safe to call on every boot (IF NOT EXISTS).

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    setupNewStore: async function (instance) {

      // MySQL has no CREATE INDEX IF NOT EXISTS, so all indexes are inlined
      // into CREATE TABLE. A single idempotent statement handles both.
      const result = await Lib.SQL.write(instance, _Store.buildCreateTableSQL(), []);
      if (result.success === false) {
        Lib.Debug.error('logger-store-mysql setupNewStore: CREATE TABLE failed', { error: result.error });
        return { success: false, error: ERRORS.SERVICE_UNAVAILABLE };
      }

      return { success: true, error: null };

    },


    /********************************************************************
    Append a single log record. PK conflict silently ignored.

    @param {Object} instance - Request instance
    @param {Object} record   - Canonical log record from logger.js

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    addLog: async function (instance, record) {

      const sql = _Store.buildInsertSQL();
      const values = _Store.recordToRow(record);

      const result = await Lib.SQL.write(instance, sql, values);

      if (result.success === false) {
        Lib.Debug.error('logger-store-mysql addLog: write failed', { error: result.error });
        return { success: false, error: ERRORS.SERVICE_UNAVAILABLE };
      }

      return { success: true, error: null };

    },


    /********************************************************************
    List log records for a specific entity, most-recent first.

    @param {Object} instance - Request instance
    @param {Object} query    - { tenant_id, entity_type, entity_id, actions?, limit?, cursor? }

    @return {Promise<Object>} - { success, records, next_cursor, error }
    *********************************************************************/
    getLogsByEntity: async function (instance, query) {

      const { sql, values } = _Store.buildEntityQuery(query);
      const result = await Lib.SQL.getRows(instance, sql, values);

      if (result.success === false) {
        Lib.Debug.error('logger-store-mysql getLogsByEntity: read failed', { error: result.error });
        return { success: false, records: [], next_cursor: null, error: ERRORS.SERVICE_UNAVAILABLE };
      }

      const limit = query.limit || _Store.DEFAULT_LIMIT;
      const rows = result.rows || [];
      const has_more = rows.length > limit;
      const page = has_more ? rows.slice(0, limit) : rows;

      return {
        success: true,
        records: page.map(_Store.rowToRecord),
        next_cursor: has_more ? page[page.length - 1].sort_key : null,
        error: null
      };

    },


    /********************************************************************
    List log records for a specific actor, most-recent first.

    @param {Object} instance - Request instance
    @param {Object} query    - { tenant_id, actor_type, actor_id, limit?, cursor? }

    @return {Promise<Object>} - { success, records, next_cursor, error }
    *********************************************************************/
    getLogsByActor: async function (instance, query) {

      const { sql, values } = _Store.buildActorQuery(query);
      const result = await Lib.SQL.getRows(instance, sql, values);

      if (result.success === false) {
        Lib.Debug.error('logger-store-mysql getLogsByActor: read failed', { error: result.error });
        return { success: false, records: [], next_cursor: null, error: ERRORS.SERVICE_UNAVAILABLE };
      }

      const limit = query.limit || _Store.DEFAULT_LIMIT;
      const rows = result.rows || [];
      const has_more = rows.length > limit;
      const page = has_more ? rows.slice(0, limit) : rows;

      return {
        success: true,
        records: page.map(_Store.rowToRecord),
        next_cursor: has_more ? page[page.length - 1].sort_key : null,
        error: null
      };

    },


    /********************************************************************
    Delete all rows with expires_at <= now (seconds).

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, deleted_count, error }
    *********************************************************************/
    cleanupExpiredLogs: async function (instance) {

      const now_sec = Lib.Utils.getUnixTime();
      const sql = (
        'DELETE FROM ' + _Store.Q(CONFIG.TABLE_NAME) +
        ' WHERE ' + _Store.Q('expires_at') + ' IS NOT NULL' +
        '   AND ' + _Store.Q('expires_at') + ' <= ?'
      );

      const result = await Lib.SQL.write(instance, sql, [now_sec]);

      if (result.success === false) {
        Lib.Debug.error('logger-store-mysql cleanupExpiredLogs: delete failed', { error: result.error });
        return { success: false, deleted_count: 0, error: ERRORS.SERVICE_UNAVAILABLE };
      }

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


    COLUMNS: [
      'tenant_id', 'entity_type', 'entity_id',
      'actor_type', 'actor_id', 'action',
      'data', 'ip', 'user_agent',
      'created_at', 'created_at_ms', 'sort_key', 'expires_at'
    ],


    /********************************************************************
    Quote an identifier using MySQL backtick style.

    @param {String} name - Identifier (table or column)

    @return {String} - Quoted identifier
    *********************************************************************/
    Q: function (name) {

      if (name.indexOf('`') !== -1) {
        throw new Error('[helper-logger-store-mysql] identifier contains backtick: ' + name);
      }

      return '`' + name + '`';

    },


    /********************************************************************
    Build the CREATE TABLE DDL.

    @return {String} - DDL statement
    *********************************************************************/
    buildCreateTableSQL: function () {

      const Q = _Store.Q;
      const t = Q(CONFIG.TABLE_NAME);
      const tn = CONFIG.TABLE_NAME;

      // All indexes are inlined because MySQL does not support CREATE INDEX IF NOT EXISTS.
      // Inlining makes the single CREATE TABLE IF NOT EXISTS statement fully idempotent.
      return (
        'CREATE TABLE IF NOT EXISTS ' + t + ' (' +
          '  ' + Q('tenant_id')         + ' VARCHAR(128) NOT NULL DEFAULT \'\',' +
          '  ' + Q('entity_type')   + ' VARCHAR(64)  NOT NULL,' +
          '  ' + Q('entity_id')     + ' VARCHAR(128) NOT NULL,' +
          '  ' + Q('actor_type')    + ' VARCHAR(64)  NOT NULL,' +
          '  ' + Q('actor_id')      + ' VARCHAR(128) NOT NULL,' +
          '  ' + Q('action')        + ' VARCHAR(128) NOT NULL,' +
          '  ' + Q('data')          + ' TEXT,' +
          '  ' + Q('ip')            + ' VARCHAR(64),' +
          '  ' + Q('user_agent')    + ' TEXT,' +
          '  ' + Q('created_at')    + ' BIGINT       NOT NULL,' +
          '  ' + Q('created_at_ms') + ' BIGINT       NOT NULL,' +
          '  ' + Q('sort_key')      + ' VARCHAR(64)  NOT NULL,' +
          '  ' + Q('expires_at')    + ' BIGINT,' +
          '  PRIMARY KEY (' + Q('sort_key') + '),' +
          '  INDEX ' + Q('idx_' + tn + '_entity_sort') + ' (' + Q('tenant_id') + ', ' + Q('entity_type') + ', ' + Q('entity_id') + ', ' + Q('sort_key') + '),' +
          '  INDEX ' + Q('idx_' + tn + '_actor_sort')  + ' (' + Q('tenant_id') + ', ' + Q('actor_type')  + ', ' + Q('actor_id')  + ', ' + Q('sort_key') + '),' +
          '  INDEX ' + Q('idx_' + tn + '_expires_at')  + ' (' + Q('expires_at') + ')' +
          ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
      );

    },


    /********************************************************************
    Build the INSERT SQL. Conflicts on sort_key (PK) are silently
    ignored via ON DUPLICATE KEY UPDATE.

    @return {String} - SQL template using ? placeholders
    *********************************************************************/
    buildInsertSQL: function () {

      const Q = _Store.Q;
      const COLUMNS = _Store.COLUMNS;
      const t = Q(CONFIG.TABLE_NAME);
      const cols = COLUMNS.map(Q).join(', ');
      const placeholders = COLUMNS.map(function () {
        return '?';
      }).join(', ');

      // MySQL idempotent insert: ON DUPLICATE KEY UPDATE sort_key = sort_key is a no-op
      return (
        'INSERT INTO ' + t + ' (' + cols + ')' +
        ' VALUES (' + placeholders + ')' +
        ' ON DUPLICATE KEY UPDATE ' + Q('sort_key') + ' = ' + Q('sort_key')
      );

    },


    /********************************************************************
    Build the SELECT SQL for entity-scoped log queries.

    @param {Object} query - { tenant_id, entity_type, entity_id, actions?, limit?, cursor? }

    @return {Object} - { sql, values }
    *********************************************************************/
    buildEntityQuery: function (query) {

      const Q = _Store.Q;
      const t = Q(CONFIG.TABLE_NAME);
      const limit = (query.limit || _Store.DEFAULT_LIMIT) + 1;
      const values = [];

      let sql = 'SELECT * FROM ' + t + ' WHERE ';
      sql += Q('tenant_id') + ' = ?'; values.push(query.tenant_id || '');
      sql += ' AND ' + Q('entity_type') + ' = ?'; values.push(query.entity_type);
      sql += ' AND ' + Q('entity_id') + ' = ?'; values.push(query.entity_id);

      if (query.actions && query.actions.length > 0) { // eslint-disable-line superloom/utils-primitives -- The caller-provided actions filter has not been checked as an array.
        const placeholders = query.actions.map(function () {
          return '?';
        }).join(', ');
        sql += ' AND ' + Q('action') + ' IN (' + placeholders + ')';
        query.actions.forEach(function (a) {
          values.push(a);
        });
      }

      if (query.cursor) {
        sql += ' AND ' + Q('sort_key') + ' < ?'; values.push(query.cursor);
      }

      sql += ' ORDER BY ' + Q('sort_key') + ' DESC';
      sql += ' LIMIT ?'; values.push(limit);

      return { sql: sql, values: values };

    },


    /********************************************************************
    Build the SELECT SQL for actor-scoped log queries.

    @param {Object} query - { tenant_id, actor_type, actor_id, limit?, cursor? }

    @return {Object} - { sql, values }
    *********************************************************************/
    buildActorQuery: function (query) {

      const Q = _Store.Q;
      const t = Q(CONFIG.TABLE_NAME);
      const limit = (query.limit || _Store.DEFAULT_LIMIT) + 1;
      const values = [];

      let sql = 'SELECT * FROM ' + t + ' WHERE ';
      sql += Q('tenant_id') + ' = ?'; values.push(query.tenant_id || '');
      sql += ' AND ' + Q('actor_type') + ' = ?'; values.push(query.actor_type);
      sql += ' AND ' + Q('actor_id') + ' = ?'; values.push(query.actor_id);

      if (query.cursor) {
        sql += ' AND ' + Q('sort_key') + ' < ?'; values.push(query.cursor);
      }

      sql += ' ORDER BY ' + Q('sort_key') + ' DESC';
      sql += ' LIMIT ?'; values.push(limit);

      return { sql: sql, values: values };

    },


    /********************************************************************
    Convert a canonical record to an ordered array of column values.

    @param {Object} record - Canonical log record

    @return {Array} - Ordered values array
    *********************************************************************/
    recordToRow: function (record) {

      return [
        record.tenant_id        || '',
        record.entity_type,
        record.entity_id,
        record.actor_type,
        record.actor_id,
        record.action,
        record.data !== null && record.data !== undefined ? JSON.stringify(record.data) : null,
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
    Coerces BIGINT columns from string to number (mysql2 driver quirk).

    @param {Object} row - Raw database row

    @return {Object} - Canonical log record
    *********************************************************************/
    rowToRecord: function (row) {

      return {
        tenant_id:         row.tenant_id        || '',
        entity_type:   row.entity_type,
        entity_id:     row.entity_id,
        actor_type:    row.actor_type,
        actor_id:      row.actor_id,
        action:        row.action,
        data:          row.data !== null && row.data !== undefined ? JSON.parse(row.data) : null,
        ip:            row.ip           || null,
        user_agent:    row.user_agent   || null,
        created_at:    Number(row.created_at),
        created_at_ms: Number(row.created_at_ms),
        sort_key:      row.sort_key,
        expires_at:    row.expires_at !== null && row.expires_at !== undefined ? Number(row.expires_at) : null
      };

    }


  };////////////////////////////// Private Functions END ///////////////////////


  return Store;

};//////////////////////////// createInterface END ////////////////////////////
