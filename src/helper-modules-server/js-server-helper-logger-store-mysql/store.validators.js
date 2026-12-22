// Info: Config validator for helper-logger-store-mysql.

let Lib;
let ERRORS; // eslint-disable-line no-unused-vars

export default function loader (shared_libs, errors) {

  // Bind the shared dependencies for validation.
  Lib = shared_libs;
  ERRORS = errors;

  // Return the configured logging validators.
  return Validators;
};

const Validators = {

  validateConfig: function (config) {

    // Reject a missing or invalid table name.
    if (
      Lib.Utils.isNullOrUndefined(config.TABLE_NAME) ||
      !Lib.Utils.isString(config.TABLE_NAME) ||
      Lib.Utils.isEmptyString(config.TABLE_NAME)
    ) {
      throw new Error('[helper-logger-store-mysql] config.TABLE_NAME is required');
    }

  }

};
