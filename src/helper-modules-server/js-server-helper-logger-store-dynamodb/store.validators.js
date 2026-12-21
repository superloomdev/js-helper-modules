// Info: Config validator for helper-logger-store-dynamodb.
// Called once at construction time from the store.js loader.
// Throws Error on misconfiguration so the adapter fails before
// serving a single request.
//
// Singleton: Lib and ERRORS are injected once by the loader. Node.js require
// cache guarantees the same reference on every subsequent require.


// Shared dependency injected by loader
let Lib;
let ERRORS; // eslint-disable-line no-unused-vars


/////////////////////////// Module-Loader START //////////////////////////////

/********************************************************************
Singleton loader. Injects Lib + ERRORS and returns the module-tenant_id
Validators object.

@param {Object} shared_libs - Dependency container (Utils)
@param {Object} errors      - Frozen error catalog from store.js

@return {Object} - Public Validators interface
*********************************************************************/
export default function loader (shared_libs, errors) {

  // Inject shared dependencies
  Lib = shared_libs;
  ERRORS = errors;

  // Return the validators with their shared dependencies assigned.
  return Validators;

};///////////////////////////// Module-Loader END ///////////////////////////////



////////////////////////////// Public Functions START ////////////////////////
const Validators = {


  /********************************************************************
  Validate the config object passed to the adapter loader.
  Throws on the first violation so misconfiguration surfaces
  immediately at boot time.

  @param {Object} config - { table_name, lib_dynamodb }

  @return {void}
  *********************************************************************/
  validateConfig: function (config) {

    // TABLE_NAME is required and must be a non-empty string
    if (
      Lib.Utils.isNullOrUndefined(config.TABLE_NAME) ||
      !Lib.Utils.isString(config.TABLE_NAME) ||
      Lib.Utils.isEmptyString(config.TABLE_NAME)
    ) {
      throw new Error('[helper-logger-store-dynamodb] config.TABLE_NAME is required');
    }

  }


};////////////////////////////// Public Functions END //////////////////////////
