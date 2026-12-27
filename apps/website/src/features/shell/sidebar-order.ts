export type SidebarOrderKind = 'captains' | 'channels';

const storageKeys = {
    captains: (serverId: string) => `haus.sidebar.captains.${serverId}`,
    channels: (serverId: string) => `haus.sidebar.channels.${serverId}`,
} as const satisfies Record<SidebarOrderKind, (serverId: string) => string>;

export function sidebarOrderKey(kind: SidebarOrderKind, serverId: string) {
    return storageKeys[kind](serverId);
}

export function orderSidebarIds(
    ids: readonly string[],
    storedIds: readonly string[],
    newcomers: 'first' | 'last' = 'last'
) {
    const unplaced = new Set(ids);
    const ordered = storedIds.filter((id) => unplaced.delete(id));
    return newcomers === 'first' ? [...unplaced, ...ordered] : [...ordered, ...unplaced];
}

export const newcomersIn = {
    captains: 'last',
    channels: 'first',
} as const satisfies Record<SidebarOrderKind, 'first' | 'last'>;

export function placeGroupOrder(orderedIds: readonly string[], groupIds: readonly string[]) {
    const members = new Set(groupIds);
    const queue = [...groupIds];
    return orderedIds.map((id) => (members.has(id) ? (queue.shift() ?? id) : id));
}

export function readSidebarOrder(storage: Pick<Storage, 'getItem'>, key: string) {
    try {
        const value: unknown = JSON.parse(storage.getItem(key) ?? '[]');
        if (!Array.isArray(value)) {
            return [];
        }
        return [...new Set(value.filter((id): id is string => typeof id === 'string'))];
    } catch {
        return [];
    }
}

export function writeSidebarOrder(
    storage: Pick<Storage, 'setItem'>,
    key: string,
    ids: readonly string[]
) {
    try {
        storage.setItem(key, JSON.stringify(ids));
    } catch {
        return;
    }
}

export function storedSidebarOrder(kind: SidebarOrderKind, serverId: string) {
    const storage = globalThis.window?.localStorage;
    return storage ? readSidebarOrder(storage, sidebarOrderKey(kind, serverId)) : [];
}
