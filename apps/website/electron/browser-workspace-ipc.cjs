'use strict';

const { appWindowOf } = require('./trusted-renderer.cjs');
const { createBrowserWorkspace } = require('./browser-workspace.cjs');

function registerBrowserWorkspace({
    appUrl,
    BrowserWindow,
    WebContentsView,
    ipcMain,
    page,
    session,
}) {
    const workspaces = new WeakMap();
    const browserSession = session.fromPartition('persist:haus-browser');
    browserSession.setPermissionRequestHandler((_contents, _permission, callback) =>
        callback(false)
    );
    browserSession.setPermissionCheckHandler(() => false);
    browserSession.on('will-download', (event) => event.preventDefault());
    const attach = (window) => {
        const workspace = createBrowserWorkspace(window, {
            WebContentsView,
            browserSession,
            page,
            agentSession: (profile) => {
                if (typeof profile !== 'string' || !/^[a-f0-9]{64}$/u.test(profile)) {
                    throw new Error('Missing browser profile.');
                }
                return session.fromPartition('persist:haus-agent-' + profile);
            },
            skoolSession: (id) => {
                const isolated = session.fromPartition(`haus-skool-login-${id}`);
                isolated.setPermissionRequestHandler((_contents, _permission, callback) =>
                    callback(false)
                );
                isolated.setPermissionCheckHandler(() => false);
                isolated.on('will-download', (event) => event.preventDefault());
                return isolated;
            },
        });
        workspaces.set(window, workspace);
        return workspace;
    };
    const forSender = (event) => {
        const window = appWindowOf(event, {
            appUrl,
            BrowserWindow,
            message: 'Only the Haus App can control web pages.',
        });
        const workspace = workspaces.get(window);
        if (!workspace) {
            throw new Error('Browser workspace is unavailable.');
        }
        return workspace;
    };
    ipcMain.handle('desktop:browser:agent', (event, input) => forSender(event).agent(input));
    ipcMain.handle('desktop:browser:command', (event, command) =>
        forSender(event).command(command)
    );
    ipcMain.handle('desktop:browser:snapshot', (event) => forSender(event).snapshot());
    ipcMain.handle('desktop:browser:capture', (event, id) => forSender(event).capture(id));
    ipcMain.handle('desktop:skool:login', (event, id) => forSender(event).skoolLogin(id));
    ipcMain.handle('desktop:browser:layout', (event, placements) =>
        forSender(event).setLayout(placements)
    );
    return { attach, forWindow: (window) => workspaces.get(window) ?? null };
}

module.exports = { registerBrowserWorkspace };
