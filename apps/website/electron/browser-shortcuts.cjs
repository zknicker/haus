'use strict';

const appMenuShortcuts = new Set([
    'close',
    'close-window',
    'find',
    'reload',
    'settings',
    'zoom-in',
    'zoom-out',
    'zoom-reset',
]);

const plainKeys = {
    ',': 'settings',
    f: 'find',
    g: 'find-next',
    l: 'address',
    r: 'reload',
    w: 'close',
};
const shiftedKeys = {
    g: 'find-previous',
    r: 'hard-reload',
    w: 'close-window',
};

function browserShortcut(input, platform = process.platform) {
    if (input.type !== 'keyDown' || input.alt) {
        return null;
    }
    const key = input.key.toLowerCase();
    const code = input.code ?? '';
    const command =
        platform === 'darwin' ? input.meta && !input.control : input.control && !input.meta;
    if (key === 'escape') {
        return input.meta || input.control || input.shift ? null : 'stop';
    }
    return command ? commandShortcut(key, code, input.shift) : null;
}

function isAppMenuShortcut(shortcut) {
    return appMenuShortcuts.has(shortcut);
}

function commandShortcut(key, code, shift) {
    if (key === '=' || key === '+' || code === 'Equal' || code === 'NumpadAdd') {
        return 'zoom-in';
    }
    if (key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
        return 'zoom-out';
    }
    if (shift) {
        return shiftedKeys[key] ?? null;
    }
    return key === '0' ? 'zoom-reset' : (plainKeys[key] ?? null);
}

function installBrowserShortcuts(contents, run, platform = process.platform) {
    contents.on('before-input-event', (event, input) => {
        const shortcut = browserShortcut(input, platform);
        if (!shortcut || (shortcut === 'stop' && !contents.isLoading())) {
            return;
        }
        event.preventDefault();
        run(shortcut);
    });
}

module.exports = { appMenuShortcuts, browserShortcut, installBrowserShortcuts, isAppMenuShortcut };
