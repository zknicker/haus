import {
    type InfiniteData,
    partialMatchKey,
    type Query,
    type QueryClient,
    type QueryKey,
    useQueryClient,
} from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import type { InferQueryLikeData, InferQueryLikeInput } from '@trpc/react-query/shared';
import * as React from 'react';
import { saveRefusal } from './save-refusal.ts';
import { type TargetedReadCoalescer, useTargetedReadCoalescer } from './targeted-read-coalescer.ts';
import { useInlineFailure } from './use-inline-failure.ts';

export interface Shown {
    change: (data: unknown, queryKey: QueryKey) => unknown;
    queryKey: QueryKey;
}

export interface InstantWrite<Answer> {
    field: string;
    record: string;
    saved?: (answer: Answer) => readonly Shown[];
    send: (expectedVersion: number) => Promise<Answer>;
    shows: readonly Shown[];
    version?: { expected: number; of: (answer: Answer) => number };
}

export type InstantWriteOutcome<Answer> =
    | { answer: Answer; saved: true }
    | { error: Error | null; saved: false };

export type InstantWriteFailure = 'inline' | ((error: Error) => void);

type AnyRead = Parameters<typeof getQueryKey>[0];

type Change<Read extends AnyRead> = (
    data: InferQueryLikeData<Read>,
    input: InferQueryLikeInput<Read>
) => InferQueryLikeData<Read>;

const readKey = getQueryKey as (
    read: AnyRead,
    input: unknown,
    type: 'infinite' | 'query'
) => QueryKey;

export function shown<Read extends AnyRead>(
    read: Read,
    input: Partial<InferQueryLikeInput<Read>> | undefined,
    change: Change<Read>
) {
    return {
        change: (data, [, asked]) =>
            change(
                data as InferQueryLikeData<Read>,
                (asked as { input: InferQueryLikeInput<Read> }).input
            ),
        queryKey: readKey(read, input, 'query'),
    } satisfies Shown;
}

export function shownPages<Read extends AnyRead>(
    read: Read,
    input: Partial<InferQueryLikeInput<Read>> | undefined,
    change: Change<Read>
) {
    const page = shown(read, input, change);
    return {
        change: (data, queryKey) => {
            const loaded = data as InfiniteData<unknown>;
            const pages = loaded.pages.map((current) => page.change(current, queryKey));
            return pages.some((next, index) => next !== loaded.pages[index])
                ? { ...loaded, pages }
                : loaded;
        },
        queryKey: readKey(read, input, 'infinite'),
    } satisfies Shown;
}

export function useInstantWrite(failure: InstantWriteFailure) {
    const queryClient = useQueryClient();
    const coalescer = useTargetedReadCoalescer();
    const { error, fail, reset } = useInlineFailure();
    const write = React.useCallback(
        <Answer>(request: InstantWrite<Answer>) => {
            reset();
            return instantWrites(queryClient, coalescer).write(
                request,
                failure === 'inline' ? fail : failure
            );
        },
        [coalescer, fail, failure, queryClient, reset]
    );
    return { error, reset, write };
}

export function changeItem<Item>(
    items: Item[],
    matches: (item: Item) => boolean,
    change: (item: Item) => Item
) {
    return items.some(matches) ? items.map((item) => (matches(item) ? change(item) : item)) : items;
}

export function removeItem<Item>(items: Item[], matches: (item: Item) => boolean) {
    return items.some(matches) ? items.filter((item) => !matches(item)) : items;
}

export async function savedOrThrow<Answer>(outcome: Promise<InstantWriteOutcome<Answer>>) {
    const result = await outcome;
    if (!result.saved && result.error) {
        throw result.error;
    }
}

type Invalidate = Pick<TargetedReadCoalescer, 'invalidate'>;

interface Lane {
    version: number;
    waiting: Map<string, { replaced: () => void; run: () => Promise<void> }>;
}

const installed = new WeakMap<QueryClient, ReturnType<typeof createInstantWrites>>();

export function instantWrites(queryClient: QueryClient, coalescer: Invalidate) {
    let writes = installed.get(queryClient);
    if (!writes) {
        writes = createInstantWrites(queryClient, coalescer);
        installed.set(queryClient, writes);
    }
    return writes;
}

