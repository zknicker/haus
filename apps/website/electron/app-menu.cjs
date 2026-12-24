'use strict';

const { closeMenuItems, windowMenu, zoomMenuItems } = require('./browser-menu-items.cjs');

function installAppMenu({ app, BrowserWindow, Menu, actions, platform = process.platform }) {
    const states = new WeakMap();
    let installed = null;
    const install = () => {
        const window = BrowserWindow.getFocusedWindow();
        const state = (window && states.get(window)) ?? {};
        const key = JSON.stringify(state);
        if (installed === key) {
            return;
        }
        installed = key;
        const template = appMenuTemplate({ actions, appName: app.name, platform, state });
        Menu.setApplicationMenu(Menu.buildFromTemplate(template));
    };
    app.on('browser-window-focus', install);
    install();
    return {
        report(window, value) {
            if (!isMenuState(value)) {
                throw new Error('Invalid menu state.');
            }
            states.set(window, { sidebarOpen: value.sidebarOpen });
            install();
        },
    };
}

function appMenuTemplate({ actions, appName, platform, state }) {
    const mac = platform === 'darwin';
    return [
        ...(mac ? [appNameMenu(appName, actions)] : []),
        {
            label: 'File',
            submenu: [
                {
                    accelerator: 'CmdOrCtrl+N',
                    click: actions.newTask,
                    id: 'new-task',
                    label: 'New Task',
                },
                {
                    accelerator: 'CmdOrCtrl+Shift+N',
                    click: actions.newWindow,
                    id: 'new-window',
                    label: 'New Window',
                },
                { type: 'separator' },
                ...closeMenuItems(actions.run),
            ],
        },
        {
            label: 'Edit',
            submenu: [
                { role: 'undo' },
                { role: 'redo' },
                { type: 'separator' },
                { role: 'cut' },
                { role: 'copy' },
                { role: 'paste' },
                { role: 'selectAll' },
                { type: 'separator' },
                {
                    accelerator: 'CmdOrCtrl+F',
                    click: () => actions.run('find'),
                    id: 'find',
                    label: 'Find…',
                },
            ],
        },
        { label: 'View', submenu: viewMenuItems(actions, state, platform) },
        {
            label: 'Go',
            submenu: [
                {
                    accelerator: 'CmdOrCtrl+[',
                    click: () => actions.history('back'),
                    id: 'back',
                    label: 'Back',
                },
                {
                    accelerator: 'CmdOrCtrl+]',
                    click: () => actions.history('forward'),
                    id: 'forward',
                    label: 'Forward',
                },
            ],
        },
        windowMenu(platform),
        {
            label: 'Developer',
            submenu: [
                {
                    accelerator: 'CmdOrCtrl+Alt+I',
                    click: actions.openDevtools,
                    id: 'open-devtools',
                    label: 'Open Web Inspector',
                },
                {
                    accelerator: 'CmdOrCtrl+Alt+D',
                    click: actions.toggleDevMode,
                    id: 'toggle-dev-mode',
                    label: 'Toggle Dev Mode',
                },
            ],
        },
        { role: 'help', submenu: [{ click: actions.openWebsite, label: 'Haus Website' }] },
    ];
}

function viewMenuItems(actions, state, platform) {
    return [
        {
            accelerator: 'CmdOrCtrl+R',
            click: () => actions.run('reload'),
            id: 'reload',
            label: 'Reload Page',
        },
        {
            accelerator: platform === 'darwin' ? 'Ctrl+Cmd+S' : 'Ctrl+Shift+S',
            click: actions.toggleSidebar,
            id: 'toggle-sidebar',
            enabled: state.sidebarOpen !== undefined,
            label: state.sidebarOpen === false ? 'Show Sidebar' : 'Hide Sidebar',
        },
        { type: 'separator' },
        ...zoomMenuItems(actions.run),
        { type: 'separator' },
        { role: 'togglefullscreen' },
    ];
}

function appNameMenu(appName, actions) {
    return {
        label: appName,
        submenu: [
            { role: 'about' },
            { type: 'separator' },
            {
                accelerator: 'CmdOrCtrl+,',
                click: actions.openSettings,
                id: 'settings',
                label: 'Settings…',
            },
            { type: 'separator' },
            { role: 'services' },
            { type: 'separator' },
            { role: 'hide' },
            { role: 'hideOthers' },
            { role: 'unhide' },
            { type: 'separator' },
            { role: 'quit' },
        ],
    };
}

function isMenuState(value) {
    return typeof value?.sidebarOpen === 'boolean';
}

module.exports = { appMenuTemplate, installAppMenu };
