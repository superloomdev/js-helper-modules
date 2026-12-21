// Info: All validators for helper-auth. Three concerns in one place:
//   1. Config validators         - called once at construction time, take CONFIG
//      as a parameter, throw Error on misconfiguration.
//   2. Store contract validators - called once at construction time after store
//      instantiation, take store as a parameter, throw Error on missing methods.
//   3. Options validators        - called per request, take caller options as a
//      parameter, throw TypeError on programmer errors.
//
// Singleton: Lib is injected once by the loader. Public and private objects
// are declared at module scope - Node.js require cache guarantees the same
// reference is returned on every subsequent require. No factory needed.



// Shared dependency injected by loader
let Lib;

// Allowed enum values for per-call option validation
const PLATFORM_VALUES = ['web', 'ios', 'android', 'macos', 'windows', 'linux', 'other'];
const FORM_FACTOR_VALUES = ['mobile', 'tablet', 'desktop', 'tv', 'watch', 'other'];


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Singleton loader. Injects Lib and ERRORS, returns the module-scope
Validators object. Takes Lib and ERRORS - no CONFIG - because validators
run before CONFIG is validated.

@param {Object} shared_libs - Dependency container (Utils)
@param {Object} errors - Error catalog for this module

@return {Object} - Public Validators interface
*********************************************************************/
export default function loader (shared_libs, errors) { // eslint-disable-line no-unused-vars

  // Inject shared dependency
  Lib = shared_libs;

  // Return the validators after assigning the shared utilities.
  return Validators;

};///////////////////////////// Module-Loader END ///////////////////////////////



