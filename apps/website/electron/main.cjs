'use strict';

const {
    app,
    BrowserWindow,
    WebContentsView,
    clipboard,
    ipcMain,
    Menu,
    nativeTheme,
    safeStorage,
    screen,
    session,
    shell,
    webContents,
} = require('electron');
const path = require('node:path');
const { createDesktopUpdater } = require('./desktop-updater.cjs');
const { registerNativeAuth } = require('./native-auth.cjs');
const { registerEditContextMenuHandlers } = require('./edit-context-menu.cjs');
const { registerExternalLinkHandlers } = require('./external-link-handlers.cjs');
const { registerBrowserWorkspace } = require('./browser-workspace-ipc.cjs');
const { runBrowserWindowAction } = require('./browser-window-actions.cjs');
const { installAppMenu } = require('./app-menu.cjs');
const { assertTrustedRenderer } = require('./trusted-renderer.cjs');
const { buildWindowUrl, nextWindowBounds, openerArguments } = require('./window-routing.cjs');
const { registerWindowIpc } = require('./window-ipc.cjs');
const { registerTabDrag } = require('./tab-drag-ipc.cjs');
const { registerOnePassword } = require('./onepassword.cjs');
const { registerDesktopShellIpc } = require('./desktop-shell-ipc.cjs');
const { readWindowState, resolveInitialBounds, writeWindowState } = require('./window-state.cjs');
const { hideLastWindowOnClose, markQuitting, showWindow } = require('./window-lifecycle.cjs');
const { forwardWindowSignals } = require('./window-signals.cjs');
const { cleanupDevPorts } = require('./dev-ports.cjs');

for (const stream of [process.stdout, process.stderr]) {
    stream.on('error', (error) => {
        if (error.code !== 'EPIPE') {
            throw error;
        }
    });
}

const productionAppUrl = 'https://haus.chat';
const macosTrafficLightPosition = { x: 16, y: 12 };
const useMockUpdater = !app.isPackaged && process.env.HAUS_ELECTRON_UPDATER_MOCK === '1';
const appUrl = (app.isPackaged ? null : process.env.HAUS_ELECTRON_DEV_URL) ?? productionAppUrl;
const dockAppIcon = require('./dock-app-icon.cjs').createDockAppIcon({ app });

const windows = new Set();
let mainWindow = null;
let browserWorkspaces = null;
let appMenu = null;
let queryCacheHandoff = null;
const newWindowOffsetPx = 36;
const minWindowWidth = 1100;
const minWindowHeight = 760;

if (process.env.HAUS_ELECTRON_DEV_URL) {
    const stackId = (process.env.HAUS_DEV_STACK_ID || 'default').replace(/[^a-zA-Z0-9._-]/gu, '-');
    app.setPath('userData', path.join(app.getPath('appData'), 'Haus Dev', stackId));
}

app.setName('Haus');
app.setAppUserModelId('chat.haus.desktop');

const nativeAuth = registerNativeAuth({
    app,
    appUrl,
    BrowserWindow,
    ipcMain,
    safeStorage,
    shell,
    webContents,
});

const desktopUpdater = createDesktopUpdater({ app, useMockUpdater, windows });

function createWindow({ route, opener, bounds: placed, deferShow = false } = {}) {
    const bounds = placed ?? initialWindowBounds(opener?.getBounds());
    const window = new BrowserWindow({
        title: 'Haus',
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        minWidth: minWindowWidth,
        minHeight: minWindowHeight,
        resizable: true,
        show: false,
        backgroundColor: '#00000000',
        transparent: process.platform === 'darwin',
        titleBarStyle: process.platform === 'darwin' ? 'hidden' : 'default',
        trafficLightPosition: process.platform === 'darwin' ? macosTrafficLightPosition : undefined,
        vibrancy: process.platform === 'darwin' ? 'menu' : undefined,
        visualEffectState: process.platform === 'darwin' ? 'followWindow' : undefined,
        webPreferences: {
            additionalArguments: openerArguments({ opener }),
            contextIsolation: true,
            nodeIntegration: false,
            preload: path.join(__dirname, 'preload.cjs'),
            sandbox: false,
        },
    });

    windows.add(window);
    mainWindow ??= window;

    if (!deferShow && window.isFocusable?.() !== false) {
        window.once('ready-to-show', () => window.show());
    }

    forwardWindowSignals(window);

    window.webContents.on('did-finish-load', () => {
        const updateStatus = desktopUpdater.currentStatus();
        if (updateStatus) {
            window.webContents.send('desktop:update:status', updateStatus);
        }
    });

    const persistBounds = () => {
        writeWindowState(windowStatePath(), window.getNormalBounds());
    };
    window.on('resized', persistBounds);
    window.on('moved', persistBounds);
    window.on('close', persistBounds);
    hideLastWindowOnClose(window, () => windows.size);

    window.on('closed', () => {
        windows.delete(window);

        if (mainWindow === window) {
            mainWindow = windows.values().next().value ?? null;
        }
    });

    const browserWorkspace = browserWorkspaces.attach(window);
    registerExternalLinkHandlers(window, {
        appUrl,
        openBrowser: (url) => browserWorkspace.open(url),
        openExternal: (url) => shell.openExternal(url),
    });

    if (opener) {
        queryCacheHandoff.request(opener, window);
    }
    void window.loadURL(buildWindowUrl(appUrl, route));

    return window;
}

