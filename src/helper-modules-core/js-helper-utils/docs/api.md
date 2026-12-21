# API Reference. `helper-utils`

Every exported function on the public interface, with parameters, return shape, and notes. For loader and dependency notes see [Configuration](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-utils/docs/configuration.md).

## On This Page

- [Conventions](#conventions)
- [Type Checks](#type-checks)
- [Object and Array Helpers](#object-and-array-helpers)
- [String Helpers](#string-helpers)
- [Number and Math](#number-and-math)
- [Validation](#validation)
- [URL and Path Parsing](#url-and-path-parsing)
- [CSV and Misc](#csv-and-misc)

---

## Conventions

Every function in this module is **synchronous, side-effect-free, and platform-agnostic**. There is no async function, no `instance` argument, no `success / data / error` envelope. Each function returns the type its name implies.

| Pattern | Behavior |
|---|---|
| **Type checks** (`isString`, `isNumber`, `isObject`, etc.) | Return `Boolean`. Never throw |
| **Sanitizers** (`sanitizeObject`, `sanitizeInteger`) | Return a cleaned value. Return `null` (or the input unchanged) when the input is unsupported |
| **Converters** (`stringToJSON`, `stringToNumber`, `convertCsvToData`) | Return the converted value, or `null` if the input cannot be converted |
| **Validators** (`validateString`, `validateNumber`, `checkObjectData`) | Return `Boolean`. Some take callback functions for context-specific failure handling |
| **`error()`** | Returns a normalized `Error` instance with `code`, `name`, and `context`. The only function that constructs an exception (it does not throw) |

`null` is a common return value for "input was unsupported"; consumers should branch on it rather than rely on a thrown exception. The two exceptions are `isEmptyString(str)` and `isEmptyObject(obj)` which assume their argument is the named type and can throw if called with `null` or `undefined`. Use the type-check function first, or use `isEmpty(arg)` which handles `null` and `undefined` itself.

---

## Type Checks

Fourteen single-purpose checks. Every one returns `Boolean` and never throws.

| Function | Signature | Note |
|---|---|---|
| `isNull` | `isNull(arg)` | `true` only for strict `null`. Not `undefined` |
| `isUndefined` | `isUndefined(arg)` | `true` only for strict `undefined`. Not `null` |
| `isNullOrUndefined` | `isNullOrUndefined(arg)` | `true` for either. Implemented via `arg == null` |
| `isBoolean` | `isBoolean(arg)` | `typeof arg === 'boolean'` |
| `isNumber` | `isNumber(arg)` | `typeof arg === 'number'` **and** not `NaN`. `isNaN` is **not** a number |
| `isString` | `isString(arg)` | `typeof arg === 'string'` |
| `isInteger` | `isInteger(num)` | Whole number. `10.0` is integer, `10.7` is not. Assumes `num` is a number |
| `isObject` | `isObject(arg)` | Any non-null object including arrays, `Date`, `RegExp`. Use `isArray` to distinguish arrays |
| `isArray` | `isArray(arg)` | `Array.isArray(arg)`. Use this for array type checks to keep all type checks going through Utils |
| `isFunction` | `isFunction(arg)` | `typeof arg === 'function'` |
| `isError` | `isError(arg)` | `arg instanceof Error`. Cross-realm `Error` instances will not be detected |
| `isEmptyString` | `isEmptyString(str)` | `str.length === 0`. Assumes `str` is a string. Use `isEmpty` for safe variant |
| `isEmptyObject` | `isEmptyObject(obj)` | `Object.keys(obj).length === 0`. Assumes `obj` is an object |
| `isEmptyArray` | `isEmptyArray(arr)` | `Array.isArray(arr) && arr.length === 0`. Returns `false` for non-arrays. Use this instead of raw `.length === 0` on arrays |
| `isEmpty` | `isEmpty(arg)` | `true` for `null`, `undefined`, `''`, `[]`, `{}`. The canonical "is this value uninteresting" check |
| `inArray` | `inArray(arr, element)` | `arr.includes(element)`. Assumes `arr` is an array. Uses SameValueZero algorithm |

> **Why `isEmpty` is canonical.** Every Superloom helper module that needs an empty-check uses this function, not its own. Adopting `isEmpty` removes a class of subtle bugs where two parts of a codebase disagree about whether `0` or `false` count as empty. `isEmpty(0)` is `false`. `isEmpty(false)` is `false`. Numbers and booleans are never "empty"; only `null`, `undefined`, empty strings, empty arrays, and empty objects are.

---

## Object and Array Helpers

Ten helpers for non-mutating object and array work.

### `deepCopyObject(obj)`

Returns a deep copy. Internally uses `structuredClone` when available, falls back to `deepCopyObjectPolyfill` otherwise. Handles plain objects, arrays, `Date`, `RegExp`, primitives, and circular references (via `structuredClone`). Does **not** copy functions or class instances.

### `compareObjects(a, b)`

Deep equality. `true` when every key, every nested value, every array index matches. Behavior mirrors Node's `assert.deepStrictEqual` but as a `Boolean`-returning function.

### `sanitizeObject(obj, whitelist, blacklist)`

Returns a shallow copy with the `blacklist` keys removed and only the `whitelist` keys retained. Either argument can be omitted. Returns `null` if `obj` is null/undefined or not an object.

```javascript
const safe_user = Utils.sanitizeObject(user, null, ['password', 'pin']);
// safe_user has every key except password and pin
```

### `overrideObject(base_obj, ...new_objs)`

Shallow merge with **null-skipping** semantics: a later object's value overwrites an earlier key **only when that value is not strictly `null`**. A strictly-`null` value (`=== null`) on an existing key is skipped and the base value is retained - so `overrideObject({a:1}, {a:null})` returns `{a:1}`, not `{a:null}`.

Important behaviors that decide whether this function fits a given use case:

- **`null` is skipped; `undefined` is NOT.** The skip check is strict `=== null`. An `undefined` value still overwrites (the key is set to `undefined`). Do not rely on this function to ignore `undefined`.
- **Shallow only.** Nested objects are replaced wholesale, never deep-merged. `overrideObject({jwt:{a:1,b:2}}, {jwt:{a:9}})` returns `{jwt:{a:9}}` - `b` is lost.
- **Keys absent from the base are still added** (the skip rule applies only to keys already present in the base).

**Use it for:** layering partial, non-null overrides onto a defaults object where "absent or null means keep the default" is the desired rule.

**Do NOT use it (use `Object.assign` instead) when:**
- A caller must be able to set a key to `null` explicitly to override a non-null default (e.g. config merging where `{ JWT: null }` should clear the default `JWT` object). `overrideObject` would silently keep the default and change behavior.
- The caller is patch-merging and wants the plain, predictable "last write wins, including null/undefined" semantics of `Object.assign`.

`overrideObject` is **not** a drop-in replacement for `Object.assign`; they differ on null handling.

### `setNonEmptyKey(obj, key, new_val)`

Sets `obj[key] = new_val` only if `new_val` is not null or undefined (per `isNullOrUndefined`). Returns `obj`. Useful when building DTOs where empty fields must be omitted entirely rather than serialized as `null`.

### `fallback(new_val, fallback_val)`

Returns `new_val` if non-empty, otherwise `fallback_val`. Equivalent to "use this if it has a value, else default".

### `sanitizeArray(list, sanitize_func)`

Returns a new array where each item has been passed through `sanitize_func`. Returns `null` if `list` is null, undefined, or not an array.

### `arrayDistinct(arr)`

De-duplicates. Returns the input unchanged if it is not an array.

### `keyValueToObject(keys, values)`

Builds an object from two parallel arrays: `{ keys[i]: values[i] }`. Useful for converting database row arrays into objects.

### `safeJoin(list, separator)`

Calls `Array.prototype.join` if `list` is an array, returns `list` unchanged otherwise. Useful when handling input that *might* be an array but might also be a single string.

---

## String Helpers

| Function | Signature | Note |
|---|---|---|
| `stringReverse` | `stringReverse(str)` | Reverses a string. ASCII and most BMP Unicode. Surrogate pairs and grapheme clusters may render incorrectly |
| `stringToJSON` | `stringToJSON(str)` | Safe `JSON.parse`. Returns `null` on parse failure or `null` input. Never throws |
| `stringToNumber` | `stringToNumber(str)` | Convert string to number with validation. Returns `null` for non-numeric strings |
| `stringToArray` | `stringToArray(delimiter, str)` | Split + trim + lowercase each token. Convention: `delimiter` first, then `str` |
| `splitWithTrim` | `splitWithTrim(str, delimiter)` | Split + trim. Does **not** lowercase. Convention: `str` first, then `delimiter` |
| `sanitizeUsingRegx` | `sanitizeUsingRegx(str, regx)` | Removes characters not matching the regex |

> **Argument order pitfall.** `stringToArray` takes the delimiter first while `splitWithTrim` takes the string first. The two functions are intentionally separate (different output) but the order divergence is historic. Read carefully.

---

## Number and Math

| Function | Signature | Note |
|---|---|---|
| `sanitizeInteger` | `sanitizeInteger(num)` | Convert to integer with `NaN` handling. Returns `null` for un-coercible inputs |
| `sanitizeBoolean` | `sanitizeBoolean(bool)` | Convert to a strict boolean. Truthy strings (`"true"`, `"1"`) become `true` |
| `round` | `round(num, digits_after_decimal)` | Round to N decimal places. Uses standard rounding |
| `roundWithCascading` | `roundWithCascading(num, digits_after_decimal, safety)` | Cascading rounding. Reduces floating-point drift on iterated rounds. Use for currency calculations where precision matters across multiple operations |
| `getUnixTime` | `getUnixTime(date)` | Unix timestamp in **seconds**. Pass a `Date` or millisecond number |
| `getUnixTimeInMilliSeconds` | `getUnixTimeInMilliSeconds(date)` | Unix timestamp in **milliseconds** |

---

## Validation

Validation has two tiers: simple value validators and the four-function "object-shape" mini-framework.

### Value Validators

| Function | Signature | Note |
|---|---|---|
| `validateString` | `validateString(str, min_length, max_length)` | `true` if `str` is a string within the inclusive length range |
| `validateStringRegx` | `validateStringRegx(str, regx, min_length, max_length)` | Validates length **and** matches the regex |
| `validateNumber` | `validateNumber(num, min_value, max_value)` | Validates numeric range |

### Object Shape Validators

A small framework for validating the shape of incoming data (typically request bodies). Three concepts compose into the public interface:

- **Required keys.** Keys that must be present on the object.
- **Dependent keys.** Keys whose presence requires another key to also be present.
- **Validation rules.** A map of `key → check function`. The check function receives the value and a context, and returns truthy on valid.

#### `checkAbsenteeKeys(obj, context, required_config, required_keys, dependent_keys)`

Returns `false` if all required keys are present and valid. Returns `Error[]` if any required keys are missing or null. The `context` argument is forwarded to error construction.

#### `checkInvalidKeys(obj, context, validation_config, invalidation_config)`

Returns `false` if all validations pass. Returns `Error[]` if any validation or invalidation rule fails.

#### `checkObjectData(obj, required_keys, dependent_keys, require_check_func, invalidate_check_func)`

The combined check. Runs the require check first; if it returns errors, those are returned immediately. Otherwise runs the invalidate check and returns its result.

#### `checkNewObjectsList(objs_list, new_obj_check_func, min_length, min_length_error, max_length, max_length_error)`

Validates an array of objects. Each item is passed through `new_obj_check_func`. The list itself is range-checked. Returns `false` if every item passes and the list length is within bounds. Returns `Error[]` on any failure.

#### `checkEditObjectsList(objs_list, new_obj_check_func, edit_obj_check_func)`

Validates an array of objects where each item carries a `command` key (`'new'` or `'edit'`). New items are validated by `new_obj_check_func`, edits by `edit_obj_check_func`. Returns `false` on success, `Error[]` on failure.

> **Worked example.** The validation framework is most useful in DTO-style request handlers where the body is an array of "create or update" entries. The pattern: define one check function per object shape, pass it into `checkEditObjectsList`, branch on the boolean return. The framework does not throw; failure surfaces as `false`.

---

## URL and Path Parsing

| Function | Signature | Returns |
|---|---|---|
| `disjoinUrl` | `disjoinUrl(url)` | `{ origin, protocol, username, password, hostname, host, port, pathname, search, hash }` or `false` if invalid URL |
| `disjoinPathname` | `disjoinPathname(pathname)` | `{ route, values }` where `route` is the first path segment (or `null`) and `values` is an array of remaining segments |

Useful in routing layers and link-rendering helpers. `disjoinUrl` uses the built-in `URL` constructor internally. `disjoinPathname` is pure string manipulation. Both work consistently in browser and Node.

---

## CSV and Misc

### CSV

| Function | Signature | Note |
|---|---|---|
| `convertCsvToData` | `convertCsvToData(csv_data)` | Parse CSV string. Returns an array of plain objects keyed by the header row |
| `convertDataToCsv` | `convertDataToCsv(records)` | Inverse: array of objects to CSV string. Header row is derived from the first record's keys |
| `convertDataToCsv2` | `convertDataToCsv2(fields, records)` | Same as `convertDataToCsv` but with an explicit field list. Use when records may have varying keys or when a stable column order is needed |

### Errors

#### `error(err_obj, context)`

Returns a normalized `Error` instance:

| Property | Value |
|---|---|
| `message` | `err_obj.message` |
| `code` | `err_obj.code` |
| `name` | `err_obj.code.toString()` (so the stack trace shows the code, not the generic `Error`) |
| `context` | `context` argument, or `null` |

Does **not** throw. The caller decides whether to throw the returned object or attach it to a response.

#### `nullFunc()`

A no-op. Useful where an API requires a function but no behavior is desired (`callback || Utils.nullFunc`).

### Module Management

#### `moduleAvailable(module_name)`

Returns `true` if the module can be resolved. Implemented via `createRequire(import.meta.url)` and `require.resolve` with a try/catch. Useful for optional-dependency code paths.

### Random

#### `generateRandomString(length)`

Returns a pseudo-random alphanumeric string of the requested length. **Not cryptographically secure.** Use `js-server-helper-crypto` or `js-client-helper-crypto` for security-sensitive randomness (tokens, IDs, salts).

---

## Lifecycle

There is nothing to clean up. The module exposes only pure synchronous functions. The loader initializes Validators and returns the module-scope Utils singleton; after that, no module-level state changes for the lifetime of the process.

For module-level setup details (loader signature, why `Lib` and config arguments are accepted but not read) see [Configuration → Loader Pattern](https://github.com/superloomdev/js-helper-modules/blob/main/src/helper-modules-core/js-helper-utils/docs/configuration.md#loader-pattern).
