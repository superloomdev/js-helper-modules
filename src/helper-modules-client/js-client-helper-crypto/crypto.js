// Info: Client-side crypto utility library. UUID generation, random strings, base64 helpers.
// Browser-optimized: uses Web Crypto API with polyfill fallback.
//
// Factory pattern: each loader call returns an independent Crypto interface
// with its own Lib, CONFIG, ERRORS, and Validators. Stateless - no per-instance resources.
import CONFIG_DEFAULTS from './crypto.config.js';
import ERRORS from './crypto.errors.js';
import createValidators from './crypto.validators.js';


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent instance with its own
Lib, CONFIG, ERRORS, and Validators.

@param {Object} shared_libs - Lib container with Utils
@param {Object} config - Overrides merged over module config defaults

@return {Object} - Public interface for this module
*********************************************************************/
export default function loader (shared_libs, config) {

  // Dependencies for this instance
  const Lib = {
    Utils: shared_libs.Utils
  };

  // Merge overrides over defaults
  const CONFIG = Object.assign(
    {},
    CONFIG_DEFAULTS,
    config || {}
  );

  // Error catalog (frozen, pure engine - no operational errors)

  // Validators singleton (Lib and ERRORS injected)
  const Validators = createValidators(Lib, ERRORS);

  // Validate config immediately so misconfiguration fails at startup
  Validators.validateConfig(CONFIG);

  // Return the built module interface
  return createInterface(Lib, CONFIG, ERRORS, Validators);

};///////////////////////////// Module-Loader END ///////////////////////////////



/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Builds the public interface for one instance. Public and private
functions close over the provided Lib, CONFIG, ERRORS, and Validators.

@param {Object} Lib - Dependency container (Utils)
@param {Object} CONFIG - Merged configuration for this instance
@param {Object} ERRORS - Frozen error catalog (empty for this pure engine;
                         kept for cross-module signature consistency)
@param {Object} Validators - Validators singleton (Lib + ERRORS injected)

