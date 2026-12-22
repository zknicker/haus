import type { MessageCreatedEvent } from '@haus/api';
import { type Query, type QueryClient, type QueryKey, useQueryClient } from '@tanstack/react-query';
import {
    chatMessageQueryKey,
    isChatMessageEntityOf,
} from '../hooks/servers/chat-message-entities.ts';
import { hausTrpc } from './haus-server.tsx';
import { createStartReconciliation, type StartedStream } from './start-reconciliation.ts';
import { transcriptListInput } from './transcript-list-key.ts';
import { type ChatScope, type HausClient, TranscriptListReads } from './transcript-list-reads.ts';

export type { ChatScope } from './transcript-list-reads.ts';

export interface MessageTarget extends ChatScope {
    messageId: string;
}

export interface TargetedReadCoalescer {
    flushInvalidations(): void;
    invalidate(filters: { exact?: boolean; queryKey: QueryKey }): void;
    readonly lists: TranscriptListReads;
    noteMessageAnnotated(target: MessageTarget): void;
    noteMessageCreated(event: Pick<MessageCreatedEvent, 'chatId' | 'sequence' | 'serverId'>): void;
    onChatPurged(listener: (scope: ChatScope) => void): () => void;
    purgeChat(scope: ChatScope): Promise<void>;
    purgeServer(scope: { serverId: string }): Promise<void>;
    reconcileStart(started: StartedStream, recover: () => void): void;
    recoverTranscriptLists(scope: { chatIds?: readonly string[]; serverId: string }): void;
    requestTail(scope: ChatScope & { sequence: number }): void;
}

export interface TargetedReadCoalescerOptions {
    client: HausClient;
    queryClient: QueryClient;
    scheduleFrame?: (flush: () => void) => void;
}

const coalescers = new WeakMap<QueryClient, TargetedReadCoalescer>();
const clients = new WeakMap<QueryClient, HausClient>();
const purgeListeners = new WeakMap<QueryClient, Set<(scope: ChatScope) => void>>();

export function targetedReadCoalescer(queryClient: QueryClient, client: HausClient) {
    clients.set(queryClient, client);
    let coalescer = coalescers.get(queryClient);
    if (!coalescer) {
        coalescer = createTargetedReadCoalescer({ client, queryClient });
        coalescers.set(queryClient, coalescer);
    }
    return coalescer;
}

export function useTargetedReadCoalescer() {
    const queryClient = useQueryClient();
    const { client } = hausTrpc.useUtils();
    return targetedReadCoalescer(queryClient, client);
}

export function createTargetedReadCoalescer({
    client,
    queryClient,
    scheduleFrame = scheduleNextFrame,
}: TargetedReadCoalescerOptions) {
    const lists = new TranscriptListReads(queryClient, () => clients.get(queryClient) ?? client);
    const starts = createStartReconciliation(queryClient, (serverId) =>
        (clients.get(queryClient) ?? client).server.changes.query({ serverId })
    );
    const queued = new Map<string, { exact: boolean; queryKey: QueryKey }>();
    let scheduled = false;

    const rereadFirstLoads = (filters: { exact: boolean; queryKey: QueryKey }) => {
        const loading = queryClient
            .getQueryCache()
            .findAll({ ...filters, fetchStatus: 'fetching' })
            .filter((query) => query.state.data === undefined);
        for (const query of loading) {
            void query.promise?.then(
                () => invalidate({ exact: true, queryKey: query.queryKey }),
                () => undefined
            );
        }
    };
    const flushInvalidations = () => {
        scheduled = false;
        const batch = [...queued.values()];
        queued.clear();
        for (const { exact, queryKey } of batch) {
            rereadFirstLoads({ exact, queryKey });
            void queryClient.invalidateQueries({ exact, queryKey, refetchType: 'active' });
        }
        starts.flush();
    };
    const invalidate = ({ exact = false, queryKey }: { exact?: boolean; queryKey: QueryKey }) => {
        if (starts.queue({ exact, queryKey })) {
            return;
        }
        queued.set(`${exact ? '=' : '^'}${JSON.stringify(queryKey)}`, { exact, queryKey });
        if (!scheduled) {
            scheduled = true;
            scheduleFrame(flushInvalidations);
        }
    };
    const invalidateEach = (queries: readonly Query[]) => {
        for (const query of queries) {
            invalidate({ exact: true, queryKey: query.queryKey });
        }
    };
    const noteMessageAnnotated = (target: MessageTarget) => {
        lists.noteDirty(target, target.messageId);
        const queryKey = chatMessageQueryKey(target.serverId, target.chatId, target.messageId);
        void queryClient
            .cancelQueries({ exact: true, queryKey })
            .then(() => invalidate({ exact: true, queryKey }));
    };
    const purge = async (scope: { chatId?: string; serverId: string }) => {
        lists.abort(scope);
        const purgedLists = new Set(lists.lists(scope));
        const filters = {
            predicate: (query: Query) =>
                purgedLists.has(query) || isChatMessageEntityOf(query, scope),
        };
        await queryClient.cancelQueries(filters);
        queryClient.removeQueries(filters);
    };

    return {
        flushInvalidations,
        invalidate,
        lists,
        noteMessageAnnotated,
        noteMessageCreated: (event) => lists.requestTail(event, event.sequence),
        onChatPurged: (listener) => subscribeChatPurges(queryClient, listener),
        purgeChat: async (scope) => {
            await purge(scope);
            for (const listener of purgeListeners.get(queryClient) ?? []) {
                listener(scope);
            }
        },
        purgeServer: (scope) => purge(scope),
        reconcileStart: (started, recover) => starts.run(started, recover),
        recoverTranscriptLists: ({ chatIds, serverId }) => {
            invalidateEach(
                lists
                    .lists({ serverId })
                    .filter(
                        (query) =>
                            chatIds === undefined ||
                            chatIds.includes(transcriptListInput(query)?.chatId ?? '')
                    )
            );
        },
        requestTail: ({ sequence, ...scope }) => lists.requestTail(scope, sequence),
    } satisfies TargetedReadCoalescer;
}

export function subscribeChatPurges(
    queryClient: QueryClient,
    listener: (scope: ChatScope) => void
) {
    let listeners = purgeListeners.get(queryClient);
    if (!listeners) {
        listeners = new Set();
        purgeListeners.set(queryClient, listeners);
    }
    listeners.add(listener);
    return (() => {
        listeners.delete(listener);
    }) satisfies () => void;
}

function scheduleNextFrame(flush: () => void) {
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => flush());
    } else {
        queueMicrotask(flush);
    }
}
