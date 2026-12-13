import type { BrowserBounds } from './desktop-browser.ts';

export interface TabDragPoint {
    x: number;
    y: number;
}

export interface TabDragStart {
    bundle: unknown;
    route: string;
    serverId: string;
}

export interface TabDragDetach {
    body: BrowserBounds | null;
    bundle: unknown;
    grab: TabDragPoint;
    keepsWindow: boolean;
    slot: TabDragPoint;
}

export interface TabStripReport {
    rect: { height: number; width: number; x: number; y: number };
    serverId: string;
}

export type TabDragMessage =
    | { bundle: unknown; grab: TabDragPoint; kind: 'attach'; point: TabDragPoint }
    | { kind: 'move'; point: TabDragPoint }
    | { kind: 'release' }
    | { kind: 'withdraw'; tabIds: readonly string[] }
    | { bundle: unknown; kind: 'restore' }
    | { kind: 'end' }
    | { kind: 'measure' };

export function parseTabDragMessage(value: unknown) {
    if (!(value && typeof value === 'object' && 'kind' in value)) {
        return null;
    }
    const message = value as Record<string, unknown>;
    switch (message.kind) {
        case 'attach':
            return (
                isPoint(message.point) && isPoint(message.grab) && 'bundle' in message
                    ? {
                          bundle: message.bundle,
                          grab: message.grab,
                          kind: 'attach',
                          point: message.point,
                      }
                    : null
            ) satisfies TabDragMessage | null;
        case 'move':
            return (
                isPoint(message.point) ? { kind: 'move', point: message.point } : null
            ) satisfies TabDragMessage | null;
        case 'withdraw':
            return (
                Array.isArray(message.tabIds) &&
                message.tabIds.every((id) => typeof id === 'string')
                    ? { kind: 'withdraw', tabIds: message.tabIds as string[] }
                    : null
            ) satisfies TabDragMessage | null;
        case 'restore':
            return (
                'bundle' in message ? { bundle: message.bundle, kind: 'restore' } : null
            ) satisfies TabDragMessage | null;
        case 'release':
        case 'end':
        case 'measure':
            return { kind: message.kind } satisfies TabDragMessage | null;
        default:
            return null;
    }
}

export function parseDetachReply(value: unknown) {
    return (
        value &&
        typeof value === 'object' &&
        'keepsTab' in value &&
        typeof value.keepsTab === 'boolean'
            ? { keepsTab: value.keepsTab }
            : null
    ) satisfies { keepsTab: boolean } | null;
}

function isPoint(value: unknown): value is TabDragPoint {
    return (
        typeof value === 'object' &&
        value !== null &&
        'x' in value &&
        'y' in value &&
        Number.isFinite(value.x) &&
        Number.isFinite(value.y)
    );
}
