import type { ChatMessage } from '@haus/api';
import type { ChatMessageLayout } from '../../../hooks/servers/chat-message-layout.ts';
import type { HausResourceTarget } from '../../chats/haus-resource-link.ts';
import type { InlineReplyNavigation } from '../../chats/transcript-reply-contract.ts';
import type { ReferenceActivation } from '../../mentions/mention-types.ts';
import type { PendingChatMessage } from './use-pending-messages.ts';

export interface ChatTranscriptInput {
    /** A Task chat sets its Agent's messages as plain prose, without avatar, name or bubble. */
    agentMessages?: 'bubble' | 'prose';
    agentNames?: ReadonlyMap<string, string>;
    /**
     * A Task chat sets `none`: no reactions, replies, or hover action pill and time.
     * Copy stays in the message's context menu.
     */
    messageActions?: 'full' | 'none';
    chatId: string;
    /**
     * The transcript's listed messages as ids and layout facts, oldest first;
     * each row reads its own `chat.message` entity.
     */
    messages: readonly ChatMessageLayout[] | undefined;
    onOpenArtifact: (target: HausResourceTarget) => void;
    onOpenInlineReply?: InlineReplyNavigation;
    onReferenceActivate?: ReferenceActivation;
    onSelectInlineReply?: (message: ChatMessage) => void;
    onStartDm?: (userId: string) => void;
    /** The Agent the chat belongs to, whose colour the viewer's own bubbles take. */
    ownerAgentId?: string;
    pendingMessages?: readonly PendingChatMessage[];
    replyTargetMessageId?: string;
    serverId: string;
    turnDetailsAccess?: 'journal' | 'summary';
    viewerUserId?: string;
}
