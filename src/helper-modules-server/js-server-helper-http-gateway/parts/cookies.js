// Info: Cookie utilities for helper-http-gateway.
//
// Cookie serialization and parsing delegate to the `cookie` npm package
// (jshttp). Cookie handling has well-known security and correctness
// pitfalls (encoding edge cases, prototype-pollution via headers,
// RFC 6265 attribute grammar) that a purpose-built library handles
// reliably. We own only the SameSite=None browser-quirk detection
// below: it is a product decision, not a spec concern, so it stays
// in-house.
//
// Singleton: all methods are pure string operations with no per-caller
// state or config. Node.js require cache guarantees the same Cookies
// object is returned on every subsequent require. No factory needed.
//
// SameSite=None incompatibility reference:
//   https://www.chromium.org/updates/same-site/incompatible-clients



// Third-party cookie string codec (RFC 6265, jshttp/cookie)
import CookieLib from 'cookie';

// Shared dependencies injected by loader (uniform parts signature)
let Lib;
let CONFIG; // eslint-disable-line no-unused-vars
let ERRORS; // eslint-disable-line no-unused-vars


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Singleton loader. Injects Lib, CONFIG, and ERRORS and returns the
module-scope Cookies object directly. All three are accepted for
signature uniformity with other parts. None are consumed today.

@param {Object} shared_libs - Dependency container (Utils, Debug)
@param {Object} config      - Merged module configuration
@param {Object} errors      - Module error catalog

@return {Object} - Public Cookies interface
*********************************************************************/
export default function loader (shared_libs, config, errors) {

  // Assign to module-scope vars so public and private objects can close over them
  Lib = shared_libs;
  CONFIG = config;
  ERRORS = errors;

  // Return the cookie helpers with their dependencies initialized.
  return Cookies;

};///////////////////////////// Module-Loader END ///////////////////////////////



/////////////////////////// Public Functions START ////////////////////////////
const Cookies = {

  /********************************************************************
  Serialize one cookie into a Set-Cookie header string.
  Delegates to cookie.stringifySetCookie (jshttp). The library handles
  RFC 6265 name/value grammar, percent-encoding of unsafe value
  characters, and all attribute formatting.

  @param {String} name    - Cookie name
  @param {String} value   - Cookie value
  @param {Object} options - Cookie attributes
  @param {Number}  [options.maxAge]   - Lifetime in seconds
  @param {Boolean} [options.httpOnly] - HttpOnly flag
  @param {Boolean} [options.secure]   - Secure flag
  @param {String}  [options.sameSite] - 'lax' | 'strict' | 'none'
  @param {String}  [options.path]     - Path scope
  @param {String}  [options.domain]   - Domain scope

  @return {String} - Serialized Set-Cookie string
  *********************************************************************/
  serialize: function (name, value, options) {

    // Return one Set-Cookie field with the requested value and attributes.
    return CookieLib.stringifySetCookie(name, value, options);

  },


  /********************************************************************
  Parse a Cookie request header string into a name->value map.
  Delegates to cookie.parseCookie (jshttp). The library handles percent-
  decoding (with graceful fallback on malformed sequences) and uses a
  null-prototype result map to defeat prototype-pollution attacks via
  headers like "__proto__=...".

  @param {String} header - Raw Cookie header value

  @return {Object} - Flat name->value map (null-prototype)
  *********************************************************************/
  parse: function (header) {

    // Return an empty cookie map when there is no usable header.
    if (!header || typeof header !== 'string') {
      return Object.create(null);
    }

    // Return the names and values parsed from the request header.
    return CookieLib.parseCookie(header);

  },


  /********************************************************************
  Build the default options object for a session cookie.
  Caller may extend or override individual keys after calling this.

  @param {Number} max_age_seconds - Seconds until the cookie expires

  @return {Object} - Cookie options suitable for serialize()
  *********************************************************************/
  buildCookieOptions: function (max_age_seconds) {

    // Return the session cookie defaults with the requested lifetime.
    return {
      httpOnly: false,
      secure: true,
      maxAge: max_age_seconds,
      path: '/'
    };

  },


  /********************************************************************
  Return true if the user-agent string belongs to a browser that does
  NOT support SameSite=None correctly. Callers should omit the
  sameSite attribute entirely for these browsers.

  Affected clients:
  - iOS 12 (WebKit bug)
  - macOS 10.14 with Safari or embedded browser (WebKit bug)
  - UC Browser < 12.13.2
  - Chromium 51-66 (drops unrecognized SameSite values)

  @param {String} user_agent - User-Agent request header value

  @return {Boolean} - true if SameSite=None must NOT be set
  *********************************************************************/
  isSameSiteNoneIncompatible: function (user_agent) {

    // Report incompatibility if either browser behavior requires omitting SameSite.
    return (
      _Cookies.hasWebKitSameSiteBug(user_agent) ||
      _Cookies.dropsUnrecognizedSameSiteCookies(user_agent)
    );

  }

};
//////////////////////////// Public Functions END ////////////////////////////



