# Configuration - helper-contact-address-adapter-extended

## Loader Pattern

```javascript
import contactAddressAdapterExtended from 'helper-contact-address-adapter-extended';
import contactAddress from 'helper-contact-address';

const Adapter = contactAddressAdapterExtended(Lib, {});
Lib.ContactAddress = contactAddress(Lib, { Adapter });
```

## Peer Dependencies

| Peer | Why |
|---|---|
| `helper-utils` | Type-checking primitives |

## Direct Dependencies

None. Data is generated at build time.

## Data Source

The generator uses all 252 codes from `helper-data-country` and adds postal patterns and subdivision lists from `postal-code-checker` at `2.4.0` when available. Re-run: `npm run generate`.
