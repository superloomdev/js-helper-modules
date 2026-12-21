// Info: All validators for helper-logger. Two concerns in one place:
//   1. Config validators  - called once at construction time, take CONFIG as a
//      parameter, throw Error on misconfiguration.
//   2. Options validators - called per request, take caller options as a
//      parameter, throw TypeError on programmer errors.
//
// Singleton: Lib is injected once by the loader. Public and private objects
// are declared at module tenant_id - Node.js require cache guarantees the same
// reference is returned on every subsequent require. No factory needed.


// Shared dependency injected by loader
let Lib;


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Singleton loader. Injects Lib and ERRORS, returns the module-tenant_id
Validators object. ERRORS is injected per the universal companion rule
even when validators do not consume it today.

@param {Object} shared_libs - Dependency container (Utils)
@param {Object} ERRORS - Frozen error catalog for this module

@return {Object} - Public Validators interface
*********************************************************************/
export default function loader (shared_libs, ERRORS) {

  // Inject shared dependency
  Lib = shared_libs;

  // ERRORS is accepted per the universal companion rule even when
  // validators do not consume it today. Removing the parameter is a
  // consistency violation, not dead-code cleanup.
  void ERRORS;

  // Return the validators with their shared dependency assigned.
  return Validators;

};///////////////////////////// Module-Loader END ///////////////////////////////



