import * as React from 'react';

export type ArtifactLibraryLayout = 'grid' | 'list';

const storageKey = 'haus.artifacts.layout';

let layout: ArtifactLibraryLayout = readLayout();
const listeners = new Set<() => void>();

export function useArtifactLibraryLayout() {
    return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function setArtifactLibraryLayout(next: ArtifactLibraryLayout) {
    layout = next;
    try {
        window.localStorage.setItem(storageKey, next);
    } catch {
        return;
    } finally {
        for (const listener of listeners) {
            listener();
        }
    }
}

function readLayout() {
    try {
        return (
            window.localStorage.getItem(storageKey) === 'grid' ? 'grid' : 'list'
        ) satisfies ArtifactLibraryLayout;
    } catch {
        return 'list' satisfies ArtifactLibraryLayout;
    }
}

function getSnapshot() {
    return layout;
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
