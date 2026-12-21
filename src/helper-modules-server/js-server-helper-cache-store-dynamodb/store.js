// Info: DynamoDB store adapter for helper-cache. Fully independent
// module that owns its own CONFIG, ERRORS, and Validators. Uses a
// single-table design with partition key = namespace and sort key =
// cache_code, giving O(1) getCache/setCache/deleteCache and
// partition-scoped deleteCacheByPrefix/clearCache/listCacheCodes.
//
// The cache module forwards namespace and cache_code as separate
// parameters; this adapter maps them to the DynamoDB primary key
// (PARTITION_KEY, SORT_KEY). No key flattening or separator is needed
// because DynamoDB has a native composite key.
//
// TTL is handled via DynamoDB native TTL on the EXPIRY_FIELD attribute.
// The adapter writes a Unix epoch timestamp (seconds) to EXPIRY_FIELD
// when ttl_seconds is provided. DynamoDB's background sweeper deletes
// expired items within ~48 hours. For immediate expiry correctness,
// the adapter also checks expiry on read and treats expired items as
// misses (the item may still be physically present before the sweeper
// runs).
//
// deleteCacheByPrefix, clearCache, and listCacheCodes use Query with
// begins_with on the sort key, scoped to one partition key (namespace).
// This is O(N) over the partition, not the entire table - a significant
// advantage over the flat-keyspace Valkey adapter.
//
// Standard factory shape: receives shared_libs, picks DynamoDB driver as
// Lib.DynamoDB (capability-named key, not vendor-named).
//
// Store contract (identical shape across all adapters):
//   - getCache(instance, namespace, cache_code)                       -> { success, value, error }
//   - setCache(instance, namespace, cache_code, value, ttl_seconds)   -> { success, error }
//   - deleteCache(instance, namespace, cache_code)                    -> { success, error }
//   - deleteCacheByPrefix(instance, namespace, cache_code_prefix)     -> { success, deleted_count, error }
//   - clearCache(instance, namespace)                                 -> { success, deleted_count, error }
//   - listCacheCodes(instance, namespace, cache_code_prefix?)         -> { success, cache_codes, error }
//   - getCacheExists(instance, namespace, cache_code)                 -> { success, exists, error }
//   - setCacheLock(instance, namespace, cache_code, options)          -> { success, applied, error }
//   - releaseCacheLock(instance, namespace, cache_code)               -> { success, error }
//
// Serialization: this adapter owns JSON.stringify on setCache and
// JSON.parse on getCache. The cache module passes raw JavaScript
// objects; the adapter serializes before handing to Lib.DynamoDB and
// deserializes before returning to the cache module. DynamoDB's
// Document Client stores the JSON string as a single string attribute
// (VALUE_FIELD).
//
// Lock keys use a separate sort-key prefix (LOCK_SORT_KEY_PREFIX) within
// the same table and partition, so lock items are distinct from cache
// entry items. setCacheLock uses Lib.DynamoDB.writeRecordIfNotExists
// (atomic PutItem with attribute_not_exists condition) with an expiry
// timestamp.

import storeConfig from './store.config.js';
import storeErrors from './store.errors.js';
import createValidators from './store.validators.js';



/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Thin loader. Picks dependencies from the injected container, merges
config over defaults, validates config via the Validators singleton,
then delegates to createInterface. Each call returns an independent
Store instance.

@param {Object} shared_libs - Dependency container (Utils, Debug, DynamoDB)
@param {Object} config      - Overrides merged over adapter config defaults