////////////////////////////// Public Functions START ////////////////////////
const Validators = {


  // ~~~~~~~~~~~~~~~~~~~~ Config Validators ~~~~~~~~~~~~~~~~~~~~
  // Called once at construction time from the auth.js loader.
  // Take CONFIG as a parameter (not closed over) so they remain
  // testable in isolation. Throw Error (not TypeError) because
  // misconfiguration is a setup error, not a programmer call error.

  /********************************************************************
  Validate the merged CONFIG. Throws on every missing-required
  violation so the loader fails before serving a single request.

  @param {Object} CONFIG - Merged module configuration

  @return {void}
  *********************************************************************/
  validateConfig: function (CONFIG) {

    // Store must be a ready-to-use store object with required methods
    if (
      Lib.Utils.isNullOrUndefined(CONFIG.Store) ||
      !Lib.Utils.isObject(CONFIG.Store)
    ) {
      throw new Error('[helper-auth] CONFIG.Store must be a ready-to-use store object from an adapter (e.g. import authStoreSqlite from "helper-auth-store-sqlite"; const Store = authStoreSqlite({...}))');
    }

    // ACTOR_TYPE is required and must be a non-empty string
    if (
      Lib.Utils.isNullOrUndefined(CONFIG.ACTOR_TYPE) ||
      !Lib.Utils.isString(CONFIG.ACTOR_TYPE) ||
      Lib.Utils.isEmptyString(CONFIG.ACTOR_TYPE)
    ) {
      throw new Error('[helper-auth] CONFIG.ACTOR_TYPE is required (non-empty string)');
    }

    // TTL_SECONDS must be a positive integer
    if (
      !Lib.Utils.isNumber(CONFIG.TTL_SECONDS) ||
      !Lib.Utils.isInteger(CONFIG.TTL_SECONDS) ||
      CONFIG.TTL_SECONDS <= 0
    ) {
      throw new Error('[helper-auth] CONFIG.TTL_SECONDS must be a positive integer');
    }

    // LAST_ACTIVE_UPDATE_INTERVAL_SECONDS must be a non-negative integer
    if (
      !Lib.Utils.isNumber(CONFIG.LAST_ACTIVE_UPDATE_INTERVAL_SECONDS) ||
      !Lib.Utils.isInteger(CONFIG.LAST_ACTIVE_UPDATE_INTERVAL_SECONDS) ||
      CONFIG.LAST_ACTIVE_UPDATE_INTERVAL_SECONDS < 0
    ) {
      throw new Error('[helper-auth] CONFIG.LAST_ACTIVE_UPDATE_INTERVAL_SECONDS must be a non-negative integer');
    }

    // LIMITS object required with proper shape
    if (Lib.Utils.isNullOrUndefined(CONFIG.LIMITS) || !Lib.Utils.isObject(CONFIG.LIMITS)) {
      throw new Error('[helper-auth] CONFIG.LIMITS is required (plain object)');
    }

    // Reject a total session cap that is not a positive integer.
    if (
      !Lib.Utils.isNumber(CONFIG.LIMITS.TOTAL_MAX) ||
      !Lib.Utils.isInteger(CONFIG.LIMITS.TOTAL_MAX) ||
      CONFIG.LIMITS.TOTAL_MAX <= 0
    ) {
      throw new Error('[helper-auth] CONFIG.LIMITS.TOTAL_MAX must be a positive integer');
    }

    // Require an explicit Boolean eviction policy.
    if (!Lib.Utils.isBoolean(CONFIG.LIMITS.EVICT_OLDEST_ON_LIMIT)) {
      throw new Error('[helper-auth] CONFIG.LIMITS.EVICT_OLDEST_ON_LIMIT must be a boolean');
    }

    // JWT mode: when enabled, signing key + issuer + audience are mandatory.
    // The signing key must be at least 32 bytes long so an HS256 HMAC
    // has a full security margin.
    if (CONFIG.ENABLE_JWT === true) {

      // Require JWT settings when token mode is enabled.
      if (Lib.Utils.isNullOrUndefined(CONFIG.JWT) || !Lib.Utils.isObject(CONFIG.JWT)) {
        throw new Error('[helper-auth] CONFIG.JWT must be a plain object when ENABLE_JWT is true');
      }

      // Require the configured signing key to meet the minimum length.
      if (
        Lib.Utils.isNullOrUndefined(CONFIG.JWT.signing_key) ||
        !Lib.Utils.isString(CONFIG.JWT.signing_key) ||
        CONFIG.JWT.signing_key.length < 32
      ) {
        throw new Error('[helper-auth] CONFIG.JWT.signing_key must be a string of at least 32 chars when ENABLE_JWT is true');
      }

      // Require an issuer to identify tokens minted by this deployment.
      if (
        Lib.Utils.isNullOrUndefined(CONFIG.JWT.issuer) ||
        !Lib.Utils.isString(CONFIG.JWT.issuer) ||
        Lib.Utils.isEmptyString(CONFIG.JWT.issuer)
      ) {
        throw new Error('[helper-auth] CONFIG.JWT.issuer is required (non-empty string) when ENABLE_JWT is true');
      }

      // Require an audience for the issued tokens.
      if (
        Lib.Utils.isNullOrUndefined(CONFIG.JWT.audience) ||
        !Lib.Utils.isString(CONFIG.JWT.audience) ||
        Lib.Utils.isEmptyString(CONFIG.JWT.audience)
      ) {
        throw new Error('[helper-auth] CONFIG.JWT.audience is required (non-empty string) when ENABLE_JWT is true');
      }

      // Require a positive whole-second access token lifetime.
      if (
        !Lib.Utils.isNumber(CONFIG.JWT.access_token_ttl_seconds) ||
        !Lib.Utils.isInteger(CONFIG.JWT.access_token_ttl_seconds) ||
        CONFIG.JWT.access_token_ttl_seconds <= 0
      ) {
        throw new Error('[helper-auth] CONFIG.JWT.access_token_ttl_seconds must be a positive integer when ENABLE_JWT is true');
      }

      // Require a positive whole-second refresh token lifetime.
      if (
        !Lib.Utils.isNumber(CONFIG.JWT.refresh_token_ttl_seconds) ||
        !Lib.Utils.isInteger(CONFIG.JWT.refresh_token_ttl_seconds) ||
        CONFIG.JWT.refresh_token_ttl_seconds <= 0
      ) {
        throw new Error('[helper-auth] CONFIG.JWT.refresh_token_ttl_seconds must be a positive integer when ENABLE_JWT is true');
      }

    }

  },


  // ~~~~~~~~~~~~~~~~~~~~ Store Contract Validators ~~~~~~~~~~~~~~~~~~~~
  // Called once at construction time from the auth.js loader, immediately
  // after the store has been instantiated. Validates the returned store
  // object exposes the required method contract. Throw Error - a missing
  // store method is a setup error.

  /********************************************************************
  Validate that an instantiated store exposes the required method
  contract. Throws at startup when any method is missing so runtime
  requests never hit a partially-implemented store.

  @param {Object} store - Instantiated store object

  @return {void}
  *********************************************************************/
  validateStoreContract: function (store) {

    // List the store operations needed for the session lifecycle.
    const required = [
      'getSession',
      'setSession',
      'listSessionsByActor',
      'deleteSession',
      'deleteSessions',
      'updateSessionActivity'
    ];

    // Validate each required operation before the store accepts requests.
    required.forEach(function (name) {

      // Reject a missing or non-callable store method.
      if (Lib.Utils.isNullOrUndefined(store[name]) || !Lib.Utils.isFunction(store[name])) {
        throw new Error(
          '[helper-auth] Invalid store contract: missing method `' + name + '`'
        );
      }

    });

  },


  // ~~~~~~~~~~~~~~~~~~~~ Options Validators ~~~~~~~~~~~~~~~~~~~~
  // Called per request from public functions in auth.js.
  // Take caller-supplied options as a parameter.
  // Throw TypeError - bad arguments mean the caller's code is wrong.

  /********************************************************************
  Shape check for createSession options.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateCreateSessionOptions: function (options) {

    // Require a valid options object before checking individual fields
    _Validators.assertOptionsObject(options, 'createSession');

    // Required identity fields
    _Validators.assertNonEmptyString(options.tenant_id, 'tenant_id', 'createSession');
    _Validators.assertNonEmptyString(options.actor_id, 'actor_id', 'createSession');

    // Separator-character constraints (plan 0042): createSession is the only
    // function that mints wire auth_id and composite store keys from a
    // project-supplied actor_id. Catching reserved chars here - before any
    // store I/O - prevents orphaned session writes.
    _Validators.assertNoWireSeparators(options.actor_id, 'actor_id', 'createSession');
    _Validators.assertNoHashSeparator(options.tenant_id, 'tenant_id', 'createSession');

    // install_platform and install_form_factor are required and enumerated
    _Validators.assertEnum(options.install_platform, PLATFORM_VALUES, 'install_platform', 'createSession');
    _Validators.assertEnum(options.install_form_factor, FORM_FACTOR_VALUES, 'install_form_factor', 'createSession');

    // install_id is optional but if present must be non-empty string
    if (!Lib.Utils.isNullOrUndefined(options.install_id)) {
      _Validators.assertNonEmptyString(options.install_id, 'install_id', 'createSession');
    }

    // Each client_* field is independently optional - type only checked when present
    _Validators.assertOptionalString(options.client_name, 'client_name', 'createSession');
    _Validators.assertOptionalString(options.client_version, 'client_version', 'createSession');
    _Validators.assertOptionalBoolean(options.client_is_browser, 'client_is_browser', 'createSession');
    _Validators.assertOptionalString(options.client_os_name, 'client_os_name', 'createSession');
    _Validators.assertOptionalString(options.client_os_version, 'client_os_version', 'createSession');
    _Validators.assertOptionalInteger(options.client_screen_w, 'client_screen_w', 'createSession');
    _Validators.assertOptionalInteger(options.client_screen_h, 'client_screen_h', 'createSession');
    _Validators.assertOptionalString(options.client_ip_address, 'client_ip_address', 'createSession');
    _Validators.assertOptionalString(options.client_user_agent, 'client_user_agent', 'createSession');

    // custom_data is optional but must be a plain object when present
    if (!Lib.Utils.isNullOrUndefined(options.custom_data)) {

      // Reject non-object values (arrays, strings, etc.)
      if (!Lib.Utils.isObject(options.custom_data)) {
        throw new TypeError('[helper-auth] createSession options.custom_data must be a plain object');
      }

    }

    // claims is optional but must be a plain JSON-serializable object when present.
    // The claims are nested under the 'slc' key in the JWT payload so they
    // can never shadow a registered claim. The key 'slc' itself is rejected
    // to prevent double-nesting.
    if (!Lib.Utils.isNullOrUndefined(options.claims)) {

      // Reject non-object values (arrays, strings, etc.)
      if (!Lib.Utils.isObject(options.claims)) {
        throw new TypeError('[helper-auth] createSession options.claims must be a plain object');
      }

      // Reject if the caller tries to nest 'slc' inside claims
      if (Object.prototype.hasOwnProperty.call(options.claims, 'slc')) {
        throw new TypeError('[helper-auth] createSession options.claims must not contain the key "slc" (reserved for claims nesting)');
      }

    }

  },


  /********************************************************************
  Shape check for verifySession options. Either auth_id is supplied
  explicitly, or the caller leaves both auth_id and parsed parts unset
  and the module reads from instance headers/cookies via token-source.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateVerifySessionOptions: function (options) {

    // verifySession options is allowed to be empty - everything will
    // be read from instance via token-source. We just guard against
    // wrong types when keys are present.

    // Allow null/undefined - caller is relying on token-source
    if (Lib.Utils.isNullOrUndefined(options)) {
      return;
    }

    // Reject non-object values when options is provided
    if (!Lib.Utils.isObject(options)) {
      throw new TypeError('[helper-auth] verifySession options must be a plain object');
    }

    // auth_id explicitly supplied - must be a non-empty string
    if (!Lib.Utils.isNullOrUndefined(options.auth_id)) {
      _Validators.assertNonEmptyString(options.auth_id, 'auth_id', 'verifySession');
    }

  },


  /********************************************************************
  Shape check for removeSession options.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateRemoveSessionOptions: function (options) {

    // Require a valid options object before checking individual fields
    _Validators.assertOptionsObject(options, 'removeSession');

    // Required identity fields
    _Validators.assertNonEmptyString(options.tenant_id, 'tenant_id', 'removeSession');
    _Validators.assertNonEmptyString(options.actor_id, 'actor_id', 'removeSession');
    _Validators.assertNonEmptyString(options.token_key, 'token_key', 'removeSession');

  },


  /********************************************************************
  Shape check for removeOtherSessions options.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateRemoveOtherSessionsOptions: function (options) {

    // Require a valid options object before checking individual fields
    _Validators.assertOptionsObject(options, 'removeOtherSessions');

    // Required identity fields
    _Validators.assertNonEmptyString(options.tenant_id, 'tenant_id', 'removeOtherSessions');
    _Validators.assertNonEmptyString(options.actor_id, 'actor_id', 'removeOtherSessions');
    _Validators.assertNonEmptyString(options.keep_token_key, 'keep_token_key', 'removeOtherSessions');

  },


  /********************************************************************
  Shape check for removeAllSessions / listSessions / countSessions
  options (all share the same minimal shape).

  @param {Object} options - Caller-provided options object
  @param {String} fn_name - The public function name for error messages

  @return {void}
  *********************************************************************/
  validateActorScopedOptions: function (options, fn_name) {

    // Require a valid options object before checking individual fields
    _Validators.assertOptionsObject(options, fn_name);

    // Required identity fields
    _Validators.assertNonEmptyString(options.tenant_id, 'tenant_id', fn_name);
    _Validators.assertNonEmptyString(options.actor_id, 'actor_id', fn_name);

  },


  /********************************************************************
  Shape check for attachDeviceToSession options.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateAttachDeviceOptions: function (options) {

    // Require a valid options object before checking individual fields
    _Validators.assertOptionsObject(options, 'attachDeviceToSession');

    // Required identity and push fields
    _Validators.assertNonEmptyString(options.tenant_id, 'tenant_id', 'attachDeviceToSession');
    _Validators.assertNonEmptyString(options.actor_id, 'actor_id', 'attachDeviceToSession');
    _Validators.assertNonEmptyString(options.token_key, 'token_key', 'attachDeviceToSession');
    _Validators.assertNonEmptyString(options.push_provider, 'push_provider', 'attachDeviceToSession');
    _Validators.assertNonEmptyString(options.push_token, 'push_token', 'attachDeviceToSession');

  },


  /********************************************************************
  Shape check for detachDeviceFromSession options.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateDetachDeviceOptions: function (options) {

    // Require a valid options object before checking individual fields
    _Validators.assertOptionsObject(options, 'detachDeviceFromSession');

    // Required identity fields
    _Validators.assertNonEmptyString(options.tenant_id, 'tenant_id', 'detachDeviceFromSession');
    _Validators.assertNonEmptyString(options.actor_id, 'actor_id', 'detachDeviceFromSession');
    _Validators.assertNonEmptyString(options.token_key, 'token_key', 'detachDeviceFromSession');

  },


  /********************************************************************
  Shape check for refreshSessionJwt options.

  @param {Object} options - Caller-provided options object

  @return {void}
  *********************************************************************/
  validateRefreshSessionJwtOptions: function (options) {

    // Require a valid options object before checking individual fields
    _Validators.assertOptionsObject(options, 'refreshSessionJwt');

    // Required fields for refresh token exchange
    _Validators.assertNonEmptyString(options.tenant_id, 'tenant_id', 'refreshSessionJwt');
    _Validators.assertNonEmptyString(options.refresh_token, 'refresh_token', 'refreshSessionJwt');

  }

};////////////////////////////// Public Functions END ////////////////////////



