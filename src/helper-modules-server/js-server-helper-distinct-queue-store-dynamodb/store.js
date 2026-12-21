// Info: DynamoDB store adapter for helper-distinct-queue.
// Implements the 4-method store contract using a composite partition key + sort key.
//
// The application injects a ready-to-use DynamoDB helper via Lib.DynamoDB.
//
// Schema:
//   - PK (`p`): tenant_id (String) - partition boundary
//   - SK (`id`): resource_id + '\u001F' + data_version_ms + '\u001F' + request_id (String)
//   - Attributes: payload (Map), action (String), toc (Number)
//
// The sort key delimiter is a non-printable character (ASCII unit separator)
// defined in CONFIG.KEY_DELIMITER. It will never appear in caller-supplied resource_ids.
//
// Store contract (identical shape across all adapters, validated by the parent):
//   - writeRecord(instance, record)                                    -> { success, error }
//   - queryByResourceId(instance, tenant_id, resource_id)                -> { success, records, error }
//   - queryByResourceIdPrefix(instance, tenant_id, resource_id_prefix)   -> { success, records, error }
//   - deleteByDataVersionLte(instance, tenant_id, resource_id, dv)     -> { success, error }
//
// Plus an idempotent provisioning method (not part of the validated contract):
//   - setupNewStore(instance)                                           -> { success, error }

import storeConfig from './store.config.js';
import storeErrors from './store.errors.js';
import createValidators from './store.validators.js';


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent store instance with its
own Lib, CONFIG, ERRORS, and Validators. Validates CONFIG at construction so
misconfiguration fails fast at startup, not on first request.

@param {Object} shared_libs - Lib container with Utils, Debug, DynamoDB
@param {Object} config      - Overrides merged over adapter config defaults

@return {Object} - Store interface (4 contract methods + setupNewStore)
*********************************************************************/
export default function loader (shared_libs, config) {

  // Dependencies for this instance
  const Lib = {
    Utils: shared_libs.Utils,
    Debug: shared_libs.Debug,
    DynamoDB: shared_libs.DynamoDB
  };

  // Merge overrides over defaults
  const CONFIG = Object.assign(
    {},
    storeConfig,
    config || {}
  );

  // Load internal error catalog
  const ERRORS = storeErrors;

  // Load the validators singleton and inject Lib + ERRORS
  const Validators = createValidators(Lib, ERRORS);

  // Validate CONFIG - throws on misconfiguration
  Validators.validateConfig(CONFIG);

  // Build the public Store interface
  return createInterface(Lib, CONFIG, ERRORS, Validators);

};/////////////////////////// Module-Loader END ////////////////////////////////



/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Builds the public Store interface. All functions close over
Lib, CONFIG, ERRORS, and Validators.

@param {Object} Lib       - Dependency container (Utils, Debug, DynamoDB)
@param {Object} CONFIG    - Merged adapter configuration { table_name }
@param {Object} ERRORS    - Frozen error catalog
@param {Object} Validators - Validators singleton (Lib + ERRORS injected)

