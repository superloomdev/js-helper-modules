// Info: ESLint rule `superloom/step-comments`. The mechanical check of the
// step-comment rules in `docs/principles/code-readability.md` - Step Comments.
// The rule proves that a comment is present. It does not judge what the
// comment says.
//
// What the rule reports, inside each function body:
//   firstBlock   - the first statement of a function has no comment above it
//   block        - a statement after a blank line has no comment above it
//   control      - an `if`, a loop, a `switch` or a `try` has no comment above it
//   afterControl - the statement after one of those has no comment above it
//   returnStep   - a `return` has no comment above it
//   catchStep    - the first statement of a `catch` body has no comment above it
//   elseIfStep   - the first statement of an `else if` body has no comment above it
//   breakStep    - a `break` of a `case` has no comment above it
//   headerBlank  - the body of a declared or assigned function does not start
//                  with a blank line
//
// What a comment covers: a body of one or two statements under an `if`, a
// plain `else`, a loop, a `try` or a `case` is covered by the comment of the
// statement that holds it. A control statement inside such a body still
// needs its own comment. A body of more than two statements follows each
// rule above. A function has no such cover: the body of each function,
// also of an inline callback, follows each rule above.
//
// Braces alone hold no body of their own. The statements of a bare block,
// also of a `case` with braces, are statements of the body around it.
//
// "Above" means a comment on a line of its own, directly above the statement.
// A comment at the end of a line of code belongs to that line: it is not the
// step comment of the next statement. A directive comment for ESLint
// (`eslint-disable-next-line`) is not a step comment. A comment on the line
// of the opening brace of a function is not a line of the body.
//
// A label does not change a statement: a loop with a label is a loop.

/* eslint-disable superloom/utils-primitives -- this package has no Lib.Utils: it has no runtime dependency */


///////////////////////////// Helpers START ////////////////////////////////////

// The statement kinds that start a block of their own
const CONTROL_TYPES = new Set([
  'IfStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
  'SwitchStatement',
  'TryStatement'
]);

// The parents that make a function a unit with its own documentation header
const UNIT_PARENT_TYPES = new Set([
  'Property',
  'MethodDefinition',
  'PropertyDefinition',
  'VariableDeclarator',
  'AssignmentExpression',
  'ExportDefaultDeclaration',
  'ExportNamedDeclaration'
]);

// A body of this many statements or fewer is covered by the comment above it
const SHORT_BODY_MAX = 2;

/////////////////////////////// Helpers END ////////////////////////////////////


////////////////////////////// Rule START //////////////////////////////////////

