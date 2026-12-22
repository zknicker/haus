import type { RealtimeChanges } from '@haus/api/realtime-changes';
import { matchQuery, type Query, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { readMarks } from './read-marks.ts';

export interface StartedStream {
    serverId: string;
    stream: string;
}

export interface StartReconciliation {
    flush(): void;
    queue(filters: { exact: boolean; queryKey: QueryKey }): boolean;
    run(started: StartedStream, recover: () => void): void;
}

interface OwnedRead extends StartedStream {
    exact: boolean;
    mark: number;
    queryKey: QueryKey;
}

export const startSettleMs = 50;
export const startSettleMaxMs = 250;

export function createStartReconciliation(
    queryClient: QueryClient,
    readChanges: (serverId: string) => Promise<RealtimeChanges>
) {
    const cache = queryClient.getQueryCache();
    const marks = readMarks(queryClient);
    const queued = new Map<string, OwnedRead>();
    let running: (StartedStream & { mark: number }) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let firstQueuedAt = 0;

    const owns = (read: OwnedRead, query: Query) =>
        marks.predates(query, read.mark) && matchQuery(read, query);

    const changesFor = async (reads: readonly OwnedRead[]) => {
        const serverIds = new Set(
            reads
                .filter((read) => cache.getAll().some((q) => marks.marked(q) && owns(read, q)))
                .map((read) => read.serverId)
        );
        const changes = new Map<string, RealtimeChanges>();
        await Promise.all(
            [...serverIds].map(async (serverId) => {
                try {
                    changes.set(serverId, await readChanges(serverId));
                } catch (error) {
                    console.warn('[haus] Could not read what changed; reading it all', error);
                }
            })
        );
        return changes;
    };

    const reconcile = async (reads: readonly OwnedRead[]) => {
        const changes = await changesFor(reads);
        const missed = new Set(
            cache
                .getAll()
                .filter((query) =>
                    reads.some(
                        (read) =>
                            owns(read, query) &&
                            !marks.current(query, read.stream, changes.get(read.serverId))
                    )
                )
        );
        await queryClient.cancelQueries({
            predicate: (query) => missed.has(query) && query.state.fetchStatus !== 'idle',
        });
        await queryClient.invalidateQueries({
            predicate: (query) => missed.has(query),
            refetchType: 'active',
        });
    };

    const flush = () => {
        if (timer !== null) {
            clearTimeout(timer);
            timer = null;
        }
        const reads = [...queued.values()];
        queued.clear();
        if (reads.length > 0) {
            void reconcile(reads);
        }
    };

    return {
        flush,
        queue: ({ exact, queryKey }) => {
            if (running === null) {
                return false;
            }
            const { serverId, stream } = running;
            queued.set(JSON.stringify([serverId, stream, exact, queryKey]), {
                ...running,
                exact,
                queryKey,
            });
            return true;
        },
        run: (started, recover) => {
            running = { ...started, mark: marks.mark() };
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
