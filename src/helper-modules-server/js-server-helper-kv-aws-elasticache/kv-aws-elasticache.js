// Info: AWS ElastiCache key-value driver with IAM authentication.
// Server-only: standalone module using ioredis directly with AWS SDK v3
// SigV4 signing for ElastiCache IAM auth tokens.
//
// Compatibility: Node.js 24+. Targets ElastiCache with Valkey 7.2+ or
// Redis OSS 7.0+, cluster mode disabled, TLS enabled, IAM authentication.
//
// Factory pattern: each loader call returns an independent KV interface
// with its own Lib, CONFIG, and per-instance ioredis client.
//
// When IAM_USER_ID is configured, the module generates SigV4-signed auth
// tokens and injects them as the ioredis password. Tokens are cached and
// refreshed before expiry. When ENDPOINT is set (local testing), IAM auth
// is skipped and a plain ioredis connection is used.
//
// Why @smithy/signature-v4 and not @aws-sdk/client-elasticache:
//   @aws-sdk/client-elasticache is the ElastiCache control-plane client
//   (create/delete clusters, manage users). It does NOT connect to the
//   cache for data operations and does NOT generate IAM auth tokens.
//   ElastiCache's data plane is the Redis protocol (RESP), accessed via
//   a standard Redis client (ioredis), not the AWS SDK.
//
//   AWS's own documentation (auth-iam.html) shows the same two-step
//   approach: (1) generate a SigV4 presigned token, (2) pass it as the
//   password to a Redis client. Their Java example uses the SDK's
//   internal SigV4 signer + Lettuce (a Redis client). Our module uses
//   the same pattern: @smithy/signature-v4 + ioredis.
//
//   @smithy/signature-v4 is published by AWS as part of the AWS SDK v3
//   monorepo (github.com/aws/aws-sdk-js-v3). It is the same signing
//   engine that @aws-sdk/client-elasticache uses internally to sign
//   its own control-plane requests. We use it directly for query-string
//   presigning because AWS never shipped a higher-level ElastiCache
//   token generator (unlike RDS, which has @aws-sdk/rds-signer).
//
//   @aws-crypto/sha256-js is also published by AWS as part of the
//   AWS SDK v3 monorepo. SigV4 signing requires a SHA-256 hash
//   implementation; this is the same one the SDK uses internally.
//
// Lazy-loaded drivers (stateless, shared across instances):
//   - 'ioredis' -> Redis class, used to build the database client
//   - '@smithy/signature-v4' -> SignatureV4 class, AWS SDK v3 SigV4 signer
//   - '@aws-crypto/sha256-js' -> Sha256 hash, AWS SDK v3 crypto primitive
import { createRequire } from 'node:module';
import CONFIG_DEFAULTS from './kv-aws-elasticache.config.js';
import ERRORS_CATALOG from './kv-aws-elasticache.errors.js';
import createValidators from './kv-aws-elasticache.validators.js';
const require = createRequire(import.meta.url);

// Shared stateless drivers (module-level - require() is cached anyway).
let Redis = null;
let SignatureV4 = null;
let Sha256 = null;



/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent instance with its own
Lib, CONFIG, and ioredis client.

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

  // Error catalog (frozen, owned by the main module)
  const ERRORS = ERRORS_CATALOG;

  // Validators singleton
  const Validators = createValidators(Lib, ERRORS);

  // Validate config immediately so misconfiguration fails at startup
  Validators.validateConfig(CONFIG);

  // Mutable per-instance state (ioredis client + IAM token cache)
  const state = {
    client: null,
    iamToken: null,
    iamTokenExpiresAt: 0
  };

  // Return a key-value interface with its own lazy connection state.
  return createInterface(Lib, CONFIG, ERRORS, Validators, state);

};///////////////////////////// Module-Loader END ///////////////////////////////



/////////////////////////// createInterface START //////////////////////////////

