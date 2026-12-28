import * as React from 'react';
import type { ChatMessageEntity } from './chat-message-entities.ts';
import type { ChatMessageLayout } from './chat-message-layout.ts';
import { useMessageEntityFacts } from './use-message-entity-facts.ts';

const noIds: ReadonlySet<string> = new Set();

export function useAttachedWorkIds(entries: readonly ChatMessageLayout[]) {
    const attached = useMessageEntityFacts(entries, readAttachedWork);
    return React.useMemo(
        () => (attached.size === 0 ? noIds : new Set(attached.keys())),
        [attached]
    );
}

function readAttachedWork({ message, tasks }: ChatMessageEntity) {
    return message.claim || tasks.length > 0 ? true : undefined;
}
