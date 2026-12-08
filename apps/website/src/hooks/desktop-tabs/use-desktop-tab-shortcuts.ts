import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import {
    appShortcut,
    type BrowserShortcut,
    isMacPlatform,
    parseBrowserShortcut,
} from '../browser/browser-shortcut-keys.ts';
import { useDesktopTabPane } from '../desktop/use-desktop-window-commands.ts';
import type { DesktopTabsApi } from './desktop-tabs-context.ts';
import { newTabLocation } from './desktop-tabs-model.ts';

export function useDesktopTabShortcuts(tabs: DesktopTabsApi) {
    const latest = React.useRef(tabs);
    latest.current = tabs;

    useDesktopTabPane({
        active: true,
        closeActiveTab: () => {
            latest.current.close();
            return true;
        },
        openNewTab: () => {
            openNewTabPage(latest.current);
            return true;
        },
    });

    React.useEffect(() => {
        const bridge = getDesktopBridge();
        if (!bridge) {
            return;
        }
        const isMac = isMacPlatform();
        const onKeyDown = (event: KeyboardEvent) => {
            const shortcut = appShortcut(event, isMac);
            if (!shortcut || event.defaultPrevented || isInDialog(event.target)) {
                return;
            }
            if (runTabShortcut(shortcut, latest.current)) {
                event.preventDefault();
            }
        };
        const unsubscribe = bridge.onBrowserShortcut?.((value) => {
            const shortcut = parseBrowserShortcut(value);
            if (shortcut) {
                runTabShortcut(shortcut, latest.current);
            }
        });
        window.addEventListener('keydown', onKeyDown);
        return () => {
            unsubscribe?.();
            window.removeEventListener('keydown', onKeyDown);
        };
    }, []);
}

export function openNewTabPage(tabs: Pick<DesktopTabsApi, 'openNewTab'>) {
    tabs.openNewTab(newTabLocation);
}

export function runTabShortcut(
    shortcut: BrowserShortcut,
    tabs: Pick<DesktopTabsApi, 'reopenClosed' | 'selectInFocusedPane' | 'state'>
): boolean {
    switch (shortcut) {
        case 'reopen-tab':
            tabs.reopenClosed();
            return true;
        case 'next-tab':
        case 'previous-tab':
            tabs.selectInFocusedPane({ step: shortcut === 'next-tab' ? 1 : -1 });
            return true;
        default: {
            const number = shortcut.startsWith('tab-') ? Number(shortcut.slice(4)) : 0;
            if (number < 1) {
                return false;
            }
            tabs.selectInFocusedPane({
                index: number === 9 ? rowLength(tabs.state) - 1 : number - 1,
            });
            return true;
        }
    }
}

function rowLength(state: DesktopTabsApi['state']) {
    return state[state.focusedPane]?.tabIds.length ?? 0;
}

function isInDialog(target: EventTarget | null) {
    return (
        target instanceof Element &&
        target.closest('[role="dialog"], [role="alertdialog"], [aria-modal="true"]') !== null
    );
}
