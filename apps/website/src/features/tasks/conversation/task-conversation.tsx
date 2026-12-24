import {
    taskBriefNonce,
    type Task,
    type TaskActor,
    type TaskOrigin as TaskOriginRecord,
} from '@haus/api';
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
import { usePendingMessageReveal } from '../../../hooks/servers/use-pending-message-reveal.ts';
import { LiveRequest } from '../../agent-panel/live/live-toggle.tsx';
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
import { useChatReferenceActivation } from '../../servers/chat/use-chat-reference-activation.ts';
import { usePendingChatMessages } from '../../servers/chat/use-pending-messages.ts';
import { useVisibleChatSequenceSource } from '../../servers/chat/use-visible-chat-sequence.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { serverChatRoute } from '../../servers/server-routes.ts';
import { useTaskAgentName } from '../use-task-agent-name.ts';
import { TaskOrchestration } from './task-orchestration.tsx';
import {
    renderTaskRowLead,
    renderTaskTurnLead,
    TaskRunTranscriptProvider,
    TaskTrailingRuns,
} from './task-run-leads.tsx';
import { useTaskRunTranscript } from './use-task-run-transcript.ts';

export function TaskConversation({
    agent,
    captainId,
    chatId,
    createdBy,
    origin,
    parentTask,
    taskId,
    shortId,
    title,
}: {
    agent: {
        activeRunId: string | null;
        computerId: string | null;
        id: string;
        model: string | null;
    } | null;
    captainId: string | null;
    chatId: string;
    createdBy: TaskActor;
    origin: TaskOriginRecord | null;
    parentTask: Task['parentTask'];
    taskId: string;
    shortId: string;
    title: string;
}) {
    const { server } = useServerContext();
    const agentNames = useTaskAgentName(server.id, agent);
    const navigate = useNavigate();
    const openers = useDesktopPageOpeners();
    const messages = useChatMessages(server.id, chatId);
    const transcriptRef = React.useRef<HTMLDivElement | null>(null);
    const scrollerRef = React.useRef<ScrollToMessage | null>(null);
    const renderWindowRef = React.useRef<TranscriptRenderWindowHandle | null>(null);
    const entries = messages.data?.entries;
    const first = messages.hasOlderHistory ? undefined : entries?.[0];
    const taskBrief = React.useMemo(() => {
        return createdBy.kind === 'agent' &&
            first?.author.kind === 'agent' &&
            first.author.agentId === createdBy.agentId &&
            first.nonce === taskBriefNonce(taskId)
            ? { messageId: first.id, origin, parentTask, taskId }
            : undefined;
    }, [createdBy, first, origin, parentTask, taskId]);
    const orchestration =
        captainId && !messages.hasOlderHistory && !taskBrief ? (
            <div className="pt-6">
                <TaskOrchestration captainId={captainId} origin={origin} taskId={taskId} />
            </div>
        ) : null;
    const pendingMessages = usePendingChatMessages(chatId, entries);
    const { transcript: runTranscript, ...reading } = useTaskRunTranscript({
        activeRunId: agent?.activeRunId ?? null,
        agentId: agent?.id ?? null,
        computerId: agent?.computerId ?? null,
        hasOlderHistory: messages.hasOlderHistory,
        isLoadingMessages: messages.isPending,
        messages: entries,
        model: agent?.model ?? null,
        serverId: server.id,
    });
    const visibleSequence = useVisibleChatSequenceSource();
    const { revealMessage } = useChatMessageNavigation({
        chatId,
        fetchOlderHistory: messages.fetchOlderHistory,
        hasOlderHistory: messages.hasOlderHistory,
        messages: entries,
        renderWindow: renderWindowRef,
        scroller: scrollerRef,
        transcript: transcriptRef,
    });
    usePendingMessageReveal({
        chatId,
        ready: entries !== undefined,
        reveal: revealMessage,
    });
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
                column="reading"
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
                        <LiveRequest subject={{ kind: 'task', shortId }} serverId={server.id} />
                        <TaskComposer
                            agent={agent}
                            chatId={chatId}
                            chatName={title}
                            serverId={server.id}
                            status={<ChatTypingIndicator chatId={chatId} serverId={server.id} />}
                        />
                    </>
                }
                hasOlderHistory={messages.hasOlderHistory}
                hasTransientTimelineContent={pendingMessages.length > 0 || Boolean(orchestration)}
                historyLoaded={reading.historyLoaded}
                isFetchingOlderHistory={messages.isFetchingOlderHistory}
                isPending={reading.isPending}
                rowCount={entries?.length ?? 0}
                scrollerRef={scrollerRef}
                renderTimelineContent={(scrollContentRef) => (
                    <TaskRunTranscriptProvider value={runTranscript}>
                        <ChatTranscript
                            agentMessages="prose"
                            agentNames={agentNames}
                            messageActions="none"
                            chatId={chatId}
                            leadingContent={orchestration}
                            messages={entries}
                            taskBrief={taskBrief}
                            onOpenArtifact={openArtifact}
                            onReferenceActivate={activateReference}
                            onVisibleSequenceChange={visibleSequence.set}
                            ownerAgentId={agent?.id}
                            pendingMessages={pendingMessages}
                            renderRowLead={renderTaskRowLead}
                            renderTurnLead={renderTaskTurnLead}
                            renderWindowRef={renderWindowRef}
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
