# helper-data-country

A frozen country table with 252 entries and no runtime dependencies.

## What this is

The default export is keyed by lowercase alpha-2 code. Each row contains the
uppercase alpha-2 and alpha-3 codes, the three-digit numeric code or `null`,
the English name, and whether the row is an official ISO 3166-1 entry.

The pack covers the 249 official entries and Ascension Island (`ac`),
Tristan da Cunha (`ta`), and Kosovo (`xk`). Numeric codes are strings so that
leading zeroes remain intact.

The codes come from `i18n-iso-countries` at `7.14.0`, with explicit codes for
`ac` and `ta`. The English display names come from Unicode CLDR at `49.0.0`.

## Regeneration

With development dependencies installed, run `npm run generate` to regenerate
the table. Pass a directory with `npm run generate -- <directory>` to write a
comparison copy. The tests verify that regeneration produces the same bytes.

## License

MIT. See [NOTICE](NOTICE) for the source data attribution and license.
