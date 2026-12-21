// Info: Validators for helper-kv-localstorage.
//
// Receives Lib and ERRORS by injection from the loader.
// Never self-requires the error catalog or data files.
export default function (Lib, ERRORS) { // eslint-disable-line no-unused-vars -- ERRORS kept for cross-module consistency

  // Return the public validators
  return {

    /********************************************************************
    Validate the merged config object. Throws TypeError on programmer
    error.

    @param {Object} CONFIG - Merged configuration
    *********************************************************************/
    validateConfig: function (CONFIG) {

      // NAMESPACE must be a string if provided
      if (!Lib.Utils.isNullOrUndefined(CONFIG.NAMESPACE)) {
        // Refuse a non-string namespace
        if (!Lib.Utils.isString(CONFIG.NAMESPACE)) {
          throw new TypeError('helper-kv-localstorage: NAMESPACE must be a string');
        }
      }

      // STORE must be 'local' or 'session'
      if (CONFIG.STORE !== 'local' && CONFIG.STORE !== 'session') {
        throw new TypeError('helper-kv-localstorage: STORE must be "local" or "session"');
      }

    }

  };

};