///////////////////////////// Private Functions START ////////////////////////
const _Validators = {


  /********************************************************************
  Throw TypeError if options is missing or not a plain object.

  @param {*}      options - The options argument
  @param {String} fn_name - Public function name for error message

  @return {void}
  *********************************************************************/
  assertOptionsObject: function (options, fn_name) {

    // Throw if options was not passed at all
    if (Lib.Utils.isNullOrUndefined(options)) {
      throw new TypeError('[helper-auth] ' + fn_name + ' options object is required');
    }

    // Throw if options is not a plain object
    if (!Lib.Utils.isObject(options)) {
      throw new TypeError('[helper-auth] ' + fn_name + ' options must be a plain object');
    }

  },


  /********************************************************************
  Throw TypeError if value is not a non-empty string.

  @param {*}      value   - Value to check
  @param {String} field   - Field name
  @param {String} fn_name - Public function name

  @return {void}
  *********************************************************************/
  assertNonEmptyString: function (value, field, fn_name) {

    // Throw if the value is absent, non-string, or empty
    if (
      Lib.Utils.isNullOrUndefined(value) ||
      !Lib.Utils.isString(value) ||
      Lib.Utils.isEmptyString(value)
    ) {
      throw new TypeError('[helper-auth] ' + fn_name + ' options.' + field + ' must be a non-empty string');
    }

  },


  /********************************************************************
  Throw TypeError if value is present and not a string.
  null/undefined is allowed (field is optional).

  @param {*}      value   - Value to check
  @param {String} field   - Field name
  @param {String} fn_name - Public function name

  @return {void}
  *********************************************************************/
  assertOptionalString: function (value, field, fn_name) {

    // Allow null/undefined - field is optional
    if (Lib.Utils.isNullOrUndefined(value)) {
      return;
    }

    // Throw if a non-null value is not a string
    if (!Lib.Utils.isString(value)) {
      throw new TypeError('[helper-auth] ' + fn_name + ' options.' + field + ' must be a string when provided');
    }

  },


  /********************************************************************
  Throw TypeError if value is present and not a boolean.
  null/undefined is allowed (field is optional).

  @param {*}      value   - Value to check
  @param {String} field   - Field name
  @param {String} fn_name - Public function name

  @return {void}
  *********************************************************************/
  assertOptionalBoolean: function (value, field, fn_name) {

    // Allow null/undefined - field is optional
    if (Lib.Utils.isNullOrUndefined(value)) {
      return;
    }

    // Throw if a non-null value is not a boolean
    if (!Lib.Utils.isBoolean(value)) {
      throw new TypeError('[helper-auth] ' + fn_name + ' options.' + field + ' must be a boolean when provided');
    }

  },


  /********************************************************************
  Throw TypeError if value is present and not an integer.
  null/undefined is allowed (field is optional).

  @param {*}      value   - Value to check
  @param {String} field   - Field name
  @param {String} fn_name - Public function name

  @return {void}
  *********************************************************************/
  assertOptionalInteger: function (value, field, fn_name) {

    // Allow null/undefined - field is optional
    if (Lib.Utils.isNullOrUndefined(value)) {
      return;
    }

    // Throw if a non-null value is not an integer
    if (!Lib.Utils.isNumber(value) || !Lib.Utils.isInteger(value)) {
      throw new TypeError('[helper-auth] ' + fn_name + ' options.' + field + ' must be an integer when provided');
    }

  },


  /********************************************************************
  Throw TypeError if value is not one of the allowed enum values.

  @param {*}        value   - Value to check
  @param {String[]} allowed - Allowed values
  @param {String}   field   - Field name
  @param {String}   fn_name - Public function name

  @return {void}
  *********************************************************************/
  assertEnum: function (value, allowed, field, fn_name) {

    // Throw if the value is absent, non-string, or not in the allowed list
    if (
      Lib.Utils.isNullOrUndefined(value) ||
      !Lib.Utils.isString(value) ||
      allowed.indexOf(value) === -1
    ) {
      throw new TypeError(
        '[helper-auth] ' + fn_name + ' options.' + field +
        ' must be one of: ' + allowed.join(', ')
      );
    }

  },


  /********************************************************************
  Throw TypeError if value contains the '\u001F' (ASCII Unit Separator)
  composite-key separator. Used for actor_id which enters the composite
  store key. The '-' wire-format separator is no longer forbidden in
  actor_id because parseAuthId uses fixed-width right-anchored parsing.
  The '\u001F' constraint is vacuous in practice (the character is
  non-printable and cannot appear in any human-readable identifier) but
  is enforced as belt-and-braces.

  @param {String} value   - Value to check (already validated as non-empty string)
  @param {String} field   - Field name
  @param {String} fn_name - Public function name

  @return {void}
  *********************************************************************/
  assertNoWireSeparators: function (value, field, fn_name) {

    // Reject '\u001F' (composite store key separator)
    if (value.indexOf('\u001F') !== -1) {
      throw new TypeError(
        '[helper-auth] ' + fn_name + ' options.' + field +
        ' must not contain "\\u001F" (reserved composite-key separator)'
      );
    }

  },


  /********************************************************************
  Throw TypeError if value contains the '\u001F' (ASCII Unit Separator)
  composite-key separator. Used for tenant_id which enters the composite
  store key but NOT the wire auth_id (so '-' is allowed). The constraint
  is vacuous in practice (the character is non-printable and cannot
  appear in any human-readable identifier) but is enforced as
  belt-and-braces.

  @param {String} value   - Value to check (already validated as non-empty string)
  @param {String} field   - Field name
  @param {String} fn_name - Public function name

  @return {void}
  *********************************************************************/
  assertNoHashSeparator: function (value, field, fn_name) {

    // Reject '\u001F' (composite store key separator)
    if (value.indexOf('\u001F') !== -1) {
      throw new TypeError(
        '[helper-auth] ' + fn_name + ' options.' + field +
        ' must not contain "\\u001F" (reserved composite-key separator)'
      );
    }

  }


};///////////////////////////// Private Functions END ////////////////////////
