# ROBOTS.md - js-client-helper-themer-template-carbon

## Type

Class G data pack, default export frozen profile `{ id, contract_version, reference, schemes }`.

## Peer dependencies

None.

## Export shape

`schemes.<name>` is `{ polarity, scales, tokens, meta, from_default, provenance }`; `from_default` is a sorted array of key strings and never contains a `stacking.*`, `anatomy.*` or `icon.*` key; `provenance.icons` is `{ package, version, map_source, map_sha256 }`. `provenance.default_template` is `{ package, version, shasum }` of the default template that completed the scheme, and `provenance.schema_revision` is the revision of the generator's output.

## Regeneration

`npm run generate` (dev only) must produce no diff. It writes nothing when the installed default template is not the one that the registry serves; `npm run sync-icon-map` refreshes `scripts/icon-map.json` from `rnw-components/data/icons.json`. Tests assert the full contract key count per scheme (2078, including the `control.*` roles from Carbon's own layout scale and every role-grid cell answered by Carbon, none from the default), contract validity, oracle parity, `from_default` correctness, Carbon's six `anatomy.*` values, 87 valid `icon.*` literals from `@carbon/icons` with size variants and provenance, unit gate, engine build, the engine's role audit (`auditRoles`) on every scheme, apart from the listed Carbon values it reports (each must keep reproducing).
