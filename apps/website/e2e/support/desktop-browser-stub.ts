import type { Page } from '@playwright/test';
import type { PaneSide } from '../../src/hooks/desktop-panes/panes-model.ts';
import type { BrowserCommand, BrowserWorkspaceState } from '../../src/lib/desktop-browser.ts';

export async function installDesktopBrowserStub(page: Page) {
    await page.addInitScript((flag) => {
        if (sessionStorage.getItem(flag)) {
            for (const key of Object.keys(sessionStorage)) {
                if (key === flag || key.startsWith('haus.desktopPanes.')) {
                    sessionStorage.removeItem(key);
                }
            }
        }
        if (location.pathname.startsWith('/s/') && !location.hash) {
            history.replaceState(
                null,
                '',
                `${location.pathname}${location.search}#${location.pathname}${location.search}`
            );
        }
        let state: BrowserWorkspaceState = { tabs: [] };
        const listeners = new Set<(state: BrowserWorkspaceState) => void>();
        const openRequests = new Set<(request: unknown) => void>();
        const authListeners = new Set<(session: unknown) => void>();
        const readAuthSession = () => window.__hausE2eAppSession ?? null;
        const publishAuthSession = (session: unknown) => {
            window.__hausE2eAppSession = session;
            for (const listener of authListeners) {
                listener(session);
            }
        };
        const openView = (url: string, viewId: string) => {
            if (state.tabs.some((tab) => tab.id === viewId)) {
                return;
            }
            state.tabs.push({
                id: viewId,
                url,
                title: new URL(url).hostname,
                loading: false,
                error: null,
                faviconUrl: null,
                canGoBack: false,
                canGoForward: false,
                zoomFactor: 1,
                find: null,
            });
        };
        const requestOpen = (url: string) => {
            for (const listener of openRequests) {
                listener({ url, openerId: null, background: false, viewId: null });
            }
        };
        window.open = (target?: string | URL) => {
            const url = target === undefined ? null : URL.parse(String(target), location.href);
            if (url && ['http:', 'https:'].includes(url.protocol)) {
                requestOpen(url.href);
            }
            return null;
        };
        const navigate = (input: Extract<BrowserCommand, { kind: 'navigate' }>) => {
            if (input.action === 'back') {
                document.documentElement.dataset.browserHistory = 'back';
                return;
            }
            const tab = state.tabs.find((item) => item.id === input.id);
            if (input.action === 'url' && tab) {
                tab.url = input.url;
                tab.title = new URL(input.url).hostname;
                tab.loading = false;
            }
        };
        const apply = (input: BrowserCommand) => {
            switch (input.kind) {
                case 'open':
                    return input.viewId
                        ? openView(input.url, input.viewId)
                        : requestOpen(input.url);
                case 'close':
                    state.tabs = state.tabs.filter((tab) => tab.id !== input.id);
                    return;
                case 'reset':
                    state = { tabs: [] };
                    return;
                case 'navigate':
                    return navigate(input);
                default:
                    return;
            }
        };
        const command = async (input: BrowserCommand) => {
            apply(input);
            for (const listener of listeners) {
                listener(structuredClone(state));
            }
            return state;
        };
        Object.defineProperty(window, 'hausDesktop', {
            value: {
                browserCommand: command,
                browserSnapshot: async () => structuredClone(state),
                browserLayout: async (placements: unknown) => {
                    Object.assign(window, { __browserLayout: placements });
                },
                onBrowserState: (listener: (state: BrowserWorkspaceState) => void) => {
                    listeners.add(listener);
                    return () => listeners.delete(listener);
                },
                onBrowserOpenRequest: (listener: (request: unknown) => void) => {
                    openRequests.add(listener);
                    return () => openRequests.delete(listener);
                },
                getInfo: async () => ({ platform: 'darwin', isPackaged: false, version: '0.0.0' }),
                authSessionPeek: readAuthSession,
                authInitialize: async () => readAuthSession(),
                authRefresh: async () => readAuthSession(),
                authSignIn: async () => undefined,
                authCancelSignIn: async () => undefined,
                authSignOut: async () => publishAuthSession(null),
                onAuthSession: (listener: (session: unknown) => void) => {
                    authListeners.add(listener);
                    return () => authListeners.delete(listener);
                },
                setTheme: async () => undefined,
                setDockBadge: async () => undefined,
                onUpdateStatus: () => () => undefined,
                onHistoryNavigate: (listener: (direction: 'back' | 'forward') => void) => {
                    const handler = () => listener('back');
                    window.addEventListener('test:desktop-history', handler);
                    return () => window.removeEventListener('test:desktop-history', handler);
                },
                onBrowserShortcut: (listener: (shortcut: string) => void) => {
                    const handler = (event: Event) =>
                        listener((event as CustomEvent<string>).detail);
                    window.addEventListener('test:desktop-shortcut', handler);
                    return () => window.removeEventListener('test:desktop-shortcut', handler);
                },
                onCloseWindowRequest: (listener: () => void) => {
                    window.addEventListener('test:desktop-close', listener);
                    return () => window.removeEventListener('test:desktop-close', listener);
                },
                closeWindow: async () => {
                    document.documentElement.dataset.windowClosed = 'true';
                },
                openExternal: async (url: string) => {
                    document.documentElement.dataset.openedExternally = url;
                },
                runEditCommand: async () => undefined,
                checkForUpdate: async () => undefined,
            },
        });
    }, freshWindowFlag);
}

const freshWindowFlag = 'e2e.freshDesktopWindow';

export async function openDesktopWindow(page: Page, path: string) {
    await page.evaluate((flag) => sessionStorage.setItem(flag, '1'), freshWindowFlag);
    await page.goto(`/#${path}`);
}

export function desktopPane(page: Page, side: PaneSide) {
    return page.locator(`[data-desktop-pane="${side}"]`);
}

export async function sendDesktopEvent(page: Page, name: 'close' | 'history') {
    await page.evaluate((event) => window.dispatchEvent(new Event(event)), `test:desktop-${name}`);
}
