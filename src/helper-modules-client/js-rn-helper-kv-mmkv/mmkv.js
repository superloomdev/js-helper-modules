// Info: Key-value store over react-native-mmkv (JSI, mmap-backed).
//
// Class C Driver Wrapper: wraps the MMKV engine and presents a unified
// KV interface identical to helper-kv-localstorage for platform
// interchangeability. Values are JSON round-tripped. Keys are namespaced.
//
// Provides: getRecord, writeRecord, deleteRecord, getRecordExists, getAllKeys,
//           batchGetRecords, batchWriteRecords, batchDeleteRecords, clear
//           (async) and their Sync counterparts.
//
// The MMKV class is injected via shared_libs.MMKV (required) because
// react-native-mmkv cannot load outside the RN runtime. The loader
// constructs the engine instance: new Lib.MMKV({ id, encryptionKey }).
//
// Compatibility: React Native (iOS, Android, macOS, Windows). Requires
// the RN runtime + JSI. Not compatible with Expo Go. Node.js for testing
// with an injected stub class.
//
// Factory pattern: each loader call returns an independent instance with
// its own namespace and MMKV instance.
//
import CONFIG_DEFAULTS from './mmkv.config.js';
import ERRORS from './mmkv.errors.js';
import createValidators from './mmkv.validators.js';

/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent instance with its own
namespace and MMKV instance.

@param {Object} shared_libs - Lib container; requires Utils, Debug, and
                              MMKV (the MMKV class from react-native-mmkv)
@param {Object} config      - Overrides merged over defaults

@return {Object} - Public interface for this module
*********************************************************************/
export default function loader (shared_libs, config) {

  // Dependencies for this instance
  const Lib = {
    Utils: shared_libs.Utils,
    Debug: shared_libs.Debug,
    MMKV: shared_libs.MMKV
  };

  // Merge overrides over defaults
  const CONFIG = Object.assign(
    {},
    CONFIG_DEFAULTS,
    config || {}
  );

  // Error catalog (frozen, owned by the main module)

  // Validators singleton - Lib, ERRORS injected here
  const Validators = createValidators(Lib, ERRORS);

  // Validate config immediately so misconfiguration fails at startup
  Validators.validateConfig(CONFIG);

  // Validate MMKV injection - required, must be a constructor
  if (Lib.Utils.isNullOrUndefined(Lib.MMKV)) {
    throw new TypeError('helper-kv-mmkv: shared_libs.MMKV is required (the MMKV class from react-native-mmkv)');
  }

  // Construct the MMKV instance with id and optional encryptionKey
  const mmkvOptions = { id: CONFIG.INSTANCE_ID };

  // Add the encryption key when configured
  if (!Lib.Utils.isNullOrUndefined(CONFIG.ENCRYPTION_KEY)) {
    mmkvOptions.encryptionKey = CONFIG.ENCRYPTION_KEY;
  }


  // Construct the engine
  const engine = new Lib.MMKV(mmkvOptions);

  // Mutable per-instance state (constructed engine lives here)
  const state = {
    engine: engine
  };

  // Return the built interface
  return createInterface(Lib, CONFIG, ERRORS, Validators, state);

};/////////////////////////// Module-Loader END /////////////////////////////////


/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Builds the public interface for one instance. Public and private
functions close over the provided Lib, CONFIG, ERRORS, Validators,
and state.

@param {Object} Lib       - Dependency container (Utils, Debug)
@param {Object} CONFIG    - Merged configuration for this instance
@param {Object} ERRORS    - Frozen error catalog
@param {Object} Validators - Validators singleton (Lib + ERRORS injected)
@param {Object} state     - Mutable state holder (constructed MMKV instance)

