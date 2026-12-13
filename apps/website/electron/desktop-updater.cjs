'use strict';

const { autoUpdater } = require('electron-updater');
const { assertTrustedRenderer } = require('./trusted-renderer.cjs');
const { markQuitting } = require('./window-lifecycle.cjs');

const updateCheckIntervalMs = 10 * 60 * 1000;

function createDesktopUpdater({ app, useMockUpdater, windows }) {
    let updateCheckInterval = null;
    let availableDesktopUpdateVersion = null;
    let currentDesktopUpdateStatus = null;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;

    if (process.env.HAUS_ELECTRON_UPDATE_FEED_URL) {
        autoUpdater.setFeedURL({
            provider: 'generic',
            url: process.env.HAUS_ELECTRON_UPDATE_FEED_URL,
        });
    }

    if (useMockUpdater) {
        autoUpdater.forceDevUpdateConfig = true;
    }

    function startUpdateMonitor() {
        if (useMockUpdater) {
            sendUpdateStatus({ phase: 'available', version: '999.0.0' });
            return;
        }

        if (!app.isPackaged) {
            sendUpdateStatus({ phase: 'unsupported' });
            return;
        }

        void checkForUpdates();
        updateCheckInterval = setInterval(() => {
            void checkForUpdates();
        }, updateCheckIntervalMs);
    }

    async function checkForUpdates() {
        if (isDesktopUpdateInFlight(currentDesktopUpdateStatus)) {
            sendUpdateStatus(currentDesktopUpdateStatus);
            return;
        }

        if (useMockUpdater) {
            sendUpdateStatus({ phase: 'available', version: '999.0.0' });
            return;
        }

        sendUpdateStatus({ phase: 'checking' });

        try {
            const result = await autoUpdater.checkForUpdates();
            if (!result?.updateInfo) {
                sendUpdateStatus({ phase: 'current' });
            }
        } catch (error) {
            sendUpdateStatus({ message: getErrorMessage(error), phase: 'error' });
        }
    }

    async function runMockUpdateDownload() {
        for (const progress of [0.2, 0.55, 0.85, 1]) {
            sendUpdateStatus({ phase: 'downloading', progress, version: '999.0.0' });
            await new Promise((resolve) => setTimeout(resolve, 120));
        }

        sendUpdateStatus({ phase: 'ready', version: '999.0.0' });
    }

    autoUpdater.on('update-available', (updateInfo) => {
        availableDesktopUpdateVersion = updateInfo.version;
        sendUpdateStatus({ phase: 'available', version: updateInfo.version });
    });

    autoUpdater.on('update-not-available', () => {
        availableDesktopUpdateVersion = null;
        sendUpdateStatus({ phase: 'current' });
    });

    autoUpdater.on('download-progress', (progress) => {
        sendUpdateStatus({
            phase: 'downloading',
            progress: Math.max(0, Math.min(progress.percent / 100, 1)),
            version: availableDesktopUpdateVersion ?? app.getVersion(),
        });
    });

    autoUpdater.on('update-downloaded', (updateInfo) => {
        availableDesktopUpdateVersion = updateInfo.version;
        sendUpdateStatus({ phase: 'ready', version: updateInfo.version });
    });

    autoUpdater.on('error', (error) => {
        sendUpdateStatus({ message: getErrorMessage(error), phase: 'error' });
    });

    function sendUpdateStatus(status) {
        currentDesktopUpdateStatus = status;
        for (const window of windows) {
            window.webContents.send('desktop:update:status', status);
        }
    }

    function isDesktopUpdateInFlight(status) {
        return (
            status?.phase === 'downloading' ||
            status?.phase === 'ready' ||
            status?.phase === 'restarting'
        );
    }

    function getErrorMessage(error) {
        if (error instanceof Error && error.message) {
            return error.message;
        }

        if (typeof error === 'string' && error) {
            return error;
        }

        return 'Haus could not check for updates.';
    }

    function registerIpc(ipcMain, appUrl) {
        ipcMain.handle('desktop:update:check', async (event) => {
            assertTrustedRenderer(event, appUrl);
            await checkForUpdates();
        });

        ipcMain.handle('desktop:update:download', async (event) => {
            assertTrustedRenderer(event, appUrl);
            if (useMockUpdater) {
                await runMockUpdateDownload();
                return;
            }

            await autoUpdater.downloadUpdate();
        });

        ipcMain.handle('desktop:update:restart', (event) => {
            assertTrustedRenderer(event, appUrl);
            if (useMockUpdater) {
                sendUpdateStatus({ phase: 'restarting', version: '999.0.0' });
                return;
            }

            markQuitting();
            autoUpdater.quitAndInstall(false, true);
        });
    }

    function stop() {
        if (updateCheckInterval) {
            clearInterval(updateCheckInterval);
        }
    }

    return {
        currentStatus: () => currentDesktopUpdateStatus,
        registerIpc,
        start: startUpdateMonitor,
        stop,
    };
}

module.exports = { createDesktopUpdater };
