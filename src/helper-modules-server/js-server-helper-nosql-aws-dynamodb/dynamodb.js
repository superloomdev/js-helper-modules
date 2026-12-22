// Info: AWS DynamoDB wrapper with CRUD, batch, and query operations. Lazy-loaded SDK v3.
// Server-only: uses AWS SDK v3 DynamoDB client with explicit credential injection.
//
// Compatibility: Node.js 24+.
//
// Factory pattern: each loader call returns an independent DynamoDB interface
// with its own Lib, CONFIG, and per-instance DocumentClient.
//
// Lazy-loaded AWS SDK v3 adapters (stateless, shared across instances):
//   - '@aws-sdk/client-dynamodb' -> DynamoDBClient class, used to build the base client
//   - '@aws-sdk/lib-dynamodb'    -> DynamoDBDocumentClient + Commands, used throughout
import { createRequire } from 'node:module';
import CONFIG_DEFAULTS from './dynamodb.config.js';
import ERRORS from './dynamodb.errors.js';
import createValidators from './dynamodb.validators.js';
const require = createRequire(import.meta.url);

// Shared stateless SDK adapters (module-level - require() is cached anyway).
let DynamoDBBaseClient = null;
let DynamoDBLib = null;



/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent instance with its own
Lib, CONFIG, and DynamoDB client.

@param {Object} shared_libs - Lib container with Utils, Debug, Instance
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

  // Validators singleton - Lib, ERRORS, and any static data injected here
  const Validators = createValidators(Lib, ERRORS);

  // Validate config immediately so misconfiguration fails at startup
  Validators.validateConfig(CONFIG);

  // Mutable per-instance state (DocumentClient lives here)
  const state = {
    client: null
  };

  // Expose this instance's record and table operations.
  return createInterface(Lib, CONFIG, ERRORS, Validators, state);

};///////////////////////////// Module-Loader END ///////////////////////////////



/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Builds the public interface for one instance. Public and private
functions close over the provided Lib, CONFIG, ERRORS, Validators,
and state.

@param {Object} Lib - Dependency container (Utils, Debug, Instance)
@param {Object} CONFIG - Merged configuration for this instance
@param {Object} ERRORS - Frozen error catalog for this module
@param {Object} Validators - Validators singleton (Lib + ERRORS injected)
@param {Object} state - Mutable state holder (e.g. DocumentClient reference)

