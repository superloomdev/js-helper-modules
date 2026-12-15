# helper-contact-address-adapter-extended

Extended address adapter. Postal regex patterns. ISO 3166-2 subdivision lists.

## Type

Core module. Adapter (Class F). Factory pattern.

## Peer Dependencies

| Peer | Why |
|---|---|
| `helper-utils` | Type-checking primitives |

## Direct Dependencies

None. At build time, the generator gets the country list from `helper-data-country` and the patterns and subdivisions from `postal-code-checker`.

## Loader Pattern

```javascript
import contactAddressAdapterExtended from 'helper-contact-address-adapter-extended';
import contactAddress from 'helper-contact-address';

const Adapter = contactAddressAdapterExtended(Lib, {});
Lib.ContactAddress = contactAddress(Lib, { Adapter });
```

## Adapter Contract (5 methods)

| Method | Signature | Returns |
|---|---|---|
| `listCountries` | `listCountries()` | `[String]` |
| `getPostalRule` | `getPostalRule(country_code)` | `{ min_length, max_length, pattern, required }\|null` |
| `listSubdivisions` | `listSubdivisions(country_code)` | `[{ code, name }]\|null` |
| `validatePostalCode` | `validatePostalCode(country_code, postal_code)` | `{ valid, reason }` |
| `validateSubdivision` | `validateSubdivision(country_code, subdivision_code)` | `{ valid, reason }` |

## Data Source

| Source | Exact version | Gives |
|---|---|---|
| `helper-data-country` | the published `1.0.0` | Country list |
| `postal-code-checker` | `2.4.0` | Postal code patterns and ISO 3166-2 subdivisions |

The version is frozen. It moves only by the steps below.

1. Move the exact version in `package.json`.
2. Run `npm run generate`.
3. Read each changed row of the table.
4. Run `npm test`.
5. Publish.

Depends on this data: none.

## Documentation

- [`docs/api.md`](docs/api.md)
- [`docs/configuration.md`](docs/configuration.md)
