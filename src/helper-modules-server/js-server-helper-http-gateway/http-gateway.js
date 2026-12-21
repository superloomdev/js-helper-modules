// Info: Incoming HTTP gateway for Node.js. Normalizes raw runtime request
// data into a per-request instance object and writes responses back through
// the runtime-specific adapter (API Gateway, Express, ...).
//
// Each loader call returns an independent HttpGateway interface with its own
// Lib, CONFIG, ERRORS, and Validators, bound to one ready-to-use adapter.
// Stateless - no per-instance resources.
//
// Multipart/form-data is NOT supported. Use application/json or
// application/x-www-form-urlencoded for POST bodies.
//
// Runtime adapters are provided by standalone adapter packages. The caller
// passes the chosen ready-to-use adapter object as config.Adapter:
//   import httpGatewayAdapterAwsApigateway from 'helper-http-gateway-adapter-aws-apigateway';
//   Adapter: httpGatewayAdapterAwsApigateway(Lib, {})
//   import httpGatewayAdapterExpress from 'helper-http-gateway-adapter-express';
//   Adapter: httpGatewayAdapterExpress(Lib, {})
//
// Adapter contract (3 methods every adapter must implement):
//   extractRequest(raw_request, raw_context, response_callback)
//   buildResponseEnvelope(status, headers, body)
//   getCountryCode(headers)  -> String | null
//
// Compatibility: Node.js 24+

import CONFIG_DEFAULTS from './http-gateway.config.js';
import ERRORS from './http-gateway.errors.js';
import createValidators from './http-gateway.validators.js';
import createCookies from './parts/cookies.js';
import createUrlParts from './parts/url-parts.js';
import createParams from './parts/params.js';


// Known HTTP status codes for returnHttpStatus
const STATUS_CODES = Object.freeze({
  not_modified: 304,
  bad_request: 400,
  unauthorized: 401,
  not_found: 404,
  invalid_token: 498
});



/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent HttpGateway instance with its
own Lib, CONFIG, ERRORS, and Validators, bound to one adapter. Validates
CONFIG at construction time so misconfiguration fails at startup, not on
first request.

@param {Object} shared_libs - Lib container with Utils, Debug, Instance, Time
@param {Object} config      - Overrides merged over module config defaults
                               Must include: { Adapter: ready-to-use adapter }

@return {Object} - Public HttpGateway interface
*********************************************************************/
export default function loader (shared_libs, config) {

  // Dependencies for this instance
  const Lib = {
    Utils: shared_libs.Utils,
    Debug: shared_libs.Debug,
    Time: shared_libs.Time,
    Instance: shared_libs.Instance
  };

  // Merge overrides over defaults
  const CONFIG = Object.assign(
    {},
    CONFIG_DEFAULTS,
    config || {}
  );

  // Error catalog (frozen, owned by the main module)
  // ERRORS is imported at top level

  // Validators singleton - Lib, ERRORS, and any static data injected here
  const Validators = createValidators(Lib, ERRORS);

  // Validate config immediately so misconfiguration fails at startup
  Validators.validateConfig(CONFIG);

  // Adapter + contract validation
  const adapter = CONFIG.Adapter;
  Validators.validateAdapterContract(adapter);

  // Parts (Cookies, UrlParts, Params)
  const Parts = {
    Cookies: createCookies(Lib, CONFIG, ERRORS),
    UrlParts: createUrlParts(Lib, CONFIG, ERRORS),
    Params: createParams(Lib, CONFIG, ERRORS)
  };

  // Create and return the public interface
  return createInterface(Lib, CONFIG, ERRORS, Validators, Parts, adapter);

};///////////////////////////// Module-Loader END ///////////////////////////////



/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Build the public HttpGateway interface closed over Lib, CONFIG,
ERRORS, Validators, Parts, and adapter.

@param {Object} Lib        - Dependency container
@param {Object} CONFIG     - Merged configuration
@param {Object} ERRORS     - Error catalog
@param {Object} Validators - Validators singleton (used at loader time only)
@param {Object} Parts      - Instantiated parts (Cookies, UrlParts, Params)
@param {Object} adapter    - Instantiated adapter (3-method contract)

