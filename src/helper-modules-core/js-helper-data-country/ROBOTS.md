# helper-data-country

## Type

Reference data pack. The default export is a frozen object. Its keys are the
lowercase alpha-2 country codes. Each frozen row has `iso_alpha2`, `iso_alpha3`,
`iso_numeric`, `name_en` and `official`. The numeric field is a three-digit
string, or `null` for `ac` and `ta`. The 249 official ISO 3166-1 rows have
`official: true`; `ac`, `ta` and `xk` have `official: false`.

## Runtime and peer dependencies

None.

## Regeneration

Run `npm run generate`. The generator uses the codes from
`i18n-iso-countries` at `7.14.0` and adds explicit codes for `ac` and `ta`.
The English display names come from Unicode CLDR at `49.0.0`.
The test checks the public export and compares the regenerated file byte for byte.

## Exports

- `.`: Frozen country table
- `./package.json`: Package metadata