/*********************************************************************
Builds the public interface for one instance. Public and private
functions close over the provided Lib, CONFIG, ERRORS, Validators,
and state.

@param {Object} Lib - Dependency container (Utils, Debug, Instance)
@param {Object} CONFIG - Merged configuration for this instance
@param {Object} ERRORS - Frozen error catalog for this module
@param {Object} Validators - Validators singleton (Lib + ERRORS injected)
@param {Object} state - Mutable state holder (ioredis client + token cache)

@return {Object} - Public interface for this module
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators, state) {

  ///////////////////////////Public Functions START//////////////////////////////
  const KV = {

    // ~~~~~~~~~~~~~~~~~~~~ Lifecycle ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Close the ElastiCache connection for this instance. Idempotent:
    returns success if already closed or never connected.

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    close: async function (instance) { // eslint-disable-line no-unused-vars

      // Start timing the connection shutdown.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Close any live connection and translate shutdown errors.
      try {

        // Close ioredis client if it exists
        if (!Lib.Utils.isNullOrUndefined(state.client)) {
          await state.client.quit();
          state.client = null;
        }

        // Record the elapsed time for shutdown.
        Lib.Debug.performanceAuditLog('End', 'KV close', start_ms);

        // Return successful response
        return {
          success: true,
          error: null
        };

      } catch (error) {

        // Log the shutdown failure and fall back to a connection error.
        Lib.Debug.debug('KV close failed', {
          type: ERRORS.KV_CONNECTION_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          error: ERRORS.KV_CONNECTION_FAILED
        };

      }

    },


    /********************************************************************
    Ping the ElastiCache server. Triggers lazy connect on first call.

    @param {Object} instance - Request instance

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    ping: async function (instance) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the reachability check.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Check whether the server responds and translate connection errors.
      try {

        // Execute PING command
        await state.client.ping();

        // Record the round-trip time for the reachability check.
        Lib.Debug.performanceAuditLog('End', 'KV ping', start_ms);

        // Return successful response
        return {
          success: true,
          error: null
        };

      } catch (error) {

        // Log the failed reachability check and return a connection error.
        Lib.Debug.debug('KV ping failed', {
          type: ERRORS.KV_CONNECTION_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          error: ERRORS.KV_CONNECTION_FAILED
        };

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Single Key ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Set a key to a value, with an optional TTL in seconds.

    @param {Object} instance - Request instance
    @param {String} key - Key name (without prefix)
    @param {*} value - Value to store (JSON-serialized when SERIALIZE_JSON is true)
    @param {Number} [ttl_seconds] - Optional TTL in seconds

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    set: async function (instance, key, value, ttl_seconds) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the single-key write.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Prepare and write the value, translating any driver failure.
      try {

        // Serialize value if JSON mode is enabled
        let stored = value;

        // Encode the value only when JSON storage is enabled.
        if (CONFIG.SERIALIZE_JSON) {
          // Catch invalid JSON input before contacting the server.
          try {
            stored = JSON.stringify(value);
          } catch (serializeError) {
            // Log the encoding failure and skip the write.
            Lib.Debug.debug('KV set serialization failed', {
              type: ERRORS.KV_SERIALIZATION_FAILED.type,
              message: serializeError.message
            });
            // Return the serialization error without storing a value.
            return {
              success: false,
              error: ERRORS.KV_SERIALIZATION_FAILED
            };
          }
        }

        // Build the prefixed key
        const prefixedKey = _KV.prefixKey(key);

        // Execute SET with optional expiry in a single command
        if (ttl_seconds !== undefined && ttl_seconds !== null) {
          await state.client.set(prefixedKey, stored, 'EX', ttl_seconds);
        } else {
          await state.client.set(prefixedKey, stored);
        }

        // Record the time spent setting the key.
        Lib.Debug.performanceAuditLog('End', 'KV set', start_ms);

        // Return successful response
        return {
          success: true,
          error: null
        };

      } catch (error) {

        // Log the driver failure and fall back to a command error.
        Lib.Debug.debug('KV set failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    /********************************************************************
    Set a key to a value only if the key does not already exist. Atomic
    single-command SET NX with optional TTL. Returns applied: true if
    this caller created the key, applied: false if the key already
    existed and nothing was written. applied: false is not an error.

    This is the primitive distributed locks are built on. The lock
    caller calls setIfNotExists with a TTL; exactly one concurrent
    caller receives applied: true and proceeds to fetch. The rest
    receive applied: false and wait. If the lock holder crashes before
    releasing, the TTL expires the key and the next caller acquires it.

    @param {Object} instance - Request instance
    @param {String} key - Key name (without prefix)
    @param {*} value - Value to store (JSON-serialized when SERIALIZE_JSON is true)
    @param {Number} [ttl_seconds] - Optional TTL in seconds

    @return {Promise<Object>} - { success, applied, error }
    *********************************************************************/
    setIfNotExists: async function (instance, key, value, ttl_seconds) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the conditional write.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Attempt the write only if the key is absent.
      try {

        // Serialize value if JSON mode is enabled
        let stored = value;

        // Prepare JSON for storage when that mode is enabled.
        if (CONFIG.SERIALIZE_JSON) {
          // Catch serialization errors before attempting the conditional write.
          try {
            stored = JSON.stringify(value);
          } catch (serializeError) {
            // Log the encoding failure and leave the key untouched.
            Lib.Debug.debug('KV setIfNotExists serialization failed', {
              type: ERRORS.KV_SERIALIZATION_FAILED.type,
              message: serializeError.message
            });
            // Report a serialization error with no applied write.
            return {
              success: false,
              applied: false,
              error: ERRORS.KV_SERIALIZATION_FAILED
            };
          }
        }

        // Build the prefixed key
        const prefixedKey = _KV.prefixKey(key);

        // Execute SET NX with optional expiry in a single atomic command.
        // ioredis returns 'OK' when the key was set, null when NX prevented
        // the write because the key already existed. null is a normal
        // outcome, not a thrown error.
        let reply;

        // Include the expiry only when the caller supplied one.
        if (ttl_seconds !== undefined && ttl_seconds !== null) {
          reply = await state.client.set(prefixedKey, stored, 'EX', ttl_seconds, 'NX');
        } else {
          reply = await state.client.set(prefixedKey, stored, 'NX');
        }

        // Record the elapsed time whether the write applied or not.
        Lib.Debug.performanceAuditLog('End', 'KV setIfNotExists', start_ms);

        // Return successful response - applied is true only when the key was set
        return {
          success: true,
          applied: reply === 'OK',
          error: null
        };

      } catch (error) {

        // Log the failed command and report no applied write.
        Lib.Debug.debug('KV setIfNotExists failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          applied: false,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    /********************************************************************
    Get the value of a key. Returns null for absent keys.

    @param {Object} instance - Request instance
    @param {String} key - Key name (without prefix)

    @return {Promise<Object>} - { success, value, error }
    *********************************************************************/
    get: async function (instance, key) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the single-key read.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Fetch and decode the stored value, translating driver errors.
      try {

        // Build the prefixed key
        const prefixedKey = _KV.prefixKey(key);

        // Execute GET command
        const raw = await state.client.get(prefixedKey);

        // Record the lookup time before interpreting the response.
        Lib.Debug.performanceAuditLog('End', 'KV get', start_ms);

        // Key absent - return null
        if (raw === null) {
          return {
            success: true,
            value: null,
            error: null
          };
        }

        // Deserialize value if JSON mode is enabled
        let value = raw;

        // Decode the stored bytes only in JSON mode.
        if (CONFIG.SERIALIZE_JSON) {
          // Catch malformed data separately from a failed read command.
          try {
            value = JSON.parse(raw);
          } catch (parseError) {
            // Log the decode error and fall back to no value.
            Lib.Debug.debug('KV get deserialization failed', {
              type: ERRORS.KV_SERIALIZATION_FAILED.type,
              message: parseError.message
            });
            // Return the serialization error without exposing invalid data.
            return {
              success: false,
              value: null,
              error: ERRORS.KV_SERIALIZATION_FAILED
            };
          }
        }

        // Return successful response with value
        return {
          success: true,
          value: value,
          error: null
        };

      } catch (error) {

        // Log the read failure and return a command error with no value.
        Lib.Debug.debug('KV get failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          value: null,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    /********************************************************************
    Delete a key. Returns deleted_count (0 if key was absent).

    @param {Object} instance - Request instance
    @param {String} key - Key name (without prefix)

    @return {Promise<Object>} - { success, deleted_count, error }
    *********************************************************************/
    delete: async function (instance, key) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the single-key removal.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Remove the namespaced key and translate driver failures.
      try {

        // Build the prefixed key
        const prefixedKey = _KV.prefixKey(key);

        // Execute DEL command
        const deleted_count = await state.client.del(prefixedKey);

        // Record the time spent removing the key.
        Lib.Debug.performanceAuditLog('End', 'KV delete', start_ms);

        // Return successful response with count
        return {
          success: true,
          deleted_count: deleted_count,
          error: null
        };

      } catch (error) {

        // Log the failed delete and report no reliable count.
        Lib.Debug.debug('KV delete failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          deleted_count: null,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    /********************************************************************
    Check whether a key exists.

    @param {Object} instance - Request instance
    @param {String} key - Key name (without prefix)

    @return {Promise<Object>} - { success, exists, error }
    *********************************************************************/
    getKeyExists: async function (instance, key) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the existence check.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Check the namespaced key without fetching its value.
      try {

        // Build the prefixed key
        const prefixedKey = _KV.prefixKey(key);

        // Execute EXISTS command
        const count = await state.client.exists(prefixedKey);

        // Record the time spent checking key existence.
        Lib.Debug.performanceAuditLog('End', 'KV getKeyExists', start_ms);

        // Return successful response with exists boolean
        return {
          success: true,
          exists: count === 1,
          error: null
        };

      } catch (error) {

        // Log the failed check and return the command error.
        Lib.Debug.debug('KV getKeyExists failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          exists: false,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Multiple Keys ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Set multiple key-value pairs atomically (MSET on a single instance).
    Takes an object { key: value, ... }. Optional TTL applies to all keys.

    @param {Object} instance - Request instance
    @param {Object} entries - Object of { key: value } pairs
    @param {Number} [ttl_seconds] - Optional TTL in seconds for all keys

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    setMany: async function (instance, entries, ttl_seconds) {

      // Empty input is a no-op success without contacting the engine
      const keys = Object.keys(entries || {});

      // Skip the batch write and connection setup when there are no keys.
      if (Lib.Utils.isEmptyArray(keys)) {
        return {
          success: true,
          error: null
        };
      }

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the batch write.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Prepare every value before submitting the batch.
      try {

        // Serialize all values first - if any fails, write nothing
        const pairs = [];

        // Build alternating keys and values in the order the batch expects.
        for (let i = 0; i < keys.length; i++) {
          // Read the entry for this key before any optional encoding.
          const key = keys[i];
          let stored = entries[key];

          // Encode this entry only for JSON storage.
          if (CONFIG.SERIALIZE_JSON) {
            // Catch an unencodable entry before any batch writes.
            try {
              stored = JSON.stringify(entries[key]);
            } catch (serializeError) {
              // Identify the bad entry and fall back to rejecting the batch.
              Lib.Debug.debug('KV setMany serialization failed', {
                type: ERRORS.KV_SERIALIZATION_FAILED.type,
                message: serializeError.message,
                key: key
              });
              // Return the encoding error without writing any keys.
              return {
                success: false,
                error: ERRORS.KV_SERIALIZATION_FAILED
              };
            }
          }
          // Append the namespaced key and prepared value to the batch.
          pairs.push(_KV.prefixKey(key), stored);
        }

        // Execute MSET (atomic on a single instance) or SET with TTL per key
        if (ttl_seconds !== undefined && ttl_seconds !== null) {
          // MSET does not support EX, so use pipeline of SET commands
          const pipeline = state.client.pipeline();

          // Queue one write with the shared expiry for each pair.
          for (let i = 0; i < pairs.length; i += 2) {
            pipeline.set(pairs[i], pairs[i + 1], 'EX', ttl_seconds);
          }

          // Submit the queued writes to the server.
          await pipeline.exec();
        } else {
          await state.client.mset.apply(state.client, pairs);
        }

        // Record the elapsed time for the batch write.
        Lib.Debug.performanceAuditLog('End', 'KV setMany', start_ms);

        // Return successful response
        return {
          success: true,
          error: null
        };

      } catch (error) {

        // Log the batch failure and fall back to a command error.
        Lib.Debug.debug('KV setMany failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    /********************************************************************
    Get values for multiple keys. Returns an array with null in the
    position of each absent key. values.length === keys.length always.

    @param {Object} instance - Request instance
    @param {Array} keys - Array of key names (without prefix)

    @return {Promise<Object>} - { success, values, error }
    *********************************************************************/
    getMany: async function (instance, keys) {

      // Empty input is a no-op success without contacting the engine
      if (!keys || keys.length === 0) { // eslint-disable-line superloom/utils-primitives -- caller-supplied keys are not required to be an array at this check
        return {
          success: true,
          values: [],
          error: null
        };
      }

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the multi-key read.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Fetch the requested values together and preserve their input order.
      try {

        // Build prefixed keys
        const prefixedKeys = keys.map(_KV.prefixKey);

        // Execute MGET command
        const rawValues = await state.client.mget.apply(state.client, prefixedKeys);

        // Record the query time before decoding the values.
        Lib.Debug.performanceAuditLog('End', 'KV getMany', start_ms);

        // Deserialize values if JSON mode is enabled
        // If any one element fails to parse, the whole call fails
        const values = new Array(rawValues.length);

        // Decode the result array only in JSON mode.
        if (CONFIG.SERIALIZE_JSON) {
          // Fill one output slot for every requested key.
          for (let i = 0; i < rawValues.length; i++) {
            // Preserve the missing-key marker instead of parsing it.
            if (rawValues[i] === null) {
              values[i] = null;
            } else {
              // Parse the stored value or fail the batch on malformed data.
              try {
                values[i] = JSON.parse(rawValues[i]);
              } catch (parseError) {
                // Identify the unparseable slot without returning a partial list.
                Lib.Debug.debug('KV getMany deserialization failed', {
                  type: ERRORS.KV_SERIALIZATION_FAILED.type,
                  message: parseError.message,
                  index: i
                });
                // Return the encoding error with no decoded values.
                return {
                  success: false,
                  values: null,
                  error: ERRORS.KV_SERIALIZATION_FAILED
                };
              }
            }
          }
        } else {
          // Copy the raw values when decoding is disabled.
          for (let i = 0; i < rawValues.length; i++) {
            values[i] = rawValues[i];
          }
        }

        // Return successful response with values
        return {
          success: true,
          values: values,
          error: null
        };

      } catch (error) {

        // Log the failed batch read and return no values.
        Lib.Debug.debug('KV getMany failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          values: null,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    /********************************************************************
    Delete multiple keys. Returns exact deleted_count.

    @param {Object} instance - Request instance
    @param {Array} keys - Array of key names (without prefix)

    @return {Promise<Object>} - { success, deleted_count, error }
    *********************************************************************/
    deleteMany: async function (instance, keys) {

      // Empty input is a no-op success without contacting the engine
      if (!keys || keys.length === 0) { // eslint-disable-line superloom/utils-primitives -- caller-supplied keys are not required to be an array at this check
        return {
          success: true,
          deleted_count: 0,
          error: null
        };
      }

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the multi-key removal.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Remove the namespaced keys together and translate driver failures.
      try {

        // Build prefixed keys
        const prefixedKeys = keys.map(_KV.prefixKey);

        // Execute DEL command with all keys
        const deleted_count = await state.client.del.apply(state.client, prefixedKeys);

        // Record the elapsed time for the bulk delete.
        Lib.Debug.performanceAuditLog('End', 'KV deleteMany', start_ms);

        // Return successful response with count
        return {
          success: true,
          deleted_count: deleted_count,
          error: null
        };

      } catch (error) {

        // Log the failed batch delete and report no reliable count.
        Lib.Debug.debug('KV deleteMany failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          deleted_count: null,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Scan ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Scan all keys matching a glob pattern. Collects all results across
    cursor pages and returns them in one call. O(N) over the keyspace.
    Maintenance tool, not a request-path operation.

    @param {Object} instance - Request instance
    @param {String} pattern - Redis glob pattern (e.g. 'user:*')
    @param {Object} [options] - Optional settings

    @return {Promise<Object>} - { success, keys, error }
    *********************************************************************/
    scan: async function (instance, pattern, options) { // eslint-disable-line no-unused-vars

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the full key scan.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Collect all matching keys or return a command error.
      try {

        // Build the prefixed pattern for matching
        const prefixedPattern = _KV.prefixKey(pattern);

        // Page through SCAN until cursor returns 0
        const allKeys = [];
        let cursor = '0';

        // Fetch pages until the server reports that the scan is complete.
        do {

          // Execute SCAN command with COUNT hint
          const [nextCursor, pageKeys] = await state.client.scan(
            cursor,
            'MATCH', prefixedPattern,
            'COUNT', CONFIG.SCAN_PAGE_SIZE
          );

          // Collect keys from this page
          allKeys.push.apply(allKeys, pageKeys);
          cursor = nextCursor;

        } while (cursor !== '0');

        // Record the combined duration of all scan pages.
        Lib.Debug.performanceAuditLog('End', 'KV scan', start_ms);

        // Strip prefix from every returned key
        const keys = allKeys.map(_KV.stripPrefix);

        // Return successful response with keys
        return {
          success: true,
          keys: keys,
          error: null
        };

      } catch (error) {

        // Log the failed scan and return no partial key list.
        Lib.Debug.debug('KV scan failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          keys: null,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Hash ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Set a single field in a hash.

    @param {Object} instance - Request instance
    @param {String} key - Hash key name (without prefix)
    @param {String} field - Field name within the hash (never prefixed)
    @param {*} value - Value to store (JSON-serialized when SERIALIZE_JSON is true)

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    setHashField: async function (instance, key, field, value) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the hash field write.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Prepare the field value and write it to the namespaced hash.
      try {

        // Serialize value if JSON mode is enabled
        let stored = value;

        // Encode the field value only when JSON storage is enabled.
        if (CONFIG.SERIALIZE_JSON) {
          // Catch encoding failures before changing the hash.
          try {
            stored = JSON.stringify(value);
          } catch (serializeError) {
            // Log the encoding failure and leave the hash untouched.
            Lib.Debug.debug('KV setHashField serialization failed', {
              type: ERRORS.KV_SERIALIZATION_FAILED.type,
              message: serializeError.message
            });
            // Return the serialization error without setting the field.
            return {
              success: false,
              error: ERRORS.KV_SERIALIZATION_FAILED
            };
          }
        }

        // Build the prefixed key (field is never prefixed)
        const prefixedKey = _KV.prefixKey(key);

        // Execute HSET command
        await state.client.hset(prefixedKey, field, stored);

        // Record the duration of the field write.
        Lib.Debug.performanceAuditLog('End', 'KV setHashField', start_ms);

        // Return successful response
        return {
          success: true,
          error: null
        };

      } catch (error) {

        // Log the write failure and fall back to a command error.
        Lib.Debug.debug('KV setHashField failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    /********************************************************************
    Get a single field from a hash. Returns null for absent key or field.

    @param {Object} instance - Request instance
    @param {String} key - Hash key name (without prefix)
    @param {String} field - Field name within the hash (never prefixed)

    @return {Promise<Object>} - { success, value, error }
    *********************************************************************/
    getHashField: async function (instance, key, field) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the hash field lookup.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Fetch and decode just the requested field.
      try {

        // Build the prefixed key (field is never prefixed)
        const prefixedKey = _KV.prefixKey(key);

        // Execute HGET command
        const raw = await state.client.hget(prefixedKey, field);

        // Record the field lookup time before decoding its value.
        Lib.Debug.performanceAuditLog('End', 'KV getHashField', start_ms);

        // Key or field absent - return null
        if (raw === null) {
          return {
            success: true,
            value: null,
            error: null
          };
        }

        // Deserialize value if JSON mode is enabled
        let value = raw;

        // Decode the field only when JSON storage is enabled.
        if (CONFIG.SERIALIZE_JSON) {
          // Catch a malformed field separately from a failed lookup.
          try {
            value = JSON.parse(raw);
          } catch (parseError) {
            // Log the decode failure and fall back to no field value.
            Lib.Debug.debug('KV getHashField deserialization failed', {
              type: ERRORS.KV_SERIALIZATION_FAILED.type,
              message: parseError.message
            });
            // Return the serialization error rather than the malformed value.
            return {
              success: false,
              value: null,
              error: ERRORS.KV_SERIALIZATION_FAILED
            };
          }
        }

        // Return successful response with value
        return {
          success: true,
          value: value,
          error: null
        };

      } catch (error) {

        // Log the failed field lookup and return a command error.
        Lib.Debug.debug('KV getHashField failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          value: null,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    /********************************************************************
    Get all fields and values from a hash. Returns empty object for
    absent key.

    @param {Object} instance - Request instance
    @param {String} key - Hash key name (without prefix)

    @return {Promise<Object>} - { success, fields, error }
    *********************************************************************/
    getHashFields: async function (instance, key) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the full hash lookup.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Load every field from the namespaced hash.
      try {

        // Build the prefixed key
        const prefixedKey = _KV.prefixKey(key);

        // Execute HGETALL command
        const rawFields = await state.client.hgetall(prefixedKey);

        // Record the lookup time before decoding any fields.
        Lib.Debug.performanceAuditLog('End', 'KV getHashFields', start_ms);

        // Key absent - return empty object
        if (!rawFields || Lib.Utils.isEmptyObject(rawFields)) {
          return {
            success: true,
            fields: {},
            error: null
          };
        }

        // Deserialize field values if JSON mode is enabled
        // If any one field fails to parse, the whole call fails
        const fields = {};

        // Decode field values only when the hash uses JSON storage.
        if (CONFIG.SERIALIZE_JSON) {
          const fieldNames = Object.keys(rawFields);

          // Populate the output with each decoded field.
          for (let i = 0; i < fieldNames.length; i++) {
            const fieldName = fieldNames[i];

            // Stop instead of returning a partial hash if decoding fails.
            try {
              fields[fieldName] = JSON.parse(rawFields[fieldName]);
            } catch (parseError) {
              // Log which field could not be decoded and discard the partial hash.
              Lib.Debug.debug('KV getHashFields deserialization failed', {
                type: ERRORS.KV_SERIALIZATION_FAILED.type,
                message: parseError.message,
                field: fieldName
              });
              // Return the serialization error without any fields.
              return {
                success: false,
                fields: null,
                error: ERRORS.KV_SERIALIZATION_FAILED
              };
            }
          }
        } else {
          Object.assign(fields, rawFields);
        }

        // Return successful response with fields
        return {
          success: true,
          fields: fields,
          error: null
        };

      } catch (error) {

        // Log the hash lookup failure and return no fields.
        Lib.Debug.debug('KV getHashFields failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          fields: null,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    /********************************************************************
    Delete a single field from a hash. Returns deleted_count (0 if
    key or field was absent).

    @param {Object} instance - Request instance
    @param {String} key - Hash key name (without prefix)
    @param {String} field - Field name within the hash (never prefixed)

    @return {Promise<Object>} - { success, deleted_count, error }
    *********************************************************************/
    deleteHashField: async function (instance, key, field) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the field removal.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Remove just the named field from the hash.
      try {

        // Build the prefixed key (field is never prefixed)
        const prefixedKey = _KV.prefixKey(key);

        // Execute HDEL command
        const deleted_count = await state.client.hdel(prefixedKey, field);

        // Record the duration of the field removal.
        Lib.Debug.performanceAuditLog('End', 'KV deleteHashField', start_ms);

        // Return successful response with count
        return {
          success: true,
          deleted_count: deleted_count,
          error: null
        };

      } catch (error) {

        // Log the removal failure and return no reliable count.
        Lib.Debug.debug('KV deleteHashField failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          deleted_count: null,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ TTL ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Set an expiry on a key. Returns applied: true if the key exists and
    the expiry was set, applied: false if the key was absent.

    @param {Object} instance - Request instance
    @param {String} key - Key name (without prefix)
    @param {Number} ttl_seconds - TTL in seconds

    @return {Promise<Object>} - { success, applied, error }
    *********************************************************************/
    setExpire: async function (instance, key, ttl_seconds) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the expiry update.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Ask the server to apply the deadline to the namespaced key.
      try {

        // Build the prefixed key
        const prefixedKey = _KV.prefixKey(key);

        // Execute EXPIRE command (returns 1 if applied, 0 if key absent)
        const result = await state.client.expire(prefixedKey, ttl_seconds);

        // Record the expiry command time before reporting its outcome.
        Lib.Debug.performanceAuditLog('End', 'KV setExpire', start_ms);

        // Return successful response with applied flag
        return {
          success: true,
          applied: result === 1,
          error: null
        };

      } catch (error) {

        // Log the failed update and report that expiry was not applied.
        Lib.Debug.debug('KV setExpire failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          applied: false,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    /********************************************************************
    Get the TTL of a key in seconds. Returns null for keys with no
    expiry and for absent keys (engine sentinels -1 and -2 both map
    to null, never leaked to the caller).

    @param {Object} instance - Request instance
    @param {String} key - Key name (without prefix)

    @return {Promise<Object>} - { success, ttl_seconds, error }
    *********************************************************************/
    getTtl: async function (instance, key) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the remaining-lifetime lookup.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Read the key lifetime and normalize the server's response.
      try {

        // Build the prefixed key
        const prefixedKey = _KV.prefixKey(key);

        // Execute TTL command (returns seconds, -1 for no expiry, -2 for absent)
        const rawTtl = await state.client.ttl(prefixedKey);

        // Record the time spent reading the remaining lifetime.
        Lib.Debug.performanceAuditLog('End', 'KV getTtl', start_ms);

        // Map engine sentinels to null - never return -1 or -2
        let ttl_seconds = rawTtl;

        // Return no lifetime for either an absent key or a key with no expiry.
        if (rawTtl === -1 || rawTtl === -2) {
          ttl_seconds = null;
        }

        // Return successful response with ttl_seconds
        return {
          success: true,
          ttl_seconds: ttl_seconds,
          error: null
        };

      } catch (error) {

        // Log the lookup failure and return no lifetime.
        Lib.Debug.debug('KV getTtl failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          ttl_seconds: null,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Counter ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Increment a key by 1 (default) or by the given amount. Atomic on
    a single instance. An absent key is treated as 0 by the engine.

    @param {Object} instance - Request instance
    @param {String} key - Key name (without prefix)
    @param {Number} [by] - Amount to increment by (default 1)

    @return {Promise<Object>} - { success, value, error }
    *********************************************************************/
    increment: async function (instance, key, by) {

      // Ensure ioredis client is initialized
      await _KV.initIfNot(instance);

      // Start timing the counter update.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Apply the requested increment in one server operation.
      try {

        // Build the prefixed key
        const prefixedKey = _KV.prefixKey(key);

        // Execute INCR or INCRBY depending on the amount
        let value;

        // Use the single-step command when the increment defaults to one.
        if (by === undefined || by === 1) {
          value = await state.client.incr(prefixedKey);
        } else {
          value = await state.client.incrby(prefixedKey, by);
        }

        // Record the duration of the counter update.
        Lib.Debug.performanceAuditLog('End', 'KV increment', start_ms);

        // Return successful response with value
        return {
          success: true,
          value: value,
          error: null
        };

      } catch (error) {

        // Log the command failure and return no counter value.
        Lib.Debug.debug('KV increment failed', {
          type: ERRORS.KV_COMMAND_FAILED.type,
          message: error.message,
          stack: error.stack
        });

        // Return error response
        return {
          success: false,
          value: null,
          error: ERRORS.KV_COMMAND_FAILED
        };

      }

    }

  };///////////////////////////Public Functions END//////////////////////////////



  //////////////////////////Private Functions START/////////////////////////////
  const _KV = {

    /********************************************************************
    Lazy-load the ioredis driver and AWS SDK v3 signing libraries.
    Shared across every instance because the modules themselves are
    stateless - only the ioredis client holds per-instance state.

    @return {void}
    *********************************************************************/
    loadAdapter: function () {

      // Redis class - standard Valkey/Redis client (not AWS-specific)
      if (Lib.Utils.isNullOrUndefined(Redis)) {
        Redis = require('ioredis');
      }

      // AWS SDK v3 SigV4 signer - published by AWS (github.com/aws/aws-sdk-js-v3).
      // This is the same signing engine @aws-sdk/client-elasticache uses internally
      // to sign its own control-plane requests. We use it directly to presign
      // IAM auth tokens because AWS never shipped a higher-level ElastiCache
      // token generator (unlike RDS, which has @aws-sdk/rds-signer).
      if (Lib.Utils.isNullOrUndefined(SignatureV4)) {
        SignatureV4 = require('@smithy/signature-v4').SignatureV4;
      }

      // AWS SDK v3 SHA-256 hash - published by AWS (github.com/aws/aws-sdk-js-v3).
      // Required by SignatureV4 for SigV4 signing. This is the same hash
      // implementation the SDK uses internally across all @aws-sdk/client-* packages.
      if (Lib.Utils.isNullOrUndefined(Sha256)) {
        Sha256 = require('@aws-crypto/sha256-js').Sha256;
      }

    },


    /********************************************************************
    Generate a SigV4-signed IAM auth token for ElastiCache using the
    official AWS SDK v3 SignatureV4 presign method.

    The token is a presigned URL: hostname + path + signed query string.
    It is passed as the password to ioredis AUTH.

    @return {Promise<Object>} result
    @return {String} result.token - The signed token
    @return {Number} result.expiresAt - Epoch milliseconds when the token expires
    *********************************************************************/
    generateIamToken: async function () {

      // Token TTL (max 900 seconds per AWS)
      const tokenTtlSeconds = 900;

      // Build the SigV4 signer with explicit credentials
      const signer = new SignatureV4({
        credentials: {
          accessKeyId: CONFIG.KEY,
          secretAccessKey: CONFIG.SECRET
        },
        region: CONFIG.REGION,
        service: 'elasticache',
        sha256: Sha256
      });

      // Build the request to presign
      const query = {
        Action: 'connect',
        User: CONFIG.IAM_USER_ID,
        'X-Amz-Expires': String(tokenTtlSeconds)
      };

      // Add ResourceType for serverless caches
      if (CONFIG.SERVERLESS) {
        query.ResourceType = 'ServerlessCache';
      }

      // Assemble the request to sign for the configured cache.
      const request = {
        method: 'GET',
        protocol: 'http:',
        hostname: CONFIG.CACHE_NAME,
        path: '/',
        query: query,
        headers: {
          host: CONFIG.CACHE_NAME
        }
      };

      // Presign the request
      const presigned = await signer.presign(request, { expiresIn: tokenTtlSeconds });

      // Build the token string: hostname + path + query string
      const queryStr = new URLSearchParams(presigned.query).toString();
      const token = presigned.hostname + presigned.path + '?' + queryStr;

      // Calculate expiry time (subtract the refresh margin)
      const now = Date.now();
      const expiresAt = now + (tokenTtlSeconds - CONFIG.TOKEN_REFRESH_MARGIN_SECONDS) * 1000;

      // Log the cache and refresh deadline without logging the token.
      Lib.Debug.info('KV ElastiCache IAM token generated', {
        cacheName: CONFIG.CACHE_NAME,
        userId: CONFIG.IAM_USER_ID,
        region: CONFIG.REGION,
        expiresAt: new Date(expiresAt).toISOString()
      });

      // Return the new credential and the deadline for replacing it.
      return {
        token: token,
        expiresAt: expiresAt
      };

    },


    /********************************************************************
    Get a valid IAM auth token, refreshing if the cached one is near expiry.

    @return {Promise<Object>} result
    @return {String} result.token - A valid (non-expired) token
    @return {Number} result.expiresAt - When this token expires
    *********************************************************************/
    getIamToken: async function () {

      // Check if the cached token is still valid
      const now = Date.now();

      // Reuse the cached token until it reaches the refresh deadline.
      if (state.iamToken && now < state.iamTokenExpiresAt) {
        return {
          token: state.iamToken,
          expiresAt: state.iamTokenExpiresAt
        };
      }

      // Generate a fresh token
      const result = await _KV.generateIamToken();

      // Cache it
      state.iamToken = result.token;
      state.iamTokenExpiresAt = result.expiresAt;

      // Return the credential now stored in the cache.
      return result;

    },


    /********************************************************************
    Create this instance's ioredis client on first use. When IAM auth
    is configured, generates a SigV4 token and passes it as the password.
    When ENDPOINT is set (local testing), connects without IAM auth.

    @return {Promise<void>}
    *********************************************************************/
    initIfNot: async function (instance) {

      // Already built
      if (!Lib.Utils.isNullOrUndefined(state.client)) {
        return;
      }

      // Adapters must be loaded before client creation
      _KV.loadAdapter();

      // Start timing the lazy connection setup.
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Build ioredis client options
      const options = {
        host: CONFIG.HOST,
        port: CONFIG.PORT,
        db: CONFIG.DB,
        connectTimeout: CONFIG.CONNECT_TIMEOUT_MS,
        commandTimeout: CONFIG.COMMAND_TIMEOUT_MS,
        lazyConnect: true
      };

      // Add TLS if enabled (required for ElastiCache)
      if (CONFIG.TLS) {
        options.tls = CONFIG.TLS_CONFIG || {};
      }

      // If IAM auth is configured, generate a token and use it as password
      if (CONFIG.IAM_USER_ID && !CONFIG.ENDPOINT) {

        // Obtain a valid credential before opening the connection.
        const tokenResult = await _KV.getIamToken();

        // Configure authentication for the requested cache user.
        options.password = tokenResult.token;
        options.username = CONFIG.IAM_USER_ID;

        // Log the connection target without including the credential.
        Lib.Debug.info('KV ElastiCache initializing with IAM auth', {
          host: CONFIG.HOST,
          port: CONFIG.PORT,
          iamUserId: CONFIG.IAM_USER_ID,
          cacheName: CONFIG.CACHE_NAME
        });

      } else {

        // Local testing mode (ENDPOINT set) or no IAM auth
        Lib.Debug.info('KV ElastiCache initializing (no IAM auth)', {
          host: CONFIG.HOST,
          port: CONFIG.PORT
        });

      }

      // Create the client
      state.client = new Redis(options);

      // Establish connection
      await state.client.connect();

      // This client outlives the request that opened it. Instance decides
      // when to run this: at shutdown on a persistent deployment, after
      // every request on a runtime that must not be left holding handles.
      Lib.Instance.addProcessCleanupRoutine(instance, KV.close);

      // Record the setup time after the connection becomes ready.
      Lib.Debug.performanceAuditLog('End', 'KV Client', start_ms);

    },


    /********************************************************************
    Apply KEY_PREFIX to a key. Returns the prefixed key, or the
    key unchanged if no prefix is configured.

    @param {String} key - Key name without prefix

    @return {String} - Prefixed key
    *********************************************************************/
    prefixKey: function (key) {

      // Add the namespace only when one is configured.
      if (CONFIG.KEY_PREFIX) {
        return CONFIG.KEY_PREFIX + key;
      }

      // Preserve the original key when there is no namespace.
      return key;

    },


    /********************************************************************
    Strip KEY_PREFIX from a key. Returns the unprefixed key, or the
    key unchanged if no prefix is configured. Used on read paths
    including scan results.

    @param {String} prefixedKey - Key name with prefix

    @return {String} - Key without prefix
    *********************************************************************/
    stripPrefix: function (prefixedKey) {

      // Strip only this instance's namespace from a returned key.
      if (CONFIG.KEY_PREFIX && prefixedKey.startsWith(CONFIG.KEY_PREFIX)) {
        return prefixedKey.slice(CONFIG.KEY_PREFIX.length);
      }

      // Preserve keys that do not carry this instance's prefix.
      return prefixedKey;

    }


  };//////////////////////////Private Functions END/////////////////////////////



  // Return public interface
  return KV;

};/////////////////////////// createInterface END ///////////////////////////////
