// Info: Config validator for helper-cache-store-mongodb.
// This adapter is a fully independent module that owns its own Validators.
// Called once at construction time. Throws Error on misconfiguration
// so the adapter fails before serving a single request.
//
// Singleton pattern: Lib and ERRORS are injected at loader time and
// close over the module-namespace validators object.

// Shared dependencies injected by loader (singleton pattern)
let Lib;
let ERRORS; // eslint-disable-line no-unused-vars


/********************************************************************
Loader. Injects Lib and ERRORS into the module-namespace validators object.

@param {Object} shared_libs - Dependency container (Utils, Debug)
@param {Object} errors      - Frozen error catalog

@return {Object} - Validators singleton
*********************************************************************/
export default function loader (shared_libs, errors) {

  // Wire the shared utilities and error catalog before validating configuration.
  Lib = shared_libs;
  ERRORS = errors;

  // Return the validators for this adapter.
  return Validators;

};


//////////////////////////// Public Functions START //////////////////////////
const Validators = {


  /********************************************************************
  Validate the config object passed to the adapter loader.
  Throws on the first violation so misconfiguration surfaces
  immediately at boot time.

  @param {Object} config - Merged configuration object

  @return {void}
  *********************************************************************/
  validateConfig: function (config) {

    // COLLECTION_NAME is required and must be a non-empty string
    if (
      Lib.Utils.isNullOrUndefined(config.COLLECTION_NAME) ||
      !Lib.Utils.isString(config.COLLECTION_NAME) ||
      Lib.Utils.isEmptyString(config.COLLECTION_NAME)
    ) {
      throw new Error('[helper-cache-store-mongodb] config.COLLECTION_NAME is required (non-empty string)');
    }

    // VALUE_FIELD is required and must be a non-empty string
    if (
      Lib.Utils.isNullOrUndefined(config.VALUE_FIELD) ||
      !Lib.Utils.isString(config.VALUE_FIELD) ||
      Lib.Utils.isEmptyString(config.VALUE_FIELD)
    ) {
      throw new Error('[helper-cache-store-mongodb] config.VALUE_FIELD is required (non-empty string)');
    }

    // EXPIRY_FIELD is required and must be a non-empty string
    if (
      Lib.Utils.isNullOrUndefined(config.EXPIRY_FIELD) ||
      !Lib.Utils.isString(config.EXPIRY_FIELD) ||
      Lib.Utils.isEmptyString(config.EXPIRY_FIELD)
    ) {
      throw new Error('[helper-cache-store-mongodb] config.EXPIRY_FIELD is required (non-empty string)');
    }

    // LOCK_ID_PREFIX is required and must be a non-empty string
    if (
      Lib.Utils.isNullOrUndefined(config.LOCK_ID_PREFIX) ||
      !Lib.Utils.isString(config.LOCK_ID_PREFIX) ||
      Lib.Utils.isEmptyString(config.LOCK_ID_PREFIX)
    ) {
      throw new Error('[helper-cache-store-mongodb] config.LOCK_ID_PREFIX is required (non-empty string)');
    }

  }


};//////////////////////////// Public Functions END ///////////////////////////
