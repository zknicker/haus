'use strict';

const pageActions = new Set(['hard-reload', 'reload', 'stop', 'zoom-in', 'zoom-out', 'zoom-reset']);
const appZoomStep = 0.5;

function runBrowserWindowAction(window, workspace, action) {
    const app = window.webContents;
    if (app.isDestroyed()) {
        return;
    }
    if (pageActions.has(action)) {
        if (workspace?.pageAction(action)) {
            return;
        }
        if (action.startsWith('zoom-')) {
            zoomApp(app, action);
        } else if (action === 'reload') {
            app.send('desktop:browser:shortcut', action);
        }
        return;
    }
    switch (action) {
        case 'close-tab':
            if (app.isCrashed()) {
                window.close();
                return;
            }
            app.send('desktop:window:close-request');
            return;
        case 'close-window':
            window.close();
            return;
        case 'new-tab':
            app.focus();
            app.send('desktop:window:new-tab');
            return;
        case 'settings':
            app.focus();
            app.send('desktop:settings:open');
            return;
        case 'find':
            if (!workspace?.hasActiveTab()) {
                app.send('desktop:search:open');
                return;
            }
            break;
        default:
            break;
    }
    app.focus();
    app.send('desktop:browser:shortcut', action);
}

function zoomApp(app, action) {
    const level = app.getZoomLevel();
    app.setZoomLevel(
        action === 'zoom-reset' ? 0 : level + (action === 'zoom-in' ? appZoomStep : -appZoomStep)
    );
}

module.exports = { runBrowserWindowAction };