@return {Object} - Public interface for this module
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators, state) {

  ///////////////////////////Public Functions START//////////////////////////////
  const KvMmkv = {

    // ~~~~~~~~~~~~~~~~~~~~ Sync Surface ~~~~~~~~~~~~~~~~~~~~
    // Synchronous primitives. The async forms wrap these in resolved promises.

    /********************************************************************
    Get a single record by key. Returns found: false when the key is
    absent, found: true when present (including stored null).

    @param {String} key - Non-empty string without the namespace separator

    @return {Object} - { success, value, found, error }
    *********************************************************************/
    getRecordSync: function (key) {

      // Validate key
      const keyError = _KvMmkv.validateKey(key);

      // Reject on a bad key
      if (keyError) {

        // Return validation error
        return {
          success: false,
          value: null,
          found: false,
          error: keyError
        };

      }

      // Ensure the storage engine is available
      if (Lib.Utils.isNullOrUndefined(state.engine)) {

        // Return unavailable error
        return {
          success: false,
          value: null,
          found: false,
          error: ERRORS.STORAGE_UNAVAILABLE
        };

      }

      // Read and deserialize
      try {

        // Check key existence via contains (MMKV returns boolean)
        const namespacedKey = _KvMmkv.buildKey(key);

        // Early return: key not found
        if (!state.engine.contains(namespacedKey)) {

          return {
            success: true,
            value: null,
            found: false,
            error: null
          };

        }

        // Read the raw string value from the MMKV engine
        const raw = state.engine.getString(namespacedKey);

        // Deserialize the stored JSON value
        try {
          const parsed = JSON.parse(raw);

          // Return successful response with the deserialized value
          return {
            success: true,
            value: parsed,
            found: true,
            error: null
          };

        } catch (parseError) {

          // Log the malformed record before returning a deserialize error
          Lib.Debug.debug('helper-kv-mmkv getRecordSync failed', {
            type: ERRORS.DESERIALIZE_FAILED.type,
            message: parseError.message,
            stack: parseError.stack
          });

          // Return deserialize error
          return {
            success: false,
            value: null,
            found: false,
            error: ERRORS.DESERIALIZE_FAILED
          };

        }

      } catch (engineError) {

        // Report an engine read failure instead of treating the key as missing
        Lib.Debug.debug('helper-kv-mmkv getRecordSync failed', {
          type: ERRORS.STORAGE_READ_FAILED.type,
          message: engineError.message,
          stack: engineError.stack
        });

        // Return storage read error
        return {
          success: false,
          value: null,
          found: false,
          error: ERRORS.STORAGE_READ_FAILED
        };

      }

    },


    /********************************************************************
    Write a record by key. Always upsert. JSON-serializes the value.

    @param {String} key   - Non-empty string without the namespace separator
    @param {*}      value - Any JSON-serializable value (undefined rejected)

    @return {Object} - { success, error }
    *********************************************************************/
    writeRecordSync: function (key, value) {

      // Validate key
      const keyError = _KvMmkv.validateKey(key);

      // Reject on a bad key
      if (keyError) {

        // Return validation error
        return {
          success: false,
          error: keyError
        };

      }

      // Validate value (undefined rejected, null allowed)
      if (value === undefined) {

        // Return invalid value error
        return {
          success: false,
          error: ERRORS.INVALID_VALUE
        };

      }

      // Ensure the storage engine is available
      if (Lib.Utils.isNullOrUndefined(state.engine)) {

        // Return unavailable error
        return {
          success: false,
          error: ERRORS.STORAGE_UNAVAILABLE
        };

      }

      // Write through the engine
      try {

        // Serialize and write the value to the MMKV engine
        state.engine.set(_KvMmkv.buildKey(key), JSON.stringify(value));

        // Return successful response
        return {
          success: true,
          error: null
        };

      } catch (engineError) {

        // Log the write failure
        Lib.Debug.debug('helper-kv-mmkv writeRecordSync failed', {
          type: ERRORS.STORAGE_WRITE_FAILED.type,
          message: engineError.message,
          stack: engineError.stack
        });

        // Return storage write error
        return {
          success: false,
          error: ERRORS.STORAGE_WRITE_FAILED
        };

      }

    },


    /********************************************************************
    Delete a record by key. Idempotent: deleting an absent key is
    still success: true.

    @param {String} key - Non-empty string without the namespace separator

    @return {Object} - { success, error }
    *********************************************************************/
    deleteRecordSync: function (key) {

      // Validate key
      const keyError = _KvMmkv.validateKey(key);

      // Reject on a bad key
      if (keyError) {

        // Return validation error
        return {
          success: false,
          error: keyError
        };

      }

      // Ensure the storage engine is available
      if (Lib.Utils.isNullOrUndefined(state.engine)) {

        // Return unavailable error
        return {
          success: false,
          error: ERRORS.STORAGE_UNAVAILABLE
        };

      }

      // Delete through the engine
      try {

        // Remove the key from the MMKV engine
        state.engine.delete(_KvMmkv.buildKey(key));

        // Return successful response
        return {
          success: true,
          error: null
        };

      } catch (engineError) {

        // Log the delete failure
        Lib.Debug.debug('helper-kv-mmkv deleteRecordSync failed', {
          type: ERRORS.STORAGE_DELETE_FAILED.type,
          message: engineError.message,
          stack: engineError.stack
        });

        // Return storage delete error
        return {
          success: false,
          error: ERRORS.STORAGE_DELETE_FAILED
        };

      }

    },


    /********************************************************************
    Check whether a key exists in the store.

    @param {String} key - Non-empty string without the namespace separator

    @return {Object} - { success, exists, error }
    *********************************************************************/
    getRecordExistsSync: function (key) {

      // Validate key
      const keyError = _KvMmkv.validateKey(key);

      // Reject on a bad key
      if (keyError) {

        // Return validation error
        return {
          success: false,
          exists: false,
          error: keyError
        };

      }

      // Ensure the storage engine is available
      if (Lib.Utils.isNullOrUndefined(state.engine)) {

        // Return unavailable error
        return {
          success: false,
          exists: false,
          error: ERRORS.STORAGE_UNAVAILABLE
        };

      }

      // Probe the key
      try {

        // Check key existence via contains (MMKV returns boolean)
        const exists = state.engine.contains(_KvMmkv.buildKey(key));

        // Return successful response with existence flag
        return {
          success: true,
          exists: exists,
          error: null
        };

      } catch (engineError) {

        // Report an engine failure instead of reporting the key as absent
        Lib.Debug.debug('helper-kv-mmkv getRecordExistsSync failed', {
          type: ERRORS.STORAGE_READ_FAILED.type,
          message: engineError.message,
          stack: engineError.stack
        });

        // Return storage read error
        return {
          success: false,
          exists: false,
          error: ERRORS.STORAGE_READ_FAILED
        };

      }

    },


    /********************************************************************
    List all keys within the namespace, with the namespace prefix
    stripped. Only keys belonging to this namespace are returned.

    @return {Object} - { success, keys, count, error }
    *********************************************************************/
    getAllKeysSync: function () {

      // Ensure the storage engine is available
      if (Lib.Utils.isNullOrUndefined(state.engine)) {

        // Return unavailable error
        return {
          success: false,
          keys: null,
          count: 0,
          error: ERRORS.STORAGE_UNAVAILABLE
        };

      }

      // Collect the namespaced keys
      try {

        // Get all keys from the MMKV engine
        const allKeys = state.engine.getAllKeys();
        const keys = [];

        // Filter namespaced keys and strip the prefix
        for (let i = 0; i < allKeys.length; i++) {

          // Check if this key belongs to our namespace and collect it
          if (_KvMmkv.isNamespacedKey(allKeys[i])) {
            keys.push(_KvMmkv.stripPrefix(allKeys[i]));
          }
        }

        // Return successful response with the key list
        return {
          success: true,
          keys: keys,
          count: keys.length,
          error: null
        };

      } catch (engineError) {

        // Log the read failure
        Lib.Debug.debug('helper-kv-mmkv getAllKeysSync failed', {
          type: ERRORS.STORAGE_READ_FAILED.type,
          message: engineError.message,
          stack: engineError.stack
        });

        // Return storage read error
        return {
          success: false,
          keys: null,
          count: 0,
          error: ERRORS.STORAGE_READ_FAILED
        };

      }

    },


    /********************************************************************
    Get multiple records by key. Returns a { key: value } map. Absent
    keys are omitted from the map.

    @param {Array<String>} keys - Array of valid key strings

    @return {Object} - { success, values, error }
    *********************************************************************/
    batchGetRecordsSync: function (keys) {

      // Validate keys argument
      const keysError = _KvMmkv.validateKeysArray(keys);

      // Reject on a bad keys list
      if (keysError) {

        // Return validation error
        return {
          success: false,
          values: null,
          error: keysError
        };

      }


      // Start an empty values map
      const values = {};

      // Fetch each key and build the values map
      for (let i = 0; i < keys.length; i++) {

        // Read the record for this key
        const result = KvMmkv.getRecordSync(keys[i]);

        // Propagate error on failure
        if (!result.success) {

          return {
            success: false,
            values: null,
            error: result.error
          };

        }

        // Add found values to the map (absent keys omitted)
        if (result.found) {
          values[keys[i]] = result.value;
        }

      }

      // Return successful response with the values map
      return {
        success: true,
        values: values,
        error: null
      };

    },


    /********************************************************************
    Write multiple records. Takes a { key: value } object. Sequential
    writes; first failure stops and reports.

    @param {Object} pairs - Plain object of key-value pairs

    @return {Object} - { success, error }
    *********************************************************************/
    batchWriteRecordsSync: function (pairs) {

      // Validate pairs argument
      const pairsError = _KvMmkv.validatePairsObject(pairs);

      // Reject on bad pairs
      if (pairsError) {

        // Return validation error
        return {
          success: false,
          error: pairsError
        };

      }


      // List the pair keys
      const keys = Object.keys(pairs);

      // Write each pair sequentially
      for (let i = 0; i < keys.length; i++) {

        // Write this key-value pair
        const result = KvMmkv.writeRecordSync(keys[i], pairs[keys[i]]);

        // Propagate error on failure (first failure stops)
        if (!result.success) {

          return result;

        }

      }

      // Return successful response
      return {
        success: true,
        error: null
      };

    },


    /********************************************************************
    Delete multiple records by key. Idempotent per key.

    @param {Array<String>} keys - Array of valid key strings

    @return {Object} - { success, error }
    *********************************************************************/
    batchDeleteRecordsSync: function (keys) {

      // Validate keys argument
      const keysError = _KvMmkv.validateKeysArray(keys);

      // Reject on a bad keys list
      if (keysError) {

        // Return validation error
        return {
          success: false,
          error: keysError
        };

      }

      // Delete each key sequentially
      for (let i = 0; i < keys.length; i++) {

        // Delete this key
        const result = KvMmkv.deleteRecordSync(keys[i]);

        // Propagate error on failure (first failure stops)
        if (!result.success) {

          return result;

        }

      }

      // Return successful response
      return {
        success: true,
        error: null
      };

    },


    /********************************************************************
    Clear all keys within the namespace. When the namespace is empty,
    uses the engine clearAll directly. Otherwise iterates and removes
    only namespaced keys, preserving other tenants' data.

    @return {Object} - { success, cleared_count, error }
    *********************************************************************/
    clearSync: function () {

      // Ensure the storage engine is available
      if (Lib.Utils.isNullOrUndefined(state.engine)) {

        // Return unavailable error
        return {
          success: false,
          cleared_count: 0,
          error: ERRORS.STORAGE_UNAVAILABLE
        };

      }

      // Clear the namespace
      try {

        // With empty namespace, use the engine clearAll directly
        if (CONFIG.NAMESPACE === '') { // eslint-disable-line superloom/utils-primitives -- The optional namespace can be null or undefined.

          // Count the stored keys
          const allKeys = state.engine.getAllKeys();
          const count = allKeys.length;

          // Clear every key
          state.engine.clearAll();

          // Return successful response with the cleared count
          return {
            success: true,
            cleared_count: count,
            error: null
          };

        }

        // Collect namespaced keys to remove
        const allKeys = state.engine.getAllKeys();
        const prefix = _KvMmkv.getNamespacePrefix();
        const keysToRemove = [];

        // Find each namespaced key
        for (let i = 0; i < allKeys.length; i++) {

          // Check if this key belongs to our namespace
          if (allKeys[i].indexOf(prefix) === 0) {
            keysToRemove.push(allKeys[i]);
          }
        }

        // Remove each namespaced key
        for (let i = 0; i < keysToRemove.length; i++) {

          state.engine.delete(keysToRemove[i]);

        }

        // Return successful response with the cleared count
        return {
          success: true,
          cleared_count: keysToRemove.length,
          error: null
        };

      } catch (engineError) {

        // Log the delete failure
        Lib.Debug.debug('helper-kv-mmkv clearSync failed', {
          type: ERRORS.STORAGE_DELETE_FAILED.type,
          message: engineError.message,
          stack: engineError.stack
        });

        // Return storage delete error
        return {
          success: false,
          cleared_count: 0,
          error: ERRORS.STORAGE_DELETE_FAILED
        };

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Async Surface ~~~~~~~~~~~~~~~~~~~~
    // Portable contract. Each wraps its sync sibling in a resolved promise.

    /********************************************************************
    Async version of getRecordSync.

    @param {String} key - Non-empty string without the namespace separator

    @return {Promise<Object>} - { success, value, found, error }
    *********************************************************************/
    getRecord: async function (key) {

      // Return the get result
      return KvMmkv.getRecordSync(key);

    },


    /********************************************************************
    Async version of writeRecordSync.

    @param {String} key   - Non-empty string without the namespace separator
    @param {*}      value - Any JSON-serializable value (undefined rejected)

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    writeRecord: async function (key, value) {

      // Return the write result
      return KvMmkv.writeRecordSync(key, value);

    },


    /********************************************************************
    Async version of deleteRecordSync.

    @param {String} key - Non-empty string without the namespace separator

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    deleteRecord: async function (key) {

      // Return the delete result
      return KvMmkv.deleteRecordSync(key);

    },


    /********************************************************************
    Async version of getRecordExistsSync.

    @param {String} key - Non-empty string without the namespace separator

    @return {Promise<Object>} - { success, exists, error }
    *********************************************************************/
    getRecordExists: async function (key) {

      // Return whether the key exists through the async API
      return KvMmkv.getRecordExistsSync(key);

    },


    /********************************************************************
    Async version of getAllKeysSync.

    @return {Promise<Object>} - { success, keys, count, error }
    *********************************************************************/
    getAllKeys: async function () {

      // Return the keys result
      return KvMmkv.getAllKeysSync();

    },


    /********************************************************************
    Async version of batchGetRecordsSync.

    @param {Array<String>} keys - Array of valid key strings

    @return {Promise<Object>} - { success, values, error }
    *********************************************************************/
    batchGetRecords: async function (keys) {

      // Return the batch get result
      return KvMmkv.batchGetRecordsSync(keys);

    },


    /********************************************************************
    Async version of batchWriteRecordsSync.

    @param {Object} pairs - Plain object of key-value pairs

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    batchWriteRecords: async function (pairs) {

      // Return the batch write result
      return KvMmkv.batchWriteRecordsSync(pairs);

    },


    /********************************************************************
    Async version of batchDeleteRecordsSync.

    @param {Array<String>} keys - Array of valid key strings

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    batchDeleteRecords: async function (keys) {

      // Return the batch delete result
      return KvMmkv.batchDeleteRecordsSync(keys);

    },


    /********************************************************************
    Async version of clearSync.

    @return {Promise<Object>} - { success, cleared_count, error }
    *********************************************************************/
    clear: async function () {

      // Return the clear result
      return KvMmkv.clearSync();

    }

  };///////////////////////////Public Functions END//////////////////////////////


  //////////////////////////Private Functions START//////////////////////////////

  // Define the private helpers
  const _KvMmkv = {

    // ~~~~~~~~~~~~~~~~~~~~ Namespace Helpers ~~~~~~~~~~~~~~~~~~~~
    // Build, strip, and check namespaced keys.

    /********************************************************************
    Return the namespace prefix (NAMESPACE + ':' when non-empty, '' when
    empty).

    @return {String} - Namespace prefix
    *********************************************************************/
    getNamespacePrefix: function () {

      // Empty namespace means an empty prefix
      if (CONFIG.NAMESPACE === '') { // eslint-disable-line superloom/utils-primitives -- The optional namespace can be null or undefined.
        return '';
      }

      // Return namespace with the separator
      return CONFIG.NAMESPACE + ':';

    },


    /********************************************************************
    Build the stored key by prepending the namespace prefix.

    @param {String} key - User-facing key

    @return {String} - Namespaced key for storage
    *********************************************************************/
    buildKey: function (key) {

      // Qualify the user key for storage in this namespace
      return _KvMmkv.getNamespacePrefix() + key;

    },


    /********************************************************************
    Strip the namespace prefix from a stored key.

    @param {String} storedKey - Key from the storage engine

    @return {String} - User-facing key without the prefix
    *********************************************************************/
    stripPrefix: function (storedKey) {

      // Resolve the prefix
      const prefix = _KvMmkv.getNamespacePrefix();

      // Return the key unchanged when unnamespaced
      if (Lib.Utils.isEmptyString(prefix)) {
        return storedKey;
      }

      // Strip the prefix
      return storedKey.substring(prefix.length);

    },


    /********************************************************************
    Check whether a stored key belongs to this namespace.

    @param {String} storedKey - Key from the storage engine

    @return {boolean} - True if the key belongs to this namespace
    *********************************************************************/
    isNamespacedKey: function (storedKey) {

      // Resolve the prefix
      const prefix = _KvMmkv.getNamespacePrefix();

      // Accept any stored key when no namespace filter is configured
      if (Lib.Utils.isEmptyString(prefix)) {
        return true;
      }

      // Report the prefix match
      return storedKey.indexOf(prefix) === 0;

    },


    // ~~~~~~~~~~~~~~~~~~~~ Validation Helpers ~~~~~~~~~~~~~~~~~~~~
    // Return the error object when invalid, null when valid.

    /********************************************************************
    Validate a single key. Returns the error object when invalid,
    null when valid.

    @param {String} key - Key to validate

    @return {Object|null} - Error object or null
    *********************************************************************/
    validateKey: function (key) {

      // Reject a bad key
      if (!Lib.Utils.isString(key) || Lib.Utils.isEmptyString(key) || key.indexOf(':') !== -1) {
        return ERRORS.INVALID_KEY;
      }

      // Accept a nonempty key without the namespace separator
      return null;

    },


    /********************************************************************
    Validate an array of keys. Returns the error object when invalid,
    null when valid.

    @param {Array} keys - Keys to validate

    @return {Object|null} - Error object or null
    *********************************************************************/
    validateKeysArray: function (keys) {

      // Reject a non-array
      if (!Array.isArray(keys)) {
        return ERRORS.INVALID_KEYS;
      }

      // Check each key
      for (let i = 0; i < keys.length; i++) {

        // Reject a bad key
        if (!Lib.Utils.isString(keys[i]) || Lib.Utils.isEmptyString(keys[i]) || keys[i].indexOf(':') !== -1) {
          return ERRORS.INVALID_KEYS;
        }

      }

      // Accept the list after every key passes
      return null;

    },


    /********************************************************************
    Validate a pairs object for batchWriteRecords. Returns the error
    object when invalid, null when valid.

    @param {Object} pairs - Key-value pairs to validate

    @return {Object|null} - Error object or null
    *********************************************************************/
    validatePairsObject: function (pairs) {

      // Reject a non-object or array
      if (!Lib.Utils.isObject(pairs) || Array.isArray(pairs)) {
        return ERRORS.INVALID_KEYS;
      }


      // List the pair keys
      const keys = Object.keys(pairs);

      // Check each pair key
      for (let i = 0; i < keys.length; i++) {

        // Reject a bad pair key
        if (Lib.Utils.isEmptyString(keys[i]) || keys[i].indexOf(':') !== -1) {
          return ERRORS.INVALID_KEYS;
        }

      }

      // Accept the batch after every pair key passes
      return null;

    }

  };//////////////////////////Private Functions END//////////////////////////////


  // Return the public interface
  return KvMmkv;

};/////////////////////////// createInterface END //////////////////////////////
