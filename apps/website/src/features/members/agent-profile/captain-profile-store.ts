import * as React from 'react';

export interface CaptainProfileTarget {
    agentId: string | null;
    open: boolean;
}

let target: CaptainProfileTarget = { agentId: null, open: false };
const listeners = new Set<() => void>();

export function openCaptainProfile(agentId: string) {
    setTarget({ agentId, open: true });
}

export function closeCaptainProfile() {
    setTarget({ ...target, open: false });
}

export function useCaptainProfileTarget() {
    return React.useSyncExternalStore(subscribe, snapshot, snapshot);
}

function setTarget(next: CaptainProfileTarget) {
    target = next;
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

function snapshot() {
    return target;
}
