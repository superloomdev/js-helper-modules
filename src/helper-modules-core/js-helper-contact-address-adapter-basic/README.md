# helper-contact-address-adapter-basic

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-brightgreen.svg)](https://nodejs.org)

Basic address adapter for `helper-contact-address`. Postal code length bounds per country. No subdivision data. Part of [Superloom](https://superloom.dev).

## What This Is

The basic adapter for the contact-address family. It provides postal code length bounds for all 252 entries in `helper-data-country`. It has no subdivision data, regex pattern validation, or runtime dependencies.

## Extended Documentation

- [API reference](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-contact-address-adapter-basic/docs/api.md)
- [Configuration](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-contact-address-adapter-basic/docs/configuration.md)
- [Superloom](https://superloom.dev) - the framework

## Adding to Your Project

```javascript
import contactAddressAdapterBasic from 'helper-contact-address-adapter-basic';
import contactAddress from 'helper-contact-address';

const Adapter = contactAddressAdapterBasic(Lib, {});
Lib.ContactAddress = contactAddress(Lib, { Adapter });
```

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

## License

MIT
