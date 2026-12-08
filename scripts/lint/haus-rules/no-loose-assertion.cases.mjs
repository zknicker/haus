import { noLooseAssertion } from './no-loose-assertion.mjs';
import { testRule } from './rule-tester.mjs';

const loose = (matcher) => ({ data: { matcher }, messageId: 'loose' });
const noThrow = (matcher) => ({ data: { matcher }, messageId: 'noThrow' });

testRule('no-loose-assertion', noLooseAssertion, {
    valid: [
        'expect(result).toBe(3);',
        "expect(result).toEqual({ id: 'a' });",
        'expect(result).toBeUndefined();',
        'expect(result).toBeNull();',
        'expect(result).not.toBeDefined();',
        'expect(count).toBeGreaterThan(2);',
        'expect(count).toBeGreaterThanOrEqual(5);',
        'expect(items).toHaveLength(0);',
        'expect(items).not.toHaveLength(2);',
        "expect(() => parse('')).toThrow('empty input');",
        "await expect(load()).rejects.toThrow('missing');",
        'expect(value).not.toBe(other);',
        'assert.ok(value);',
        'expect.toBeDefined();',
    ],
    invalid: [
        { code: 'expect(result).toBeDefined();', errors: [loose('toBeDefined')] },
        { code: 'expect(ok).toBeTruthy();', errors: [loose('toBeTruthy')] },
        { code: 'expect(ok).toBeFalsy();', errors: [loose('toBeFalsy')] },
        { code: 'expect(ok).not.toBeTruthy();', errors: [loose('not.toBeTruthy')] },
        { code: 'expect(result).not.toBeUndefined();', errors: [loose('not.toBeUndefined')] },
        { code: 'expect(result).not.toBeNull();', errors: [loose('not.toBeNull')] },
        { code: 'expect(result).not.toBe(undefined);', errors: [loose('not.toBe')] },
        { code: 'expect(result).not.toEqual(null);', errors: [loose('not.toEqual')] },
        { code: 'expect(items).not.toEqual([]);', errors: [loose('not.toEqual')] },
        { code: 'expect(items).not.toHaveLength(0);', errors: [loose('not.toHaveLength')] },
        { code: 'expect(count).toBeGreaterThan(0);', errors: [loose('toBeGreaterThan')] },
        {
            code: 'expect(count).toBeGreaterThanOrEqual(1);',
            errors: [loose('toBeGreaterThanOrEqual')],
        },
        {
            code: 'expect(count).toBeGreaterThanOrEqual(0);',
            errors: [loose('toBeGreaterThanOrEqual')],
        },
        { code: 'await expect(load()).resolves.toBeDefined();', errors: [loose('toBeDefined')] },
        { code: "expect(() => parse('a')).not.toThrow();", errors: [noThrow('toThrow')] },
        { code: 'await expect(load()).resolves.not.toThrow();', errors: [noThrow('toThrow')] },
        { code: 'expect(run).not.toThrowError();', errors: [noThrow('toThrowError')] },
    ],
});
