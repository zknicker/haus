import { describe, it } from 'node:test';
import { RuleTester } from 'oxlint/plugins-dev';

RuleTester.describe = describe;
RuleTester.it = it;

export function testRule(name, rule, cases, lang = 'ts') {
    new RuleTester({ languageOptions: { parserOptions: { lang } } }).run(name, rule, cases);
}
