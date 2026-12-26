import type { Chat } from '@haus/api';
import * as React from 'react';
import { isChannelMember } from '../../../lib/channel-membership.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { canRunAgentActions } from '../../members/agent-profile/agent-actions-model.ts';
import { ChatComposer } from './chat-composer-variants.tsx';
import type { ChatInlineReplyTarget } from './chat-inline-reply.tsx';
import { ChatTypingIndicator } from './chat-typing-indicator.tsx';
import { JoinChannelBar } from './join-channel-bar.tsx';
import { StoppedAgentDmNotice } from './stopped-agent-dm-notice.tsx';

export const ChatViewFooter = React.memo(function ChatViewFooter({
    chat,
    chatName,
    ensureDmError,
    inlineReply,
    onInlineReplyCancel,
    onInlineReplySent,
    peerRetired,
    server,
}: {
    chat: Chat;
    chatName: string;
    ensureDmError: { message: string } | null;
    inlineReply: ChatInlineReplyTarget | null;
    onInlineReplyCancel: () => void;
    onInlineReplySent: (messageId: string) => void;
    peerRetired: boolean;
    server: ServerDetail;
}) {
    return (
        <>
            {ensureDmError && !peerRetired ? (
                <p className="text-danger px-9 text-sm">{ensureDmError.message}</p>
            ) : null}
            {chat.kind === 'channel' && !isChannelMember(chat, server.viewerUserId) ? (
                <JoinChannelBar chat={chat} viewerUserId={server.viewerUserId} />
            ) : peerRetired ? (
                <p className="text-muted mx-auto w-full max-w-none px-9 pb-4 text-sm">
                    {chatName} has been retired. You can read this conversation, but you can’t send
                    new messages.
                </p>
            ) : (
                <>
                    {chat.peerAgentId ? (
                        <StoppedAgentDmNotice
                            agentId={chat.peerAgentId}
                            canStart={canRunAgentActions(server.role)}
                            serverId={chat.serverId}
                        />
                    ) : null}
                    <ChatComposer
                        channel={chat.kind === 'channel' ? chat : undefined}
                        chatId={chat.id}
                        chatName={chatName}
                        inlineReply={inlineReply}
                        onInlineReplyCancel={onInlineReplyCancel}
                        onInlineReplySent={onInlineReplySent}
                        pendingChatId={chat.id}
                        serverId={chat.serverId}
                        status={<ChatTypingIndicator chatId={chat.id} serverId={chat.serverId} />}
                    />
                </>
            )}
        </>
    );
});
