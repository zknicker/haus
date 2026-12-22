import type { ArtifactFolderEntry, ArtifactListInput } from '@haus/api';
import * as React from 'react';

export type LibrarySortKey = 'name' | 'modified' | 'size' | 'kind';
export type LibrarySortDirection = 'asc' | 'desc';
export interface LibrarySort {
    by: LibrarySortKey;
    direction: LibrarySortDirection;
}

export const defaultLibrarySort: LibrarySort = { by: 'modified', direction: 'desc' };

export const librarySortKeys: readonly { id: LibrarySortKey; label: string }[] = [
    { id: 'name', label: 'Name' },
    { id: 'modified', label: 'Modified' },
    { id: 'size', label: 'Size' },
    { id: 'kind', label: 'Kind' },
];

export function initialSortDirection(by: LibrarySortKey) {
    return (by === 'modified' || by === 'size' ? 'desc' : 'asc') satisfies LibrarySortDirection;
}

export function nextLibrarySort(current: LibrarySort, by: LibrarySortKey) {
    if (current.by === by) {
        return {
            by,
            direction: current.direction === 'asc' ? 'desc' : 'asc',
        } satisfies LibrarySort;
    }
    return { by, direction: initialSortDirection(by) } satisfies LibrarySort;
}

export function librarySortOrder(sort: LibrarySort) {
    const order = { kind: 'kind', modified: 'updated', name: 'name', size: 'size' } as const;
    return { direction: sort.direction, order: order[sort.by] } satisfies Pick<
        ArtifactListInput,
        'direction' | 'order'
    >;
}

const naturalNames = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function sortLibraryFolders<F extends ArtifactFolderEntry>(
    folders: readonly F[],
    sort: LibrarySort
) {
    const sign = sort.direction === 'asc' ? 1 : -1;
    const byName = (a: F, b: F) => naturalNames.compare(a.name, b.name);
    const compare = {
        kind: byName,
        modified: (a: F, b: F) => a.updated_at.localeCompare(b.updated_at),
        name: byName,
        size: (a: F, b: F) => a.size_bytes - b.size_bytes,
    }[sort.by];
    return [...folders].sort((a, b) => sign * compare(a, b) || byName(a, b));
}

const storageKey = 'haus.artifacts.sort';
let sort: LibrarySort = readSort();
const listeners = new Set<() => void>();

export function useArtifactLibrarySort() {
    return React.useSyncExternalStore(subscribe, readArtifactLibrarySort, readArtifactLibrarySort);
}

export function readArtifactLibrarySort() {
    return sort;
}

export function setArtifactLibrarySort(next: LibrarySort) {
    sort = next;
    try {
        window.localStorage.setItem(storageKey, `${next.by}:${next.direction}`);
    } catch {
        return;
    } finally {
        for (const listener of listeners) {
            listener();
        }
    }
}

export function parseLibrarySort(value: string | null) {
    const [by, direction] = (value ?? '').split(':');
    const key = librarySortKeys.find((entry) => entry.id === by)?.id;
    return (
        key && (direction === 'asc' || direction === 'desc')
            ? { by: key, direction }
            : defaultLibrarySort
    ) satisfies LibrarySort;
}

function readSort() {
    try {
        return parseLibrarySort(window.localStorage.getItem(storageKey));
    } catch {
        return defaultLibrarySort;
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
