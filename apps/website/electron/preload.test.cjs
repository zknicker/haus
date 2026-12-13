'use strict';

const { describe, expect, test } = require('bun:test');
const { openerArguments } = require('./window-routing.cjs');

const { exposeDesktopBridge: runPreload } = require('./desktop-bridge.cjs');

function exposeDesktopBridge() {
    const exposed = new Map();
    runPreload({
        contextBridge: {
            exposeInMainWorld: (name, value) => {
                exposed.set(name, value);
            },
        },
        ipcRenderer: { invoke: () => undefined, off: () => undefined, on: () => undefined },
    });
    return exposed;
}

describe('desktop preload bridge', () => {
    test('exposes only the supported Haus bridge global', () => {
        expect([...exposeDesktopBridge().keys()]).toEqual(['hausDesktop']);
    });

    test('the bridge carries the live desktop surface', () => {
        const bridge = exposeDesktopBridge().get('hausDesktop');

        expect(bridge.loadsApp).toBe(true);
        expect(typeof bridge.authSessionPeek).toBe('function');
        expect(typeof bridge.authInitialize).toBe('function');
        expect(typeof bridge.authRefresh).toBe('function');
        expect(typeof bridge.authSignIn).toBe('function');
        expect(typeof bridge.authCancelSignIn).toBe('function');
        expect(typeof bridge.authSignOut).toBe('function');
        expect(typeof bridge.onAuthSession).toBe('function');
        expect(typeof bridge.openExternal).toBe('function');
        expect(typeof bridge.browserCommand).toBe('function');
        expect(typeof bridge.browserSnapshot).toBe('function');
        expect(typeof bridge.browserLayout).toBe('function');
        expect(bridge.browserBounds).toBeUndefined();
        expect(typeof bridge.browserCapture).toBe('function');
        expect(typeof bridge.onBrowserState).toBe('function');
        expect(typeof bridge.onBrowserFocus).toBe('function');
        expect(typeof bridge.onBrowserOpenRequest).toBe('function');
        expect(typeof bridge.onBrowserClosed).toBe('function');
        expect(bridge.onBrowserReveal).toBeUndefined();
        expect(typeof bridge.focusWindow).toBe('function');
        expect(typeof bridge.setAppIcon).toBe('function');
        for (const name of [
            'authTokenGet',
            'authTokenSet',
            'authSessionShare',
            'cancelSsoCallback',
            'onSsoCallback',
            'prepareSsoCallback',
        ]) {
            expect(bridge[name]).toBeUndefined();
        }
        for (const name of ['tabDragClaim', 'tabDragDetach', 'tabDragEnd', 'tabDragStart']) {
            expect(typeof bridge[name]).toBe('function');
        }
        expect(typeof bridge.tabStripReport).toBe('function');
        expect(typeof bridge.onTabDrag).toBe('function');
    });

    test('openedFromWindow reflects the renderer argv main set for opened windows', () => {
        expect(exposeDesktopBridge().get('hausDesktop').openedFromWindow).toBe(false);
        const originalArgv = process.argv;
        process.argv = [...originalArgv, ...openerArguments({ opener: {} })];
        try {
            expect(exposeDesktopBridge().get('hausDesktop').openedFromWindow).toBe(true);
        } finally {
            process.argv = originalArgv;
        }
    });

    test('the repo folder bridge asks main for a picked folder and for this Mac on a Server', () => {
        const invoked = [];
        const exposed = new Map();
        runPreload({
            contextBridge: { exposeInMainWorld: (name, value) => exposed.set(name, value) },
            ipcRenderer: {
                invoke: (...call) => invoked.push(call),
                off: () => undefined,
                on: () => undefined,
            },
        });
        const bridge = exposed.get('hausDesktop');

        bridge.pickRepoFolder('/ignored');
        bridge.localComputerId('srv_1');

        expect(invoked).toEqual([
            ['desktop:repo-folder:pick'],
            ['desktop:repo-folder:local-computer', 'srv_1'],
        ]);
    });
});
