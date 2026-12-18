import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nativeTokens } from './native-tokens.mjs';

const texts = (filename, code) => nativeTokens(filename, code).map((token) => token.text);
const lines = (filename, code) => nativeTokens(filename, code).map((token) => token.line);

const swiftCases = [
    ['nested block comments', 'a /* x /* y */ z */ b // c\nd', ['a', 'b', 'd']],
    ['doc comment', '/// doc\nx', ['x']],
    ['unterminated block comment', 'a /* b', ['a']],
    ['comment marker in string', 'u = "http://x" + y', ['u', '=', '"http://x"', '+', 'y']],
    ['escaped quote', String.raw`f("a\"b", c)`, ['f', '(', String.raw`"a\"b"`, ',', 'c', ')']],
    ['empty string', 'a = "" + b', ['a', '=', '""', '+', 'b']],
    ['interpolation', 'x = "a\\(b)c"', ['x', '=', '"a\\(b)c"']],
    [
        'raw string',
        String.raw`s = #"a "hi" \#(x) \#" "# + y`,
        ['s', '=', String.raw`#"a "hi" \#(x) \#" "#`, '+', 'y'],
    ],
    ['raw string with more hashes', 's = ##"a "# b"## c', ['s', '=', '##"a "# b"##', 'c']],
    ['multiline string', 's = """\n a "b" \n """\nt', ['s', '=', '"""\n a "b" \n """', 't']],
    ['multiline raw string', 's = #"""\n"""x"""#\ny', ['s', '=', '#"""\n"""x"""#', 'y']],
    ['backtick identifier', 'import `AppKit`', ['import', '`AppKit`']],
    ['apostrophe', "a = 'b'", ['a', '=', "'", 'b', "'"]],
    ['directive', '#if DEBUG', ['#', 'if', 'DEBUG']],
    ['numbers', '0xff 1_000 3.14', ['0xff', '1_000', '3', '.', '14']],
];

const odinCases = [
    ['double colon', 'x :: proc() // c', ['x', ':', ':', 'proc', '(', ')']],
    ['nested block comments', `/* " /* ' */ " */ ok`, ['ok']],
    ['comment marker in string', 's := "a//b"', ['s', ':', '=', '"a//b"']],
    ['escaped backslash', String.raw`"a\\" b`, [String.raw`"a\\"`, 'b']],
    ['raw string', 'a := `l // one\n/* two */`\nb', ['a', ':', '=', '`l // one\n/* two */`', 'b']],
    ['rune', String.raw`c := '"'`, ['c', ':', '=', `'"'`]],
    ['escaped rune', String.raw`d := '\''`, ['d', ':', '=', String.raw`'\''`]],
    ['unterminated string', 'a := "oops\nb', ['a', ':', '=', '"oops', 'b']],
    ['range', 'a..<b', ['a', '.', '.', '<', 'b']],
    ['attribute', '@(private)', ['@', '(', 'private', ')']],
    ['numbers', 'x1 + 0xff / 1_000 3.14', ['x1', '+', '0xff', '/', '1_000', '3', '.', '14']],
];

test('swift tokens', () => {
    for (const [name, code, want] of swiftCases) {
        assert.deepEqual(texts('a.swift', code), want, name);
    }
});

test('odin tokens', () => {
    for (const [name, code, want] of odinCases) {
        assert.deepEqual(texts('a.odin', code), want, name);
    }
});

test('lines are 1-based across comments and multiline literals', () => {
    assert.deepEqual(lines('a.swift', 'a /* x\n/* y */\n*/ b\n"""\n\n"""\nc'), [1, 3, 4, 7]);
    assert.deepEqual(lines('a.odin', 'a := `x\ny`\n// c\nb'), [1, 1, 1, 1, 4]);
    assert.deepEqual(lines('a.odin', 'a\r\nb'), [1, 2]);
});
