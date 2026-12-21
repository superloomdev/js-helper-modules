// Info: Outgoing HTTP client for Node.js. Native `fetch` wrapper with auth support and normalized response shape.
// Server-only: uses Node.js 24+ built-in `fetch`, `AbortSignal.timeout`, `URL`, `URLSearchParams`, `Buffer`. No runtime dependencies.
//
// Factory pattern: each loader call returns an independent Http interface
// with its own Lib, CONFIG, ERRORS, and Validators. Stateless - no per-instance
// resources.
import CONFIG_DEFAULTS from './http.config.js';
import ERRORS from './http.errors.js';
import createValidators from './http.validators.js';



/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent instance with its own
Lib, CONFIG, ERRORS, and Validators.

@param {Object} shared_libs - Lib container with Utils and Debug
@param {Object} config - Overrides merged over module config defaults

@return {Object} - Public interface for this module
*********************************************************************/
export default function loader (shared_libs, config) {

  // Dependencies for this instance
  const Lib = {
    Utils: shared_libs.Utils,
    Debug: shared_libs.Debug
  };

  // Merge overrides over defaults
  const CONFIG = Object.assign(
    {},
    CONFIG_DEFAULTS,
    config || {}
  );

  // Validators module (singleton, initialized with Lib, ERRORS)
  const Validators = createValidators(Lib, ERRORS);

  // Validate config immediately so misconfiguration fails at startup
  Validators.validateConfig(CONFIG);

  // Create and return the public interface
  return createInterface(Lib, CONFIG, ERRORS, Validators);

};///////////////////////////// Module-Loader END ///////////////////////////////



/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Builds the public interface for one instance. Public and private
functions close over the provided Lib, CONFIG, ERRORS, and Validators.

@param {Object} Lib - Dependency container (Utils, Debug)
@param {Object} CONFIG - Merged configuration for this instance
@param {Object} ERRORS - Error catalog for this module
@param {Object} Validators - Validators singleton (used at loader time only)

