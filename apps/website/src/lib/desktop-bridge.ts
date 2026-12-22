import type { BrowserCommand, BrowserViewPlacement } from './desktop-browser.ts';
import type { TabDragDetach, TabDragStart, TabStripReport } from './desktop-tab-drag.ts';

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
    sidebarOpen?: boolean;
    tabs?: {
        duplicate: boolean;
        moveToNewWindow: boolean;
        moveToOtherPane: boolean;
        selectOther: boolean;
    };
}

export type DesktopEditCommand = 'copy' | 'cut' | 'paste' | 'redo' | 'selectAll' | 'undo';

export interface HausDesktopBridge {
    authCancelSignIn?: () => Promise<void>;
    authInitialize?: () => Promise<unknown>;
    authRefresh?: () => Promise<unknown>;
    authSessionPeek?: () => unknown;
    authSignIn?: (options?: { switchAccount?: boolean }) => Promise<void>;
    authSignOut?: () => Promise<void>;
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
    onBrowserShortcut?: (listener: (shortcut: string) => void) => () => void;
    onBrowserState?: (listener: (state: unknown) => void) => () => void;
    onCloseWindowRequest?: (listener: () => void) => () => void;
    onDevModeToggle?: (listener: () => void) => () => void;
    onePasswordCreateServiceAccount?: (request: {
        use: import('@haus/api').VaultUse;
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
    onNewTabRequest?: (listener: () => void) => () => void;
    onOpenSearch?: (listener: () => void) => () => void;
    onOpenSettings?: (listener: () => void) => () => void;
    onQueryCacheRequest?: (listener: () => unknown) => () => void;
    onSidebarToggle?: (listener: () => void) => () => void;
    onTabDrag?: (listener: (message: unknown) => void) => () => void;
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
    tabDragClaim?: (serverId: string) => unknown;
    tabDragDetach?: (request: TabDragDetach) => Promise<unknown>;
    tabDragEnd?: (outcome: 'cancel' | 'drop') => Promise<unknown>;
    tabDragStart?: (start: TabDragStart) => Promise<void>;
    tabMoveToNewWindow?: (move: TabDragStart) => Promise<unknown>;
    tabStripReport?: (report: TabStripReport | null) => Promise<void>;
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
