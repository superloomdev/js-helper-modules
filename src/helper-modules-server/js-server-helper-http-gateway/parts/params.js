// Info: Request parameter extraction for helper-http-gateway.
// Reads from the normalized instance.http_request shape (populated by the
// adapter) and builds a clean, typed, validated args object.
//
// Multipart/form-data bodies are NOT supported. Attempts to submit
// multipart bodies will be treated as an unknown content-type and ignored.
// Pass content-type application/json or application/x-www-form-urlencoded
// for POST data.
//
// Singleton: Lib is injected once by the loader. All callers share the same
// Params object. Lib.Utils and Lib.Debug are the only dependencies and do
// not vary per caller. Node.js require cache guarantees the same Params
// object is returned on every subsequent require.
//
// NOTE: Lib.Utils and Lib.Debug are currently factory modules but qualify as
// singletons (stateless, shared identity, no per-caller config). They will
// be converted in a future plan; this file will require no changes when that
// happens because Lib is injected once and the reference updates in place.



// Shared dependencies injected by loader (uniform parts signature)
let Lib;
let CONFIG; // eslint-disable-line no-unused-vars
let ERRORS; // eslint-disable-line no-unused-vars


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Singleton loader. Injects Lib, CONFIG, and ERRORS and returns the
module-scope Params object directly. CONFIG and ERRORS are accepted
for signature uniformity with other parts. They are not consumed today.

@param {Object} shared_libs - Dependency container (Utils, Debug)
@param {Object} config      - Merged module configuration
@param {Object} errors      - Module error catalog

@return {Object} - Public Params interface
*********************************************************************/
export default function loader (shared_libs, config, errors) {

  // Assign to module-scope vars so public and private objects can close over them
  Lib = shared_libs;
  CONFIG = config;
  ERRORS = errors;

  // Return the parameter helpers with their shared dependencies assigned.
  return Params;

};///////////////////////////// Module-Loader END ///////////////////////////////



