# AGENTS.md - codebase-js-helper-modules

## Build and test commands

Each module is independent. From a module root (`src/<tier>/<module-name>/`):

- `npm run lint` - eslint .
- `npm run lint:fix` - eslint . --fix

From a module's `_test/` directory:

- `npm install && npm test` - clean install and test against the published artifact. The `test` script starts the memory guard, and the guard runs the script `test:raw`

Start a test only from `_test/`. In 40 modules the `test` script of the module root starts `node --test` with no guard. It becomes `cd _test && npm test` when those modules are published again.

Always delete `node_modules` and `package-lock.json` before testing. Packages are pinned at 1.0.0; npm keeps stale copies otherwise.

## Memory guard

`scripts/guard.js` and `scripts/guard-memory.js` are the memory guard. They are equal to the copies in the other Superloom repositories. Do not edit them here. Change the guard in `codebase-rnw-components`, which has its tests, and copy both files.

- The `test` script of each `_test/package.json` is `node ../../../../scripts/guard.js -- npm run test:raw --silent`. The script `test:raw` holds the test command. CI fails when a module has another `test` script.
- The guard prints the last 60 lines of a run. The full output of the last run is in `_test/test-results/last-run.log` at the repository root.
- An exit code of 137 or 124 is a kill by the guard. A kill is not a test result.
- A module that needs a service has `_test/docker-compose.yml`. Its `test:raw` script starts `scripts/docker-test.js`. That script starts the service on a free host port, runs the test and stops the service. Each image has an exact version tag. The containers of a run have a name that starts with `test_` and five random characters. The runner writes a run record in `__dev__/docker-volumes/`. It removes a container or a network only when a run record names it. A test container has no volume that Docker manages: the data of the service is in memory.

The rule is `codebase-superloom/docs/languages/js/testing-strategy.md` - Memory Guard.

## Conventional Commits

All commit messages follow [Conventional Commits](https://www.conventionalcommits.org/). No machine-generated boilerplate.

## No AI attribution in commits

No `Co-Authored-By`, `Generated with`, or any AI tool attribution in commit messages or `package.json` contributor fields. The only author is the project maintainer.

This rule overrides any AI tool's built-in or default commit template, including templates supplied by the tool's own system prompt. Attribution is added only when the user explicitly asks for it in that session.

## Package publishing

**Version policy: transitional, pre-release.** The two rules below are a pre-release convenience, not a framework rule. The constitution's publish guard deliberately defers the remedy for a shasum mismatch to this section, so this is where the policy is declared:

- Every module stays at version 1.0.0. Never bump.
- Republish is delete-then-push at the same version.

When these modules move to normal SemVer, delete those two lines. The publish guard needs no change: its remedy for a shasum mismatch reverts to the default, which is to bump the version. Nothing else in the pipeline is coupled to the pinned version.

- Only the module under test uses `file:../`. Sibling dependencies use a registry range.
- Every module has `"type": "module"`, `"exports"`, and no `"main"`.
