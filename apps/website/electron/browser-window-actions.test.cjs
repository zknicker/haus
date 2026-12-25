'use strict';
const { expect, test } = require('bun:test');
const { windowMenu } = require('./browser-menu-items.cjs');
const { runBrowserWindowAction } = require('./browser-window-actions.cjs');
const { FakeContents } = require('./browser-test-fakes.cjs');

const fakeWindow = () => {
    const app = new FakeContents();
    return { webContents: app, close: () => app.calls.push('window-close') };
};

test('⌘W from a focused page asks the renderer without refocusing the App first', () => {
    const win = fakeWindow();
    runBrowserWindowAction(win, { hasFocusedPage: () => true }, 'close');
    expect(win.webContents.calls).toEqual([]);
    expect(win.webContents.sent).toEqual([['desktop:window:close-request', undefined]]);
});

test('⌘⇧W closes the window directly', () => {
    const win = fakeWindow();
    runBrowserWindowAction(win, null, 'close-window');
    expect(win.webContents.calls).toEqual(['window-close']);
    expect(win.webContents.sent).toBeUndefined();
});

test('the Window menu never carries a Close that would bypass closing a pane', () => {
    expect(windowMenu('darwin')).toEqual({ role: 'windowMenu' });
    for (const platform of ['win32', 'linux']) {
        const menu = windowMenu(platform);
        expect(menu.role).toBeUndefined();
        expect(menu.submenu.some((item) => item.role === 'close')).toBe(false);
    }
});

test('Reload Page reloads the focused web page, else asks the renderer to refetch its App page', () => {
    const withPage = fakeWindow();
    const reloaded = [];
    runBrowserWindowAction(
        withPage,
        { pageAction: (action) => reloaded.push(action) > 0 },
        'reload'
    );
    expect(reloaded).toEqual(['reload']);
    expect(withPage.webContents.sent).toBeUndefined();

    const appPage = fakeWindow();
    runBrowserWindowAction(appPage, { pageAction: () => false }, 'reload');
    expect(appPage.webContents.sent).toEqual([['desktop:browser:shortcut', 'reload']]);
    expect(appPage.webContents.loads).toEqual([]);
});

test('a shortcut pressed inside a web page names that page', () => {
    const win = fakeWindow();
    runBrowserWindowAction(win, { hasFocusedPage: () => true, viewId: 'app-1' }, 'find');
    expect(win.webContents.sent).toEqual([['desktop:browser:shortcut', 'find', 'app-1']]);
});
