# helper-contact-phone-adapter-basic

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-brightgreen.svg)](https://nodejs.org)

Lean phone adapter for `helper-contact-phone`. Country calling codes and length bounds. No pattern validation, no number type. Part of [Superloom](https://superloom.dev).

## What This Is

The basic adapter for the contact-phone family. Provides a lean country table (~20 KB) with calling codes and national number length bounds, plus digit charset validation. No runtime third-party dependencies.

Choose this adapter when bundle size matters more than validation depth: browser builds, React Native apps, edge runtimes.

## Why Use This Adapter

- **~20 KB data.** The generator uses the country list from `helper-data-country` and the calling codes and lengths from `libphonenumber-js`. The generated file is committed, so consumers need no build step.
- **Zero runtime dependencies.** No `libphonenumber-js` in your bundle. The data is extracted at build time and shipped as a static JavaScript object.
- **Length + charset validation.** Catches typos and wrong-length inputs. Does not catch invalid digit patterns (use the extended adapter for that).
- **245 country codes.** The shared list excludes seven territories without phone numbering.

## When to Choose Extended Instead

- You need digit pattern validation (e.g., Indian numbers must start with 6, 7, 8, or 9)
- You need number type classification (mobile vs fixed line)
- You are on a server where ~145 KB of metadata is acceptable

## Extended Documentation

- [API reference](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-contact-phone-adapter-basic/docs/api.md) - adapter contract methods
- [Configuration](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-contact-phone-adapter-basic/docs/configuration.md) - loader pattern, data source, testing
- [Superloom](https://superloom.dev) - the framework

## Adding to Your Project

```javascript
import contactPhoneAdapterBasic from 'helper-contact-phone-adapter-basic';
import contactPhone from 'helper-contact-phone';

const Adapter = contactPhoneAdapterBasic(Lib, {});
Lib.ContactPhone = contactPhone(Lib, { Adapter });
```

## Dependencies

This module has no runtime dependencies.

This module expects one peer module in the `Lib` container (Utils). For the full dependency breakdown, see [Configuration](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-contact-phone-adapter-basic/docs/configuration.md).

## Data Source

| Source | Exact version | Gives |
|---|---|---|
| `helper-data-country` | the published `1.0.0` | Country list, minus seven territories without phone numbering |
| `libphonenumber-js` | `1.13.18` | Calling codes and national number lengths |

The version is frozen. It moves only by the steps below.

1. Move the exact version in `package.json`.
2. Run `npm run generate`.
3. Read each changed row of the table.
4. Run `npm test`.
5. Publish.

Depends on this data: `helper-contact-phone-adapter-extended`.

## License

MIT
