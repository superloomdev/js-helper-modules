// Info: Web DOM font loader adapter for the font family system.
//
// Class H extension of js-client-helper-font. Implements the adapter
// contract: loadManifest and isReady. Gets @font-face CSS strings from
// the core (never rebuilds them), creates a <style> node, and appends it
// to document.head.
//
// The DOM arrives naturally (client tier). No React, no react-native.
// Tests run in Node with a minimal document stub injected.
//
// Compatibility: Browser DOM. Node.js for testing with a document stub.
//
// Factory pattern: each loader call returns an independent instance with
// its own loaded state.
import CONFIG_DEFAULTS from './extension.config.js';
import ERRORS from './extension.errors.js';
import createValidators from './extension.validators.js';


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Factory loader. One call = one independent instance with its own
loaded state.

@param {Object} shared_libs - Lib container; requires Font (the core
                              font instance), Utils, Debug; optional
                              Document (the DOM document object)
@param {Object} config      - Overrides merged over defaults

@return {Object} - Public adapter interface
*********************************************************************/
export default function loader (shared_libs, config) {

  // Dependencies for this instance
  const Lib = {
    Utils: shared_libs.Utils,
    Debug: shared_libs.Debug,
    Font: shared_libs.Font,
    Document: shared_libs.Document
  };

  // Merge overrides over defaults
  const CONFIG = Object.assign(
    {},
    CONFIG_DEFAULTS,
    config || {}
  );

  // Error catalog (frozen, owned by the main module)
  // ERRORS imported at top level

  // Validators singleton
  const Validators = createValidators(Lib, ERRORS);

  // Validate config immediately
  Validators.validateConfig(CONFIG);

  // Validate Font core injection
  if (Lib.Utils.isNullOrUndefined(Lib.Font)) {
    throw new TypeError('[helper-font-ext-web] shared_libs.Font is required (the js-client-helper-font instance)');
  }

  // Mutable per-instance state
  const state = {
    loaded: false,
    styleNodes: [],
    loadedFamilies: new Set(),
    loadedStyles: new Set(),
    failedStyles: new Set(),
    loadQueue: null,
    pendingLoads: 0
  };

  // Return the built adapter
  return createInterface(Lib, CONFIG, ERRORS, Validators, state);

};///////////////////////////// Module-Loader END ///////////////////////////////


/////////////////////////// createInterface START //////////////////////////////

