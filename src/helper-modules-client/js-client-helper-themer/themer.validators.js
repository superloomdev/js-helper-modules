// Info: Validators for helper-themer.
//
// Receives Lib and ERRORS by injection from the loader.
// Never self-requires the error catalog or data files.
//
// This module is a pure engine, so every validator throws rather than
// returning an error object: a malformed template or a bad argument can only
// reach the engine through a caller bug. A host that accepts a theme document
// from a network response validates it before handing it here.


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Module-root factory loader. Captures the injected Lib and error
catalog per instance and returns an isolated Validators object.

@param {Object} shared_libs - Lib container with Utils
@param {Object} errors - Frozen error catalog owned by the main module
@param {Object} color - Color part, used to parse ramp entries

@return {Object} - Public Validators interface
*********************************************************************/
export default function loader (shared_libs, errors, color) {

  // Assign injected dependencies so the public object can close over them
  const Lib = shared_libs;
  const ERRORS = errors;
  const Color = color;

  // Return the built interface
  return createInterface(Lib, ERRORS, Color);

};/////////////////////////// Module-Loader END /////////////////////////////////



// Shared dependency injected by loader
// Error catalog injected by loader (never self-required)
// Color part injected by loader for ramp color parsing

// The variant keys a template may carry (v9): a form class or a platform
const VARIANT_FORMS = Object.freeze(['compact', 'medium', 'expanded']);
const VARIANT_PLATFORMS = Object.freeze(['web', 'ios', 'android', 'macos', 'windows']);
const VARIANT_NAMES = Object.freeze(
  VARIANT_FORMS.map(function (f) {
    // Return the form key
    return 'form.' + f;
  }).concat(VARIANT_PLATFORMS.map(function (p) {
    // Return the platform key
    return 'platform.' + p;
  }))
);
// The variant selection keys an options bundle may carry
const VARIANT_SELECTION_KEYS = Object.freeze({ form: VARIANT_FORMS, platform: VARIANT_PLATFORMS });
// The adaptive modes the options bundle accepts
const ADAPTIVE_MODES = Object.freeze(['auto', 'fixed']);

