# Configuration - helper-contact-address-adapter-basic

## Loader Pattern

```javascript
import contactAddressAdapterBasic from 'helper-contact-address-adapter-basic';
import contactAddress from 'helper-contact-address';

const Adapter = contactAddressAdapterBasic(Lib, {});
Lib.ContactAddress = contactAddress(Lib, { Adapter });
```

## Peer Dependencies

| Peer | Why |
|---|---|
| `helper-utils` | Type-checking primitives |

## Direct Dependencies

None.

## Data Source

The generator combines all 252 codes from `helper-data-country` with local postal length rules. Taiwan (`tw`) accepts lengths from 3 to 6. Re-run: `npm run generate`.
