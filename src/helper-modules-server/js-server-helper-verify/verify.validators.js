// Info: Config, options, and store contract validators for helper-verify.
// Called once at construction time from the loader: validateConfig (CONFIG shape)
// and validateStoreContract (instantiated store method checks). Called per-call
// from _Verify private methods: validateCreateOptions and validateVerifyOptions.
// Throws on the first violation so misconfiguration and programmer errors
// surface immediately.
//
// Singleton: Lib is injected once by the loader. Node.js require
// cache guarantees the same reference on every subsequent require.


// Shared dependency injected by loader
let Lib;


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Singleton loader. Injects Lib and ERRORS, returns the module-namespace
Validators object.

@param {Object} shared_libs - Dependency container (Utils)
@param {Object} ERRORS    - Frozen error catalog for this module

@return {Object} - Public Validators interface
*********************************************************************/
export default function loader (shared_libs, ERRORS) { // eslint-disable-line no-unused-vars

  // Inject shared dependencies
  Lib = shared_libs;

  // Return the validators configured with this dependency container.
  return Validators;

};///////////////////////////// Module-Loader END ///////////////////////////////



////////////////////////////// Public Functions START ////////////////////////
const Validators = {


  /********************************************************************
  Validate the merged CONFIG object passed to the verify loader.
  Throws on the first violation so misconfiguration surfaces
  immediately at boot time.

  @param {Object} config - Merged configuration object

  @return {void}
  *********************************************************************/
  validateConfig: function (config) {

    // Store must be the ready-to-use store object
    if (
      Lib.Utils.isNullOrUndefined(config.Store) ||
      !Lib.Utils.isObject(config.Store)
    ) {
      throw new Error('[helper-verify] CONFIG.Store is required and must be a ready-to-use store object');
    }

  },


  /********************************************************************
  Shape check for createPin / createCode / createToken options.
  Throws TypeError on any violation - these are programmer errors.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateCreateOptions: function (options) {

    // Programmer error: options object itself must be present
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('[helper-verify] options object is required');
    }

    // Scope and key form the composite identifier
    // Require a namespace for the verification record.
    if (Lib.Utils.isEmpty(options.namespace)) {
      throw new TypeError('[helper-verify] options.namespace is required');
    }
    // Require a key for the verification purpose.
    if (Lib.Utils.isEmpty(options.key)) {
      throw new TypeError('[helper-verify] options.key is required');
    }

    // Length must be a positive integer
    if (!Lib.Utils.isInteger(options.length) || options.length <= 0) {
      throw new TypeError('[helper-verify] options.length must be a positive integer');
    }

    // TTL must be a positive integer
    if (!Lib.Utils.isInteger(options.ttl_seconds) || options.ttl_seconds <= 0) {
      throw new TypeError('[helper-verify] options.ttl_seconds must be a positive integer');
    }

    // Cooldown can be zero (no cooldown) but must be a non-negative integer
    if (!Lib.Utils.isInteger(options.cooldown_seconds) || options.cooldown_seconds < 0) {
      throw new TypeError('[helper-verify] options.cooldown_seconds must be a non-negative integer');
    }

  },


  /********************************************************************
  Shape check for verify() options.
  Throws TypeError on any violation - these are programmer errors.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateVerifyOptions: function (options) {

    // Programmer error: options object itself must be present
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('[helper-verify] options object is required');
    }

    // Scope and key locate the record
    // Require a namespace to find the stored code.
    if (Lib.Utils.isEmpty(options.namespace)) {
      throw new TypeError('[helper-verify] options.namespace is required');
    }
    // Require the key that selects the stored code.
    if (Lib.Utils.isEmpty(options.key)) {
      throw new TypeError('[helper-verify] options.key is required');
    }

    // Submitted value must be a non-empty string
    if (!Lib.Utils.isString(options.value) || Lib.Utils.isEmpty(options.value)) {
      throw new TypeError('[helper-verify] options.value is required (non-empty string)');
    }

    // Max fail count must be a positive integer
    if (!Lib.Utils.isInteger(options.max_fail_count) || options.max_fail_count <= 0) {
      throw new TypeError('[helper-verify] options.max_fail_count must be a positive integer');
    }

  },


  // ~~~~~~~~~~~~~~~~~~~~ Store Contract Validators ~~~~~~~~~~~~~~~~~~~~
  // Validate that an instantiated store exposes the required method
  // contract. Called once at construction from the loader. A missing required
  // store method is a setup error.

  /********************************************************************
  Validate that an instantiated store exposes the required method
  contract. Throws at startup when any method is missing so runtime
  requests never hit a partially-implemented store.

  @param {Object} store - Instantiated store object

  @return {void}
  *********************************************************************/
  validateStoreContract: function (store) {

    // List the operations a store must provide for this flow.
    const required = [
      'getRecord',
      'setRecord',
      'incrementFailCount',
      'deleteRecord'
    ];

    // Reject a store that lacks any required operation.
    required.forEach(function (name) {

      // Report the missing method before accepting the store.
      if (Lib.Utils.isNullOrUndefined(store[name]) || !Lib.Utils.isFunction(store[name])) {
        throw new Error(
          '[helper-verify] Invalid store contract: missing method `' + name + '`'
        );
      }

    });

  }

};////////////////////////////// Public Functions END ////////////////////////
