'use strict';
const { expect, test } = require('bun:test');
const {
    appMenuShortcuts,
    browserShortcut: browserShortcutOn,
    installBrowserShortcuts,
} = require('./browser-shortcuts.cjs');

const key = (value, modifiers = {}) => ({ type: 'keyDown', key: value, ...modifiers });

test('keys pressed in an isolated website run the shared action and never reach the page', () => {
    let handler;
    const actions = [];
    const contents = {
        isLoading: () => false,
        on: (_event, listener) => {
            handler = listener;
        },
    };
    installBrowserShortcuts(contents, (action) => actions.push(action), 'darwin');
    const press = (input) => {
        let prevented = false;
        handler({ preventDefault: () => (prevented = true) }, input);
        return prevented;
    };
    expect(press(key('l', { meta: true }))).toBe(true);
    expect(press(key('R', { meta: true, shift: true }))).toBe(true);
    expect(press(key('Escape'))).toBe(false);
    contents.isLoading = () => true;
    expect(press(key('Escape'))).toBe(true);
    expect(press(key('a'))).toBe(false);
    expect(press(key('w', { control: true }))).toBe(false);
    expect(press(key('t', { meta: true }))).toBe(false);
    expect(actions).toEqual(['address', 'hard-reload', 'stop']);
});

test('browser shortcuts map Chrome keys and leave ordinary website input alone', () => {
    const browserShortcut = (input) => browserShortcutOn(input, 'darwin');
    expect(browserShortcut(key('r'))).toBeNull();
    expect(browserShortcut({ type: 'keyUp', key: 'l', meta: true })).toBeNull();
    expect(browserShortcut(key('l', { meta: true, alt: true }))).toBeNull();
    expect(browserShortcut(key('r', { meta: true }))).toBe('reload');
    expect(browserShortcut(key('R', { meta: true, shift: true }))).toBe('hard-reload');
    expect(browserShortcut(key('f', { meta: true }))).toBe('find');
    expect(browserShortcut(key('g', { meta: true }))).toBe('find-next');
    expect(browserShortcut(key('G', { meta: true, shift: true }))).toBe('find-previous');
    expect(browserShortcut(key('=', { meta: true }))).toBe('zoom-in');
    expect(browserShortcut(key('+', { meta: true, shift: true }))).toBe('zoom-in');
    expect(browserShortcut(key('-', { meta: true }))).toBe('zoom-out');
    expect(browserShortcut(key('0', { meta: true }))).toBe('zoom-reset');
    expect(browserShortcut(key('w', { meta: true }))).toBe('close');
    expect(browserShortcut(key(',', { meta: true }))).toBe('settings');
    expect(browserShortcut(key('W', { meta: true, shift: true }))).toBe('close-window');
    expect(browserShortcut(key('[', { meta: true }))).toBeNull();
    expect(browserShortcut(key('Escape', { meta: true }))).toBeNull();
    for (const action of ['find', 'close', 'close-window', 'settings', 'zoom-in', 'reload']) {
        expect(appMenuShortcuts.has(action)).toBe(true);
    }
    expect(appMenuShortcuts.has('hard-reload')).toBe(false);
});

test('a page keeps the keys browsers give to tabs', () => {
    for (const [value, modifiers] of [
        ['t', { meta: true }],
        ['T', { meta: true, shift: true }],
        ['1', { meta: true }],
        ['{', { code: 'BracketLeft', meta: true, shift: true }],
        ['ArrowRight', { alt: true, meta: true }],
        ['Tab', { control: true }],
    ]) {
        expect(browserShortcutOn(key(value, modifiers), 'darwin')).toBeNull();
    }
});

test('Control is the command key off macOS only', () => {
    for (const letter of ['w', 'l', 'r']) {
        expect(browserShortcutOn(key(letter, { control: true }), 'darwin')).toBeNull();
        expect(browserShortcutOn(key(letter, { meta: true }), 'linux')).toBeNull();
    }
    expect(browserShortcutOn(key('w', { control: true }), 'win32')).toBe('close');
    expect(browserShortcutOn(key('W', { control: true, shift: true }), 'linux')).toBe(
        'close-window'
    );
    expect(browserShortcutOn(key('w', { meta: true }), 'darwin')).toBe('close');
    expect(browserShortcutOn(key('f', { meta: true, control: true }), 'darwin')).toBeNull();
    expect(browserShortcutOn(key('Escape', { control: true }), 'darwin')).toBeNull();
});
