// Info: Validators for the js-client-helper-styler package. Two concerns:
//   1. Template validation     - is a template structurally sound? (authoring time)
//   2. Theme-values validation  - is a base/variant object well-formed?
// Plus an optional font-registration check the host can run to confirm every
// family a theme names has actually been loaded. Throws Error (with .code) on
// failure so misconfiguration fails loudly at startup, not on first render.
//
// Compatibility: Node.js 18+ and React Native (Hermes).
//
// Loader pattern: SINGLETON. Validators are pure - no Lib, no CONFIG, no
// per-instance state - and run at authoring/startup time, so the loader simply
// returns the shared module-scope Validators object. The shared_libs param is
// accepted for loader-signature uniformity but unused.
import ERRORS from './styler.errors.js';


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Singleton loader. Returns the shared module-scope Validators object.
Accepts shared_libs only for loader-signature uniformity - validators
are pure and use no injected dependencies or config.

@param {Object} shared_libs - Lib container (unused)

@return {Object} - Public Validators interface
*********************************************************************/
export default function loader (shared_libs) { // eslint-disable-line no-unused-vars

  // Return the Validators interface
  return Validators;

};///////////////////////////// Module-Loader END ////////////////////////////////



////////////////////////////// Public Functions START ////////////////////////
const Validators = { // Public functions accessible by other modules

  /********************************************************************
  Validate a template's structure. Checks the three sections exist and
  that every color swatch rule + dimension scale is well-formed.

  @param {Object} template - the template to validate

  @throws {Error} with .code on the first problem found
  @return {Boolean} - true when valid
  *********************************************************************/
  validateTemplate: function (template) {

    // Refuse a template missing a section
    if (!_Validators.isObject(template) || !template.color || !template.dimension || !template.font) {
      throw _Validators.fail(ERRORS.TEMPLATE_INVALID);
    }

    // Check every swatch rule has a ref or an operation
    const swatches = template.color.swatches || {};
    Object.keys(swatches).forEach(function (name) {
      // Read the rule and its flags
      const rule = swatches[name];
      const hasRef = rule && rule.ref !== undefined;
      const hasOperation = rule && rule.operation !== undefined;

      // Refuse a rule with neither ref nor operation
      if (!hasRef && !hasOperation) {
        throw _Validators.fail(ERRORS.TEMPLATE_COLOR_RULE_INVALID, '(swatch "' + name + '")');
      }
    });

    // Check every scale declares a known type
    const scales = template.dimension.scales || {};
    Object.keys(scales).forEach(function (name) {
      // Read the scale's declared type
      const type = scales[name].type;

      // Refuse a scale of unknown type
      if (type !== 'modular' && type !== 'linear') {
        throw _Validators.fail(ERRORS.TEMPLATE_SCALE_INVALID, '(scale "' + name + '")');
      }
    });

    // Accept the template after all of its rules pass
    return true;

  },

  /********************************************************************
  Validate a theme's values object (base or variant). Each group, if
  present, must be an object.

  @param {Object} values - { color?, dimension?, font? }

  @throws {Error} with .code when malformed
  @return {Boolean} - true when valid
  *********************************************************************/
  validateThemeValues: function (values) {

    // Refuse a non-object values argument
    if (!_Validators.isObject(values)) {
      throw _Validators.fail(ERRORS.THEME_VALUES_INVALID);
    }

    // Check each present group is an object
    ['color', 'dimension', 'font'].forEach(function (group) {

      // Refuse a malformed group
      if (values[group] !== undefined && !_Validators.isObject(values[group])) {
        throw _Validators.fail(ERRORS.THEME_VALUES_INVALID, '(group "' + group + '")');
      }
    });

    // Accept theme values whose supplied groups are objects
    return true;

  },

  /********************************************************************
  Confirm every font family named by an assembled theme is registered by
  the host. 'System' is always considered available. Returns the list of
  missing families (empty = all good) so the host can warn or throw.

  @param {Object} theme     - assembled theme ({ Font: { family } })
  @param {Array}  families  - family names the host has registered

  @return {Array} - missing family names (empty when all registered)
  *********************************************************************/
  findUnregisteredFamilies: function (theme, families) {

    // Index the registered family names
    const registered = {};
    (families || []).forEach(function (f) {
      // Mark the family as registered
      registered[f] = true;
    });
    registered['System'] = true;

    // Collect the families the theme uses
    const used = (theme && theme.Font && theme.Font.family) || {};
    const missing = [];
    Object.keys(used).forEach(function (role) {
      // Read the family name
      const fam = used[role];

      // Collect each unregistered family once
      if (fam && !registered[fam] && missing.indexOf(fam) === -1) {
        missing.push(fam);
      }
    });

    // Return the missing family names
    return missing;

  }

};////////////////////////////// Public Functions END ////////////////////////



//////////////////////////Private Functions START/////////////////////////////
const _Validators = { // Private helpers accessible within this module only

  /********************************************************************
  Build an Error carrying a stable .code from the error catalog, so
  callers can branch on `code` rather than message text.

  @param {Object} err    - catalog entry { code, message }
  @param {String} detail - optional context appended to the message

  @return {Error} - Error instance with .code set
  *********************************************************************/
  fail: function (err, detail) {

    // Build the error from the catalog entry
    const e = new Error(detail ? err.message + ' ' + detail : err.message);
    e.code = err.code;
    // Return the finished error
    return e;
  },

  /********************************************************************
  True for a plain object (not null, not an array).

  @param {*} v - value to test

  @return {Boolean} - true when v is a non-array object
  *********************************************************************/
  isObject: function (v) {

    // Return whether the value is a non-null object other than an array
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

};//////////////////////////Private Functions END/////////////////////////////
