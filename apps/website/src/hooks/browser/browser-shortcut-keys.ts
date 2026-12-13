export type BrowserShortcut =
    | 'address'
    | 'close-tab'
    | 'duplicate-tab'
    | 'find'
    | 'find-next'
    | 'find-previous'
    | 'hard-reload'
    | 'move-tab-to-new-window'
    | 'move-tab-to-other-pane'
    | 'new-tab'
    | 'next-tab'
    | 'previous-tab'
    | 'reload'
    | 'reopen-tab'
    | 'stop'
    | 'zoom-in'
    | 'zoom-out'
    | 'zoom-reset'
    | `tab-${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;

export interface ShortcutKey {
    altKey: boolean;
    code: string;
    ctrlKey: boolean;
    key: string;
    metaKey: boolean;
    shiftKey: boolean;
}

export function appShortcut(event: ShortcutKey, isMac: boolean) {
    if (event.altKey) {
        return null;
    }
    const key = event.key.toLowerCase();
    const command = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    if (key === 'escape') {
        return (
            event.metaKey || event.ctrlKey || event.shiftKey ? null : 'stop'
        ) satisfies BrowserShortcut | null;
    }
    if (event.ctrlKey && key === 'tab') {
        return (event.shiftKey ? 'previous-tab' : 'next-tab') satisfies BrowserShortcut | null;
    }
    return (
        command ? commandShortcut(key, event.code, event.shiftKey) : null
    ) satisfies BrowserShortcut | null;
}

function commandShortcut(key: string, code: string, shift: boolean) {
    if (shift) {
        if (key === '[' || key === '{' || code === 'BracketLeft') {
            return 'previous-tab' satisfies BrowserShortcut | null;
        }
        if (key === ']' || key === '}' || code === 'BracketRight') {
            return 'next-tab' satisfies BrowserShortcut | null;
        }
        return shiftedKeys[key] ?? null;
    }
    if (/^[1-9]$/.test(key)) {
        return `tab-${key}` as BrowserShortcut;
    }
    return plainKeys[key] ?? null;
}

export function isMacPlatform() {
    return typeof navigator !== 'undefined' && navigator.userAgent.includes('Macintosh');
}

export function parseBrowserShortcut(value: string) {
    return (
        (shortcutNames as readonly string[]).includes(value) || /^tab-[1-9]$/.test(value)
            ? (value as BrowserShortcut)
            : null
    ) satisfies BrowserShortcut | null;
}

const plainKeys: Record<string, BrowserShortcut> = {
    g: 'find-next',
    l: 'address',
};
const shiftedKeys: Record<string, BrowserShortcut> = {
    g: 'find-previous',
    r: 'hard-reload',
};
const shortcutNames = [
    'address',
    'close-tab',
    'duplicate-tab',
    'find',
    'find-next',
    'find-previous',
    'hard-reload',
    'move-tab-to-new-window',
    'move-tab-to-other-pane',
    'new-tab',
    'next-tab',
    'previous-tab',
    'reload',
    'reopen-tab',
    'stop',
    'zoom-in',
    'zoom-out',
    'zoom-reset',
] as const;
