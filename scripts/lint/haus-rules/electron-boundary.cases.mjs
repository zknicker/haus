import { electronBoundary } from './electron-boundary.mjs';
import { testRule } from './rule-tester.mjs';

const mainFile = 'apps/website/electron/window-routing.cjs';
const rendererFile = 'apps/website/src/lib/desktop-bridge.ts';

testRule('electron-boundary', electronBoundary, {
    valid: [
        { code: "const { app } = require('electron');", filename: mainFile },
        { code: "const routing = require('./window-routing.cjs');", filename: mainFile },
        { code: "const build = require('../electron-builder.config.cjs');", filename: mainFile },
        { code: "import { x } from './desktop-browser.ts';", filename: rendererFile },
        { code: "import { x } from 'electron-store';", filename: rendererFile },
        {
            code: "const menu = require('../../../electron/app-menu.cjs');",
            filename: 'apps/website/src/features/shortcuts/shortcut-registry.test.ts',
        },
        {
            code: "const menu = require('../src/lib/x.ts');",
            filename: 'apps/website/electron/app-menu.test.cjs',
        },
    ],
    invalid: [
        {
            code: "const keys = require('../src/hooks/browser/browser-shortcut-keys.ts');",
            filename: mainFile,
            errors: [{ messageId: 'mainImportsRenderer' }],
        },
        {
            code: "import { ipcRenderer } from 'electron';",
            filename: rendererFile,
            errors: [{ messageId: 'rendererImportsMain' }],
        },
        {
            code: "import { shell } from 'electron/renderer';",
            filename: rendererFile,
            errors: [{ messageId: 'rendererImportsMain' }],
        },
        {
            code: "import { menu } from '../../electron/app-menu.cjs';",
            filename: rendererFile,
            errors: [{ messageId: 'rendererImportsMain' }],
        },
        {
            code: "const m = await import('../../electron/browser-shortcuts.cjs');",
            filename: rendererFile,
            errors: [{ messageId: 'rendererImportsMain' }],
        },
    ],
});
