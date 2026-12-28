import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import {
    type ChatMessageEntity,
    type ChatMessageEntry,
    chatMessageQueryInput,
    readChatMessageEntity,
} from './chat-message-entities.ts';
import type { ChatMessageLayout } from './chat-message-layout.ts';

export function useMessageEntityFacts<Fact>(
    entries: readonly ChatMessageLayout[],
    readFact: (entity: ChatMessageEntity) => Fact | undefined
) {
    const queryClient = useQueryClient();
    const store = React.useMemo(
        () => createFactStore(queryClient, entries, readFact),
        [entries, queryClient, readFact]
    );
    return React.useSyncExternalStore(store.subscribe, store.read, store.read);
}

function createFactStore<Fact>(
    queryClient: QueryClient,
    entries: readonly ChatMessageLayout[],
    readFact: (entity: ChatMessageEntity) => Fact | undefined
) {
    const factOf = (entry: ChatMessageEntry | undefined) => (entry ? readFact(entry) : undefined);
    const byKey = new Map(entries.map((entry) => [entityKey(entry), entry]));
    const facts = new Map<string, Fact>();
    for (const entry of entries) {
        const fact = factOf(
            readChatMessageEntity(queryClient, entry.serverId, entry.chatId, entry.id)
        );
        if (fact !== undefined) {
            facts.set(entry.id, fact);
        }
    }
    let snapshot: ReadonlyMap<string, Fact> = new Map(facts);

    return {
        read: () => snapshot,
        subscribe: (notify: () => void) =>
            queryClient.getQueryCache().subscribe((event) => {
                const input = event.type === 'removed' ? null : chatMessageQueryInput(event.query);
                const entry = input ? byKey.get(entityKey(input)) : undefined;
                const data = event.query.state.data as ChatMessageEntry | undefined;
                if (!entry || data === undefined) {
                    return;
                }
                const fact = factOf(data);
                if (fact === facts.get(entry.id)) {
                    return;
                }
                if (fact === undefined) {
                    facts.delete(entry.id);
                } else {
                    facts.set(entry.id, fact);
                }
                snapshot = new Map(facts);
                notify();
            }),
    };
}

function entityKey(target: { chatId: string; id?: string; messageId?: string; serverId: string }) {
    return `${target.serverId}\u0000${target.chatId}\u0000${target.messageId ?? target.id}`;
}
