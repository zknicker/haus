import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nativeTokens } from './native-tokens.mjs';
import { strataControls } from './strata-controls.mjs';

const kit = 'packages/haus-kit/Sources/HausKit/search.swift';
const nova = 'apps/nova/Sources/Nova/commands.swift';
const gallery = 'experiments/haus-metal/Sources/Gallery/';
const declarations =
    'public struct KitControlID {}\nenum KitCommandSearch {}\nfinal class KitSearchList {}';
const use =
    'KitControlID(option)\nKitCommandSearch.matches(name, query: q); KitCommandSearch.step(); KitCommandSearch.commit(); KitCommandSearch.escape(); KitCommandSearch.link()\nKitSearchList.models()';

function check(code, consumer = use, owner = declarations) {
    const files = new Map();
    for (const [path, source] of [
        [kit, owner],
        [nova, consumer],
        [gallery + 'story.swift', use + '\n' + code],
        [gallery + 'proof-input.swift', 'scene.current.title == "Home"'],
        ['apps/nova/Sources/Nova/home-parity.swift', use],
    ]) {
        files.set(path, nativeTokens(path, source));
    }
    return strataControls(files);
}

test('Strata shares controls and allows presentation copy and typed routing', () => {
    assert.deepEqual(
        check('var id: String { controlID.rawValue }\nif story == .home { label = button.title }'),
        []
    );
});

test('Strata rejects identity from labels and conditional dispatch by page title', () => {
    for (const code of [
        'var id: String { "\\(option)/\\(title)" }',
        'func identifier(_ item: Command) -> String { return item.title }',
        'if scene.current.title != "Home" {}',
    ]) {
        assert.deepEqual(
            check(code).map((item) => item.line),
            [4]
        );
    }
});

test('Strata catches a client fork, a missing Kit owner and proof-only references', () => {
    assert.match(check('class KitSearchList {}')[0].message, /once in Haus Kit/u);
    assert.match(check('', use, '')[0].message, /Missing shared/u);
    assert.match(check('', use.replace('matches', 'unlink'))[0].message, /matches/u);
    const errors = check('', use.replace('KitSearchList.models()', '// KitSearchList()'));
    assert.equal(errors.length, 1);
    assert.match(errors[0].message, /KitSearchList in apps\/nova/u);
});