/////////////////////////// Public Functions START ////////////////////////////
const Params = {

  /********************************************************************
  Build a typed, validated args object from the normalized HTTP request
  data in instance.http_request.

  Each entry in the params array describes one parameter:
  in              {String}   - 'query' | 'body' | 'header' | 'params' | 'fixed'
                                   Source location for value extraction (preferred)
  method          {String}   - 'GET' | 'POST' | 'HEADER' | 'PATH' | 'FIXED'
                                   HTTP verb context; used as source fallback when
                                   `in` is not provided (backward compatibility)
  name            {String}   - Key name in the source location
  rename          {String}   - Output key name in the returned args object
  value           {*}        - Literal value (only for in: 'fixed')
  required        {Boolean}  - true = abort and return [null, false] if missing
  default         {*}        - Value used when param is absent and not required
  is_number       {Boolean}  - Typecast string -> Number
  is_boolean      {Boolean}  - Typecast via Boolean(Number(value))
  is_json         {Boolean}  - JSON.parse the string value
  trim            {Boolean}  - String trim; converts empty string to null
  json_func       {Function} - Transform applied after JSON.parse
  sanitize_func   {Function} - Sanitization function applied to the value
  validate_func   {Function} - Must return true; failure returns [null, false]
  invalidate_func {Function} - Must return falsy; truthy return is forwarded
                                   as the error: [err, false]

  @param {Object}   instance - Per-request instance with http_request populated
  @param {Object[]} params   - Array of parameter descriptor objects

  @return {Array} [null, {Object}]    - On success: [null, args]
  @return {Array} [null, false]       - On required-param failure or validation failure
  @return {Array} [{Object}, false]   - On invalidate_func failure: [err, false]
  *********************************************************************/
  setArgsFromRequest: function (instance, params) {

    // Empty param list - return empty args immediately
    if (Lib.Utils.isNullOrUndefined(params) || Lib.Utils.isEmptyArray(params)) {
      return [null, {}];
    }

    // Initialize argument collection without a validation error.
    let errs = null;
    let args = {};

    // Walk params. Array.prototype.every allows early exit via return false.
    const completed = params.every(function (param) {

      // Treat the parameter as absent until its source yields a value.
      let param_value = null;

      // Resolve source location: prefer `in` key, fall back to `method` for compat
      const source = _Params.resolveSource(param);

      // Extract raw value from the correct source
      if (source === 'query' && param.name in instance.http_request.query) {
        param_value = instance.http_request.query[param.name];
      } else if (source === 'body' && param.name in instance.http_request.body) {
        // Read the named field from the request body.
        param_value = instance.http_request.body[param.name];
      } else if (source === 'header' && param.name in instance.http_request.headers) {
        // Read the named request header.
        param_value = instance.http_request.headers[param.name];
      } else if (source === 'params' && param.name in instance.http_request.params) {
        // Read the named route parameter.
        param_value = instance.http_request.params[param.name];
      } else if (source === 'fixed') {
        // Use the literal value from the descriptor instead of the request.
        param_value = param.value;
      }

      // Log the original value before casting or sanitizing it.
      Lib.Debug.debug('Params raw', param.name + ': ' + param_value);

      // Required check - first pass (before any typecast)
      if (param.required && Lib.Utils.isNullOrUndefined(param_value)) {
        args = false;
        return false;
      }

      // Process value only when it is present
      if (!Lib.Utils.isNullOrUndefined(param_value)) {

        // Trim whitespace (strings only)
        if (param.trim && Lib.Utils.isString(param_value)) {
          param_value = param_value.trim();

          // Treat a string containing only whitespace as absent.
          if (Lib.Utils.isEmptyString(param_value)) {
            param_value = null;
          }
        }

        // Typecast: string -> Number
        if (param.is_number && Lib.Utils.isString(param_value)) {
          param_value = Number(param_value);
        }

        // Typecast: string -> Boolean (via Number intermediate)
        if (param.is_boolean) {
          param_value = Boolean(Number(param_value));
        }

        // Typecast: string -> JSON
        if (param.is_json && Lib.Utils.isString(param_value)) {

          // Decode the text before passing it to any JSON transform.
          try {
            param_value = JSON.parse(param_value);
          } catch {
            // Treat invalid JSON as absent so the required check can reject it.
            param_value = null;

            // Stop extraction if malformed JSON removed a required value.
            if (param.required) {
              args = false;
              return false;
            }
          }
        }

        // JSON transform function
        if (param.is_json && !Lib.Utils.isNullOrUndefined(param.json_func)) {
          param_value = param.json_func(param_value);
        }

        // Sanitization function
        if ('sanitize_func' in param && !Lib.Utils.isNullOrUndefined(param_value)) {
          param_value = param.sanitize_func(param_value);
        }

        // Store the processed value under the output key.
        args[param.rename] = param_value;

      } else {
        // Use default when absent and not required
        args[param.rename] = param.default;
      }

      // Record the processed value before the final validation checks.
      Lib.Debug.debug(
        'Params clean',
        param.name + ': ' + (Lib.Utils.isObject(param_value) ? JSON.stringify(param_value) : String(param_value))
      );

      // Required check - second pass (catches empty-string and null-after-typecast)
      if (param.required && Lib.Utils.isNullOrUndefined(param_value)) {
        args = false;
        return false;
      }

      // Validate function - must return truthy
      if (
        'validate_func' in param &&
          !Lib.Utils.isNullOrUndefined(param_value) &&
          !param.validate_func(param_value)
      ) {
        args = false;
        return false;
      }

      // Invalidate function - must return falsy; truthy return is the error
      if ('invalidate_func' in param && !Lib.Utils.isNullOrUndefined(param_value)) {
        const err = param.invalidate_func(param_value);

        // Stop extraction when the invalidation hook returns an error.
        if (err) {
          // Preserve the error and mark the argument set invalid.
          errs = err;
          args = false;

          // Tell the parameter loop not to process any more descriptors.
          return false;
        }
      }

      // Continue to the next descriptor after this one passes validation.
      return true;

    });

    // Return the failure tuple if the parameter walk did not complete successfully.
    if (!completed || args === false) {
      return [errs, false];
    }

    // Return the complete set of extracted arguments without an error.
    return [null, args];

  }

};
//////////////////////////// Public Functions END ////////////////////////////



/////////////////////////// Private Functions START ///////////////////////////

// Map legacy method values to their new `in` equivalents
const METHOD_TO_SOURCE = Object.freeze({
  'GET'   : 'query',
  'POST'  : 'body',
  'HEADER': 'header',
  'PATH'  : 'params',
  'FIXED' : 'fixed'
});

const _Params = {

  /********************************************************************
  Resolve the source location string for a param descriptor. Prefers
  the `in` key (OpenAPI-aligned). Falls back to translating `method`
  (legacy GET/POST/HEADER/PATH/FIXED) into the equivalent `in` value.

  @param {Object} param - Single parameter descriptor

  @return {String|null} - Resolved source: 'query' | 'body' | 'header' | 'params' | 'fixed' | null
  *********************************************************************/
  resolveSource: function (param) {

    // Prefer explicit `in` key
    if ('in' in param && param.in) {
      return param.in;
    }

    // Fall back to legacy `method` key
    if ('method' in param && param.method) {
      return METHOD_TO_SOURCE[param.method] || null;
    }

    // Report no source when the descriptor specifies neither form.
    return null;

  }

};/////////////////////////// Private Functions END ///////////////////////////
