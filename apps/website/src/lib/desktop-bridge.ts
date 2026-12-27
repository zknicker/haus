import type { BrowserCommand, BrowserViewPlacement } from './desktop-browser.ts';

export type DesktopUpdateBridgeStatus =
    | { phase: 'unsupported' }
    | { phase: 'checking' }
    | { phase: 'current' }
    | { phase: 'available'; version: string }
    | { phase: 'downloading'; progress: number; version: string }
    | { phase: 'ready'; version: string }
    | { phase: 'restarting'; version: string }
    | { phase: 'error'; message: string };

export interface DesktopMenuState {
    sidebarOpen: boolean;
}

export type DesktopEditCommand = 'copy' | 'cut' | 'paste' | 'redo' | 'selectAll' | 'undo';

export interface HausDesktopBridge {
    authCancelSignIn?: () => Promise<void>;
    authInitialize?: () => Promise<unknown>;
    authRefresh?: () => Promise<unknown>;
    authSessionPeek?: () => unknown;
    authSignIn?: (options?: { switchAccount?: boolean }) => Promise<void>;
    authSignOut?: () => Promise<void>;
    agentBrowser?: (
        input:
            | { kind: 'start'; id: string; profile: string; domains: string[] }
            | { kind: 'run'; id: string; args: string[] }
            | { kind: 'stop' | 'dismiss-popup'; id: string }
            | { kind: 'clear-profiles'; profiles: string[] }
    ) => Promise<string | undefined>;
    browserCapture?: (viewId: string) => Promise<unknown>;
    browserCommand?: (command: BrowserCommand) => Promise<unknown>;
    browserLayout?: (placements: readonly BrowserViewPlacement[]) => Promise<void>;
    browserSnapshot?: () => Promise<unknown>;
    checkForUpdate: () => Promise<void>;
    closeWindow: () => Promise<void>;
    downloadUpdate: () => Promise<void>;
    focusWindow?: () => Promise<void>;
    getInfo: () => Promise<{ isPackaged: boolean; platform: NodeJS.Platform; version: string }>;
    loadsApp?: true;
    onAuthSession?: (listener: (session: unknown) => void) => () => void;
    onBrowserClosed?: (listener: (viewId: unknown) => void) => () => void;
    onBrowserFocus?: (listener: (viewId: unknown) => void) => () => void;
    onBrowserOpenRequest?: (listener: (request: unknown) => void) => () => void;
    onBrowserShortcut?: (listener: (shortcut: string, viewId?: unknown) => void) => () => void;
    onBrowserState?: (listener: (state: unknown) => void) => () => void;
    onCloseWindowRequest?: (listener: () => void) => () => void;
    onDevModeToggle?: (listener: () => void) => () => void;
    onePasswordCreateServiceAccount?: (request: {
        account: string;
        computerName: string;
        vault: { id: string; name: string };
    }) => Promise<unknown>;
    localComputerId?: (serverId: string) => Promise<unknown>;
    permissionGuide?: (
        request: { appPath: string; pane: string; steps: string; id: string } | null
    ) => Promise<'closed' | false>;
    onePasswordItems?: (request: { account: string; vaultId: string }) => Promise<unknown>;
    onePasswordVaults?: () => Promise<unknown>;
    onHistoryNavigate?: (listener: (direction: 'back' | 'forward') => void) => () => void;
    onOpenSearch?: (listener: () => void) => () => void;
    onOpenSettings?: (listener: () => void) => () => void;
    onQueryCacheRequest?: (listener: () => unknown) => () => void;
    onSidebarToggle?: (listener: () => void) => () => void;
    onUpdateStatus: (listener: (status: DesktopUpdateBridgeStatus) => void) => () => void;
    onWindowFocusChanged?: (listener: (focused: boolean) => void) => () => void;
    openExternal: (url: string) => Promise<void>;
    openedFromWindow?: boolean;
    openWindow: (route: string) => Promise<void>;
    pickRepoFolder?: () => Promise<unknown>;
    queryCacheClaim?: () => unknown;
    reportMenuState?: (state: DesktopMenuState) => Promise<void>;
    restartForUpdate: () => Promise<void>;
    runEditCommand: (command: DesktopEditCommand) => Promise<void>;
    setAppIcon?: (icon: 'ghost' | 'pumpkin' | 'santa') => Promise<void>;
    setDockBadge?: (count: number) => Promise<void>;
    setTheme: (theme: 'dark' | 'light' | null) => Promise<void>;
    skoolLogin?: (viewId: string) => Promise<unknown>;
}

export function resolveDesktopBridge(host: Partial<Window> | undefined | null) {
    return host?.hausDesktop ?? null;
}

export function getDesktopBridge() {
    if (typeof window === 'undefined') {
        return null;
    }

    return resolveDesktopBridge(window);
}

export function isElectronDesktopApp() {
    return getDesktopBridge() !== null;
}
