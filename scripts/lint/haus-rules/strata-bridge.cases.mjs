import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { nativeTokens } from './native-tokens.mjs';
import { strataBridge } from './strata-bridge.mjs';

const odin = { path: 'ui/mode.odin', name: 'Mode' };
const swift = { path: 'Sources/mode.swift', name: 'Mode' };
const odinModes = 'Mode :: enum i32 { Open, Close_Tab, One_Time_Code }';
const swiftModes = 'enum Mode: Int32 { case open, closeTab, oneTimeCode }';
const inSwift = (cases) => `enum Mode: Int32 { ${cases} }`;
const inOdin = (cases) => `Mode :: enum i32 { ${cases} }`;

function run(odinCode, swiftCode, aliases = {}, sentinel = null) {
    const files = new Map();
    for (const [side, code] of [
        [odin, odinCode],
        [swift, swiftCode],
    ]) {
        if (code !== undefined) {
            files.set(side.path, nativeTokens(side.path, code));
        }
    }
    return strataBridge(files, [{ odin, swift, aliases, sentinel }]);
}

describe('strata-bridge', () => {
    it('accepts matching declarations, values, conformances and method switches', () => {
        const body = `enum Mode: Int32, CaseIterable {
            case \`open\`
            case closeTab = 1, oneTimeCode
            var title: String { switch self { case .open: "Open"; default: "Other" } }
        }`;
        assert.deepEqual(run(odinModes, swiftModes), []);
        assert.deepEqual(run(odinModes, body), []);
        assert.deepEqual(
            run(inOdin('Header = 1, Separator'), inSwift('case header = 1, separator')),
            []
        );
    });

    it('maps aliases only when the contract names them', () => {
        const [a, b] = [inOdin('Button, Switch'), inSwift('case button, toggle')];
        assert.deepEqual(run(a, b, { switch: 'toggle' }), []);
        assert.equal(run(a, b).length, 1);
    });

    it('locates new, reordered and renumbered cases in the owning file', () => {
        const [extra] = run(odinModes, inSwift('case open, closeTab, oneTimeCode, extra'));
        assert.deepEqual([extra.path, extra.line], [swift.path, 1]);
        const [added] = run(inOdin('Open, Close_Tab, One_Time_Code, Extra'), swiftModes);
        assert.equal(added.path, odin.path);
        assert.match(added.message, /Extra = 3 \(ui\/mode\.odin:1\)/u);
        assert.match(
            run(odinModes, inSwift('case closeTab, open, oneTimeCode'))[0].message,
            /case 0/u
        );
        assert.match(run(inOdin('A = 1, B'), inSwift('case a = 1, b = 3'))[0].message, /b = 3/u);
    });

    it('checks the route for an empty selection before comparing sections', () => {
        const sentinel = { name: 'None', value: -1 };
        const route = (body) =>
            run(inOdin(body), inSwift('case inbox, issues'), { work: 'issues' }, sentinel);
        assert.deepEqual(route('None = -1, Inbox, Work'), []);
        assert.equal(route('None = -2, Inbox, Work').length, 1);
        assert.equal(route('Inbox, Work').length, 1);
        assert.equal(route('None = -1, Work, Inbox').length, 1);
    });

    it('rejects unsupported numbers, expressions and associated values', () => {
        for (const cases of [
            'open = 0 + 1',
            'open = 0xFF',
            'open = 1_000',
            'open = -1',
            'open(Int)',
        ]) {
            assert.equal(run(inOdin('Open'), inSwift(`case ${cases}`)).length, 1, cases);
        }
        for (const cases of ['Open = 0xFF', 'Open = 1 << 2', 'Open = Close', 'Open Close']) {
            assert.equal(run(inOdin(cases), inSwift('case open')).length, 1, cases);
        }
    });

    it('fails closed on missing, duplicate, wrong-typed or unclosed declarations', () => {
        assert.equal(run(odinModes, undefined).length, 1);
        assert.equal(run(undefined, undefined).length, 2);
        for (const code of [
            'enum Other: Int32 { case open }',
            `${swiftModes}\n${swiftModes}`,
            'enum Mode: Int { case open }',
            'enum Mode: Int32 { case open',
        ]) {
            assert.equal(run(odinModes, code).length, 1, code);
        }
        for (const code of [
            'Mode :: enum u8 { Open }',
            'Mode :: enum i32 { Open',
            'Mode :: enum i32 {}',
        ]) {
            assert.equal(run(code, swiftModes).length, 1, code);
        }
    });
});