@return {Object} - Public interface for this module
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators) { // eslint-disable-line no-unused-vars

  ///////////////////////////Public Functions START//////////////////////////////
  const Crypto = {

    // ~~~~~~~~~~~~~~~~~~~~ Random and UUIDs ~~~~~~~~~~~~~~~~~~~~
    // Cryptographically secure random generation and UUID helpers.
    // Uses Web Crypto API when available, falls back to Math.random.

    /********************************************************************
    Generate random string from a character set.
    Uses Web Crypto when available, falls back to Math.random.

    @param {String} charset - Superset of characters to pick from
    @param {Integer} length - Desired length of output string

    @return {String} - Random string of specified length
    *********************************************************************/
    generateRandomString: function (charset, length) {

      // Validate inputs - return empty string for empty or non-positive length
      if (Lib.Utils.isEmpty(charset) || Lib.Utils.isEmpty(length) || length <= 0) {
        return '';
      }

      // Generate cryptographically secure random values for each position
      const charset_length = charset.length;
      const output = new Array(length);
      const random_values = _Crypto.getRandomValues(length);

      // Map each random value to a character in the charset
      for (let i = 0; i < length; i++) {
        output[i] = charset[random_values[i] % charset_length];
      }

      // Return the assembled string
      return output.join('');

    },


    /********************************************************************
    Generate UUIDv4 string

    @return {String} - Random UUIDv4 ('xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx')
    *********************************************************************/
    generateUUID: function () {

      // Check for native Web Crypto randomUUID support
      const web_crypto = _Crypto.webCrypto();

      // Use native when available, otherwise fall back to polyfill
      if (web_crypto && Lib.Utils.isFunction(web_crypto.randomUUID)) {
        return web_crypto.randomUUID();
      }

      // Return polyfill-generated UUIDv4
      return _Crypto.uuidV4Polyfill();

    },


    /********************************************************************
    Generate compact UUID (25 characters, base36)
    Standard UUID with hyphens removed, converted to base36

    @return {String} - Compact UUID in base36 (25 chars)
    *********************************************************************/
    generateCompactUUID: function () {

      // Generate a standard UUID and strip hyphens to get raw hex
      const uuid_hex = Crypto.generateUUID().replace(/-/g, '');

      // Convert to base36 and pad to 25 characters
      return _Crypto.hexToBase36(uuid_hex).padEnd(25, '0');

    },


    // ~~~~~~~~~~~~~~~~~~~~ Base64 Encoding ~~~~~~~~~~~~~~~~~~~~
    // Standard base64 encode/decode for string data.

    /********************************************************************
    Convert UTF-8 string to base64

    @param {String} str - String to encode

    @return {String} - Base64 encoded string
    *********************************************************************/
    stringToBase64: function (str) {

      // Delegate to the environment-aware private encoder
      return _Crypto.utf8ToBase64(str);

    },


    /********************************************************************
    Convert base64 string to UTF-8 string

    @param {String} str - Base64 string to decode

    @return {String} - Decoded string
    *********************************************************************/
    base64ToString: function (str) {

      // Delegate to the environment-aware private decoder
      return _Crypto.base64ToUtf8(str);

    },


    // ~~~~~~~~~~~~~~~~~~~~ URL-Safe Base64 ~~~~~~~~~~~~~~~~~~~~
    // Convert between standard base64 and URL-safe variant.
    // URL-safe replaces + with -, / with _, and removes padding.

    /********************************************************************
    Convert standard base64 to URL-safe base64
    Replaces '+' with '-', '/' with '_', removes trailing '='

    @param {String} str - Standard base64 string

    @return {String} - URL-safe base64 string
    *********************************************************************/
    urlEncodeBase64: function (str) {

      // Strip padding, then swap URL-unsafe characters for safe ones
      return str
        .replace(/=/g, '')
        .replace(/\//g, '_')
        .replace(/\+/g, '-');

    },


    /********************************************************************
    Convert URL-safe base64 back to standard base64
    Replaces '-' with '+', '_' with '/', adds trailing '=' padding

    @param {String} str - URL-safe base64 string

    @return {String} - Standard base64 string
    *********************************************************************/
    urlDecodeBase64: function (str) {

      // Return empty input unchanged
      if (Lib.Utils.isEmpty(str)) {
        return str;
      }

      // Add padding to make length multiple of 4
      const pad_count = (4 - (str.length % 4)) % 4;
      str += '='.repeat(pad_count);

      // Swap URL-safe characters back to standard base64
      return str
        .replace(/_/g, '/')
        .replace(/-/g, '+');

    }

  };///////////////////////////Public Functions END//////////////////////////////



  //////////////////////////Private Functions START/////////////////////////////
  const _Crypto = {

    /********************************************************************
    Return Web Crypto object if available

    @return {Object|null}
    *********************************************************************/
    webCrypto: function () {

      // Return the Web Crypto object when the environment has one
      if (typeof globalThis !== 'undefined' && globalThis.crypto) {
        return globalThis.crypto;
      }

      // Return null when no Web Crypto exists
      return null;

    },


    /********************************************************************
    Generate random byte-like values

    @param {Integer} length

    @return {Array<Integer>}
    *********************************************************************/
    getRandomValues: function (length) {

      // Allocate the result array and find a random source
      const values = new Array(length);
      const web_crypto = _Crypto.webCrypto();

      // Use the Web Crypto source when available
      if (web_crypto && Lib.Utils.isFunction(web_crypto.getRandomValues)) {
        // Draw the bytes with Web Crypto
        const random = new Uint8Array(length);
        web_crypto.getRandomValues(random);

        // Copy the drawn bytes into the result
        for (let i = 0; i < length; i++) {
          values[i] = random[i];
        }

        // Return the drawn values
        return values;
      }

      // Fall back when the runtime cannot draw bytes with Web Crypto
      for (let j = 0; j < length; j++) {
        values[j] = Math.floor(Math.random() * 256);
      }

      // Return the fallback bytes
      return values;

    },


    /********************************************************************
    UUIDv4 polyfill when randomUUID is unavailable

    @return {String}
    *********************************************************************/
    uuidV4Polyfill: function () {

      // Draw sixteen random bytes
      const bytes = _Crypto.getRandomValues(16);

      // Set the version and variant bits
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;

      // Build the hex form of the bytes
      let hex = '';

      // Append each byte as two hex digits
      for (let i = 0; i < 16; i++) {
        hex += (bytes[i] + 0x100).toString(16).slice(1);
      }

      // Return the hex in UUID form
      return (
        hex.slice(0, 8) + '-' +
      hex.slice(8, 12) + '-' +
      hex.slice(12, 16) + '-' +
      hex.slice(16, 20) + '-' +
      hex.slice(20)
      );

    },


    /********************************************************************
    Convert hexadecimal string to base36

    @param {String} hex - Hexadecimal string

    @return {String} - Base36 string
    *********************************************************************/
    hexToBase36: function (hex) {

      // Read the hex as a big integer
      let bigint_val = BigInt('0x' + hex);

      // Collect the base36 digits
      let result = '';
      const base = BigInt(36);
      const chars = CONFIG.BASE36_CHARSET;

      // Peel off one base36 digit at a time
      while (bigint_val > 0n) {
        result = chars[Number(bigint_val % base)] + result;
        bigint_val = bigint_val / base;
      }

      // Return the base36 text, or zero
      return result || '0';

    },


    /********************************************************************
    Encode UTF-8 string to base64 in browser/node compatible way

    @param {String} str

    @return {String}
    *********************************************************************/
    utf8ToBase64: function (str) {

      // Encode with Buffer when it exists
      if (typeof Buffer !== 'undefined') {
        return Buffer.from(str, 'utf8').toString('base64');
      }

      // Encode with btoa when it exists
      if (typeof btoa === 'function') {
        // Turn the string into a binary string
        const bytes = new TextEncoder().encode(str);
        let binary = '';

        // Append each byte as a character
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]);
        }

        // Return the base64 of the binary string
        return btoa(binary);
      }

      // Fail when no encoder exists in this environment
      throw new Error('Base64 encode is not supported in this environment');

    },


    /********************************************************************
    Decode base64 to UTF-8 string in browser/node compatible way

    @param {String} str

    @return {String}
    *********************************************************************/
    base64ToUtf8: function (str) {

      // Decode with Buffer when it exists
      if (typeof Buffer !== 'undefined') {
        return Buffer.from(str, 'base64').toString('utf8');
      }

      // Decode with atob when it exists
      if (typeof atob === 'function') {
        // Decode the base64 and allocate space for the output bytes
        const binary = atob(str);
        const bytes = new Uint8Array(binary.length);

        // Copy each character as a byte
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }

        // Return the decoded string
        return new TextDecoder().decode(bytes);
      }

      // Fail when no decoder exists in this environment
      throw new Error('Base64 decode is not supported in this environment');

    }

  };//////////////////////////Private Functions END/////////////////////////////



  // Return public interface
  return Crypto;

};/////////////////////////// createInterface END ///////////////////////////////
