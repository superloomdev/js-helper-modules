// Info: Config and options validator for js-server-helper-nosql-aws-dynamodb-admin.
// Called at construction time from the loader to validate CONFIG, and per-call
// from public functions to validate options. Throws TypeError on programmer error.
//
// Singleton: Lib and ERRORS injected once by the loader. Node.js require
// cache guarantees the same reference on every subsequent require.


// Shared dependencies injected by loader
let Lib;
let ERRORS; // eslint-disable-line no-unused-vars


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Singleton loader. Injects Lib and ERRORS, then returns the module-scope
Validators object. Takes Lib and ERRORS - no CONFIG - because validators
run before CONFIG is validated.

@param {Object} shared_libs - Dependency container (Utils, Debug)
@param {Object} errors - Frozen error catalog (dynamodb-admin.errors.js)

@return {Object} - Public Validators interface
*********************************************************************/
export default function loader (shared_libs, errors) {

  // Inject shared dependencies
  Lib = shared_libs;
  ERRORS = errors;

  // Return the Validators interface
  return Validators;

};///////////////////////////// Module-Loader END ///////////////////////////////



////////////////////////////// Public Functions START ////////////////////////
const Validators = {


  /********************************************************************
  Validate the merged CONFIG. Throws TypeError on any misconfiguration so
  the loader fails before the module is used.

  @param {Object} config - Merged module configuration

  @return {void}
  *********************************************************************/
  validateConfig: function (config) {

    // Require a region before creating an admin client.
    if (Lib.Utils.isNullOrUndefined(config.AWS_REGION) || Lib.Utils.isEmptyString(config.AWS_REGION)) {
      throw new TypeError('dynamodb-admin: AWS_REGION is required');
    }

    // Reject a region that cannot configure the client.
    if (typeof config.AWS_REGION !== 'string') {
      throw new TypeError('dynamodb-admin: AWS_REGION must be a string');
    }

    // Validate the optional access key when supplied.
    if (!Lib.Utils.isNullOrUndefined(config.AWS_ACCESS_KEY_ID)) {
      // Reject credentials with the wrong shape.
      if (typeof config.AWS_ACCESS_KEY_ID !== 'string') {
        throw new TypeError('dynamodb-admin: AWS_ACCESS_KEY_ID must be a string');
      }
    }

    // Validate the optional secret when supplied.
    if (!Lib.Utils.isNullOrUndefined(config.AWS_SECRET_ACCESS_KEY)) {
      // Reject credentials with the wrong shape.
      if (typeof config.AWS_SECRET_ACCESS_KEY !== 'string') {
        throw new TypeError('dynamodb-admin: AWS_SECRET_ACCESS_KEY must be a string');
      }
    }

    // Validate the optional custom endpoint when supplied.
    if (!Lib.Utils.isNullOrUndefined(config.ENDPOINT)) {
      // Require an endpoint URL string.
      if (typeof config.ENDPOINT !== 'string') {
        throw new TypeError('dynamodb-admin: ENDPOINT must be a string');
      }
    }

    // Validate the optional wait limit when supplied.
    if (!Lib.Utils.isNullOrUndefined(config.WAIT_TIMEOUT_SECONDS)) {
      // Reject negative or nonnumeric timeout values.
      if (typeof config.WAIT_TIMEOUT_SECONDS !== 'number' || config.WAIT_TIMEOUT_SECONDS < 0) {
        throw new TypeError('dynamodb-admin: WAIT_TIMEOUT_SECONDS must be a non-negative number');
      }
    }

  },


  /********************************************************************
  Validate options for createTable.

  @param {Object} options - Function options

  @return {void}
  *********************************************************************/
  validateCreateTable: function (options) {

    // Require a table definition for provisioning.
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('dynamodb-admin: createTable requires options');
    }

    // Require a table name before building the request.
    if (Lib.Utils.isNullOrUndefined(options.table_name) || Lib.Utils.isEmptyString(options.table_name)) {
      throw new TypeError('dynamodb-admin: createTable requires options.table_name');
    }

    // Reject table names of the wrong type.
    if (typeof options.table_name !== 'string') {
      throw new TypeError('dynamodb-admin: options.table_name must be a string');
    }

    // Require at least one valid attribute definition.
    if (Lib.Utils.isNullOrUndefined(options.attribute_definitions) || !Array.isArray(options.attribute_definitions) || Lib.Utils.isEmptyArray(options.attribute_definitions)) {
      throw new TypeError('dynamodb-admin: createTable requires options.attribute_definitions as a non-empty array');
    }

    // Require at least one valid key definition.
    if (Lib.Utils.isNullOrUndefined(options.key_schema) || !Array.isArray(options.key_schema) || Lib.Utils.isEmptyArray(options.key_schema)) {
      throw new TypeError('dynamodb-admin: createTable requires options.key_schema as a non-empty array');
    }

  },


  /********************************************************************
  Validate options for waitForTableActive.

  @param {Object} options - Function options

  @return {void}
  *********************************************************************/
  validateWaitForTableActive: function (options) {

    // Require a table name to poll.
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('dynamodb-admin: waitForTableActive requires options');
    }

    // Reject a missing or empty table name.
    if (Lib.Utils.isNullOrUndefined(options.table_name) || Lib.Utils.isEmptyString(options.table_name)) {
      throw new TypeError('dynamodb-admin: waitForTableActive requires options.table_name');
    }

    // Reject table names of the wrong type.
    if (typeof options.table_name !== 'string') {
      throw new TypeError('dynamodb-admin: options.table_name must be a string');
    }

  },


  /********************************************************************
  Validate options for enableTtl.

  @param {Object} options - Function options

  @return {void}
  *********************************************************************/
  validateEnableTtl: function (options) {

    // Require a table and attribute before enabling TTL.
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('dynamodb-admin: enableTtl requires options');
    }

    // Reject a missing or empty table name.
    if (Lib.Utils.isNullOrUndefined(options.table_name) || Lib.Utils.isEmptyString(options.table_name)) {
      throw new TypeError('dynamodb-admin: enableTtl requires options.table_name');
    }

    // Reject table names of the wrong type.
    if (typeof options.table_name !== 'string') {
      throw new TypeError('dynamodb-admin: options.table_name must be a string');
    }

    // Require an attribute to use for expiry.
    if (Lib.Utils.isNullOrUndefined(options.attribute_name) || Lib.Utils.isEmptyString(options.attribute_name)) {
      throw new TypeError('dynamodb-admin: enableTtl requires options.attribute_name');
    }

    // Reject attribute names of the wrong type.
    if (typeof options.attribute_name !== 'string') {
      throw new TypeError('dynamodb-admin: options.attribute_name must be a string');
    }

  },


  /********************************************************************
  Validate options for deleteTable.

  @param {Object} options - Function options

  @return {void}
  *********************************************************************/
  validateDeleteTable: function (options) {

    // Require a table name for deletion.
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('dynamodb-admin: deleteTable requires options');
    }

    // Reject a missing or empty table name.
    if (Lib.Utils.isNullOrUndefined(options.table_name) || Lib.Utils.isEmptyString(options.table_name)) {
      throw new TypeError('dynamodb-admin: deleteTable requires options.table_name');
    }

    // Reject table names of the wrong type.
    if (typeof options.table_name !== 'string') {
      throw new TypeError('dynamodb-admin: options.table_name must be a string');
    }

  },


  /********************************************************************
  Validate options for describeTable.

  @param {Object} options - Function options

  @return {void}
  *********************************************************************/
  validateDescribeTable: function (options) {

    // Require a table name for the lookup.
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('dynamodb-admin: describeTable requires options');
    }

    // Reject a missing or empty table name.
    if (Lib.Utils.isNullOrUndefined(options.table_name) || Lib.Utils.isEmptyString(options.table_name)) {
      throw new TypeError('dynamodb-admin: describeTable requires options.table_name');
    }

    // Reject table names of the wrong type.
    if (typeof options.table_name !== 'string') {
      throw new TypeError('dynamodb-admin: options.table_name must be a string');
    }

  }


};////////////////////////////// Public Functions END //////////////////////////
