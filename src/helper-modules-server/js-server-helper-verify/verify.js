// Info: One-time verification code lifecycle: generate, store, validate, consume.
// Three create interfaces (pin, code, token) share one core flow; one verify
// interface consumes any of them. Three independent defenses against abuse:
// cooldown on creation, expiry (TTL), and per-record fail counter. On a
// successful verify, the record is deleted in the background so the same
// value cannot be reused.
//
// Storage backends are provided by standalone adapter packages. The caller
// passes the chosen ready-to-use store object directly as CONFIG.Store - no string
// dispatch inside this module. Configure and import only the adapter you need:
//   import verifyStoreSqlite from 'helper-verify-store-sqlite';
//   const Store = verifyStoreSqlite(config);
//   import verifyStorePostgres from 'helper-verify-store-postgres';
//   const Store = verifyStorePostgres(config);
//   import verifyStoreMysql from 'helper-verify-store-mysql';
//   const Store = verifyStoreMysql(config);
//   import verifyStoreMongodb from 'helper-verify-store-mongodb';
//   const Store = verifyStoreMongodb(config);
//   import verifyStoreDynamodb from 'helper-verify-store-dynamodb';
//   const Store = verifyStoreDynamodb(config);
//
// Compatibility: Node.js 24+

import CONFIG_DEFAULTS from './verify.config.js';
import ERRORS from './verify.errors.js';
import createValidators from './verify.validators.js';



/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent instance with its own
Lib, CONFIG, and store. Validates CONFIG at construction so
misconfiguration fails fast at startup, not on first request.

@param {Object} shared_libs - Lib container with Utils, Debug, Crypto, Instance
@param {Object} config - Overrides merged over module config defaults

@return {Object} - Public interface for this module
*********************************************************************/
export default function loader (shared_libs, config) {

  // Dependencies for this instance
  const Lib = {
    Utils: shared_libs.Utils,
    Debug: shared_libs.Debug,
    Crypto: shared_libs.Crypto,
    Instance: shared_libs.Instance
  };

  // Merge overrides over defaults
  const CONFIG = Object.assign(
    {},
    CONFIG_DEFAULTS,
    config || {}
  );

  // Load internal error catalog
  // ERRORS is imported at top level

  // Load the validators singleton - Lib and ERRORS injected
  const Validators = createValidators(Lib, ERRORS);

  // Validate CONFIG - throws on misconfiguration
  Validators.validateConfig(CONFIG);

  // Use the ready-to-use store object passed in by the caller.
  // The adapter is a fully independent module that owns its own Lib/Config/ERRORS.
  const store = CONFIG.Store;

  // Validate store contract immediately so missing methods fail at startup
  Validators.validateStoreContract(store);

  // Build the public interface, closing over Lib, CONFIG, ERRORS, Validators, and store
  return createInterface(Lib, CONFIG, ERRORS, Validators, store);

};///////////////////////////// Module-Loader END ///////////////////////////////



/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Builds the public interface for one instance. Public and private
functions close over the provided Lib, CONFIG, ERRORS, Validators,
and store.

@param {Object} Lib        - Dependency container (Utils, Debug, Crypto, Instance)
@param {Object} CONFIG     - Merged configuration for this instance
@param {Object} ERRORS     - Frozen error catalog for this module
@param {Object} Validators - Validator singleton (validateConfig, validateCreateOptions, validateVerifyOptions)
@param {Object} store      - Resolved storage backend interface

