export type BrowserShortcut =
    | 'address'
    | 'find'
    | 'find-next'
    | 'find-previous'
    | 'hard-reload'
    | 'reload'
    | 'stop'
    | 'zoom-in'
    | 'zoom-out'
    | 'zoom-reset';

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
    if (!command) {
        return null;
    }
    return (event.shiftKey ? shiftedKeys : plainKeys)[key] ?? null;
}

export function isMacPlatform() {
    return typeof navigator !== 'undefined' && navigator.userAgent.includes('Macintosh');
}

export function parseBrowserShortcut(value: string) {
    return (
        (shortcutNames as readonly string[]).includes(value) ? (value as BrowserShortcut) : null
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
    'find',
    'find-next',
    'find-previous',
    'hard-reload',
    'reload',
    'stop',
    'zoom-in',
    'zoom-out',
    'zoom-reset',
] as const;