////////////////////////////Public Functions START//////////////////////////////
const Validators = {


  // ~~~~~~~~~~~~~~~~~~~~ Config Validators ~~~~~~~~~~~~~~~~~~~~
  // Called once at construction time from the logger.js loader.
  // Take CONFIG as a parameter (not closed over) so they remain
  // testable in isolation. Throw Error (not TypeError) because
  // misconfiguration is a setup error, not a programmer call error.

  /********************************************************************
  Validate the merged CONFIG. Throws on every missing-required violation.

  @param {Object} CONFIG - Merged module configuration

  @return {void}
  *********************************************************************/
  validateConfig: function (CONFIG) {

    // Store must be a ready-to-use store object (constructed by the adapter)
    if (
      Lib.Utils.isNullOrUndefined(CONFIG.Store) ||
      !Lib.Utils.isObject(CONFIG.Store)
    ) {
      throw new Error('[helper-logger] CONFIG.Store must be a ready-to-use store object');
    }

    // IP_ENCRYPT_KEY is optional, but if present it must be a non-empty string
    if (!Lib.Utils.isNullOrUndefined(CONFIG.IP_ENCRYPT_KEY)) {
      // Reject a supplied key that is not a non-empty string.
      if (
        !Lib.Utils.isString(CONFIG.IP_ENCRYPT_KEY) ||
        Lib.Utils.isEmptyString(CONFIG.IP_ENCRYPT_KEY)
      ) {
        throw new Error('[helper-logger] CONFIG.IP_ENCRYPT_KEY must be a non-empty string when set');
      }
    }

  },


  // ~~~~~~~~~~~~~~~~~~~~ Options Validators ~~~~~~~~~~~~~~~~~~~~
  // Called per-request from the public interface. Throw TypeError
  // on any violation - these are programmer errors, not operational.

  /********************************************************************
  Validate log() options. Throws on first missing-required or wrong-type
  field so programmer errors never look like envelope errors at caller.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateLogOptions: function (options) {

    // Reject missing or invalid options before checking individual fields.
    if (Lib.Utils.isNullOrUndefined(options) || !Lib.Utils.isObject(options)) {
      throw new TypeError('[helper-logger] log() options must be an object');
    }

    // Require the entity, actor, and action identifiers for the audit record.
    Validators.requireNonEmptyString(options, 'entity_type');
    Validators.requireNonEmptyString(options, 'entity_id');
    Validators.requireNonEmptyString(options, 'actor_type');
    Validators.requireNonEmptyString(options, 'actor_id');
    Validators.requireNonEmptyString(options, 'action');

    // retention: either 'persistent' (default) or { ttl_seconds: number > 0 }
    // Missing retention defaults to 'persistent' - only fail if it is present but wrong.
    if (!Lib.Utils.isNullOrUndefined(options.retention) && options.retention !== 'persistent') {
      // Require a positive whole-second lifetime for non-persistent entries.
      if (
        !Lib.Utils.isObject(options.retention) ||
        Lib.Utils.isNullOrUndefined(options.retention.ttl_seconds) ||
        !Lib.Utils.isInteger(options.retention.ttl_seconds) ||
        options.retention.ttl_seconds <= 0
      ) {
        throw new TypeError('[helper-logger] options.retention must be "persistent" or { ttl_seconds: positive_integer }');
      }
    }

    // Optional fields
    if (!Lib.Utils.isNullOrUndefined(options.data) && !Lib.Utils.isObject(options.data)) {
      throw new TypeError('[helper-logger] options.data must be an object when present');
    }

    // Validate the address override before it can be stored or encrypted.
    if (!Lib.Utils.isNullOrUndefined(options.ip) && !Lib.Utils.isString(options.ip)) {
      throw new TypeError('[helper-logger] options.ip must be a string when present');
    }

    // Reject a user agent override that is not text.
    if (!Lib.Utils.isNullOrUndefined(options.user_agent) && !Lib.Utils.isString(options.user_agent)) {
      throw new TypeError('[helper-logger] options.user_agent must be a string when present');
    }

    // Require the optional durability flag to be Boolean.
    if (!Lib.Utils.isNullOrUndefined(options.await) && !Lib.Utils.isBoolean(options.await)) {
      throw new TypeError('[helper-logger] options.await must be a boolean when present');
    }

  },


  /********************************************************************
  Validate listByEntity options. entity_type + entity_id required;
  everything else optional.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateListByEntityOptions: function (options) {

    // Check the shared filters and require the entity selector.
    Validators.validateListOptionsShape(options);
    Validators.requireNonEmptyString(options, 'entity_type');
    Validators.requireNonEmptyString(options, 'entity_id');

  },


  /********************************************************************
  Validate listByActor options. actor_type + actor_id required.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateListByActorOptions: function (options) {

    // Check the shared filters and require the actor selector.
    Validators.validateListOptionsShape(options);
    Validators.requireNonEmptyString(options, 'actor_type');
    Validators.requireNonEmptyString(options, 'actor_id');

  },


  /********************************************************************
  Shared pre-checks for the two list functions.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateListOptionsShape: function (options) {

    // Reject an invalid filter object before inspecting its fields.
    if (Lib.Utils.isNullOrUndefined(options) || !Lib.Utils.isObject(options)) {
      throw new TypeError('[helper-logger] list options must be an object');
    }

    // Require a supplied tenant identifier to be text.
    if (!Lib.Utils.isNullOrUndefined(options.tenant_id) && !Lib.Utils.isString(options.tenant_id)) {
      throw new TypeError('[helper-logger] list options.tenant_id must be a string when present');
    }

    // Check action filters only when the caller supplied them.
    if (!Lib.Utils.isNullOrUndefined(options.actions)) {
      // Reject action filters that are not a list.
      if (!Array.isArray(options.actions)) {
        throw new TypeError('[helper-logger] list options.actions must be an array of strings when present');
      }
      // Check the action or prefix in every filter entry.
      for (const item of options.actions) {
        // Reject entries with no usable action text.
        if (!Lib.Utils.isString(item) || Lib.Utils.isEmptyString(item)) {
          throw new TypeError('[helper-logger] list options.actions entries must be non-empty strings');
        }
      }
    }

    // Require the optional lower time bound to be a whole millisecond.
    if (!Lib.Utils.isNullOrUndefined(options.start_time_ms) && !Lib.Utils.isInteger(options.start_time_ms)) {
      throw new TypeError('[helper-logger] list options.start_time_ms must be an integer (epoch ms) when present');
    }

    // Require the optional upper time bound to be a whole millisecond.
    if (!Lib.Utils.isNullOrUndefined(options.end_time_ms) && !Lib.Utils.isInteger(options.end_time_ms)) {
      throw new TypeError('[helper-logger] list options.end_time_ms must be an integer (epoch ms) when present');
    }

    // Reject limits that cannot represent a positive page size.
    if (!Lib.Utils.isNullOrUndefined(options.limit) && (!Lib.Utils.isInteger(options.limit) || options.limit <= 0)) {
      throw new TypeError('[helper-logger] list options.limit must be a positive integer when present');
    }

    // Require a supplied pagination cursor to be text.
    if (!Lib.Utils.isNullOrUndefined(options.cursor) && !Lib.Utils.isString(options.cursor)) {
      throw new TypeError('[helper-logger] list options.cursor must be a string when present');
    }

  },


  /********************************************************************
  Helper: require a non-empty string field.

  @param {Object} options - Options object to validate
  @param {String} field - Field name to check

  @return {void}
  *********************************************************************/
  requireNonEmptyString: function (options, field) {

    // Reject a missing, non-string, or empty required field.
    if (
      Lib.Utils.isNullOrUndefined(options[field]) ||
      !Lib.Utils.isString(options[field]) ||
      Lib.Utils.isEmptyString(options[field])
    ) {
      throw new TypeError('[helper-logger] options.' + field + ' is required (non-empty string)');
    }

  }


};/////////////////////////////Public Functions END//////////////////////////////
