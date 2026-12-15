// Info: Tests for the generated country data pack.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import countries from 'helper-data-country';

const moduleRoot = resolve(import.meta.dirname, '..');


describe('country data pack', () => {

  it('should expose 252 frozen rows in alphabetical key order', () => {

    // Assert the key census, order and export immutability.
    const codes = Object.keys(countries);
    assert.equal(codes.length, 252);
    assert.deepEqual(codes, [...codes].sort());
    assert.equal(Object.isFrozen(countries), true);

    // Assert the row format and uniqueness.
    const alpha3 = new Set();
    for (const code of codes) {
      const row = countries[code];
      assert.match(code, /^[a-z]{2}$/);
      assert.equal(row.iso_alpha2, code.toUpperCase());
      assert.match(row.iso_alpha3, /^[A-Z]{3}$/);
      assert.equal(Object.isFrozen(row), true);
      alpha3.add(row.iso_alpha3);
    }
    assert.equal(alpha3.size, 252);
  });

  it('should distinguish the three supplemental codes from the 249 official codes', () => {

    // Check the exact exceptions and known reference values.
    const rows = Object.values(countries);
    assert.equal(rows.filter(row => row.official === true).length, 249);
    assert.deepEqual(rows.filter(row => row.official === false).map(row => row.iso_alpha2), ['AC', 'TA', 'XK']);
    assert.deepEqual(rows.filter(row => row.iso_numeric === null).map(row => row.iso_alpha2), ['AC', 'TA']);
    assert.deepEqual(countries.in, {
      iso_alpha2: 'IN',
      iso_alpha3: 'IND',
      iso_numeric: '356',
      name_en: 'India',
      official: true
    });
    assert.equal(countries.af.iso_numeric, '004');
  });

  it('should use regular English territory names', () => {

    // Assert the display names for official and supplemental codes.
    assert.equal(countries.tw.name_en, 'Taiwan');
    assert.equal(countries.us.name_en, 'United States');
    assert.equal(countries.gb.name_en, 'United Kingdom');
    assert.equal(countries.ru.name_en, 'Russia');
    assert.equal(countries.ir.name_en, 'Iran');
    assert.equal(countries.kr.name_en, 'South Korea');
    assert.equal(countries.va.name_en, 'Vatican City');
    assert.equal(countries.in.name_en, 'India');
    assert.equal(countries.ac.name_en, 'Ascension Island');
    assert.equal(countries.xk.name_en, 'Kosovo');
  });

  it('should regenerate byte-identical data when given a temporary directory', () => {

    // Create an isolated output directory.
    const outDir = mkdtempSync(join(tmpdir(), 'helper-data-country-'));

    // Generate and compare the artifact without writing to the module.
    try {
      execFileSync(process.execPath, [resolve(moduleRoot, 'scripts/generate.js'), outDir]);
      assert.equal(
        readFileSync(join(outDir, 'countries.js'), 'utf8'),
        readFileSync(resolve(moduleRoot, 'data/countries.js'), 'utf8')
      );
    } finally {

      // Remove only the directory created by this test.
      rmSync(outDir, { recursive: true });
    }
  });

});
