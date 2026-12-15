# helper-data-country

## Type

Reference data pack. The default export is a frozen object. Its keys are the
lowercase alpha-2 country codes. Each frozen row has `iso_alpha2`, `iso_alpha3`,
`iso_numeric`, `name_en` and `official`. The numeric field is a three-digit
string, or `null` for `ac` and `ta`. The 249 official ISO 3166-1 rows have
`official: true`; `ac`, `ta` and `xk` have `official: false`.

## Runtime and peer dependencies

None.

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

Run `npm run generate`. The generator uses the codes from
`i18n-iso-countries` and adds explicit codes for `ac` and `ta`.
The English display names come from Unicode CLDR.
The test checks the public export and compares the regenerated file byte for byte.

## Exports

- `.`: Frozen country table
- `./package.json`: Package metadata
