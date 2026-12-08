import { posix } from 'node:path';
import { importSourceVisitors, isTestPath, repoPath } from './rule-scope.mjs';

const desktopMain = /(?:^|\/)apps\/website\/electron\//u;
const renderer = /(?:^|\/)apps\/website\/src\//u;
const electronModule = /^electron(?:\/|$)/u;

export const electronBoundary = {
    meta: {
        type: 'problem',
        messages: {
            mainImportsRenderer:
                'Electron main and preload never import renderer source. Pass data over IPC and expose it through preload.cjs (window.hausDesktop).',
            rendererImportsMain:
                'The renderer never imports Electron or main-process code. Reach the desktop shell through lib/desktop-bridge.ts (window.hausDesktop from preload.cjs).',
        },
    },
    create(context) {
        const path = repoPath(context);
        if (isTestPath(path)) {
            return {};
        }
        const side = desktopMain.test(path) ? 'main' : renderer.test(path) ? 'renderer' : null;
        if (!side) {
            return {};
        }
        const directory = posix.dirname(context.filename.replaceAll('\\', '/'));
        const check = (source) => {
            if (typeof source?.value !== 'string') {
                return;
            }
            const value = source.value;
            const resolved = value.startsWith('.') ? posix.resolve(directory, value) : null;
            if (side === 'main' && resolved && renderer.test(`${resolved}/`)) {
                context.report({ messageId: 'mainImportsRenderer', node: source });
            }
            const reachesMain =
                electronModule.test(value) || (resolved && desktopMain.test(`${resolved}/`));
            if (side === 'renderer' && reachesMain) {
                context.report({ messageId: 'rendererImportsMain', node: source });
            }
        };
        return importSourceVisitors(check);
    },
};
