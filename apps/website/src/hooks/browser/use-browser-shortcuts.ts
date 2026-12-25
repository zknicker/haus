import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import type { BrowserCommand, BrowserTab } from '../../lib/desktop-browser.ts';
import {
    appShortcut,
    type BrowserShortcut,
    isMacPlatform,
    parseBrowserShortcut,
} from './browser-shortcut-keys.ts';
import { browserAddressId } from './browser-views-context.ts';
import { isInDialog } from './is-in-dialog.ts';
import type { BrowserFind } from './use-browser-find.ts';

interface ShortcutTarget {
    command: (input: BrowserCommand) => void;
    find: BrowserFind;
    focusView: (viewId: string) => BrowserTab | null;
    focusedView: BrowserTab | null;
}

const pageShortcuts = new Set<BrowserShortcut>([
    'address',
    'find',
    'find-next',
    'find-previous',
    'hard-reload',
    'reload',
    'stop',
]);

export function useBrowserShortcuts(target: ShortcutTarget) {
    const latest = React.useRef(target);
    latest.current = target;
    React.useEffect(() => {
        const bridge = getDesktopBridge();
        if (!bridge?.browserCommand) {
            return;
        }
        const isMac = isMacPlatform();
        const onKeyDown = (event: KeyboardEvent) => {
            const shortcut = appShortcut(event, isMac);
            if (
                !shortcut ||
                event.defaultPrevented ||
                isInDialog(event.target) ||
                !applies(shortcut, latest.current.focusedView)
            ) {
                return;
            }
            if (shortcut === 'stop' && isEditable(event.target)) {
                return;
            }
            event.preventDefault();
            runBrowserShortcut(shortcut, latest.current.focusedView, latest.current);
        };
        const unsubscribe = bridge.onBrowserShortcut?.((value, viewId) => {
            const shortcut = parseBrowserShortcut(value);
            const { focusView, focusedView } = latest.current;
            const view = typeof viewId === 'string' ? focusView(viewId) : focusedView;
            if (shortcut && applies(shortcut, view)) {
                runBrowserShortcut(shortcut, view, latest.current);
            }
        });
        window.addEventListener('keydown', onKeyDown);
        return () => {
            unsubscribe?.();
            window.removeEventListener('keydown', onKeyDown);
        };
    }, []);
}

function applies(shortcut: BrowserShortcut, view: BrowserTab | null): view is BrowserTab {
    return view !== null && (shortcut === 'stop' ? view.loading : pageShortcuts.has(shortcut));
}

function runBrowserShortcut(
    shortcut: BrowserShortcut,
    view: BrowserTab,
    { command, find }: Pick<ShortcutTarget, 'command' | 'find'>
) {
    switch (shortcut) {
        case 'address': {
            const address = document.getElementById(
                browserAddressId(view.id)
            ) as HTMLInputElement | null;
            address?.focus();
            address?.select();
            return;
        }
        case 'reload':
        case 'hard-reload':
        case 'stop':
            command({ kind: 'navigate', action: shortcut, id: view.id });
            return;
        case 'find':
            find.open(view.id);
            return;
        case 'find-next':
        case 'find-previous':
            find.step(shortcut === 'find-next', view.id);
            return;
        default:
            return;
    }
}

function isEditable(target: EventTarget | null) {
    return (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))
    );
}
