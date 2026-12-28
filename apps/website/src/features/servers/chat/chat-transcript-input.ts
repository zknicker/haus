import type { Task, ChatMessage, TaskOrigin } from '@haus/api';
import type { ChatMessageLayout } from '../../../hooks/servers/chat-message-layout.ts';
import type { HausResourceTarget } from '../../chats/haus-resource-link.ts';
import type { InlineReplyNavigation } from '../../chats/transcript-reply-contract.ts';
import type { ReferenceActivation } from '../../mentions/mention-types.ts';
import type { PendingChatMessage } from './use-pending-messages.ts';

export interface ChatTranscriptInput {
    agentMessages?: 'bubble' | 'prose';
    agentNames?: ReadonlyMap<string, string>;
    canReact?: boolean;
    messageActions?: 'full' | 'none';
    chatId: string;
    messages: readonly ChatMessageLayout[] | undefined;
    onOpenArtifact: (target: HausResourceTarget) => void;
    onOpenInlineReply?: InlineReplyNavigation;
    onReferenceActivate?: ReferenceActivation;
    onSelectInlineReply?: (message: ChatMessage) => void;
    onStartDm?: (userId: string) => void;
    betweenCaptains?: boolean;
    ownerAgentId?: string;
    pendingMessages?: readonly PendingChatMessage[];
    replyTargetMessageId?: string;
    serverId: string;
    taskBrief?: {
        messageId: string;
        origin: TaskOrigin | null;
        parentTask: Task['parentTask'];
        taskId: string;
    };
    turnDetailsAccess?: 'journal' | 'summary';
    viewerUserId?: string;
}