const createInterface = function (Lib, ERRORS, Color) {

  // Findings accumulator. Null means throwing mode, which is what resolution
  // uses: the first bad field is the one worth naming. An array means collecting
  // mode, which is what a build tool checking a theme package wants, because a
  // list of every problem beats one problem discovered five times in a row.
  let collector = null;

  /////////////////////////// Public Functions START /////////////////////////////
  const Validators = {


    // ~~~~~~~~~~~~~~~~~~~~ Load Time ~~~~~~~~~~~~~~~~~~~~
    // Runs once per loader call, before any derivation happens.

    /********************************************************************
    Validate the merged config object. Throws on any misconfiguration
    so the module fails at startup rather than at first render.

    @param {Object} CONFIG - Merged config for this instance

    @return {void}
    *********************************************************************/
    validateConfig: function (CONFIG) {

      // A wrong root size silently rescales every rem the web emitter produces
      if (!Lib.Utils.isNumber(CONFIG.BASE_FONT_SIZE) || !Number.isFinite(CONFIG.BASE_FONT_SIZE) || CONFIG.BASE_FONT_SIZE <= 0) {
        _Validators.fail('CONFIG.BASE_FONT_SIZE', ERRORS.MUST_BE_POSITIVE_NUMBER);
      }

      // A capacity below one would evict the entry it just stored
      if (!Lib.Utils.isNumber(CONFIG.CACHE_CAPACITY) || !Number.isFinite(CONFIG.CACHE_CAPACITY) || CONFIG.CACHE_CAPACITY < 1 || Math.floor(CONFIG.CACHE_CAPACITY) !== CONFIG.CACHE_CAPACITY) {
        _Validators.fail('CONFIG.CACHE_CAPACITY', ERRORS.MUST_BE_CACHE_CAPACITY);
      }

      // Guard the toggle so a truthy string does not read as an enabled cache
      if (!Lib.Utils.isBoolean(CONFIG.CACHE_ENABLED)) {
        _Validators.fail('CONFIG.CACHE_ENABLED', ERRORS.MUST_BE_BOOLEAN);
      }

      // Ratios outside the representable range make the correction pass unsatisfiable
      if (!Lib.Utils.isNumber(CONFIG.MIN_CONTRAST_RATIO) || CONFIG.MIN_CONTRAST_RATIO < 1 || CONFIG.MIN_CONTRAST_RATIO > 21) {
        _Validators.fail('CONFIG.MIN_CONTRAST_RATIO', ERRORS.MUST_BE_CONTRAST_RATIO);
      }

      // DEFAULT_TYPE_SCALE must be a string naming a known generator after merge
      if (!Lib.Utils.isString(CONFIG.DEFAULT_TYPE_SCALE)) {
        _Validators.fail('CONFIG.DEFAULT_TYPE_SCALE', ERRORS.MUST_BE_KNOWN_SCALE);
      }

      // SCALE_GENERATORS must be a plain object of functions
      if (!Lib.Utils.isObject(CONFIG.SCALE_GENERATORS) || Array.isArray(CONFIG.SCALE_GENERATORS)) {
        _Validators.fail('CONFIG.SCALE_GENERATORS', ERRORS.MUST_BE_PLAIN_OBJECT);
      }

      // Read the declared generator names
      const generatorKeys = Object.keys(CONFIG.SCALE_GENERATORS);

      // Check each declared generator
      for (let i = 0; i < generatorKeys.length; i++) {

        // Refuse a non-function generator
        if (!Lib.Utils.isFunction(CONFIG.SCALE_GENERATORS[generatorKeys[i]])) {
          _Validators.fail('CONFIG.SCALE_GENERATORS.' + generatorKeys[i], ERRORS.MUST_BE_KNOWN_SCALE);
        }
      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Reporting ~~~~~~~~~~~~~~~~~~~~
    // The build-time surface, which gathers findings instead of raising them.

    /********************************************************************
    Run the template checks in collecting mode and return every
    finding rather than throwing on the first.

    @param {*} template - Value to check as a template

    @return {Object} - Check result
    @return {Boolean} .success - True when no finding was recorded
    @return {String[]} .errors - Every finding, in the order found
    *********************************************************************/
    checkTemplate: function (template) {

      // A non-object has no fields to go on checking, so it is reported alone
      if (!Lib.Utils.isObject(template)) {

        return {
          success: false,
          errors: ['[helper-themer] template ' + ERRORS.MUST_BE_PLAIN_OBJECT]
        };

      }

      // Divert failures into a list for the duration of this call
      const found = [];
      collector = found;

      // Restore throwing mode whatever happens, so one bad call cannot leave the
      // module collecting and turn a later resolve into a silent pass
      try {

        // Reuse the same checks the throwing path runs, so the two cannot diverge
        Validators.validateTemplate(template);

      } finally {

        collector = null;

      }

      // Return the collected report
      return {
        success: Lib.Utils.isEmptyArray(found),
        errors: found
      };

    },


    // ~~~~~~~~~~~~~~~~~~~~ Per Call ~~~~~~~~~~~~~~~~~~~~
    // Runs on every public call, before the engine reads the argument.

    /********************************************************************
    Validate the structural shape of a template. Checks the sections
    the engine reads, not the meaning of individual token entries;
    entry-level rules are enforced during resolution where the token
    name is known.

    @param {*} template - Value to validate as a template

    @return {void}
    *********************************************************************/
    validateTemplate: function (template) {

      // Reject a missing or non-object template before any property read
      if (!Lib.Utils.isObject(template) || Array.isArray(template)) {
        _Validators.fail('template', ERRORS.MUST_BE_PLAIN_OBJECT);
      }

      // The token map is the one section the engine cannot derive without
      if (!Lib.Utils.isObject(template.tokens) || Array.isArray(template.tokens)) {
        _Validators.fail('template.tokens', ERRORS.MUST_BE_PLAIN_OBJECT);
      }

      // Metadata drives platform availability and emitter selection
      if (!Lib.Utils.isNullOrUndefined(template.meta) && (!Lib.Utils.isObject(template.meta) || Array.isArray(template.meta))) {
        _Validators.fail('template.meta', ERRORS.MUST_BE_PLAIN_OBJECT);
      }

      // Scale seeds feed every generator entry
      if (!Lib.Utils.isNullOrUndefined(template.scales) && (!Lib.Utils.isObject(template.scales) || Array.isArray(template.scales))) {
        _Validators.fail('template.scales', ERRORS.MUST_BE_PLAIN_OBJECT);
      }

      // The palette is the operand pool for hue and contrast rules
      if (!Lib.Utils.isNullOrUndefined(template.palette) && (!Lib.Utils.isObject(template.palette) || Array.isArray(template.palette))) {
        _Validators.fail('template.palette', ERRORS.MUST_BE_PLAIN_OBJECT);
      }

      // The ramp is the ordered neutral scale for ramp-relative rules
      if (!Lib.Utils.isNullOrUndefined(template.ramp)) {

        // Require a non-empty array
        if (!Array.isArray(template.ramp) || Lib.Utils.isEmptyArray(template.ramp)) {
          _Validators.fail('template.ramp', ERRORS.MUST_BE_NON_EMPTY_ARRAY);
        }

        // Check each ramp step
        for (let i = 0; i < template.ramp.length; i++) {

          // Refuse a non-color step
          if (!Lib.Utils.isString(template.ramp[i]) || !_Validators.isParsableColor(template.ramp[i])) {
            _Validators.fail('template.ramp[' + i + ']', ERRORS.MUST_BE_COLOR);
          }
        }
      }

      // Polarity must be exactly light or dark when present
      if (!Lib.Utils.isNullOrUndefined(template.polarity)) {

        // Refuse an unknown polarity
        if (template.polarity !== 'light' && template.polarity !== 'dark') {
          _Validators.fail('template.polarity', ERRORS.MUST_BE_KNOWN_POLARITY);
        }
      }

      // Contrast rules must be an array of [String, String, Number?]
      if (!Lib.Utils.isNullOrUndefined(template.contrast_rules)) {

        // Require an array of rules
        if (!Array.isArray(template.contrast_rules)) {
          _Validators.fail('template.contrast_rules', ERRORS.MUST_BE_VALID_CONTRAST_RULE);
        }

        // Check each rule
        for (let i = 0; i < template.contrast_rules.length; i++) {
          const rule = template.contrast_rules[i];

          // Refuse a malformed rule
          if (!Array.isArray(rule) || rule.length < 2 || rule.length > 3
            || !Lib.Utils.isString(rule[0]) || !Lib.Utils.isString(rule[1])
            || (rule.length === 3 && !Lib.Utils.isNumber(rule[2]))
            || !Object.prototype.hasOwnProperty.call(template.tokens, rule[0])
            || !Object.prototype.hasOwnProperty.call(template.tokens, rule[1])) {
            _Validators.fail('template.contrast_rules[' + i + ']', ERRORS.MUST_BE_VALID_CONTRAST_RULE);
          }
        }
      }

      // Validate the nested base size here so a bad seed fails before resolution
      if (Lib.Utils.isObject(template.scales) && !Array.isArray(template.scales) && !Lib.Utils.isNullOrUndefined(template.scales.base_font_size)) {
        Validators.assertPositiveNumber(template.scales.base_font_size, 'template.scales.base_font_size');
      }

      // Variants (v9): named token-pin bundles the variant option selects.
      // Entry values are checked where every token pin is, during resolution
      _Validators.checkVariants(template.variants);

    },


    /********************************************************************
    Validate that every token metadata entry names a known emitter group.
    Collects the whole offending set before throwing so one boot reports
    every gap rather than one per run.

    @param {Object} meta - Template metadata map (token name to entry)
    @param {String[]} knownGroups - Emitter group names the engine provides

    @return {void}
    *********************************************************************/
    validateGroups: function (meta, knownGroups) {

      // No metadata means every token defaults to raw, which is always valid
      if (Lib.Utils.isNullOrUndefined(meta)) {
        return;
      }

      // Collect every token whose group is not recognized, naming them all at once
      const unknown = [];

      // Read the token names
      const names = Object.keys(meta);

      // Check each metadata entry
      for (let i = 0; i < names.length; i++) {

        // Read the entry
        const entry = meta[names[i]];

        // An entry without a group defaults to raw, which is always valid
        if (Lib.Utils.isNullOrUndefined(entry) || Lib.Utils.isNullOrUndefined(entry.group)) {
          continue;
        }

        // A non-string group is a defect the resolution would also catch,
        // but naming it here gives the field path before resolution begins
        if (!Lib.Utils.isString(entry.group)) {
          unknown.push(names[i] + ' (group: ' + String(entry.group) + ')');
          continue;
        }

        // Collect an unknown group
        if (!Lib.Utils.inArray(knownGroups, entry.group)) {
          unknown.push(names[i] + ' (group: ' + entry.group + ')');
        }

      }

      // Report the complete unknown set in one throw
      if (!Lib.Utils.isEmptyArray(unknown)) {
        throw new TypeError(
          '[helper-themer] tokens ' + unknown.join(', ') + ' ' + ERRORS.MUST_BE_KNOWN_GROUP
        );
      }

    },


    /********************************************************************
    Validate a layer stack. Each layer is a sparse overlay applied in
    array order, so a malformed entry would silently skip its pins.

    @param {*} layers - Value to validate as a layer array

    @return {void}
    *********************************************************************/
    validateLayers: function (layers) {

      // The cascade is ordered, so the argument must be an array and not a map
      if (!Array.isArray(layers)) {
        _Validators.fail('layers', ERRORS.MUST_BE_LAYER_ARRAY);
      }

      // Check each entry so the failure names the offending index
      for (let i = 0; i < layers.length; i++) {

        // Refuse a non-object layer
        if (!Lib.Utils.isObject(layers[i]) || Array.isArray(layers[i])) {
          _Validators.fail('layers[' + i + ']', ERRORS.MUST_BE_PLAIN_OBJECT);
        }

        // Polarity in a layer must be exactly light or dark when present
        if (!Lib.Utils.isNullOrUndefined(layers[i].polarity)) {

          // Refuse an unknown polarity
          if (layers[i].polarity !== 'light' && layers[i].polarity !== 'dark') {
            _Validators.fail('layers[' + i + '].polarity', ERRORS.MUST_BE_KNOWN_POLARITY);
          }
        }

        // Token pins must be a plain object, never an array
        if (!Lib.Utils.isNullOrUndefined(layers[i].tokens) && (!Lib.Utils.isObject(layers[i].tokens) || Array.isArray(layers[i].tokens))) {
          _Validators.fail('layers[' + i + '].tokens', ERRORS.MUST_BE_PLAIN_OBJECT);
        }

        // Read the layer's scale pins
        const scales = layers[i].scales;

        // Skip a layer with no scale pins
        if (Lib.Utils.isNullOrUndefined(scales)) {
          continue;
        }

        // Refuse a non-object scales map
        if (!Lib.Utils.isObject(scales) || Array.isArray(scales)) {
          _Validators.fail('layers[' + i + '].scales', ERRORS.MUST_BE_PLAIN_OBJECT);
        }

        // Check each pinned scale
        for (const name of Object.keys(scales)) {
          const path = 'layers[' + i + '].scales.' + name;

          // Check the root size as a number
          if (name === 'base_font_size') {
            Validators.assertPositiveNumber(scales[name], path);
          } else if (!Lib.Utils.isObject(scales[name]) || Array.isArray(scales[name])) {
            // Refuse a non-object seed
            _Validators.fail(path, ERRORS.MUST_BE_PLAIN_OBJECT);
          }
        }

      }

    },


    /********************************************************************
    Validate the per-call options bundle.

    @param {*} options - Value to validate as an options object

    @return {void}
    *********************************************************************/
    validateOptions: function (options) {

      // Absent options are legitimate: every key has a config-level default
      if (Lib.Utils.isNullOrUndefined(options)) {
        return;
      }

      // Reject a non-object so a misplaced positional argument fails loudly
      if (!Lib.Utils.isObject(options) || Array.isArray(options)) {
        _Validators.fail('options', ERRORS.MUST_BE_PLAIN_OBJECT);
      }

      // Every option key is one of five; anything else is a caller bug and fails by name
      for (const key of Object.keys(options)) {

        // Refuse an unknown option key
        if (key !== 'contrast' && key !== 'min_contrast_ratio' && key !== 'motion_factor' && key !== 'variant' && key !== 'adaptive') {
          _Validators.fail('options.' + key, ERRORS.MUST_BE_KNOWN_OPTION);
        }
      }

      // An unsatisfiable ratio would loop the correction pass to no purpose
      if (!Lib.Utils.isNullOrUndefined(options.min_contrast_ratio)) {
        Validators.assertContrastRatio(options.min_contrast_ratio, 'options.min_contrast_ratio');
      }

      // The motion factor scales durations, so it is a proportion by definition
      if (!Lib.Utils.isNullOrUndefined(options.motion_factor)) {
        Validators.assertUnitInterval(options.motion_factor, 'options.motion_factor');
      }

      // Contrast mode must be correct or report when present
      if (options.contrast !== undefined && options.contrast !== 'correct' && options.contrast !== 'report') {
        _Validators.fail('options.contrast', ERRORS.MUST_BE_KNOWN_CONTRAST_MODE);
      }

      // The variant selection (v9): a form and a platform, each naming a
      // variant the contract allows
      if (!Lib.Utils.isNullOrUndefined(options.variant)) {

        // Refuse a non-object variant
        if (!Lib.Utils.isObject(options.variant) || Array.isArray(options.variant)) {
          _Validators.fail('options.variant', ERRORS.MUST_BE_PLAIN_OBJECT);
        }

        // Check each selection key
        for (const key of Object.keys(options.variant)) {
          const allowed = VARIANT_SELECTION_KEYS[key];

          // Refuse an unknown or out-of-list selection
          if (allowed === undefined || !Lib.Utils.inArray(allowed, options.variant[key])) {
            _Validators.fail('options.variant.' + key, ERRORS.MUST_BE_KNOWN_VARIANT_SELECTION);
          }
        }
      }

      // The adaptive mode (v9): auto applies the selection, fixed ignores it
      if (!Lib.Utils.isNullOrUndefined(options.adaptive) && !Lib.Utils.inArray(ADAPTIVE_MODES, options.adaptive)) {
        _Validators.fail('options.adaptive', ERRORS.MUST_BE_KNOWN_ADAPTIVE_MODE);
      }
    },


    /********************************************************************
    Validate a platform name against the emitters this engine ships.

    @param {*} platform - Value to validate as a platform name

    @param {String[]} supported - Platform names the engine emits for

    @return {void}
    *********************************************************************/
    validatePlatform: function (platform, supported) {

      // An unknown platform would otherwise return a token map with no emitters applied
      if (!Lib.Utils.isString(platform) || !Lib.Utils.inArray(supported, platform)) {
        _Validators.fail('platform', ERRORS.MUST_BE_PLATFORM);
      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Contract Validation ~~~~~~~~~~~~~~~~~~~~
    // Checking a theme against the Superloom token contract.

    /********************************************************************
    Validate a resolved theme against the token contract.

    Returns { success, errors, warnings }. Throws TypeError when
    theme, theme.tokens, options.required, or options.supported is malformed; reports
    every content finding.

    - Missing required tokens produce CONTRACT_MISSING_TOKEN errors.
    - Unknown tokens produce CONTRACT_UNKNOWN_TOKEN errors.
    - Invalid literal values produce CONTRACT_INVALID_VALUE errors.
    - Unsupported tokens produce CONTRACT_UNSUPPORTED_TOKEN warnings
      when options.supported is supplied. Warnings do not affect success.
    - Alias strings are accepted for any type without type checking.
    - Rule and generator objects are accepted for color, number, and
      typeSet types without checking generated output.

    @param {Object} theme - A theme object with a tokens map
    @param {Object} [options] - Validation options
    @param {String[]} [options.required] - Token names that must be present
    @param {String[]} [options.supported] - Token names this consumer supports
    @param {Object} contract - The contract registry from themer.contract.js

    @return {Object} - Validation result
    @return {Boolean} .success - True when errors is empty
    @return {Object[]} .errors - One entry per contract error
    @return {Object[]} .warnings - One entry per unsupported token warning
    *********************************************************************/
    validateContract: function (theme, options, contract) {

      // Argument shape is a caller bug, so it throws; content findings are reported
      if (!Lib.Utils.isObject(theme) || Array.isArray(theme)) {
        _Validators.fail('theme', ERRORS.MUST_BE_PLAIN_OBJECT);
      }

      // Require the token map
      if (!Lib.Utils.isObject(theme.tokens) || Array.isArray(theme.tokens)) {
        _Validators.fail('theme.tokens', ERRORS.MUST_BE_PLAIN_OBJECT);
      }

      // Read the options bundle
      const opts = options || {};

      // Refuse a non-object options bundle
      if (!Lib.Utils.isObject(opts) || Array.isArray(opts)) {
        _Validators.fail('options', ERRORS.MUST_BE_PLAIN_OBJECT);
      }

      // Require string names in the required-token list
      if (opts.required !== undefined && !_Validators.isStringArray(opts.required)) {
        _Validators.fail('options.required', ERRORS.MUST_BE_STRING_ARRAY);
      }

      // Require string names in the supported-token list
      if (opts.supported !== undefined && !_Validators.isStringArray(opts.supported)) {
        _Validators.fail('options.supported', ERRORS.MUST_BE_STRING_ARRAY);
      }

      // Collect the report pieces
      const errors = [];
      const warnings = [];
      const tokens = theme.tokens;
      const contractTokens = contract.tokens;
      const contractGroups = contract.groups;

      // Check required tokens: each must be present in the theme
      const required = opts.required || [];

      // Check each required token
      for (let i = 0; i < required.length; i++) {

        // Record a missing required token
        if (!Object.prototype.hasOwnProperty.call(tokens, required[i])) {
          errors.push(_Validators.contractEntry('CONTRACT_MISSING_TOKEN', required[i]));
        }
      }

      // Check every token in the theme against the contract
      const themeKeys = Object.keys(tokens);

      // Check each theme token
      for (let i = 0; i < themeKeys.length; i++) {
        // Read the token name and value
        const name = themeKeys[i];
        const value = tokens[name];

        // Unknown tokens are contract errors
        if (!Object.prototype.hasOwnProperty.call(contractTokens, name)) {
          errors.push(_Validators.contractEntry('CONTRACT_UNKNOWN_TOKEN', name));
          continue;
        }

        // Unsupported tokens are warnings when supported is supplied
        if (opts.supported && !Lib.Utils.inArray(opts.supported, name)) {
          warnings.push(_Validators.contractEntry('CONTRACT_UNSUPPORTED_TOKEN', name));
        }

        // Skip value type checking for aliases and rule/generator objects
        if (_Validators.isAlias(value)) {
          continue;
        }

        // Skip checking a rule or generator of a checked type
        if (_Validators.isRuleOrGenerator(value)) {
          // Read the token's declared type
          const tokenDef = contractTokens[name];
          const groupDef = contractGroups[tokenDef.group];

          // Skip a type the generator can produce
          if (groupDef.type === 'color' || groupDef.type === 'number' || groupDef.type === 'typeSet') {
            continue;
          }
        }

        // Type-check the literal value
        const tokenDef = contractTokens[name];
        const groupDef = contractGroups[tokenDef.group];
        const typeError = _Validators.checkContractValue(name, value, tokenDef, groupDef);

        // Record a type failure
        if (typeError) {
          errors.push(typeError);
        }
      }

      // Return the contract report
      return {
        success: Lib.Utils.isEmptyArray(errors),
        errors: errors,
        warnings: warnings
      };

    },


    // ~~~~~~~~~~~~~~~~~~~~ Shared Assertions ~~~~~~~~~~~~~~~~~~~~
    // Called by the engine during resolution, where the token name is known.

    /********************************************************************
    Assert that a value is a number greater than zero.

    @param {*} value - Value to check
    @param {String} path - Dotted field path for the message

    @return {void}
    *********************************************************************/
    assertPositiveNumber: function (value, path) {

      // Reject NaN as well as non-numbers, which a raw typeof would admit
      if (!Lib.Utils.isNumber(value) || !Number.isFinite(value) || value <= 0) {
        _Validators.fail(path, ERRORS.MUST_BE_POSITIVE_NUMBER);
      }

    },


    /********************************************************************
    Assert that a value is a number of zero or greater.

    @param {*} value - Value to check
    @param {String} path - Dotted field path for the message

    @return {void}
    *********************************************************************/
    assertNonNegativeNumber: function (value, path) {

      // Zero is legitimate here, so the bound differs from the positive check
      if (!Lib.Utils.isNumber(value) || !Number.isFinite(value) || value < 0) {
        _Validators.fail(path, ERRORS.MUST_BE_NON_NEGATIVE_NUMBER);
      }

    },


    /********************************************************************
    Assert that a value is a proportion between 0 and 1 inclusive.

    @param {*} value - Value to check
    @param {String} path - Dotted field path for the message

    @return {void}
    *********************************************************************/
    assertUnitInterval: function (value, path) {

      // Values outside the interval would invert or overshoot the scaled duration
      if (!Lib.Utils.isNumber(value) || !Number.isFinite(value) || value < 0 || value > 1) {
        _Validators.fail(path, ERRORS.MUST_BE_UNIT_INTERVAL);
      }

    },


    /********************************************************************
    Assert that a value is a contrast ratio between 1 and 21 inclusive.

    @param {*} value - Value to check
    @param {String} path - Dotted field path for the message

    @return {void}
    *********************************************************************/
    assertContrastRatio: function (value, path) {

      // 21 is the maximum ratio any color pair can reach, so above it never satisfies
      if (!Lib.Utils.isNumber(value) || !Number.isFinite(value) || value < 1 || value > 21) {
        _Validators.fail(path, ERRORS.MUST_BE_CONTRAST_RATIO);
      }

    },


    /********************************************************************
    Throw a programmer error naming a field and the rule it broke.
    Exposed so the engine raises failures in the same format the
    validators do.

    @param {String} path - Dotted field path that is wrong
    @param {String} rule - Expected-shape clause from the error catalog

    @return {void}
    *********************************************************************/
    fail: function (path, rule) {

      // Delegate so the message format lives in exactly one place
      _Validators.fail(path, rule);

    }

  };/////////////////////////// Public Functions END //////////////////////////////


  /////////////////////////// Private Functions START ////////////////////////////
  const _Validators = {

    /********************************************************************
    Compose and throw a programmer-error message.

    The shape is the framework's programmer-error format: an alias
    prefix, the field path that is wrong, and the constraint it failed.

    @param {String} path - Dotted field path that is wrong
    @param {String} rule - Expected-shape clause from the error catalog

    @return {void}
    *********************************************************************/
    fail: function (path, rule) {

      // Compose once, so both modes report the identical wording
      const message = '[helper-themer] ' + path + ' ' + rule;

      // Collecting mode records and lets the remaining checks run
      if (collector) {
        collector.push(message);

        return;
      }

      // Throwing mode is the default, because a pure engine has no operational failures
      throw new TypeError(message);

    },


    /********************************************************************
    Check a template's variants section (v9). Every key names a form or
    platform variant the contract allows; every entry is a plain object
    carrying only a tokens object of pins, resolved through the same
    rules as a layer's.
    Each shape fault fails by name; a token pin's content fault is the
    one resolution already checks.
    Absent or undefined variants are legitimate: a template may ship none.

    @param {*} variants - Value to check as the variants map

    @return {void}
    *********************************************************************/
    checkVariants: function (variants) {

      // Pass when no variants are declared
      if (Lib.Utils.isNullOrUndefined(variants)) {
        return;
      }


      // Refuse a non-object variants map
      if (!Lib.Utils.isObject(variants) || Array.isArray(variants)) {
        _Validators.fail('template.variants', ERRORS.MUST_BE_PLAIN_OBJECT);
      }


      // Read the variant names
      const keys = Object.keys(variants);

      // Check each variant
      for (let i = 0; i < keys.length; i++) {
        // Read the variant key and path
        const key = keys[i];
        const path = 'template.variants.' + key;

        // Refuse an unknown variant name
        if (!Lib.Utils.inArray(VARIANT_NAMES, key)) {
          _Validators.fail(path, ERRORS.MUST_BE_KNOWN_VARIANT);
        }


        // Read the variant entry
        const entry = variants[key];

        // Refuse a non-object variant entry
        if (!Lib.Utils.isObject(entry) || Array.isArray(entry)) {
          _Validators.fail(path, ERRORS.MUST_BE_PLAIN_OBJECT);
        }

        // Read the entry's fields
        const fields = Object.keys(entry);

        // Refuse any field other than tokens
        for (let j = 0; j < fields.length; j++) {

          // Fail the extra field
          if (fields[j] !== 'tokens') {
            _Validators.fail(path + '.' + fields[j], ERRORS.MUST_BE_VARIANT_TOKENS_ONLY);
          }
        }

        // Require the tokens object
        if (!Lib.Utils.isObject(entry.tokens) || Array.isArray(entry.tokens)) {
          _Validators.fail(path + '.tokens', ERRORS.MUST_BE_PLAIN_OBJECT);
        }
      }

    },


    /********************************************************************
    Build one contract finding.

    @param {String} code - Catalog key, one of the four CONTRACT_* names
    @param {String} token - Token name the finding is about

    @return {Object} - { code, token, message }
    *********************************************************************/
    contractEntry: function (code, token) {

      // The catalog owns the wording; the entry carries the key so callers branch on it
      return {
        code: code,
        token: token,
        message: '[helper-themer] ' + token + ' ' + ERRORS[code].message
      };

    },


    /********************************************************************
    Report whether a value is an array of strings.

    @param {*} value - Value to test

    @return {Boolean} - True for an array whose every element is a string
    *********************************************************************/
    isStringArray: function (value) {

      // Every list option is a set of token names, so any non-string element is a bug
      return Array.isArray(value) && value.every(function (item) {
        // Return whether the item is a string
        return Lib.Utils.isString(item);
      });

    },


    /********************************************************************
    Report whether the color part can parse a value.

    @param {*} value - Candidate color string

    @return {Boolean} - True when parseHex accepts it
    *********************************************************************/
    isParsableColor: function (value) {

      // The parser throws on a malformed color, so its verdict is the test
      try {
        Color.parseHex(value);
        return true;
      } catch {
        // Report the value unparsable
        return false;
      }

    },


    /********************************************************************
    Report whether a value is an alias string in braces.

    @param {*} value - Value to test

    @return {Boolean} - True when the value is an alias string
    *********************************************************************/
    isAlias: function (value) {

      // An alias is a string wrapped in braces, such as '{color.background}'
      return Lib.Utils.isString(value) && value.length >= 2
        && value[0] === '{' && value[value.length - 1] === '}';

    },


    /********************************************************************
    Report whether a value is a rule or generator object.

    Rule objects carry an `op` field; generator objects carry a
    `scale` field. Both are accepted for color, number, and typeSet
    types without checking their output.

    @param {*} value - Value to test

    @return {Boolean} - True when the value is a rule or generator
    *********************************************************************/
    isRuleOrGenerator: function (value) {

      // Must be a plain object, not an array
      if (!Lib.Utils.isObject(value) || Array.isArray(value)) {
        return false;
      }

      // A rule object carries an op field
      if (Object.prototype.hasOwnProperty.call(value, 'op')) {
        return true;
      }

      // A generator object carries a scale field
      if (Object.prototype.hasOwnProperty.call(value, 'scale')) {
        return true;
      }

      // Report neither shape
      return false;

    },


    /********************************************************************
    Check a literal value against its contract type.

    @param {String} name - Token name
    @param {*} value - Literal value from the theme
    @param {Object} tokenDef - Contract token definition
    @param {Object} groupDef - Contract group definition

    @return {Object|undefined} - Error entry, or undefined when valid
    *********************************************************************/
    checkContractValue: function (name, value, tokenDef, groupDef) {

      // Read the declared type
      const type = groupDef.type;

      // color: lowercase #rrggbb or #rrggbbaa, or rgba(...)
      if (type === 'color') {

        // Report an invalid color
        if (!Lib.Utils.isString(value) || !_Validators.isValidColor(value)) {
          return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
        }
        return undefined;
      }

      // viewport: object with viewport: true and vw >= 0 (v2 C3)
      if (tokenDef.emit === 'viewport') {

        // Report an invalid viewport
        if (!_Validators.isValidViewport(value)) {
          return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
        }
        return undefined;
      }

      // number: finite number; groups with range: [min, max] enforce it
      if (type === 'number') {

        // Report a non-finite number
        if (!Lib.Utils.isNumber(value) || !Number.isFinite(value)) {
          return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
        }

        // Enforce the declared range
        if (Array.isArray(groupDef.range)) {

          // Report an out-of-range number
          if (value < groupDef.range[0] || value > groupDef.range[1]) {
            return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
          }
        }
        // Pass a valid number
        return undefined;
      }

      // typeSet: object with type_set, font_size, line_height_px, etc.
      if (type === 'typeSet') {

        // Report an invalid type set
        if (!_Validators.isValidTypeSet(value)) {
          return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
        }
        return undefined;
      }

      // font: family strings or weight integers
      if (type === 'font') {

        // Report an invalid font
        if (!_Validators.isValidFont(name, value)) {
          return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
        }
        return undefined;
      }

      // motion: duration (number >= 0), easing (array of 4 or segments object), or spring object
      if (type === 'motion') {

        // Check a spring motion
        if (tokenDef.emit === 'spring') {

          // Report an invalid spring
          if (!_Validators.isValidSpring(value)) {
            return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
          }
        } else if (tokenDef.emit === 'easing') {

          // Check the segments form
          if (Lib.Utils.isObject(value) && !Array.isArray(value) && value.segments === true) {

            // Report invalid segments
            if (!_Validators.isValidSegments(value)) {
              return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
            }
          } else if (!Array.isArray(value) || value.length !== 4
            || !value.every(function (n) {
              // Return whether the entry is finite
              return Lib.Utils.isNumber(n) && Number.isFinite(n);
            })) {
            // Report a malformed easing array
            return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
          }
        } else {

          // Report an invalid duration
          if (!Lib.Utils.isNumber(value) || !Number.isFinite(value) || value < 0) {
            return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
          }
        }
        return undefined;
      }

      // enum: string in the token's values list
      if (type === 'enum') {
        // Read the allowed values
        const allowed = tokenDef.values || [];

        // Report a value outside the list
        if (!Lib.Utils.isString(value) || !Lib.Utils.inArray(allowed, value)) {
          return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
        }
        // Pass a listed value
        return undefined;
      }

      // shadow: object with shadow: true and layers array
      if (type === 'shadow') {

        // Report an invalid shadow
        if (!_Validators.isValidShadow(value)) {
          return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
        }
        return undefined;
      }

      // icon: object with icon: true, a viewBox and non-empty path data (v4)
      if (type === 'icon') {

        // Report an invalid icon
        if (!_Validators.isValidIcon(value)) {
          return _Validators.contractEntry('CONTRACT_INVALID_VALUE', name);
        }
        return undefined;
      }

      // Unknown type: no check
      return undefined;

    },


    /********************************************************************
    Test whether a string is a valid color literal.

    Accepts lowercase #rrggbb, #rrggbbaa, and rgba(...) with numeric
    channels. Rejects uppercase hex, named colors, hsl, and transparent.

    @param {String} value - Color string to test

    @return {Boolean} - True when valid
    *********************************************************************/
    isValidColor: function (value) {

      // Lowercase six or eight digit hex
      if (/^#[0-9a-f]{6}$/.test(value) || /^#[0-9a-f]{8}$/.test(value)) {
        return true;
      }

      // Numeric rgba with optional alpha
      if (/^rgba\(\d{1,3}, \d{1,3}, \d{1,3}, (0|1|0?\.\d+)\)$/.test(value)) {
        return true;
      }

      // Reject a color outside the accepted hex and rgba forms
      return false;

    },


    /********************************************************************
    Test whether a value is a valid type set.

    @param {*} value - Value to test

    @return {Boolean} - True when valid
    *********************************************************************/
    isValidTypeSet: function (value) {

      // Must be a plain object with type_set: true
      if (!Lib.Utils.isObject(value) || Array.isArray(value)) {
        return false;
      }

      // Reject a missing marker
      if (value.type_set !== true) {
        return false;
      }

      // A ratio line height is not a contract value; the contract uses exact pixels
      if (value.line_height !== undefined) {
        return false;
      }

      // font_size: finite number greater than zero
      if (!Lib.Utils.isNumber(value.font_size) || !Number.isFinite(value.font_size) || value.font_size <= 0) {
        return false;
      }

      // line_height_px: finite number of zero or greater
      if (!Lib.Utils.isNumber(value.line_height_px) || !Number.isFinite(value.line_height_px) || value.line_height_px < 0) {
        return false;
      }

      // letter_spacing: finite number
      if (!Lib.Utils.isNumber(value.letter_spacing) || !Number.isFinite(value.letter_spacing)) {
        return false;
      }

      // weight: integer 100..900 step 100
      if (!Number.isInteger(value.weight) || value.weight < 100 || value.weight > 900 || value.weight % 100 !== 0) {
        return false;
      }

      // font_family: a role name, never a family or a CSS stack
      if (value.font_family !== 'sans' && value.font_family !== 'serif' && value.font_family !== 'mono') {
        return false;
      }

      // v2 C4: optional per-breakpoint overrides
      if (value.breakpoints !== undefined) {

        // Reject a non-object overrides map
        if (!Lib.Utils.isObject(value.breakpoints) || Array.isArray(value.breakpoints)) {
          return false;
        }

        // Read the breakpoint names
        const bpKeys = Object.keys(value.breakpoints);

        // Check each override
        for (let i = 0; i < bpKeys.length; i++) {
          // Read the override
          const bp = value.breakpoints[bpKeys[i]];

          // Reject a non-object override
          if (!Lib.Utils.isObject(bp) || Array.isArray(bp)) {
            return false;
          }

          // Reject a false marker
          if (bp.type_set !== undefined && bp.type_set !== true) {
            return false;
          }

          // Reject a ratio line height
          if (bp.line_height !== undefined) {
            return false;
          }

          // Require a finite positive font size
          if (!Lib.Utils.isNumber(bp.font_size) || !Number.isFinite(bp.font_size) || bp.font_size <= 0) {
            return false;
          }

          // Require finite, nonnegative pixel line height when supplied
          if (bp.line_height_px !== undefined && (!Lib.Utils.isNumber(bp.line_height_px) || !Number.isFinite(bp.line_height_px) || bp.line_height_px < 0)) {
            return false;
          }

          // Require finite letter spacing when supplied
          if (bp.letter_spacing !== undefined && (!Lib.Utils.isNumber(bp.letter_spacing) || !Number.isFinite(bp.letter_spacing))) {
            return false;
          }

          // Require a weight from 100 to 900 in steps of 100
          if (bp.weight !== undefined && (!Number.isInteger(bp.weight) || bp.weight < 100 || bp.weight > 900 || bp.weight % 100 !== 0)) {
            return false;
          }

          // Limit the font family to sans, serif or mono
          if (bp.font_family !== undefined && bp.font_family !== 'sans' && bp.font_family !== 'serif' && bp.font_family !== 'mono') {
            return false;
          }

          // Reject nested overrides
          if (bp.breakpoints !== undefined) {
            return false;
          }
        }
      }

      // Accept the type set and its breakpoint overrides
      return true;

    },


    /********************************************************************
    Test whether a font token value is valid.

    @param {String} name - Token name (font.family.* or font.weight.*)
    @param {*} value - Value to test

    @return {Boolean} - True when valid
    *********************************************************************/
    isValidFont: function (name, value) {

      // font.family.*: non-empty string (a family name the host will register)
      if (name.indexOf('font.family.') === 0) {
        return Lib.Utils.isString(value) && Boolean(value);
      }

      // font.weight.*: integer 100..900 step 100
      if (name.indexOf('font.weight.') === 0) {
        return Number.isInteger(value) && value >= 100 && value <= 900 && value % 100 === 0;
      }

      // Report an unknown font field
      return false;

    },


    /********************************************************************
    Test whether a value is a valid shadow object.

    @param {*} value - Value to test

    @return {Boolean} - True when valid
    *********************************************************************/
    isValidShadow: function (value) {

      // Must be a plain object with shadow: true
      if (!Lib.Utils.isObject(value) || Array.isArray(value)) {
        return false;
      }

      // Reject a missing marker
      if (value.shadow !== true) {
        return false;
      }

      // Must have a layers array
      if (!Array.isArray(value.layers) || Lib.Utils.isEmptyArray(value.layers)) {
        return false;
      }

      // Each layer must have finite x, y, blur, spread and a color string or alias
      for (let i = 0; i < value.layers.length; i++) {
        // Read the layer
        const layer = value.layers[i];

        // Reject a non-object layer
        if (!Lib.Utils.isObject(layer) || Array.isArray(layer)) {
          return false;
        }

        // Check the geometry fields
        for (const field of ['x', 'y', 'blur', 'spread']) {

          // Reject a non-finite field
          if (!Lib.Utils.isNumber(layer[field]) || !Number.isFinite(layer[field])) {
            return false;
          }
        }

        // Reject a negative blur
        if (layer.blur < 0) {
          return false;
        }

        // Reject a bad layer color
        if (!_Validators.isAlias(layer.color) && !(Lib.Utils.isString(layer.color) && _Validators.isValidColor(layer.color))) {
          return false;
        }
        // inset is optional; when present it must be a boolean
        if (layer.inset !== undefined && !Lib.Utils.isBoolean(layer.inset)) {
          return false;
        }
      }

      // level and elevation keys are forbidden
      if (value.level !== undefined || value.elevation !== undefined) {
        return false;
      }

      // Accept the shadow after all layers pass
      return true;

    },


    /********************************************************************
    Test whether a value is a valid viewport literal (v2 C3).

    Accepts { viewport: true, vw: Number } with vw finite and >= 0.
    No other keys are allowed.

    @param {*} value - Value to test

    @return {Boolean} - True when valid
    *********************************************************************/
    isValidViewport: function (value) {

      // Reject a non-object
      if (!Lib.Utils.isObject(value) || Array.isArray(value)) {
        return false;
      }

      // Reject a missing marker
      if (value.viewport !== true) {
        return false;
      }

      // Require a finite, nonnegative viewport width
      if (!Lib.Utils.isNumber(value.vw) || !Number.isFinite(value.vw) || value.vw < 0) {
        return false;
      }

      // Read the key set
      const keys = Object.keys(value);

      // Require only the viewport marker and width
      if (keys.length !== 2) {
        return false;
      }

      // Accept the viewport literal
      return true;

    },


    /********************************************************************
    Test whether a value is a valid spring literal (v2 M10).

    Accepts { spring: true, stiffness, damping, mass } with all three
    finite numbers greater than zero. No other keys are allowed.
    damping is a coefficient in React Native Animated.spring terms,
    not a damping ratio.

    @param {*} value - Value to test

    @return {Boolean} - True when valid
    *********************************************************************/
    isValidSpring: function (value) {

      // Reject a non-object
      if (!Lib.Utils.isObject(value) || Array.isArray(value)) {
        return false;
      }

      // Reject a missing marker
      if (value.spring !== true) {
        return false;
      }

      // Require finite, positive stiffness
      if (!Lib.Utils.isNumber(value.stiffness) || !Number.isFinite(value.stiffness) || value.stiffness <= 0) {
        return false;
      }

      // Require finite, positive damping
      if (!Lib.Utils.isNumber(value.damping) || !Number.isFinite(value.damping) || value.damping <= 0) {
        return false;
      }

      // Require finite, positive mass
      if (!Lib.Utils.isNumber(value.mass) || !Number.isFinite(value.mass) || value.mass <= 0) {
        return false;
      }

      // Read the key set
      const keys = Object.keys(value);

      // Require only the spring marker and its three parameters
      if (keys.length !== 4) {
        return false;
      }

      // Accept the spring literal
      return true;

    },


    /********************************************************************
    Test whether a value is a valid segments literal (v2 M11).

    Accepts { segments: true, curves: Array } where curves has at least
    one entry and every entry is [t, [x1, y1, x2, y2]] with t finite in
    0..1, strictly increasing across entries, and the inner array exactly
    4 finite numbers. No other keys are allowed.

    @param {*} value - Value to test

    @return {Boolean} - True when valid
    *********************************************************************/
    isValidSegments: function (value) {

      // Reject a non-object
      if (!Lib.Utils.isObject(value) || Array.isArray(value)) {
        return false;
      }

      // Reject a missing marker
      if (value.segments !== true) {
        return false;
      }

      // Reject a missing curves list
      if (!Array.isArray(value.curves) || value.curves.length < 1) {
        return false;
      }

      // Track the previous time
      let prevT = -Infinity;

      // Check each curve entry
      for (let i = 0; i < value.curves.length; i++) {
        // Read the entry
        const entry = value.curves[i];

        // Reject a malformed entry
        if (!Array.isArray(entry) || entry.length !== 2) {
          return false;
        }

        // Read the time
        const t = entry[0];

        // Reject a bad or non-increasing time
        if (!Lib.Utils.isNumber(t) || !Number.isFinite(t) || t < 0 || t > 1 || t <= prevT) {
          return false;
        }

        // Read the curve
        const curve = entry[1];

        // Reject a malformed curve
        if (!Array.isArray(curve) || curve.length !== 4 ||
          !curve.every(function (n) {
            // Return whether the number is finite
            return Lib.Utils.isNumber(n) && Number.isFinite(n);
          })) {
          return false;
        }

        // Track the time for the next entry
        prevT = t;
      }

      // Read the key set
      const keys = Object.keys(value);

      // Reject extra keys
      if (keys.length !== 2) {
        return false;
      }

      // Accept the segments after every time and curve passes
      return true;

    },


    /********************************************************************
    Test whether a value is a valid icon literal (v4).

    Shape: { icon: true, viewBox, paths, sizes? }. viewBox is four
    space-separated finite numbers with positive width and height.
    paths is a non-empty list of { d, fillRule? } with non-empty d and
    fillRule one of nonzero or evenodd. sizes, when present, maps
    positive integer pixel sizes to variants { viewBox, paths } of the
    same shape, each in its own coordinate space. No other keys are
    allowed at any level.

    @param {*} value - Candidate icon literal

    @return {Boolean} - True when valid
    *********************************************************************/
    isValidIcon: function (value) {

      // Reject a non-object
      if (!Lib.Utils.isObject(value) || Array.isArray(value)) {
        return false;
      }

      // Reject a missing marker
      if (value.icon !== true) {
        return false;
      }

      // Reject a bad viewBox
      if (!_Validators.isValidViewBox(value.viewBox)) {
        return false;
      }

      // Reject bad paths
      if (!_Validators.isValidIconPaths(value.paths)) {
        return false;
      }

      // sizes: optional map of positive integer keys to { viewBox, paths } variants
      const keys = Object.keys(value);

      // Check the sizes map when present
      if (Object.prototype.hasOwnProperty.call(value, 'sizes')) {

        // Reject a non-object sizes map
        if (!Lib.Utils.isObject(value.sizes) || Array.isArray(value.sizes)) {
          return false;
        }

        // Read the size keys
        const sizeKeys = Object.keys(value.sizes);

        // Check each size variant
        for (let i = 0; i < sizeKeys.length; i++) {
          // Read the variant
          const variant = value.sizes[sizeKeys[i]];

          // Reject a bad size key or shape
          if (!/^[1-9][0-9]*$/.test(sizeKeys[i]) || !Lib.Utils.isObject(variant) || Array.isArray(variant)) {
            return false;
          }

          // Reject a malformed variant
          if (!_Validators.isValidViewBox(variant.viewBox) || !_Validators.isValidIconPaths(variant.paths)
              || Object.keys(variant).length !== 2) {
            return false;
          }
        }

        // Require exactly four keys with sizes
        if (keys.length !== 4) {
          return false;
        }
      } else if (keys.length !== 3) {
        // Reject extra keys without sizes
        return false;
      }

      // Accept the icon and all supplied size variants
      return true;

    },


    /********************************************************************
    Test whether a string is an SVG viewBox: four space-separated
    finite numbers, the last two greater than zero.

    @param {*} value - Candidate viewBox

    @return {Boolean} - True when valid
    *********************************************************************/
    isValidViewBox: function (value) {

      // Reject a non-string
      if (!Lib.Utils.isString(value)) {
        return false;
      }

      // Split the four components
      const parts = value.split(' ');

      // Reject a wrong count
      if (parts.length !== 4) {
        return false;
      }

      // Check each component
      for (let i = 0; i < parts.length; i++) {

        // Reject a non-numeric component
        if (!/^-?[0-9]+(\.[0-9]+)?$/.test(parts[i])) {
          return false;
        }
      }

      // Report whether the size is positive
      return Number(parts[2]) > 0 && Number(parts[3]) > 0;

    },


    /********************************************************************
    Test whether a value is a non-empty list of icon path entries,
    each { d, fillRule? } with a non-empty d and no other keys.

    @param {*} value - Candidate path list

    @return {Boolean} - True when valid
    *********************************************************************/
    isValidIconPaths: function (value) {

      // Reject a missing path list
      if (!Array.isArray(value) || Lib.Utils.isEmptyArray(value)) {
        return false;
      }

      // Check each path
      for (let i = 0; i < value.length; i++) {
        // Read the path
        const path = value[i];

        // Reject a non-object path
        if (!Lib.Utils.isObject(path) || Array.isArray(path)) {
          return false;
        }

        // Reject an empty path
        if (!Lib.Utils.isString(path.d) || Lib.Utils.isEmptyString(path.d)) {
          return false;
        }

        // Read the path's keys
        const keys = Object.keys(path);

        // Check the fillRule form
        if (Object.prototype.hasOwnProperty.call(path, 'fillRule')) {

          // Reject an unknown fillRule
          if (path.fillRule !== 'nonzero' && path.fillRule !== 'evenodd') {
            return false;
          }

          // Reject extra keys beside fillRule
          if (keys.length !== 2) {
            return false;
          }
        } else if (keys.length !== 1) {
          // Reject extra keys
          return false;
        }
      }

      // Accept the icon path list after every entry passes
      return true;

    }

  };/////////////////////////// Private Functions END /////////////////////////////

  // Return the public interface
  return Validators;

};
