// Info: ESLint rule `superloom/utils-primitives`. A module tests for an empty
// string, an empty array or an empty object with the primitives of
// `Lib.Utils` (`isEmptyString`, `isEmptyArray`, `isEmptyObject`), never with
// a raw comparison. The rule reports the raw forms:
//   rawLength - `x.length === 0`, `x.length !== 0`, `x.length > 0`, also on
//               `Object.keys(x)`
//   rawEmpty  - `x === ''`, `x !== ''`

/* eslint-disable superloom/utils-primitives -- this package has no Lib.Utils: it has no runtime dependency */


////////////////////////////// Rule START //////////////////////////////////////

export default {

  meta: {
    type: 'suggestion',
    docs: {
      description: 'Require the Lib.Utils primitives in place of a raw test for an empty value'
    },
    schema: [],
    messages: {
      rawLength: 'Use Lib.Utils.isEmptyArray, isEmptyString or isEmptyObject in place of a raw `.length` comparison with 0.',
      rawEmpty: 'Use Lib.Utils.isEmptyString in place of a raw comparison with an empty string.'
    }
  },

  create: function (context) {


    /********************************************************************
    Tell if a node is the number 0.

    @param {Object} node - Expression node

    @return {Boolean} - true for the literal 0
    *********************************************************************/
    const isZero = function (node) {

      // Compare the literal value
      return node.type === 'Literal' && node.value === 0;

    };


    /********************************************************************
    Tell if a node is the empty string.

    @param {Object} node - Expression node

    @return {Boolean} - true for the literal ''
    *********************************************************************/
    const isEmptyText = function (node) {

      // Compare the literal value
      return node.type === 'Literal' && node.value === '';

    };


    /********************************************************************
    Tell if a node reads the property `length`.

    @param {Object} node - Expression node

    @return {Boolean} - true for `x.length`
    *********************************************************************/
    const isLength = function (node) {

      // Read the name of a plain property
      return node.type === 'MemberExpression' && node.computed === false && node.property.name === 'length';

    };


    // The visitors of the rule
    return {

      BinaryExpression: function (node) {

        // Read the operator of the comparison
        const operator = node.operator;

        // Report a raw `.length` comparison with 0
        if ((operator === '===' || operator === '!==' || operator === '>') && isLength(node.left) && isZero(node.right)) {
          context.report({ node: node, messageId: 'rawLength' });
          return;
        }

        // Report a raw comparison with an empty string
        if ((operator === '===' || operator === '!==') && (isEmptyText(node.right) || isEmptyText(node.left))) {
          context.report({ node: node, messageId: 'rawEmpty' });
        }

      }

    };

  }

};

/////////////////////////////// Rule END ///////////////////////////////////////
