import type { DefaultOptions, Query } from '@tanstack/react-query';
import { shouldRetryQuery } from './query-retry.ts';

const THIRTY_SECONDS_MS = 30_000;
const FIVE_MINUTES_MS = 5 * 60_000;
const THIRTY_MINUTES_MS = 30 * 60_000;

export const focusStaleWindowMs = 3 * 60_000;

// WARNING: Never set `refetchOnMount: false` on a query that unmounts with navigation; events invalidate inactive queries without refetching them.
const stableQueryPolicy = {
    gcTime: THIRTY_MINUTES_MS,
} as const;

export const queryPolicy = {
    localConfig: {
        ...stableQueryPolicy,
        staleTime: FIVE_MINUTES_MS,
    },
    computerSnapshot: {
        ...stableQueryPolicy,
        staleTime: THIRTY_SECONDS_MS,
    },
    syncedSnapshot: {
        ...stableQueryPolicy,
        staleTime: THIRTY_SECONDS_MS,
    },
    volatileState: {
        refetchOnMount: false,
        staleTime: 0,
    },
} as const;

export const queryClientDefaultOptions = {
    queries: {
        refetchOnReconnect: false,
        refetchOnWindowFocus: refetchesOnFocus,
        retry: shouldRetryQuery,
        staleTime: THIRTY_SECONDS_MS,
    },
} satisfies DefaultOptions;

export function refetchesOnFocus(query: Pick<Query, 'queryKey' | 'state'>, now = Date.now()) {
    const [path] = query.queryKey;
    if (!(Array.isArray(path) && path.every((part) => typeof part === 'string'))) {
        return false;
    }
    return now - query.state.dataUpdatedAt > focusStaleWindowMs;
}
