// Info: Config, options, and store contract validators for js-server-helper-distinct-queue.
// Called once at construction time from the loader: validateConfig (CONFIG shape)
// and validateStoreContract (instantiated store method checks). Called per-call
// from public methods: validateEnqueueOptions, validateClaimOptions,
// validateListByPrefixOptions.
// Throws on the first violation so misconfiguration and programmer errors
// surface immediately.
//
// Singleton: Lib is injected once by the loader. Node.js require
// cache guarantees the same reference on every subsequent require.



// Shared dependency injected by loader
let Lib;


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Singleton loader. Injects Lib and returns the module-scope
Validators object.

@param {Object} shared_libs - Dependency container (Utils)
@param {Object} ERRORS - Frozen error catalog for this module

@return {Object} - Public Validators interface
*********************************************************************/
export default function loader (shared_libs, ERRORS) { // eslint-disable-line no-unused-vars

  // Inject shared dependency
  Lib = shared_libs;

  // Return the validators with their shared utilities assigned.
  return Validators;

};///////////////////////////// Module-Loader END ///////////////////////////////



////////////////////////////// Public Functions START //////////////////////////////
const Validators = {


  // ~~~~~~~~~~~~~~~~~~~~ Config Validators ~~~~~~~~~~~~~~~~~~~~
  // Called once at construction time from the distinct-queue.js loader.

  /********************************************************************
  Validate the merged CONFIG object passed to the distinct-queue loader.
  Only Store is validated here  -  each adapter validates its own
  configuration.
  Throws on the first violation so misconfiguration surfaces
  immediately at boot time.

  @param {Object} config - Merged configuration object

  @return {void}
  *********************************************************************/
  validateConfig: function (config) {

    // Store must be a ready-to-use store object (not null, not undefined)
    if (
      Lib.Utils.isNullOrUndefined(config.Store) ||
      !Lib.Utils.isObject(config.Store)
    ) {
      throw new Error('[helper-distinct-queue] CONFIG.Store is required and must be a store object');
    }

  },


  // ~~~~~~~~~~~~~~~~~~~~ Options Validators ~~~~~~~~~~~~~~~~~~~~
  // Called per-call from _DistinctQueue private methods. Throw TypeError
  // on programmer errors (bad args), not Error.

  /********************************************************************
  Shape check for enqueue() options.
  Throws TypeError on any violation - these are programmer errors.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateEnqueueOptions: function (options) {

    // Programmer error: options object itself must be present
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('[helper-distinct-queue] options object is required');
    }

    // tenant_id is required, non-empty string
    if (Lib.Utils.isEmpty(options.tenant_id)) {
      throw new TypeError('[helper-distinct-queue] options.tenant_id is required');
    }

    // resource_id is required, non-empty string
    if (Lib.Utils.isEmpty(options.resource_id)) {
      throw new TypeError('[helper-distinct-queue] options.resource_id is required');
    }

    // payload is required and must be an object
    if (Lib.Utils.isNullOrUndefined(options.payload) || !Lib.Utils.isObject(options.payload)) {
      throw new TypeError('[helper-distinct-queue] options.payload is required (plain object)');
    }

    // action is required, non-empty string
    if (Lib.Utils.isEmpty(options.action)) {
      throw new TypeError('[helper-distinct-queue] options.action is required');
    }

  },


  /********************************************************************
  Shape check for claim() options.
  Throws TypeError on any violation - these are programmer errors.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateClaimOptions: function (options) {

    // Programmer error: options object itself must be present
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('[helper-distinct-queue] options object is required');
    }

    // tenant_id is required, non-empty string
    if (Lib.Utils.isEmpty(options.tenant_id)) {
      throw new TypeError('[helper-distinct-queue] options.tenant_id is required');
    }

    // resource_id is required, non-empty string
    if (Lib.Utils.isEmpty(options.resource_id)) {
      throw new TypeError('[helper-distinct-queue] options.resource_id is required');
    }

  },


  /********************************************************************
  Shape check for listByPrefix() options.
  Throws TypeError on any violation - these are programmer errors.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateListByPrefixOptions: function (options) {

    // Programmer error: options object itself must be present
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('[helper-distinct-queue] options object is required');
    }

    // tenant_id is required, non-empty string
    if (Lib.Utils.isEmpty(options.tenant_id)) {
      throw new TypeError('[helper-distinct-queue] options.tenant_id is required');
    }

    // resource_id_prefix is required, non-empty string
    if (Lib.Utils.isEmpty(options.resource_id_prefix)) {
      throw new TypeError('[helper-distinct-queue] options.resource_id_prefix is required');
    }

  },


  // ~~~~~~~~~~~~~~~~~~~~ Store Contract Validators ~~~~~~~~~~~~~~~~~~~~
  // Validate that the store exposes the required method contract.
  // Called once at construction from the loader.

  /********************************************************************
  Validate that the store exposes the required method contract.
  Throws at startup when any method is missing so runtime requests
  never hit a partially-implemented store.

  @param {Object} store - Store object implementing the store contract

  @return {void}
  *********************************************************************/
  validateStoreContract: function (store) {

    // List the store operations required to enqueue, claim, and list jobs.
    const required = [
      'writeRecord',
      'queryByResourceId',
      'deleteByDataVersionLte',
      'queryByResourceIdPrefix'
    ];

    // Check each operation before the queue can accept requests.
    required.forEach(function (name) {

      // Reject a missing or non-callable store operation.
      if (Lib.Utils.isNullOrUndefined(store[name]) || !Lib.Utils.isFunction(store[name])) {
        throw new Error(
          '[helper-distinct-queue] Invalid store contract: missing method `' + name + '`'
        );
      }

    });

  }

};////////////////////////////// Public Functions END //////////////////////////////
