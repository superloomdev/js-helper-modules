// Info: The source record of the default template that completes a scheme.
// Dev only - imported by scripts/generate.js, not published.
//
// The registry address of an installed package ends with the shasum of its
// tarball, and npm keeps that address in node_modules/.package-lock.json. So
// the record names the exact default that the generator read, also when the
// default was published again at the same version.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DEFAULT_ALIAS = 'helper-themer-template-default';


/********************************************************************
Load the package, the version and the distribution shasum of the
installed default template.

@param {String} module_root - Folder that holds node_modules

@return {Object} - { package, version, shasum }
*********************************************************************/
export function loadDefaultSource (module_root) {

  // Read the entry of the default in the record of the install
  const lock = JSON.parse(readFileSync(resolve(module_root, 'node_modules', '.package-lock.json'), 'utf8'));
  const entry = lock.packages['node_modules/' + DEFAULT_ALIAS];

  // Take the shasum from the end of the registry address
  const match = /\/([0-9a-f]{40})$/.exec(entry && entry.resolved ? entry.resolved : '');

  // Refuse a default that did not come from the registry
  if (!match) {
    throw new Error(DEFAULT_ALIAS + ' has no registry shasum: install it from the registry');
  }

  // Return the record
  return {
    package: entry.name,
    version: entry.version,
    shasum: match[1]
  };

}


/********************************************************************
Refuse an installed default template that is not the one the registry
serves for its version.

@param {Object} source - Record of `loadDefaultSource`
@param {String} registry_shasum - Shasum that the registry serves

@return {undefined}
*********************************************************************/
export function assertCurrentDefault (source, registry_shasum) {

  // Refuse a stale install before anything is written
  if (source.shasum !== registry_shasum) {
    throw new Error(source.package + '@' + source.version + ' is ' + source.shasum + ' here and ' + registry_shasum + ' on the registry: install it again');
  }

}
