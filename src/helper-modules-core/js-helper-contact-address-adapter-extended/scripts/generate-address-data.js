// Info: Data generation script for helper-contact-address-adapter-extended.
// Extracts postal code regex patterns and subdivision lists from
// postal-code-checker, and the country list from helper-data-country.
//
// Source: postal-code-checker (postal patterns + subdivisions),
//         helper-data-country (country list)
// License: MIT
//
// Re-run: npm run generate
// Output: data/extended.address-data.json

/* eslint-disable superloom/utils-primitives -- The standalone data generator has no Lib.Utils in scope. */

import fs from 'node:fs';
import path from 'node:path';

import * as pcc from 'postal-code-checker';
import countriesByCode from 'helper-data-country';

// Take the full list of country codes from the shared data pack.
const countries = Object.keys(countriesByCode);

// Build the full data object
const data = {};

countries.forEach(function (cc) {

  // Look up the country data by code
  const upperCode = cc.toUpperCase();
  const countryData = pcc.COUNTRIES[upperCode];

  // Postal code patterns
  let patterns = [];
  let required = true;

  // Resolve the patterns and the required flag
  if (countryData) {

    // Extract patterns - they are stored as strings like "/^(?:\\d{6})$/"
    if (countryData.patterns && countryData.patterns.length > 0) {
      patterns = countryData.patterns;
    }

    // Countries with no patterns have no postal system
    if (!countryData.patterns || countryData.patterns.length === 0) {
      required = false;
    }

  } else {
    // Unknown to postal-code-checker - assume no postal system
    required = false;
  }

  // Subdivisions
  let subdivisions = null;

  // Load the subdivision list when the country has one
  if (pcc.hasSubdivisionData(upperCode)) {
    const subs = pcc.getSubdivisions(upperCode);

    // Keep the subdivisions when the list has entries
    if (subs && subs.length > 0) {
      subdivisions = subs.map(function (sub) {
        // Return the code and name entry
        return {
          code: sub.code,
          name: sub.name
        };
      });
    }
  }

  // Store the assembled data for the country
  data[cc] = {
    patterns: patterns,
    required: required,
    subdivisions: subdivisions
  };

});

// Write the table to the requested directory or to the module data directory.
const outDir = process.argv[2] ?? path.join(import.meta.dirname, '..', 'data');
const outputPath = path.join(outDir, 'extended.address-data.json');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(data, null, 2) + '\n');

// Stats
const withPatterns = Object.values(data).filter(function (d) {
  // Keep countries that have patterns
  return d.patterns.length > 0;
}).length;
const withSubdivisions = Object.values(data).filter(function (d) {
  // Keep countries that have subdivisions
  return d.subdivisions !== null;
}).length;

console.log('Generated ' + outputPath);
console.log('Countries: ' + Object.keys(data).length);
console.log('With postal patterns: ' + withPatterns);
console.log('With subdivisions: ' + withSubdivisions);
console.log('Size: ' + fs.statSync(outputPath).size + ' bytes');
