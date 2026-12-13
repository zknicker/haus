'use strict';

const appMenuShortcuts = new Set([
    'close-tab',
    'close-window',
    'find',
    'new-tab',
    'reload',
    'reopen-tab',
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
    t: 'new-tab',
    w: 'close-tab',
};
const optionArrows = { arrowleft: 'previous-tab', arrowright: 'next-tab' };
const shiftedKeys = {
    g: 'find-previous',
    r: 'hard-reload',
    t: 'reopen-tab',
    w: 'close-window',
};

function browserShortcut(input, platform = process.platform) {
    if (input.type !== 'keyDown') {
        return null;
    }
    const key = input.key.toLowerCase();
    const code = input.code ?? '';
    const command =
        platform === 'darwin' ? input.meta && !input.control : input.control && !input.meta;
    if (input.alt) {
        return command && !input.shift ? (optionArrows[key] ?? null) : null;
    }
    if (key === 'escape') {
        return input.meta || input.control || input.shift ? null : 'stop';
    }
    if (input.control && key === 'tab') {
        return input.shift ? 'previous-tab' : 'next-tab';
    }
    return command ? commandShortcut(key, code, input.shift) : null;
}

function isAppMenuShortcut(shortcut, input) {
    return appMenuShortcuts.has(shortcut) || input.alt === true;
}

function commandShortcut(key, code, shift) {
    if (key === '=' || key === '+' || code === 'Equal' || code === 'NumpadAdd') {
        return 'zoom-in';
    }
    if (key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
        return 'zoom-out';
    }
    if (shift) {
        if (key === '[' || key === '{' || code === 'BracketLeft') {
            return 'previous-tab';
        }
        if (key === ']' || key === '}' || code === 'BracketRight') {
            return 'next-tab';
        }
        return shiftedKeys[key] ?? null;
    }
    if (key === '0') {
        return 'zoom-reset';
    }
    if (/^[1-9]$/.test(key)) {
        return `tab-${key}`;
    }
    return plainKeys[key] ?? null;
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
