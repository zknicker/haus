import { describe, expect, test } from 'bun:test';
import { createRequire } from 'node:module';
import { type HausDesktopBridge, resolveDesktopBridge } from './desktop-bridge.ts';

const { exposeDesktopBridge } = createRequire(import.meta.url)('../../electron/desktop-bridge.cjs');

const current = { loadsApp: true } as unknown as HausDesktopBridge;

const declaredBridge = {
    authCancelSignIn: true,
    authInitialize: true,
    authRefresh: true,
    authSessionPeek: true,
    authSignIn: true,
    authSignOut: true,
    browserCapture: true,
    browserCommand: true,
    browserLayout: true,
    browserSnapshot: true,
    checkForUpdate: true,
    closeWindow: true,
    downloadUpdate: true,
    focusWindow: true,
    getInfo: true,
    loadsApp: true,
    localComputerId: true,
    onAuthSession: true,
    onBrowserClosed: true,
    onBrowserFocus: true,
    onBrowserOpenRequest: true,
    onBrowserShortcut: true,
    onBrowserState: true,
    onCloseWindowRequest: true,
    onDevModeToggle: true,
    onHistoryNavigate: true,
    onNewTabRequest: true,
    onOpenSearch: true,
    onOpenSettings: true,
    onQueryCacheRequest: true,
    onSidebarToggle: true,
    onTabDrag: true,
    onUpdateStatus: true,
    onWindowFocusChanged: true,
    onePasswordCreateServiceAccount: true,
    onePasswordItems: true,
    onePasswordVaults: true,
    openExternal: true,
    openWindow: true,
    openedFromWindow: true,
    permissionGuide: true,
    pickRepoFolder: true,
    queryCacheClaim: true,
    reportMenuState: true,
    restartForUpdate: true,
    runEditCommand: true,
    setAppIcon: true,
    setDockBadge: true,
    setTheme: true,
    skoolLogin: true,
    tabDragClaim: true,
    tabDragDetach: true,
    tabDragEnd: true,
    tabDragStart: true,
    tabMoveToNewWindow: true,
    tabStripReport: true,
} satisfies Record<keyof HausDesktopBridge, true>;

test('Electron exposes exactly the bridge the App declares', () => {
    let exposed = {};
    exposeDesktopBridge({
        argv: [],
        contextBridge: {
            exposeInMainWorld: (_name: string, bridge: object) => {
                exposed = bridge;
            },
        },
        ipcRenderer: {},
    });

    expect(Object.keys(exposed).sort()).toEqual(Object.keys(declaredBridge).sort());
});

describe('desktop bridge discovery', () => {
    test('finds the bridge the Haus shell injects', () => {
        expect(resolveDesktopBridge({ hausDesktop: current })).toBe(current);
    });

    test('reports a plain browser as not the desktop app', () => {
        expect(resolveDesktopBridge({})).toBeNull();
        expect(resolveDesktopBridge(undefined)).toBeNull();
        expect(resolveDesktopBridge(null)).toBeNull();
    });
});