function windowStatePath() {
    return path.join(app.getPath('userData'), 'window-state.json');
}

function initialWindowBounds(openerBounds) {
    const defaults = nextWindowBounds(openerBounds, { offset: newWindowOffsetPx });
    if (openerBounds) {
        return defaults;
    }

    return resolveInitialBounds(
        readWindowState(windowStatePath()),
        screen.getAllDisplays().map((display) => display.workArea),
        { minWidth: minWindowWidth, minHeight: minWindowHeight, defaults }
    );
}

function installMenu() {
    appMenu = installAppMenu({
        actions: {
            history: (direction) => sendToFocusedWindow('desktop:window:history', direction),
            newTask: () => runFrontWindowAction('new-task'),
            newWindow: () => createWindow({ opener: BrowserWindow.getFocusedWindow() }),
            openDevtools: () =>
                (BrowserWindow.getFocusedWindow() ?? mainWindow)?.webContents.openDevTools({
                    mode: 'detach',
                }),
            openSettings: () => runFrontWindowAction('settings', '/settings'),
            openWebsite: () => shell.openExternal(productionAppUrl),
            run: runFocusedWindowAction,
            toggleDevMode: () => {
                for (const contents of webContents.getAllWebContents()) {
                    contents.send('desktop:dev-mode:toggle');
                }
            },
            toggleSidebar: () => sendToFocusedWindow('desktop:sidebar:toggle'),
        },
        app,
        BrowserWindow,
        Menu,
    });
}

function runFrontWindowAction(action, route) {
    const window = BrowserWindow.getFocusedWindow() ?? mainWindow;
    if (!window) {
        createWindow({ route });
        return;
    }
    showWindow(app, window);
    runBrowserWindowAction(window, browserWorkspaces?.forWindow(window), action);
}

function runFocusedWindowAction(action) {
    const window = BrowserWindow.getFocusedWindow();
    if (window) {
        runBrowserWindowAction(window, browserWorkspaces?.forWindow(window), action);
    }
}

function sendToFocusedWindow(channel, ...args) {
    BrowserWindow.getFocusedWindow()?.webContents.send(channel, ...args);
}

function registerIpcHandlers() {
    browserWorkspaces = registerBrowserWorkspace({
        appUrl,
        BrowserWindow,
        WebContentsView,
        ipcMain,
        page: {
            clipboard,
            inspect: !app.isPackaged,
            Menu,
            openExternal: (url) => shell.openExternal(url),
        },
        session,
    });
    registerEditContextMenuHandlers({ appUrl, ipcMain });
    registerOnePassword({ appUrl, BrowserWindow, ipcMain });
    registerDesktopShellIpc({ app, appUrl, dockAppIcon, ipcMain, nativeTheme });

    ({ queryCache: queryCacheHandoff } = registerWindowIpc({
        app,
        appUrl,
        BrowserWindow,
        createWindow,
        ipcMain,
    }));
    nativeAuth?.setQueryCacheHandoff(queryCacheHandoff);
    registerTabDrag({
        app,
        appUrl,
        BrowserWindow,
        browserWorkspaces,
        ipcMain,
        openWindow: createWindow,
        screen,
    });

    ipcMain.handle('desktop:menu:state', (event, state) => {
        assertTrustedRenderer(event, appUrl);
        const window = BrowserWindow.fromWebContents(event.sender);
        if (window) {
            appMenu?.report(window, state);
        }
    });

    desktopUpdater.registerIpc(ipcMain, appUrl);
}

app.whenReady().then(() => {
    dockAppIcon.install();
    registerIpcHandlers();
    installMenu();
    createWindow();
    desktopUpdater.start();
});

app.on('window-all-closed', () => {
    if (process.platform === 'darwin') {
        return;
    }

    cleanupDevPorts(app);
    app.quit();
});

app.on('activate', () => {
    if (windows.size === 0) {
        createWindow();
    } else if (mainWindow && !mainWindow.isVisible()) {
        showWindow(app, mainWindow);
    }
});

app.on('before-quit', () => {
    markQuitting();
    desktopUpdater.stop();
    const window = BrowserWindow.getFocusedWindow() ?? mainWindow;
    if (window && !window.isDestroyed()) {
        writeWindowState(windowStatePath(), window.getNormalBounds());
    }

    cleanupDevPorts(app);
});
