'use strict';
const { expect, test } = require('bun:test');
const { FakeContents, fixture } = require('./browser-test-fakes.cjs');

const noop = () => undefined;
const bounds = { x: 0, y: 40, width: 400, height: 600 };

function openRequests(window) {
    return (window.webContents.sent ?? [])
        .filter(([channel]) => channel === 'desktop:browser:open-request')
        .map(([, request]) => request);
}

function closedEvents(window) {
    return (window.webContents.sent ?? [])
        .filter(([channel]) => channel === 'desktop:browser:closed')
        .map(([, viewId]) => viewId);
}

function openPopup(contents, details) {
    const response = contents.popup(details);
    expect(response).toMatchObject({ action: 'allow', outlivesOpener: true });
    const popup = new FakeContents();
    expect(response.createWindow({ webContents: popup })).toBe(popup);
    return popup;
}

test('⌘- and middle-click ask for a background page; ⌘⇧-, ⇧-click, and target=_blank do not', () => {
    const { workspace, pageAt, window } = fixture();
    workspace.command({ kind: 'open', url: 'https://example.com', viewId: 'opener' });
    const contents = pageAt(0);
    openPopup(contents, { url: 'https://example.com/a', disposition: 'background-tab' });
    openPopup(contents, { url: 'https://example.com/b', disposition: 'foreground-tab' });
    openPopup(contents, { url: 'https://example.com/c', disposition: 'new-window' });
    const requests = openRequests(window);
    expect(requests).toMatchObject([
        { url: 'https://example.com/a', openerId: 'opener', background: true },
        { url: 'https://example.com/b', openerId: 'opener', background: false },
        { url: 'https://example.com/c', openerId: 'opener', background: false },
    ]);
    const ids = workspace.snapshot().tabs.map((tab) => tab.id);
    expect(ids.slice(1)).toEqual(requests.map((request) => request.viewId));
    expect(pageAt(1).loads).toEqual([]);
});

test('a popup the workspace cannot host opens its URL as a fresh page instead', () => {
    const { workspace, pageAt, window } = fixture();
    for (let index = 0; index < 20; index += 1) {
        workspace.command({ kind: 'open', url: 'https://example.com', viewId: `v${index}` });
    }
    expect(pageAt(0).popup({ url: 'https://example.com/a', disposition: 'new-window' })).toEqual({
        action: 'deny',
    });
    expect(openRequests(window)).toEqual([
        { url: 'https://example.com/a', openerId: 'v0', background: false, viewId: null },
    ]);
});

test('a page that closes itself leaves the workspace and asks the App to close its pane', () => {
    const { workspace, pageAt, window } = fixture();
    workspace.command({ kind: 'open', url: 'https://printful.com', viewId: 'opener' });
    const popup = openPopup(pageAt(0), {
        url: 'https://accounts.google.com/gsi/select',
        disposition: 'new-window',
    });
    const [{ viewId }] = openRequests(window);
    workspace.setLayout([{ viewId, bounds, focused: true }]);
    workspace.command({ kind: 'close', id: 'opener' });
    popup.emit('destroyed');
    expect(workspace.snapshot().tabs).toEqual([]);
    expect(closedEvents(window)).toEqual([viewId]);
    expect(workspace.hasFocusedPage()).toBe(false);
    expect(() => workspace.command({ kind: 'close', id: viewId })).not.toThrow();
    expect(() => window.emit('closed')).not.toThrow();
});

test('mail links leave for the OS while other schemes stay blocked', () => {
    const { workspace, pageAt, page, window } = fixture();
    workspace.command({ kind: 'open', url: 'https://example.com', viewId: 'one' });
    const contents = pageAt(0);
    expect(contents.popup({ url: 'mailto:hi@example.com', disposition: 'foreground-tab' })).toEqual(
        { action: 'deny' }
    );
    contents.popup({ url: 'file:///etc/passwd', disposition: 'foreground-tab' });
    let blocked = false;
    contents.emit('will-navigate', { preventDefault: () => (blocked = true) }, 'mailto:a@b.c');
    expect(blocked).toBe(true);
    expect(page.opened).toEqual([
        ['external', 'mailto:hi@example.com'],
        ['external', 'mailto:a@b.c'],
    ]);
    expect(openRequests(window)).toEqual([]);
});

