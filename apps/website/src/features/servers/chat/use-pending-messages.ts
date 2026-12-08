import type { AttachmentMetadata, ChatMessageReply } from '@haus/api';
import * as React from 'react';

export interface PendingChatAttachment extends AttachmentMetadata {
    file: File;
}

export interface PendingChatMessage {
    attachments: readonly PendingChatAttachment[];
    content: string;
    createdAt: string | null;
    messageId: string | null;
    nonce: string;
    reply?: ChatMessageReply | null;
    submittedAt: string;
}

const pendingByChat = new Map<string, readonly PendingChatMessage[]>();
const listeners = new Set<() => void>();
const noPendingMessages: readonly PendingChatMessage[] = [];

export function usePendingChatMessages(
    chatId: string,
    delivered: readonly { id: string; nonce: string }[] | undefined
) {
    const pending = React.useSyncExternalStore(
        subscribe,
        () => readPendingChatMessages(chatId),
        () => noPendingMessages
    );
    const deliveredIds = React.useMemo(
        () => new Set(delivered?.flatMap((message) => [message.id, message.nonce]) ?? []),
        [delivered]
    );

    React.useEffect(() => {
        if (pending.length === 0) {
            return;
        }

        dropDeliveredPendingChatMessages(chatId, deliveredIds);
    }, [chatId, deliveredIds, pending]);

    return React.useMemo(
        () => visiblePendingChatMessages(pending, deliveredIds),
        [deliveredIds, pending]
    );
}

export function readPendingChatMessages(chatId: string): readonly PendingChatMessage[] {
    return pendingByChat.get(chatId) ?? noPendingMessages;
}

export function addPendingChatMessage(
    chatId: string,
    message: Omit<PendingChatMessage, 'createdAt' | 'messageId' | 'submittedAt'>
) {
    writePendingChatMessages(chatId, [
        ...readPendingChatMessages(chatId),
        { ...message, createdAt: null, messageId: null, submittedAt: new Date().toISOString() },
    ]);
}

export function settlePendingChatMessage(input: {
    chatId: string;
    createdAt: string;
    messageId: string;
    nonce: string;
}) {
    writePendingChatMessages(
        input.chatId,
        readPendingChatMessages(input.chatId).map((message) =>
            message.nonce === input.nonce
                ? { ...message, createdAt: input.createdAt, messageId: input.messageId }
                : message
        )
    );
}

export function dropPendingChatMessage(chatId: string, nonce: string) {
    writePendingChatMessages(
        chatId,
        readPendingChatMessages(chatId).filter((message) => message.nonce !== nonce)
    );
}

export function clearPendingChatMessages(chatId: string) {
    if (pendingByChat.has(chatId)) {
        writePendingChatMessages(chatId, noPendingMessages);
    }
}

export function visiblePendingChatMessages(
    pending: readonly PendingChatMessage[],
    deliveredIds: ReadonlySet<string>
) {
    return pending.filter(
        (message) =>
            !(
                deliveredIds.has(message.nonce) ||
                (message.messageId && deliveredIds.has(message.messageId))
            )
    );
}

export function dropDeliveredPendingChatMessages(
    chatId: string,
    deliveredIds: ReadonlySet<string>
) {
    const current = readPendingChatMessages(chatId);
    const next = visiblePendingChatMessages(current, deliveredIds);

    if (next.length !== current.length) {
        writePendingChatMessages(chatId, next);
    }
}

export function resetPendingChatMessagesForTest() {
    pendingByChat.clear();
    emitChange();
}

function writePendingChatMessages(chatId: string, messages: readonly PendingChatMessage[]) {
    if (messages.length === 0) {
        pendingByChat.delete(chatId);
    } else {
        pendingByChat.set(chatId, messages);
    }

    emitChange();
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function emitChange() {
    for (const listener of listeners) {
        listener();
    }
}
