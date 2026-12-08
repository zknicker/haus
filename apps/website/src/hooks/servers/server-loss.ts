import { type Query, type QueryClient, type QueryKey, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import type { TargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';

export async function runServerLoss({
    coalescer,
    queryClient,
    serverId,
}: {
    coalescer: Pick<TargetedReadCoalescer, 'purgeServer'>;
    queryClient: QueryClient;
    serverId: string;
}) {
    if (!markServerLost(queryClient, serverId)) {
        return;
    }
    await coalescer.purgeServer({ serverId });
    await dropQueries(queryClient, (query) => isServerScopedQuery(query, serverId));
    await queryClient.invalidateQueries({ queryKey: [['server', 'list']] });
}

async function dropQueries(queryClient: QueryClient, matches: (query: Query) => boolean) {
    const dropped = new Set(queryClient.getQueryCache().findAll({ predicate: matches }));
    const predicate = (query: Query) => dropped.has(query);
    await queryClient.cancelQueries({ predicate });
    await queryClient.resetQueries({
        predicate: (query) => predicate(query) && query.getObserversCount() > 0,
    });
    queryClient.removeQueries({
        predicate: (query) => predicate(query) && query.getObserversCount() === 0,
    });
}

export async function runChatLoss({
    chatId,
    coalescer,
    queryClient,
    serverId,
}: {
    chatId: string;
    coalescer: Pick<TargetedReadCoalescer, 'purgeChat'>;
    queryClient: QueryClient;
    serverId: string;
}) {
    await coalescer.purgeChat({ chatId, serverId });
    await dropQueries(queryClient, (query) => {
        const input = (query.queryKey[1] as { input?: Record<string, unknown> } | undefined)?.input;
        return input?.serverId === serverId && input.chatId === chatId;
    });
}

export function useServerLoss(): (serverId: string) => void {
    const queryClient = useQueryClient();
    const coalescer = useTargetedReadCoalescer();
    return React.useCallback(
        (serverId: string) => {
            void runServerLoss({ coalescer, queryClient, serverId });
        },
        [coalescer, queryClient]
    );
}

export function useServerStreamsOpen(serverId: string | undefined): boolean {
    const queryClient = useQueryClient();
    const store = lossStore(queryClient);
    return React.useSyncExternalStore(
        store.subscribe,
        () => serverId === undefined || !store.lost.has(serverId),
        () => true
    );
}

export function forgiveRelistedServers(
    queryClient: QueryClient,
    listedServerIds: readonly string[],
    listedAt: number
) {
    const store = lossStore(queryClient);
    let changed = false;
    for (const serverId of listedServerIds) {
        const lostAt = store.lost.get(serverId);
        if (lostAt !== undefined && listedAt > lostAt) {
            store.lost.delete(serverId);
            changed = true;
        }
    }
    if (changed) {
        store.emit();
    }
}

export const globalReadNamespaces = ['dev', 'push', 'session'] as const;
export const globalReads = ['server.list'] as const;

export function isServerScopedQuery(
    query: { queryKey: QueryKey; state: { data?: unknown } },
    serverId: string
) {
    const [path, options] = query.queryKey as [unknown, unknown];
    if (!(Array.isArray(path) && path.every((part) => typeof part === 'string'))) {
        return query.queryKey.includes(serverId);
    }
    const name = path.join('.');
    if (
        (globalReads as readonly string[]).includes(name) ||
        (globalReadNamespaces as readonly string[]).includes(path[0] ?? '')
    ) {
        return false;
    }
    if (name === 'server.bySlug') {
        return (query.state.data as { id?: unknown } | undefined)?.id === serverId;
    }
    const input = (options as { input?: { serverId?: unknown } } | undefined)?.input;
    return input?.serverId === serverId;
}

interface LossStore {
    emit(): void;
    lost: Map<string, number>;
    subscribe(listener: () => void): () => void;
}

const stores = new WeakMap<QueryClient, LossStore>();

function markServerLost(queryClient: QueryClient, serverId: string): boolean {
    const store = lossStore(queryClient);
    if (store.lost.has(serverId)) {
        return false;
    }
    store.lost.set(serverId, Date.now());
    store.emit();
    return true;
}

function lossStore(queryClient: QueryClient): LossStore {
    let store = stores.get(queryClient);
    if (!store) {
        const listeners = new Set<() => void>();
        store = {
            emit: () => {
                for (const listener of listeners) {
                    listener();
                }
            },
            lost: new Map(),
            subscribe: (listener) => {
                listeners.add(listener);
                return () => {
                    listeners.delete(listener);
                };
            },
        };
        stores.set(queryClient, store);
    }
    return store;
}
