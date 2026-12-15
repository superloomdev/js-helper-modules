# helper-data-country

A frozen country table with 252 entries and no runtime dependencies.

## What this is

The default export is keyed by lowercase alpha-2 code. Each row contains the
uppercase alpha-2 and alpha-3 codes, the three-digit numeric code or `null`,
the English name, and whether the row is an official ISO 3166-1 entry.

The pack covers the 249 official entries and Ascension Island (`ac`),
Tristan da Cunha (`ta`), and Kosovo (`xk`). Numeric codes are strings so that
leading zeroes remain intact.

The codes come from `i18n-iso-countries`, with explicit codes for `ac` and `ta`.
The English display names come from Unicode CLDR.

## Data Source

| Source | Exact version | Gives |
|---|---|---|
| `i18n-iso-countries` | `7.14.0` | Country codes |
| `cldr-localenames-full` | `49.0.0` | English country names |

The version is frozen. It moves only by the steps below.

1. Move the exact version in `package.json`.
2. Run `npm run generate`.
3. Read each changed row of the table.
4. Run `npm test`.
5. Publish.

Depends on this data: `helper-contact-phone-adapter-basic`, `helper-contact-address-adapter-basic`, `helper-contact-address-adapter-extended`.

## Regeneration

With development dependencies installed, run `npm run generate` to regenerate
the table. Pass a directory with `npm run generate -- <directory>` to write a
comparison copy. The tests verify that regeneration produces the same bytes.

## License

MIT. See [NOTICE](NOTICE) for the source data attribution and license.
