import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nativeTokens } from './native-tokens.mjs';
import { strataImports } from './strata-imports.mjs';

const feature = 'apps/nova/features/chat/sub/chat.odin';
const shell = 'apps/nova/shell/shell.odin';
const story = 'experiments/haus-metal/gallery/features/09-chat/story.odin';
const catalog = 'experiments/haus-metal/gallery/catalog/catalog.odin';
const galleryShell = 'experiments/haus-metal/gallery/shell/shell.odin';
const kitOdin = 'packages/haus-kit/ui/theme.odin';
const client = 'apps/nova/Sources/NovaClient/tabs.swift';
const clientTest = 'apps/nova/Tests/NovaClientTests/deep/tabs.swift';
const host = 'apps/nova/Sources/Nova/scene.swift';
const kit = 'packages/haus-kit/Sources/HausKit/picker.swift';
const gallery = 'experiments/haus-metal/Sources/Gallery/main.swift';

const run = (path, code) => strataImports(new Map([[path, nativeTokens(path, code)]]));

const valid = [
    [feature, 'import u "kit:ui"\nimport "base:runtime"\nimport "core:testing"'],
    [shell, 'import f "feature:home"'],
    [story, 'import "kit:ui"\nimport "gallery:catalog"'],
    [galleryShell, 'import "registry:examples"'],
    [kitOdin, '// import "core:os"\nx :: "core:net"\nimport "core:math/linalg"'],
    [client, 'import HausTransport\nimport HausModels\nlet title = "import AppKit"'],
    [host, 'import WebKit\nimport NovaClient\npage.load(URLRequest(url: url))'],
    [kit, 'import AppKit\nimport Metal\n#if canImport(Display)\nimport Display\n#endif'],
    [gallery, 'import HausKit\n// URLSession\nlet title = "import Network"'],
];

const invalid = [
    [feature, 'import "feature:home"\nimport "../home"\nimport "./home"', [1, 2, 3]],
    [feature, 'import "kit:ui/sub"\nimport "kit:uix"\nimport "core:../os"', [1, 2, 3]],
    [feature, 'import\n alias\n "gallery:catalog"\nforeign import lib "a"', [1, 4]],
    [shell, 'import o "core:os/os2"\nimport "core:./net"\nimport "core:sys"', [1, 2, 3]],
    [story, 'import "feature:chat"\nimport "gallery:shell"', [1, 2]],
    [catalog, 'import "core:thread"', [1]],
    [galleryShell, 'import "gallery:features"', [1]],
    [kitOdin, 'import "kit:ui"\nimport "core:dynlib"', [1, 2]],
    [client, '#if DEBUG\n@preconcurrency import AppKit\n#endif\nimport HausKit', [2, 4]],
    [clientTest, 'import struct Metal.MTLDevice', [1]],
    [host, 'import Network\nimport `HausTransport`', [1, 2]],
    [kit, 'import NovaClient\nlet s = Foundation.URLSession.shared', [1, 2]],
    [gallery, 'import Nova\nimport HausModels\nimport HausTransport', [1, 2, 3]],
];

test('strata imports accept allowed dependency directions', () => {
    for (const [path, code] of valid) {
        assert.deepEqual(run(path, code), [], `${path}\n${code}`);
    }
});

test('strata imports reject boundary violations at their lines', () => {
    for (const [path, code, lines] of invalid) {
        const errors = run(path, code);
        assert.deepEqual(
            errors.map((error) => error.line),
            lines,
            `${path}\n${code}`
        );
        assert.ok(errors.every((error) => error.path === path && error.message));
    }
});
