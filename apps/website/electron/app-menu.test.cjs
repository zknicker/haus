'use strict';

const { EventEmitter } = require('node:events');
const { expect, test } = require('bun:test');
const { installAppMenu } = require('./app-menu.cjs');

function harness(platform = 'darwin') {
    const app = Object.assign(new EventEmitter(), { name: 'Haus' });
    const installed = [];
    let focused = null;
    const runs = [];
    const menu = installAppMenu({
        actions: { ...actionsWith(runs) },
        app,
        BrowserWindow: { getFocusedWindow: () => focused },
        Menu: {
            buildFromTemplate: (template) => template,
            setApplicationMenu: (template) => installed.push(template),
        },
        platform,
    });
    const focus = (window) => {
        focused = window;
        app.emit('browser-window-focus', {}, window);
    };
    const submenu = (label) => installed.at(-1).find((item) => item.label === label)?.submenu;
    const item = (menuLabel, label) =>
        submenu(menuLabel).find((candidate) => candidate.label === label);
    return { focus, installed, item, menu, runs, submenu };
}

function actionsWith(runs) {
    return {
        history: () => undefined,
        newTask: () => runs.push('new-task'),
        newWindow: () => runs.push('new-window'),
        openDevtools: () => undefined,
        openSettings: () => undefined,
        openWebsite: () => undefined,
        run: (action) => runs.push(action),
        toggleDevMode: () => undefined,
        toggleSidebar: () => runs.push('toggle-sidebar'),
    };
}

test('the menu bar runs File, Edit, View, Go, Window, Developer, Help', () => {
    const h = harness();
    const labels = h.installed.at(-1).map((item) => item.label ?? item.role);
    expect(labels).toEqual([
        'Haus',
        'File',
        'Edit',
        'View',
        'Go',
        'windowMenu',
        'Developer',
        'help',
    ]);
});

test('File starts a task, opens a window, and closes the pane or the window', () => {
    const h = harness();
    const items = h.submenu('File').filter((item) => item.label);
    expect(items.map((item) => [item.label, item.accelerator])).toEqual([
        ['New Task', 'CmdOrCtrl+N'],
        ['New Window', 'CmdOrCtrl+Shift+N'],
        ['Close', 'CmdOrCtrl+W'],
        ['Close Window', 'CmdOrCtrl+Shift+W'],
    ]);
    for (const item of items) {
        item.click();
    }
    expect(h.runs).toEqual(['new-task', 'new-window', 'close', 'close-window']);
});

test('View carries Reload Page and a sidebar toggle labelled by the focused window’s sidebar', () => {
    const h = harness();
    const window = {};
    const other = {};
    h.focus(window);
    expect(h.item('View', 'Reload Page').accelerator).toBe('CmdOrCtrl+R');
    expect(h.item('View', 'Hide Sidebar').enabled).toBe(false);
    h.menu.report(window, { sidebarOpen: false });
    const show = h.item('View', 'Show Sidebar');
    expect(show).toMatchObject({ accelerator: 'Ctrl+Cmd+S', enabled: true });
    h.menu.report(other, { sidebarOpen: true });
    expect(h.item('View', 'Show Sidebar')).toBeDefined();
    h.focus(other);
    expect(h.item('View', 'Hide Sidebar').enabled).toBe(true);
    show.click();
    h.item('View', 'Reload Page').click();
    expect(h.runs).toEqual(['toggle-sidebar', 'reload']);
});

test('an unchanged state does not rebuild the menu; a malformed report throws', () => {
    const h = harness();
    const window = {};
    h.focus(window);
    h.menu.report(window, { sidebarOpen: true });
    const count = h.installed.length;
    h.menu.report(window, { sidebarOpen: true });
    expect(h.installed).toHaveLength(count);
    expect(() => h.menu.report(window, { sidebarOpen: 'yes' })).toThrow();
    expect(() => h.menu.report(window, null)).toThrow();
});

test('off macOS there is no app-name menu and the sidebar key avoids Command', () => {
    const h = harness('linux');
    expect(h.installed.at(-1)[0].label).toBe('File');
    expect(h.item('View', 'Hide Sidebar').accelerator).toBe('Ctrl+Shift+S');
});
