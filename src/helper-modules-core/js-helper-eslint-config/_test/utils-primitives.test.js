// Info: Behavior tests for the rule `superloom/utils-primitives`. Each raw
// form has one planted line that the rule must report, and each legal
// form has one line that the rule must pass.
//
// Test runtime: Node.js `node --test`, no external services, no Docker.
import { test } from 'node:test';
import { RuleTester } from 'eslint';

import rule from '../rules/utils-primitives.js';

const tester = new RuleTester({
  languageOptions: { ecmaVersion: 2022, sourceType: 'module' }
});


test('utils-primitives passes each legal form and reports each raw form', () => {
  tester.run('utils-primitives', rule, {

    valid: [
      'const a = Lib.Utils.isEmptyArray(list);',
      'const a = Lib.Utils.isEmptyString(text);',
      'const a = list.length === 1;',
      'const a = list.length > 1;',
      'const a = list.length < 0;',
      'const a = index === 0;',
      'const a = text === \'x\';',
      'const a = list[\'length\'] === 0;'
    ],

    invalid: [
      { code: 'const a = list.length === 0;', errors: [{ messageId: 'rawLength' }] },
      { code: 'const a = list.length !== 0;', errors: [{ messageId: 'rawLength' }] },
      { code: 'const a = list.length > 0;', errors: [{ messageId: 'rawLength' }] },
      { code: 'const a = Object.keys(map).length === 0;', errors: [{ messageId: 'rawLength' }] },
      { code: 'const a = text === \'\';', errors: [{ messageId: 'rawEmpty' }] },
      { code: 'const a = text !== \'\';', errors: [{ messageId: 'rawEmpty' }] },
      { code: 'const a = \'\' === text;', errors: [{ messageId: 'rawEmpty' }] }
    ]

  });
});
