import * as React from 'react';

const legacyStorageKey = 'haus.artifactPane.width';

export const artifactPaneWidthLimits = { default: 560, max: 880, min: 420 } as const;

let paneWidth: number = artifactPaneWidthLimits.default;
const listeners = new Set<() => void>();

if (typeof window !== 'undefined') {
    window.localStorage.removeItem(legacyStorageKey);
}

export function useArtifactPaneWidth() {
    const width = React.useSyncExternalStore(
        subscribe,
        () => paneWidth,
        () => artifactPaneWidthLimits.default
    );

    return { persistWidth, setWidth, width };
}

function setWidth(next: number) {
    paneWidth = clampWidth(next);
    for (const listener of listeners) {
        listener();
    }
}

function persistWidth(next: number) {
    setWidth(next);
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function clampWidth(width: number) {
    return Math.min(
        artifactPaneWidthLimits.max,
        Math.max(artifactPaneWidthLimits.min, Math.round(width))
    );
}
