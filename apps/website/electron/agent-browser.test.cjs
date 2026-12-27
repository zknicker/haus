'use strict';

const { expect, test } = require('bun:test');
const { EventEmitter } = require('node:events');
const { FakeView, FakeContents, fixture } = require('./browser-test-fakes.cjs');
const { agentBrowser, connectAgentBrowser, clearAgentSession } = require('./agent-browser.cjs');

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
    expect(session.cleared).toBeUndefined();
    expect(window.children.size).toBe(0);
    expect(await request('https://example.com')).toEqual({ cancel: true });
});

test('clearing an Agent profile stops the view and removes its saved sign-ins', async () => {
    const { window, page } = fixture();
    const session = sessionFixture();
    const tab = agentBrowser({
        window,
        page,
        session,
        WebContentsView: FakeView,
        domains: [],
        show: () => undefined,
    });
    await tab.run(['open', 'https://example.com']);
    await clearAgentSession(session);
    expect(session.cleared).toBe(true);
    expect(window.children.size).toBe(0);
    await expect(tab.run(['get', 'title'])).rejects.toThrow();
});

test('clearing data from Settings leaves the connection ready for a fresh tab', async () => {
    const { window, page } = fixture();
    const session = sessionFixture();
    const browser = connectAgentBrowser({
        window,
        page,
        getSession: () => session,
        WebContentsView: FakeView,
        domains: ['etsy.com'],
        show: () => undefined,
    });
    await browser.run(['open', 'https://example.org']);
    await clearAgentSession(session);
    expect(window.children.size).toBe(0);
    await expect(browser.run(['open', 'https://etsy.com'])).rejects.toThrow('assigned device');
    await browser.run(['open', 'https://example.org']);
    expect(window.children.size).toBe(1);
    browser.stop();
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

test('a chat that never uses the Haus browser leaves the saved profile unopened', () => {
    let starts = 0;
    const connection = connectAgentBrowser({
        getSession: () => {
            starts++;
            return sessionFixture();
        },
    });
    connection.stop();
    expect(starts).toBe(0);
});
