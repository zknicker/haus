import { expect, test } from 'bun:test';
import { evaluateAppStyles } from './check-app-styles.ts';

const check = (path: string, content: string, allowed = {}) =>
    evaluateAppStyles([{ content, path }], allowed);

test('accepts tokens, comments and allowed files', () => {
    expect(check('a.css', 'a { font-size: var(--text-sm); cursor: default; }')).toEqual([]);
    expect(check('a.css', 'a { outline: var(--focus-ring-width) solid var(--focus); }')).toEqual(
        []
    );
    expect(check('a.css', '/* never cursor-pointer */')).toEqual([]);
    expect(check('a.css', 'a { font-size: 160px; }', { 'a.css': 'scaled down' })).toEqual([]);
});

test('names the line that breaks a convention', () => {
    expect(check('a.css', 'a {\n font-size: 13px;\n}')[0]).toStartWith(
        'a.css:2: "font-size: 13px"'
    );
    expect(check('a.css', 'a { outline: 2px solid var(--focus); }')).toHaveLength(1);
    expect(check('a.css', 'a { box-shadow: 0 0 0 2px var(--focus); }')).toHaveLength(1);
    expect(check('a.css', 'a { cursor: pointer; }')).toHaveLength(1);
    expect(check('a.tsx', '<a className="cursor-pointer" />')).toHaveLength(1);
});

test('reports an exception that is no longer needed', () => {
    expect(check('a.css', 'a {}', { 'a.css': 'scaled down' })).toHaveLength(1);
});
