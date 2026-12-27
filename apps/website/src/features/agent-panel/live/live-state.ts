import type { LiveActivity } from '@haus/api';
import * as React from 'react';
export interface LiveTarget {
    serverId: string;
    agentId: string;
    computerId: string;
    name: string;
    surface: LiveActivity['surface'];
    desktop: boolean;
    preview?: boolean;
    phase: LiveActivity['phase'];
}
interface Panel {
    target: LiveTarget;
    key: string;
    opened: boolean;
}
const shared = new Set<string>();
export function setBrowserOpen(key: string, opened: boolean) {
    if (opened) {
        shared.add(key);
        setLiveOpen(key, false);
    } else {
        shared.delete(key);
    }
    emit();
}
export function useBrowserOpen(key: string) {
    return React.useSyncExternalStore(
        subscribe,
        () => shared.has(key),
        () => false
    );
}
const panels = new Map<string, Panel>();
const listeners = new Set<() => void>();
function subscribe(notify: () => void) {
    listeners.add(notify);
    return () => {
        listeners.delete(notify);
    };
}
function emit() {
    for (const notify of listeners) {
        notify();
    }
}
export function setLiveTarget(key: string, target: LiveTarget | null, canPreview = false) {
    const previous = panels.get(key);
    if (target) {
        const keep =
            previous?.target.computerId === target.computerId &&
            previous.target.agentId === target.agentId &&
            previous.target.serverId === target.serverId;
        const preview =
            canPreview &&
            target.surface === 'browser' &&
            ((target.phase === 'request' && (!keep || previous.target.phase !== 'request')) ||
                (target.preview && target.phase === 'work'));
        if (preview) {
            shared.delete(key);
        }
        panels.set(key, { target, key, opened: preview || (keep && previous.opened) });
    } else if (!panels.delete(key)) {
        return;
    }
    emit();
}
export function setLiveOpen(key: string, opened: boolean) {
    const previous = panels.get(key);
    if (!previous || previous.opened === opened) {
        return;
    }
    if (opened) {
        shared.delete(key);
    }
    panels.set(key, { ...previous, opened });
    emit();
}
export function useLivePanel(key: string) {
    return React.useSyncExternalStore(
        subscribe,
        () => panels.get(key),
        () => undefined
    );
}
