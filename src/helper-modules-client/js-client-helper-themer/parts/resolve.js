// Info: The resolution chain for helper-themer.
//
// A token's value can arrive by any of six routes - literal, alias, rule,
// generator, type set, or shadow - and nothing downstream can tell which route
// it took. That uniformity is the whole design: a theme that pins every value
// and a theme that pins four seeds are the same object shape on the same code
// path, with no modes to branch on.
//
// Resolution is platform independent. It produces canonical, unit-free values;
// projecting them onto a platform is the emit part's job.
//
// Loader pattern: FACTORY part. Lib, CONFIG, and ERRORS are captured per call
// from the uniform parts signature; each public object closes over its own values.


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory part loader. Captures the uniform part dependencies plus
the sibling parts and validators, and returns an isolated Resolve
object.

@param {Object} shared_libs - Lib container with Utils, Color, Scale, Validators
@param {Object} config - Merged config from the parent module
@param {Object} errors - Frozen error catalog from the parent module

@return {Object} - Public Resolve interface
*********************************************************************/
export default function loader (shared_libs, config, errors) {

  // Capture local bindings so this instance's public object can close over them
  const Lib = shared_libs;
  const CONFIG = config;
  const ERRORS = errors;

  // Siblings ride in on the container, keeping the parts signature uniform
  return createInterface(Lib, CONFIG, ERRORS);

};/////////////////////////// Module-Loader END /////////////////////////////////