export default {

  meta: {
    type: 'layout',
    docs: {
      description: 'Require a step comment above each block, each branch and each return of a function'
    },
    schema: [],
    messages: {
      firstBlock: 'The first block of a function needs a step comment on the line above it.',
      block: 'A block after a blank line needs a step comment on the line above it.',
      control: 'An `if`, a loop, a `switch` or a `try` starts its own block and needs a step comment on the line above it.',
      afterControl: 'The statement after an `if`, a loop, a `switch` or a `try` starts a new block and needs a step comment on the line above it.',
      returnStep: 'A `return` needs a step comment on the line above it.',
      catchStep: 'The first statement of a `catch` body needs a step comment that states the fallback.',
      elseIfStep: 'An `else if` branch needs its own step comment as the first line of its body.',
      breakStep: 'A `break` of a `case` needs a step comment on the line above it.',
      headerBlank: 'The body of a function starts with one blank line.'
    }
  },

  create: function (context) {

    // The source text and its comments
    const source = context.sourceCode;


    /********************************************************************
    Tell if a comment is a directive for ESLint and not a step comment.

    @param {Object} comment - Comment token

    @return {Boolean} - true for a directive comment
    *********************************************************************/
    const isDirective = function (comment) {

      // A directive starts with the word eslint
      return /^\s*eslint[- ]/.test(comment.value);

    };


    /********************************************************************
    Tell if a token is a comment.

    @param {Object} token - Token or comment

    @return {Boolean} - true for a line comment or a block comment
    *********************************************************************/
    const isComment = function (token) {

      // The parser gives a comment one of these two types
      return token.type === 'Line' || token.type === 'Block';

    };


    /********************************************************************
    Tell if a comment is on a line of its own, with no code before it.

    @param {Object} comment - Comment token

    @return {Boolean} - true when no token is before the comment on its line
    *********************************************************************/
    const isOnOwnLine = function (comment) {

      // Read the token of code before the comment
      const before = source.getTokenBefore(comment);

      // The first comment of a file has no token before it
      if (before === null) {
        return true;
      }

      // Code on the same line makes the comment a trailing comment
      return before.loc.end.line < comment.loc.start.line;

    };


    /********************************************************************
    Read the statement that a label names.

    @param {Object} node - Statement node

    @return {Object} - The statement below each label
    *********************************************************************/
    const withoutLabel = function (node) {

      // Start at the statement
      let inner = node;

      // Step below each label
      while (inner.type === 'LabeledStatement') {
        inner = inner.body;
      }

      // Return the statement itself
      return inner;

    };


    /********************************************************************
    Tell if a statement has a step comment on the line directly above it.
    Directive comments between the step comment and the statement are skipped.

    @param {Object} node - Statement node

    @return {Boolean} - true when a step comment is directly above
    *********************************************************************/
    const hasCommentAbove = function (node) {

      // Walk the comments above the statement from the nearest one upward
      const comments = source.getCommentsBefore(node);
      let line = node.loc.start.line;

      // Read each comment, the nearest one first
      for (let i = comments.length - 1; i >= 0; i--) {

        // Read the comment
        const comment = comments[i];

        // A comment that starts on the line of the statement is not above it
        if (comment.loc.start.line === node.loc.start.line) {
          continue;
        }

        // Stop when a line without a comment is between the two
        if (comment.loc.end.line !== line - 1) {
          return false;
        }

        // A comment at the end of a line of code belongs to that line
        if (!isOnOwnLine(comment)) {
          return false;
        }

        // A step comment is directly above
        if (!isDirective(comment)) {
          return true;
        }

        // Continue above the directive comment
        line = comment.loc.start.line;

      }

      // No comment is above the statement
      return false;

    };


    /********************************************************************
    Tell if a blank line is between a statement and the code before it.
    The comments directly above the statement belong to the statement.

    @param {Object} node - Statement node
    @param {Object} previous - The statement before it

    @return {Boolean} - true when a blank line separates the two
    *********************************************************************/
    const hasBlankLineBefore = function (node, previous) {

      // Find the first line of the comments that are directly above
      const comments = source.getCommentsBefore(node);
      let top = node.loc.start.line;

      // Read each comment, the nearest one first
      for (let i = comments.length - 1; i >= 0; i--) {

        // A comment that is not directly above does not belong to the statement
        if (comments[i].loc.end.line !== top - 1) {
          break;
        }

        // Move the top line to the start of this comment
        top = comments[i].loc.start.line;

      }

      // A gap of more than one line is a blank line
      return top - previous.loc.end.line > 1;

    };


    /********************************************************************
    Tell if a function is a unit of its own or an inline callback.

    @param {Object} node - Function node

    @return {Boolean} - true for a declared or assigned function
    *********************************************************************/
    const isUnitFunction = function (node) {

      // A declaration is always a unit
      if (node.type === 'FunctionDeclaration') {
        return true;
      }

      // A function that is assigned or exported is a unit
      return UNIT_PARENT_TYPES.has(node.parent.type);

    };


    /********************************************************************
    List the statements of one body. A bare block is not a statement of
    its own: its statements take its place in the list.

    @param {Object[]} body - Statement nodes of one body

    @return {Object[]} - The statements, with each bare block opened
    *********************************************************************/
    const openBareBlocks = function (body) {

      // Collect the statements in the order of the source
      const statements = [];

      // Read each statement of the body
      for (const node of body) {

        // Put the statements of a bare block in the place of the block
        if (node.type === 'BlockStatement') {
          statements.push(...openBareBlocks(node.body));
          continue;
        }

        // Keep each other statement
        statements.push(node);

      }

      // Return the open list
      return statements;

    };


    /********************************************************************
    Check the statements of one body.

    @param {Object[]} body - Statement nodes of one body
    @param {Object} options - How the body is checked
    @param {Boolean} options.covered - true when the comment above the holder covers a short body
    @param {String} options.first_message - Message id for the first statement
    @param {Boolean} options.first_required - true when the first statement needs a comment in a short body too
    @param {Boolean} options.break_required - true when each `break` needs a comment

    @return {void}
    *********************************************************************/
    const checkBody = function (body, options) {

      // Open each bare block, also the braces of a `case`
      const statements = openBareBlocks(body);

      // A short body under a comment needs a comment only where a rule names the statement
      const is_short = options.covered && statements.length <= SHORT_BODY_MAX;

      // Check each statement of the body
      for (let i = 0; i < statements.length; i++) {

        // Read the statement and the one before it
        const node = statements[i];
        const previous = i > 0 ? statements[i - 1] : null;

        // A statement with a comment above it is correct
        if (hasCommentAbove(node)) {
          continue;
        }

        // A control statement always starts its own block, also below a label
        if (CONTROL_TYPES.has(withoutLabel(node).type)) {
          context.report({ node: node, loc: node.loc.start, messageId: 'control' });
          continue;
        }

        // A `break` of a `case` always has its own comment
        if (options.break_required && node.type === 'BreakStatement') {
          context.report({ node: node, loc: node.loc.start, messageId: 'breakStep' });
          continue;
        }

        // The first statement of some bodies always has its own comment
        if (previous === null && options.first_required) {
          context.report({ node: node, loc: node.loc.start, messageId: options.first_message });
          continue;
        }

        // The other statements of a short body are covered
        if (is_short) {
          continue;
        }

        // Report the statement by the reason that makes it a block start
        if (node.type === 'ReturnStatement') {
          context.report({ node: node, loc: node.loc.start, messageId: 'returnStep' });
        } else if (previous === null) {

          // The first statement of a body
          context.report({ node: node, loc: node.loc.start, messageId: options.first_message });

        } else if (CONTROL_TYPES.has(withoutLabel(previous).type)) {

          // The statement after a control statement
          context.report({ node: node, loc: node.loc.start, messageId: 'afterControl' });

        } else if (hasBlankLineBefore(node, previous)) {

          // A statement after a blank line
          context.report({ node: node, loc: node.loc.start, messageId: 'block' });

        }

      }

    };


    /********************************************************************
    Check the body of a function.

    @param {Object} node - Function node

    @return {void}
    *********************************************************************/
    const checkFunction = function (node) {

      // An arrow function with an expression body has no blocks
      if (node.body.type !== 'BlockStatement') {
        return;
      }

      // Read the statements of the body
      const statements = node.body.body;

      // Leave an empty body
      if (statements.length === 0) {
        return;
      }

      // Find the first comment or statement of the body
      const is_unit = isUnitFunction(node);
      let first = source.getTokenAfter(source.getFirstToken(node.body), { includeComments: true });

      // A comment on the line of the opening brace belongs to that line, not to the body
      while (isComment(first) && first.loc.start.line === node.body.loc.start.line) {
        first = source.getTokenAfter(first, { includeComments: true });
      }

      // The body of a declared or assigned function starts with one blank line
      if (is_unit && first.loc.start.line - node.body.loc.start.line < 2) {
        context.report({ node: node, loc: first.loc.start, messageId: 'headerBlank' });
      }

      // No comment outside a function covers its body
      checkBody(statements, { covered: false, first_message: 'firstBlock' });

    };


    // The visitors of the rule
    return {

      FunctionDeclaration: checkFunction,
      FunctionExpression: checkFunction,
      ArrowFunctionExpression: checkFunction,

      // The two bodies of an `if`
      IfStatement: function (node) {

        // An `else if` is the alternate of the `if` before it
        const is_else_if = node.parent.type === 'IfStatement' && node.parent.alternate === node;

        // Check the body of the branch. An `else if` body starts with its own comment
        if (node.consequent.type === 'BlockStatement') {
          checkBody(node.consequent.body, {
            covered: true,
            first_message: is_else_if ? 'elseIfStep' : 'block',
            first_required: is_else_if
          });
        }

        // Check the body of a plain `else`
        if (node.alternate && node.alternate.type === 'BlockStatement') {
          checkBody(node.alternate.body, { covered: true, first_message: 'block' });
        }

      },

      // The body of each loop
      'ForStatement, ForInStatement, ForOfStatement, WhileStatement, DoWhileStatement': function (node) {

        // Check the body of the loop
        if (node.body.type === 'BlockStatement') {
          checkBody(node.body.body, { covered: true, first_message: 'block' });
        }

      },

      // The statements of each `case`
      SwitchCase: function (node) {

        // Check the statements of the case. Each `break` has its own comment
        checkBody(node.consequent, { covered: true, first_message: 'block', break_required: true });

      },

      // The bodies of a `try`
      TryStatement: function (node) {

        // Check the body of the `try`
        checkBody(node.block.body, { covered: true, first_message: 'block' });

        // The first statement of a `catch` states the fallback
        if (node.handler) {
          checkBody(node.handler.body.body, { covered: false, first_message: 'catchStep', first_required: true });
        }

        // Check the body of the `finally`
        if (node.finalizer) {
          checkBody(node.finalizer.body, { covered: true, first_message: 'block' });
        }

      }

    };

  }

};

/////////////////////////////// Rule END ///////////////////////////////////////
