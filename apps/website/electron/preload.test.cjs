'use strict';

const { readFileSync } = require('node:fs');
const path = require('node:path');
const { describe, expect, test } = require('bun:test');
const { openerArguments } = require('./window-routing.cjs');

const preloadPath = path.join(__dirname, 'preload.cjs');

function runPreload(invoke = () => undefined) {
    const exposed = new Map();
    const electron = {
        contextBridge: { exposeInMainWorld: (name, value) => exposed.set(name, value) },
        ipcRenderer: { invoke, off: () => undefined, on: () => undefined },
    };
    const preloadModule = { exports: {} };
    const compiled = new Function(
        'require',
        'module',
        'exports',
        '__filename',
        '__dirname',
        readFileSync(preloadPath, 'utf8')
    );
    compiled(
        (specifier) => (specifier === 'electron' ? electron : require(specifier)),
        preloadModule,
        preloadModule.exports,
        preloadPath,
        __dirname
    );
    return exposed;
}

describe('desktop preload bridge', () => {
    test('exposes only the supported Haus bridge global', () => {
        expect([...runPreload().keys()]).toEqual(['hausDesktop']);
    });

    test('openedFromWindow reflects the renderer argv main set for opened windows', () => {
        expect(runPreload().get('hausDesktop').openedFromWindow).toBe(false);
        const originalArgv = process.argv;
        process.argv = [...originalArgv, ...openerArguments({ opener: {} })];
        try {
            expect(runPreload().get('hausDesktop').openedFromWindow).toBe(true);
        } finally {
            process.argv = originalArgv;
        }
    });

    test('the repo folder bridge asks main for a picked folder and for this Mac on a Server', () => {
        const invoked = [];
        const bridge = runPreload((...call) => invoked.push(call)).get('hausDesktop');

        bridge.pickRepoFolder('/ignored');
        bridge.localComputerId('srv_1');

        expect(invoked).toEqual([
            ['desktop:repo-folder:pick'],
            ['desktop:repo-folder:local-computer', 'srv_1'],
        ]);
    });
});