// Shared dependencies injected by loader (uniform parts signature)
const createInterface = function (Lib, CONFIG, ERRORS) {

  // Sibling parts and validators, injected on the container by the parent
  const Color = Lib.Color;
  const Scale = Lib.Scale;
  const Validators = Lib.Validators;

  /////////////////////////// Public Functions START /////////////////////////////
  const Resolve = {


    /********************************************************************
    Resolve a template plus a cascade of layers into a complete,
    platform-independent token map.

    Layers apply in array order, so the last layer to pin a token
    wins. A layer may also override scale seeds, which is what makes
    a density change a one-number edit rather than a second theme.

    @param {Object} template - The template being resolved
    @param {Object[]} layers - Ordered sparse overlays
    @param {Object} options - Per-call overrides
    @param {String} [options.contrast] - 'correct' to rewrite violations, anything else to only report
    @param {Number} [options.min_contrast_ratio] - Overrides the configured floor
    @param {Number} [options.motion_factor] - Scales every duration token

    @return {Object} - Resolution result
    @return {Object} .tokens - Canonical value per token name
    @return {Object} .scales - Merged scale seeds after the cascade
    @return {String} .polarity - Effective polarity
    @return {Object} .stats - Route and source counts
    @return {Object[]} .corrections - Contrast rewrites that were applied
    @return {Object[]} .violations - Contrast failures that were found
    *********************************************************************/
    run: function (template, layers, options) {

      // Build the cascade context once, so token resolution reads a settled world
      const context = _Resolve.buildContext(template, layers, options);

      // Resolve every declared token, following aliases and rules as they appear
      const names = Object.keys(template.tokens);

      // Resolve each declared token
      for (let i = 0; i < names.length; i++) {
        _Resolve.resolveToken(names[i], context);
      }

      // Scale durations after resolution so the factor reaches literals and rules alike
      _Resolve.applyMotionFactor(template, context);

      // Enforce contrast last, so the pass sees final values whatever route produced them
      _Resolve.applyContrastRules(template, context);

      // Return the run result
      return {
        tokens: context.resolved,
        scales: context.scales,
        polarity: context.polarity,
        anchor_index: context.anchor_index,
        motion_factor: context.motion_factor,
        contrast_mode: context.contrast_mode,
        stats: context.stats,
        corrections: context.corrections,
        violations: context.violations
      };

    }

  };/////////////////////////// Public Functions END //////////////////////////////



  /////////////////////////// Private Functions START ////////////////////////////
  const _Resolve = {


    // ~~~~~~~~~~~~~~~~~~~~ Cascade Setup ~~~~~~~~~~~~~~~~~~~~
    // Flattening the layer stack into the single world token resolution reads.

    /********************************************************************
    Flatten the layer stack into a resolution context.

    @param {Object} template - The template being resolved
    @param {Object[]} layers - Ordered sparse overlays
    @param {Object} options - Per-call overrides

    @return {Object} - Resolution context
    *********************************************************************/
    buildContext: function (template, layers, options) {

      // Deep copy the seeds so a layer override cannot mutate the shared template
      const settings = options || {};
      const scales = JSON.parse(JSON.stringify(template.scales || {}));
      const overlay = {};

      // Apply each layer in order, so a later layer overwrites an earlier pin
      for (let i = 0; i < layers.length; i++) {
        _Resolve.applyLayer(layers[i], overlay, scales);
      }

      // Polarity comes from the last layer that states one, else the template
      const polarity = _Resolve.effectivePolarity(template, layers);
      const ramp = template.ramp || [];

      // Return the context
      return {
        overlay: overlay,
        scales: scales,
        polarity: polarity,
        ramp: ramp,
        anchor_index: _Resolve.anchorIndex(ramp, polarity, overlay),
        palette: template.palette || {},
        tokens: template.tokens,
        resolved: {},
        in_progress: {},
        motion_factor: Lib.Utils.isNumber(settings.motion_factor) ? settings.motion_factor : _Resolve.effectiveMotionFactor(layers),
        contrast_mode: settings.contrast || 'correct',
        min_contrast_ratio: Lib.Utils.isNumber(settings.min_contrast_ratio) ? settings.min_contrast_ratio : CONFIG.MIN_CONTRAST_RATIO,
        corrections: [],
        violations: [],
        refreshing: false,
        stats: {
          route: { literal: 0, alias: 0, rule: 0, generator: 0, type_set: 0, shadow: 0 },
          source: { theme: 0, default: 0 }
        }
      };

    },


    /********************************************************************
    Fold one layer into the overlay and the scale seeds.

    @param {Object} layer - One sparse overlay
    @param {Object} overlay - Accumulated token pins
    @param {Object} scales - Accumulated scale seeds

    @return {void}
    *********************************************************************/
    applyLayer: function (layer, overlay, scales) {

      // Copy each pinned token forward, letting this layer win over earlier ones
      const token_pins = layer.tokens || {};
      const token_names = Object.keys(token_pins);

      // Copy each pinned token forward
      for (let i = 0; i < token_names.length; i++) {
        overlay[token_names[i]] = token_pins[token_names[i]];
      }

      // Merge scale seeds per scale, so a layer can change one seed without restating the rest
      const scale_pins = layer.scales || {};
      const scale_names = Object.keys(scale_pins);

      // Merge each pinned scale
      for (let i = 0; i < scale_names.length; i++) {
        const name = scale_names[i];
        scales[name] = name === 'base_font_size'
          ? scale_pins[name]
          : Object.assign({}, scales[name], scale_pins[name]);
      }

    },


    /********************************************************************
    Determine the effective polarity for this cascade.

    @param {Object} template - The template being resolved
    @param {Object[]} layers - Ordered sparse overlays

    @return {String} - 'light' or 'dark'
    *********************************************************************/
    effectivePolarity: function (template, layers) {

      // Start from the template and let any layer that states a polarity replace it
      let polarity = template.polarity || 'light';

      // Let the last polarity statement win
      for (let i = 0; i < layers.length; i++) {

        // Take a stated polarity
        if (layers[i].polarity) {
          polarity = layers[i].polarity;
        }
      }

      // Return the effective polarity
      return polarity;

    },


    /********************************************************************
    Determine the effective motion factor for this cascade.

    @param {Object[]} layers - Ordered sparse overlays

    @return {Number} - Factor every duration is multiplied by
    *********************************************************************/
    effectiveMotionFactor: function (layers) {

      // Unscaled unless a layer says otherwise
      let factor = 1;

      // Let the last factor statement win
      for (let i = 0; i < layers.length; i++) {

        // Take a stated factor
        if (Lib.Utils.isNumber(layers[i].motion_factor)) {
          Validators.assertUnitInterval(layers[i].motion_factor, 'layers[' + i + '].motion_factor');
          factor = layers[i].motion_factor;
        }
      }

      // Return the effective factor
      return factor;

    },


    /********************************************************************
    Locate the position on the neutral ramp that the page background
    occupies, which is where ramp-relative rules count from.

    @param {String[]} ramp - Ordered neutral ramp
    @param {String} polarity - Effective polarity
    @param {Object} overlay - Accumulated token pins

    @return {Number} - Index into the ramp
    *********************************************************************/
    anchorIndex: function (ramp, polarity, overlay) {

      // A light theme starts at the light end of the ramp, a dark theme at the dark end
      let index = (polarity === 'light') ? 0 : Math.max(0, ramp.length - 1);

      // A pinned background that exists on the ramp moves the anchor to that step
      const background = overlay['background'];

      // Move the anchor to a pinned ramp step
      if (Lib.Utils.isString(background) && background.charAt(0) === '#') {
        const found = ramp.indexOf(background.toLowerCase());

        // Take the found step
        if (found !== -1) {
          index = found;
        }
      }

      // Return the anchor index
      return index;

    },


    // ~~~~~~~~~~~~~~~~~~~~ Token Resolution ~~~~~~~~~~~~~~~~~~~~
    // One token at a time, recursing through aliases and rule operands.

    /********************************************************************
    Resolve one token by name, memoizing the result for this run.

    @param {String} name - Token name
    @param {Object} context - Resolution context

    @return {*} - The canonical value
    *********************************************************************/
    resolveToken: function (name, context) {

      // Return the settled value when this token was already reached
      if (Object.prototype.hasOwnProperty.call(context.resolved, name)) {
        return context.resolved[name];
      }

      // A token reached while it is still resolving means the aliases form a loop
      if (context.in_progress[name]) {
        Validators.fail('tokens.' + name, ERRORS.MUST_NOT_CYCLE);
      }

      // Mark the token as resolving
      context.in_progress[name] = true;

      // A layer pin wins over the template default, and the source is recorded
      const from_theme = Object.prototype.hasOwnProperty.call(context.overlay, name);
      const entry = from_theme ? context.overlay[name] : context.tokens[name];

      // An alias can name a token nothing declares, which is a template defect
      if (entry === undefined) {
        delete context.in_progress[name];
        Validators.fail('tokens.' + name, ERRORS.MUST_BE_DECLARED_TOKEN);
      }

      // Dispatch on the entry's shape, which is what makes the routes uniform
      const value = _Resolve.valueOf(name, entry, context, from_theme);

      // Release the cycle guard and memoize before returning
      delete context.in_progress[name];
      context.resolved[name] = value;

      // Return the resolved value
      return value;

    },


    /********************************************************************
    Produce the canonical value for one template entry.

    @param {String} name - Token name, for error messages
    @param {*} entry - The template or overlay entry
    @param {Object} context - Resolution context
    @param {Boolean} from_theme - Whether a layer supplied the entry

    @return {*} - The canonical value
    *********************************************************************/
    valueOf: function (name, entry, context, from_theme) {

      // Each branch records the route it took, so a theme's real shape is measurable
      if (_Resolve.isAlias(entry)) {
        _Resolve.countRoute(context, 'alias', from_theme);

        return _Resolve.resolveToken(entry.slice(1, -1), context);
      }

      // Take the type set route
      if (_Resolve.isTypeSet(entry)) {
        _Resolve.countRoute(context, 'type_set', from_theme);

        return _Resolve.typeSetValue(name, entry, context);
      }

      // Take the shadow route
      if (_Resolve.isShadow(entry)) {
        _Resolve.countRoute(context, 'shadow', from_theme);

        return _Resolve.shadowValue(name, entry, context);
      }

      // Take the generator route
      if (_Resolve.isGenerator(entry)) {
        _Resolve.countRoute(context, 'generator', from_theme);

        return Scale.byName(entry.scale, name)(entry, context.scales[entry.scale] || {});
      }

      // Take the rule route
      if (_Resolve.isRule(entry)) {
        _Resolve.countRoute(context, 'rule', from_theme);

        return _Resolve.ruleValue(name, entry, context);
      }

      // Take the literal route
      if (_Resolve.isLiteral(entry)) {
        _Resolve.countRoute(context, 'literal', from_theme);

        return _Resolve.literalValue(entry);
      }

      // Nothing matched, so the entry is a shape this engine has no route for
      delete context.in_progress[name];
      Validators.fail('tokens.' + name, ERRORS.MUST_BE_KNOWN_ENTRY);

    },


    /********************************************************************
    Build a type set value.

    A type set resolves to an object rather than to separate sibling
    tokens. That is what makes an absolute native line height
    computable at emit time: the font size it depends on is already
    inside the same object, so emit never reaches across tokens.

    @param {String} name - Token name, for error messages
    @param {Object} entry - Type set entry
    @param {Object} context - Resolution context

    @return {Object} - Canonical type set
    *********************************************************************/
    typeSetValue: function (name, entry, context) {

      // Exact and scale-derived forms are alternatives, never simultaneous inputs
      if (!Lib.Utils.isNullOrUndefined(entry.font_size) && !Lib.Utils.isNullOrUndefined(entry.step)) {
        Validators.fail('tokens.' + name + '.font_size', ERRORS.MUST_NOT_CONFLICT);
      }

      // Reject a line height given as both pixels and a ratio
      if (!Lib.Utils.isNullOrUndefined(entry.line_height_px) && !Lib.Utils.isNullOrUndefined(entry.line_height)) {
        Validators.fail('tokens.' + name + '.line_height_px', ERRORS.MUST_NOT_CONFLICT);
      }

      // Require one of the two size inputs
      if (Lib.Utils.isNullOrUndefined(entry.font_size) && Lib.Utils.isNullOrUndefined(entry.step)) {
        Validators.fail('tokens.' + name, ERRORS.MUST_BE_KNOWN_ENTRY);
      }

      // Resolve an exact size alias or derive the scale-derived size from its named scale
      let fontSize;

      // Resolve the exact size or the scale step
      if (!Lib.Utils.isNullOrUndefined(entry.font_size)) {
        fontSize = _Resolve.compositeNumber(name, 'font_size', entry.font_size, context, true);
      } else {
        const scale = entry.scale || CONFIG.DEFAULT_TYPE_SCALE;
        fontSize = Scale.byName(scale, name)({ step: entry.step }, context.scales[scale] || {});
      }

      // Preserve either exact absolute line height or the unitless ratio
      const value = { fontSize: fontSize };

      // Resolve the line height input
      if (!Lib.Utils.isNullOrUndefined(entry.line_height_px)) {
        value.lineHeightPx = _Resolve.compositeNumber(name, 'line_height_px', entry.line_height_px, context, false);
      } else if (!Lib.Utils.isNullOrUndefined(entry.line_height)) {
        // Keep the ratio as declared
        Validators.assertNonNegativeNumber(entry.line_height, 'tokens.' + name + '.line_height');
        value.lineHeight = entry.line_height;
      }

      // Resolve the letter spacing input
      if (!Lib.Utils.isNullOrUndefined(entry.letter_spacing)) {

        // Refuse a non-numeric spacing
        if (!Lib.Utils.isNumber(entry.letter_spacing)) {
          Validators.fail('tokens.' + name + '.letter_spacing', ERRORS.MUST_BE_NON_NEGATIVE_NUMBER);
        }
        value.letterSpacing = entry.letter_spacing;
      }

      // An unset weight stays unset, so emit can omit it rather than invent one
      if (entry.weight !== undefined) {
        value.fontWeight = entry.weight;
      }

      // Carried through untranslated. The engine has no font registry and does no
      // I/O, so it cannot know which typeface a token names or whether it loaded.
      // Resolving the token to a family name, and loading the file, belong to the
      // font module. React Native accepts one family, so a CSS-style fallback
      // list could not be represented here even if the engine wanted to emit one.
      if (entry.font_family !== undefined) {

        // Refuse a non-string family
        if (!Lib.Utils.isString(entry.font_family)) {
          Validators.fail('tokens.' + name + '.font_family', ERRORS.MUST_BE_KNOWN_ENTRY);
        }
        value.fontFamily = entry.font_family;
      }

      // v2 C4: per-breakpoint overrides, resolved the same way as the base
      if (entry.breakpoints !== undefined) {
        // Start the breakpoint map
        value.breakpoints = {};
        const bpKeys = Object.keys(entry.breakpoints);

        // Resolve each breakpoint override
        for (let i = 0; i < bpKeys.length; i++) {
          const bpKey = bpKeys[i];
          value.breakpoints[bpKey] = _Resolve.typeSetValue(name + '.breakpoints.' + bpKey, entry.breakpoints[bpKey], context);
        }
      }

      // Return the canonical type set
      return value;

    },


    /********************************************************************
    Resolve and validate a numeric field inside a composite token.

    @param {String} name - Composite token name
    @param {String} field - Field name for errors
    @param {*} declared - Literal number or token alias
    @param {Object} context - Resolution context
    @param {Boolean} positive - Whether zero is excluded

    @return {Number} - Resolved finite numeric value
    *********************************************************************/
    compositeNumber: function (name, field, declared, context, positive) {

      // Resolve aliases through the normal token graph so cycles stay detectable
      const value = _Resolve.isAlias(declared)
        ? _Resolve.resolveToken(declared.slice(1, -1), context)
        : declared;

      // Apply the field's sign constraint after alias resolution
      if (positive) {
        Validators.assertPositiveNumber(value, 'tokens.' + name + '.' + field);
      } else {
        Validators.assertNonNegativeNumber(value, 'tokens.' + name + '.' + field);
      }

      // Return the resolved field
      return value;

    },


    /********************************************************************
    Build a shadow value.

    A shadow resolves to an object for the same reason a type set
    does: emit needs every layer together to build one platform
    value, and sibling tokens would force cross-token reads.

    Each layer carries its own color and an inset flag. Aliases resolve
    through the token graph so a themed shadow follows the theme and
    cycles stay detectable.

    @param {String} name - Token name, for error messages
    @param {Object} entry - Shadow entry
    @param {Object} context - Resolution context

    @return {Object} - Canonical shadow
    *********************************************************************/
    shadowValue: function (name, entry, context) {

      // level and elevation keys are removed; their presence is a programmer error
      if (entry.level !== undefined) {
        delete context.in_progress[name];
        Validators.fail('tokens.' + name + '.level', ERRORS.MUST_BE_KNOWN_ENTRY);
      }

      // Reject the removed elevation key
      if (entry.elevation !== undefined) {
        delete context.in_progress[name];
        Validators.fail('tokens.' + name + '.elevation', ERRORS.MUST_BE_KNOWN_ENTRY);
      }

      // Layers are required; a shadow without geometry is a template defect
      const layers = _Resolve.shadowLayers(name, entry, context);

      // Resolve each layer's color, which may be a literal or an alias
      const resolved = layers.map(function (l) {
        // Resolve the layer color
        const color = _Resolve.isAlias(l.color)
          ? _Resolve.resolveToken(l.color.slice(1, -1), context)
          : l.color;
        // Return the layer with its resolved color
        return { x: l.x, y: l.y, blur: l.blur, spread: l.spread, color: color, inset: l.inset };
      });

      // Return the shadow object
      return { layers: resolved };

    },


    /********************************************************************
    Validate and copy the layer geometry for a shadow entry.

    @param {String} name - Token name, for error messages
    @param {Object} entry - Shadow entry
    @param {Object} context - Resolution context

    @return {Object[]} - Copied layer geometry
    *********************************************************************/
    shadowLayers: function (name, entry, context) {

      // Explicit layers are the only route; level/elevation are rejected above
      if (Array.isArray(entry.layers) && !Lib.Utils.isEmptyArray(entry.layers)) {
        return entry.layers.map(function (l, index) {

          // Every layer must declare finite geometry and a color before projection
          const path = 'tokens.' + name + '.layers[' + index + ']';

          // Refuse a non-object layer
          if (!Lib.Utils.isObject(l) || Array.isArray(l)) {
            Validators.fail(path, ERRORS.MUST_BE_KNOWN_ENTRY);
          }

          // Check the geometry fields
          for (const field of ['x', 'y', 'blur', 'spread']) {

            // Refuse a non-finite field
            if (!Lib.Utils.isNumber(l[field]) || !Number.isFinite(l[field])) {
              Validators.fail(path + '.' + field, ERRORS.MUST_BE_FINITE_NUMBER);
            }
          }

          // Refuse a negative blur
          if (l.blur < 0) {
            Validators.fail(path + '.blur', ERRORS.MUST_BE_NON_NEGATIVE_NUMBER);
          }

          // Require a color literal or alias for the layer
          if (!Lib.Utils.isString(l.color) && !_Resolve.isAlias(l.color)) {
            Validators.fail(path + '.color', ERRORS.MUST_BE_COLOR);
          }

          // Refuse a non-boolean inset
          if (l.inset !== undefined && !Lib.Utils.isBoolean(l.inset)) {
            Validators.fail(path + '.inset', ERRORS.MUST_BE_BOOLEAN);
          }

          // Return the copied layer
          return { x: l.x, y: l.y, blur: l.blur, spread: l.spread, color: l.color, inset: l.inset === true };
        });
      }

      // No layers declared, so there is no geometry to emit
      delete context.in_progress[name];
      Validators.fail('tokens.' + name, ERRORS.MUST_BE_KNOWN_ENTRY);

    },


    /********************************************************************
    Evaluate a rule entry through its named operation.

    @param {String} name - Token name, for error messages
    @param {Object} entry - Rule entry
    @param {Object} context - Resolution context

    @return {*} - The operation's result
    *********************************************************************/
    ruleValue: function (name, entry, context) {

      // An unknown operation would otherwise resolve the token to undefined
      const known = Lib.Utils.isString(entry.op) && entry.op in _Operations;
      const operation = known ? _Operations[entry.op] : undefined;

      // Refuse an unknown operation
      if (!operation) {
        delete context.in_progress[name];
        Validators.fail('tokens.' + name + '.op', ERRORS.MUST_BE_KNOWN_OPERATION);
      }

      // Return the operation result
      return operation(entry.args || [], context);

    },


    /********************************************************************
    Normalize a literal entry.

    @param {*} entry - Literal entry

    @return {*} - The normalized value
    *********************************************************************/
    literalValue: function (entry) {

      // Lowercase hex so later identity comparisons against the palette match
      if (Lib.Utils.isString(entry) && entry.charAt(0) === '#') {
        return entry.toLowerCase();
      }

      // Return the entry unchanged
      return entry;

    },


    /********************************************************************
    Record which route produced a value and where the entry came from.

    Route is how the value was produced; source is where the entry
    came from. Conflating them hides which parts of the chain a theme
    actually uses.

    @param {Object} context - Resolution context
    @param {String} route - Route name
    @param {Boolean} from_theme - Whether a layer supplied the entry

    @return {void}
    *********************************************************************/
    countRoute: function (context, route, from_theme) {

      // Recomputing a dependent changes its value, not its original route count
      if (!context.refreshing) {
        context.stats.route[route]++;
        context.stats.source[from_theme ? 'theme' : 'default']++;
      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Post Passes ~~~~~~~~~~~~~~~~~~~~
    // Derivations that run once over the settled token map.

    /********************************************************************
    Scale every duration token by the effective motion factor.

    Reduced motion is a derivation over the durations a theme already
    has, not a second theme to author and keep in step.

    @param {Object} template - The template being resolved
    @param {Object} context - Resolution context

    @return {void}
    *********************************************************************/
    applyMotionFactor: function (template, context) {

      // Nothing to do at full motion, which is the common case
      if (context.motion_factor === 1) {
        return;
      }

      // Scale only the tokens the template marks as durations
      const meta = template.meta || {};
      const names = Object.keys(meta);

      // Scale each duration token
      for (let i = 0; i < names.length; i++) {

        // Scale the token when it is a duration
        if (meta[names[i]].group === 'duration' && Lib.Utils.isNumber(context.resolved[names[i]])) {
          context.resolved[names[i]] = Math.round(context.resolved[names[i]] * context.motion_factor);
        }
      }

    },


    /********************************************************************
    Enforce the template's contrast rules over the settled values.

    Enforcement runs after resolution so it covers literals, aliases,
    and rules alike. Whether a violation is corrected or only recorded
    is the caller's policy: a build tool reports and fails, a runtime
    corrects so a bad remote theme degrades instead of blanking the
    screen.

    @param {Object} template - The template being resolved
    @param {Object} context - Resolution context

    @return {void}
    *********************************************************************/
    applyContrastRules: function (template, context) {

      // Each rule names a foreground token, its background, and the required ratio
      const rules = template.contrast_rules || [];

      // Apply each rule
      for (let i = 0; i < rules.length; i++) {
        _Resolve.applyOneContrastRule(rules[i], i, context);
      }

    },


    /********************************************************************
    Check one contrast rule and record or correct the outcome.

    @param {Array} rule - Triple of token name, background name, ratio
    @param {Number} index - Rule position, for error messages
    @param {Object} context - Resolution context

    @return {void}
    *********************************************************************/
    applyOneContrastRule: function (rule, index, context) {

      // A ratio above the representable maximum can never be satisfied
      const min_ratio = Lib.Utils.isNumber(rule[2]) ? rule[2] : context.min_contrast_ratio;
      Validators.assertContrastRatio(min_ratio, 'template.contrast_rules[' + index + '][2]');

      // Only a pair of resolved color strings can be measured
      const before = context.resolved[rule[0]];
      const against = context.resolved[rule[1]];

      // Skip a pair that is not both colors
      if (!Lib.Utils.isString(before) || !Lib.Utils.isString(against)) {
        return;
      }

      // A compliant pair needs no record at all
      const ratio_before = Color.contrastRatio(before, against);

      // Skip a compliant pair
      if (ratio_before >= min_ratio) {
        return;
      }

      // Translucent foregrounds can be measured but cannot be corrected without changing authored alpha
      if (Color.parseHex(before).a !== 1) {
        context.violations.push({
          token: rule[0],
          against: rule[1],
          value: before,
          ratio: Number(ratio_before.toFixed(2)),
          required: min_ratio,
          suggested: null,
          strategy: 'unsupported-alpha-correction'
        });
        return;
      }

      // Find the replacement once, then decide whether policy applies it
      const suggestion = Color.correctForContrast(before, against, min_ratio, context.palette);

      // Record the violation with its suggestion
      context.violations.push({
        token: rule[0],
        against: rule[1],
        value: before,
        ratio: Number(ratio_before.toFixed(2)),
        required: min_ratio,
        suggested: suggestion.value,
        strategy: suggestion.strategy
      });

      // Reporting mode stops here, leaving the failing value in place
      if (context.contrast_mode !== 'correct') {
        return;
      }

      // Correcting mode rewrites the token and refreshes values derived from it
      context.resolved[rule[0]] = suggestion.value;
      _Resolve.refreshDependents(rule[0], context);

      // Record the applied correction
      context.corrections.push({
        token: rule[0],
        from: before,
        to: suggestion.value,
        strategy: suggestion.strategy,
        ratio_before: Number(ratio_before.toFixed(2)),
        ratio_after: Number(Color.contrastRatio(suggestion.value, against).toFixed(2))
      });

    },


    /********************************************************************
    Refresh every resolved token derived from a corrected dependency.

    @param {String} changed - Token whose value changed
    @param {Object} context - Resolution context

    @return {void}
    *********************************************************************/
    refreshDependents: function (changed, context) {

      // Discover the complete affected graph before invalidating or recomputing any value
      const queue = [changed];
      const affected = new Set();
      const names = Object.keys(context.tokens);

      // Grow the affected set until the graph is walked
      while (!Lib.Utils.isEmptyArray(queue)) {
        const dependency = queue.shift();

        // Test each token against the dequeued dependency
        for (let i = 0; i < names.length; i++) {
          // Read the candidate name
          const name = names[i];

          // Skip the changed token and ones already found
          if (name === changed || affected.has(name)) {
            continue;
          }

          // Read the candidate's effective entry
          const entry = Object.prototype.hasOwnProperty.call(context.overlay, name)
            ? context.overlay[name]
            : context.tokens[name];

          // Mark and enqueue a dependent
          if (_Resolve.entryDependencies(entry).includes(dependency)) {
            affected.add(name);
            queue.push(name);
          }
        }
      }

      // Invalidate every affected value together so recursive resolution sees no stale input
      const affectedNames = Array.from(affected);

      // Invalidate each affected value
      for (let i = 0; i < affectedNames.length; i++) {
        delete context.resolved[affectedNames[i]];
      }

      // Resolve in declaration order; recursion supplies fresh forward dependencies as needed
      context.refreshing = true;

      // Recompute with the guard on
      try {

        // Resolve each affected token
        for (let i = 0; i < names.length; i++) {

          // Recompute only the affected
          if (affected.has(names[i])) {
            _Resolve.resolveToken(names[i], context);
          }
        }
      } finally {
        context.refreshing = false;
      }

    },


    /********************************************************************
    List token dependencies declared by one entry shape.

    @param {*} entry - Token entry

    @return {String[]} - Direct dependency names
    *********************************************************************/
    entryDependencies: function (entry) {

      // Alias entries have exactly one dependency
      if (_Resolve.isAlias(entry)) {
        return [entry.slice(1, -1)];
      }

      // Only operation arguments that name tokens are dependencies
      if (_Resolve.isRule(entry)) {

        // Take both color operands
        if (entry.op === 'mix') {
          return entry.args.slice(0, 2);
        }

        // Take the single operand
        if (entry.op === 'scaleBy' || entry.op === 'alpha') {
          return entry.args.slice(0, 1);
        }
      }

      // Typed composites may carry aliases inside exact metrics or shadow color
      if (_Resolve.isTypeSet(entry)) {
        return [entry.font_size, entry.line_height_px]
          .filter(function (value) {
            // Keep the alias fields
            return _Resolve.isAlias(value);
          })
          .map(function (value) {
            // Return the bare token name
            return value.slice(1, -1);
          });
      }

      // Collect shadow layer dependencies
      if (_Resolve.isShadow(entry) && Array.isArray(entry.layers)) {
        // Start the dependency list
        const deps = [];

        // Check each layer
        for (let i = 0; i < entry.layers.length; i++) {

          // Record the aliased color
          if (_Resolve.isAlias(entry.layers[i].color)) {
            deps.push(entry.layers[i].color.slice(1, -1));
          }
        }
        // Return the layer dependencies
        return deps;
      }

      // Return no dependencies
      return [];

    },


    // ~~~~~~~~~~~~~~~~~~~~ Entry Shape Tests ~~~~~~~~~~~~~~~~~~~~
    // Which of the six routes an entry declares. Order matters at the call site,
    // because a type set and a shadow are both plain objects.

    /********************************************************************
    Report whether an entry is an alias reference.

    @param {*} entry - Template entry

    @return {Boolean} - True when the entry names another token
    *********************************************************************/
    isAlias: function (entry) {

      // Braces are the alias marker, chosen so a hex literal can never collide
      return Lib.Utils.isString(entry) && entry.charAt(0) === '{' && entry.charAt(entry.length - 1) === '}';

    },


    /********************************************************************
    Report whether an entry is a rule.

    @param {*} entry - Template entry

    @return {Boolean} - True when the entry names an operation
    *********************************************************************/
    isRule: function (entry) {

      // A rule is identified by carrying an operation name
      return Lib.Utils.isObject(entry) && !Array.isArray(entry) && Lib.Utils.isString(entry.op);

    },


    /********************************************************************
    Report whether an entry is a generator.

    @param {*} entry - Template entry

    @return {Boolean} - True when the entry names a scale
    *********************************************************************/
    isGenerator: function (entry) {

      // A generator is identified by naming the scale it draws from
      return Lib.Utils.isObject(entry) && !Array.isArray(entry) && Lib.Utils.isString(entry.scale) && entry.type_set !== true;

    },


    /********************************************************************
    Report whether an entry is a type set.

    @param {*} entry - Template entry

    @return {Boolean} - True when the entry declares a type set
    *********************************************************************/
    isTypeSet: function (entry) {

      // An explicit marker, because a type set and a generator both name a scale
      return Lib.Utils.isObject(entry) && entry.type_set === true;

    },


    /********************************************************************
    Report whether an entry is a shadow.

    @param {*} entry - Template entry

    @return {Boolean} - True when the entry declares a shadow
    *********************************************************************/
    isShadow: function (entry) {

      // An explicit marker, because a shadow and a type set are both plain objects
      return Lib.Utils.isObject(entry) && entry.shadow === true;

    },


    /********************************************************************
    Report whether an entry is a literal value.

    @param {*} entry - Template entry

    @return {Boolean} - True when the entry is a directly usable value
    *********************************************************************/
    isLiteral: function (entry) {

      // Anything scalar that reached here is its own value
      if (Lib.Utils.isString(entry) || Lib.Utils.isNumber(entry) || Lib.Utils.isBoolean(entry) || Array.isArray(entry)) {
        return true;
      }

      // v2 and v4 value-type literals: objects with a marker key set to true
      if (Lib.Utils.isObject(entry) && !Array.isArray(entry)) {
        return entry.viewport === true || entry.spring === true || entry.segments === true || entry.icon === true;
      }

      // Report no literal marker
      return false;

    }

  };/////////////////////////// Private Functions END /////////////////////////////



  /////////////////////////// Operations START ///////////////////////////////////
  const _Operations = Object.assign(Object.create(null), {

    /********************************************************************
    Step a fixed distance along the neutral ramp from the page
    background.

    Polarity aware: on a light theme it walks darker, on a dark theme
    it walks lighter, so one rule serves both.

    @param {Array} args - Operation arguments
    @param {Object} context - Resolution context

    @return {String} - Hex color from the ramp
    *********************************************************************/
    rampStep: function (args, context) {

      // A ramp-relative rule with no ramp would resolve to nothing; fail loudly instead
      if (Lib.Utils.isEmptyArray(context.ramp)) {
        Validators.fail('template.ramp', ERRORS.MUST_BE_NON_EMPTY_ARRAY);
      }

      // Walk away from the background, whichever direction that is for this polarity
      const direction = (context.polarity === 'light') ? 1 : -1;
      const target = context.anchor_index + (args[0] * direction);

      // Clamp so a deep step saturates at the end of the ramp instead of failing
      const clamped = Math.max(0, Math.min(context.ramp.length - 1, target));

      // Return the ramp color
      return context.ramp[clamped];

    },


    /********************************************************************
    Read a named step from a palette hue family.

    @param {Array} args - Family name and step number
    @param {Object} context - Resolution context

    @return {String} - Hex color from the palette
    *********************************************************************/
    hue: function (args, context) {

      // Compose the palette key the two arguments name
      const key = args[0] + args[1];

      // A missing entry means the template names a color its palette lacks
      if (!context.palette[key]) {
        Validators.fail('template.palette.' + key, ERRORS.MUST_BE_DECLARED_TOKEN);
      }

      // Return the palette color
      return context.palette[key];

    },


    /********************************************************************
    Blend two resolved tokens.

    @param {Array} args - Two token references and a weight
    @param {Object} context - Resolution context

    @return {String} - Blended hex color
    *********************************************************************/
    mix: function (args, context) {

      // Both operands resolve through the same chain, so either may itself be derived
      const a = _Resolve.resolveToken(args[0], context);
      const b = _Resolve.resolveToken(args[1], context);

      // Return the blend
      return Color.mix(a, b, args[2]);

    },


    /********************************************************************
    A resolved color drawn at an opacity: its own alpha times the
    opacity, as an rgba color, so a role a design system draws translucent
    (a disabled label at 38%) follows the token it is derived from.

    @param {Array} args - Token reference and opacity (0..1)
    @param {Object} context - Resolution context

    @return {String} - rgba color
    *********************************************************************/
    alpha: function (args, context) {

      // Resolve the operand, then fold the opacity into its alpha
      const color = Color.parseHex(_Resolve.resolveToken(args[0], context));
      const alpha = Math.round(color.a * args[1] * 1000) / 1000;

      // Return the hex color when opaque or retain alpha in rgba form
      return alpha >= 1 ? Color.toHex(color) : 'rgba(' + [color.r, color.g, color.b].map(Math.round).join(', ') + ', ' + alpha + ')';

    },


    /********************************************************************
    Scale an already-resolved numeric token.

    @param {Array} args - Token reference and multiplier
    @param {Object} context - Resolution context

    @return {Number} - The scaled value
    *********************************************************************/
    scaleBy: function (args, context) {

      // Resolving first lets a density variant scale a generated value
      return _Resolve.resolveToken(args[0], context) * args[1];

    }

  });/////////////////////////// Operations END ////////////////////////////////////

  // Return the built interface
  return Resolve;

};