/********************************************************************
Builds the public interface for one instance.

@param {Object} Lib       - Dependency container
@param {Object} CONFIG    - Merged configuration
@param {Object} ERRORS    - Frozen error catalog
@param {Object} Validators - Validators singleton
@param {Object} state     - Mutable state holder

@return {Object} - Public adapter interface
*********************************************************************/
const createInterface = function (Lib, CONFIG, ERRORS, Validators, state) {

  ///////////////////////////Public Functions START//////////////////////////////
  const WebFontAdapter = {


    // ~~~~~~~~~~~~~~~~~~~~ Adapter Contract ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Load all font families from the core's manifest. Builds @font-face
    CSS strings via the core, creates a <style> node, and appends it
    to the DOM.

    @param {Object} manifest - The manifest from Font.getManifest()

    @return {Promise<Object>} - { success, error }
    *********************************************************************/
    loadManifest: async function (manifest) {

      // Validate manifest
      const manifestError = Validators.validateManifest(manifest);

      // Reject on a bad manifest
      if (manifestError) {

        return {
          success: false,
          error: manifestError
        };

      }

      // Resolve the document object (injected or global)
      const doc = Lib.Document || (typeof document !== 'undefined' ? document : null);

      // Reject when no document exists
      if (!doc) {

        return {
          success: false,
          error: ERRORS.DOCUMENT_UNAVAILABLE
        };

      }

      // Queue this cycle so overlapping calls cannot duplicate browser work
      const previousLoad = state.loadQueue;
      let releaseLoad;
      const currentLoad = new Promise(function (resolve) {
        // Capture the release for this cycle
        releaseLoad = resolve;
      });
      state.pendingLoads++;
      state.loaded = false;
      state.loadQueue = currentLoad;

      // Wait for the previous cycle
      if (previousLoad) {
        await previousLoad;
      }

      // Build the completion callback
      const completeLoad = function (result) {

        // Mark this load as no longer pending
        state.pendingLoads--;

        // Keep loading state while cycles remain
        if (state.pendingLoads > 0) {
          state.loaded = false;
        }

        // Release the next queued load
        releaseLoad();

        // Clear the queue only if no newer load replaced this slot
        if (state.loadQueue === currentLoad) {
          state.loadQueue = null;
        }
        // Return the result
        return result;
      };

      // Load the manifest through the DOM
      try {

        // Build CSS and browser load checks without changing loaded state yet.
        // Skip at the style level (not family level) so a later weight for an
        // already-loaded family is still requested.
        const cssStrings = [];
        const cssEntries = [];
        const loadEntries = [];
        const familyNames = Object.keys(manifest);
        const SEPARATOR = '\u001F';

        // Walk each family
        for (let i = 0; i < familyNames.length; i++) {

          // Read the family and its styles
          const familyName = familyNames[i];
          const family = manifest[familyName];
          const styleKeys = Object.keys(family.styles);

          // Walk each style
          for (let j = 0; j < styleKeys.length; j++) {

            // Read the style entry
            const styleKey = styleKeys[j];
            const entry = family.styles[styleKey];

            // Skip entries without a url (native/Expo-only entries)
            const entryError = Validators.validateStyleEntry(entry);

            // Skip styles with no usable web font URL
            if (entryError) {
              continue;
            }

            // Skip styles already loaded (style-level incremental loading).
            // The composite key uses \u001F (ASCII Unit Separator) so it cannot
            // collide with any human-readable identifier.
            const compositeKey = familyName + SEPARATOR + styleKey;

            // Skip an already-loaded style
            if (state.loadedStyles.has(compositeKey)) {
              continue;
            }

            // Build the @font-face string from the core
            const result = Lib.Font.buildFontFaceString(
              familyName,
              entry.url,
              entry.weight,
              entry.style
            );

            // Collect the built face
            if (result.success) {
              // Collect the face and its load entry
              cssStrings.push(result.css);
              cssEntries.push({ familyName: familyName, styleKey: styleKey, css: result.css });
              loadEntries.push({ familyName: familyName, styleKey: styleKey, entry: entry });
            }

          }

        }

        // Inject every valid face before asking the browser to load it
        let styleNode = null;

        // Build the style node when faces exist
        if (!Lib.Utils.isEmptyArray(cssStrings)) {
          // Build and fill the style node
          styleNode = doc.createElement('style');
          styleNode.setAttribute('data-font-loader', 'helper-font-ext-web');
          styleNode.textContent = cssStrings.join('\n');
          const parent = doc.querySelector(CONFIG.PARENT_SELECTOR) || doc.head || doc.documentElement;

          // Throw when no parent exists
          if (!parent) {
            throw new Error('font style parent unavailable');
          }

          // Attach the node
          parent.appendChild(styleNode);
          state.styleNodes.push(styleNode);
        }

        // Wait for every browser face check when the FontFaceSet API is available.
        // Escape the family name for a double-quoted CSS string so a name
        // containing " or ; cannot corrupt the descriptor.
        const checks = loadEntries.map(function (item) {
          // Reject when the FontFaceSet API is missing
          if (!doc.fonts || !Lib.Utils.isFunction(doc.fonts.load)) {
            return Promise.reject(new Error('browser font checks unavailable'));
          }

          // Build the load descriptor
          const style = item.entry.style || 'normal';
          const weight = item.entry.weight || '400';
          const escapedName = _Web.escapeDoubleQuoted(item.familyName);
          // Load the face and check the result
          return doc.fonts.load(style + ' ' + weight + ' 1em "' + escapedName + '"').then(function (faces) {
            // Throw when no faces matched
            if (!Array.isArray(faces) || Lib.Utils.isEmptyArray(faces)) {
              throw new Error('browser font check returned no matching faces');
            }
            // Return the loaded item
            return item;
          });
        });
        const results = await Promise.allSettled(checks);

        // Track success and failure at the style level (not family level)
        // so a successful style from a partially failing call is retained.
        const successfulStyleKeys = new Set();
        const failedStyleKeys = new Set();

        // Sort each result into success or failure
        for (let i = 0; i < results.length; i++) {
          const compositeKey = loadEntries[i].familyName + SEPARATOR + loadEntries[i].styleKey;

          // Mark a style successful only when its face load fulfilled
          if (results[i].status === 'fulfilled') {
            successfulStyleKeys.add(compositeKey);
          } else {
            failedStyleKeys.add(compositeKey);
          }
        }

        // Record every successful style independently of family completion.
        // Remove it from failedStyles in case a prior call had marked it failed.
        for (let i = 0; i < loadEntries.length; i++) {
          const compositeKey = loadEntries[i].familyName + SEPARATOR + loadEntries[i].styleKey;

          // Record the outcome
          if (successfulStyleKeys.has(compositeKey)) {
            state.loadedStyles.add(compositeKey);
            state.failedStyles.delete(compositeKey);
          } else {
            state.failedStyles.add(compositeKey);
          }
        }

        // Determine family-level loaded status. A family is loaded only when
        // every style in this call succeeded and no prior failure remains.
        const familyOutcomes = {};
        // Compute each family outcome
        for (let i = 0; i < loadEntries.length; i++) {
          // Read the family name
          const fn = loadEntries[i].familyName;

          // Start the family record
          if (!(fn in familyOutcomes)) {
            familyOutcomes[fn] = { allSuccess: true };
          }

          // Check the style outcome
          const key = fn + SEPARATOR + loadEntries[i].styleKey;

          // Mark the family failed
          if (failedStyleKeys.has(key)) {
            familyOutcomes[fn].allSuccess = false;
          }
        }


        // List the outcome families
        const outcomeFamilyNames = Object.keys(familyOutcomes);

        // Record each family status
        for (let i = 0; i < outcomeFamilyNames.length; i++) {
          const fn = outcomeFamilyNames[i];

          // Mark the family loaded
          if (familyOutcomes[fn].allSuccess) {
            state.loadedFamilies.add(fn);

            // Tell the core the family loaded
            if (Lib.Font.isRegistered(fn)) {
              Lib.Font.markLoaded(fn);
            }
          } else {
            state.loadedFamilies.delete(fn);
          }
        }


        // Record overall loaded state
        state.loaded = failedStyleKeys.size === 0;

        // Retain CSS for every successful style, not just fully-successful families
        if (styleNode) {
          const successfulCss = cssEntries
            .filter(function (item) {
              // Keep the successful faces
              return successfulStyleKeys.has(item.familyName + SEPARATOR + item.styleKey);
            })
            .map(function (item) {
              // Keep the declaration for this successfully loaded face
              return item.css;
            });

          // Write the surviving css
          if (!Lib.Utils.isEmptyArray(successfulCss)) {
            styleNode.textContent = successfulCss.join('\n');
          } else if (styleNode.parentNode) {
            // Detach the empty node
            styleNode.parentNode.removeChild(styleNode);
            state.styleNodes.splice(state.styleNodes.indexOf(styleNode), 1);
          }
        }

        // A browser load rejection is an operational failure, not readiness.
        // Return LOAD_FAILED when style injection succeeded but one or more
        // face checks failed; keep DOCUMENT_UNAVAILABLE for missing DOM.
        return completeLoad(state.loaded
          ? { success: true, error: null }
          : { success: false, error: ERRORS.LOAD_FAILED });

      } catch (domError) {

        // Log the DOM error and return a document-unavailable envelope
        if (Lib.Debug) {
          Lib.Debug.debug('helper-font-ext-web loadManifest failed', {
            message: domError.message
          });
        }

        // Return the failure result
        return completeLoad({
          success: false,
          error: ERRORS.DOCUMENT_UNAVAILABLE
        });

      }

    },


    /********************************************************************
    Check whether all registered fonts have finished loading.

    @return {Boolean} - true if all fonts have loaded, false otherwise
    *********************************************************************/
    isReady: function () {

      // Return the loaded flag
      return state.loaded;

    },


    /********************************************************************
    Check whether a specific font family has been loaded by this adapter.

    @param {String} familyName - The family name to check

    @return {Boolean} - true if the family has been loaded, false otherwise
    *********************************************************************/
    isFamilyLoaded: function (familyName) {

      // Report whether the family has finished loading
      return state.loadedFamilies.has(familyName);

    },


    // ~~~~~~~~~~~~~~~~~~~~ Cleanup ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Remove the injected style node from the DOM and reset loaded state.
    Useful for hot reload or test cleanup.

    @return {void}
    *********************************************************************/
    clearManifest: function () {

      // Remove every style node retained across incremental load cycles
      for (let i = 0; i < state.styleNodes.length; i++) {
        // Detach a still-mounted node
        if (state.styleNodes[i].parentNode) {
          state.styleNodes[i].parentNode.removeChild(state.styleNodes[i]);
        }
      }

      // Reset all loaded state
      state.styleNodes = [];
      state.loaded = false;
      state.loadedFamilies.clear();
      state.loadedStyles.clear();
      state.failedStyles.clear();

    }

  };///////////////////////////Public Functions END//////////////////////////////

  // Private helpers
  const _Web = {

    /********************************************************************
    Escape a family name for a double-quoted CSS string used inside a
    FontFaceSet.load() descriptor. Backslash is escaped first so the
    sequence is idempotent, then double quotes are escaped. Control
    characters below U+0020 are dropped.

    @param {String} value - Raw family name
    @return {String} - Escaped family name
    *********************************************************************/
    escapeDoubleQuoted: function (value) {

      // Escape backslash first so the escape sequence is idempotent
      let escaped = value.replace(/\\/g, '\\\\');

      // Escape double quotes
      escaped = escaped.replace(/"/g, '\\"');

      // Drop control characters below U+0020
      let filtered = '';

      // Filter out code units below U+0020
      for (let c = 0; c < escaped.length; c++) {
        // Append the code unit when it is outside the filtered range
        if (escaped.charCodeAt(c) >= 0x20) {
          filtered += escaped.charAt(c);
        }
      }

      // Return the escaped and filtered value
      return filtered;

    }

  };

  // Return the adapter interface
  return WebFontAdapter;

};/////////////////////////// createInterface END //////////////////////////////
