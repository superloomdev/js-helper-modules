// Info: The Node 24 ESM baseline. Every Superloom module lints against
// this preset unless it needs browser globals (use `browser`) or JSX
// (use `app`). Globals are the Node 24 global surface only - no browser
// globals - so a stray `document` or `window` reference in a server module
// is caught as no-undef.
//
// Compatibility: ESLint 9+ flat config format. Requires @eslint/js as a peer.
//
// Structure: Exports a flat-config array of 3 objects:
//   [0] - Global ignores (test dirs, node_modules, .git, coverage)
//   [1] - js.configs.recommended (baseline security and correctness rules)
//   [2] - Language options (ecmaVersion, sourceType, Node 24 globals), the
//         `superloom` plugin, and the full rule set (code style, spacing,
//         variables, safety, the two Superloom rules)
//
// The rule set is split into named blocks so docs/api.md can describe each
// block independently. NODE_GLOBALS, RULES and PLUGIN are also attached as
// named exports so the browser and app presets can layer on top without
// duplicating.
import js from '@eslint/js';
import stepComments from '../rules/step-comments.js';
import utilsPrimitives from '../rules/utils-primitives.js';


///////////////////////////// Node Globals START ///////////////////////////////

// Node 24 global surface. Anything not listed here is an error when referenced.
// This covers the full Node 24 runtime: core modules, timers, Web APIs that
// Node 24 exposes globally (fetch, crypto, AbortController, etc.).
// module, require, __dirname, __filename are kept for the two Expo toolchain
// config files (metro.config.js, babel.config.js) that are deliberately CJS.
const NODE_GLOBALS = {
  console: 'readonly',
  process: 'readonly',
  Buffer: 'readonly',
  __dirname: 'readonly',
  __filename: 'readonly',
  global: 'readonly',
  globalThis: 'readonly',
  module: 'readonly',
  require: 'readonly',
  exports: 'readonly',
  structuredClone: 'readonly',
  URL: 'readonly',
  URLSearchParams: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  clearInterval: 'readonly',
  setImmediate: 'readonly',
  queueMicrotask: 'readonly',
  TextEncoder: 'readonly',
  TextDecoder: 'readonly',
  atob: 'readonly',
  btoa: 'readonly',
  crypto: 'readonly',
  fetch: 'readonly',
  AbortController: 'readonly',
  AbortSignal: 'readonly',
  Blob: 'readonly',
  FormData: 'readonly',
  Headers: 'readonly',
  Request: 'readonly',
  Response: 'readonly'
};

////////////////////////////// Node Globals END ////////////////////////////////


/////////////////////////////// Rules START ///////////////////////////////////

