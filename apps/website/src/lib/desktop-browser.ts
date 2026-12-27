export interface BrowserTab {
    popup?: boolean;
    canGoBack: boolean;
    canGoForward: boolean;
    error: string | null;
    faviconUrl: string | null;
    find: BrowserFindResult | null;
    id: string;
    loading: boolean;
    title: string;
    url: string;
    zoomFactor: number;
}
export interface BrowserFindResult {
    activeMatch: number;
    matches: number;
}
export type BrowserPageAction =
    | 'back'
    | 'forward'
    | 'hard-reload'
    | 'reload'
    | 'stop'
    | 'zoom-in'
    | 'zoom-out'
    | 'zoom-reset';
export interface BrowserWorkspaceState {
    tabs: BrowserTab[];
}
export type BrowserCommand =
    | { kind: 'mount' }
    | { kind: 'open'; takesFocus?: boolean; url: string; viewId?: string }
    | { kind: 'close'; id: string }
    | { kind: 'reset' }
    | { kind: 'navigate'; action: BrowserPageAction; id?: string }
    | { kind: 'navigate'; action: 'url'; id?: string; url: string }
    | { kind: 'find'; id: string; text: string; forward: boolean; newSession: boolean }
    | { kind: 'stop-find'; id: string };
export interface BrowserBounds {
    height: number;
    radius?: number;
    width: number;
    x: number;
    y: number;
}
export interface BrowserViewPlacement {
    bounds: BrowserBounds;
    focused: boolean;
    viewId: string;
}
export type BrowserCapture = `data:image/${'jpeg' | 'png'};base64,${string}`;

export function parseBrowserCapture(value: unknown) {
    return (
        typeof value === 'string' && capturePattern.test(value) ? (value as BrowserCapture) : null
    ) satisfies BrowserCapture | null;
}

export function parseBrowserWorkspace(value: unknown) {
    if (!value || typeof value !== 'object' || !('tabs' in value)) {
        return null;
    }
    return (
        Array.isArray(value.tabs) && value.tabs.every(isBrowserTab) ? { tabs: value.tabs } : null
    ) satisfies BrowserWorkspaceState | null;
}

export interface BrowserOpenRequest {
    background: boolean;
    openerId: string | null;
    url: string;
    viewId: string | null;
}

export function parseBrowserOpenRequest(value: unknown) {
    if (
        !(
            value &&
            typeof value === 'object' &&
            'url' in value &&
            typeof value.url === 'string' &&
            /^https?:\/\//i.test(value.url) &&
            'openerId' in value &&
            (value.openerId === null || typeof value.openerId === 'string') &&
            'background' in value &&
            typeof value.background === 'boolean' &&
            'viewId' in value &&
            (value.viewId === null ||
                (typeof value.viewId === 'string' && viewIdPattern.test(value.viewId)))
        )
    ) {
        return null;
    }
    return {
        background: value.background,
        openerId: value.openerId,
        url: value.url,
        viewId: value.viewId,
    } satisfies BrowserOpenRequest | null;
}

const viewIdPattern = /^[A-Za-z0-9_-]{1,64}$/;

export function newBrowserViewId() {
    return crypto.randomUUID();
}

const coverListeners = new Set<() => void>();
let coverCount = 0;

export function coverBrowserViews() {
    coverCount += 1;
    notifyCovers();
    let released = false;
    return (() => {
        if (!released) {
            released = true;
            coverCount -= 1;
            notifyCovers();
        }
    }) satisfies () => void;
}

export function browserViewsCovered() {
    return coverCount > 0;
}

export function subscribeBrowserViewCovers(listener: () => void) {
    coverListeners.add(listener);
    return (() => coverListeners.delete(listener)) satisfies () => void;
}

function notifyCovers() {
    for (const listener of coverListeners) {
        listener();
    }
}

function isBrowserTab(value: unknown): value is BrowserTab {
    return Boolean(
        value &&
        typeof value === 'object' &&
        'id' in value &&
        typeof value.id === 'string' &&
        'url' in value &&
        typeof value.url === 'string' &&
        'title' in value &&
        typeof value.title === 'string' &&
        'loading' in value &&
        typeof value.loading === 'boolean' &&
        'error' in value &&
        (value.error === null || typeof value.error === 'string') &&
        'faviconUrl' in value &&
        (value.faviconUrl === null || isFaviconUrl(value.faviconUrl)) &&
        hasBrowserNavigationState(value)
    );
}

function hasBrowserNavigationState(value: object) {
    return (
        'canGoBack' in value &&
        typeof value.canGoBack === 'boolean' &&
        'canGoForward' in value &&
        typeof value.canGoForward === 'boolean' &&
        'zoomFactor' in value &&
        typeof value.zoomFactor === 'number' &&
        value.zoomFactor > 0 &&
        'find' in value &&
        (value.find === null || isFindResult(value.find))
    );
}

function isFindResult(value: unknown): value is BrowserFindResult {
    return Boolean(
        value &&
        typeof value === 'object' &&
        'activeMatch' in value &&
        Number.isInteger(value.activeMatch) &&
        'matches' in value &&
        Number.isInteger(value.matches)
    );
}

const capturePattern = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

export function isFaviconUrl(value: unknown): value is string {
    return typeof value === 'string' && /^(https?:\/\/|data:image\/)/i.test(value);
}
