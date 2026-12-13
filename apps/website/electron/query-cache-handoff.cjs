'use strict';

const { appWindowOf } = require('./trusted-renderer.cjs');

const handoffTtlMs = 10_000;

function registerQueryCacheHandoff({
    appUrl,
    BrowserWindow,
    ipcMain,
    timers = { clearTimeout, setTimeout },
}) {
    const pending = new Map();
    let nextToken = 0;

    const drop = (contentsId) => {
        const entry = pending.get(contentsId);
        if (entry) {
            timers.clearTimeout(entry.timer);
            pending.delete(contentsId);
        }
    };
    const appContents = (event) => {
        appWindowOf(event, {
            appUrl,
            BrowserWindow,
            message: 'Only the Haus App can hand off its query cache.',
        });
        return event.sender;
    };

    ipcMain.handle('desktop:query-cache:offer', (event, token, state) => {
        const sender = appContents(event);
        for (const entry of pending.values()) {
            if (entry.token === token && entry.sourceId === sender.id && entry.state === null) {
                entry.state = state ?? null;
                return;
            }
        }
    });
    ipcMain.on('desktop:query-cache:claim', (event) => {
        let state = null;
        try {
            const contents = appContents(event);
            state = pending.get(contents.id)?.state ?? null;
            drop(contents.id);
        } catch {
            state = null;
        }
        event.returnValue = state;
    });

    return {
        clear: () => {
            for (const id of [...pending.keys()]) {
                drop(id);
            }
        },
        request: (opener, window) => {
            if (opener.isDestroyed() || opener.webContents.isDestroyed()) {
                return;
            }
            const contents = window.webContents;
            const token = ++nextToken;
            const timer = timers.setTimeout(() => drop(contents.id), handoffTtlMs);
            pending.set(contents.id, {
                sourceId: opener.webContents.id,
                state: null,
                timer,
                token,
            });
            contents.once('destroyed', () => drop(contents.id));
            opener.webContents.send('desktop:query-cache:request', token);
        },
    };
}

module.exports = { handoffTtlMs, registerQueryCacheHandoff };
