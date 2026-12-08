import { withLocalTimelineMessageMetadata } from '../../chats/local-timeline-message.ts';
import { localAttachmentItems } from './attachment-view.ts';
import type { ProjectedChatMessageRow } from './chat-message-model.ts';
import { MessageAttachments, type MessageSharedArtifacts } from './message-attachments.tsx';
import type { PendingChatMessage } from './use-pending-messages.ts';

export function projectPendingChatMessageRows(
    messages: readonly PendingChatMessage[],
    viewerUserId: string
): ProjectedChatMessageRow[] {
    const actor = { id: viewerUserId, kind: 'participant' as const };
    let notBefore = '';

    return messages.map((message) => {
        const id = `pending:${message.nonce}`;
        const sentAt = message.createdAt ?? message.submittedAt;
        notBefore = sentAt > notBefore ? sentAt : notBefore;

        return {
            actor,
            connectsToNext: false,
            connectsToPrevious: false,
            id,
            isFirstInGroup: true,
            kind: 'message',
            message: {
                actor,
                content: message.content,
                id,
                metadata: withLocalTimelineMessageMetadata(),
                reply: message.reply ?? null,
                sendNonce: message.nonce,
                sender: 'You',
                senderType: 'user',
                sourceSessionId: null,
                sourceSessionKey: 'hosted:human',
                claim: null,
                timestamp: notBefore,
            },
        } satisfies ProjectedChatMessageRow;
    });
}

export function renderPendingMessageAttachments(
    message: PendingChatMessage,
    sharedArtifacts: MessageSharedArtifacts | null = null
) {
    return message.attachments.length === 0 && !sharedArtifacts ? null : (
        <MessageAttachments
            attachments={localAttachmentItems(message.attachments)}
            sharedArtifacts={sharedArtifacts}
        />
    );
}