function createInstantWrites(queryClient: QueryClient, coalescer: Invalidate) {
    const layers = createPendingLayers(queryClient);
    const lanes = new Map<string, Lane>();

    const refresh = (queries: readonly Query[]) => {
        for (const { queryKey } of queries) {
            void queryClient
                .cancelQueries({ exact: true, queryKey })
                .then(() => coalescer.invalidate({ exact: true, queryKey }));
        }
    };
    const drain = async (record: string, lane: Lane) => {
        try {
            for (const [field, next] of lane.waiting) {
                lane.waiting.delete(field);
                await next.run();
            }
        } finally {
            lanes.delete(record);
        }
    };

    return {
        write: <Answer>(request: InstantWrite<Answer>, failed: (error: Error) => void) => {
            const { field, record, shows } = request;
            const key = JSON.stringify([record, field]);
            const { promise, resolve } = Promise.withResolvers<InstantWriteOutcome<Answer>>();
            const open = lanes.get(record);
            const lane: Lane = open ?? { version: 0, waiting: new Map() };
            const run = async () => {
                const sent = await queryClient
                    .getMutationCache()
                    .build(queryClient, {
                        mutationFn: () =>
                            request.send(Math.max(request.version?.expected ?? 0, lane.version)),
                    })
                    .execute(undefined)
                    .then(
                        (answer) => ({ answer, saved: true }) as const,
                        (error: Error) => ({ error: saveRefusal(error), saved: false }) as const
                    );
                const isLatest = layers.shows(key, shows);
                const changed = isLatest ? layers.changedBy(shows) : [];
                if (sent.saved) {
                    lane.version = request.version?.of(sent.answer) ?? lane.version;
                    layers.accept(request.saved?.(sent.answer) ?? shows);
                }
                if (isLatest) {
                    layers.drop(key);
                    refresh(changed);
                }
                if (sent.saved) {
                    resolve(sent);
                    return;
                }
                if (isLatest) {
                    failed(sent.error);
                }
                resolve({ error: isLatest ? sent.error : null, saved: false });
            };

            lane.waiting.get(field)?.replaced();
            lane.waiting.delete(field);
            lane.waiting.set(field, {
                replaced: () => resolve({ error: null, saved: false }),
                run,
            });
            layers.put(key, shows);
            if (!open) {
                lanes.set(record, lane);
                void drain(record, lane);
            }
            return promise;
        },
    };
}

function createPendingLayers(queryClient: QueryClient) {
    const cache = queryClient.getQueryCache();
    const answers = new WeakMap<Query, unknown>();
    const layers = new Map<string, readonly Shown[]>();
    let painting = false;

    const answerOf = (query: Query) => (answers.has(query) ? answers.get(query) : query.state.data);
    const paint = (query: Query, answer: unknown) => {
        const over = matching(query, [...layers.values()].flat());
        if (over.length > 0) {
            answers.set(query, answer);
        } else {
            answers.delete(query);
        }
        const next = apply(over, answer, query);
        if (next === query.state.data) {
            return;
        }
        const { dataUpdatedAt, isInvalidated } = query.state;
        painting = true;
        query.setData(next, { manual: true, updatedAt: dataUpdatedAt });
        painting = false;
        if (isInvalidated) {
            query.invalidate();
        }
    };
    const loaded = (shows: readonly Shown[]) =>
        cache
            .getAll()
            .filter((query) => query.state.data !== undefined && matching(query, shows).length > 0);

    cache.subscribe((event) => {
        const answered = event.type === 'updated' && event.action.type === 'success';
        if (answered && layers.size > 0 && !painting) {
            paint(event.query, event.query.state.data);
        }
    });

    return {
        accept: (shows: readonly Shown[]) => {
            for (const query of loaded(shows)) {
                paint(query, apply(matching(query, shows), answerOf(query), query));
            }
        },
        changedBy: (shows: readonly Shown[]) =>
            cache.getAll().filter((query) => {
                const over = matching(query, shows);
                const answer = answerOf(query);
                return answer === undefined
                    ? over.length > 0 && query.state.fetchStatus !== 'idle'
                    : apply(over, answer, query) !== answer;
            }),
        drop: (key: string) => {
            const shows = layers.get(key) ?? [];
            layers.delete(key);
            for (const query of loaded(shows)) {
                paint(query, answerOf(query));
            }
        },
        put: (key: string, shows: readonly Shown[]) => {
            const replaced = layers.get(key) ?? [];
            layers.delete(key);
            layers.set(key, shows);
            for (const query of loaded([...replaced, ...shows])) {
                paint(query, answerOf(query));
            }
        },
        shows: (key: string, shows: readonly Shown[]) => layers.get(key) === shows,
    };
}

function matching(query: Query, shows: readonly Shown[]) {
    return shows.filter(({ queryKey }) => partialMatchKey(query.queryKey, queryKey));
}

function apply(shows: readonly Shown[], data: unknown, { queryKey }: Query) {
    return shows.reduce((current, { change }) => change(current, queryKey), data);
}
