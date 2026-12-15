# helper-contact-address-adapter-basic

Basic address adapter. Postal length bounds. No subdivisions.

The country list comes from `helper-data-country` at build time.

## Type

Core module. Adapter (Class F). Factory pattern.

## Peer Dependencies

| Peer | Why |
|---|---|
| `helper-utils` | Type-checking primitives |

## Direct Dependencies

None.

## Loader Pattern

```javascript
import contactAddressAdapterBasic from 'helper-contact-address-adapter-basic';
import contactAddress from 'helper-contact-address';

const Adapter = contactAddressAdapterBasic(Lib, {});
Lib.ContactAddress = contactAddress(Lib, { Adapter });
```

## Adapter Contract (5 methods)

| Method | Signature | Returns |
|---|---|---|
| `listCountries` | `listCountries()` | `[String]` |
| `getPostalRule` | `getPostalRule(country_code)` | `{ min_length, max_length, pattern, required }\|null` |
| `listSubdivisions` | `listSubdivisions(country_code)` | `null` (always) |
| `validatePostalCode` | `validatePostalCode(country_code, postal_code)` | `{ valid, reason }` |
| `validateSubdivision` | `validateSubdivision(country_code, subdivision_code)` | `{ valid: true, reason: null }` (always) |

## Data Source

| Source | Exact version | Gives |
|---|---|---|
| `helper-data-country` | the published `1.0.0` | Country list |

The generator defines the postal length rules as literals and reads no outside source for those rules.

The version is frozen. It moves only by the steps below.

1. Move the exact version in `package.json`.
2. Run `npm run generate`.
3. Read each changed row of the table.
4. Run `npm test`.
5. Publish.

Depends on this data: `helper-contact-address-adapter-extended`.

## Documentation

- [`docs/api.md`](docs/api.md)
- [`docs/configuration.md`](docs/configuration.md)
