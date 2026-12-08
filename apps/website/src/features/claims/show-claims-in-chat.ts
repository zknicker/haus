import * as React from 'react';
import type { ClaimOrigin } from './claim-presentation.ts';

const storageKey = 'haus.chat.showClaims';

let showClaims = readShowClaimsInChat();
const listeners = new Set<() => void>();

export function useShowClaimsInChat(): boolean {
    return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function setShowClaimsInChat(next: boolean) {
    showClaims = next;

    if (typeof window !== 'undefined') {
        window.localStorage.setItem(storageKey, next ? 'on' : 'off');
    }

    for (const listener of listeners) {
        listener();
    }
}

export function readShowClaimsInChat(
    storage: Pick<Storage, 'getItem'> | undefined = typeof window === 'undefined'
        ? undefined
        : window.localStorage
): boolean {
    return storage?.getItem(storageKey) === 'on';
}

export function claimVisibleInChat(origin: ClaimOrigin, showClaimsInChat: boolean): boolean {
    return showClaimsInChat || origin !== 'claimed';
}

export const showClaimsInChatStorageKey = storageKey;

function getSnapshot() {
    return showClaims;
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
