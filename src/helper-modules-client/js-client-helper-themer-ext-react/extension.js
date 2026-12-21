// Info: React extension for js-client-helper-themer.
//
// Provides ThemeProvider, useThemeController, useTheme, useTokens, and
// ThemeContext. The provider holds the layer stack as React state,
// derives through the pure themer engine on change, and exposes the
// result via context. A transform seam lets the app inject
// font role validation and component system construction without
// coupling the module to either.
//
// Compatibility: React 18+, React Native, React Native Web.
//
// Factory pattern: each loader call returns an independent instance
// with its own React context. The provider calls Lib.React.useState,
// so the singleton pattern is forbidden by the constitution.
//
// Dependency direction: Extension -> Core (extension is boss, core is library)
import CONFIG_DEFAULTS from './extension.config.js';
import ERRORS from './extension.errors.js';
import createValidators from './extension.validators.js';


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent instance with its own
React context and state.

@param {Object} shared_libs - Lib container; requires React (function),
                              Themer (built instance), optional Utils,
                              optional Debug
@param {Object} config      - Overrides merged over defaults

@return {Object} - { ThemeProvider, useThemeController, useTheme,
                     useTokens, ThemeContext }
*********************************************************************/
export default function loader (shared_libs, config) {

  // Dependencies for this instance
  const Lib = {
    React: shared_libs ? shared_libs.React : undefined,
    Themer: shared_libs ? shared_libs.Themer : undefined,
    Utils: shared_libs ? shared_libs.Utils : undefined,
    Debug: shared_libs ? shared_libs.Debug : undefined
  };

  // Merge overrides over defaults
  const CONFIG = Object.assign(
    {},
    CONFIG_DEFAULTS,
    config || {}
  );

  // Error catalog (frozen, owned by the main module)
  // ERRORS imported at top level

  // Validators built per instance - Lib and ERRORS captured here
  const Validators = createValidators(Lib, ERRORS);

  // Validate injected dependencies so a missing React or Themer fails at startup
  Validators.validateSharedLibs(shared_libs);

  // Validate config immediately so misconfiguration fails at startup
  Validators.validateConfig(CONFIG);

  // Per-instance state: the React context is created once per factory call
  const state = {
    context: Lib.React.createContext(null)
  };

  // Return the built interface
  return createInterface(Lib, CONFIG, ERRORS, Validators, state);

};/////////////////////////// Module-Loader END /////////////////////////////////


/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Builds the public interface for one instance. Public functions close
over the provided Lib, CONFIG, ERRORS, Validators, and state.

@param {Object} Lib       - Dependency container (React, Themer, Utils, Debug)
@param {Object} CONFIG    - Merged configuration for this instance
@param {Object} ERRORS    - Frozen error catalog
@param {Object} Validators - Validators built for this instance
@param {Object} state     - Per-instance state (holds the React context)

@return {Object} - Public interface for this module
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators, state) {

  ///////////////////////////Public Functions START//////////////////////////////
  const Extension = {


    // ~~~~~~~~~~~~~~~~~~~~ Context ~~~~~~~~~~~~~~~~~~~~

    // React context object (advanced use / custom consumers). Created once
    // per factory instance, so two loader calls produce isolated contexts.
    ThemeContext: state.context,


    // ~~~~~~~~~~~~~~~~~~~~ Provider ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    ThemeProvider - holds the layer stack as React state, derives a
    theme through the pure themer engine, and provides it via context.
    Calling update_layers with a new array re-derives and re-renders.

    @param {Object}   props           - React props
    @param {Object}   props.template  - Themer template (required)
    @param {Array}    props.layers    - Ordered sparse overlays (required)
    @param {String}   props.platform  - Target platform, web or native (required)
    @param {Object}   props.options   - Per-call themer options (optional)
    @param {Function} props.transform - Transform seam (optional)
    @param {Node}     props.children  - Subtree to provide theme to

    @return {Object} - React element
    *********************************************************************/
    ThemeProvider: function (props) {

      // Validate props - programmer errors throw TypeError here
      Validators.validateTemplate(props.template);
      Validators.validateLayers(props.layers);
      Validators.validatePlatform(props.platform);
      Validators.validateTransform(props.transform);

      // The provider is prop-driven: it re-derives whenever props.template
      // or props.layers reference changes. An imperative override via
      // update_layers is also supported; the override lasts until the next
      // props.layers change, at which point the prop takes precedence.
      // Callers must pass stable references (memoize layers, template,
      // options, transform) or the theme re-derives every render.
      const [override, setOverride] = Lib.React.useState(null);

      // Track the current props.layers reference so update_layers can
      // record which prop version it overrides. A ref is used because
      // update_layers is a useCallback with empty deps.
      const propsLayersRef = Lib.React.useRef(props.layers);
      propsLayersRef.current = props.layers;

      // Resolve the effective layers: the override's layers when it was
      // set against the current props.layers, otherwise props.layers.
      // When props.layers changes, the override's base no longer matches,
      // so the prop takes precedence and the override is discarded.
      const currentLayers = (override && override.base === props.layers)
        ? override.layers
        : props.layers;

      // Imperative override setter. Stable across renders (useCallback
      // with empty deps; setOverride is stable from useState). Validates
      // the input the same way the prop validator does.
      const update_layers = Lib.React.useCallback(function (layers) {

        // Validate and store the layer override
        Validators.validateLayers(layers);
        setOverride({ base: propsLayersRef.current, layers: layers });

      }, []);

      // Derive the theme and build the context value, recomputed only on input change
      const value = Lib.React.useMemo(function () {

        // Build the theme through the pure engine
        const built = Lib.Themer.buildTheme(
          props.template,
          currentLayers,
          props.platform,
          props.options
        );

        // Base context: built result, tokens as theme, and the state setter
        const result = {
          built: built,
          theme: built.tokens,
          update_layers: update_layers
        };

        // Apply the transform seam when provided - the app builds its component system here
        if (props.transform) {

          const transformed = props.transform(built, currentLayers);

          // Merge the transform output
          if (transformed) {

            Object.assign(result, transformed);

          }

        }

        // Return the context value
        return result;

      }, [props.template, currentLayers, props.platform, props.options, props.transform, update_layers]);

      // Provide the value to the subtree
      return Lib.React.createElement(state.context.Provider, { value: value }, props.children);

    },


    // ~~~~~~~~~~~~~~~~~~~~ Hooks ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Hook: the full controller - { built, theme, update_layers, ...transformed }.

    @return {Object|null} - context value, or null when outside a provider
    *********************************************************************/
    useThemeController: function () {

      // Return the controller context
      return Lib.React.useContext(state.context);

    },


    /********************************************************************
    Hook: the theme - the transform's theme field when a transform is
    set, else the raw emitted tokens. Returns null outside a provider.

    @return {Object|null} - the theme, or null when outside a provider
    *********************************************************************/
    useTheme: function () {

      // Read the context
      const ctx = Lib.React.useContext(state.context);

      // Return the theme or null
      return ctx ? ctx.theme : null;

    },


    /********************************************************************
    Hook: the raw emitted token map from the pure engine, before any
    transform. Returns null outside a provider.

    @return {Object|null} - the token map, or null when outside a provider
    *********************************************************************/
    useTokens: function () {

      // Read the context
      const ctx = Lib.React.useContext(state.context);

      // Return the tokens or null
      return ctx ? ctx.built.tokens : null;

    }


  };///////////////////////////Public Functions END//////////////////////////////


  // Return the public interface
  return Extension;

};/////////////////////////// createInterface END //////////////////////////////