test('menu page actions act on the focused placed view only', () => {
    const { workspace, pageAt } = fixture();
    workspace.command({ kind: 'open', url: 'https://example.com', viewId: 'left' });
    workspace.command({ kind: 'open', url: 'https://example.org', viewId: 'right' });
    const [left, right] = [pageAt(0), pageAt(1)];
    workspace.setLayout([
        { viewId: 'left', bounds, focused: false },
        { viewId: 'right', bounds: { ...bounds, x: 400 }, focused: true },
    ]);
    expect(workspace.hasFocusedPage()).toBe(true);
    expect(workspace.pageAction('reload')).toBe(true);
    expect(workspace.pageAction('zoom-in')).toBe(true);
    workspace.command({ kind: 'navigate', action: 'hard-reload' });
    workspace.command({ kind: 'navigate', action: 'reload', id: 'left' });
    expect(right.calls).toEqual(['reload', 'reloadIgnoringCache']);
    expect(left.calls).toEqual(['reload']);
    expect(workspace.snapshot().tabs[1].zoomFactor).toBe(1.1);
    workspace.setLayout([{ viewId: 'left', bounds, focused: false }]);
    expect(workspace.hasFocusedPage()).toBe(false);
    expect(workspace.pageAction('reload')).toBe(false);
    expect(() => workspace.command({ kind: 'navigate', action: 'reload' })).toThrow();
});

test('find reports match counts per view until the session stops', () => {
    const { workspace, pageAt } = fixture();
    workspace.command({ kind: 'open', url: 'https://example.com', viewId: 'one' });
    const contents = pageAt(0);
    const id = 'one';
    workspace.command({ kind: 'find', id, text: 'haus', forward: true, newSession: true });
    expect(workspace.snapshot().tabs[0].find).toEqual({ activeMatch: 0, matches: 0 });
    contents.emit('found-in-page', {}, { activeMatchOrdinal: 1, matches: 4 });
    expect(workspace.snapshot().tabs[0].find).toEqual({ activeMatch: 1, matches: 4 });
    workspace.command({ kind: 'stop-find', id });
    contents.emit('found-in-page', {}, { activeMatchOrdinal: 2, matches: 4 });
    expect(workspace.snapshot().tabs[0].find).toBeNull();
    expect(() => workspace.command({ kind: 'find', id: 'gone', text: 'x' })).toThrow();
    workspace.command({ kind: 'stop-find', id: 'gone' });
});

test('Open Link on the Right from the page menu asks for a background page', () => {
    const { workspace, pageAt, page, window } = fixture();
    workspace.command({ kind: 'open', url: 'https://example.com', viewId: 'one' });
    pageAt(0).emit('context-menu', {}, { linkURL: 'https://example.org' });
    expect(page.menus[0].map((item) => item.label)).toEqual([
        'Open Link on the Right',
        'Open Link in Default Browser',
        'Copy Link Address',
    ]);
    page.menus[0][0].click();
    expect(openRequests(window)).toEqual([
        { url: 'https://example.org/', openerId: 'one', background: true, viewId: null },
    ]);
});

test('keys pressed in a page act on that page and forward App actions to the App', () => {
    const { workspace, pageAt, window } = fixture();
    workspace.command({ kind: 'open', url: 'https://example.com', viewId: 'left' });
    workspace.command({ kind: 'open', url: 'https://example.org', viewId: 'right' });
    workspace.setLayout([
        { viewId: 'left', bounds, focused: false },
        { viewId: 'right', bounds: { ...bounds, x: 400 }, focused: true },
    ]);
    const [left, right] = [pageAt(0), pageAt(1)];
    const command = process.platform === 'darwin' ? { meta: true } : { control: true };
    const press = (input) =>
        left.emit('before-input-event', { preventDefault: noop }, { ...command, ...input });
    press({ type: 'keyDown', key: 'r' });
    press({ type: 'keyDown', key: '=' });
    press({ type: 'keyDown', key: 'f' });
    press({ type: 'keyDown', key: 'l' });
    press({ type: 'keyDown', key: 'B', shift: true });
    expect(left.calls).toContain('reload');
    expect(left.zoomFactor).toBe(1.1);
    expect(right.calls).toEqual([]);
    expect(window.webContents.zoomLevel).toBe(0);
    const shortcuts = window.webContents.sent
        .filter(([channel]) => channel === 'desktop:browser:shortcut')
        .map(([, action]) => action);
    expect(shortcuts).toEqual(['find', 'address']);
});

test('a page that opens by itself never takes the cursor, on load or on reload', () => {
    const { window, workspace } = fixture();
    const url = 'http://localhost:5173/';
    workspace.command({ kind: 'open', takesFocus: false, url, viewId: 'app' });
    const [view] = window.children;
    expect(view.options.webPreferences.focusOnNavigation).toBe(false);
});
