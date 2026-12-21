// Info: Server-side cryptography utility library. Hashing, encryption, UUID, random strings, base conversion.
// Server-only: uses Node.js crypto module. Self-contained - no dependency on client crypto.
//
// Compatibility: Node.js 24+.
//
// Factory pattern: each loader call returns an independent Crypto interface
// with its own Lib, CONFIG, ERRORS, and Validators. Stateless - no per-instance
// resources.
import NodeCrypto from 'node:crypto';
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

@param {Object} Lib - Dependency container (Utils)
@param {Object} CONFIG - Merged configuration for this instance
@param {Object} ERRORS - Error catalog for this module (currently empty -
                         module has no operational errors, only programmer
                         TypeError; kept for cross-module consistency)
@param {Object} Validators - Validators module instance

@return {Object} - Public interface for this module
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators) { // eslint-disable-line no-unused-vars

  ///////////////////////////Public Functions START//////////////////////////////
  const Crypto = {

    // ~~~~~~~~~~~~~~~~~~~~ Random and UUIDs ~~~~~~~~~~~~~~~~~~~~
    // Cryptographically secure random generation and UUID helpers.

    /********************************************************************
    Generate cryptographically secure random string from a character set

    @param {String} charset - Superset of characters to pick from
    @param {Integer} length - Desired length of output string

    @return {String} - Random string of specified length
    *********************************************************************/
    generateRandomString: function (charset, length) {

      // Return an empty string when there are no characters or no requested output.
      if (Lib.Utils.isEmpty(charset) || Lib.Utils.isEmpty(length) || length <= 0) {
        return '';
      }

      // Draw enough random bytes to fill the requested output.
      const charset_length = charset.length;
      const random_buffer = NodeCrypto.randomBytes(length);
      const output = new Array(length);

      // Start at the beginning of the character set.
      let cursor = 0;

      // Select one character for each random byte.
      for (let i = 0; i < length; i++) {
        cursor += random_buffer[i];
        output[i] = charset[cursor % charset_length];
      }

      // Join the selected characters into the requested string.
      return output.join('');

    },


    /********************************************************************
    Generate time-prefixed random string (base36 time + random padding)

    @param {Integer} time - Current Unix time in seconds
    @param {Integer} [min_length] - (Optional) Minimum total length, padded with random chars
    @param {Integer} [epoch_offset] - (Optional) Custom epoch start date in seconds

    @return {String} - Time-based random string in base36
    *********************************************************************/
    generateTimeRandomString: function (time, min_length, epoch_offset) {

      // Apply epoch offset if provided
      if (!Lib.Utils.isNullOrUndefined(epoch_offset)) {
        time = time - epoch_offset;
      }

      // Convert time to base36
      let result = Crypto.intToBase36(time);

      // Pad with random characters if needed
      if (!Lib.Utils.isNullOrUndefined(min_length) && result.length < min_length) {
        result += Crypto.generateRandomString(
          CONFIG.BASE36_CHARSET,
          min_length - result.length
        );
      }

      // Return the time prefix with any requested padding.
      return result;

    },


    /********************************************************************
    Generate UUIDv4 string (36 characters, hexadecimal)

    @return {String} - Random UUIDv4 ('xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx')
    *********************************************************************/
    generateUUID: function () {

      // Return a random version 4 UUID in its standard form.
      return NodeCrypto.randomUUID();

    },


    /********************************************************************
    Generate compact UUID (25 characters, base36)
    Standard UUID with hyphens removed, converted to base36

    @return {String} - Compact UUID in base36 (25 chars)
    *********************************************************************/
    generateCompactUUID: function () {

      // Remove the UUID separators before converting its hexadecimal digits.
      const uuid_hex = NodeCrypto.randomUUID().replace(/-/g, '');

      // Return the base36 identifier padded to its fixed width.
      return _Crypto.hexToBase36(uuid_hex).padEnd(25, '0');

    },


    // ~~~~~~~~~~~~~~~~~~~~ Hashing ~~~~~~~~~~~~~~~~~~~~
    // MD5 for checksums, SHA256-HMAC for secure keyed hashing.

    /********************************************************************
    Generate MD5 hash of a string (32 characters, hexadecimal)

    @param {String} str - String to hash

    @return {String} - MD5 hash
    *********************************************************************/
    md5String: function (str) {

      // Return the checksum as hexadecimal text.
      return NodeCrypto.createHash('md5').update(str).digest('hex');

    },


    /********************************************************************
    Generate HMAC-SHA256 hash of a string (64 characters, hexadecimal)

    @param {String} str - String to hash
    @param {String} [secret] - (Optional) Secret key for HMAC. Default ''

    @return {String} - SHA256 HMAC hash
    *********************************************************************/
    sha256String: function (str, secret) {

      // Use the default empty key when none is supplied.
      if (Lib.Utils.isNullOrUndefined(secret)) {
        secret = '';
      }

      // Return the keyed digest as hexadecimal text.
      return NodeCrypto.createHmac('sha256', secret).update(str).digest('hex');

    },


    // ~~~~~~~~~~~~~~~~~~~~ AES Encryption ~~~~~~~~~~~~~~~~~~~~
    // Symmetric encryption using AES-128-CBC.

    /********************************************************************
    Encrypt a string using AES-128-CBC

    @param {String} str - String to encrypt
    @param {String} secret - Secret key for encryption

    @return {String} - Encrypted hexadecimal string
    *********************************************************************/
    aesEncrypt: function (str, secret) {

      // Derive key and IV from secret
      const secret_hash_buffer = NodeCrypto.createHash('md5').update(secret).digest();
      const key = secret_hash_buffer.subarray(0, 16);
      const iv = NodeCrypto.createHash('md5').update(key).update(secret).digest();

      // Encrypt
      const cipher = NodeCrypto.createCipheriv('aes-128-cbc', key, iv);

      // Return all ciphertext as one hexadecimal string.
      return cipher.update(str, 'utf8', 'hex') + cipher.final('hex');

    },


    /********************************************************************
    Decrypt a string encrypted with AES-128-CBC

    @param {String} str - Encrypted hexadecimal string
    @param {String} secret - Secret key used for encryption

    @return {String} - Decrypted string
    *********************************************************************/
    aesDecrypt: function (str, secret) {

      // Derive key and IV from secret (same as encrypt)
      const secret_hash_buffer = NodeCrypto.createHash('md5').update(secret).digest();
      const key = secret_hash_buffer.subarray(0, 16);
      const iv = NodeCrypto.createHash('md5').update(key).update(secret).digest();

      // Decrypt
      const decipher = NodeCrypto.createDecipheriv('aes-128-cbc', key, iv);

      // Return all of the decoded plaintext as UTF-8 text.
      return decipher.update(str, 'hex', 'utf8') + decipher.final('utf8');

    },


    // ~~~~~~~~~~~~~~~~~~~~ Base Conversion ~~~~~~~~~~~~~~~~~~~~
    // Integer <-> base36 conversion utilities.

    /********************************************************************
    Convert integer to base36 string

    @param {Integer} num - Number to convert

    @return {String} - Base36 representation
    *********************************************************************/
    intToBase36: function (num) {

      // Return the number written in base36.
      return Number(num).toString(36);

    },


    /********************************************************************
    Convert base36 string to integer

    @param {String} str - Base36 string

    @return {Integer} - Numeric value
    *********************************************************************/
    base36ToInt: function (str) {

      // Return the integer represented by the base36 digits.
      return parseInt(str, 36);

    },


    // ~~~~~~~~~~~~~~~~~~~~ Base64 ~~~~~~~~~~~~~~~~~~~~
    // Standard and URL-safe base64 encoding/decoding.

    /********************************************************************
    Convert string to base64

    @param {String} str - String to encode

    @return {String} - Base64 encoded string
    *********************************************************************/
    stringToBase64: function (str) {

      // Return the text bytes encoded as base64.
      return Buffer.from(str).toString('base64');

    },


    /********************************************************************
    Convert base64 string to UTF-8 string

    @param {String} str - Base64 string to decode

    @return {String} - Decoded string
    *********************************************************************/
    base64ToString: function (str) {

      // Return the decoded bytes interpreted as UTF-8 text.
      return Buffer.from(str, 'base64').toString('utf8');

    },


    /********************************************************************
    Convert Buffer to base64 string

    @param {Buffer} obj - Buffer object

    @return {String} - Base64 string
    *********************************************************************/
    bufferToBase64: function (obj) {

      // Return the buffer as base64 without interpreting its bytes as text.
      return obj.toString('base64');

    },


    /********************************************************************
    Convert standard base64 to URL-safe base64
    Replaces '+' with '-', '/' with '_', removes trailing '='

    @param {String} str - Standard base64 string

    @return {String} - URL-safe base64 string
    *********************************************************************/
    urlEncodeBase64: function (str) {

      // Return the base64 string with URL-safe characters and no padding.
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

      // Leave empty input unchanged.
      if (Lib.Utils.isEmpty(str)) {
        return str;
      }

      // Add padding to make length multiple of 4
      const pad_count = (4 - (str.length % 4)) % 4;
      str += '='.repeat(pad_count);

      // Return the padded string with the standard base64 alphabet restored.
      return str
        .replace(/_/g, '/')
        .replace(/-/g, '+');

    },


    // ~~~~~~~~~~~~~~~~~~~~ Password Hashing ~~~~~~~~~~~~~~~~~~~~
    // scrypt-based password hashing with self-describing output format.

    /********************************************************************
    Generate a self-describing password hash using scrypt.

    The output format is:
      scrypt$<N>$<r>$<p>$<salt_base64>$<digest_base64>

    The parameters are embedded in the hash so checkPassword can
    re-derive with the original parameters even after CONFIG is
    raised. This makes the format upgradeable: old hashes still
    verify after N is increased.

    @param {String} password - The plaintext password to hash

    @return {String} - Self-describing scrypt hash string
    *********************************************************************/
    generatePasswordHash: function (password) {

      // Validate input type - programmer error throws TypeError
      if (!Lib.Utils.isString(password)) {
        throw new TypeError('[helper-crypto] generatePasswordHash requires a string password');
      }

      // Generate a per-password random salt - never fixed, never config-supplied
      const salt = NodeCrypto.randomBytes(CONFIG.PASSWORD_HASH_SALT_LENGTH_BYTES);

      // Derive the key with scryptSync. Pass an explicit maxmem so a
      // project that raises N in config does not hit an opaque failure.
      const N = CONFIG.PASSWORD_HASH_COST_N;
      const r = CONFIG.PASSWORD_HASH_BLOCK_SIZE_R;
      const p = CONFIG.PASSWORD_HASH_PARALLELIZATION_P;
      const key_length = CONFIG.PASSWORD_HASH_KEY_LENGTH_BYTES;
      const maxmem = 256 * N * r;

      // Derive the password digest using the configured parameters and random salt.
      const derived = NodeCrypto.scryptSync(password, salt, key_length, {
        N: N,
        r: r,
        p: p,
        maxmem: maxmem
      });

      // Encode salt and digest as base64 and compose the self-describing string
      const salt_b64 = salt.toString('base64');
      const digest_b64 = derived.toString('base64');

      // Return the digest with the values needed for later verification.
      return 'scrypt$' + N + '$' + r + '$' + p + '$' + salt_b64 + '$' + digest_b64;

    },


    /********************************************************************
    Check a plaintext password against a stored scrypt hash.

    Parses the parameters out of the stored string, re-derives the
    key with those parameters, and compares with
    NodeCrypto.timingSafeEqual (never ===).

    Returns false for a malformed stored hash and logs at debug.
    Does not throw, because a corrupt stored value is not a
    programmer error at the call site.

    @param {String} password     - The plaintext password to check
    @param {String} stored_hash  - The stored self-describing hash

    @return {Boolean} - true if the password matches, false otherwise
    *********************************************************************/
    checkPassword: function (password, stored_hash) {

      // Validate input types - programmer error throws TypeError
      if (!Lib.Utils.isString(password)) {
        throw new TypeError('[helper-crypto] checkPassword requires a string password');
      }

      // Reject a non-string stored hash before parsing it.
      if (!Lib.Utils.isString(stored_hash)) {
        throw new TypeError('[helper-crypto] checkPassword requires a string stored_hash');
      }

      // Parse the self-describing format. A malformed stored hash is
      // not a programmer error at the call site - return false and log.
      const parts = stored_hash.split('$');

      // Reject a stored value that does not have the expected format.
      if (parts.length !== 6 || parts[0] !== 'scrypt') {
        Lib.Debug.debug('checkPassword: malformed stored hash', { format: stored_hash.substring(0, 20) });
        return false;
      }

      // Read the original parameters, salt, and expected digest from the record.
      const N = parseInt(parts[1], 10);
      const r = parseInt(parts[2], 10);
      const p = parseInt(parts[3], 10);
      const salt = Buffer.from(parts[4], 'base64');
      const expected = Buffer.from(parts[5], 'base64');

      // Re-derive with the stored parameters, not CONFIG, so old hashes
      // still verify after a parameter upgrade
      const maxmem = 256 * N * r;
      const derived = NodeCrypto.scryptSync(password, salt, expected.length, {
        N: N,
        r: r,
        p: p,
        maxmem: maxmem
      });

      // Constant-time comparison - never ===
      // Both buffers are the same length (derived from expected.length),
      // so timingSafeEqual is safe to call directly.
      return NodeCrypto.timingSafeEqual(derived, expected);

    }

  };///////////////////////////Public Functions END//////////////////////////////



  //////////////////////////Private Functions START/////////////////////////////
  const _Crypto = {

    /********************************************************************
    Convert hexadecimal string to base36

    @param {String} hex - Hexadecimal string

    @return {String} - Base36 string
    *********************************************************************/
    hexToBase36: function (hex) {

      // Parse the hexadecimal value without losing integer precision.
      let bigint_val = BigInt('0x' + hex);

      // Prepare the output and the base36 digit table.
      let result = '';
      const base = BigInt(36);
      const chars = CONFIG.BASE36_CHARSET;

      // Build the new representation from the least significant digit up.
      while (bigint_val > 0n) {
        result = chars[Number(bigint_val % base)] + result;
        bigint_val = bigint_val / base;
      }

      // Return zero explicitly when no digits were needed.
      return result || '0';

    }

  };//////////////////////////Private Functions END/////////////////////////////



  // Return public interface
  return Crypto;

};/////////////////////////// createInterface END ///////////////////////////////
