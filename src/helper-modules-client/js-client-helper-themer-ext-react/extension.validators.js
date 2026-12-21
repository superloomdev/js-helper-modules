// Info: Validators for helper-themer-ext-react.
//
// Validates the injected dependencies and the ThemeProvider props.
// Uses Lib.Utils type-check primitives, never raw typeof.
// All failures throw TypeError synchronously - this module has no
// operational errors because it performs no I/O.


/////////////////////////// Module-Loader START ////////////////////////////////

/********************************************************************
Validators factory. Receives Lib and ERRORS by injection from the
main module loader and returns a Validators object closed over them.

@param {Object} Lib - Lib container with Utils
@param {Object} ERRORS - Frozen error catalog

@return {Object} - Validators object
*********************************************************************/
export default function createValidators (Lib, ERRORS) {

  // Define the public validators
  const Validators = {


    // ~~~~~~~~~~~~~~~~~~~~ Config ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Validates the merged configuration. No keys are defined yet, so
    this is a no-op reserved for future extension-specific knobs.

    @param {Object} CONFIG - Merged configuration for this instance
    *********************************************************************/
    validateConfig: function (CONFIG) { // eslint-disable-line no-unused-vars

      // No config keys yet - reserved for future knobs

    },


    // ~~~~~~~~~~~~~~~~~~~~ Dependency Injection ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Validates that the injected shared_libs container carries React
    and a built Themer instance.

    @param {Object} shared_libs - Lib container from the host
    *********************************************************************/
    validateSharedLibs: function (shared_libs) {

      // React must be present and must be an object (React 18 exports an object, not a function)
      if (!Lib.Utils.isObject(shared_libs) || !Lib.Utils.isObject(shared_libs.React)) {

        _Validators.fail('shared_libs.React', ERRORS.MUST_HAVE_REACT);

      }

      // Themer must be present and must be an object (a built instance)
      if (!Lib.Utils.isObject(shared_libs) || !Lib.Utils.isObject(shared_libs.Themer)) {

        _Validators.fail('shared_libs.Themer', ERRORS.MUST_HAVE_THEMER);

      }

    },


    // ~~~~~~~~~~~~~~~~~~~~ Provider Props ~~~~~~~~~~~~~~~~~~~~

    /********************************************************************
    Validates the template prop received by ThemeProvider.

    @param {Object} template - The themer template to derive from
    *********************************************************************/
    validateTemplate: function (template) {

      // Reject a non-object template
      if (!Lib.Utils.isObject(template)) {

        _Validators.fail('template', ERRORS.MUST_BE_PLAIN_OBJECT);

      }

    },


    /********************************************************************
    Validates the layers prop received by ThemeProvider.

    @param {Array} layers - Ordered sparse overlays
    *********************************************************************/
    validateLayers: function (layers) {

      // Reject a non-array layers prop
      if (!Array.isArray(layers)) {

        _Validators.fail('layers', ERRORS.MUST_BE_LAYER_ARRAY);

      }

    },


    /********************************************************************
    Validates the platform prop received by ThemeProvider.

    @param {String} platform - Target emit platform
    *********************************************************************/
    validatePlatform: function (platform) {

      // Reject an unknown platform
      if (!Lib.Utils.isString(platform) || (platform !== 'web' && platform !== 'native')) {

        _Validators.fail('platform', ERRORS.MUST_BE_PLATFORM);

      }

    },


    /********************************************************************
    Validates the optional transform prop received by ThemeProvider.
    A transform must be a function when provided.

    @param {*} transform - Optional transform function
    *********************************************************************/
    validateTransform: function (transform) {

      // Reject a non-function transform
      if (transform !== undefined && !Lib.Utils.isFunction(transform)) {

        _Validators.fail('transform', ERRORS.MUST_BE_FUNCTION);

      }

    }


  };


  /////////////////////////// Private Functions START ////////////////////////////
  const _Validators = {


    /********************************************************************
    Throws a TypeError with the module prefix and the field path.

    @param {String} path - Field path where the error was found
    @param {String} rule - Error rule from the catalog
    *********************************************************************/
    fail: function (path, rule) {

      // Throw the programmer error
      throw new TypeError('[helper-themer-ext-react] ' + path + ' ' + rule);

    }


  };//////////////////////////Private Functions END//////////////////////////////

  // Return the public interface
  return Validators;

};///////////////////////////// Module-Loader END ////////////////////////////////