@return {Object} - Public HttpGateway interface
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators, Parts, adapter) {

  ////////////////////////////// Public Functions START ////////////////////////
  const HttpGateway = {

    // ~~~~~~~~~~~~~~~~~~~~ Request Lifecycle ~~~~~~~~~~~~~~~~~~~~
    // Initialize and inspect the per-request HTTP state on instance.

    /********************************************************************
    Initialize HTTP request data in instance from raw runtime data.
    Delegates to the configured adapter which normalizes the wire-format.
    Gateway then writes the normalized request data onto instance.

    @param {Object}   instance          - Per-request instance to populate
    @param {Object}   raw_request       - Raw request from runtime (event / req)
    @param {Object}   raw_context       - Runtime execution context (ctx / null)
    @param {Function} response_callback - Runtime response callback (cb / res)

    @return {void}
    *********************************************************************/
    initHttpRequestData: function (instance, raw_request, raw_context, response_callback) {

      // Normalize the runtime request and retain its response handler.
      const normalized = adapter.extractRequest(raw_request, raw_context, response_callback);

      // Expose the normalized HTTP fields to the application.
      instance.http_request = {
        headers: normalized.headers,
        cookies: normalized.cookies,
        query: normalized.query,
        body: normalized.body,
        params: normalized.params,
        method: normalized.method,
        url: normalized.url
      };

      // Keep the runtime response handler separate from request data.
      instance._http_gateway = {
        response_handler: normalized.response_handler
      };

    },


    /********************************************************************
    Return true if the instance was initialized with HTTP request data.

    @param {Object} instance - Per-request instance

    @return {Boolean}
    *********************************************************************/
    isHttpInstance: function (instance) {

      // Report whether the instance has usable HTTP request state.
      return (
        !Lib.Utils.isNullOrUndefined(instance.http_request) &&
        instance.http_request !== false
      );

    },


    // ~~~~~~~~~~~~~~~~~~~~ Parameter Extraction ~~~~~~~~~~~~~~~~~~~~
    // Build typed, validated args from the normalized HTTP request data.

    /********************************************************************
    Build a typed, validated args object from the normalized HTTP request
    data in instance.http_request. See parts/params.js for the full param
    descriptor shape.

    @param {Object}   instance - Per-request instance with http_request populated
    @param {Object[]} params   - Array of parameter descriptor objects

    @return {Array} [null, {Object}]  - On success
    @return {Array} [null, false]     - On required-param or validation failure
    @return {Array} [{Object}, false] - On invalidate_func failure
    *********************************************************************/
    setArgsFromRequest: function (instance, params) {

      // Return the extracted arguments or the parameter validation failure.
      return Parts.Params.setArgsFromRequest(instance, params);

    },


    // ~~~~~~~~~~~~~~~~~~~~ Response Functions ~~~~~~~~~~~~~~~~~~~~
    // Send responses back through the runtime adapter.

    /********************************************************************
    Send an HTTP response back through the runtime callback.
    Merges default headers (Cache-Control, Content-Type) with caller-
    supplied headers, serializes any cookie descriptors into Set-Cookie
    header strings, then fires the response with the body.

    Param order mirrors the HTTP response sequence:
    status -> headers -> cookies -> body

    @param {Object}  instance         - Per-request instance
    @param {Integer} status           - HTTP status code
    @param {Object}  [headers]        - Optional additional response headers
    @param {Object}  [cookies]        - Optional cookie descriptor object
                                    built by buildCookie()
    @param {Object}  [body]           - Optional response body

    @return {Boolean} - Always true
    *********************************************************************/
    returnHttpResponse: function (instance, status, headers, cookies, body) {

      // Default headers
      const final_headers = {
        'Cache-Control': 'max-age=0',
        'Content-Type': 'application/json'
      };

      // Merge caller-supplied headers (they win over defaults)
      if (!Lib.Utils.isNullOrUndefined(headers)) {
        Object.assign(final_headers, headers);
      }

      // Serialize cookie descriptors into Set-Cookie header strings
      if (!Lib.Utils.isNullOrUndefined(cookies)) {

        // Read the client identity for cookie compatibility checks.
        const ua = HttpGateway.getRequestUserAgent(instance);

        // Collect one response header value per cookie.
        const set_cookie_headers = [];

        // Merge attributes and serialize each named cookie.
        Object.keys(cookies).forEach(function (name) {

          // Read the cookie descriptor for this name.
          const c = cookies[name];

          // Apply caller overrides and use the descriptor's lifetime.
          const opts = Object.assign(
            { httpOnly: true, secure: true, sameSite: 'lax', path: '/' },
            c.options,
            { maxAge: c.ttl }
          );

          // Omit SameSite=None for browsers known to mishandle it
          if (opts.sameSite === 'none' && Parts.Cookies.isSameSiteNoneIncompatible(ua)) {
            delete opts.sameSite;
          }

          // Add the serialized cookie using the final attributes.
          set_cookie_headers.push(Parts.Cookies.serialize(name, c.value, opts));

        });

        // Attach the collected cookie headers to the response.
        final_headers['Set-Cookie'] = set_cookie_headers;

      }

      // Build the runtime-specific response from the final headers and body.
      const response = adapter.buildResponseEnvelope(status, final_headers, body);

      // Send the response through the original runtime handler.
      instance._http_gateway.response_handler(null, response);

      // Report that the response was handed off.
      return true;

    },


    /********************************************************************
    Send a body-less HTTP status response back through the runtime callback.

    @param {Object} instance     - Per-request instance
    @param {String} status_name  - One of: 'not_modified' | 'bad_request' |
                               'unauthorized' | 'not_found' | 'invalid_token'

    @return {Boolean} - Always true
    *********************************************************************/
    returnHttpStatus: function (instance, status_name) {

      // Return the result of sending the named status without a body.
      return HttpGateway.returnHttpResponse(instance, STATUS_CODES[status_name]);

    },


    /********************************************************************
    Send a 301 permanent redirect response back through the runtime callback.

    @param {Object} instance  - Per-request instance
    @param {String} location  - Redirect target URI

    @return {Boolean} - Always true
    *********************************************************************/
    returnHttpRedirect: function (instance, location) {

      // Return the result of sending a permanent redirect to the supplied location.
      return HttpGateway.returnHttpResponse(
        instance,
        301,
        { 'Location': location }
      );

    },


    /********************************************************************
    Send a 301 redirect to '/404' back through the runtime callback.

    @param {Object} instance - Per-request instance

    @return {Boolean} - Always true
    *********************************************************************/
    returnHttpRedirect404: function (instance) {

      // Return the result of redirecting the client to the not-found page.
      return HttpGateway.returnHttpRedirect(instance, '/404');

    },


    // ~~~~~~~~~~~~~~~~~~~~ Request Accessors ~~~~~~~~~~~~~~~~~~~~
    // Read transport-level metadata from the normalized request.

    /********************************************************************
    Get the client IP address from the request headers.
    Uses the x-forwarded-for header; returns the first IP in the chain
    (the originating client address).

    @param {Object} instance - Per-request instance

    @return {String} - IP address string, or '' if not available
    *********************************************************************/
    getRequestIPAddress: function (instance) {

      // Read the first forwarded address when the header is present.
      if ('x-forwarded-for' in instance.http_request.headers) {
        return instance.http_request.headers['x-forwarded-for'].split(',', 1)[0].trim();
      }

      // Return an empty address when the request has no forwarded address.
      return '';

    },


    /********************************************************************
    Get the User-Agent string from the request headers.

    @param {Object} instance - Per-request instance

    @return {String} - User-Agent string, or '' if not present
    *********************************************************************/
    getRequestUserAgent: function (instance) {

      // Return the User-Agent header when the client sent it.
      if ('user-agent' in instance.http_request.headers) {
        return instance.http_request.headers['user-agent'];
      }

      // Return an empty user agent when the header is absent.
      return '';

    },


    /********************************************************************
    Get the Origin header from the request.
    Returns the scheme + host (e.g. 'https://api.example.com').

    @param {Object} instance - Per-request instance

    @return {String} - Origin string, or '' if not present
    *********************************************************************/
    getRequestOrigin: function (instance) {

      // Return the Origin header when the request includes it.
      if ('origin' in instance.http_request.headers) {
        return instance.http_request.headers['origin'];
      }

      // Return an empty origin when the header is absent.
      return '';

    },


    /********************************************************************
    Get the viewer country code from the request.
    Availability depends on the adapter - adapters that cannot supply
    this (e.g. Express without a CDN) return null.

    @param {Object} instance - Per-request instance

    @return {String|null} - ISO 3166-1 alpha-2 country code, or null
    *********************************************************************/
    getRequestCountryCode: function (instance) {

      // Return the viewer country when the runtime adapter can determine it.
      return adapter.getCountryCode(instance.http_request.headers);

    },


    /********************************************************************
    Extract the Bearer token from the Authorization header.
    Returns the token string without the 'Bearer ' prefix, or null
    if the header is absent or does not start with 'Bearer '.

    @param {Object} instance - Per-request instance

    @return {String|null} - Token string, or null
    *********************************************************************/
    getBearerToken: function (instance) {

      // Read the Authorization header
      if (!('authorization' in instance.http_request.headers)) {
        return null;
      }

      // Read the supplied value after establishing that the header exists.
      const header = instance.http_request.headers['authorization'];

      // Check for Bearer prefix (case-insensitive per RFC 6750)
      // Minimum 8 chars: "Bearer " (7) + at least 1 char token
      if (!Lib.Utils.isString(header) || !Lib.Utils.validateString(header, 8)) {
        return null;
      }

      // Reject authorization schemes other than Bearer.
      if (header.slice(0, 7).toLowerCase() !== 'bearer ') {
        return null;
      }

      // Return the token portion after 'Bearer '
      const token = header.slice(7);

      // Return the token or null if there is no token left.
      return token || null;

    },


    /********************************************************************
    Return true if the request is a CORS preflight (OPTIONS + Origin).
    A preflight request is an HTTP OPTIONS request with an Origin header,
    sent by browsers before cross-origin requests.

    @param {Object} instance - Per-request instance

    @return {Boolean}
    *********************************************************************/
    isPreflightRequest: function (instance) {

      // Report preflight only for an OPTIONS request with an Origin header.
      return (
        instance.http_request.method === 'OPTIONS' &&
        'origin' in instance.http_request.headers
      );

    },


    // ~~~~~~~~~~~~~~~~~~~~ Cookie Builder ~~~~~~~~~~~~~~~~~~~~
    // Construct cookie descriptors for serialization at the gateway boundary.

    /********************************************************************
    Build a cookie descriptor object (or add to an existing one).
    The descriptor is a plain object keyed by cookie name. Pass it as
    the 4th argument (cookies) to returnHttpResponse for serialization.

    Cookie name is used as the key, so a second call with the same name
    overwrites the first (natural dedup / override).

    ttl = 0  means expire/clear the cookie immediately (Max-Age=0).
    ttl > 0  sets a persistent cookie that expires after that many seconds.

    @param {Object|null} existing    - Previous buildCookie result to append
                                   to, or null to start a fresh object
    @param {String}      name        - Cookie name
    @param {String}      value       - Cookie value ('' to clear)
    @param {Number}      ttl         - Lifetime in seconds (0 = expire now)
    @param {Object}      [options]   - Optional attribute overrides
    @param {Boolean}     [options.httpOnly]  - Default: true
    @param {Boolean}     [options.secure]    - Default: true
    @param {String}      [options.sameSite]  - Default: 'lax'
    @param {String}      [options.path]      - Default: '/'
    @param {String}      [options.domain]    - Default: unset

    @return {Object} - Cookie descriptor object
    *********************************************************************/
    buildCookie: function (existing, name, value, ttl, options) {

      // Copy existing descriptors so adding a cookie does not mutate the input.
      const descriptor = Lib.Utils.isNullOrUndefined(existing) ? {} : Object.assign({}, existing);

      // Add or replace the descriptor for this cookie name.
      descriptor[name] = {
        value: value,
        ttl: ttl,
        options: options || {}
      };

      // Return the updated set of cookie descriptors.
      return descriptor;

    },


    // ~~~~~~~~~~~~~~~~~~~~ Utilities ~~~~~~~~~~~~~~~~~~~~
    // General-purpose HTTP helpers.

    /********************************************************************
    Format a Unix timestamp (seconds) as an HTTP-date string.
    If no date is provided the current time is used.

    Format: "Day, DD Mon YYYY HH:MM:SS GMT"
    Example: "Wed, 21 Oct 2015 07:28:00 GMT"

    @param {Number} [timestamp_seconds] - Unix timestamp (seconds). Optional.

    @return {String} - HTTP-date formatted string
    *********************************************************************/
    getHttpTime: function (timestamp_seconds) {

      // Format the supplied timestamp when the caller provides one.
      if (!Lib.Utils.isNullOrUndefined(timestamp_seconds)) {
        return Lib.Time.formatUnixtimeToUtcString(timestamp_seconds);
      }

      // Return the current time as an HTTP date when no timestamp was supplied.
      return Lib.Time.formatUnixtimeToUtcString(Lib.Utils.getUnixTime());

    },


    /********************************************************************
    Extract the component parts of a URL.

    @param {String} url - Full URL string to parse

    @return {Object} - { sub_domain, domain, domain_without_tld, tld,
                     hostname, is_ip }
    *********************************************************************/
    getUrlParts: function (url) {

      // Return the host and domain components extracted from the URL.
      return Parts.UrlParts.getUrlParts(url);

    }

  };////////////////////////////// Public Functions END ////////////////////////

  // Return the gateway interface bound to the configured adapter.
  return HttpGateway;

};///////////////////////////// createInterface END /////////////////////////////