@return {Object} - Public interface for this module
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators, state) {

  ///////////////////////////Public Functions START//////////////////////////////
  const DynamoDB = {

    // ~~~~~~~~~~~~~~~~~~~~ Builders ~~~~~~~~~~~~~~~~~~~~
    // Pure functions that build service params without I/O.

    /********************************************************************
    Build service params for a Put command.

    @param {String} table - Table name
    @param {Object} data - Item data to store

    @return {Object} - Service params for PutCommand or transactWrite Put
    *********************************************************************/
    buildAddRecordCommand: function (table, data) {

      // Return the table and item for a write request.
      return {
        TableName: table,
        Item: data
      };

    },


    /********************************************************************
    Build service params for a Delete command.

    @param {String} table - Table name
    @param {Object} key - Primary key of record to delete

    @return {Object} - Service params for DeleteCommand or transactWrite Delete
    *********************************************************************/
    buildDeleteRecordCommand: function (table, key) {

      // Return the table and key for a delete request.
      return {
        TableName: table,
        Key: key
      };

    },


    /********************************************************************
    Build service params for an Update command. Supports SET, REMOVE, INCREMENT, DECREMENT.

    @param {String} table - Table name
    @param {Object} key - Primary key of record to update
    @param {Object} [update_data] - Key-value pairs to SET
    @param {String[]} [remove_keys] - Keys to REMOVE
    @param {Object} [increment] - Keys to increment { key: amount }
    @param {Object} [decrement] - Keys to decrement { key: amount }
    @param {String} [return_state] - ReturnValues enum: 'ALL_NEW' | 'ALL_OLD' | 'UPDATED_NEW' | 'UPDATED_OLD' | 'NONE'

    Note: The builder currently supports SET, REMOVE, INCREMENT, and DECREMENT.
    Additional DynamoDB operations (list_append, if_not_exists, ADD/DELETE on
    sets, ConditionExpression) will be added to this builder as needed.

    @return {Object} - Service params for UpdateCommand or transactWrite Update
    *********************************************************************/
    buildUpdateRecordCommand: function (table, key, update_data, remove_keys, increment, decrement, return_state) {

      // Build update expression, attribute names, and attribute values
      let update_expression = '';
      const update_expression_items = [];
      const names = {};
      const values = {};
      let count = 0;

      // Iterate all keys to be SET (updated with new values)
      // Uses #n1, #n2 for names and :v1, :v2 for values to avoid reserved word conflicts
      // Build a safe assignment for each updated attribute.
      for (const set_key in update_data) {
        // Reserve an alias and value for this updated attribute.
        count++;
        names['#n' + count] = set_key;
        values[':v' + count] = update_data[set_key];
        update_expression_items.push('#n' + count + ' = :v' + count);
      }

      // Iterate all keys to be INCREMENTED
      // Build a safe increment for each named attribute.
      for (const inc_key in increment) {
        // Reserve an alias and amount for this increment.
        count++;
        names['#n' + count] = inc_key;
        values[':v' + count] = increment[inc_key];
        update_expression_items.push('#n' + count + ' = #n' + count + ' + :v' + count);
      }

      // Iterate all keys to be DECREMENTED
      // Build a safe decrement for each named attribute.
      for (const dec_key in decrement) {
        // Reserve an alias and amount for this decrement.
        count++;
        names['#n' + count] = dec_key;
        values[':v' + count] = decrement[dec_key];
        update_expression_items.push('#n' + count + ' = #n' + count + ' - :v' + count);
      }

      // Build SET clause from update expression items
      if (!Lib.Utils.isEmpty(update_expression_items)) {
        update_expression += 'SET ' + update_expression_items.toString();
      }

      // Build REMOVE clause from remove_keys (also use name aliases for safety)
      if (!Lib.Utils.isEmpty(remove_keys)) {
        // Collect the aliases of fields to remove.
        const remove_aliases = [];
        remove_keys.forEach(function (rk) {
          // Assign a safe alias to this removed attribute.
          count++;
          names['#n' + count] = rk;
          remove_aliases.push('#n' + count);
        });
        update_expression += ' REMOVE ' + remove_aliases.toString();
      }

      // Trim leading/trailing whitespace from expression
      update_expression = update_expression.trim();

      // Build service params
      const service_params = {
        TableName: table,
        Key: key,
        UpdateExpression: update_expression,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ReturnValues: 'NONE'
      };

      // Override ReturnValues if specified
      if (!Lib.Utils.isNullOrUndefined(return_state)) {
        service_params.ReturnValues = return_state;
      }

      // Return the update expression with its names and bound values.
      return service_params;

    },


    // ~~~~~~~~~~~~~~~~~~~~ Command Executors ~~~~~~~~~~~~~~~~~~~~
    // Execute pre-built service params against DynamoDB.

    /********************************************************************
    Execute a pre-built Put command (from buildAddRecordCommand).

    @param {Object} instance - Request instance
    @param {Object} service_params - Pre-built service params

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    runAddRecordCommand: async function (instance, service_params) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the write through the service response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Submit the record or translate a service failure.
      try {

        // Send pre-built Put command
        const command = new DynamoDBLib.PutCommand(service_params);
        await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB Put - ' + service_params.TableName, start_ms);

        // Report that the record was stored.
        return {
          success: true,
          error: null
        };

      } catch (error) {

        // Log the write failure before returning a stable error.
        Lib.Debug.debug('DynamoDB writeRecord failed', {
          type: ERRORS.DATABASE_WRITE_FAILED.type,
          table: service_params.TableName,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return the catalog error without service details.
        return {
          success: false,
          error: ERRORS.DATABASE_WRITE_FAILED
        };

      }

    },


    /********************************************************************
    Execute a pre-built Delete command (from buildDeleteRecordCommand).

    @param {Object} instance - Request instance
    @param {Object} service_params - Pre-built service params

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    runDeleteRecordCommand: async function (instance, service_params) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the delete through the service response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Remove the record or translate a service failure.
      try {

        // Send pre-built Delete command
        const command = new DynamoDBLib.DeleteCommand(service_params);
        await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB Delete - ' + service_params.TableName, start_ms);

        // Report that the record was removed.
        return {
          success: true,
          error: null
        };

      } catch (error) {

        // Log the delete failure before returning a stable error.
        Lib.Debug.debug('DynamoDB deleteRecord failed', {
          type: ERRORS.DATABASE_DELETE_FAILED.type,
          table: service_params.TableName,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return the catalog error without service details.
        return {
          success: false,
          error: ERRORS.DATABASE_DELETE_FAILED
        };

      }

    },


    /********************************************************************
    Execute a pre-built Update command (from buildUpdateRecordCommand).

    @param {Object} instance - Request instance
    @param {Object} service_params - Pre-built service params

    @return {Promise<Object>} - { success, attributes, error }
    *********************************************************************/
    runUpdateRecordCommand: async function (instance, service_params) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the update through the service response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Update the record or translate a service failure.
      try {

        // Send pre-built Update command
        const command = new DynamoDBLib.UpdateCommand(service_params);
        const response = await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB Update - ' + service_params.TableName, start_ms);

        // Return updated attributes
        return {
          success: true,
          attributes: response.Attributes || {},
          error: null
        };

      } catch (error) {

        // Log the update failure before returning a stable error.
        Lib.Debug.debug('DynamoDB updateRecord failed', {
          type: ERRORS.DATABASE_UPDATE_FAILED.type,
          table: service_params.TableName,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return the catalog error without service details.
        return {
          success: false,
          attributes: null,
          error: ERRORS.DATABASE_UPDATE_FAILED
        };

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Convenience Functions ~~~~~~~~~~~~~~~~~~~~
    // High-level functions that build params then execute.

    /********************************************************************
    Get a single record by primary key. Supports an optional consistentRead
    option for strongly consistent reads (needed by cache stores to avoid
    stale reads after a concurrent write).

    @param {Object} instance - Request instance
    @param {String} table - Table name
    @param {Object} key - Primary key { pk, sk } or { id }
    @param {Object} [options] - Optional parameters
    @param {Boolean} [options.consistentRead=false] - Use strongly consistent read

    @return {Promise<Object>} - { success, item, error }
    *********************************************************************/
    getRecord: async function (instance, table, key, options) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the read through the service response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Fetch the record or translate a service failure.
      try {

        // Build Get command with optional consistent read
        const get_params = { TableName: table, Key: key };

        // Request a consistent read only when explicitly selected.
        if (options && options.consistentRead === true) {
          get_params.ConsistentRead = true;
        }

        // Send the configured lookup to the service.
        const command = new DynamoDBLib.GetCommand(get_params);
        const response = await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB Get - ' + table, start_ms);

        // Return item if found, null if not
        return {
          success: true,
          item: response.Item || null,
          error: null
        };

      } catch (error) {

        // Log the read failure before returning a stable error.
        Lib.Debug.debug('DynamoDB getRecord failed', {
          type: ERRORS.DATABASE_READ_FAILED.type,
          table: table,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return a missing item with the catalog error.
        return {
          success: false,
          item: null,
          error: ERRORS.DATABASE_READ_FAILED
        };

      }

    },


    /********************************************************************
    Write (create or replace) a record. Always upsert - inserts if absent,
    replaces if present. DRY: uses buildAddRecordCommand + runAddRecordCommand.

    @param {Object} instance - Request instance
    @param {String} table - Table name
    @param {Object} item - Item to store

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    writeRecord: async function (instance, table, item) {

      // Build service params using builder (DRY)
      const service_params = DynamoDB.buildAddRecordCommand(table, item);

      // Execute using command executor (DRY)
      return DynamoDB.runAddRecordCommand(instance, service_params);

    },


    /********************************************************************
    Write a record only if no item with the same primary key exists.
    Uses PutItem with ConditionExpression: attribute_not_exists(pk).
    applied: true means the item was created; applied: false means it
    already existed (not an error). This is the atomic primitive that
    distributed locks are built on.

    @param {Object} instance - Request instance
    @param {String} table - Table name
    @param {Object} key - Primary key (used to extract the PK attribute name for the condition)
    @param {Object} item - Full item to store (must include key attributes)

    @return {Promise<Object>} - { success, applied, error }
    *********************************************************************/
    writeRecordIfNotExists: async function (instance, table, key, item) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the conditional write through the service response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Create the record only when its key is absent.
      try {

        // Extract the partition key attribute name for the condition expression
        const pk_name = Object.keys(key)[0];

        // Send Put with condition expression - atomic create-only
        const command = new DynamoDBLib.PutCommand({
          TableName: table,
          Item: item,
          ConditionExpression: 'attribute_not_exists(#pk)',
          ExpressionAttributeNames: { '#pk': pk_name }
        });

        // Submit the conditional write to the service.
        await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB writeRecordIfNotExists - ' + table, start_ms);

        // Report that the new record was applied.
        return {
          success: true,
          applied: true,
          error: null
        };

      } catch (error) {

        // ConditionalCheckFailedException means the item already existed - not an error
        if (error.name === 'ConditionalCheckFailedException') {

          Lib.Debug.performanceAuditLog('End', 'DynamoDB writeRecordIfNotExists - ' + table, start_ms);

          // Report an existing record as a successful no-op.
          return {
            success: true,
            applied: false,
            error: null
          };

        }

        // Log unexpected failures while keeping the response stable.
        Lib.Debug.debug('DynamoDB writeRecordIfNotExists failed', {
          type: ERRORS.DATABASE_WRITE_FAILED.type,
          table: table,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return a catalog error for the failed conditional write.
        return {
          success: false,
          applied: false,
          error: ERRORS.DATABASE_WRITE_FAILED
        };

      }

    },


    /********************************************************************
    Delete a single record. DRY: uses buildDeleteRecordCommand + runDeleteRecordCommand.

    @param {Object} instance - Request instance
    @param {String} table - Table name
    @param {Object} key - Primary key

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    deleteRecord: async function (instance, table, key) {

      // Build service params using builder (DRY)
      const service_params = DynamoDB.buildDeleteRecordCommand(table, key);

      // Execute using command executor (DRY)
      return DynamoDB.runDeleteRecordCommand(instance, service_params);

    },


    /********************************************************************
    Update an item using structured builder (SET/REMOVE/INCREMENT/DECREMENT).
    DRY: uses buildUpdateRecordCommand + runUpdateRecordCommand.

    @param {Object} instance - Request instance
    @param {String} table - Table name
    @param {Object} key - Primary key
    @param {Object} [update_data] - Key-value pairs to SET
    @param {String[]} [remove_keys] - Keys to REMOVE
    @param {Object} [increment] - Keys to increment { key: amount }
    @param {Object} [decrement] - Keys to decrement { key: amount }
    @param {String} [return_state] - ReturnValues enum

    @return {Promise<Object>} - { success, attributes, error }
    *********************************************************************/
    updateRecord: async function (instance, table, key, update_data, remove_keys, increment, decrement, return_state) {

      // Build service params using builder (DRY)
      const service_params = DynamoDB.buildUpdateRecordCommand(
        table, key, update_data, remove_keys, increment, decrement, return_state
      );

      // Execute using command executor (DRY)
      return DynamoDB.runUpdateRecordCommand(instance, service_params);

    },


    /********************************************************************
    Query items by partition key with full feature set.

    @param {Object} instance - Request instance
    @param {String} table - Table name
    @param {Object} params - Query parameters
    @param {String} params.pk - Partition key value
    @param {String} params.pkName - Partition key attribute name
    @param {String} [params.skCondition] - Sort key condition expression
    @param {Object} [params.skValues] - Sort key expression values
    @param {Number} [params.limit] - Max items to return
    @param {String} [params.indexName] - Global secondary index name
    @param {Object} [params.startKey] - ExclusiveStartKey for pagination
    @param {Boolean} [params.scanForward] - true=ascending, false=descending (default: false)
    @param {String[]} [params.fields] - ProjectionExpression fields list
    @param {String} [params.select] - Select enum: ALL_ATTRIBUTES | COUNT

    @return {Promise<Object>} - { success, items, count, last_key, error }
    *********************************************************************/
    query: async function (instance, table, params) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the query through the service response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Fetch matching records or return a catalog error.
      try {

        // Build base query params with partition key condition
        const service_params = {
          TableName: table,
          KeyConditionExpression: '#pk = :pk' + (params.skCondition ? ' AND ' + params.skCondition : ''),
          ExpressionAttributeNames: { '#pk': params.pkName },
          ExpressionAttributeValues: { ':pk': params.pk },
          ScanIndexForward: false
        };

        // Merge sort key expression values if provided
        if (params.skValues) {
          Object.assign(service_params.ExpressionAttributeValues, params.skValues);
        }

        // Apply limit if provided
        if (params.limit) {
          service_params.Limit = params.limit;
        }

        // Apply secondary index if provided
        if (!Lib.Utils.isNullOrUndefined(params.indexName)) {
          service_params.IndexName = params.indexName;
        }

        // Apply pagination start key if provided
        if (!Lib.Utils.isNullOrUndefined(params.startKey)) {
          service_params.ExclusiveStartKey = params.startKey;
        }

        // Apply sort order (default: descending)
        if (params.scanForward === true) {
          service_params.ScanIndexForward = true;
        }

        // Apply field projection if provided
        if (!Lib.Utils.isEmpty(params.fields)) {
          service_params.ProjectionExpression = params.fields.join(', ');
        }

        // Apply select if provided (e.g., 'COUNT')
        if (!Lib.Utils.isNullOrUndefined(params.select)) {
          service_params.Select = params.select;
        }

        // Send Query command
        const command = new DynamoDBLib.QueryCommand(service_params);
        const response = await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB Query - ' + table, start_ms);

        // Determine last evaluated key for pagination
        const last_key = !Lib.Utils.isNullOrUndefined(response.LastEvaluatedKey)
          ? response.LastEvaluatedKey
          : null;

        // Return the items and cursor for pagination.
        return {
          success: true,
          items: response.Items || [],
          count: response.Count,
          last_key: last_key,
          error: null
        };

      } catch (error) {

        // Log the query failure before returning a stable error.
        Lib.Debug.debug('DynamoDB query failed', {
          type: ERRORS.DATABASE_QUERY_FAILED.type,
          table: table,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return no results with the catalog error.
        return {
          success: false,
          items: [],
          count: 0,
          last_key: null,
          error: ERRORS.DATABASE_QUERY_FAILED
        };

      }

    },


    /********************************************************************
    Count records matching a partition key (uses query with SELECT='COUNT').

    @param {Object} instance - Request instance
    @param {String} table - Table name
    @param {Object} params - Same as query params (pk, pkName, skCondition, skValues, indexName)

    @return {Promise<Object>} - { success, count, error }
    *********************************************************************/
    count: async function (instance, table, params) {

      // Set select to COUNT and delegate to query (DRY)
      const query_params = Object.assign({}, params, { select: 'COUNT' });
      const result = await DynamoDB.query(instance, table, query_params);

      // Return the count and status of the delegated query.
      return {
        success: result.success,
        count: result.count,
        error: result.error
      };

    },


    /********************************************************************
    Scan entire table (use sparingly on large tables).

    @param {Object} instance - Request instance
    @param {String} table - Table name
    @param {Object} [filter] - Filter expression { expression, names, values }

    @return {Promise<Object>} - { success, items, count, error }
    *********************************************************************/
    scan: async function (instance, table, filter) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the scan through the service response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Scan the table or translate a service failure.
      try {

        // Build base scan params
        const service_params = { TableName: table };

        // Apply filter expression if provided
        // Restrict the scan only when the caller provided a filter.
        if (filter) {
          // Bind the filter expression and its names and values.
          service_params.FilterExpression = filter.expression;
          service_params.ExpressionAttributeNames = filter.names;
          service_params.ExpressionAttributeValues = filter.values;
        }

        // Send the filtered scan to the service.
        // Send Scan command
        const command = new DynamoDBLib.ScanCommand(service_params);
        const response = await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB Scan - ' + table, start_ms);

        // Return matching items and the service count.
        return {
          success: true,
          items: response.Items || [],
          count: response.Count,
          error: null
        };

      } catch (error) {

        // Log the scan failure before returning a stable error.
        Lib.Debug.debug('DynamoDB scan failed', {
          type: ERRORS.DATABASE_SCAN_FAILED.type,
          table: table,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return no items with the catalog error.
        return {
          success: false,
          items: [],
          count: 0,
          error: ERRORS.DATABASE_SCAN_FAILED
        };

      }

    },


    /********************************************************************
    Batch get multiple items from one or more tables.

    @param {Object} instance - Request instance
    @param {Object} keysByTable - { tableName: [key1, key2, ...] }

    @return {Promise<Object>} - { success, items, error }
    *********************************************************************/
    batchGetRecords: async function (instance, keysByTable) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the batch lookup through the service response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Fetch records from the requested tables or report failure.
      try {

        // Build request items map from keys-by-table input
        const requestItems = {};
        Object.keys(keysByTable).forEach(function (table) {
          // Associate this table with its requested keys.
          requestItems[table] = { Keys: keysByTable[table] };
        });

        // Send BatchGet command
        const command = new DynamoDBLib.BatchGetCommand({ RequestItems: requestItems });
        const response = await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB BatchGet', start_ms);

        // Return the records grouped by table.
        return {
          success: true,
          items: response.Responses || {},
          error: null
        };

      } catch (error) {

        // Log the batch failure before returning a stable error.
        Lib.Debug.debug('DynamoDB batchGetRecords failed', {
          type: ERRORS.DATABASE_BATCH_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return no records with the catalog error.
        return {
          success: false,
          items: {},
          error: ERRORS.DATABASE_BATCH_FAILED
        };

      }

    },


    /********************************************************************
    Batch write (put/delete) items across one or more tables.

    @param {Object} instance - Request instance
    @param {Object} requestsByTable - { tableName: [{ put: item }, { delete: key }] }

    @return {Promise<Object>} - { success, unprocessed, error }
    *********************************************************************/
    batchWriteAndDeleteRecords: async function (instance, requestsByTable) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the mixed batch through the service response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Submit the mixed writes or return a catalog error.
      try {

        // Transform caller-friendly format into AWS BatchWrite format
        const requestItems = _DynamoDB.buildBatchWriteRequestItems(requestsByTable);

        // Send BatchWrite command
        const command = new DynamoDBLib.BatchWriteCommand({ RequestItems: requestItems });
        const response = await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB BatchWrite', start_ms);

        // Return any items that the service did not process.
        return {
          success: true,
          unprocessed: response.UnprocessedItems || {},
          error: null
        };

      } catch (error) {

        // Log the batch failure before returning a stable error.
        Lib.Debug.debug('DynamoDB batchWriteAndDeleteRecords failed', {
          type: ERRORS.DATABASE_BATCH_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return no processed items with the catalog error.
        return {
          success: false,
          unprocessed: {},
          error: ERRORS.DATABASE_BATCH_FAILED
        };

      }

    },


    /********************************************************************
    Batch add (put) records across tables with automatic 25-item chunking.
    AWS BatchWriteItem limit is 25 items per request. This function handles
    any number of items by recursively splitting into 25-item chunks.

    @param {Object} instance - Request instance
    @param {Object} itemsByTable - { tableName: [item1, item2, ...] }

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    batchWriteRecords: async function (instance, itemsByTable) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the batch write including recursive chunks.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Split items into chunks of 25 and remaining
      const chunk = {};
      const remaining = {};
      let available = 25;

      // Iterate each table and split items within the 25-item limit
      Object.keys(itemsByTable).forEach(function (table) {

        // Get the items belonging to this table.
        const items = itemsByTable[table];

        // Save this table for a later chunk when the current one is full.
        if (available <= 0) {
        // No capacity left - entire table goes to remaining
          remaining[table] = items;
          return;
        }

        // Fill the current chunk with all items that fit.
        if (items.length <= available) {
        // All items fit within available capacity
          chunk[table] = items.map(function (item) {
            // Return this item as a put request.
            return { PutRequest: { Item: item } };
          });
          available -= items.length;
        } else {
        // Split: first part fits, rest goes to remaining
          chunk[table] = items.slice(0, available).map(function (item) {
            // Return this fitting item as a put request.
            return { PutRequest: { Item: item } };
          });
          remaining[table] = items.slice(available);
          available = 0;
        }

      });

      // Send this chunk and continue with remaining records.
      try {

        // Send current chunk
        const command = new DynamoDBLib.BatchWriteCommand({ RequestItems: chunk });
        await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB AddBatchRecords', start_ms);

        // If remaining items exist, recursively process them
        // Continue writing the tables that did not fit in this chunk.
        if (!Lib.Utils.isEmptyObject(remaining)) {
          return DynamoDB.batchWriteRecords(instance, remaining);
        }

        // Report success once every chunk has completed.
        return {
          success: true,
          error: null
        };

      } catch (error) {

        // Log the batch failure before returning a stable error.
        Lib.Debug.debug('DynamoDB batchWriteRecords failed', {
          type: ERRORS.DATABASE_BATCH_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return the catalog error for the failed batch.
        return {
          success: false,
          error: ERRORS.DATABASE_BATCH_FAILED
        };

      }

    },


    /********************************************************************
    Batch delete records across tables with automatic 25-item chunking.
    AWS BatchWriteItem limit is 25 items per request. This function handles
    any number of keys by recursively splitting into 25-item chunks.

    @param {Object} instance - Request instance
    @param {Object} keysByTable - { tableName: [key1, key2, ...] }

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    batchDeleteRecords: async function (instance, keysByTable) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the batch delete including recursive chunks.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Split keys into chunks of 25 and remaining
      const chunk = {};
      const remaining = {};
      let available = 25;

      // Iterate each table and split keys within the 25-item limit
      Object.keys(keysByTable).forEach(function (table) {

        // Get the keys belonging to this table.
        const keys = keysByTable[table];

        // Save this table for a later chunk when the current one is full.
        if (available <= 0) {
        // No capacity left - entire table goes to remaining
          remaining[table] = keys;
          return;
        }

        // Fill the current chunk with all keys that fit.
        if (keys.length <= available) {
        // All keys fit within available capacity
          chunk[table] = keys.map(function (key) {
            // Return this key as a delete request.
            return { DeleteRequest: { Key: key } };
          });
          available -= keys.length;
        } else {
        // Split: first part fits, rest goes to remaining
          chunk[table] = keys.slice(0, available).map(function (key) {
            // Return this fitting key as a delete request.
            return { DeleteRequest: { Key: key } };
          });
          remaining[table] = keys.slice(available);
          available = 0;
        }

      });

      // Send this chunk and continue with remaining keys.
      try {

        // Send current chunk
        const command = new DynamoDBLib.BatchWriteCommand({ RequestItems: chunk });
        await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB DeleteBatchRecords', start_ms);

        // If remaining keys exist, recursively process them
        // Continue deleting the tables that did not fit in this chunk.
        if (!Lib.Utils.isEmptyObject(remaining)) {
          return DynamoDB.batchDeleteRecords(instance, remaining);
        }

        // Report success once every chunk has completed.
        return {
          success: true,
          error: null
        };

      } catch (error) {

        // Log the batch failure before returning a stable error.
        Lib.Debug.debug('DynamoDB batchDeleteRecords failed', {
          type: ERRORS.DATABASE_BATCH_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return the catalog error for the failed batch.
        return {
          success: false,
          error: ERRORS.DATABASE_BATCH_FAILED
        };

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Table management ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Create a DynamoDB table. Idempotent - if the table already exists
    with any schema, returns success without modification. Intended for
    app-managed single-table designs and emulated-testing setups; in
    production, prefer infrastructure-as-code (CloudFormation / Terraform)
    for table provisioning.

    @param {Object} instance - Request instance
    @param {String} table - Table name
    @param {Object} params - Table definition
    @param {Object[]} params.attribute_definitions - [{ name, type: 'S'|'N'|'B' }]
    @param {Object[]} params.key_schema - [{ name, type: 'HASH'|'RANGE' }]
    @param {String} [params.billing_mode] - 'PAY_PER_REQUEST' (default) or 'PROVISIONED'
    @param {Object[]} [params.global_secondary_indexes] - Optional GSI list (same shape)

    @return {Promise<Object>} - { success, already_exists, error }
    *********************************************************************/
    createTable: async function (instance, table, params) {

      // Initialize the client before sending control-plane commands.
      _DynamoDB.initIfNot();

      // Translate the table's attribute definitions for the service.
      const attribute_definitions = params.attribute_definitions.map(function (a) {
        // Return this attribute's service name and type.
        return { AttributeName: a.name, AttributeType: a.type };
      });
      const key_schema = params.key_schema.map(function (k) {
        // Return this key's service name and role.
        return { AttributeName: k.name, KeyType: k.type };
      });

      // Build the table definition with a default billing mode.
      const service_params = {
        TableName: table,
        AttributeDefinitions: attribute_definitions,
        KeySchema: key_schema,
        BillingMode: params.billing_mode || 'PAY_PER_REQUEST'
      };

      // Add secondary indexes only when the caller supplied them.
      if (!Lib.Utils.isEmpty(params.global_secondary_indexes)) {
        service_params.GlobalSecondaryIndexes = params.global_secondary_indexes.map(function (gsi) {
          // Return this index with its key schema and projection.
          return {
            IndexName: gsi.name,
            KeySchema: gsi.key_schema.map(function (k) {
              // Return the index key's service name and role.
              return { AttributeName: k.name, KeyType: k.type };
            }),
            Projection: { ProjectionType: gsi.projection_type || 'ALL' }
          };
        });
      }

      // Create the table or handle an already existing table.
      try {

        // DocumentClient passes through control-plane commands to the
        // underlying DynamoDBClient, so CreateTable works directly.
        const { CreateTableCommand } = require('@aws-sdk/client-dynamodb');

        // Send the table definition to the service.
        const command = new CreateTableCommand(service_params);
        await state.client.send(command);

        // Report that the table was created.
        return { success: true, already_exists: false, error: null };

      } catch (error) {

        // DynamoDB returns ResourceInUseException when the table already exists.
        // Treat an existing table as an idempotent success.
        if (error.name === 'ResourceInUseException') {
          return { success: true, already_exists: true, error: null };
        }

        // Log an unexpected create failure before returning a catalog error.
        Lib.Debug.debug('DynamoDB createTable failed', {
          type: ERRORS.DATABASE_TABLE_CREATE_FAILED.type,
          table: table,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return a stable error without exposing service details.
        return {
          success: false,
          already_exists: false,
          error: ERRORS.DATABASE_TABLE_CREATE_FAILED
        };

      }

    },


    /********************************************************************
    Delete a DynamoDB table. Primarily for test teardown; production
    table lifecycle should be managed by IaC. Idempotent - returns
    success when the table is already absent.

    @param {Object} instance - Request instance
    @param {String} table - Table name

    @return {Promise<Object>} - { success, already_absent, error }
    *********************************************************************/
    deleteTable: async function (instance, table) {

      // Initialize the client before deleting the table.
      _DynamoDB.initIfNot();

      // Delete the table or handle an already absent table.
      try {

        // Load the table-management command only when needed.
        const { DeleteTableCommand } = require('@aws-sdk/client-dynamodb');

        // Request deletion of the named table.
        const command = new DeleteTableCommand({ TableName: table });
        await state.client.send(command);

        // Report that the table was deleted.
        return { success: true, already_absent: false, error: null };

      } catch (error) {

        // Treat an absent table as an idempotent success.
        if (error.name === 'ResourceNotFoundException') {
          return { success: true, already_absent: true, error: null };
        }

        // Log an unexpected delete failure before returning a catalog error.
        Lib.Debug.debug('DynamoDB deleteTable failed', {
          type: ERRORS.DATABASE_TABLE_DELETE_FAILED.type,
          table: table,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return a stable error without exposing service details.
        return {
          success: false,
          already_absent: false,
          error: ERRORS.DATABASE_TABLE_DELETE_FAILED
        };

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Transactions ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Atomic write transaction across one or more tables. Groups up to 10 actions.
    Uses pre-built command objects from buildAddRecordCommand, buildDeleteRecordCommand,
    and buildUpdateRecordCommand.

    @param {Object} instance - Request instance
    @param {Object[]} [add_records] - Array of Put service params
    @param {Object[]} [update_records] - Array of Update service params
    @param {Object[]} [delete_records] - Array of Delete service params

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    transactWriteRecords: async function (instance, add_records, update_records, delete_records) {

      // Ensure DynamoDB client is initialized
      _DynamoDB.initIfNot();

      // Measure the atomic write through the service response.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Submit every action together or report a catalog error.
      try {

        // Build list of transaction items from pre-built command objects
        const transact_items = [];

        // Insert Put commands
        // Include each requested record creation.
        if (!Lib.Utils.isEmpty(add_records)) {
          add_records.forEach(function (command) {
            // Add this record as a transaction put.
            transact_items.push({ Put: command });
          });
        }

        // Insert Update commands
        // Include each requested record update.
        if (!Lib.Utils.isEmpty(update_records)) {
          update_records.forEach(function (command) {
            // Add this record as a transaction update.
            transact_items.push({ Update: command });
          });
        }

        // Insert Delete commands
        // Include each requested record deletion.
        if (!Lib.Utils.isEmpty(delete_records)) {
          delete_records.forEach(function (command) {
            // Add this record as a transaction delete.
            transact_items.push({ Delete: command });
          });
        }

        // Build and send TransactWrite command
        const params = { TransactItems: transact_items };
        const command = new DynamoDBLib.TransactWriteCommand(params);
        await state.client.send(command);

        // Log operation performance
        Lib.Debug.performanceAuditLog('End', 'DynamoDB TransactWrite', start_ms);

        // Report success after every action commits.
        return {
          success: true,
          error: null
        };

      } catch (error) {

        // Log the atomic write failure before returning a stable error.
        Lib.Debug.debug('DynamoDB transactWriteRecords failed', {
          type: ERRORS.DATABASE_TRANSACTION_FAILED.type,
          message: error.message,
          code: error.code || null,
          stack: error.stack
        });

        // Return the catalog error without service details.
        return {
          success: false,
          error: ERRORS.DATABASE_TRANSACTION_FAILED
        };

      }

    }

  };///////////////////////////Public Functions END//////////////////////////////



  //////////////////////////Private Functions START/////////////////////////////
  const _DynamoDB = {

    /********************************************************************
    Transform caller-friendly batch write requests into AWS SDK format.

    Input format (caller-friendly):
    { tableName: [{ put: item }, { delete: key }] }

    Output format (AWS SDK BatchWriteCommand):
    { tableName: [{ PutRequest: { Item: item } }, { DeleteRequest: { Key: key } }] }

    Each request object must have either a 'put' key (for insert/replace) or a
    'delete' key (for removal). Any request without either key is filtered out.

    @param {Object} requestsByTable - Caller-friendly batch write requests
    @return {Object} - AWS SDK-formatted RequestItems
    *********************************************************************/
    buildBatchWriteRequestItems: function (requestsByTable) {

      // Collect the translated requests under each table name.
      const requestItems = {};

      // Iterate each table and transform its requests
      Object.keys(requestsByTable).forEach(function (table) {

        // Convert and filter the requests for this table.
        requestItems[table] = requestsByTable[table].map(function (req) {

          // Put request - insert or replace an item
          if (req.put) {
            return { PutRequest: { Item: req.put } };
          }

          // Delete request - remove an item by key
          if (req.delete) {
            return { DeleteRequest: { Key: req.delete } };
          }

          // Unknown request type - will be filtered out
          return null;

        }).filter(Boolean);

      });

      // Return the service-ready batch request map.
      return requestItems;

    },


    /********************************************************************
    Lazy-load the AWS SDK v3 adapters. Shared across every instance because
    the SDK modules themselves are stateless - only the DocumentClient
    holds per-instance state.

    @return {void}
    *********************************************************************/
    loadAdapter: function () {

      // DynamoDBClient class (base client constructor)
      if (Lib.Utils.isNullOrUndefined(DynamoDBBaseClient)) {
        DynamoDBBaseClient = require('@aws-sdk/client-dynamodb').DynamoDBClient;
      }

      // Document Client and Commands (single reference; commands accessed as DynamoDBLib.CommandName)
      if (Lib.Utils.isNullOrUndefined(DynamoDBLib)) {
        DynamoDBLib = require('@aws-sdk/lib-dynamodb');
      }

    },


    /********************************************************************
    Create this instance's DynamoDB Document Client on first use. Options
    are built from the merged CONFIG; explicit credentials and custom
    endpoint (for DynamoDB Local) are injected if present.

    @return {void}
    *********************************************************************/
    initIfNot: function () {

      // Already built
      if (!Lib.Utils.isNullOrUndefined(state.client)) {
        return;
      }

      // Adapter must be loaded before client creation
      _DynamoDB.loadAdapter();

      // Start measuring the client initialization.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Base client options - region and retry config
      const client_options = {
        region: CONFIG.REGION,
        maxAttempts: CONFIG.MAX_RETRIES
      };

      // Inject explicit credentials if provided via config
      if (!Lib.Utils.isNullOrUndefined(CONFIG.KEY) && !Lib.Utils.isNullOrUndefined(CONFIG.SECRET)) {
        client_options.credentials = {
          accessKeyId: CONFIG.KEY,
          secretAccessKey: CONFIG.SECRET
        };
      }

      // Set custom endpoint for DynamoDB Local (emulated testing)
      if (!Lib.Utils.isNullOrUndefined(CONFIG.ENDPOINT)) {
        client_options.endpoint = CONFIG.ENDPOINT;
      }

      // Build base DynamoDB client
      const base_client = new DynamoDBBaseClient(client_options);

      // Document client options - controls marshalling behavior
      const document_options = {
        marshallOptions: {
          removeUndefinedValues: CONFIG.REMOVE_UNDEFINED_VALUES
        }
      };

      // Wrap base client in Document Client for simplified data access
      state.client = DynamoDBLib.DynamoDBDocumentClient.from(base_client, document_options);

      // Record the completed client startup and its connection settings.
      Lib.Debug.performanceAuditLog('End', 'DynamoDB Client', start_ms);
      Lib.Debug.info('DynamoDB Client Initialized', {
        region: CONFIG.REGION,
        endpoint: CONFIG.ENDPOINT || null
      });

    }

  };//////////////////////////Private Functions END/////////////////////////////



  // Return public interface
  return DynamoDB;

};/////////////////////////// createInterface END ///////////////////////////////