@return {Object} - Store interface (9 methods: getCache, setCache, deleteCache, deleteCacheByPrefix, clearCache, listCacheCodes, getCacheExists, setCacheLock, releaseCacheLock)
*********************************************************************/
export default function loader (shared_libs, config) {

  // Dependencies for this instance - by reference from the shared container
  const Lib = {
    Utils: shared_libs.Utils,
    Debug: shared_libs.Debug,
    DynamoDB: shared_libs.DynamoDB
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
Builds the public Store interface for one instance. All functions
close over the same Lib, CONFIG, and ERRORS.

@param {Object} Lib        - Dependency container (Utils, Debug, DynamoDB)
@param {Object} CONFIG     - Merged adapter configuration (validated)
@param {Object} ERRORS     - Frozen error catalog
@param {Object} Validators - Validators singleton (Lib + ERRORS injected)

@return {Object} - Store interface (9 methods: getCache, setCache, deleteCache, deleteCacheByPrefix, clearCache, listCacheCodes, getCacheExists, setCacheLock, releaseCacheLock)
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators) { // eslint-disable-line no-unused-vars

  ////////////////////////////// Public Functions START ////////////////////////
  const Store = {


    /********************************************************************
    Read one cached value by composite key. Returns value: null on a
    miss (key absent or expired). The stored JSON string is
    deserialized to a JavaScript object before being returned to the
    cache module. Delegates to Lib.DynamoDB.getRecord.

    If the item exists but its EXPIRY_FIELD timestamp has passed, the
    adapter treats it as a miss (the DynamoDB TTL sweeper may not have
    deleted it yet) and deletes the stale item.

    @param {Object} instance   - Request instance
    @param {String} namespace  - Logical group for the cache entry
    @param {String} cache_code - Specific entry identifier within the namespace

    @return {Promise<Object>} - { success, value, error }
    *********************************************************************/
    getCache: async function (instance, namespace, cache_code) {

      // Fetch the item by composite primary key with strongly consistent read
      // (cache reads must see the most recent write, especially in getOrFetchCache
      // double-check locking where a concurrent caller may have just stored the value)
      const result = await Lib.DynamoDB.getRecord(
        instance,
        CONFIG.TABLE_NAME,
        _Store.composeKey(namespace, cache_code),
        { consistentRead: true }
      );

      // Return a service error if the driver call failed
      if (result.success === false) {
        _Store.logDriverFailure('getCache', result.error);
        return {
          success: false,
          value: null,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // A miss is not an error - pass null straight through
      if (result.item === null || result.item === undefined) {
        return {
          success: true,
          value: null,
          error: null
        };
      }

      // Check whether the item has expired (DynamoDB TTL sweeper may lag)
      if (_Store.isExpired(result.item, instance)) {

        // Delete the stale item so subsequent reads do not pay the cost
        await Lib.DynamoDB.deleteRecord(
          instance,
          CONFIG.TABLE_NAME,
          _Store.composeKey(namespace, cache_code)
        );

        return {
          success: true,
          value: null,
          error: null
        };
      }

      // Deserialize the stored JSON string - this adapter owns deserialization
      try {
        return {
          success: true,
          value: JSON.parse(result.item[CONFIG.VALUE_FIELD]),
          error: null
        };
      } catch (err) {
        // Log the malformed entry and fall back to a serialization error.
        Lib.Debug.debug('[helper-cache-store-dynamodb] getCache deserialization failed', {
          namespace: namespace,
          cache_code: cache_code,
          error: err && err.message
        });
        // Return no value when the stored entry cannot be decoded.
        return {
          success: false,
          value: null,
          error: ERRORS.SERIALIZATION_FAILED
        };
      }

    },


    /********************************************************************
    Write one cached value with an optional TTL. The value is a raw
    JavaScript object from the cache module; this adapter serializes
    it to JSON before handing it to Lib.DynamoDB. ttl_seconds is
    positional and optional - when absent, the item has no expiry.
    Delegates to Lib.DynamoDB.writeRecord (upsert).

    @param {Object} instance    - Request instance
    @param {String} namespace   - Logical group for the cache entry
    @param {String} cache_code  - Specific entry identifier within the namespace
    @param {*} value            - Raw JavaScript value to cache
    @param {Number} ttl_seconds - Optional lifetime in seconds

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    setCache: async function (instance, namespace, cache_code, value, ttl_seconds) {

      // Serialize the value to JSON - this adapter owns serialization
      let serialized;

      // Encode the cache value before writing it.
      try {
        serialized = JSON.stringify(value);
      } catch (err) {
        // Log the encoding failure and leave the stored entry unchanged.
        Lib.Debug.debug('[helper-cache-store-dynamodb] setCache serialization failed', {
          namespace: namespace,
          cache_code: cache_code,
          error: err && err.message
        });
        // Return the serialization error without writing to the table.
        return {
          success: false,
          error: ERRORS.SERIALIZATION_FAILED
        };
      }

      // Compute the expiry timestamp in Unix epoch seconds (when TTL is provided)
      let expiry_seconds;

      // Calculate an expiry only when the caller requested a lifetime.
      if (!Lib.Utils.isNullOrUndefined(ttl_seconds)) {
        expiry_seconds = instance.time + ttl_seconds;
      }

      // Build the DynamoDB item and write it (upsert)
      const item = _Store.composeItem(namespace, cache_code, serialized, expiry_seconds);
      const result = await Lib.DynamoDB.writeRecord(instance, CONFIG.TABLE_NAME, item);

      // Return a service error if the driver call failed
      if (result.success === false) {
        _Store.logDriverFailure('setCache', result.error);
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Report success
      return {
        success: true,
        error: null
      };

    },


    /********************************************************************
    Idempotent delete of one cache entry. Delegates to
    Lib.DynamoDB.deleteRecord. A missing item is still success.

    @param {Object} instance   - Request instance
    @param {String} namespace  - Logical group for the cache entry
    @param {String} cache_code - Specific entry identifier within the namespace

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    deleteCache: async function (instance, namespace, cache_code) {

      // Delete the item by its composite primary key
      const result = await Lib.DynamoDB.deleteRecord(
        instance,
        CONFIG.TABLE_NAME,
        _Store.composeKey(namespace, cache_code)
      );

      // Return a service error if the driver call failed
      if (result.success === false) {
        _Store.logDriverFailure('deleteCache', result.error);
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Report success - idempotent
      return {
        success: true,
        error: null
      };

    },


    /********************************************************************
    Selective mass invalidation. Query for all items in the namespace
    matching the cache_code_prefix, then batch-delete them.
    Short-circuits on zero matches. O(N) over the partition, not the
    entire table. The cache_code_prefix is required. To wipe every
    entry in a namespace, use clearCache instead.

    @param {Object} instance          - Request instance
    @param {String} namespace         - Logical group for the cache entries
    @param {String} cache_code_prefix - Required prefix. Only entries whose cache_code starts with this are deleted

    @return {Promise<Object>} - { success, deleted_count, error }
    *********************************************************************/
    deleteCacheByPrefix: async function (instance, namespace, cache_code_prefix) {

      // Build the query parameters - prefix is required, use begins_with on the sort key
      const query_params = {
        pk: namespace,
        pkName: CONFIG.PARTITION_KEY,
        skCondition: 'begins_with(' + CONFIG.SORT_KEY + ', :sk)',
        skValues: { ':sk': cache_code_prefix }
      };

      // Query for all items in the namespace matching the prefix
      const query_result = await Lib.DynamoDB.query(
        instance,
        CONFIG.TABLE_NAME,
        query_params
      );

      // Return a service error if the query failed
      if (query_result.success === false) {
        _Store.logDriverFailure('deleteCacheByPrefix (query)', query_result.error);
        return {
          success: false,
          deleted_count: 0,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Short-circuit on zero matches - no delete roundtrip needed
      if (query_result.items.length === 0) { // eslint-disable-line superloom/utils-primitives -- the injected driver supplies items without an array check here
        return {
          success: true,
          deleted_count: 0,
          error: null
        };
      }

      // Filter out lock items - deleteCacheByPrefix operates on cache entries only,
      // not on distributed lock items which share the same partition
      const cache_items = query_result.items.filter(function (item) {
        // Leave lock items out of the prefix delete.
        return item[CONFIG.SORT_KEY].indexOf(CONFIG.LOCK_SORT_KEY_PREFIX) !== 0;
      });

      // Short-circuit if only lock items were found
      if (Lib.Utils.isEmptyArray(cache_items)) {
        return {
          success: true,
          deleted_count: 0,
          error: null
        };
      }

      // Build the batch delete key map from the queried cache items
      const keysByTable = {};
      keysByTable[CONFIG.TABLE_NAME] = cache_items.map(function (item) {
        // Extract the two key fields needed by the batch delete.
        const key = {};
        key[CONFIG.PARTITION_KEY] = item[CONFIG.PARTITION_KEY];
        key[CONFIG.SORT_KEY] = item[CONFIG.SORT_KEY];

        // Return the key that identifies this matching entry.
        return key;
      });

      // Delete all matched items in one (or more, if chunked) batch call
      const delete_result = await Lib.DynamoDB.batchDeleteRecords(instance, keysByTable);

      // Return a service error if the batch delete failed
      if (delete_result.success === false) {
        _Store.logDriverFailure('deleteCacheByPrefix (batchDelete)', delete_result.error);
        return {
          success: false,
          deleted_count: 0,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Report success with the count of deleted cache items
      return {
        success: true,
        deleted_count: cache_items.length,
        error: null
      };

    },


    /********************************************************************
    Wipe every cache entry in the namespace. Query for all items in
    the namespace (no sort-key condition), then batch-delete them.
    Short-circuits on zero matches. O(N) over the partition, not the
    entire table.

    @param {Object} instance   - Request instance
    @param {String} namespace  - Logical group for the cache entries

    @return {Promise<Object>} - { success, deleted_count, error }
    *********************************************************************/
    clearCache: async function (instance, namespace) {

      // Build the query parameters - no prefix, query by partition key only
      // (DynamoDB rejects empty string values for key attributes in begins_with)
      const query_params = {
        pk: namespace,
        pkName: CONFIG.PARTITION_KEY
      };

      // Query for all items in the namespace
      const query_result = await Lib.DynamoDB.query(
        instance,
        CONFIG.TABLE_NAME,
        query_params
      );

      // Return a service error if the query failed
      if (query_result.success === false) {
        _Store.logDriverFailure('clearCache (query)', query_result.error);
        return {
          success: false,
          deleted_count: 0,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Short-circuit on zero matches - no delete roundtrip needed
      if (query_result.items.length === 0) { // eslint-disable-line superloom/utils-primitives -- the injected driver supplies items without an array check here
        return {
          success: true,
          deleted_count: 0,
          error: null
        };
      }

      // Filter out lock items - clearCache operates on cache entries only,
      // not on distributed lock items which share the same partition
      const cache_items = query_result.items.filter(function (item) {
        // Preserve active lock items during namespace cleanup.
        return item[CONFIG.SORT_KEY].indexOf(CONFIG.LOCK_SORT_KEY_PREFIX) !== 0;
      });

      // Short-circuit if only lock items were found
      if (Lib.Utils.isEmptyArray(cache_items)) {
        return {
          success: true,
          deleted_count: 0,
          error: null
        };
      }

      // Build the batch delete key map from the queried cache items
      const keysByTable = {};
      keysByTable[CONFIG.TABLE_NAME] = cache_items.map(function (item) {
        // Extract the table key for this namespace entry.
        const key = {};
        key[CONFIG.PARTITION_KEY] = item[CONFIG.PARTITION_KEY];
        key[CONFIG.SORT_KEY] = item[CONFIG.SORT_KEY];

        // Return the entry key to the namespace delete batch.
        return key;
      });

      // Delete all matched items in one (or more, if chunked) batch call
      const delete_result = await Lib.DynamoDB.batchDeleteRecords(instance, keysByTable);

      // Return a service error if the batch delete failed
      if (delete_result.success === false) {
        _Store.logDriverFailure('clearCache (batchDelete)', delete_result.error);
        return {
          success: false,
          deleted_count: 0,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Report success with the count of deleted cache items
      return {
        success: true,
        deleted_count: cache_items.length,
        error: null
      };

    },


    /********************************************************************
    List cache_codes in the namespace matching the prefix. Query for
    all items in the namespace matching the sort-key prefix, extract
    the SORT_KEY attribute from each, return the cache_codes. O(N)
    over the partition, not the entire table.

    @param {Object} instance        - Request instance
    @param {String} namespace       - Logical group for the cache entries
    @param {String} cache_code_prefix - Optional prefix. Omit to list the whole namespace

    @return {Promise<Object>} - { success, cache_codes, error }
    *********************************************************************/
    listCacheCodes: async function (instance, namespace, cache_code_prefix) {

      // Build the query parameters - when a prefix is given, use begins_with
      // on the sort key; when no prefix is given, query by partition key only
      // (DynamoDB rejects empty string values for key attributes in begins_with)
      const query_params = {
        pk: namespace,
        pkName: CONFIG.PARTITION_KEY
      };

      // Narrow the namespace query when the caller supplied a prefix.
      if (cache_code_prefix) {
        query_params.skCondition = 'begins_with(' + CONFIG.SORT_KEY + ', :sk)';
        query_params.skValues = { ':sk': cache_code_prefix };
      }

      // Query for all items in the namespace matching the prefix
      const query_result = await Lib.DynamoDB.query(
        instance,
        CONFIG.TABLE_NAME,
        query_params
      );

      // Return a service error if the query failed
      if (query_result.success === false) {
        _Store.logDriverFailure('listCacheCodes (query)', query_result.error);
        return {
          success: false,
          cache_codes: [],
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Extract the sort key (cache_code) from each item, excluding lock
      // items and entries whose TTL has passed but which the DynamoDB
      // sweeper has not yet removed, so list agrees with get
      const cache_codes = query_result.items
        .filter(function (item) {
          // Exclude lock records from the list of cached entries.
          return item[CONFIG.SORT_KEY].indexOf(CONFIG.LOCK_SORT_KEY_PREFIX) !== 0;
        })
        .filter(function (item) {
          // Exclude expired entries even if the store has not removed them.
          return !_Store.isExpired(item, instance);
        })
        .map(function (item) {
          // Return only the public cache code from each surviving entry.
          return item[CONFIG.SORT_KEY];
        });

      // Report success with the list of cache_codes
      return {
        success: true,
        cache_codes: cache_codes,
        error: null
      };

    },


    /********************************************************************
    Check whether a cache entry exists without fetching its value.
    Delegates to Lib.DynamoDB.getRecord and checks for item presence
    and expiry. Returns exists: true if the item is present and not
    expired, false otherwise.

    DynamoDB does not have a native "exists" check without fetching
    the item. A projection expression could reduce the data transfer,
    but the driver's getRecord does not support projections. The full
    item is fetched; the value is simply not deserialized.

    @param {Object} instance   - Request instance
    @param {String} namespace  - Logical group for the cache entry
    @param {String} cache_code - Specific entry identifier within the namespace

    @return {Promise<Object>} - { success, exists, error }
    *********************************************************************/
    getCacheExists: async function (instance, namespace, cache_code) {

      // Fetch the item to check existence with strongly consistent read
      // (same rationale as getCache: must see the most recent write)
      const result = await Lib.DynamoDB.getRecord(
        instance,
        CONFIG.TABLE_NAME,
        _Store.composeKey(namespace, cache_code),
        { consistentRead: true }
      );

      // Return a service error if the driver call failed
      if (result.success === false) {
        _Store.logDriverFailure('getCacheExists', result.error);
        return {
          success: false,
          exists: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Item does not exist
      if (result.item === null || result.item === undefined) {
        return {
          success: true,
          exists: false,
          error: null
        };
      }

      // Check whether the item has expired
      if (_Store.isExpired(result.item, instance)) {
        return {
          success: true,
          exists: false,
          error: null
        };
      }

      // Item exists and has not expired
      return {
        success: true,
        exists: true,
        error: null
      };

    },


    /********************************************************************
    Acquire a distributed lock for a cache entry. Uses
    Lib.DynamoDB.writeRecordIfNotExists (atomic PutItem with
    attribute_not_exists condition) with an expiry timestamp derived
    from options.timeout_ms. The lock key is a separate sort key
    (LOCK_SORT_KEY_PREFIX + cache_code) within the same partition,
    so lock items do not collide with cache entry items.

    Returns applied: true if this caller acquired the lock, false if
    another caller already holds it. applied: false is not an error.

    The lock auto-expires via DynamoDB native TTL on EXPIRY_FIELD.
    Because the DynamoDB TTL sweeper may take up to 48 hours to delete
    expired items, the adapter also reclaims stale locks: when
    writeRecordIfNotExists returns applied: false, the adapter checks
    whether the existing lock item has expired. If it has, the stale
    lock is deleted and the atomic write is retried. The race window
    between the check and the retry is tiny and the worst case is two
    callers fetching instead of one - the stampede protection degrades
    gracefully, it does not fail.

    @param {Object} instance   - Request instance
    @param {String} namespace  - Logical group for the cache entry
    @param {String} cache_code - Specific entry identifier within the namespace
    @param {Object} options    - { timeout_ms: Number } lock auto-expiry in milliseconds

    @return {Promise<Object>} - { success, applied, error }
    *********************************************************************/
    setCacheLock: async function (instance, namespace, cache_code, options) {

      // Convert milliseconds to seconds for the expiry timestamp
      const timeout_ms = (options && options.timeout_ms) || 3000;
      const ttl_seconds = Math.max(1, Math.ceil(timeout_ms / 1000));
      const expiry_seconds = instance.time + ttl_seconds;

      // Build the lock item and attempt an atomic create-only write
      const lock_key = _Store.composeLockKey(namespace, cache_code);
      const lock_item = _Store.composeLockItem(namespace, cache_code, expiry_seconds);
      const result = await Lib.DynamoDB.writeRecordIfNotExists(
        instance,
        CONFIG.TABLE_NAME,
        lock_key,
        lock_item
      );

      // Return a service error if the driver call failed
      if (result.success === false) {
        _Store.logDriverFailure('setCacheLock', result.error);
        return {
          success: false,
          applied: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Lock acquired on the first attempt
      if (result.applied === true) {
        return {
          success: true,
          applied: true,
          error: null
        };
      }

      // Lock not acquired - check whether the existing lock has expired
      // (DynamoDB TTL sweeper may not have deleted it yet). Use strongly
      // consistent read to avoid seeing a stale lock that was already released.
      const existing = await Lib.DynamoDB.getRecord(
        instance,
        CONFIG.TABLE_NAME,
        lock_key,
        { consistentRead: true }
      );

      // Return a service error if the driver call failed
      if (existing.success === false) {
        _Store.logDriverFailure('setCacheLock (stale check)', existing.error);
        return {
          success: false,
          applied: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // If the existing lock has not expired, it is genuinely held
      if (existing.item !== null && existing.item !== undefined && !_Store.isExpired(existing.item, instance)) {
        return {
          success: true,
          applied: false,
          error: null
        };
      }

      // The existing lock has expired (or the item vanished between calls).
      // Delete the stale lock and retry the atomic write.
      await Lib.DynamoDB.deleteRecord(instance, CONFIG.TABLE_NAME, lock_key);

      // Retry the atomic create-only write
      const retry = await Lib.DynamoDB.writeRecordIfNotExists(
        instance,
        CONFIG.TABLE_NAME,
        lock_key,
        lock_item
      );

      // Return a service error if the retry failed
      if (retry.success === false) {
        _Store.logDriverFailure('setCacheLock (retry)', retry.error);
        return {
          success: false,
          applied: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Pass the retry's applied flag straight through
      return {
        success: true,
        applied: retry.applied,
        error: null
      };

    },


    /********************************************************************
    Release a distributed lock. Delegates to Lib.DynamoDB.deleteRecord.
    Idempotent: succeeds even if the lock was already released or
    expired via TTL.

    @param {Object} instance   - Request instance
    @param {String} namespace  - Logical group for the cache entry
    @param {String} cache_code - Specific entry identifier within the namespace

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    releaseCacheLock: async function (instance, namespace, cache_code) {

      // Delete the lock item by its composite primary key
      const result = await Lib.DynamoDB.deleteRecord(
        instance,
        CONFIG.TABLE_NAME,
        _Store.composeLockKey(namespace, cache_code)
      );

      // Return a service error if the driver call failed
      if (result.success === false) {
        _Store.logDriverFailure('releaseCacheLock', result.error);
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Report success - idempotent
      return {
        success: true,
        error: null
      };

    }

  };////////////////////////////// Public Functions END ////////////////////////



  //////////////////////////// Private Functions START //////////////////////////
  const _Store = {

    /******************************************************************
    Build the DynamoDB primary key object for one cache entry.

    @param {String} namespace
    @param {String} cache_code

    @return {Object} - { [PARTITION_KEY]: namespace, [SORT_KEY]: cache_code }
    ******************************************************************/
    composeKey: function (namespace, cache_code) {

      // Set the namespace and code under the configured key names.
      const key = {};
      key[CONFIG.PARTITION_KEY] = namespace;
      key[CONFIG.SORT_KEY] = cache_code;

      // Return the primary key for the cached value.
      return key;
    },


    /******************************************************************
    Build the DynamoDB primary key object for a distributed lock.
    Lock items share the same partition key (namespace) as cache
    entries but use a distinct sort-key prefix so they do not collide
    with cache_code values.

    @param {String} namespace
    @param {String} cache_code

    @return {Object} - { [PARTITION_KEY]: namespace, [SORT_KEY]: LOCK_SORT_KEY_PREFIX + cache_code }
    ******************************************************************/
    composeLockKey: function (namespace, cache_code) {

      // Keep the lock in the same partition but under a distinct sort key.
      const key = {};
      key[CONFIG.PARTITION_KEY] = namespace;
      key[CONFIG.SORT_KEY] = CONFIG.LOCK_SORT_KEY_PREFIX + cache_code;

      // Return the primary key used to acquire or release the lock.
      return key;
    },


    /******************************************************************
    Build the full DynamoDB item for a cache entry. The item includes
    the primary key attributes, the serialized value, and the expiry
    timestamp (when ttl_seconds is provided).

    @param {String} namespace
    @param {String} cache_code
    @param {String} serialized_value - JSON string
    @param {Number|undefined} expiry_seconds - Unix epoch seconds, or undefined for no expiry

    @return {Object} - DynamoDB item
    ******************************************************************/
    composeItem: function (namespace, cache_code, serialized_value, expiry_seconds) {

      // Assemble the cache entry from its key and encoded payload.
      const item = _Store.composeKey(namespace, cache_code);
      item[CONFIG.VALUE_FIELD] = serialized_value;

      // Add the deadline only for entries with a lifetime.
      if (!Lib.Utils.isNullOrUndefined(expiry_seconds)) {
        item[CONFIG.EXPIRY_FIELD] = expiry_seconds;
      }

      // Return the complete entry for storage.
      return item;
    },


    /******************************************************************
    Build the full DynamoDB item for a distributed lock. The item
    includes the lock primary key and the expiry timestamp.

    @param {String} namespace
    @param {String} cache_code
    @param {Number} expiry_seconds - Unix epoch seconds

    @return {Object} - DynamoDB item
    ******************************************************************/
    composeLockItem: function (namespace, cache_code, expiry_seconds) {

      // Give the lock its own key and a deadline for automatic release.
      const item = _Store.composeLockKey(namespace, cache_code);
      item[CONFIG.EXPIRY_FIELD] = expiry_seconds;

      // Return the lock record without a cached payload.
      return item;
    },


    /******************************************************************
    Check whether a retrieved item has expired. Compares the
    EXPIRY_FIELD attribute against the current instance time. Returns
    true when the item has expired (even if the DynamoDB sweeper has
    not yet deleted it).

    @param {Object} item    - DynamoDB item
    @param {Object} instance - Request instance (for current time)

    @return {Boolean} - true if expired, false otherwise
    ******************************************************************/
    isExpired: function (item, instance) {

      // Treat entries without a deadline as live.
      if (Lib.Utils.isNullOrUndefined(item[CONFIG.EXPIRY_FIELD])) {
        return false;
      }

      // Use the time associated with this request.
      const now_seconds = instance.time;

      // Treat an entry at or past its deadline as expired.
      return item[CONFIG.EXPIRY_FIELD] <= now_seconds;
    },


    /******************************************************************
    Log a driver failure at debug level. The driver's own error type
    and message never leak through to the caller; only the adapter's
    own SERVICE_UNAVAILABLE envelope is returned.

    @param {String} method        - Public method name
    @param {Object} driver_error  - Error object from Lib.DynamoDB

    @return {void}
    ******************************************************************/
    logDriverFailure: function (method, driver_error) {

      // Keep backend diagnostics out of the public error envelope.
      Lib.Debug.debug('[helper-cache-store-dynamodb] ' + method + ' failed', {
        type: ERRORS.SERVICE_UNAVAILABLE.type,
        driver_type: driver_error && driver_error.type,
        driver_message: driver_error && driver_error.message
      });
    }

  };///////////////////////////// Private Functions END ////////////////////////



  // Return the store bound to the configured table and key fields.
  return Store;

};///////////////////////////// createInterface END ////////////////////////////