@return {Object} - Public interface for this module
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators) { // eslint-disable-line no-unused-vars

  ///////////////////////////Public Functions START//////////////////////////////
  const Http = {

    // ~~~~~~~~~~~~~~~~~~~~ Core ~~~~~~~~~~~~~~~~~~~~
    // Primary HTTP function that all convenience methods wrap.
    // Handles auth, timeouts, content-type encoding, and response normalization.

    /********************************************************************
    Send HTTP request and return normalized JSON response.
    Supports GET, POST, PUT, DELETE, PATCH with various content types.

    @param {String} url - Full URL (with protocol)
    @param {String} method - HTTP method ('GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH')
    @param {Object} [params] - (Optional) Request parameters (query for GET/DELETE, body for POST/PUT/PATCH)
    @param {String} [content_type] - (Optional) 'json' | 'urlencoded' | 'multipart'. Default: 'urlencoded'
    @param {Object} [options] - (Optional) Additional options
    @param {Integer} [options.timeout] - Override default timeout (seconds)
    @param {Object} [options.headers] - Additional headers to send
    @param {Object} [options.auth] - Authentication data
    @param {String} [options.auth.bearer_token] - Bearer token for authorization
    @param {Object} [options.auth.basic] - Basic auth credentials { username, password }

    @return {Promise<Object>} - Normalized response object
    @return {Boolean} .success - true if request succeeded (2xx status)
    @return {Integer} .status - HTTP response code (0 for network errors)
    @return {Object} .headers - Response headers (lowercase keys)
    @return {Object|String|null} .data - Response body (parsed JSON or raw text)
    @return {Object|null} .error - Error details if success is false
    *********************************************************************/
    fetchJSON: async function (url, method, params, content_type, options) {

      // Supply default options when the caller omits them.
      options = options || {};

      // Return the normalized result from the shared request path.
      return await _Http.fetch(
        url,
        method,
        params,
        content_type,
        options.timeout,
        options.headers,
        options.auth
      );

    },


    // ~~~~~~~~~~~~~~~~~~~~ Convenience Methods ~~~~~~~~~~~~~~~~~~~~
    // HTTP verb wrappers that delegate to fetchJSON with appropriate defaults.

    /********************************************************************
    Send HTTP GET request and return normalized JSON response.

    @param {String} url - Full URL
    @param {Object} [params] - (Optional) Query parameters
    @param {Object} [options] - (Optional) Request options (timeout, headers, auth)

    @return {Promise<Object>} - { success, status, headers, data, error }
    *********************************************************************/
    get: async function (url, params, options) {

      // Return the result of retrieving the URL with the supplied query parameters.
      return await Http.fetchJSON(url, 'GET', params, 'urlencoded', options);

    },


    /********************************************************************
    Send HTTP POST request with JSON body.

    @param {String} url - Full URL
    @param {Object} [params] - (Optional) Request body
    @param {Object} [options] - (Optional) Request options (timeout, headers, auth)

    @return {Promise<Object>} - { success, status, headers, data, error }
    *********************************************************************/
    post: async function (url, params, options) {

      // Return the result of submitting the JSON payload.
      return await Http.fetchJSON(url, 'POST', params, 'json', options);

    },


    /********************************************************************
    Send HTTP POST request with url-encoded body.

    @param {String} url - Full URL
    @param {Object} [params] - (Optional) Request body
    @param {Object} [options] - (Optional) Request options (timeout, headers, auth)

    @return {Promise<Object>} - { success, status, headers, data, error }
    *********************************************************************/
    postForm: async function (url, params, options) {

      // Return the result of submitting the URL-encoded form.
      return await Http.fetchJSON(url, 'POST', params, 'urlencoded', options);

    },


    /********************************************************************
    Send HTTP PUT request with JSON body.

    @param {String} url - Full URL
    @param {Object} [params] - (Optional) Request body
    @param {Object} [options] - (Optional) Request options (timeout, headers, auth)

    @return {Promise<Object>} - { success, status, headers, data, error }
    *********************************************************************/
    put: async function (url, params, options) {

      // Return the result of replacing the resource with the JSON payload.
      return await Http.fetchJSON(url, 'PUT', params, 'json', options);

    },


    /********************************************************************
    Send HTTP DELETE request.

    @param {String} url - Full URL
    @param {Object} [params] - (Optional) Query parameters
    @param {Object} [options] - (Optional) Request options (timeout, headers, auth)

    @return {Promise<Object>} - { success, status, headers, data, error }
    *********************************************************************/
    delete: async function (url, params, options) {

      // Return the result of deleting the resource with any query parameters.
      return await Http.fetchJSON(url, 'DELETE', params, 'urlencoded', options);

    },


    /********************************************************************
    Send HTTP PATCH request with JSON body.

    @param {String} url - Full URL
    @param {Object} [params] - (Optional) Request body
    @param {Object} [options] - (Optional) Request options (timeout, headers, auth)

    @return {Promise<Object>} - { success, status, headers, data, error }
    *********************************************************************/
    patch: async function (url, params, options) {

      // Return the result of applying the partial JSON update.
      return await Http.fetchJSON(url, 'PATCH', params, 'json', options);

    }

  };///////////////////////////Public Functions END//////////////////////////////



  //////////////////////////Private Functions START/////////////////////////////
  const _Http = {

    /********************************************************************
    Internal fetch implementation using Node.js built-in global `fetch`.

    @param {String} url - Full URL
    @param {String} method - HTTP method
    @param {Object} params - Request parameters
    @param {String} content_type - 'json' | 'urlencoded' | 'multipart'
    @param {Integer} timeout - Override timeout (seconds)
    @param {Object} headers - Additional headers
    @param {Object} auth - Authentication data { bearer_token } or { basic: { username, password } }

    @return {Promise<Object>} - { success, status, headers, data, error }
    *********************************************************************/
    fetch: async function (url, method, params, content_type, timeout, headers, auth) {

      // Start performance timer
      const start_ms = Lib.Utils.getUnixTimeInMilliSeconds();

      // Build headers with framework defaults (caller overrides below)
      const request_headers = {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': CONFIG.USER_AGENT
      };

      // Determine effective timeout in milliseconds
      const timeout_ms = (timeout || CONFIG.TIMEOUT) * 1000;

      // Apply authentication headers
      if (auth && !Lib.Utils.isEmpty(auth.bearer_token)) {
        request_headers['Authorization'] = 'Bearer ' + auth.bearer_token;
      } else if (auth && auth.basic && !Lib.Utils.isEmpty(auth.basic.username)) {
        // Use basic credentials when no bearer token is supplied.
        const credentials = auth.basic.username + ':' + (auth.basic.password || '');
        request_headers['Authorization'] = 'Basic ' + Buffer.from(credentials).toString('base64');
      }

      // Build final URL and body depending on method + content type
      let final_url = url;
      let body;

      // Put parameters in the body only for methods that send a payload.
      if (method === 'POST' || method === 'PUT' || method === 'PATCH') {

        // Body-bearing methods: encode payload per content type
        const encoded = _Http.encodeBody(params, content_type);
        body = encoded.body;

        // Set the content type only when the encoder supplies it.
        if (encoded.content_type_header) {
          request_headers['Content-Type'] = encoded.content_type_header;
        }

      } else {

        // Query-string methods: append params to URL
        final_url = _Http.appendQueryParams(url, params);

      }

      // Apply caller-supplied headers last so they override defaults
      if (headers && typeof headers === 'object') {
        Object.assign(request_headers, headers);
      }

      // Build fetch init object
      const init = {
        method: method,
        headers: request_headers,
        signal: AbortSignal.timeout(timeout_ms),
        redirect: 'follow'
      };

      // Omit the body option when there is no payload.
      if (body !== undefined) {
        init.body = body;
      }

      // Log outgoing request
      Lib.Debug.debug('HTTP Request', { url: final_url, method: method });

      // Execute request and normalize result
      try {

        // Send the request with the resolved URL and options.
        const response = await fetch(final_url, init);

        // Read body and attempt JSON parse (falls back to raw text)
        const data = await _Http.getResponseBody(response);

        // Log performance of completed request
        Lib.Debug.performanceAuditLog('End', 'HTTP ' + method + ' - ' + final_url, start_ms);

        // HTTP-level success vs error (4xx/5xx is not a thrown exception)
        if (response.ok) {

          return {
            success: true,
            status: response.status,
            headers: _Http.headersToObject(response.headers),
            data: data,
            error: null
          };

        }

        // Return the server's response alongside the HTTP failure.
        return {
          success: false,
          status: response.status,
          headers: _Http.headersToObject(response.headers),
          data: data,
          error: ERRORS.NETWORK_REQUEST_FAILED
        };

      } catch (error) {

        // Log performance of failed request
        Lib.Debug.performanceAuditLog('Error', 'HTTP ' + method + ' - ' + final_url, start_ms);

        // Timeout from AbortSignal.timeout()
        if (error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {

          return {
            success: false,
            status: 0,
            headers: {},
            data: null,
            error: ERRORS.NETWORK_TIMEOUT
          };

        }

        // Network failures (DNS, connection refused, TLS errors) surface as TypeError
        if (error instanceof TypeError) {

          return {
            success: false,
            status: 0,
            headers: {},
            data: null,
            error: ERRORS.NETWORK_REQUEST_FAILED
          };

        }

        // Unknown request setup error
        Lib.Debug.debug('HTTP Setup Error', error.message);

        // Return a setup failure when no response is available.
        return {
          success: false,
          status: 0,
          headers: {},
          data: null,
          error: ERRORS.NETWORK_SETUP_FAILED
        };

      }

    },


    /********************************************************************
    Encode request body according to content type.

    @param {Object|FormData} params - Payload
    @param {String} content_type - 'json' | 'urlencoded' | 'multipart'

    @return {Object} - { body, content_type_header }
    *********************************************************************/
    encodeBody: function (params, content_type) {

      // JSON body
      if (content_type === 'json') {

        return {
          body: params !== undefined && params !== null ? JSON.stringify(params) : undefined,
          content_type_header: 'application/json'
        };

      }

      // Multipart body: caller passes a FormData instance; fetch sets the boundary automatically
      if (content_type === 'multipart') {

        return {
          body: params,
          content_type_header: null
        };

      }

      // Default: urlencoded body
      const encoded = params ? new URLSearchParams(params).toString() : undefined;

      // Return the form body and its matching content type.
      return {
        body: encoded,
        content_type_header: 'application/x-www-form-urlencoded'
      };

    },


    /********************************************************************
    Append query string parameters to a URL.

    @param {String} url - Base URL
    @param {Object} params - Query parameters

    @return {String} - URL with query string appended
    *********************************************************************/
    appendQueryParams: function (url, params) {

      // Leave the URL unchanged when there is no parameter object.
      if (!params || typeof params !== 'object') {
        return url;
      }

      // Append params, preserving any existing query string on the URL
      const url_obj = new URL(url);

      // Visit the supplied query keys without discarding existing values.
      Object.keys(params).forEach(function (key) {
        // Skip only parameters whose value is null or undefined.
        if (!Lib.Utils.isNullOrUndefined(params[key])) {
          url_obj.searchParams.append(key, params[key]);
        }
      });

      // Return the URL with its combined query string.
      return url_obj.toString();

    },


    /********************************************************************
    Read response body: try JSON first, fall back to raw text. Empty body returns null.

    @param {Response} response - Fetch Response object

    @return {Promise<Object|String|null>} - Parsed JSON, raw text, or null
    *********************************************************************/
    getResponseBody: async function (response) {

      // Empty body (e.g., 204 No Content)
      const text = await response.text();

      // Represent an empty body as null.
      if (Lib.Utils.isEmptyString(text)) {
        return null;
      }

      // Try JSON parse; fall back to raw text on parse failure
      const parsed = Lib.Utils.stringToJSON(text);

      // Prefer the parsed value when the parser returns one.
      if (parsed !== null) {
        return parsed;
      }

      // Preserve the original response text when no parsed value is available.
      return text;

    },


    /********************************************************************
    Convert Headers instance to a plain object with lowercase keys.

    @param {Headers} headers - Fetch Headers instance

    @return {Object} - Headers as plain object (lowercase keys)
    *********************************************************************/
    headersToObject: function (headers) {

      // Start with an empty response header map.
      const normalized = {};

      // Read headers only when the input supports iteration.
      if (headers && typeof headers.forEach === 'function') {
        headers.forEach(function (value, key) {
          // Store each header under its lowercase name.
          normalized[key.toLowerCase()] = value;
        });
      }

      // Return the normalized map, empty if no headers were available.
      return normalized;

    }

  };//////////////////////////Private Functions END/////////////////////////////



  // Return public interface
  return Http;

};/////////////////////////// createInterface END ///////////////////////////////
