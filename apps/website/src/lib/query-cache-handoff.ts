import {
    type DehydratedState,
    defaultShouldDehydrateQuery,
    dehydrate,
    hydrate,
    type Query,
    type QueryClient,
} from '@tanstack/react-query';
import * as React from 'react';
import { getDesktopBridge } from './desktop-bridge.ts';

export interface QueryCacheHandoff {
    state: DehydratedState;
    userId: string;
}

export const maxHandoffBytes = 4 * 1024 * 1024;

const unsharedProcedures: readonly (readonly string[])[] = [
    ['agent', 'executionJournal'],
    ['computer', 'login'],
    ['invitation'],
    ['modelConnections', 'signIn'],
];

export function isShareableQuery(query: Query) {
    const path = trpcPath(query.queryKey);
    return (
        path !== null &&
        defaultShouldDehydrateQuery(query) &&
        (query.options as { refetchOnMount?: unknown }).refetchOnMount !== false &&
        !unsharedProcedures.some((prefix) => prefix.every((part, index) => path[index] === part))
    );
}

export function packQueryCacheHandoff(
    client: QueryClient,
    userId: string | null,
    maxBytes = maxHandoffBytes
) {
    if (!userId) {
        return null;
    }
    const state = dehydrate(client, {
        shouldDehydrateMutation: () => false,
        shouldDehydrateQuery: isShareableQuery,
    });
    return (
        estimatedBytes(state) <= maxBytes ? { state, userId } : null
    ) satisfies QueryCacheHandoff | null;
}

export function hydrateQueryCacheHandoff(
    client: QueryClient,
    handoff: QueryCacheHandoff | null,
    userId: string | null
) {
    if (!(handoff && userId && handoff.userId === userId)) {
        return false;
    }
    hydrate(client, handoff.state);
    void client.invalidateQueries({ refetchType: 'none' });
    return true;
}

export function parseQueryCacheHandoff(value: unknown) {
    if (!(value && typeof value === 'object' && 'userId' in value && 'state' in value)) {
        return null;
    }
    const { state, userId } = value as { state: unknown; userId: unknown };
    const valid =
        typeof userId === 'string' &&
        state !== null &&
        typeof state === 'object' &&
        Array.isArray((state as DehydratedState).queries) &&
        Array.isArray((state as DehydratedState).mutations);
    return (
        valid ? { state: state as DehydratedState, userId } : null
    ) satisfies QueryCacheHandoff | null;
}

let claimed: QueryCacheHandoff | null | undefined;

export function hydrateClaimedQueryCache(client: QueryClient, userId: string | null) {
    if (claimed === undefined) {
        try {
            claimed = parseQueryCacheHandoff(getDesktopBridge()?.queryCacheClaim?.() ?? null);
        } catch (error) {
            console.warn('[Haus] Could not claim the opener query cache.', error);
            claimed = null;
        }
    }
    hydrateQueryCacheHandoff(client, claimed, userId);
}

export function useQueryCacheOffer(client: QueryClient, userId: string | null) {
    React.useEffect(
        () =>
            getDesktopBridge()?.onQueryCacheRequest?.(() => packQueryCacheHandoff(client, userId)),
        [client, userId]
    );
}

function trpcPath(queryKey: readonly unknown[]) {
    const [path, meta] = queryKey;
    const isTrpc =
        queryKey.length === 2 &&
        Array.isArray(path) &&
        path.every((part) => typeof part === 'string') &&
        meta !== null &&
        typeof meta === 'object' &&
        'type' in meta;
    return (isTrpc ? (path as string[]) : null) satisfies readonly string[] | null;
}

function estimatedBytes(state: DehydratedState) {
    try {
        return JSON.stringify(state).length;
    } catch {
        return Number.POSITIVE_INFINITY;
    }
}
