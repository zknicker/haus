'use strict';

const { existsSync } = require('node:fs');
const { homedir } = require('node:os');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { join } = require('node:path');
const { appWindowOf } = require('./trusted-renderer.cjs');

const boundsScript = `
ObjC.import('AppKit');
ObjC.import('CoreGraphics');
const app=$.NSRunningApplication.runningApplicationsWithBundleIdentifier('com.apple.systempreferences').firstObject;
const windows=ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(17,0)));
JSON.stringify(app.isNil()?null:windows.find(w=>w.kCGWindowOwnerPID===app.processIdentifier && w.kCGWindowLayer===0)?.kCGWindowBounds??null)
`;

function registerPermissionGuide({ appUrl, BrowserWindow, ipcMain }) {
    const guides = new Map();
    const pending = new WeakMap();
    ipcMain.handle('desktop:permission-guide', async (event, request) => {
        const owner = appWindowOf(event, {
            appUrl,
            BrowserWindow,
            message: 'Open setup from Haus.',
        });
        guides.get(owner)?.close();
        pending.delete(owner);
        if (!request || process.platform !== 'darwin') {
            return false;
        }
        const { nativeImage, screen, shell, clipboard } = require('electron');
        const { pane, steps, appPath, id } = request;
        if (
            ![pane, steps, appPath].every(
                (value) => typeof value === 'string' && value.length <= 1024
            ) ||
            !['accessibility', 'screen-recording'].includes(id)
        ) {
            return false;
        }
        const suffix = id === 'accessibility' ? 'Accessibility' : 'ScreenCapture';
        pending.set(owner, request);
        await shell.openExternal(
            'x-apple.systempreferences:com.apple.preference.security?Privacy_' + suffix
        );
        if (owner.isDestroyed() || pending.get(owner) !== request) {
            return 'closed';
        }
        pending.delete(owner);
        const bundle = join(homedir(), '.local/share/haus-computer/Haus Computer.app');
        const localBundle =
            (appPath === bundle || appPath === '~/.local/share/haus-computer/Haus Computer.app') &&
            existsSync(bundle);
        const icon = nativeImage.createFromPath(join(__dirname, '../public/haus-app-icon.png'));
        const draggable =
            localBundle && !icon.isEmpty() && pane !== 'System & App Protection Override';
        const guide = new BrowserWindow({
            alwaysOnTop: true,
            show: false,
            resizable: false,
            minimizable: false,
            fullscreenable: false,
            frame: false,
            vibrancy: 'popover',
            visualEffectState: 'active',
            width: 310,
            height: 240,
            title: 'Haus Computer',
            type: 'panel',
            webPreferences: {
                sandbox: true,
                contextIsolation: true,
                nodeIntegration: false,
                preload: join(__dirname, 'permission-guide-preload.cjs'),
            },
        });
        guides.set(owner, guide);
        const close = () => guide.close();
        owner.once('closed', close);
        guide.once('closed', () => {
            owner.off('closed', close);
            if (guides.get(owner) === guide) {
                guides.delete(owner);
            }
        });
        guide.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        guide.webContents.on('will-navigate', (event) => event.preventDefault());
        guide.webContents.ipc.on('guide:height', (_event, height) => {
            if (Number.isInteger(height) && height >= 110 && height <= 600) {
                guide.setSize(310, height);
            }
        });
        if (draggable) {
            guide.webContents.ipc.on('guide:drag', () =>
                guide.webContents.startDrag({ file: bundle, icon: icon.resize({ width: 48 }) })
            );
        }
        guide.webContents.ipc.on('guide:copy', () => clipboard.writeText(appPath));
        guide.webContents.ipc.on('guide:check', () => {
            guide.close();
            if (!owner.isDestroyed()) {
                owner.show();
                owner.focus();
            }
        });
        try {
            await guide.loadFile(join(__dirname, 'permission-guide.html'));
            if (guide.isDestroyed()) {
                return 'closed';
            }
            guide.webContents.send('guide:show', { pane, steps, id, draggable });
            const area = screen.getDisplayMatching(owner.getBounds()).workArea;
            guide.setBounds(placeGuide(area, null));
            guide.showInactive();
            void align(guide, screen);
            return new Promise((resolve) => guide.once('closed', () => resolve('closed')));
        } catch (error) {
            if (!guide.isDestroyed()) {
                guide.close();
            }
            console.error('Could not show the permission guide', error);
            return false;
        }
    });
}

async function align(guide, screen) {
    for (const delay of [300, 700, 1300]) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (guide.isDestroyed()) {
            return;
        }
        try {
            const { stdout } = await promisify(execFile)(
                '/usr/bin/osascript',
                ['-l', 'JavaScript', '-e', boundsScript],
                { timeout: 2000 }
            );
            const bounds = JSON.parse(stdout);
            if (bounds && !guide.isDestroyed()) {
                const area = screen.getDisplayNearestPoint({
                    x: bounds.X + 100,
                    y: bounds.Y + 100,
                }).workArea;
                const position = placeGuide(area, bounds, guide.getBounds().height);
                guide.webContents.send('guide:side', position.x < bounds.X ? 'left' : 'right');
                guide.setBounds(position);
                return;
            }
        } catch (error) {
            console.warn('Could not locate System Settings', error);
            return;
        }
    }
}

function placeGuide(area, settings, height = 240) {
    const width = 310;
    const gap = 12;
    const right = area.x + area.width - width - gap;
    const after = settings ? settings.X + settings.Width + gap : right;
    const before = settings ? settings.X - width - gap : right;
    const x =
        after <= right
            ? after
            : before >= area.x + gap
              ? before
              : settings.X - area.x > area.x + area.width - settings.X - settings.Width
                ? area.x + gap
                : right;
    const y = Math.max(
        area.y + gap,
        Math.min(
            settings
                ? settings.Y + Math.max(0, ((settings.Height ?? height) - height) / 2)
                : area.y + 60,
            area.y + area.height - height - gap
        )
    );
    return { x: Math.round(Math.max(area.x, x)), y: Math.round(y), width, height };
}

module.exports = { registerPermissionGuide, placeGuide };
