import type { TaskOrigin as TaskOriginRecord } from '@haus/api';
import { EmptyState } from '@heroui-pro/react';
import { Task01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../../components/ui/icon.tsx';
import { useDesktopPageOpeners } from '../../../hooks/desktop-tabs/use-desktop-page-openers.ts';
import {
    type ScrollToMessage,
    useChatMessageNavigation,
} from '../../../hooks/servers/use-chat-message-navigation.ts';
import { useChatMessages } from '../../../hooks/servers/use-chat-messages.ts';
import { openDesktopArtifact } from '../../chats/artifact-panel-context.tsx';
import { ChatDetailFrame } from '../../chats/chat-detail-frame.tsx';
import type { HausResourceTarget } from '../../chats/haus-resource-link.ts';
import type { TranscriptRenderWindowHandle } from '../../chats/use-transcript-render-window.ts';
import { getTurnDetailAccess } from '../../members/agent-profile/agent-activity-model.ts';
import { TaskComposer } from '../../servers/chat/chat-composer-variants.tsx';
import { ChatReadState } from '../../servers/chat/chat-read-state.tsx';
import { ChatTranscript } from '../../servers/chat/chat-transcript.tsx';
import { ChatTypingIndicator } from '../../servers/chat/chat-typing-indicator.tsx';
import { composerDropSurfaceProps } from '../../servers/chat/composer-file-drop.ts';
import { useChatInlineReply } from '../../servers/chat/use-chat-inline-reply.ts';
import { useChatReferenceActivation } from '../../servers/chat/use-chat-reference-activation.ts';
import { usePendingChatMessages } from '../../servers/chat/use-pending-messages.ts';
import { useVisibleChatSequenceSource } from '../../servers/chat/use-visible-chat-sequence.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { serverChatRoute } from '../../servers/server-routes.ts';
import { useTaskAgentName } from '../use-task-agent-name.ts';
import {
    renderTaskRowLead,
    renderTaskTurnLead,
    TaskRunTranscriptProvider,
    TaskTrailingRuns,
} from './task-run-leads.tsx';
import { useTaskRunTranscript } from './use-task-run-transcript.ts';

export function TaskConversation({
    agent,
    chatId,
    origin,
    title,
}: {
    agent: {
        activeRunId: string | null;
        id: string;
        model: string | null;
    } | null;
    chatId: string;
    origin: TaskOriginRecord | null;
    title: string;
}) {
    const { server } = useServerContext();
    const agentNames = useTaskAgentName(server.id, agent);
    const navigate = useNavigate();
    const openers = useDesktopPageOpeners();
    const messages = useChatMessages(server.id, chatId);
    const { clearInlineReply, clearSentInlineReply, inlineReply, selectInlineReply } =
        useChatInlineReply(chatId);
    const transcriptRef = React.useRef<HTMLDivElement | null>(null);
    const scrollerRef = React.useRef<ScrollToMessage | null>(null);
    const renderWindowRef = React.useRef<TranscriptRenderWindowHandle | null>(null);
    const entries = messages.data?.entries;
    const { revealMessage } = useChatMessageNavigation({
        chatId,
        fetchOlderHistory: messages.fetchOlderHistory,
        hasOlderHistory: messages.hasOlderHistory,
        messages: entries,
        renderWindow: renderWindowRef,
        scroller: scrollerRef,
        transcript: transcriptRef,
    });
    const pendingMessages = usePendingChatMessages(chatId, entries);
    const runTranscript = useTaskRunTranscript({
        activeRunId: agent?.activeRunId ?? null,
        agentId: agent?.id ?? null,
        hasOlderHistory: messages.hasOlderHistory,
        messages: entries,
        serverId: server.id,
    });
    const visibleSequence = useVisibleChatSequenceSource();
    const openChat = (id: string) => navigate(serverChatRoute(server.slug, id));
    const activateReference = useChatReferenceActivation(openChat);
    const openArtifact = (target: HausResourceTarget) => {
        if (openers) {
            openDesktopArtifact(target, undefined, { openArtifactTab: openers.openArtifact });
        } else if (origin) {
            openChat(origin.chatId);
        }
    };

    return (
        <section
            aria-label={title}
            className="relative flex min-h-0 min-w-0 flex-1"
            {...composerDropSurfaceProps}
        >
            <ChatDetailFrame
                activeReplies={[]}
                chatId={chatId}
                empty={<NoMessages />}
                error={messages.error}
                fetchOlderHistory={() => {
                    void messages.fetchOlderHistory();
                }}
                footer={
                    <>
                        <ChatReadState
                            chatId={messages.data ? chatId : undefined}
                            enabled
                            serverId={messages.data ? server.id : undefined}
                            visibleSequence={visibleSequence}
                        />
                        <TaskComposer
                            agent={agent}
                            chatId={chatId}
                            chatName={title}
                            inlineReply={inlineReply}
                            onInlineReplyCancel={clearInlineReply}
                            onInlineReplySent={clearSentInlineReply}
                            serverId={server.id}
                            status={<ChatTypingIndicator chatId={chatId} serverId={server.id} />}
                        />
                    </>
                }
                hasOlderHistory={messages.hasOlderHistory}
                hasTransientTimelineContent={pendingMessages.length > 0}
                historyLoaded={Boolean(messages.data)}
                isFetchingOlderHistory={messages.isFetchingOlderHistory}
                isPending={messages.isPending}
                rowCount={entries?.length ?? 0}
                scrollerRef={scrollerRef}
                timelineContent={(scrollContentRef) => (
                    <TaskRunTranscriptProvider value={runTranscript}>
                        <ChatTranscript
                            agentMessages="prose"
                            agentNames={agentNames}
                            chatId={chatId}
                            messages={entries}
                            onOpenArtifact={openArtifact}
                            onOpenInlineReply={revealMessage}
                            onReferenceActivate={activateReference}
                            onSelectInlineReply={selectInlineReply}
                            onVisibleSequenceChange={visibleSequence.set}
                            ownerAgentId={agent?.id}
                            pendingMessages={pendingMessages}
                            renderRowLead={renderTaskRowLead}
                            renderTurnLead={renderTaskTurnLead}
                            renderWindowRef={renderWindowRef}
                            replyTargetMessageId={inlineReply?.messageId}
                            scrollContentRef={scrollContentRef}
                            serverId={server.id}
                            trailingContent={<TaskTrailingRuns />}
                            turnBreaks={runTranscript?.turnBreaks}
                            turnDetailsAccess={getTurnDetailAccess(server.role)}
                            viewerUserId={server.viewerUserId}
                        />
                    </TaskRunTranscriptProvider>
                )}
                transcriptRef={transcriptRef}
            />
        </section>
    );
}

function NoMessages() {
    return (
        <EmptyState>
            <EmptyState.Header>
                <EmptyState.Media variant="icon">
                    <Icon aria-hidden="true" icon={Task01Icon} />
                </EmptyState.Media>
                <EmptyState.Title>No messages yet</EmptyState.Title>
            </EmptyState.Header>
        </EmptyState>
    );
}