// The rule set. Organized into named blocks matching docs/api.md:
//   - Code style (semicolons, quotes, indentation, trailing commas)
//   - Spacing (blank lines, function/block padding, keyword/operator spacing)
//   - Variables (no-unused-vars, no-var, prefer-const)
//   - Safety (eval, implied-eval, throw-literal, etc.)
//
// Key decisions documented inline so future maintainers know WHY a value is
// what it is, not just WHAT it is.
const RULES = {
  // Code style
  'semi': ['error', 'always'],
  'quotes': ['error', 'single'],
  'indent': ['error', 2],
  'comma-dangle': ['error', 'never'],
  'no-trailing-spaces': 'error',
  'eol-last': 'error',

  // Spacing - blank lines around functions and blocks
  'padding-line-between-statements': [
    'error',
    { blankLine: 'always', prev: 'block', next: '*' },
    { blankLine: 'always', prev: '*', next: 'block' },
    { blankLine: 'always', prev: 'function', next: '*' },
    { blankLine: 'always', prev: '*', next: 'function' }
  ],

  // Codifies the house 3/2/1 banner spacing. max:2 would flag 202 sites.
  'no-multiple-empty-lines': ['error', { max: 3, maxEOF: 1, maxBOF: 0 }],

  // Array and object formatting stays flexible
  'array-element-newline': 'off',
  'array-bracket-newline': 'off',
  'object-curly-newline': 'off',
  'object-property-newline': 'off',

  // Additional formatting preferences
  'space-before-function-paren': ['error', 'always'],
  'space-before-blocks': 'error',
  'keyword-spacing': 'error',
  'space-infix-ops': 'error',
  'object-curly-spacing': ['error', 'always'],
  'array-bracket-spacing': ['error', 'never'],
  'comma-spacing': ['error', { before: false, after: true }],
  'curly': ['error', 'all'],
  'brace-style': ['error', '1tbs', { allowSingleLine: false }],

  // No underscore escape. Parity params use an inline eslint-disable-line.
  'no-unused-vars': ['error', { args: 'after-used' }],

  // Modern JS preferences
  'no-var': 'error',
  'prefer-const': ['error', { destructuring: 'any' }],

  // Correctness and safety
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-with': 'error',
  'no-alert': 'error',
  'no-throw-literal': 'error',
  'prefer-promise-reject-errors': 'error',
  'no-async-promise-executor': 'error',
  'no-constant-binary-expression': 'error',
  'no-duplicate-imports': 'error',
  'no-self-compare': 'error',

  // Naming conventions - banned verbs. Use create/parse (row 9), format/parse
  // (row 10), disjoin (row 11), or build (row 20) instead. See conventions-registry.md
  // and function-naming.md - Banned Verbs.
  'no-restricted-syntax': ['error',
    {
      selector: 'FunctionDeclaration[id.name=/^(construct|deconstruct)[A-Z]/]',
      message: 'Use create/parse, format/parse, disjoin, or build instead of construct/deconstruct. See function-naming.md - Banned Verbs.'
    },
    {
      selector: 'VariableDeclarator[id.name=/^(construct|deconstruct)[A-Z]/]',
      message: 'Use create/parse, format/parse, disjoin, or build instead of construct/deconstruct. See function-naming.md - Banned Verbs.'
    },
    {
      selector: 'Property[key.name=/^(construct|deconstruct)[A-Z]/]',
      message: 'Use create/parse, format/parse, disjoin, or build instead of construct/deconstruct. See function-naming.md - Banned Verbs.'
    },
    {
      selector: 'MethodDefinition[key.name=/^(construct|deconstruct)[A-Z]/]',
      message: 'Use create/parse, format/parse, disjoin, or build instead of construct/deconstruct. See function-naming.md - Banned Verbs.'
    },
    {
      selector: 'FunctionDeclaration[id.name=/^(read|ensure|transform)[A-Z]/]',
      message: 'Use get or load instead of read, create or assert instead of ensure, format or parse instead of transform. See function-naming.md - Banned Verbs.'
    },
    {
      selector: 'VariableDeclarator[id.name=/^(read|ensure|transform)[A-Z]/]',
      message: 'Use get or load instead of read, create or assert instead of ensure, format or parse instead of transform. See function-naming.md - Banned Verbs.'
    },
    {
      selector: 'Property[key.name=/^(read|ensure|transform)[A-Z]/]',
      message: 'Use get or load instead of read, create or assert instead of ensure, format or parse instead of transform. See function-naming.md - Banned Verbs.'
    },
    {
      selector: 'MethodDefinition[key.name=/^(read|ensure|transform)[A-Z]/]',
      message: 'Use get or load instead of read, create or assert instead of ensure, format or parse instead of transform. See function-naming.md - Banned Verbs.'
    }
  ],

  // The two Superloom rules of the plugin `superloom`. They are warnings
  // while existing modules get their step comments and their Lib.Utils
  // calls; they become errors after that migration.
  'superloom/step-comments': 'warn',
  'superloom/utils-primitives': 'warn'
};

//////////////////////////////// Rules END //////////////////////////////////////


/////////////////////////////// Plugin START ///////////////////////////////////

// The plugin `superloom`. Its rules live in `rules/` next to the presets so
// the package needs no external plugin dependency. `browser` and `app`
// inherit the plugin through the spread of this preset.
const PLUGIN = {
  rules: {
    'step-comments': stepComments,
    'utils-primitives': utilsPrimitives
  }
};

//////////////////////////////// Plugin END ////////////////////////////////////


/////////////////////////// Flat-Config Export START ///////////////////////////

// The exported flat-config array. ESLint consumes this directly when a
// consumer's `eslint.config.js` does `export default base`.
export default [

  // [0] Global ignores. Directories that ESLint should never lint.
  {
    ignores: [
      '_test/**',
      'node_modules/**',
      '.git/**',
      'coverage/**'
    ]
  },

  // [1] Baseline recommended rules from @eslint/js. Provides security and
  // correctness rules like no-undef, no-unused-vars (overridden below),
  // no-cond-assign, etc.
  js.configs.recommended,

  // [2] Project rules. Language options (Node 24 globals, ESM), the
  // `superloom` plugin, and the full rule set defined above. This is the
  // block that consumers override if they need browser globals (see
  // presets/browser.js).
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs', '**/*.jsx'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: NODE_GLOBALS
    },
    plugins: { superloom: PLUGIN },
    rules: RULES
  }
];

// Named exports for preset layering. The browser preset spreads `base` and
// adds its own globals overlay; it needs NODE_GLOBALS to avoid duplication.
// RULES is exported for test assertions and documentation generation.
// PLUGIN holds the `superloom` plugin object that config [2] registers.
export { NODE_GLOBALS, RULES, PLUGIN };

//////////////////////////// Flat-Config Export END ////////////////////////////
