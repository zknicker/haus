import type { Query, QueryCache, QueryClient, QueryKey } from '@tanstack/react-query';

export interface StartReconciliation {
    flush(): void;
    queue(filters: { exact: boolean; queryKey: QueryKey }): boolean;
    run(recover: () => void): void;
}

export const startSettleMs = 50;
export const startSettleMaxMs = 250;

export function createStartReconciliation(queryClient: QueryClient) {
    const marks = readStartMarks(queryClient);
    const queued = new Map<string, { exact: boolean; mark: number; queryKey: QueryKey }>();
    let running: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let firstQueuedAt = 0;

    const flush = () => {
        if (timer !== null) {
            clearTimeout(timer);
            timer = null;
        }
        const batch = [...queued.values()];
        queued.clear();
        for (const { exact, mark, queryKey } of batch) {
            const predates = (query: Query) => marks.predates(query, mark);
            void queryClient
                .cancelQueries({
                    exact,
                    predicate: (query) => predates(query) && query.state.fetchStatus !== 'idle',
                    queryKey,
                })
                .then(() =>
                    queryClient.invalidateQueries({
                        exact,
                        predicate: predates,
                        queryKey,
                        refetchType: 'active',
                    })
                );
        }
    };

    return {
        flush,
        queue: ({ exact, queryKey }) => {
            if (running === null) {
                return false;
            }
            queued.set(`${exact ? '=' : '^'}${JSON.stringify(queryKey)}`, {
                exact,
                mark: running,
                queryKey,
            });
            return true;
        },
        run: (recover) => {
            const mark = marks.mark();
            running = mark;
            try {
                recover();
            } finally {
                running = null;
            }
            if (queued.size === 0) {
                return;
            }
            const now = Date.now();
            if (timer === null) {
                firstQueuedAt = now;
            } else {
                clearTimeout(timer);
            }
            const wait = Math.min(
                startSettleMs,
                Math.max(0, firstQueuedAt + startSettleMaxMs - now)
            );
            timer = setTimeout(flush, wait);
        },
    } satisfies StartReconciliation;
}

export interface ReadStartMarks {
    mark(): number;
    predates(query: Query, mark: number): boolean;
}

const installed = new WeakMap<QueryClient, ReadStartMarks>();

export function readStartMarks(queryClient: QueryClient) {
    let marks = installed.get(queryClient);
    if (!marks) {
        marks = createReadStartMarks(queryClient.getQueryCache());
        installed.set(queryClient, marks);
    }
    return marks;
}

function createReadStartMarks(cache: QueryCache) {
    let epoch = 0;
    const fetchBegan = new WeakMap<Query, number>();
    const dataBegan = new WeakMap<Query, number>();
    cache.subscribe((event) => {
        if (event.type !== 'updated') {
            return;
        }
        const { action, query } = event;
        if (action.type === 'fetch') {
            if (!isFetchMore(action.meta)) {
                fetchBegan.set(query, epoch);
            }
        } else if (action.type === 'success' && !action.manual) {
            const began = fetchBegan.get(query);
            if (began !== undefined) {
                dataBegan.set(query, began);
            }
        }
    });
    return {
        mark: () => {
            epoch += 1;
            return epoch;
        },
        predates: (query, mark) => {
            const began = query.state.fetchStatus === 'idle' ? dataBegan : fetchBegan;
            return (began.get(query) ?? 0) < mark;
        },
    } satisfies ReadStartMarks;
}

function isFetchMore(meta: unknown) {
    return typeof meta === 'object' && meta !== null && 'fetchMore' in meta;
}
