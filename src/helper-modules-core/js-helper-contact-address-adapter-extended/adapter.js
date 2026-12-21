// Info: Extended address adapter for helper-contact-address.
// Postal code regex patterns and ISO 3166-2 subdivision lists.
// Zero runtime third-party dependencies (data is generated at build time).
//
// Adapter contract (5 methods):
//   listCountries() -> [String]
//   getPostalRule(country_code) -> { min_length, max_length, pattern, required } | null
//   listSubdivisions(country_code) -> [{ code, name }] | null
//   validatePostalCode(country_code, postal_code) -> { valid, reason }
//   validateSubdivision(country_code, subdivision_code) -> { valid, reason }
//
// Compatibility: Node.js 24+ and any modern browser.
import { createRequire } from 'node:module';
import CONFIG_DEFAULTS from './adapter.config.js';
import ERRORS from './adapter.errors.js';
import createValidators from './adapter.validators.js';


// Generated address data (committed, no build step for consumers)
const require = createRequire(import.meta.url);
const ADDRESS_DATA = require('./data/extended.address-data.json');


// Cache for compiled RegExp objects
const REGEX_CACHE = {};


/********************************************************************
Convert a pattern string like "/^(?:\\d{6})$/" to a RegExp object.
Caches compiled patterns for reuse.

@param {String} patternStr - Pattern string from generated data

@return {RegExp} - Compiled RegExp
*********************************************************************/
const compilePattern = function (patternStr) {

  // Check cache
  if (REGEX_CACHE[patternStr]) {
    return REGEX_CACHE[patternStr];
  }

  // Parse the pattern string: "/pattern/flags"
  const match = patternStr.match(/^\/(.+)\/([gimsuy]*)$/);

  // Keep the compiled expression for the shared cache
  let regex;

  // Build RegExp from parsed pattern/flags or fall back to raw pattern
  if (match) {
    regex = new RegExp(match[1], match[2]);
  } else {
    // Fallback: treat as a raw pattern
    regex = new RegExp(patternStr);
  }

  // Cache for reuse
  REGEX_CACHE[patternStr] = regex;

  // Return the compiled RegExp
  return regex;

};


/********************************************************************
Extract min and max digit length from a regex pattern string.
Used for getPostalRule's min_length/max_length fields.

@param {Array} patterns - Array of pattern strings

@return {Object} - { min_length, max_length }
*********************************************************************/
const extractLengthBounds = function (patterns) {

  // Initialize bounds to sentinel values
  let minLength = 999;
  let maxLength = 0;

  // Scan each pattern string for digit-length tokens
  patterns.forEach(function (patternStr) {

    // Find all \d{N} or \d{N,M} occurrences
    const regex = /\\d\{(\d+)(?:,(\d+))?\}/g;
    let match;

    // Loop over all matches in this pattern string
    while ((match = regex.exec(patternStr)) !== null) {

      // Parse the min and max digit counts from the match
      const min = parseInt(match[1], 10);
      const max = match[2] ? parseInt(match[2], 10) : min;

      // Track the smallest min across all patterns
      if (min < minLength) {
        minLength = min;
      }

      // Track the largest max across all patterns
      if (max > maxLength) {
        maxLength = max;
      }

    }

  });

  // Reset min to 0 if no digit tokens were found
  if (minLength === 999) {
    minLength = 0;
  }

  // Return the length bounds envelope
  return {
    min_length: minLength,
    max_length: maxLength
  };

};


/////////////////////////// Module-Loader START ////////////////////////////////
export default function loader (shared_libs, config) {

  // Dependencies for this instance - by reference from the shared container
  const Lib = {
    Utils: shared_libs.Utils
  };

  // Merge overrides over adapter config defaults
  const CONFIG = Object.assign(
    {},
    CONFIG_DEFAULTS,
    config || {}
  );

  // Load the validators singleton and inject Lib + ERRORS
  const Validators = createValidators(Lib, ERRORS);

  // Validate config - throws on misconfiguration
  Validators.validateConfig(CONFIG);

  // Build the public Adapter interface
  return createInterface(Lib, CONFIG, ERRORS, Validators);

};///////////////////////////// Module-Loader END ///////////////////////////////