@return {Object} - Public interface for this module
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators, store) {

  ////////////////////////////// Public Functions START ////////////////////////
  const Verify = {


    // ~~~~~~~~~~~~~~~~~~~~ Code Generation ~~~~~~~~~~~~~~~~~~~~
    // Create a one-time code and persist it for later verification.

    /********************************************************************
    Generate, store, and return a numeric PIN (charset: 0-9).
    Common use case: short numeric OTP delivered via SMS.

    @param {Object} instance - Request instance for time and lifecycle
    @param {Object} options - Per-call parameters
    @param {String} options.namespace - Logical owner namespace
    @param {String} options.key - Specific verification purpose
    @param {Integer} options.length - Number of characters in the PIN
    @param {Integer} options.ttl_seconds - Lifetime before expiry
    @param {Integer} options.cooldown_seconds - Min gap before next pin for same namespace+key

    @return {Promise<Object>} - { success, code, expires_at, error }
    *********************************************************************/
    createPin: async function (instance, options) {

      // Delegate to shared generate-and-store flow with numeric charset
      return _Verify.generateAndStore(instance, options, CONFIG.PIN_CHARSET);

    },


    /********************************************************************
    Generate, store, and return an alphanumeric code (Crockford Base32).
    Common use case: 6-8 character login or 2FA code printed or read aloud.
    Uppercase, no look-alikes (I, L, O, U excluded).

    @param {Object} instance - Request instance for time and lifecycle
    @param {Object} options - Per-call parameters (see createPin)

    @return {Promise<Object>} - { success, code, expires_at, error }
    *********************************************************************/
    createCode: async function (instance, options) {

      // Delegate to shared generate-and-store flow with alphanumeric charset
      return _Verify.generateAndStore(instance, options, CONFIG.CODE_CHARSET);

    },


    /********************************************************************
    Generate, store, and return a URL-safe token (charset: a-zA-Z0-9).
    Common use case: magic link tail dropped into a query string.
    Highest entropy per character.

    @param {Object} instance - Request instance for time and lifecycle
    @param {Object} options - Per-call parameters (see createPin)

    @return {Promise<Object>} - { success, code, expires_at, error }
    *********************************************************************/
    createToken: async function (instance, options) {

      // Delegate to shared generate-and-store flow with URL-safe token charset
      return _Verify.generateAndStore(instance, options, CONFIG.TOKEN_CHARSET);

    },


    // ~~~~~~~~~~~~~~~~~~~~ Code Verification ~~~~~~~~~~~~~~~~~~~~
    // Consume a previously created code; one-time use.

    /********************************************************************
    Validate a submitted value against the stored record for namespace+key.
    On match, the record is deleted in the background (one-time use).
    On mismatch, the fail count is atomically incremented.

    @param {Object} instance - Request instance for time and lifecycle
    @param {Object} options - Per-call parameters
    @param {String} options.namespace - Logical owner namespace
    @param {String} options.key - Specific verification purpose
    @param {String} options.value - Value submitted by the caller
    @param {Integer} options.max_fail_count - Reject after this many failed attempts

    @return {Promise<Object>} - { success, error }. On failure, error.type
    is one of: VERIFY_NOT_FOUND, VERIFY_EXPIRED, VERIFY_MAX_FAILS, VERIFY_WRONG_VALUE, VERIFY_SERVICE_UNAVAILABLE.
    *********************************************************************/
    verify: async function (instance, options) {

      // Delegate to shared consume flow
      return _Verify.consume(instance, options);

    },


    // ~~~~~~~~~~~~~~~~~~~~ Store Lifecycle ~~~~~~~~~~~~~~~~~~~~
    // Scheduled cleanup and idempotent schema initialization.

    /********************************************************************
    Delete expired records from the storage backend. Optional - only works
    when the adapter provides a `cleanupExpiredRecords` method. SQL-based
    backends (Postgres, MySQL, SQLite) need this because they have no
    native TTL. NoSQL backends (DynamoDB, MongoDB) handle expiry natively
    but still expose this method for explicit lifecycle control.

    Intended to be called from a scheduled job (cron, setInterval,
    CloudWatch Events -> Lambda), not on every request.

    @param {Object} instance - Request instance for time reference

    @return {Promise<Object>} - { success, deleted_count, error }
    *********************************************************************/
    cleanupExpiredRecords: async function (instance) {

      // Delegate to shared cleanup flow
      return _Verify.cleanupExpired(instance);

    },


    /********************************************************************
    Idempotent backend setup. SQL: CREATE TABLE IF NOT EXISTS + index
    on expires_at. MongoDB: createIndex with `expireAfterSeconds: 0`
    for native TTL. DynamoDB: CreateTable with composite key (TTL on
    `expires_at` is opt-in at the table level - enable via AWS console
    or IaC, not by this module). Stores that need no setup are no-ops.

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    setupNewStore: async function (instance) {

      // Skip if the store needs no setup (no setupNewStore method)
      if (!Lib.Utils.isFunction(store.setupNewStore)) {
        return {
          success: true,
          error: null
        };
      }

      // Run store initialization and return the result
      return await store.setupNewStore(instance);

    }

  };////////////////////////////// Public Functions END ////////////////////////



  ///////////////////////////// Private Functions START ////////////////////////
  const _Verify = {

    /********************************************************************
    Shared create-side flow: validate options, enforce cooldown, generate
    a fresh code from the supplied charset, write the record. Used by
    createPin, createCode, and createToken.

    @param {Object} instance - Request instance for time and lifecycle
    @param {Object} options - Caller-provided options
    @param {String} charset - Charset to draw the code from

    @return {Promise<Object>} - { success, code, expires_at, error }
    *********************************************************************/
    generateAndStore: async function (instance, options, charset) {

      // Programmer errors (bad args) throw synchronously - never returned as envelope
      Validators.validateCreateOptions(options);

      // Look up any existing record so we can apply the cooldown rule
      const existing = await store.getRecord(instance, options.namespace, options.key);
      // Return a service error when the cooldown lookup fails.
      if (existing.success === false) {
        Lib.Debug.debug('Verify cooldown lookup failed', { namespace: options.namespace, key: options.key, error: existing.error });
        return {
          success: false,
          code: null,
          expires_at: null,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Block creation if a previous code is still inside its cooldown window.
      // cooldown_seconds: 0 means "no cooldown" - skip the check entirely. We
      // cannot fall through to the inequality below because under concurrent
      // creates with non-monotonic instance.time the existing record may have
      // a created_at greater than the current instance.time; that makes
      // `time - created_at` negative, and `negative < 0` would wrongly trigger
      // COOLDOWN_ACTIVE for a caller that explicitly opted out of cooldown.
      if (
        options.cooldown_seconds > 0 &&
        !Lib.Utils.isNullOrUndefined(existing.record) &&
        (instance['time'] - existing.record.created_at) < options.cooldown_seconds
      ) {
        return {
          success: false,
          code: null,
          expires_at: null,
          error: ERRORS.COOLDOWN_ACTIVE
        };
      }

      // Build a fresh record using the requested charset and length
      const new_code = Lib.Crypto.generateRandomString(charset, options.length);
      const created_at = instance['time'];
      const expires_at = created_at + options.ttl_seconds;
      const record = {
        code: new_code,
        fail_count: 0,
        created_at: created_at,
        expires_at: expires_at
      };

      // Write the record (overwrites any prior record now outside cooldown)
      const write_result = await store.setRecord(instance, options.namespace, options.key, record);
      // Do not deliver a code that could not be stored.
      if (write_result.success === false) {
        Lib.Debug.debug('Verify store write failed', { namespace: options.namespace, key: options.key, error: write_result.error });
        return {
          success: false,
          code: null,
          expires_at: null,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // Return the freshly generated code to the caller
      return {
        success: true,
        code: new_code,
        expires_at: expires_at,
        error: null
      };

    },


    /********************************************************************
    Verify-side flow: load the record, run lifecycle checks, compare the
    submitted value, and either delete (on success) or increment the
    fail counter (on mismatch). On success, deletion runs in the
    background via Lib.Instance.backgroundRoutine so the caller is not
    blocked waiting for cleanup.

    @param {Object} instance - Request instance for time and lifecycle
    @param {Object} options - Caller-provided options

    @return {Promise<Object>} - { success, error } - same shape as createPin
    *********************************************************************/
    consume: async function (instance, options) {

      // Programmer errors (bad args) throw synchronously - never returned as envelope
      Validators.validateVerifyOptions(options);

      // Pull the stored record for this namespace+key
      const lookup = await store.getRecord(instance, options.namespace, options.key);
      // Return a service error when the record lookup fails.
      if (lookup.success === false) {
        Lib.Debug.debug('Verify consume lookup failed', { namespace: options.namespace, key: options.key, error: lookup.error });
        return {
          success: false,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

      // No record means the caller never created a code for this namespace+key
      if (Lib.Utils.isNullOrUndefined(lookup.record)) {
        return {
          success: false,
          error: ERRORS.NOT_FOUND
        };
      }

      // Refuse to validate a record past its expiry window
      if (instance['time'] > lookup.record.expires_at) {
        return {
          success: false,
          error: ERRORS.EXPIRED
        };
      }

      // Refuse to validate after the per-record fail counter is exhausted
      if (lookup.record.fail_count >= options.max_fail_count) {
        return {
          success: false,
          error: ERRORS.MAX_FAILS
        };
      }

      // Wrong value: bump the fail counter (best-effort) and reject
      if (lookup.record.code !== options.value) {
        // Count this failed attempt in the backing store.
        const inc_result = await store.incrementFailCount(instance, options.namespace, options.key);
        // Preserve the wrong-value result if the counter update fails.
        if (inc_result.success === false) {
          Lib.Debug.debug('Verify increment fail count failed (ignored)', { namespace: options.namespace, key: options.key, error: inc_result.error });
        }
        // Report the mismatched code without accepting it.
        return {
          success: false,
          error: ERRORS.WRONG_VALUE
        };
      }

      // Match: schedule a background delete so the same code cannot be reused
      _Verify.scheduleBackgroundDelete(instance, options.namespace, options.key);

      // Confirm that the code matched the stored record.
      return {
        success: true,
        error: null
      };

    },


    /********************************************************************
    Delete all records where expires_at < instance.time. Delegates to
    the store's cleanupExpiredRecords method. Every shipped store
    implements this; a missing implementation is a programmer error and
    throws rather than returning an envelope.

    @param {Object} instance - Request instance for time reference

    @return {Promise<Object>} - { success, deleted_count, error }
    *********************************************************************/
    cleanupExpired: async function (instance) {

      // Every shipped store implements cleanupExpiredRecords. A missing
      // implementation means a broken store was passed in - surface it
      // as a programmer error (throw) so it fails in dev/CI, not silently
      // at runtime.
      if (!Lib.Utils.isFunction(store.cleanupExpiredRecords)) {
        throw new Error(
          '[helper-verify] store does not implement cleanupExpiredRecords'
        );
      }

      // Delegate cleanup or translate an unexpected store exception.
      try {
        return await store.cleanupExpiredRecords(instance);
      } catch (err) {
        // Log the store failure before returning a stable error.
        Lib.Debug.debug('Verify cleanupExpiredRecords threw', {
          type: ERRORS.SERVICE_UNAVAILABLE.type,
          driver_message: err && err.message,
          driver_code: err && err.code,
          driver_stack: err && err.stack
        });
        // Return no deletions with the service error.
        return {
          success: false,
          deleted_count: 0,
          error: ERRORS.SERVICE_UNAVAILABLE
        };
      }

    },


    /********************************************************************
    Schedule a fire-and-forget delete of the consumed record. Runs in
    parallel with the request response so the caller is not blocked
    waiting on the cleanup write. Lib and store are closed over from
    createInterface.

    @param {Object} instance - Request instance
    @param {String} namespace    - Logical owner namespace
    @param {String} key      - Specific verification purpose

    @return {void}
    *********************************************************************/
    scheduleBackgroundDelete: function (instance, namespace, key) {

      // Tell the instance lifecycle that a parallel routine is starting
      const completeBackgroundRoutine = Lib.Instance.addBackgroundRoutine(instance);

      // Run the delete in the background; signal completion in finally
      store.deleteRecord(instance, namespace, key)
        .then(function (delete_result) {

          // Ignore but log a failed best-effort delete.
          if (delete_result.success === false) {
            Lib.Debug.debug('Verify background delete failed (ignored)', { namespace: namespace, key: key, error: delete_result.error });
          }

        })
        .catch(function (error) {

          // Log unexpected background failures without rejecting the request.
          Lib.Debug.debug('Verify background delete threw (ignored)', { namespace: namespace, key: key, error: error.message });

        })
        .finally(function () {

          // Release the lifecycle hold after deletion settles.
          completeBackgroundRoutine();

        });

    }

  };///////////////////////////// Private Functions END ////////////////////////

  // Return public interface
  return Verify;

};///////////////////////////// createInterface END ////////////////////////////
