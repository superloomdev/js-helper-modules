# helper-contact-address-adapter-extended

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-brightgreen.svg)](https://nodejs.org)

Extended address adapter for `helper-contact-address`. Postal code regex patterns and ISO 3166-2 subdivision lists. Part of [Superloom](https://superloom.dev).

## What This Is

The extended adapter for the contact-address family. It lists all 252 entries in `helper-data-country` and adds postal code patterns and ISO 3166-2 subdivisions where `postal-code-checker` provides them. It has no runtime dependencies.

## Extended Documentation

- [API reference](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-contact-address-adapter-extended/docs/api.md)
- [Configuration](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-contact-address-adapter-extended/docs/configuration.md)
- [Superloom](https://superloom.dev) - the framework

## Adding to Your Project

```javascript
import contactAddressAdapterExtended from 'helper-contact-address-adapter-extended';
import contactAddress from 'helper-contact-address';

const Adapter = contactAddressAdapterExtended(Lib, {});
Lib.ContactAddress = contactAddress(Lib, { Adapter });
```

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

## License

MIT