@return {Object} - Store interface (4 contract methods + setupNewStore)
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators) { // eslint-disable-line no-unused-vars

  //////////////////////////// Public Functions START ////////////////////////////
  const Store = {


    // ~~~~~~~~~~~~~~~~~~~~ Schema Setup ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Idempotent table provisioning. Creates the table with composite key
    { p, id } if it doesn't exist. Pay-per-request billing is the
    correct default for queue workloads.

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    setupNewStore: async function (instance) {

      // Provision the table idempotently with composite key {p, id}
      const result = await Lib.DynamoDB.createTable(instance, CONFIG.TABLE_NAME, {
        attribute_definitions: [
          { name: 'p',  type: 'S' },
          { name: 'id', type: 'S' }
        ],
        key_schema: [
          { name: 'p',  type: 'HASH' },
          { name: 'id', type: 'RANGE' }
        ],
        billing_mode: 'PAY_PER_REQUEST'
      });

      // Return a service error if the driver call failed
      if (result.success === false) {
        _Store.logDriverFailure('setupNewStore', result.error);
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Report success - table is ready (or already existed)
      Lib.Debug.debug('DistinctQueue dynamodb setupNewStore complete', {
        type: 'SETUP_COMPLETE',
        already_exists: result.already_exists
      });

      // Confirm that the table is ready for queue operations.
      return {
        success: true,
        error: null
      };

    },


    // ~~~~~~~~~~~~~~~~~~~~ Write Operation ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Append a record to the table. Uses PutItem for atomic write.
    The item has composite key { p, id } plus payload, action, toc.

    @param {Object} instance - Request instance
    @param {Object} record   - The record to write (tenant_id, resource_id,
                               data_version, request_id, payload, action, toc)

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    writeRecord: async function (instance, record) {

      // Compose the sort key from raw fields
      const sort_key = _Store.composeSortKey(
        record.resource_id,
        record.data_version,
        record.request_id
      );

      // Build the DynamoDB item with composite key
      const item = {
        p: record.tenant_id,
        id: sort_key,
        payload: record.payload,
        action: record.action,
        toc: record.toc
      };

      // Write the record using PutItem
      const result = await Lib.DynamoDB.writeRecord(
        instance,
        CONFIG.TABLE_NAME,
        item
      );

      // Return service error on failure
      if (result && result.success === false) {
        _Store.logDriverFailure('writeRecord', result.error);
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Confirm that the queue record was persisted.
      return {
        success: true,
        error: null
      };

    },


    // ~~~~~~~~~~~~~~~~~~~~ Query Operations ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Return all records matching (tenant_id, resource_id), sorted by
    data_version ascending (chronological order).

    Uses Query with PK=tenant_id AND begins_with(SK, resource_id + '\u001F')

    @param {Object} instance   - Request instance
    @param {String} tenant_id  - Partition key
    @param {String} resource_id - Exact resource identifier

    @return {Promise<Object>} - { success, records, error }
    *********************************************************************/
    queryByResourceId: async function (instance, tenant_id, resource_id) {

      // The delimiter suffix pins the match to this exact resource, excluding
      // sibling resources that merely share its prefix.
      const result = await _Store.runPrefixQuery(
        instance,
        tenant_id,
        _Store.exactResourcePrefix(resource_id)
      );

      // Return service error on failure
      if (result && result.success === false) {
        _Store.logDriverFailure('queryByResourceId', result.error);
        return {
          success: false,
          records: null,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Reconstruct records from DynamoDB items
      const records = (result.items || []).map(_Store.itemToRecord);

      // Return the jobs for the requested resource in queue record form.
      return {
        success: true,
        records: records,
        error: null
      };

    },


    /********************************************************************
    Return all records for tenant_id whose resource_id starts with the
    given prefix, sorted by data_version ascending.

    Uses Query with PK=tenant_id AND begins_with(SK, prefix)

    @param {Object} instance          - Request instance
    @param {String} tenant_id         - Partition key
    @param {String} resource_id_prefix - Prefix to match (e.g., "account_123.")

    @return {Promise<Object>} - { success, records, error }
    *********************************************************************/
    queryByResourceIdPrefix: async function (instance, tenant_id, resource_id_prefix) {

      // The caller-supplied prefix is matched verbatim against the sort key,
      // so it spans every resource_id beginning with it.
      const result = await _Store.runPrefixQuery(
        instance,
        tenant_id,
        resource_id_prefix
      );

      // Return service error on failure
      if (result && result.success === false) {
        _Store.logDriverFailure('queryByResourceIdPrefix', result.error);
        return {
          success: false,
          records: null,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Reconstruct records from DynamoDB items
      const records = (result.items || []).map(_Store.itemToRecord);

      // Return the jobs whose resource IDs match the requested prefix.
      return {
        success: true,
        records: records,
        error: null
      };

    },


    // ~~~~~~~~~~~~~~~~~~~~ Delete Operation ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Delete all records for (tenant_id, resource_id) where
    data_version <= data_version_boundary.

    DynamoDB does not support range delete, so we:
    1. Query for all records matching tenant_id + resource_id
    2. Filter to items where data_version <= boundary
    3. Batch delete the matching keys

    @param {Object} instance               - Request instance
    @param {String} tenant_id              - Partition key
    @param {String} resource_id            - Resource identifier
    @param {Number} data_version_boundary - Upper bound (inclusive)

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    deleteByDataVersionLte: async function (instance, tenant_id, resource_id, data_version_boundary) {

      // Step 1: Query for all records for this tenant + resource
      const query_result = await _Store.runPrefixQuery(
        instance,
        tenant_id,
        _Store.exactResourcePrefix(resource_id)
      );

      // Return service error on query failure
      if (query_result && query_result.success === false) {
        _Store.logDriverFailure('deleteByDataVersionLte query', query_result.error);
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Step 2: Filter to items where data_version <= boundary
      const items = query_result.items || [];
      const keys_to_delete = [];

      // Consider each stored version for deletion.
      for (const item of items) {
        const record = _Store.itemToRecord(item);

        // Collect keys whose versions are at or below the cleanup boundary.
        if (record.data_version <= data_version_boundary) {
          keys_to_delete.push({ p: item.p, id: item.id });
        }
      }

      // Short-circuit if nothing to delete
      if (Lib.Utils.isEmptyArray(keys_to_delete)) {
        return {
          success: true,
          error: null
        };
      }

      // Step 3: Batch delete the matching keys
      const keysByTable = {};
      keysByTable[CONFIG.TABLE_NAME] = keys_to_delete;

      // Send the selected keys to the driver in a batch.
      const delete_result = await Lib.DynamoDB.batchDeleteRecords(
        instance,
        keysByTable
      );

      // Return service error on delete failure
      if (delete_result && delete_result.success === false) {
        _Store.logDriverFailure('deleteByDataVersionLte batchDelete', delete_result.error);
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Log the count of matching versions removed for this resource.
      Lib.Debug.debug('DistinctQueue dynamodb deleteByDataVersionLte complete', {
        deleted_count: keys_to_delete.length,
        tenant_id: tenant_id,
        resource_id: resource_id,
        boundary: data_version_boundary
      });

      // Confirm that cleanup completed for the requested version range.
      return {
        success: true,
        error: null
      };

    }


  };//////////////////////////// Public Functions END ////////////////////////////



  //////////////////////////// Private Functions START ///////////////////////////
  const _Store = {

    // ~~~~~~~~~~~~~~~~~~~~ Key Composition & Parsing ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Compose the DynamoDB sort key from raw record fields. The three
    segments are joined by CONFIG.KEY_DELIMITER:
    resource_id + CONFIG.KEY_DELIMITER + data_version + CONFIG.KEY_DELIMITER + request_id

    @param {String} resource_id  - Opaque resource identifier
    @param {Number} data_version - Millisecond timestamp
    @param {String} request_id   - Compact UUID

    @return {String} - Composite sort key
    *********************************************************************/
    composeSortKey: function (resource_id, data_version, request_id) {

      // Return the resource-prefixed key identifying this particular write.
      return resource_id + CONFIG.KEY_DELIMITER + data_version + CONFIG.KEY_DELIMITER + request_id;
    },


    /********************************************************************
    Parse a composite sort key back into its three segments. Inverse of
    composeSortKey. data_version is coerced back to a Number.

    @param {String} sort_key - The stored sort key

    @return {Object} - { resource_id, data_version, request_id }
    *********************************************************************/
    parseSortKey: function (sort_key) {

      // Split the stored key into its routing and write identity fields.
      const parts = sort_key.split(CONFIG.KEY_DELIMITER);

      // Return the key fields with the version converted back to a number.
      return {
        resource_id: parts[0],
        data_version: parseInt(parts[1], 10),
        request_id: parts[2]
      };
    },


    /********************************************************************
    Build the begins_with prefix that matches exactly one resource_id.
    Appending the delimiter prevents matching sibling resources whose
    ids merely start with this resource_id (e.g. "acc_1" vs "acc_12").

    @param {String} resource_id - Exact resource identifier

    @return {String} - Prefix ending in the key delimiter
    *********************************************************************/
    exactResourcePrefix: function (resource_id) {

      // End the prefix at the delimiter to exclude longer resource IDs.
      return resource_id + CONFIG.KEY_DELIMITER;
    },


    // ~~~~~~~~~~~~~~~~~~~~ Query Helpers ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Run a partition-scoped begins_with query on the sort key. Shared by
    queryByResourceId, queryByResourceIdPrefix, and the read phase of
    deleteByDataVersionLte. Returns the raw driver result so each caller
    owns its own success/error shaping.

    @param {Object} instance     - Request instance
    @param {String} tenant_id    - Partition key value
    @param {String} prefix_value - Sort key prefix to match

    @return {Promise<Object>} - Raw driver result { success, items, error }
    *********************************************************************/
    runPrefixQuery: function (instance, tenant_id, prefix_value) {

      // Return the driver's query within the tenant and requested key prefix.
      return Lib.DynamoDB.query(
        instance,
        CONFIG.TABLE_NAME,
        {
          pk: tenant_id,
          pkName: 'p',
          skCondition: 'begins_with(id, :prefix)',
          skValues: { ':prefix': prefix_value },
          scanForward: true
        }
      );
    },


    // ~~~~~~~~~~~~~~~~~~~~ Record Reconstruction ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Reconstruct a full record from the DynamoDB item. The item has PK
    `p`, SK `id`, and attributes payload, action, toc. The sort key is
    parsed back into resource_id, data_version, and request_id.

    @param {Object} item - The DynamoDB item { p, id, payload, action, toc }

    @return {Object} - Record with top-level tenant_id, resource_id, data_version, etc.
    *********************************************************************/
    itemToRecord: function (item) {

      // Read the queue identity fields from the stored sort key.
      const key = _Store.parseSortKey(item.id);

      // Return the queue record with its key fields restored.
      return {
        tenant_id: item.p,
        resource_id: key.resource_id,
        data_version: key.data_version,
        request_id: key.request_id,
        sort_key: item.id,
        payload: item.payload,
        action: item.action,
        toc: item.toc
      };
    },


    // ~~~~~~~~~~~~~~~~~~~~ Error Helpers ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Log a backend driver failure in the shape every public method uses
    before returning ERRORS.SERVICE_UNAVAILABLE. Centralizes the debug
    payload so the operation label is the only thing that varies.

    @param {String} operation    - Label of the failing operation
    @param {Object} driver_error - The error object from the driver result

    @return {void}
    *********************************************************************/
    logDriverFailure: function (operation, driver_error) {

      // Log diagnostics without exposing driver details in the result.
      Lib.Debug.debug('DistinctQueue dynamodb ' + operation + ' failed', {
        type: ERRORS.SERVICE_UNAVAILABLE.type,
        driver_type: driver_error && driver_error.type,
        driver_message: driver_error && driver_error.message
      });
    }


  };//////////////////////////// Private Functions END ///////////////////////////

  // Return the queue store bound to the selected table.
  return Store;

};/////////////////////////// createInterface END //////////////////////////////
