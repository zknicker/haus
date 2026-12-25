import * as React from 'react';
import { newBrowserViewId } from '../../lib/desktop-browser.ts';
import { usePaneFrameId } from '../desktop-panes/pane-presence.ts';

export type HeldBrowserViews = ReadonlyMap<string, string>;

const viewIds = new Map<string, string>();
const listeners = new Set<() => void>();
let held: HeldBrowserViews = new Map();

export function heldBrowserViewId(frameId: string, place: string) {
    const key = `${frameId} ${place}`;
    const known = viewIds.get(key);
    if (known) {
        return known;
    }
    const viewId = newBrowserViewId();
    viewIds.set(key, viewId);
    return viewId;
}

export function useHeldBrowserViewId(place: string) {
    return heldBrowserViewId(usePaneFrameId(), place);
}

export function useHoldBrowserViews(places: readonly string[]) {
    const frameId = usePaneFrameId();
    const key = places.join('\n');
    React.useEffect(() => {
        const ids =
            key === '' ? [] : key.split('\n').map((place) => heldBrowserViewId(frameId, place));
        publish(new Map([...held, ...ids.map((id) => [id, frameId] as const)]));
        return () => publish(new Map([...held].filter(([id]) => !ids.includes(id))));
    }, [frameId, key]);
}

export function heldBrowserViews() {
    return held;
}

export function useHeldBrowserViews() {
    return React.useSyncExternalStore(subscribe, heldBrowserViews, heldBrowserViews);
}

function publish(next: HeldBrowserViews) {
    held = next;
    for (const listener of listeners) {
        listener();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
