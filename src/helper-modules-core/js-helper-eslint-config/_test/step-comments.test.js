// Info: Behavior tests for the rule `superloom/step-comments`. Each kind of
// finding has one planted body that the rule must report, and each legal
// construct has one body that the rule must pass. RuleTester runs ESLint on
// each body.
//
// Test runtime: Node.js `node --test`, no external services, no Docker.
import { test } from 'node:test';
import { RuleTester } from 'eslint';

import rule from '../rules/step-comments.js';


// Join the lines of one body
const lines = function (...rows) {
  return rows.join('\n');
};

const tester = new RuleTester({
  languageOptions: { ecmaVersion: 2022, sourceType: 'module' }
});


test('step-comments passes each legal construct and reports each planted finding', () => {
  tester.run('step-comments', rule, {

    valid: [

      // A body with one commented block
      lines(
        'const f = function (a) {',
        '',
        '  // Double the value',
        '  return a * 2;',
        '',
        '};'
      ),

      // Two statements of one block share one comment
      lines(
        'function f (a) {',
        '',
        '  // Build the pair',
        '  const b = a + 1;',
        '  const c = b + 1;',
        '',
        '  // Return the pair',
        '  return [b, c];',
        '',
        '}'
      ),

      // A short branch body is covered by the comment of the branch
      lines(
        'function f (a) {',
        '',
        '  // Reject a missing value',
        '  if (a === null) {',
        '    return false;',
        '  }',
        '',
        '  // Accept each other value',
        '  return true;',
        '',
        '}'
      ),

      // A short plain `else` is covered, an `else if` has its own comment
      lines(
        'function f (a) {',
        '',
        '  // Name the size',
        '  if (a > 10) {',
        '    return 1;',
        '  } else if (a > 5) {',
        '',
        '    // A middle value',
        '    return 2;',
        '',
        '  } else {',
        '    return 3;',
        '  }',
        '',
        '}'
      ),

      // A long loop body has a comment for each step
      lines(
        'function f (list) {',
        '',
        '  // Count the entries that are set',
        '  let count = 0;',
        '',
        '  // Read each entry',
        '  for (const item of list) {',
        '',
        '    // Read the value',
        '    const value = item.value;',
        '',
        '    // Skip an empty value',
        '    if (value === null) {',
        '      continue;',
        '    }',
        '',
        '    // Count the value',
        '    count += 1;',
        '',
        '  }',
        '',
        '  // Return the count',
        '  return count;',
        '',
        '}'
      ),

      // A `try` with a commented fallback
      lines(
        'async function f (run) {',
        '',
        '  // Run the task',
        '  try {',
        '    await run();',
        '  } catch (error) {',
        '',
        '    // Return a failure in place of the error',
        '    return false;',
        '',
        '  }',
        '',
        '  // Report success',
        '  return true;',
        '',
        '}'
      ),

      // Each `break` of a `case` has its own comment
      lines(
        'function f (kind) {',
        '',
        '  // Start with no label',
        '  let label = null;',
        '',
        '  // Map the kind to its label',
        '  switch (kind) {',
        '  case 1:',
        '    label = \'one\';',
        '',
        '    // Leave the switch',
        '    break;',
        '  default:',
        '    return null;',
        '  }',
        '',
        '  // Return the label',
        '  return label;',
        '',
        '}'
      ),

      // A `case` with braces follows the same rule
      lines(
        'function f (kind) {',
        '',
        '  // Start with no label',
        '  let label = null;',
        '',
        '  // Map the kind to its label',
        '  switch (kind) {',
        '  case 1: {',
        '    label = \'one\';',
        '',
        '    // Leave the switch',
        '    break;',
        '  }',
        '  default: {',
        '    return null;',
        '  }',
        '  }',
        '',
        '  // Return the label',
        '  return label;',
        '',
        '}'
      ),

      // An inline callback has its own comments
      lines(
        'function f (list) {',
        '',
        '  // Trim each entry',
        '  return list.map(function (item) {',
        '',
        '    // Trim this entry',
        '    return item.trim();',
        '',
        '  });',
        '',
        '}'
      ),

      // An arrow function with an expression body has no block
      lines(
        'function f (list) {',
        '',
        '  // Read each id',
        '  return list.map((item) => item.id);',
        '',
        '}'
      ),

      // A directive comment for ESLint stays between the step comment and the statement
      lines(
        'function f (a) {',
        '',
        '  // Compare without a type change',
        '  // eslint-disable-next-line eqeqeq',
        '  return a == 1;',
        '',
        '}'
      ),

      // A multi-line statement is one statement
      lines(
        'function f (a) {',
        '',
        '  // Return the envelope',
        '  return {',
        '    success: true,',
        '    value: a',
        '  };',
        '',
        '}'
      ),

      // A comment on the line of the opening brace is not the start of the body
      lines(
        'const f = function (a, b) { // eslint-disable-line no-unused-vars',
        '',
        '  // Return the first value',
        '  return a;',
        '',
        '};'
      ),

      // A loop with a label has its comment above the label
      lines(
        'function f (rows) {',
        '',
        '  // Find the first empty cell',
        '  outer: for (const row of rows) {',
        '',
        '    // Read each cell of the row',
        '    for (const cell of row) {',
        '',
        '      // Stop at the first empty cell',
        '      if (cell === null) {',
        '        break outer;',
        '      }',
        '',
        '    }',
        '',
        '  }',
        '',
        '}'
      ),

      // A comment before the statement on its line does not hide the comment above
      lines(
        'function f (a) {',
        '',
        '  // Return the value',
        '  /* istanbul ignore next */ return a;',
        '',
        '}'
      ),

      // A block comment is a step comment, and an empty body has no block
      lines(
        'function f (a) {',
        '',
        '  /* Return the value */',
        '  return a;',
        '',
        '}',
        'function g () {}'
      )

    ],

    invalid: [

      // The first block has no comment
      {
        code: lines(
          'function f (a) {',
          '',
          '  const b = a + 1;',
          '',
          '  // Return the sum',
          '  return b;',
          '',
          '}'
        ),
        errors: [{ messageId: 'firstBlock', line: 3 }]
      },

      // A block after a blank line has no comment
      {
        code: lines(
          'function f (a) {',
          '',
          '  // Add one',
          '  const b = a + 1;',
          '',
          '  const c = b + 1;',
          '',
          '  // Return the sum',
          '  return c;',
          '',
          '}'
        ),
        errors: [{ messageId: 'block', line: 6 }]
      },

      // A branch is glued to the call before it
      {
        code: lines(
          'function f (read) {',
          '',
          '  // Read the record',
          '  const result = read();',
          '  if (result === null) {',
          '    return false;',
          '  }',
          '',
          '  // Report success',
          '  return true;',
          '',
          '}'
        ),
        errors: [{ messageId: 'control', line: 5 }]
      },

      // The statement after a branch has no comment
      {
        code: lines(
          'function f (a, log) {',
          '',
          '  // Reject a missing value',
          '  if (a === null) {',
          '    return false;',
          '  }',
          '  log(a);',
          '',
          '  // Report success',
          '  return true;',
          '',
          '}'
        ),
        errors: [{ messageId: 'afterControl', line: 7 }]
      },

      // A return is glued to the statement before it
      {
        code: lines(
          'function f (a) {',
          '',
          '  // Add one',
          '  const b = a + 1;',
          '  return b;',
          '',
          '}'
        ),
        errors: [{ messageId: 'returnStep', line: 5 }]
      },

      // A catch body does not state the fallback
      {
        code: lines(
          'async function f (run) {',
          '',
          '  // Run the task',
          '  try {',
          '    await run();',
          '  } catch (error) {',
          '    return false;',
          '  }',
          '',
          '  // Report success',
          '  return true;',
          '',
          '}'
        ),
        errors: [{ messageId: 'catchStep', line: 7 }]
      },

      // An `else if` body has no comment of its own
      {
        code: lines(
          'function f (a) {',
          '',
          '  // Name the size',
          '  if (a > 10) {',
          '    return 1;',
          '  } else if (a > 5) {',
          '    return 2;',
          '  } else {',
          '    return 3;',
          '  }',
          '',
          '}'
        ),
        errors: [{ messageId: 'elseIfStep', line: 7 }]
      },

      // A `break` of a `case` has no comment
      {
        code: lines(
          'function f (kind) {',
          '',
          '  // Start with no label',
          '  let label = null;',
          '',
          '  // Map the kind to its label',
          '  switch (kind) {',
          '  case 1:',
          '    label = \'one\';',
          '    break;',
          '  default:',
          '    return null;',
          '  }',
          '',
          '  // Return the label',
          '  return label;',
          '',
          '}'
        ),
        errors: [{ messageId: 'breakStep', line: 10 }]
      },

      // A `break` inside the braces of a `case` has no comment
      {
        code: lines(
          'function f (kind) {',
          '',
          '  // Start with no label',
          '  let label = null;',
          '',
          '  // Map the kind to its label',
          '  switch (kind) {',
          '  case 1: {',
          '    label = \'one\';',
          '    break;',
          '  }',
          '  default:',
          '    return null;',
          '  }',
          '',
          '  // Return the label',
          '  return label;',
          '',
          '}'
        ),
        errors: [{ messageId: 'breakStep', line: 10 }]
      },

      // A `case` that holds only a `break` inside braces
      {
        code: lines(
          'function f (kind) {',
          '',
          '  // Branch on the kind',
          '  switch (kind) {',
          '  case 1: {',
          '    break;',
          '  }',
          '  }',
          '',
          '}'
        ),
        errors: [{ messageId: 'breakStep', line: 6 }]
      },

      // A bare block hides no statement
      {
        code: lines(
          'function f (a) {',
          '',
          '  // Add one',
          '  const b = a + 1;',
          '  {',
          '    return b;',
          '  }',
          '',
          '}'
        ),
        errors: [{ messageId: 'returnStep', line: 6 }]
      },

      // The body of a declared function does not start with a blank line
      {
        code: lines(
          'function f (a) {',
          '  // Return the value',
          '  return a;',
          '',
          '}'
        ),
        errors: [{ messageId: 'headerBlank', line: 2 }]
      },

      // A comment on the line of the opening brace does not stand for the blank line
      {
        code: lines(
          'const f = function (a, b) { // eslint-disable-line no-unused-vars',
          '  // Return the first value',
          '  return a;',
          '',
          '};'
        ),
        errors: [{ messageId: 'headerBlank', line: 2 }]
      },

      // A comment at the end of the `if` line is not the comment of the `try` below it
      {
        code: lines(
          'function f (text) {',
          '',
          '  // Parse a text that is set',
          '  if (text !== null) { // Only if not null',
          '    try {',
          '      text = JSON.parse(text);',
          '    } catch {',
          '',
          '      // Fall back to null for a text that is not JSON',
          '      text = null;',
          '',
          '    }',
          '  }',
          '',
          '  // Return the value',
          '  return text;',
          '',
          '}'
        ),
        errors: [{ messageId: 'control', line: 5 }]
      },

      // A comment at the end of a statement is not the comment of the next statement
      {
        code: lines(
          'function f (a) {',
          '',
          '  // Add one',
          '  const b = a + 1; // The sum',
          '  return b;',
          '',
          '}'
        ),
        errors: [{ messageId: 'returnStep', line: 5 }]
      },

      // A comment at the end of the `else if` line is not the first line of its body
      {
        code: lines(
          'function f (a) {',
          '',
          '  // Name the size',
          '  if (a > 10) {',
          '    return 1;',
          '  } else if (a > 5) { // A middle value',
          '    return 2;',
          '  }',
          '',
          '  // Return the default',
          '  return 3;',
          '',
          '}'
        ),
        errors: [{ messageId: 'elseIfStep', line: 7 }]
      },

      // A comment at the end of the `catch` line does not state the fallback in the body
      {
        code: lines(
          'async function f (run) {',
          '',
          '  // Run the task',
          '  try {',
          '    await run();',
          '  } catch (error) { // Ignore the error',
          '    return false;',
          '  }',
          '',
          '  // Report success',
          '  return true;',
          '',
          '}'
        ),
        errors: [{ messageId: 'catchStep', line: 7 }]
      },

      // A comment at the end of the `case` line is not the comment of the `break`
      {
        code: lines(
          'function f (kind) {',
          '',
          '  // Branch on the kind',
          '  switch (kind) {',
          '  case 1: // The first kind',
          '    break;',
          '  }',
          '',
          '}'
        ),
        errors: [{ messageId: 'breakStep', line: 6 }]
      },

      // A comment on the line of the opening brace is not the comment of the first block
      {
        code: lines(
          'function f (a) { // The value',
          '',
          '  return a;',
          '',
          '}'
        ),
        errors: [{ messageId: 'returnStep', line: 3 }]
      },

      // A loop with a label is a loop
      {
        code: lines(
          'function f (rows) {',
          '',
          '  // Count the rows',
          '  let count = 0;',
          '  outer: for (const row of rows) {',
          '    count += row.length;',
          '  }',
          '',
          '  // Return the count',
          '  return count;',
          '',
          '}'
        ),
        errors: [{ messageId: 'control', line: 5 }]
      },

      // An inline callback has no comment of its own
      {
        code: lines(
          'function f (list) {',
          '',
          '  // Trim each entry',
          '  return list.map(function (item) {',
          '    return item.trim();',
          '  });',
          '',
          '}'
        ),
        errors: [{ messageId: 'returnStep', line: 5 }]
      },

      // A long branch body needs a comment for each step
      {
        code: lines(
          'function f (a, state) {',
          '',
          '  // Reset the state for a new value',
          '  if (a !== state.value) {',
          '    state.value = a;',
          '    state.count = 0;',
          '    state.changed = true;',
          '  }',
          '',
          '  // Return the state',
          '  return state;',
          '',
          '}'
        ),
        errors: [{ messageId: 'block', line: 5 }]
      },

      // A directive comment for ESLint is not a step comment
      {
        code: lines(
          'function f (a) {',
          '',
          '  // eslint-disable-next-line eqeqeq',
          '  return a == 1;',
          '',
          '}'
        ),
        errors: [{ messageId: 'returnStep', line: 4 }]
      },

      // A comment with a blank line below it is not above the statement
      {
        code: lines(
          'function f (a) {',
          '',
          '  // Return the value',
          '',
          '  return a;',
          '',
          '}'
        ),
        errors: [{ messageId: 'returnStep', line: 5 }]
      }

    ]

  });
});