////////////////////////// Private Functions START ////////////////////////////
const _Cookies = {

  /********************************************************************
  True for iOS 12 and macOS 10.14 Safari / embedded browser.
  *********************************************************************/
  hasWebKitSameSiteBug: function (user_agent) {

    // Report whether the client matches an affected WebKit configuration.
    return (
      _Cookies.isIosVersion(12, user_agent) ||
      (
        _Cookies.isMacosxVersion(10, 14, user_agent) &&
        (_Cookies.isSafari(user_agent) || _Cookies.isMacEmbeddedBrowser(user_agent))
      )
    );

  },


  /********************************************************************
  True for UC Browser < 12.13.2 and Chromium 51-66.
  *********************************************************************/
  dropsUnrecognizedSameSiteCookies: function (user_agent) {

    // Compare the UC Browser version against the first supported release.
    if (_Cookies.isUcBrowser(user_agent)) {
      return !_Cookies.isUcBrowserVersionAtLeast(12, 13, 2, user_agent);
    }

    // Report whether Chromium is in the affected release range.
    return (
      _Cookies.isChromiumBased(user_agent) &&
      _Cookies.isChromiumVersionAtLeast(51, user_agent) &&
      !_Cookies.isChromiumVersionAtLeast(67, user_agent)
    );

  },


  isIosVersion: function (major, user_agent) {

    // Read the iOS version from an Apple mobile user agent.
    const regex = /\(iP.+; CPU .*OS (\d+)[_\d]*.*\) AppleWebKit\//;
    const match = user_agent.match(regex);

    // Report whether the detected iOS major version matches.
    return match !== null && parseInt(match[1], 10) === major;
  },


  isMacosxVersion: function (major, minor, user_agent) {

    // Extract the macOS major and minor versions from the user agent.
    const regex = /\(Macintosh;.*Mac OS X (\d+)_(\d+)[_\d]*.*\) AppleWebKit\//;
    const match = user_agent.match(regex);

    // Report whether both version components match.
    return (
      match !== null &&
      parseInt(match[1], 10) === major &&
      parseInt(match[2], 10) === minor
    );
  },


  isSafari: function (user_agent) {

    // Report Safari only when its signature is present and Chromium is absent.
    return /Version\/.* Safari\//.test(user_agent) && !_Cookies.isChromiumBased(user_agent);
  },


  isMacEmbeddedBrowser: function (user_agent) {

    // Report whether the user agent matches the embedded macOS browser form.
    return /^Mozilla\/[.\d]+ \(Macintosh;.*Mac OS X [_\d]+\) AppleWebKit\/[.\d]+ \(KHTML, like Gecko\)$/.test(user_agent);
  },


  isChromiumBased: function (user_agent) {

    // Report whether the client identifies itself as Chrome or Chromium.
    return /Chrom(e|ium)/.test(user_agent);
  },


  isChromiumVersionAtLeast: function (major, user_agent) {

    // Extract the Chromium major version from the browser signature.
    const match = user_agent.match(/Chrom[^ /]+\/(\d+)/);

    // Report whether the detected release meets the minimum version.
    return match !== null && parseInt(match[1], 10) >= major;
  },


  isUcBrowser: function (user_agent) {

    // Report whether the user agent includes the UC Browser identifier.
    return /UCBrowser\//.test(user_agent);
  },


  isUcBrowserVersionAtLeast: function (major, minor, build, user_agent) {

    // Extract all three components of the UC Browser version.
    const match = user_agent.match(/UCBrowser\/(\d+)\.(\d+)\.(\d+)/);

    // Report no match when the user agent omits a complete version.
    if (Lib.Utils.isNull(match)) {
      return false;
    }

    // Read the version components as numbers for comparison.
    const maj = parseInt(match[1], 10);
    const min = parseInt(match[2], 10);
    const bld = parseInt(match[3], 10);

    // Decide by major version if the releases differ at that level.
    if (maj !== major) {
      return maj > major;
    }

    // Decide by minor version when the major versions match.
    if (min !== minor) {
      return min > minor;
    }

    // Report whether the build meets the threshold when both versions match.
    return bld >= build;
  }

};
////////////////////////// Private Functions END ////////////////////////////
