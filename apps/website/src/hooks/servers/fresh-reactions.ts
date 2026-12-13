import * as React from 'react';

export interface FreshReactionLedger {
    addPending: (messageId: string, emoji: string, nowMs: number) => void;
    dropPending: (messageId: string, emoji: string) => void;
    noteLive: (messageId: string, eventMs: number, nowMs: number) => void;
    observe: (messageId: string, keys: readonly string[], nowMs: number) => string[];
    pending: (messageId: string) => readonly string[];
    subscribe: (listener: () => void) => () => void;
}

export const liveEventMaxAgeMs = 30_000;
export const liveWindowMs = 8000;
export const pendingTtlMs = 15_000;

export function reactionKey(emoji: string, actorId: string) {
    return `${emoji}\u0000${actorId}`;
}

export function createFreshReactionLedger() {
    const baselines = new Map<string, ReadonlySet<string>>();
    const liveUntil = new Map<string, number>();
    const pendingAdds = new Map<string, Map<string, number>>();
    const pendingSnapshots = new Map<string, readonly string[]>();
    const listeners = new Set<() => void>();
    const empty: readonly string[] = [];

    const emit = (messageId: string) => {
        const adds = pendingAdds.get(messageId);
        if (adds && adds.size > 0) {
            pendingSnapshots.set(messageId, [...adds.keys()]);
        } else {
            pendingAdds.delete(messageId);
            pendingSnapshots.delete(messageId);
        }
        for (const listener of listeners) {
            listener();
        }
    };

    return {
        addPending: (messageId, emoji, nowMs) => {
            const adds = pendingAdds.get(messageId) ?? new Map<string, number>();
            adds.set(emoji, nowMs + pendingTtlMs);
            pendingAdds.set(messageId, adds);
            emit(messageId);
        },
        dropPending: (messageId, emoji) => {
            if (pendingAdds.get(messageId)?.delete(emoji)) {
                emit(messageId);
            }
        },
        noteLive: (messageId, eventMs, nowMs) => {
            if (nowMs - eventMs <= liveEventMaxAgeMs) {
                liveUntil.set(messageId, nowMs + liveWindowMs);
            }
        },
        observe: (messageId, keys, nowMs) => {
            const baseline = baselines.get(messageId);
            baselines.set(messageId, new Set(keys));
            if (!baseline) {
                return [];
            }
            const live = (liveUntil.get(messageId) ?? 0) > nowMs;
            const adds = pendingAdds.get(messageId);
            return keys.filter((key) => {
                const emoji = key.slice(0, key.indexOf('\u0000'));
                const pendingUntil = adds?.get(emoji) ?? 0;
                return !baseline.has(key) && (live || pendingUntil > nowMs);
            });
        },
        pending: (messageId) => pendingSnapshots.get(messageId) ?? empty,
        subscribe: (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
    } satisfies FreshReactionLedger;
}

export const freshReactions = createFreshReactionLedger();

export function usePendingOwnReactions(messageId: string) {
    return React.useSyncExternalStore(
        freshReactions.subscribe,
        () => freshReactions.pending(messageId),
        () => freshReactions.pending(messageId)
    );
}
