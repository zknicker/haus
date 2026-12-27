'use strict';

const { expect, test } = require('bun:test');
const { EventEmitter } = require('node:events');
const { FakeView, FakeContents, fixture } = require('./browser-test-fakes.cjs');
const { agentBrowser } = require('./agent-browser.cjs');

function sessionFixture() {
    const session = new EventEmitter();
    session.closeAllConnections = async () => undefined;
    session.clearStorageData = async () => {
        session.cleared = true;
    };
    session.clearCache = async () => undefined;
    session.setPermissionRequestHandler = () => undefined;
    session.setPermissionCheckHandler = () => undefined;
    session.webRequest = {
        onBeforeRequest: (handler) => {
            session.before = handler;
        },
    };
    return session;
}

test('network requests in a shared session respect site boundaries until the tab closes', async () => {
    const { window, page } = fixture();
    const session = sessionFixture();
    const tab = agentBrowser({
        window,
        page,
        session,
        WebContentsView: FakeView,
        domains: ['etsy.com'],
        show: () => undefined,
    });
    const request = (url) => new Promise((resolve) => session.before({ url }, resolve));
    for (const url of [
        'https://etsy.com',
        'https://Shop.ETSY.com./items',
        'wss://images.etsy.com',
    ]) {
        expect(await request(url)).toEqual({ cancel: true });
    }
    expect(await request('https://notetsy.com')).toEqual({ cancel: false });
    expect(await request('https://etsy.com.example.org')).toEqual({ cancel: false });
    await expect(tab.run(['open', 'https://www.etsy.com'])).rejects.toThrow('assigned device');
    await expect(tab.run(['open', 'file:///tmp'])).rejects.toThrow();
    expect(window.children.size).toBe(0);
    await tab.run(['open', 'https://example.com']);
    await expect(tab.run(['eval', '1+1'])).rejects.toThrow();
    tab.stop();
    expect(session.cleared).toBe(true);
    expect(window.children.size).toBe(0);
    expect(await request('https://example.com')).toEqual({ cancel: true });
});

test('a sign-in pop-up replaces the visible page and closing it restores the opener', async () => {
    const { window, page, pageAt } = fixture();
    const tab = agentBrowser({
        window,
        page,
        session: sessionFixture(),
        WebContentsView: FakeView,
        domains: ['etsy.com'],
        show: (entry) => entry?.view.setVisible(true),
    });
    await tab.run(['open', 'https://example.com']);
    const parent = pageAt(0);
    expect(parent.popup({ url: 'https://www.etsy.com' })).toEqual({ action: 'deny' });
    const child = new FakeContents();
    child.url = 'https://auth.example.com/sign-in?code=private';
    parent.popup({ url: 'about:blank' }).createWindow({ webContents: child });
    expect(await tab.run(['get', 'url'])).toBe('https://auth.example.com/sign-in');
    expect([...window.children].map((view) => view.visible)).toEqual([false, true]);
    tab.dismissPopup();
    expect(child.closed).toBe(true);
    child.emit('destroyed');
    expect(await tab.run(['get', 'url'])).toBe('https://example.com/');
    expect([...window.children].map((view) => view.visible)).toEqual([true]);
    tab.stop();
    expect(parent.closed).toBe(true);
});