/////////////////////////// createInterface START //////////////////////////////
const createInterface = function (Lib, CONFIG, ERRORS, Validators) { // eslint-disable-line no-unused-vars

  /////////////////////////// Public Functions START //////////////////////////////
  const Adapter = {


    /********************************************************************
    List all country codes the adapter has data for.

    @return {Array} - Array of ISO 3166-1 alpha-2 country codes (lowercase)
    *********************************************************************/
    listCountries: function () {

      // Return all country codes from the address data
      return Object.keys(ADDRESS_DATA);

    },


    /********************************************************************
    Get the postal code rule for a country.
    Returns null for unknown countries.

    @param {String} country_code - ISO 3166-1 alpha-2, lowercase

    @return {Object|null} - { min_length, max_length, pattern, required }
    *********************************************************************/
    getPostalRule: function (country_code) {

      // Look up the country's address data
      const data = ADDRESS_DATA[country_code];

      // Unknown country - no rule
      if (!data) {
        return null;
      }

      // Extract length bounds from patterns
      const bounds = !Lib.Utils.isEmptyArray(data.patterns)
        ? extractLengthBounds(data.patterns)
        : { min_length: 0, max_length: 0 };

      // Compile the first pattern for the rule
      const pattern = !Lib.Utils.isEmptyArray(data.patterns)
        ? compilePattern(data.patterns[0])
        : null;

      // Return the postal rule envelope
      return {
        min_length: bounds.min_length,
        max_length: bounds.max_length,
        pattern: pattern,
        required: data.required
      };

    },


    /********************************************************************
    List subdivisions for a country.
    Returns null if no subdivision data is available.

    @param {String} country_code - ISO 3166-1 alpha-2, lowercase

    @return {Array|null} - [{ code, name }] or null
    *********************************************************************/
    listSubdivisions: function (country_code) {

      // Look up the country's address data
      const data = ADDRESS_DATA[country_code];

      // Unknown country - no subdivisions
      if (!data) {
        return null;
      }

      // Return the subdivisions array (may be null)
      return data.subdivisions;

    },


    /********************************************************************
    Validate a postal code for a country using regex patterns.
    Falls back to length bounds if no patterns are available.

    @param {String} country_code  - ISO 3166-1 alpha-2, lowercase
    @param {String} postal_code   - Postal code to validate

    @return {Object} - { valid: Boolean, reason: String|null }
    *********************************************************************/
    validatePostalCode: function (country_code, postal_code) {

      // Look up the country's address data
      const data = ADDRESS_DATA[country_code];

      // Unknown country
      if (!data) {
        return {
          valid: false,
          reason: 'CONTACT_ADDRESS_INVALID_COUNTRY'
        };
      }

      // No postal system - accept anything
      if (!data.required) {
        return {
          valid: true,
          reason: null
        };
      }

      // No patterns - fall back to length bounds
      if (Lib.Utils.isEmptyArray(data.patterns)) {
        return {
          valid: true,
          reason: null
        };
      }

      // Try each pattern - any match is valid
      for (let i = 0; i < data.patterns.length; i++) {

        // Compile the pattern for this iteration
        const regex = compilePattern(data.patterns[i]);

        // Check if the postal code matches this pattern
        if (regex.test(postal_code)) {
          return {
            valid: true,
            reason: null
          };
        }

      }

      // No pattern matched - determine if it's a length issue
      const bounds = extractLengthBounds(data.patterns);

      // Check if the postal code is too short
      if (postal_code.length < bounds.min_length) {
        return {
          valid: false,
          reason: 'CONTACT_ADDRESS_TOO_SHORT'
        };
      }

      // Check if the postal code is too long
      if (postal_code.length > bounds.max_length) {
        return {
          valid: false,
          reason: 'CONTACT_ADDRESS_TOO_LONG'
        };
      }

      // Length is within bounds but pattern doesn't match
      return {
        valid: false,
        reason: 'CONTACT_ADDRESS_INVALID_FORMAT'
      };

    },


    /********************************************************************
    Validate a subdivision code for a country.
    Checks against the subdivision list if available.
    Returns valid if no subdivision data is available (graceful fallback).

    @param {String} country_code       - ISO 3166-1 alpha-2, lowercase
    @param {String} subdivision_code   - Subdivision code to validate

    @return {Object} - { valid: Boolean, reason: String|null }
    *********************************************************************/
    validateSubdivision: function (country_code, subdivision_code) {

      // Look up the country's address data
      const data = ADDRESS_DATA[country_code];

      // Unknown country
      if (!data) {
        return {
          valid: false,
          reason: 'CONTACT_ADDRESS_INVALID_COUNTRY'
        };
      }

      // No subdivision data - accept anything (graceful fallback)
      if (!data.subdivisions || Lib.Utils.isEmptyArray(data.subdivisions)) {
        return {
          valid: true,
          reason: null
        };
      }

      // Check if the subdivision code exists in the list
      const upperCode = subdivision_code.toUpperCase();

      // Search the subdivision list for the code
      const found = data.subdivisions.some(function (sub) {
        // Return whether the codes match
        return sub.code.toUpperCase() === upperCode;
      });

      // Subdivision code not found in the list
      if (!found) {
        return {
          valid: false,
          reason: 'CONTACT_ADDRESS_INVALID_SUBDIVISION'
        };
      }

      // Subdivision code is valid
      return {
        valid: true,
        reason: null
      };

    }


  };///////////////////////////// Public Functions END //////////////////////////

  // Return the public Adapter interface
  return Adapter;

};///////////////////////////// createInterface END //////////////////////////////
