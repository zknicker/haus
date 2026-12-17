'use strict';

const { app } = require('electron');

process.on('uncaughtException', (error) => {
    console.error(error);
    app.exit(1);
});

const run = process.env.HAUS_E2E_RUN_ID;
if (
    process.platform !== 'darwin' ||
    app.isPackaged ||
    process.env.NODE_ENV !== 'test' ||
    !run ||
    process.env.HAUS_DEV_STACK_ID !== 'nova-' + run
) {
    throw new Error('Expected an isolated Nova comparison on macOS');
}

app.setActivationPolicy('accessory');
app.once('did-become-active', () => app.exit(1));
app.on('browser-window-created', (_, win) => {
    win.setFocusable(false);
    win.webContents.setBackgroundThrottling(false);
    if (win.isFocusable()) {
        throw new Error('Electron comparison cannot run with a focusable window');
    }
    const interrupted = () => {
        win.hide();
        app.exit(1);
    };
    win.once('show', interrupted);
    win.once('focus', interrupted);
});

require('../../electron/main.cjs');
