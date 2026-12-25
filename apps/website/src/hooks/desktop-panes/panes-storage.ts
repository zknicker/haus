import { boundHistory } from './page-history.ts';
import type {
    DesktopPanesState,
    PageEntry,
    PageHistory,
    PageLocation,
    PageState,
} from './panes-model.ts';

export const desktopPanesStorageVersion = 1;

export type PanesStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function desktopPanesStorageKey(serverId: string) {
    return `haus.desktopPanes.v${desktopPanesStorageVersion}.${serverId}`;
}

export function serializeDesktopPanes({ focusedPane, primary, secondary }: DesktopPanesState) {
    return JSON.stringify({
        focusedPane,
        primary: boundHistory(primary),
        secondary: secondary ? boundHistory(secondary) : null,
        version: desktopPanesStorageVersion,
    });
}

export function parseDesktopPanes(raw: string | null) {
    const value = parseJson(raw);
    if (!(isRecord(value) && value.version === desktopPanesStorageVersion)) {
        return null;
    }
    const primary = parseHistory(value.primary);
    if (!primary) {
        return null;
    }
    const secondary = parseHistory(value.secondary);
    return {
        focusedPane: value.focusedPane === 'secondary' && secondary ? 'secondary' : 'primary',
        primary,
        secondary,
    } satisfies DesktopPanesState | null;
}

export function readWindowPanes(storage: PanesStorage | null, serverId: string) {
    try {
        return parseDesktopPanes(storage?.getItem(desktopPanesStorageKey(serverId)) ?? null);
    } catch {
        return null;
    }
}

export function writeWindowPanes(
    storage: PanesStorage | null,
    serverId: string,
    state: DesktopPanesState
) {
    try {
        storage?.setItem(desktopPanesStorageKey(serverId), serializeDesktopPanes(state));
    } catch {
        return;
    }
}

export function windowStorage() {
    try {
        return sessionStorage;
    } catch {
        return null;
    }
}

function parseHistory(value: unknown) {
    if (!(isRecord(value) && Array.isArray(value.entries) && typeof value.frameId === 'string')) {
        return null;
    }
    const entries = value.entries.map(parseEntry).filter((entry) => entry !== null);
    if (entries.length === 0 || entries.length !== value.entries.length) {
        return null;
    }
    const { index } = value;
    const at = typeof index === 'number' && Number.isInteger(index) && index >= 0 ? index : 0;
    return boundHistory({
        entries,
        frameId: value.frameId,
        index: Math.min(at, entries.length - 1),
    }) satisfies PageHistory | null;
}

function parseEntry(value: unknown) {
    if (!(isRecord(value) && typeof value.key === 'string' && value.key)) {
        return null;
    }
    const location = parseLocation(value.location);
    return (
        location ? { key: value.key, location, pageState: parsePageState(value.pageState) } : null
    ) satisfies PageEntry | null;
}

function parseLocation(value: unknown) {
    if (!isRecord(value)) {
        return null;
    }
    const { kind, path, title, url, viewId } = value;
    if (kind === 'app') {
        return (
            typeof path === 'string' && path.startsWith('/') ? { kind, path } : null
        ) satisfies PageLocation | null;
    }
    return (
        kind === 'browser' &&
        typeof title === 'string' &&
        typeof url === 'string' &&
        typeof viewId === 'string' &&
        viewId
            ? { kind, title, url, viewId }
            : null
    ) satisfies PageLocation | null;
}

function parsePageState(value: unknown) {
    return (
        isRecord(value) && typeof value.scrollTop === 'number' && Number.isFinite(value.scrollTop)
            ? { scrollTop: value.scrollTop }
            : {}
    ) satisfies PageState;
}

function parseJson(raw: string | null) {
    if (!raw) {
        return null;
    }
    try {
        return JSON.parse(raw) as unknown;
    } catch {
        return null;
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
